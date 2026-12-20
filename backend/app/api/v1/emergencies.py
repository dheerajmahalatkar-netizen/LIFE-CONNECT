import random
from datetime import datetime, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, require_roles
from app.database.session import get_db
from app.models.models import DonorProfile, DonorResponse, EmergencyRequest, User
from app.schemas.schemas import EmergencyCreate, EmergencyStatusUpdate
from app.services.audit_service import log_audit_event
from app.services.notification_service import create_and_dispatch_notification
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/emergencies", tags=["Emergencies"])

VALID_TRANSITIONS: dict[str, set[str]] = {
    "CREATED": {"PUBLISHED", "CANCELLED"},
    "PUBLISHED": {"RESPONSES_RECEIVED", "CONFIRMED", "CANCELLED", "EXPIRED"},
    "RESPONSES_RECEIVED": {"CONFIRMED", "FULFILLED", "CANCELLED", "EXPIRED"},
    "CONFIRMED": {"FULFILLED", "CANCELLED", "EXPIRED"},
    "FULFILLED": set(),
    "CANCELLED": set(),
    "EXPIRED": set(),
}


def _serialize_emergency(em: EmergencyRequest, include_clinical: bool = False) -> dict:
    data = {
        "id": str(em.id),
        "request_code": em.request_code,
        "hospital_id": str(em.hospital_id),
        "hospital_name": em.hospital.hospital_name if em.hospital else "Hospital",
        "city": em.city,
        "latitude": em.latitude,
        "longitude": em.longitude,
        "blood_group": em.blood_group,
        "blood_component": em.blood_component,
        "units_required": em.units_required,
        "units_confirmed": em.units_confirmed,
        "urgency_level": em.urgency_level,
        "required_by": em.required_by.isoformat(),
        "status": em.status,
        "is_escalated": em.is_escalated,
        "created_at": em.created_at.isoformat(),
        "updated_at": em.updated_at.isoformat(),
    }
    if include_clinical:
        data["patient_reference_id"] = em.patient_reference_id
        data["clinical_notes"] = em.clinical_notes
        data["donor_responses"] = [
            {
                "id": str(r.id),
                "donor_id": str(r.donor_id),
                "donor_name": r.donor.user.full_name if r.donor and r.donor.user else "Donor",
                "blood_group": r.donor.blood_group if r.donor else None,
                "status": r.status,
                "responded_at": r.responded_at.isoformat(),
            }
            for r in em.donor_responses
        ]
    return data


@router.get("")
def list_emergencies(
    status: str | None = Query(None),
    blood_group: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(EmergencyRequest)
    if current_user.role == "HOSPITAL" and current_user.hospital_profile:
        query = query.filter(EmergencyRequest.hospital_id == current_user.hospital_profile.id)
    if status:
        query = query.filter(EmergencyRequest.status == status)
    if blood_group:
        query = query.filter(EmergencyRequest.blood_group == blood_group)

    items = query.order_by(EmergencyRequest.created_at.desc()).all()
    include_clinical = current_user.role in ("HOSPITAL", "BLOOD_BANK", "ADMIN")
    return {"items": [_serialize_emergency(em, include_clinical=include_clinical) for em in items]}


@router.post("", status_code=201)
async def create_emergency(
    payload: EmergencyCreate,
    current_user: User = Depends(require_roles("HOSPITAL", "ADMIN")),
    db: Session = Depends(get_db),
):
    hospital = current_user.hospital_profile
    if not hospital:
        raise HTTPException(status_code=400, detail="Hospital profile is required to create an emergency.")
    if current_user.role != "ADMIN" and hospital.verification_status != "VERIFIED":
        raise HTTPException(
            status_code=403,
            detail="Unverified institutions cannot publish emergency requests until verification is completed.",
        )

    code = f"EM-{datetime.now(timezone.utc).strftime('%y%m%d')}-{random.randint(1000, 9999)}"
    initial_status = "PUBLISHED" if payload.publish_immediately else "CREATED"

    em = EmergencyRequest(
        request_code=code,
        hospital_id=hospital.id,
        patient_reference_id=payload.patient_reference_id,
        blood_group=payload.blood_group,
        blood_component=payload.blood_component,
        units_required=payload.units_required,
        urgency_level=payload.urgency_level,
        required_by=payload.required_by,
        clinical_notes=payload.clinical_notes,
        status=initial_status,
        city=hospital.city,
        latitude=hospital.latitude,
        longitude=hospital.longitude,
    )
    db.add(em)
    db.commit()
    db.refresh(em)

    log_audit_event(
        db,
        action="CREATE_EMERGENCY",
        resource_type="EmergencyRequest",
        resource_id=str(em.id),
        actor_user_id=current_user.id,
        actor_role=current_user.role,
    )

    if initial_status == "PUBLISHED":
        matching_donors = (
            db.query(DonorProfile)
            .filter(DonorProfile.is_available == True, DonorProfile.blood_group == em.blood_group)
            .all()
        )
        for d in matching_donors[:20]:
            await create_and_dispatch_notification(
                db=db,
                user_id=d.user_id,
                title=f"{em.blood_group} Blood Needed at {hospital.hospital_name}",
                title_kn=f"{hospital.hospital_name} ನಲ್ಲಿ {em.blood_group} ರಕ್ತದ ತುರ್ತು ಅಗತ್ಯವಿದೆ",
                message=f"{em.units_required} unit(s) of {em.blood_component} requested ({em.urgency_level}).",
                message_kn=f"{em.units_required} ಯೂನಿಟ್ {em.blood_component} ಅಗತ್ಯವಿದೆ.",
                category="EMERGENCY",
                reference_id=str(em.id),
            )

        await ws_manager.broadcast(
            {
                "type": "NEW_EMERGENCY",
                "emergency": _serialize_emergency(em, include_clinical=False),
            }
        )

    return _serialize_emergency(em, include_clinical=True)


@router.patch("/{emergency_id}/status")
async def update_emergency_status(
    emergency_id: UUID,
    payload: EmergencyStatusUpdate,
    current_user: User = Depends(require_roles("HOSPITAL", "BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    em = db.query(EmergencyRequest).filter(EmergencyRequest.id == emergency_id).first()
    if not em:
        raise HTTPException(status_code=404, detail="Emergency request not found")

    if current_user.role == "HOSPITAL" and current_user.hospital_profile:
        if em.hospital_id != current_user.hospital_profile.id:
            raise HTTPException(status_code=403, detail="Cannot modify another hospital's emergency request")

    if payload.status != em.status:
        allowed = VALID_TRANSITIONS.get(em.status, set())
        if payload.status not in allowed:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid status transition from {em.status} to {payload.status}. Allowed: {sorted(allowed)}",
            )
        em.status = payload.status

    if payload.is_escalated is not None:
        em.is_escalated = payload.is_escalated

    db.commit()
    db.refresh(em)

    log_audit_event(
        db,
        action="UPDATE_EMERGENCY_STATUS",
        resource_type="EmergencyRequest",
        resource_id=str(em.id),
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        details=f"status={em.status}, escalated={em.is_escalated}",
    )

    await ws_manager.broadcast(
        {
            "type": "EMERGENCY_UPDATE",
            "emergency_id": str(em.id),
            "status": em.status,
            "is_escalated": em.is_escalated,
        }
    )

    return _serialize_emergency(em, include_clinical=True)
