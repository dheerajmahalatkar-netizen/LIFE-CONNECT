from typing import Optional
from uuid import UUID
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.models.models import Notification
from app.websocket.manager import ws_manager

settings = get_settings()


async def create_and_dispatch_notification(
    db: Session,
    user_id: UUID,
    title: str,
    message: str,
    category: str = "SYSTEM",
    reference_id: Optional[str] = None,
    title_kn: Optional[str] = None,
    message_kn: Optional[str] = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        title=title,
        title_kn=title_kn or title,
        message=message,
        message_kn=message_kn or message,
        category=category,
        reference_id=reference_id,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    payload = {
        "type": "NOTIFICATION",
        "id": str(notif.id),
        "title": notif.title,
        "title_kn": notif.title_kn,
        "message": notif.message,
        "message_kn": notif.message_kn,
        "category": notif.category,
        "reference_id": notif.reference_id,
        "created_at": notif.created_at.isoformat(),
    }
    await ws_manager.send_personal_message(payload, str(user_id))

    # FCM Android Push Notification hook (graceful fallback when unconfigured)
    if settings.FCM_SERVER_KEY:
        # Production FCM HTTP v1 dispatch would run here
        pass

    return notif
