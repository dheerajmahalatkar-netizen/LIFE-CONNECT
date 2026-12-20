from datetime import datetime
from typing import Any, List, Optional
from uuid import UUID
from pydantic import BaseModel, EmailStr, Field


# --- Auth & Users ---
class UserRegisterDonor(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(..., min_length=10, max_length=20)
    password: str = Field(..., min_length=8, max_length=100)
    blood_group: str = Field(..., pattern="^(A|B|AB|O)[+-]$")
    age: int = Field(..., ge=18, le=65)
    gender: Optional[str] = None
    height_cm: Optional[float] = Field(None, ge=100, le=250)
    weight_kg: Optional[float] = Field(None, ge=40, le=250)
    city: str = Field(..., min_length=2, max_length=100)
    locality: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    medical_conditions: Optional[str] = None
    medical_history: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None
    health_data_consent: bool
    privacy_policy_accepted: bool
    terms_accepted: bool
    language: str = "en"


class UserRegisterInstitution(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(..., min_length=10, max_length=20)
    password: str = Field(..., min_length=8, max_length=100)
    role: str = Field(..., pattern="^(HOSPITAL|BLOOD_BANK|NGO)$")
    organization_name: str = Field(..., min_length=2, max_length=200)
    registration_number: str = Field(..., min_length=3, max_length=100)
    license_number: Optional[str] = None
    address: str = Field(..., min_length=5)
    city: str = Field(..., min_length=2, max_length=100)
    latitude: float = 12.9716
    longitude: float = 77.5946
    authorised_representative: str = Field(..., min_length=2, max_length=150)
    focus_area: Optional[str] = None
    health_data_consent: bool = True
    privacy_policy_accepted: bool = True
    terms_accepted: bool = True
    language: str = "en"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class OTPVerifyRequest(BaseModel):
    phone: str
    otp_code: str = Field(..., min_length=4, max_length=6)


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    language: Optional[str] = None


# --- Donor ---
class DonorAvailabilityUpdate(BaseModel):
    is_available: bool
    share_location: Optional[bool] = None
    notify_sms: Optional[bool] = None
    notify_push: Optional[bool] = None
    notify_emergency_only: Optional[bool] = None


class DonorProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    locality: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    weight_kg: Optional[float] = None
    height_cm: Optional[float] = None
    medical_conditions: Optional[str] = None
    medical_history: Optional[str] = None
    language: Optional[str] = None
    share_location: Optional[bool] = None
    notify_sms: Optional[bool] = None
    notify_push: Optional[bool] = None
    notify_emergency_only: Optional[bool] = None


class DonorResponseCreate(BaseModel):
    status: str = Field(..., pattern="^(ACCEPTED|DECLINED)$")
    notes: Optional[str] = None


# --- Emergency ---
class EmergencyCreate(BaseModel):
    blood_group: str = Field(..., pattern="^(A|B|AB|O)[+-]$")
    blood_component: str = "Whole Blood"
    units_required: int = Field(..., ge=1, le=50)
    urgency_level: str = Field(..., pattern="^(CRITICAL|HIGH|MODERATE)$")
    required_by: datetime
    patient_reference_id: str = Field(..., min_length=2, max_length=64)
    clinical_notes: Optional[str] = None
    publish_immediately: bool = True


class EmergencyStatusUpdate(BaseModel):
    status: str = Field(
        ...,
        pattern="^(CREATED|PUBLISHED|RESPONSES_RECEIVED|CONFIRMED|FULFILLED|CANCELLED|EXPIRED)$",
    )
    is_escalated: Optional[bool] = None


# --- Patient ---
class PatientCreate(BaseModel):
    patient_reference_id: str = Field(..., min_length=2, max_length=64)
    blood_group: str = Field(..., pattern="^(A|B|AB|O)[+-]$")
    blood_component: str = "Whole Blood"
    clinical_notes: Optional[str] = None
    status: str = "ACTIVE"


# --- Blood Inventory ---
class InventoryCreate(BaseModel):
    batch_code: str = Field(..., min_length=3, max_length=64)
    blood_group: str = Field(..., pattern="^(A|B|AB|O)[+-]$")
    blood_component: str = "Whole Blood"
    available_units: int = Field(..., ge=0, le=500)
    collection_date: datetime
    expiry_date: datetime


class InventoryAction(BaseModel):
    action: str = Field(..., pattern="^(ADD|UPDATE|RESERVE|ISSUE|RELEASE|QUARANTINE|EXPIRE)$")
    units: int = Field(..., ge=1, le=500)
    emergency_id: Optional[UUID] = None
    notes: Optional[str] = None


# --- NGO ---
class CampCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: Optional[str] = None
    venue: str = Field(..., min_length=3, max_length=255)
    city: str = Field(..., min_length=2, max_length=100)
    latitude: float = 12.9716
    longitude: float = 77.5946
    start_time: datetime
    end_time: datetime
    target_units: int = Field(50, ge=5, le=1000)


class VolunteerCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    phone: str = Field(..., min_length=10, max_length=20)
    email: Optional[EmailStr] = None
    city: str = Field(..., min_length=2, max_length=100)
    role_title: str = "Field Coordinator"


class VolunteerStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(PENDING|APPROVED|REJECTED)$")


class CampaignCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    announcement: str = Field(..., min_length=5)
    city: str = Field(..., min_length=2, max_length=100)
    target_participants: int = Field(100, ge=10, le=10000)


class PartnershipCreate(BaseModel):
    partner_type: str = Field(..., pattern="^(HOSPITAL|BLOOD_BANK)$")
    partner_id: UUID
    notes: Optional[str] = None


class PartnershipStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(PENDING|APPROVED|REJECTED)$")


# --- AI ---
class MatchingRequest(BaseModel):
    emergency_id: UUID
    max_distance_km: float = Field(25.0, ge=1.0, le=200.0)
