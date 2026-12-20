import random
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from uuid import UUID
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    verify_password,
)
from app.database.session import get_db
from app.models.models import (
    BloodBankProfile,
    DonorProfile,
    HospitalProfile,
    NGOProfile,
    User,
    UserConsent,
)
from app.schemas.schemas import (
    LoginRequest,
    OTPVerifyRequest,
    RefreshTokenRequest,
    TokenResponse,
    UserRegisterDonor,
    UserRegisterInstitution,
    UserUpdate,
)
from app.services.audit_service import log_audit_event

router = APIRouter(prefix="/auth", tags=["Authentication"])

# In-memory dev OTP store (in production, integrate SMS gateway / Redis TTL)
_otp_store: dict[str, str] = {}


def _serialize_user(user: User, db: Session) -> dict:
    profile_data = {}
    if user.role == "DONOR" and user.donor_profile:
        dp = user.donor_profile
        profile_data = {
            "donor_id": str(dp.id),
            "blood_group": dp.blood_group,
            "city": dp.city,
            "is_available": dp.is_available,
            "total_donations": dp.total_donations,
        }
    elif user.role == "HOSPITAL" and user.hospital_profile:
        hp = user.hospital_profile
        profile_data = {
            "hospital_id": str(hp.id),
            "hospital_name": hp.hospital_name,
            "city": hp.city,
            "verification_status": hp.verification_status,
        }
    elif user.role == "BLOOD_BANK" and user.blood_bank_profile:
        bp = user.blood_bank_profile
        profile_data = {
            "blood_bank_id": str(bp.id),
            "bank_name": bp.bank_name,
            "city": bp.city,
            "verification_status": bp.verification_status,
        }
    elif user.role == "NGO" and user.ngo_profile:
        np_ = user.ngo_profile
        profile_data = {
            "ngo_id": str(np_.id),
            "ngo_name": np_.ngo_name,
            "city": np_.city,
            "verification_status": np_.verification_status,
        }

    return {
        "id": str(user.id),
        "email": user.email,
        "phone": user.phone,
        "full_name": user.full_name,
        "role": user.role,
        "language": user.language,
        "is_phone_verified": user.is_phone_verified,
        "is_email_verified": user.is_email_verified,
        "profile": profile_data,
    }


@router.post("/register/donor", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_donor(payload: UserRegisterDonor, request: Request, db: Session = Depends(get_db)):
    if not (payload.health_data_consent and payload.privacy_policy_accepted and payload.terms_accepted):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit consent for health data, privacy policy, and terms is required.",
        )

    if db.query(User).filter((User.email == payload.email) | (User.phone == payload.phone)).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email or mobile number already exists.",
        )

    user = User(
        email=payload.email,
        phone=payload.phone,
        full_name=payload.full_name,
        password_hash=get_password_hash(payload.password),
        role="DONOR",
        language=payload.language,
    )
    db.add(user)
    db.flush()

    consent = UserConsent(
        user_id=user.id,
        health_data_consent=payload.health_data_consent,
        privacy_policy_accepted=payload.privacy_policy_accepted,
        terms_accepted=payload.terms_accepted,
        ip_address=request.client.host if request.client else None,
    )
    db.add(consent)

    donor = DonorProfile(
        user_id=user.id,
        blood_group=payload.blood_group,
        age=payload.age,
        gender=payload.gender,
        height_cm=payload.height_cm,
        weight_kg=payload.weight_kg,
        city=payload.city,
        locality=payload.locality,
        latitude=payload.latitude or 12.9716,
        longitude=payload.longitude or 77.5946,
        medical_conditions=payload.medical_conditions,
        medical_history=payload.medical_history,
        emergency_contact_name=payload.emergency_contact_name,
        emergency_contact_phone=payload.emergency_contact_phone,
        # Never automatically declare medically eligible from self-reported data
        medically_verified_eligible=False,
    )
    db.add(donor)
    db.commit()
    db.refresh(user)

    log_audit_event(
        db,
        action="REGISTER_DONOR",
        resource_type="User",
        resource_id=str(user.id),
        actor_user_id=user.id,
        actor_role="DONOR",
        ip_address=request.client.host if request.client else None,
    )

    access = create_access_token(str(user.id), user.role)
    refresh = create_refresh_token(str(user.id), user.role)
    return TokenResponse(access_token=access, refresh_token=refresh, user=_serialize_user(user, db))


@router.post("/register/institution", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_institution(payload: UserRegisterInstitution, request: Request, db: Session = Depends(get_db)):
    if db.query(User).filter((User.email == payload.email) | (User.phone == payload.phone)).first():
        raise HTTPException(status_code=409, detail="Email or phone already registered.")

    user = User(
        email=payload.email,
        phone=payload.phone,
        full_name=payload.full_name,
        password_hash=get_password_hash(payload.password),
        role=payload.role,
        language=payload.language,
    )
    db.add(user)
    db.flush()

    consent = UserConsent(
        user_id=user.id,
        health_data_consent=payload.health_data_consent,
        privacy_policy_accepted=payload.privacy_policy_accepted,
        terms_accepted=payload.terms_accepted,
        ip_address=request.client.host if request.client else None,
    )
    db.add(consent)

    if payload.role == "HOSPITAL":
        db.add(
            HospitalProfile(
                user_id=user.id,
                hospital_name=payload.organization_name,
                registration_number=payload.registration_number,
                license_number=payload.license_number or payload.registration_number,
                address=payload.address,
                city=payload.city,
                latitude=payload.latitude,
                longitude=payload.longitude,
                contact_phone=payload.phone,
                contact_email=payload.email,
                authorised_representative=payload.authorised_representative,
                verification_status="PENDING",
            )
        )
    elif payload.role == "BLOOD_BANK":
        db.add(
            BloodBankProfile(
                user_id=user.id,
                bank_name=payload.organization_name,
                license_number=payload.license_number or payload.registration_number,
                address=payload.address,
                city=payload.city,
                latitude=payload.latitude,
                longitude=payload.longitude,
                contact_phone=payload.phone,
                contact_email=payload.email,
                authorised_representative=payload.authorised_representative,
                verification_status="PENDING",
            )
        )
    elif payload.role == "NGO":
        db.add(
            NGOProfile(
                user_id=user.id,
                ngo_name=payload.organization_name,
                registration_number=payload.registration_number,
                address=payload.address,
                city=payload.city,
                latitude=payload.latitude,
                longitude=payload.longitude,
                contact_phone=payload.phone,
                contact_email=payload.email,
                authorised_representative=payload.authorised_representative,
                focus_area=payload.focus_area,
                verification_status="PENDING",
            )
        )

    db.commit()
    db.refresh(user)

    log_audit_event(
        db,
        action=f"REGISTER_{payload.role}",
        resource_type="User",
        resource_id=str(user.id),
        actor_user_id=user.id,
        actor_role=payload.role,
    )

    access = create_access_token(str(user.id), user.role)
    refresh = create_refresh_token(str(user.id), user.role)
    return TokenResponse(access_token=access, refresh_token=refresh, user=_serialize_user(user, db))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email, User.is_deleted == False).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated.")

    log_audit_event(
        db,
        action="LOGIN",
        resource_type="User",
        resource_id=str(user.id),
        actor_user_id=user.id,
        actor_role=user.role,
        ip_address=request.client.host if request.client else None,
    )
    access = create_access_token(str(user.id), user.role)
    refresh = create_refresh_token(str(user.id), user.role)
    return TokenResponse(access_token=access, refresh_token=refresh, user=_serialize_user(user, db))


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token)
    if not decoded or decoded.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    user = db.query(User).filter(User.id == UUID(decoded["sub"]), User.is_deleted == False).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    access = create_access_token(str(user.id), user.role)
    refresh = create_refresh_token(str(user.id), user.role)
    return TokenResponse(access_token=access, refresh_token=refresh, user=_serialize_user(user, db))


@router.post("/otp/send")
def send_otp(phone: str):
    code = f"{random.randint(100000, 999999)}"
    _otp_store[phone] = code
    # In production, dispatch via SMS provider. Return masked dev notice without pretending SMS was delivered.
    return {
        "status": "OTP_GENERATED",
        "phone": phone,
        "delivery_mode": "DEV_SANDBOX_PREVIEW",
        "dev_otp_preview": code,
        "message": "SMS gateway not configured; use dev_otp_preview for local verification.",
    }


@router.post("/otp/verify")
def verify_otp(payload: OTPVerifyRequest, db: Session = Depends(get_db)):
    expected = _otp_store.get(payload.phone)
    if not expected or expected != payload.otp_code:
        raise HTTPException(status_code=400, detail="Invalid or expired OTP code.")
    _otp_store.pop(payload.phone, None)
    user = db.query(User).filter(User.phone == payload.phone).first()
    if user:
        user.is_phone_verified = True
        db.commit()
    return {"verified": True, "phone": payload.phone}


@router.post("/forgot-password")
def forgot_password(email: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == email).first()
    return {
        "accepted": True,
        "message": "If an account exists for this email, password reset instructions have been queued.",
        "email_configured": False,
        "account_found": bool(user),
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_user(current_user, db)


@router.patch("/me")
def update_me(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.language in ("en", "kn"):
        current_user.language = payload.language
    db.commit()
    db.refresh(current_user)
    return _serialize_user(current_user, db)


@router.post("/change-password")
def change_password(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_pw = payload.get("current_password", "")
    new_pw = payload.get("new_password", "")
    if not verify_password(current_pw, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    if len(new_pw) < 8:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters.")
    current_user.password_hash = get_password_hash(new_pw)
    db.commit()
    log_audit_event(
        db,
        action="CHANGE_PASSWORD",
        resource_type="User",
        resource_id=str(current_user.id),
        actor_user_id=current_user.id,
        actor_role=current_user.role,
    )
    return {"updated": True, "message": "Password updated successfully."}


@router.post("/google", response_model=TokenResponse)
async def google_sign_in(payload: dict, request: Request, db: Session = Depends(get_db)):
    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Sign-In is not configured yet on the server (missing GOOGLE_CLIENT_ID).",
        )

    id_token = payload.get("id_token")
    if not id_token:
        raise HTTPException(status_code=400, detail="Missing Google id_token.")

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid or expired Google token.")

    info = resp.json()
    if info.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise HTTPException(status_code=401, detail="Google token audience mismatch.")
    if str(info.get("email_verified", "")).lower() != "true":
        raise HTTPException(status_code=401, detail="Google account email is not verified.")

    email = info.get("email")
    full_name = info.get("name") or (email.split("@")[0] if email else "LIFEConnect User")
    if not email:
        raise HTTPException(status_code=400, detail="Google account did not provide an email address.")

    user = db.query(User).filter(User.email == email, User.is_deleted == False).first()
    if not user:
        user = User(
            email=email,
            phone=f"g-{uuid.uuid4().hex[:14]}",
            full_name=full_name,
            password_hash=get_password_hash(secrets.token_urlsafe(32)),
            role="DONOR",
            language="en",
            is_email_verified=True,
            is_phone_verified=False,
        )
        db.add(user)
        db.flush()

        db.add(
            UserConsent(
                user_id=user.id,
                health_data_consent=False,
                privacy_policy_accepted=True,
                terms_accepted=True,
                ip_address=request.client.host if request.client else None,
            )
        )
        db.add(
            DonorProfile(
                user_id=user.id,
                blood_group="O+",
                age=25,
                city="Bengaluru",
                is_available=False,
                medically_verified_eligible=False,
            )
        )
        db.commit()
        db.refresh(user)
        action = "GOOGLE_REGISTER_DONOR"
    else:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="Account is deactivated.")
        user.is_email_verified = True
        db.commit()
        action = "GOOGLE_LOGIN"

    log_audit_event(
        db,
        action=action,
        resource_type="User",
        resource_id=str(user.id),
        actor_user_id=user.id,
        actor_role=user.role,
        ip_address=request.client.host if request.client else None,
    )

    access = create_access_token(str(user.id), user.role)
    refresh = create_refresh_token(str(user.id), user.role)
    return TokenResponse(access_token=access, refresh_token=refresh, user=_serialize_user(user, db))
