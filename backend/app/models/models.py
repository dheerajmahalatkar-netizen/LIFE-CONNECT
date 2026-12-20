import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    phone = Column(String(20), unique=True, nullable=False, index=True)
    full_name = Column(String(150), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, index=True)  # DONOR, HOSPITAL, BLOOD_BANK, NGO, ADMIN
    language = Column(String(10), default="en", nullable=False)  # en | kn
    is_active = Column(Boolean, default=True, nullable=False)
    is_phone_verified = Column(Boolean, default=False, nullable=False)
    is_email_verified = Column(Boolean, default=False, nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False)

    donor_profile = relationship("DonorProfile", back_populates="user", uselist=False)
    hospital_profile = relationship("HospitalProfile", back_populates="user", uselist=False)
    blood_bank_profile = relationship("BloodBankProfile", back_populates="user", uselist=False)
    ngo_profile = relationship("NGOProfile", back_populates="user", uselist=False)
    consents = relationship("UserConsent", back_populates="user")
    notifications = relationship("Notification", back_populates="user")


class UserConsent(Base, TimestampMixin):
    __tablename__ = "user_consents"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    health_data_consent = Column(Boolean, default=False, nullable=False)
    privacy_policy_accepted = Column(Boolean, default=False, nullable=False)
    terms_accepted = Column(Boolean, default=False, nullable=False)
    consent_version = Column(String(20), default="v1.0-dpdp", nullable=False)
    ip_address = Column(String(64), nullable=True)

    user = relationship("User", back_populates="consents")


class DonorProfile(Base, TimestampMixin):
    __tablename__ = "donor_profiles"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    blood_group = Column(String(5), nullable=False, index=True)
    age = Column(Integer, nullable=False)
    gender = Column(String(20), nullable=True)
    height_cm = Column(Float, nullable=True)
    weight_kg = Column(Float, nullable=True)
    city = Column(String(100), nullable=False, index=True)
    locality = Column(String(150), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    share_location = Column(Boolean, default=True, nullable=False)
    is_available = Column(Boolean, default=True, nullable=False, index=True)
    availability_updated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    notify_sms = Column(Boolean, default=True, nullable=False)
    notify_push = Column(Boolean, default=True, nullable=False)
    notify_emergency_only = Column(Boolean, default=False, nullable=False)
    medical_conditions = Column(Text, nullable=True)
    medical_history = Column(Text, nullable=True)
    emergency_contact_name = Column(String(150), nullable=True)
    emergency_contact_phone = Column(String(20), nullable=True)
    last_donation_date = Column(DateTime(timezone=True), nullable=True)
    next_eligible_date = Column(DateTime(timezone=True), nullable=True)
    medically_verified_eligible = Column(Boolean, default=False, nullable=False)
    total_donations = Column(Integer, default=0, nullable=False)

    user = relationship("User", back_populates="donor_profile")
    responses = relationship("DonorResponse", back_populates="donor")
    donations = relationship("DonationHistory", back_populates="donor")


class HospitalProfile(Base, TimestampMixin):
    __tablename__ = "hospital_profiles"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    hospital_name = Column(String(200), nullable=False, index=True)
    registration_number = Column(String(100), unique=True, nullable=False)
    license_number = Column(String(100), nullable=False)
    address = Column(Text, nullable=False)
    city = Column(String(100), nullable=False, index=True)
    latitude = Column(Float, nullable=False, default=12.9716)
    longitude = Column(Float, nullable=False, default=77.5946)
    contact_phone = Column(String(20), nullable=False)
    contact_email = Column(String(255), nullable=False)
    authorised_representative = Column(String(150), nullable=False)
    verification_status = Column(String(20), default="PENDING", nullable=False, index=True)  # PENDING, VERIFIED, REJECTED
    document_ref = Column(String(255), nullable=True)

    user = relationship("User", back_populates="hospital_profile")
    emergencies = relationship("EmergencyRequest", back_populates="hospital")
    patients = relationship("PatientRecord", back_populates="hospital")


class BloodBankProfile(Base, TimestampMixin):
    __tablename__ = "blood_bank_profiles"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    bank_name = Column(String(200), nullable=False, index=True)
    license_number = Column(String(100), unique=True, nullable=False)
    address = Column(Text, nullable=False)
    city = Column(String(100), nullable=False, index=True)
    latitude = Column(Float, nullable=False, default=12.9716)
    longitude = Column(Float, nullable=False, default=77.5946)
    contact_phone = Column(String(20), nullable=False)
    contact_email = Column(String(255), nullable=False)
    authorised_representative = Column(String(150), nullable=False)
    verification_status = Column(String(20), default="PENDING", nullable=False, index=True)
    is_24x7 = Column(Boolean, default=True, nullable=False)

    user = relationship("User", back_populates="blood_bank_profile")
    inventory_items = relationship("BloodInventory", back_populates="blood_bank")


class NGOProfile(Base, TimestampMixin):
    __tablename__ = "ngo_profiles"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    ngo_name = Column(String(200), nullable=False, index=True)
    registration_number = Column(String(100), unique=True, nullable=False)
    address = Column(Text, nullable=False)
    city = Column(String(100), nullable=False, index=True)
    latitude = Column(Float, nullable=False, default=12.9716)
    longitude = Column(Float, nullable=False, default=77.5946)
    contact_phone = Column(String(20), nullable=False)
    contact_email = Column(String(255), nullable=False)
    authorised_representative = Column(String(150), nullable=False)
    focus_area = Column(String(200), nullable=True)
    verification_status = Column(String(20), default="PENDING", nullable=False, index=True)

    user = relationship("User", back_populates="ngo_profile")
    camps = relationship("DonationCamp", back_populates="ngo")
    volunteers = relationship("Volunteer", back_populates="ngo")
    campaigns = relationship("NGOCampaign", back_populates="ngo")


class InstitutionVerification(Base, TimestampMixin):
    __tablename__ = "institution_verifications"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_type = Column(String(30), nullable=False)  # HOSPITAL, BLOOD_BANK, NGO
    institution_id = Column(Uuid(as_uuid=True), nullable=False, index=True)
    document_name = Column(String(255), nullable=False)
    document_hash = Column(String(128), nullable=True)
    status = Column(String(20), default="PENDING", nullable=False)
    reviewer_notes = Column(Text, nullable=True)
    reviewed_by = Column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=True)


class PatientRecord(Base, TimestampMixin):
    __tablename__ = "patient_records"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    hospital_id = Column(Uuid(as_uuid=True), ForeignKey("hospital_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_reference_id = Column(String(64), nullable=False, index=True)
    blood_group = Column(String(5), nullable=False)
    blood_component = Column(String(40), nullable=False)
    clinical_notes = Column(Text, nullable=True)
    status = Column(String(30), default="ACTIVE", nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False)

    hospital = relationship("HospitalProfile", back_populates="patients")

    __table_args__ = (
        UniqueConstraint("hospital_id", "patient_reference_id", name="uq_hospital_patient_ref"),
    )


class EmergencyRequest(Base, TimestampMixin):
    __tablename__ = "emergency_requests"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_code = Column(String(32), unique=True, nullable=False, index=True)
    hospital_id = Column(Uuid(as_uuid=True), ForeignKey("hospital_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    patient_record_id = Column(Uuid(as_uuid=True), ForeignKey("patient_records.id", ondelete="SET NULL"), nullable=True)
    patient_reference_id = Column(String(64), nullable=False)
    blood_group = Column(String(5), nullable=False, index=True)
    blood_component = Column(String(40), nullable=False, default="Whole Blood")
    units_required = Column(Integer, nullable=False)
    units_confirmed = Column(Integer, default=0, nullable=False)
    urgency_level = Column(String(20), nullable=False, index=True)  # CRITICAL, HIGH, MODERATE
    required_by = Column(DateTime(timezone=True), nullable=False)
    clinical_notes = Column(Text, nullable=True)  # Restricted to hospital/blood_bank/admin
    status = Column(String(30), default="CREATED", nullable=False, index=True)
    is_escalated = Column(Boolean, default=False, nullable=False)
    city = Column(String(100), nullable=False, index=True)
    latitude = Column(Float, nullable=False, default=12.9716)
    longitude = Column(Float, nullable=False, default=77.5946)

    hospital = relationship("HospitalProfile", back_populates="emergencies")
    donor_responses = relationship("DonorResponse", back_populates="emergency")

    __table_args__ = (
        CheckConstraint("units_required > 0", name="ck_emergency_units_positive"),
        CheckConstraint("units_confirmed >= 0", name="ck_emergency_confirmed_non_neg"),
    )


class DonorResponse(Base, TimestampMixin):
    __tablename__ = "donor_responses"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    emergency_id = Column(Uuid(as_uuid=True), ForeignKey("emergency_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    donor_id = Column(Uuid(as_uuid=True), ForeignKey("donor_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(30), default="ACCEPTED", nullable=False)  # ACCEPTED, DECLINED, COMPLETED, CANCELLED
    notes = Column(Text, nullable=True)
    responded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    emergency = relationship("EmergencyRequest", back_populates="donor_responses")
    donor = relationship("DonorProfile", back_populates="responses")

    __table_args__ = (
        UniqueConstraint("emergency_id", "donor_id", name="uq_emergency_donor_response"),
    )


class BloodInventory(Base, TimestampMixin):
    __tablename__ = "blood_inventory"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    blood_bank_id = Column(Uuid(as_uuid=True), ForeignKey("blood_bank_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_code = Column(String(64), unique=True, nullable=False, index=True)
    blood_group = Column(String(5), nullable=False, index=True)
    blood_component = Column(String(40), nullable=False, index=True)
    available_units = Column(Integer, default=0, nullable=False)
    reserved_units = Column(Integer, default=0, nullable=False)
    quarantined_units = Column(Integer, default=0, nullable=False)
    expired_units = Column(Integer, default=0, nullable=False)
    collection_date = Column(DateTime(timezone=True), nullable=False)
    expiry_date = Column(DateTime(timezone=True), nullable=False, index=True)

    blood_bank = relationship("BloodBankProfile", back_populates="inventory_items")
    transactions = relationship("BloodInventoryTransaction", back_populates="inventory")

    __table_args__ = (
        CheckConstraint("available_units >= 0", name="ck_inv_available_non_neg"),
        CheckConstraint("reserved_units >= 0", name="ck_inv_reserved_non_neg"),
        CheckConstraint("quarantined_units >= 0", name="ck_inv_quarantined_non_neg"),
        CheckConstraint("expired_units >= 0", name="ck_inv_expired_non_neg"),
    )


class BloodInventoryTransaction(Base, TimestampMixin):
    __tablename__ = "blood_inventory_transactions"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    inventory_id = Column(Uuid(as_uuid=True), ForeignKey("blood_inventory.id", ondelete="CASCADE"), nullable=False, index=True)
    blood_bank_id = Column(Uuid(as_uuid=True), ForeignKey("blood_bank_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    emergency_id = Column(Uuid(as_uuid=True), ForeignKey("emergency_requests.id", ondelete="SET NULL"), nullable=True)
    action = Column(String(30), nullable=False)  # ADD, UPDATE, RESERVE, ISSUE, RELEASE, QUARANTINE, EXPIRE
    units_delta = Column(Integer, nullable=False)
    performed_by = Column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False)
    notes = Column(Text, nullable=True)

    inventory = relationship("BloodInventory", back_populates="transactions")


class DonationHistory(Base, TimestampMixin):
    __tablename__ = "donation_history"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    donor_id = Column(Uuid(as_uuid=True), ForeignKey("donor_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    location_name = Column(String(200), nullable=False)
    city = Column(String(100), nullable=False)
    blood_component = Column(String(40), default="Whole Blood", nullable=False)
    units = Column(Integer, default=1, nullable=False)
    donation_date = Column(DateTime(timezone=True), nullable=False)
    status = Column(String(30), default="VERIFIED", nullable=False)  # VERIFIED, PENDING_MEDICAL_CHECK
    verified_by_clinician = Column(Boolean, default=True, nullable=False)

    donor = relationship("DonorProfile", back_populates="donations")


class DonationCamp(Base, TimestampMixin):
    __tablename__ = "donation_camps"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ngo_id = Column(Uuid(as_uuid=True), ForeignKey("ngo_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    venue = Column(String(255), nullable=False)
    city = Column(String(100), nullable=False, index=True)
    latitude = Column(Float, nullable=False, default=12.9716)
    longitude = Column(Float, nullable=False, default=77.5946)
    start_time = Column(DateTime(timezone=True), nullable=False)
    end_time = Column(DateTime(timezone=True), nullable=False)
    target_units = Column(Integer, default=50, nullable=False)
    registered_donors = Column(Integer, default=0, nullable=False)
    status = Column(String(20), default="SCHEDULED", nullable=False)  # SCHEDULED, ACTIVE, COMPLETED, CANCELLED

    ngo = relationship("NGOProfile", back_populates="camps")


class Volunteer(Base, TimestampMixin):
    __tablename__ = "volunteers"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ngo_id = Column(Uuid(as_uuid=True), ForeignKey("ngo_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    full_name = Column(String(150), nullable=False)
    phone = Column(String(20), nullable=False)
    email = Column(String(255), nullable=True)
    city = Column(String(100), nullable=False)
    role_title = Column(String(100), default="Field Coordinator", nullable=False)
    status = Column(String(20), default="PENDING", nullable=False)  # PENDING, APPROVED, REJECTED

    ngo = relationship("NGOProfile", back_populates="volunteers")


class NGOCampaign(Base, TimestampMixin):
    __tablename__ = "ngo_campaigns"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ngo_id = Column(Uuid(as_uuid=True), ForeignKey("ngo_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    announcement = Column(Text, nullable=False)
    city = Column(String(100), nullable=False)
    participants_count = Column(Integer, default=0, nullable=False)
    target_participants = Column(Integer, default=100, nullable=False)
    status = Column(String(20), default="ACTIVE", nullable=False)  # ACTIVE, PAUSED, COMPLETED

    ngo = relationship("NGOProfile", back_populates="campaigns")


class Partnership(Base, TimestampMixin):
    __tablename__ = "partnerships"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ngo_id = Column(Uuid(as_uuid=True), ForeignKey("ngo_profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    partner_type = Column(String(20), nullable=False)  # HOSPITAL, BLOOD_BANK
    partner_id = Column(Uuid(as_uuid=True), nullable=False, index=True)
    partner_name = Column(String(200), nullable=False)
    status = Column(String(20), default="PENDING", nullable=False)  # PENDING, APPROVED, REJECTED
    notes = Column(Text, nullable=True)


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    title_kn = Column(String(200), nullable=True)
    message = Column(Text, nullable=False)
    message_kn = Column(Text, nullable=True)
    category = Column(String(30), default="SYSTEM", nullable=False)  # EMERGENCY, INVENTORY, CAMP, SYSTEM
    reference_id = Column(String(64), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)

    user = relationship("User", back_populates="notifications")


class AuditLog(Base, TimestampMixin):
    __tablename__ = "audit_logs"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    actor_role = Column(String(20), nullable=True)
    action = Column(String(100), nullable=False, index=True)
    resource_type = Column(String(50), nullable=False)
    resource_id = Column(String(64), nullable=True)
    details = Column(Text, nullable=True)
    ip_address = Column(String(64), nullable=True)


Index("ix_emergency_status_city", EmergencyRequest.status, EmergencyRequest.city)
Index("ix_inventory_bank_group", BloodInventory.blood_bank_id, BloodInventory.blood_group)
