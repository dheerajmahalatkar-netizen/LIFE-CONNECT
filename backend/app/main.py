from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1 import ai, analytics, auth, donors, emergencies, hospitals, inventory, ngos, notifications
from app.core.config import get_settings
from app.core.rate_limit import rate_limit_dependency
from app.core.security import decode_token
from app.database.seed import seed_demo_data
from app.database.session import Base, SessionLocal, engine
from app.websocket.manager import ws_manager

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.SEED_DEMO_DATA:
        db = SessionLocal()
        try:
            seed_demo_data(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title="LIFEConnect API",
    description="AI-powered blood donation and healthcare coordination network for Karnataka, India.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


api_deps = [Depends(rate_limit_dependency)]
app.include_router(auth.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(donors.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(hospitals.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(emergencies.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(inventory.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(ngos.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(notifications.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(ai.router, prefix=settings.API_V1_STR, dependencies=api_deps)
app.include_router(analytics.router, prefix=settings.API_V1_STR, dependencies=api_deps)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "LIFEConnect API"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str | None = None):
    user_id = None
    if token:
        payload = decode_token(token)
        if payload:
            user_id = payload.get("sub")
    await ws_manager.connect(websocket, user_id=user_id)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, user_id=user_id)
