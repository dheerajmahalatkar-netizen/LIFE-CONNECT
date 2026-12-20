from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, require_roles
from app.database.session import get_db
from app.models.models import (
    BloodBankProfile,
    DonorProfile,
    DonorResponse,
    EmergencyRequest,
    HospitalProfile,
    PatientRecord,
    User,
)
from app.schemas.schemas import PatientCreate
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/hospitals", tags=["Hospitals & Patients"])


@router.get("/overview")
def hospital_overview(
    current_user: User = Depends(require_roles("HOSPITAL", "ADMIN")),
    db: Session = Depends(get_db),
):
    hospital = current_user.hospital_profile
    total_donors = db.query(DonorProfile).count()
    available_donors = db.query(DonorProfile).filter(DonorProfile.is_available == True).count()

    em_query = db.query(EmergencyRequest)
    if hospital:
        em_query = em_query.filter(EmergencyRequest.hospital_id == hospital.id)

    active_emergencies = em_query.filter(
        EmergencyRequest.status.in_(["CREATED", "PUBLISHED", "RESPONSES_RECEIVED", "CONFIRMED"])
    ).count()
    completed_emergencies = em_query.filter(EmergencyRequest.status == "FULFILLED").count()
    pending_responses = (
        db.query(DonorResponse)
        .join(EmergencyRequest, DonorResponse.emergency_id == EmergencyRequest.id)
        .filter(EmergencyRequest.status.in_(["PUBLISHED", "RESPONSES_RECEIVED"]))
        .count()
    )
    blood_bank_partners = db.query(BloodBankProfile).count()

    return {
        "hospital": {
            "id": str(hospital.id) if hospital else None,
            "name": hospital.hospital_name if hospital else "Hospital Admin",
            "city": hospital.city if hospital else "Bengaluru",
            "verification_status": hospital.verification_status if hospital else "VERIFIED",
        },
        "metrics": {
            "total_registered_donors": total_donors,
            "available_donors": available_donors,
            "active_emergency_requests": active_emergencies,
            "completed_requests": completed_emergencies,
            "pending_responses": pending_responses,
            "blood_bank_partners": blood_bank_partners,
        },
    }


@router.get("/directory")
def list_public_hospitals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hospitals = db.query(HospitalProfile).all()
    return {
        "items": [
            {
                "id": str(h.id),
                "name": h.hospital_name,
                "city": h.city,
                "address": h.address,
                "contact_phone": h.contact_phone,
                "latitude": h.latitude,
                "longitude": h.longitude,
                "verification_status": h.verification_status,
            }
            for h in hospitals
        ]
    }


@router.get("/patients")
def list_patient_records(
    current_user: User = Depends(require_roles("HOSPITAL", "ADMIN")),
    db: Session = Depends(get_db),
):
    hospital = current_user.hospital_profile
    query = db.query(PatientRecord).filter(PatientRecord.is_deleted == False)
    if hospital and current_user.role == "HOSPITAL":
        query = query.filter(PatientRecord.hospital_id == hospital.id)
    records = query.order_by(PatientRecord.created_at.desc()).all()
    return {
        "items": [
            {
                "id": str(p.id),
                "patient_reference_id": p.patient_reference_id,
                "blood_group": p.blood_group,
                "blood_component": p.blood_component,
                "clinical_notes": p.clinical_notes,
                "status": p.status,
                "created_at": p.created_at.isoformat(),
            }
            for p in records
        ]
    }


@router.post("/patients", status_code=201)
def create_patient_record(
    payload: PatientCreate,
    current_user: User = Depends(require_roles("HOSPITAL", "ADMIN")),
    db: Session = Depends(get_db),
):
    hospital = current_user.hospital_profile
    if not hospital:
        raise HTTPException(status_code=400, detail="Hospital profile required")
    existing = (
        db.query(PatientRecord)
        .filter(
            PatientRecord.hospital_id == hospital.id,
            PatientRecord.patient_reference_id == payload.patient_reference_id,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="Patient reference ID already exists in this hospital.")

    record = PatientRecord(
        hospital_id=hospital.id,
        patient_reference_id=payload.patient_reference_id,
        blood_group=payload.blood_group,
        blood_component=payload.blood_component,
        clinical_notes=payload.clinical_notes,
        status=payload.status,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    log_audit_event(
        db,
        action="CREATE_PATIENT_RECORD",
        resource_type="PatientRecord",
        resource_id=str(record.id),
        actor_user_id=current_user.id,
        actor_role=current_user.role,
    )

    return {
        "id": str(record.id),
        "patient_reference_id": record.patient_reference_id,
        "blood_group": record.blood_group,
        "blood_component": record.blood_component,
        "clinical_notes": record.clinical_notes,
        "status": record.status,
        "created_at": record.created_at.isoformat(),
    }
