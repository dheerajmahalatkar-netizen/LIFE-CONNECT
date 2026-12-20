from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.ai.demand_forecaster import generate_demand_forecast
from app.ai.matching_engine import rank_matching_donors
from app.api.deps import require_roles
from app.database.session import get_db
from app.models.models import (
    BloodInventory,
    DonorProfile,
    DonorResponse,
    EmergencyRequest,
    User,
)
from app.schemas.schemas import MatchingRequest

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])


@router.post("/matching")
def find_matching_donors(
    payload: MatchingRequest,
    current_user: User = Depends(require_roles("HOSPITAL", "BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    emergency = db.query(EmergencyRequest).filter(EmergencyRequest.id == payload.emergency_id).first()
    if not emergency:
        raise HTTPException(status_code=404, detail="Emergency request not found")

    donors = db.query(DonorProfile).all()
    responses = {
        str(r.donor_id): r.status
        for r in db.query(DonorResponse).filter(DonorResponse.emergency_id == emergency.id).all()
    }
    return rank_matching_donors(
        emergency=emergency,
        donors=donors,
        existing_responses=responses,
        max_distance_km=payload.max_distance_km,
    )


@router.get("/forecast")
def get_blood_demand_forecast(
    current_user: User = Depends(require_roles("HOSPITAL", "BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    items = db.query(BloodInventory).all()
    inv_summary: dict[str, int] = {}
    for item in items:
        exp = item.expiry_date
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp > now:
            inv_summary[item.blood_group] = inv_summary.get(item.blood_group, 0) + item.available_units

    return generate_demand_forecast(inv_summary)
