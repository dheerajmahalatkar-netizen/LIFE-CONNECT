from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, require_roles
from app.database.session import get_db
from app.models.models import (
    BloodBankProfile,
    DonationCamp,
    HospitalProfile,
    NGOCampaign,
    NGOProfile,
    Partnership,
    User,
    Volunteer,
)
from app.schemas.schemas import (
    CampCreate,
    CampaignCreate,
    PartnershipCreate,
    PartnershipStatusUpdate,
    VolunteerCreate,
    VolunteerStatusUpdate,
)
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/ngos", tags=["NGOs, Camps & Volunteers"])


@router.get("/overview")
def ngo_overview(
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    ngo = current_user.ngo_profile
    camps_count = db.query(DonationCamp).filter(DonationCamp.ngo_id == ngo.id).count() if ngo else db.query(DonationCamp).count()
    volunteers_count = db.query(Volunteer).filter(Volunteer.ngo_id == ngo.id).count() if ngo else db.query(Volunteer).count()
    campaigns_count = db.query(NGOCampaign).filter(NGOCampaign.ngo_id == ngo.id).count() if ngo else db.query(NGOCampaign).count()
    partnerships_count = db.query(Partnership).filter(Partnership.ngo_id == ngo.id).count() if ngo else db.query(Partnership).count()
    return {
        "ngo": {
            "id": str(ngo.id) if ngo else None,
            "name": ngo.ngo_name if ngo else "NGO Coordinator",
            "city": ngo.city if ngo else "Bengaluru",
            "verification_status": ngo.verification_status if ngo else "VERIFIED",
        },
        "metrics": {
            "camps_count": camps_count,
            "volunteers_count": volunteers_count,
            "campaigns_count": campaigns_count,
            "partnerships_count": partnerships_count,
        },
    }


@router.get("/camps")
def list_camps(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    camps = db.query(DonationCamp).order_by(DonationCamp.start_time.asc()).all()
    return {
        "items": [
            {
                "id": str(c.id),
                "ngo_id": str(c.ngo_id),
                "ngo_name": c.ngo.ngo_name if c.ngo else "NGO",
                "title": c.title,
                "description": c.description,
                "venue": c.venue,
                "city": c.city,
                "latitude": c.latitude,
                "longitude": c.longitude,
                "start_time": c.start_time.isoformat(),
                "end_time": c.end_time.isoformat(),
                "target_units": c.target_units,
                "registered_donors": c.registered_donors,
                "status": c.status,
            }
            for c in camps
        ]
    }


@router.post("/camps", status_code=201)
async def create_camp(
    payload: CampCreate,
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    ngo = current_user.ngo_profile
    if not ngo:
        raise HTTPException(status_code=400, detail="NGO profile required")
    camp = DonationCamp(
        ngo_id=ngo.id,
        title=payload.title,
        description=payload.description,
        venue=payload.venue,
        city=payload.city,
        latitude=payload.latitude,
        longitude=payload.longitude,
        start_time=payload.start_time,
        end_time=payload.end_time,
        target_units=payload.target_units,
    )
    db.add(camp)
    db.commit()
    db.refresh(camp)
    await ws_manager.broadcast({"type": "CAMP_UPDATE", "camp_id": str(camp.id), "title": camp.title})
    return {"id": str(camp.id), "title": camp.title, "status": camp.status}


@router.post("/camps/{camp_id}/register")
def register_for_camp(
    camp_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    camp = db.query(DonationCamp).filter(DonationCamp.id == camp_id).first()
    if not camp:
        raise HTTPException(status_code=404, detail="Camp not found")
    camp.registered_donors += 1
    db.commit()
    return {"camp_id": str(camp.id), "registered_donors": camp.registered_donors}


@router.delete("/camps/{camp_id}")
def delete_camp(
    camp_id: UUID,
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    camp = db.query(DonationCamp).filter(DonationCamp.id == camp_id).first()
    if not camp:
        raise HTTPException(status_code=404, detail="Camp not found")
    db.delete(camp)
    db.commit()
    return {"deleted": True}


@router.get("/volunteers")
def list_volunteers(
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    query = db.query(Volunteer)
    if current_user.role == "NGO" and current_user.ngo_profile:
        query = query.filter(Volunteer.ngo_id == current_user.ngo_profile.id)
    vols = query.order_by(Volunteer.created_at.desc()).all()
    return {
        "items": [
            {
                "id": str(v.id),
                "full_name": v.full_name,
                "phone": v.phone,
                "email": v.email,
                "city": v.city,
                "role_title": v.role_title,
                "status": v.status,
            }
            for v in vols
        ]
    }


@router.post("/volunteers", status_code=201)
def add_volunteer(
    payload: VolunteerCreate,
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    ngo = current_user.ngo_profile
    if not ngo:
        raise HTTPException(status_code=400, detail="NGO profile required")
    v = Volunteer(
        ngo_id=ngo.id,
        full_name=payload.full_name,
        phone=payload.phone,
        email=payload.email,
        city=payload.city,
        role_title=payload.role_title,
    )
    db.add(v)
    db.commit()
    db.refresh(v)
    return {"id": str(v.id), "full_name": v.full_name, "status": v.status}


@router.patch("/volunteers/{volunteer_id}")
def update_volunteer_status(
    volunteer_id: UUID,
    payload: VolunteerStatusUpdate,
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    v = db.query(Volunteer).filter(Volunteer.id == volunteer_id).first()
    if not v:
        raise HTTPException(status_code=404, detail="Volunteer not found")
    v.status = payload.status
    db.commit()
    return {"id": str(v.id), "status": v.status}


@router.get("/campaigns")
def list_campaigns(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(NGOCampaign).order_by(NGOCampaign.created_at.desc()).all()
    return {
        "items": [
            {
                "id": str(c.id),
                "title": c.title,
                "announcement": c.announcement,
                "city": c.city,
                "participants_count": c.participants_count,
                "target_participants": c.target_participants,
                "status": c.status,
            }
            for c in items
        ]
    }


@router.post("/campaigns", status_code=201)
def create_campaign(
    payload: CampaignCreate,
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    ngo = current_user.ngo_profile
    if not ngo:
        raise HTTPException(status_code=400, detail="NGO profile required")
    c = NGOCampaign(
        ngo_id=ngo.id,
        title=payload.title,
        announcement=payload.announcement,
        city=payload.city,
        target_participants=payload.target_participants,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return {"id": str(c.id), "title": c.title, "status": c.status}


@router.get("/partnerships")
def list_partnerships(
    current_user: User = Depends(require_roles("NGO", "HOSPITAL", "BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    items = db.query(Partnership).order_by(Partnership.created_at.desc()).all()
    return {
        "items": [
            {
                "id": str(p.id),
                "ngo_id": str(p.ngo_id),
                "partner_type": p.partner_type,
                "partner_id": str(p.partner_id),
                "partner_name": p.partner_name,
                "status": p.status,
                "notes": p.notes,
            }
            for p in items
        ]
    }


@router.post("/partnerships", status_code=201)
def request_partnership(
    payload: PartnershipCreate,
    current_user: User = Depends(require_roles("NGO", "ADMIN")),
    db: Session = Depends(get_db),
):
    ngo = current_user.ngo_profile
    if not ngo:
        raise HTTPException(status_code=400, detail="NGO profile required")
    partner_name = "Partner Institution"
    if payload.partner_type == "HOSPITAL":
        h = db.query(HospitalProfile).filter(HospitalProfile.id == payload.partner_id).first()
        if not h:
            raise HTTPException(status_code=404, detail="Hospital not found")
        partner_name = h.hospital_name
    else:
        b = db.query(BloodBankProfile).filter(BloodBankProfile.id == payload.partner_id).first()
        if not b:
            raise HTTPException(status_code=404, detail="Blood bank not found")
        partner_name = b.bank_name

    p = Partnership(
        ngo_id=ngo.id,
        partner_type=payload.partner_type,
        partner_id=payload.partner_id,
        partner_name=partner_name,
        notes=payload.notes,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return {"id": str(p.id), "partner_name": p.partner_name, "status": p.status}


@router.patch("/partnerships/{partnership_id}")
def update_partnership(
    partnership_id: UUID,
    payload: PartnershipStatusUpdate,
    current_user: User = Depends(require_roles("NGO", "HOSPITAL", "BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    p = db.query(Partnership).filter(Partnership.id == partnership_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Partnership not found")
    p.status = payload.status
    db.commit()
    return {"id": str(p.id), "status": p.status}
