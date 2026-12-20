from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.models import (
    BloodInventory,
    DonationCamp,
    DonorProfile,
    EmergencyRequest,
    User,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/summary")
def analytics_summary(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    donors = db.query(DonorProfile).all()
    by_group: dict[str, int] = {}
    for d in donors:
        by_group[d.blood_group] = by_group.get(d.blood_group, 0) + 1

    emergencies = db.query(EmergencyRequest).all()
    status_counts: dict[str, int] = {}
    for e in emergencies:
        status_counts[e.status] = status_counts.get(e.status, 0) + 1

    camps = db.query(DonationCamp).all()
    total_camp_registrations = sum(c.registered_donors for c in camps)

    inventory = db.query(BloodInventory).all()
    total_available_units = sum(i.available_units for i in inventory)

    return {
        "donors_by_blood_group": [
            {"blood_group": k, "count": v} for k, v in sorted(by_group.items())
        ],
        "emergencies_by_status": [
            {"status": k, "count": v} for k, v in status_counts.items()
        ],
        "total_available_units": total_available_units,
        "total_camp_registrations": total_camp_registrations,
    }
