from datetime import datetime, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.ai.matching_engine import haversine_km
from app.api.deps import get_current_user, require_roles
from app.database.session import get_db
from app.models.models import (
    DonationHistory,
    DonorProfile,
    DonorResponse,
    EmergencyRequest,
    User,
)
from app.schemas.schemas import (
    DonorAvailabilityUpdate,
    DonorProfileUpdate,
    DonorResponseCreate,
)
from app.services.notification_service import create_and_dispatch_notification
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/donors", tags=["Donors"])


@router.get("/me")
def get_donor_dashboard(
    current_user: User = Depends(require_roles("DONOR")),
    db: Session = Depends(get_db),
):
    donor = current_user.donor_profile
    if not donor:
        raise HTTPException(status_code=404, detail="Donor profile not found")

    donations = (
        db.query(DonationHistory)
        .filter(DonationHistory.donor_id == donor.id)
        .order_by(DonationHistory.donation_date.desc())
        .all()
    )

    fields = [
        donor.blood_group,
        donor.city,
        donor.weight_kg,
        donor.height_cm,
        donor.locality,
        donor.emergency_contact_phone,
        current_user.is_phone_verified,
    ]
    completion = int(round((sum(1 for f in fields if f) / len(fields)) * 100))

    return {
        "donor_id": str(donor.id),
        "full_name": current_user.full_name,
        "email": current_user.email,
        "phone": current_user.phone,
        "blood_group": donor.blood_group,
        "age": donor.age,
        "gender": donor.gender,
        "height_cm": donor.height_cm,
        "weight_kg": donor.weight_kg,
        "city": donor.city,
        "locality": donor.locality,
        "share_location": donor.share_location,
        "is_available": donor.is_available,
        "availability_updated_at": donor.availability_updated_at.isoformat(),
        "notify_sms": donor.notify_sms,
        "notify_push": donor.notify_push,
        "notify_emergency_only": donor.notify_emergency_only,
        "medical_conditions": donor.medical_conditions,
        "medical_history": donor.medical_history,
        "medically_verified_eligible": donor.medically_verified_eligible,
        "last_donation_date": donor.last_donation_date.isoformat() if donor.last_donation_date else None,
        "next_eligible_date": donor.next_eligible_date.isoformat() if donor.next_eligible_date else None,
        "total_donations": donor.total_donations,
        "profile_completion_pct": completion,
        "donations": [
            {
                "id": str(d.id),
                "location_name": d.location_name,
                "city": d.city,
                "blood_component": d.blood_component,
                "units": d.units,
                "donation_date": d.donation_date.isoformat(),
                "status": d.status,
                "verified_by_clinician": d.verified_by_clinician,
            }
            for d in donations
        ],
    }


@router.patch("/me/availability")
def update_availability(
    payload: DonorAvailabilityUpdate,
    current_user: User = Depends(require_roles("DONOR")),
    db: Session = Depends(get_db),
):
    donor = current_user.donor_profile
    if not donor:
        raise HTTPException(status_code=404, detail="Donor profile not found")

    donor.is_available = payload.is_available
    donor.availability_updated_at = datetime.now(timezone.utc)
    if payload.share_location is not None:
        donor.share_location = payload.share_location
    if payload.notify_sms is not None:
        donor.notify_sms = payload.notify_sms
    if payload.notify_push is not None:
        donor.notify_push = payload.notify_push
    if payload.notify_emergency_only is not None:
        donor.notify_emergency_only = payload.notify_emergency_only

    db.commit()
    db.refresh(donor)

    return {
        "is_available": donor.is_available,
        "share_location": donor.share_location,
        "notify_sms": donor.notify_sms,
        "notify_push": donor.notify_push,
        "notify_emergency_only": donor.notify_emergency_only,
        "availability_updated_at": donor.availability_updated_at.isoformat(),
    }


@router.patch("/me/profile")
def update_donor_profile(
    payload: DonorProfileUpdate,
    current_user: User = Depends(require_roles("DONOR")),
    db: Session = Depends(get_db),
):
    donor = current_user.donor_profile
    if not donor:
        raise HTTPException(status_code=404, detail="Donor profile not found")

    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.language in ("en", "kn"):
        current_user.language = payload.language
    for field in [
        "city",
        "locality",
        "latitude",
        "longitude",
        "weight_kg",
        "height_cm",
        "medical_conditions",
        "medical_history",
        "share_location",
        "notify_sms",
        "notify_push",
        "notify_emergency_only",
    ]:
        val = getattr(payload, field)
        if val is not None:
            setattr(donor, field, val)

    db.commit()
    return {"updated": True}


@router.get("/emergencies")
def list_donor_emergencies(
    blood_group: str | None = Query(None),
    max_distance_km: float = Query(50.0, ge=1.0, le=500.0),
    current_user: User = Depends(require_roles("DONOR")),
    db: Session = Depends(get_db),
):
    donor = current_user.donor_profile
    query = db.query(EmergencyRequest).filter(
        EmergencyRequest.status.in_(["PUBLISHED", "RESPONSES_RECEIVED", "CONFIRMED", "FULFILLED", "CANCELLED"])
    )
    if blood_group:
        query = query.filter(EmergencyRequest.blood_group == blood_group)

    emergencies = query.order_by(EmergencyRequest.created_at.desc()).all()
    my_responses = {
        str(r.emergency_id): r.status
        for r in db.query(DonorResponse).filter(DonorResponse.donor_id == donor.id).all()
    }

    results = []
    d_lat = donor.latitude or 12.9716
    d_lon = donor.longitude or 77.5946
    for em in emergencies:
        dist = round(haversine_km(d_lat, d_lon, em.latitude, em.longitude), 1)
        if dist > max_distance_km and em.status in ("PUBLISHED", "RESPONSES_RECEIVED"):
            continue
        results.append(
            {
                "id": str(em.id),
                "request_code": em.request_code,
                "hospital_name": em.hospital.hospital_name if em.hospital else "Hospital",
                "city": em.city,
                "blood_group": em.blood_group,
                "blood_component": em.blood_component,
                "units_required": em.units_required,
                "units_confirmed": em.units_confirmed,
                "urgency_level": em.urgency_level,
                "required_by": em.required_by.isoformat(),
                "status": em.status,
                "distance_km": dist,
                "my_response_status": my_responses.get(str(em.id)),
                "latitude": em.latitude,
                "longitude": em.longitude,
            }
        )
    return {"items": results}


@router.post("/emergencies/{emergency_id}/respond")
async def respond_to_emergency(
    emergency_id: UUID,
    payload: DonorResponseCreate,
    current_user: User = Depends(require_roles("DONOR")),
    db: Session = Depends(get_db),
):
    donor = current_user.donor_profile
    emergency = db.query(EmergencyRequest).filter(EmergencyRequest.id == emergency_id).first()
    if not emergency:
        raise HTTPException(status_code=404, detail="Emergency request not found")
    if emergency.status in ("FULFILLED", "CANCELLED", "EXPIRED"):
        raise HTTPException(status_code=400, detail=f"Cannot respond to an emergency in {emergency.status} state.")

    existing = (
        db.query(DonorResponse)
        .filter(DonorResponse.emergency_id == emergency_id, DonorResponse.donor_id == donor.id)
        .first()
    )
    if existing:
        existing.status = payload.status
        existing.notes = payload.notes
        existing.responded_at = datetime.now(timezone.utc)
    else:
        existing = DonorResponse(
            emergency_id=emergency_id,
            donor_id=donor.id,
            status=payload.status,
            notes=payload.notes,
        )
        db.add(existing)

    if payload.status == "ACCEPTED":
        if emergency.status == "PUBLISHED":
            emergency.status = "RESPONSES_RECEIVED"
        accepted_count = (
            db.query(DonorResponse)
            .filter(DonorResponse.emergency_id == emergency_id, DonorResponse.status == "ACCEPTED")
            .count()
        )
        # Note: Acceptance is tracked as confirmed response intent, NOT completed donation
        emergency.units_confirmed = max(emergency.units_confirmed, min(emergency.units_required, accepted_count))

    db.commit()

    if emergency.hospital:
        await create_and_dispatch_notification(
            db=db,
            user_id=emergency.hospital.user_id,
            title=f"Donor {payload.status.title()} Request {emergency.request_code}",
            title_kn=f"ದಾನಿ ಪ್ರತಿಕ್ರಿಯೆ: {emergency.request_code}",
            message=f"{current_user.full_name} ({donor.blood_group}) {payload.status.lower()} your request.",
            message_kn=f"{current_user.full_name} ({donor.blood_group}) ನಿಮ್ಮ ವಿನಂತಿಗೆ ಪ್ರತಿಕ್ರಿಯಿಸಿದ್ದಾರೆ.",
            category="EMERGENCY",
            reference_id=str(emergency.id),
        )

    await ws_manager.broadcast(
        {
            "type": "EMERGENCY_UPDATE",
            "emergency_id": str(emergency.id),
            "status": emergency.status,
            "units_confirmed": emergency.units_confirmed,
        }
    )

    return {
        "emergency_id": str(emergency.id),
        "response_status": existing.status,
        "emergency_status": emergency.status,
        "note": "Acceptance records donor intent only. Final screening occurs at the hospital/blood bank.",
    }
