from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.core.security import get_password_hash
from app.models.models import (
    BloodBankProfile,
    BloodInventory,
    DonationCamp,
    DonationHistory,
    DonorProfile,
    EmergencyRequest,
    HospitalProfile,
    NGOCampaign,
    NGOProfile,
    Notification,
    Partnership,
    PatientRecord,
    User,
    UserConsent,
    Volunteer,
)


def seed_demo_data(db: Session) -> None:
    if db.query(User).first():
        return

    now = datetime.now(timezone.utc)
    demo_pw = get_password_hash("LifeConnect@2026")

    # 1. Donors (Bengaluru, Mysuru, Mangaluru)
    donors_spec = [
        ("arjun.rao@demo.lifeconnect.in", "+919845011111", "Arjun Rao", "O+", 28, "Bengaluru", "Indiranagar", 12.9784, 77.6408, True, 4),
        ("kavya.shetty@demo.lifeconnect.in", "+919845022222", "Kavya Shetty", "O-", 26, "Bengaluru", "Koramangala", 12.9352, 77.6245, True, 3),
        ("rohan.kulkarni@demo.lifeconnect.in", "+919845033333", "Rohan Kulkarni", "A+", 31, "Mysuru", "Vijayanagar", 12.3375, 76.6186, True, 6),
        ("ananya.bhat@demo.lifeconnect.in", "+919845044444", "Ananya Bhat", "B+", 24, "Mangaluru", "Kadri", 12.8856, 74.8559, True, 2),
        ("vikram.gowda@demo.lifeconnect.in", "+919845055555", "Vikram Gowda", "AB-", 34, "Bengaluru", "Jayanagar", 12.9308, 77.5838, False, 5),
    ]

    donor_profiles = []
    for email, phone, name, bg, age, city, loc, lat, lon, avail, total in donors_spec:
        u = User(
            email=email,
            phone=phone,
            full_name=name,
            password_hash=demo_pw,
            role="DONOR",
            language="en",
            is_phone_verified=True,
            is_email_verified=True,
        )
        db.add(u)
        db.flush()
        db.add(UserConsent(user_id=u.id, health_data_consent=True, privacy_policy_accepted=True, terms_accepted=True))
        dp = DonorProfile(
            user_id=u.id,
            blood_group=bg,
            age=age,
            gender="Prefer not to say",
            height_cm=172.0,
            weight_kg=68.0,
            city=city,
            locality=loc,
            latitude=lat,
            longitude=lon,
            is_available=avail,
            medically_verified_eligible=True,
            total_donations=total,
            last_donation_date=now - timedelta(days=110),
            next_eligible_date=now - timedelta(days=20),
        )
        db.add(dp)
        db.flush()
        donor_profiles.append((u, dp))

    # Donation history for Arjun Rao
    db.add_all([
        DonationHistory(
            donor_id=donor_profiles[0][1].id,
            location_name="Manipal Hospital Blood Centre",
            city="Bengaluru",
            blood_component="Whole Blood",
            units=1,
            donation_date=now - timedelta(days=110),
            status="VERIFIED",
        ),
        DonationHistory(
            donor_id=donor_profiles[0][1].id,
            location_name="RedCross Karnataka Mega Camp",
            city="Bengaluru",
            blood_component="Packed RBC",
            units=1,
            donation_date=now - timedelta(days=220),
            status="VERIFIED",
        ),
    ])

    # 2. Hospital
    hosp_user = User(
        email="hospital@demo.lifeconnect.in",
        phone="+918025024444",
        full_name="Dr. Meera Deshpande",
        password_hash=demo_pw,
        role="HOSPITAL",
        is_phone_verified=True,
        is_email_verified=True,
    )
    db.add(hosp_user)
    db.flush()
    hospital = HospitalProfile(
        user_id=hosp_user.id,
        hospital_name="Manipal Hospital Old Airport Road",
        registration_number="KA-BLR-HOSP-2024-001",
        license_number="KPME-BLR-88412",
        address="98, HAL Old Airport Rd, Bengaluru, Karnataka 560017",
        city="Bengaluru",
        latitude=12.9585,
        longitude=77.6488,
        contact_phone="+918025024444",
        contact_email="hospital@demo.lifeconnect.in",
        authorised_representative="Dr. Meera Deshpande",
        verification_status="VERIFIED",
    )
    db.add(hospital)
    db.flush()

    # Patient Records (strictly restricted to Hospital/Admin)
    p1 = PatientRecord(
        hospital_id=hospital.id,
        patient_reference_id="PAT-BLR-4091",
        blood_group="O-",
        blood_component="Packed RBC",
        clinical_notes="Scheduled cardiac surgery; crossmatch required prior to release.",
        status="ACTIVE",
    )
    p2 = PatientRecord(
        hospital_id=hospital.id,
        patient_reference_id="PAT-BLR-4102",
        blood_group="B+",
        blood_component="Platelets",
        clinical_notes="Dengue thrombocytopenia support.",
        status="ACTIVE",
    )
    db.add_all([p1, p2])
    db.flush()

    # 3. Blood Bank
    bb_user = User(
        email="bloodbank@demo.lifeconnect.in",
        phone="+918022265123",
        full_name="Suresh Hegde",
        password_hash=demo_pw,
        role="BLOOD_BANK",
        is_phone_verified=True,
        is_email_verified=True,
    )
    db.add(bb_user)
    db.flush()
    blood_bank = BloodBankProfile(
        user_id=bb_user.id,
        bank_name="Karnataka State Blood Transfusion Centre",
        license_number="KA-SBTC-BLR-109",
        address="Victoria Hospital Campus, Kalasipalya, Bengaluru 560002",
        city="Bengaluru",
        latitude=12.9634,
        longitude=77.5736,
        contact_phone="+918022265123",
        contact_email="bloodbank@demo.lifeconnect.in",
        authorised_representative="Suresh Hegde",
        verification_status="VERIFIED",
        is_24x7=True,
    )
    db.add(blood_bank)
    db.flush()

    # Blood Inventory Batches
    batches = [
        ("KA-BATCH-O-POS-01", "O+", "Whole Blood", 14, 2, 0, 0, -5, 30),
        ("KA-BATCH-O-NEG-01", "O-", "Packed RBC", 3, 1, 0, 0, -8, 25),
        ("KA-BATCH-A-POS-01", "A+", "Whole Blood", 11, 0, 0, 0, -3, 32),
        ("KA-BATCH-A-NEG-01", "A-", "Packed RBC", 2, 0, 1, 0, -10, 4),
        ("KA-BATCH-B-POS-01", "B+", "Platelets", 9, 1, 0, 0, -1, 4),
        ("KA-BATCH-B-NEG-01", "B-", "Plasma", 4, 0, 0, 0, -15, 60),
        ("KA-BATCH-AB-POS-01", "AB+", "Whole Blood", 6, 0, 0, 0, -6, 29),
        ("KA-BATCH-AB-NEG-01", "AB-", "Plasma", 2, 0, 0, 0, -12, 45),
    ]
    for code, bg, comp, avail, res, quar, exp_u, col_d, exp_d in batches:
        db.add(
            BloodInventory(
                blood_bank_id=blood_bank.id,
                batch_code=code,
                blood_group=bg,
                blood_component=comp,
                available_units=avail,
                reserved_units=res,
                quarantined_units=quar,
                expired_units=exp_u,
                collection_date=now + timedelta(days=col_d),
                expiry_date=now + timedelta(days=exp_d),
            )
        )

    # 4. NGO
    ngo_user = User(
        email="ngo@demo.lifeconnect.in",
        phone="+918022264205",
        full_name="Lakshmi Narayanan",
        password_hash=demo_pw,
        role="NGO",
        is_phone_verified=True,
        is_email_verified=True,
    )
    db.add(ngo_user)
    db.flush()
    ngo = NGOProfile(
        user_id=ngo_user.id,
        ngo_name="Karnataka Jeeva Blood & Health Foundation",
        registration_number="KA-NGO-2021-774",
        address="26, Race Course Rd, Madhava Nagar, Bengaluru 560001",
        city="Bengaluru",
        latitude=12.9822,
        longitude=77.5835,
        contact_phone="+918022264205",
        contact_email="ngo@demo.lifeconnect.in",
        authorised_representative="Lakshmi Narayanan",
        focus_area="Voluntary Blood Donation & Rural Health Camps",
        verification_status="VERIFIED",
    )
    db.add(ngo)
    db.flush()

    db.add_all([
        DonationCamp(
            ngo_id=ngo.id,
            title="Bengaluru Tech Park Voluntary Blood Drive",
            description="Open community donation camp with qualified medical officers.",
            venue="Bagmane Tech Park, CV Raman Nagar, Bengaluru",
            city="Bengaluru",
            latitude=12.9801,
            longitude=77.6615,
            start_time=now + timedelta(days=3, hours=9),
            end_time=now + timedelta(days=3, hours=17),
            target_units=80,
            registered_donors=34,
            status="SCHEDULED",
        ),
        DonationCamp(
            ngo_id=ngo.id,
            title="Mysuru University Youth Donation Camp",
            description="Annual youth voluntary blood donation drive.",
            venue="Crawford Hall Grounds, Mysuru",
            city="Mysuru",
            latitude=12.3051,
            longitude=76.6413,
            start_time=now + timedelta(days=7, hours=9),
            end_time=now + timedelta(days=7, hours=16),
            target_units=60,
            registered_donors=21,
            status="SCHEDULED",
        ),
    ])

    db.add_all([
        Volunteer(ngo_id=ngo.id, full_name="Priya Nair", phone="+919900112233", email="priya@demo.in", city="Bengaluru", role_title="Camp Coordinator", status="APPROVED"),
        Volunteer(ngo_id=ngo.id, full_name="Darshan Gowda", phone="+919900445566", email="darshan@demo.in", city="Mysuru", role_title="Donor Outreach", status="PENDING"),
    ])

    db.add(
        NGOCampaign(
            ngo_id=ngo.id,
            title="Monsoon Platelets Awareness Drive",
            announcement="Encouraging healthy repeat donors across Karnataka to register for platelet support.",
            city="Bengaluru",
            participants_count=142,
            target_participants=300,
            status="ACTIVE",
        )
    )

    db.add(
        Partnership(
            ngo_id=ngo.id,
            partner_type="HOSPITAL",
            partner_id=hospital.id,
            partner_name=hospital.hospital_name,
            status="APPROVED",
            notes="Verified emergency & camp coordination partner",
        )
    )

    # 5. Emergency Requests
    em1 = EmergencyRequest(
        request_code="EM-2612-1042",
        hospital_id=hospital.id,
        patient_record_id=p1.id,
        patient_reference_id=p1.patient_reference_id,
        blood_group="O-",
        blood_component="Packed RBC",
        units_required=2,
        units_confirmed=0,
        urgency_level="CRITICAL",
        required_by=now + timedelta(hours=4),
        clinical_notes="Cardiac surgery support",
        status="PUBLISHED",
        city="Bengaluru",
        latitude=hospital.latitude,
        longitude=hospital.longitude,
    )
    em2 = EmergencyRequest(
        request_code="EM-2612-1045",
        hospital_id=hospital.id,
        patient_record_id=p2.id,
        patient_reference_id=p2.patient_reference_id,
        blood_group="O+",
        blood_component="Whole Blood",
        units_required=3,
        units_confirmed=1,
        urgency_level="HIGH",
        required_by=now + timedelta(hours=10),
        clinical_notes="Trauma ward",
        status="RESPONSES_RECEIVED",
        city="Bengaluru",
        latitude=hospital.latitude,
        longitude=hospital.longitude,
    )
    db.add_all([em1, em2])
    db.flush()

    # 6. Initial Notifications
    db.add_all([
        Notification(
            user_id=donor_profiles[0][0].id,
            title="O+ Blood Needed at Manipal Hospital",
            title_kn="ಮಣಿಪಾಲ್ ಆಸ್ಪತ್ರೆಯಲ್ಲಿ O+ ರಕ್ತದ ಅಗತ್ಯವಿದೆ",
            message="3 units of Whole Blood requested in Bengaluru (~3.2 km away).",
            message_kn="ಬೆಂಗಳೂರಿನಲ್ಲಿ 3 ಯೂನಿಟ್ Whole Blood ಅಗತ್ಯವಿದೆ.",
            category="EMERGENCY",
            reference_id=str(em2.id),
        ),
        Notification(
            user_id=donor_profiles[0][0].id,
            title="Upcoming Camp: Bagmane Tech Park",
            title_kn="ಮುಂಬರುವ ಶಿಬಿರ: ಬಾಗ್ಮನೆ ಟೆಕ್ ಪಾರ್ಕ್",
            message="Karnataka Jeeva Foundation is hosting a camp in 3 days.",
            message_kn="ಕರ್ನಾಟಕ ಜೀವ ಫೌಂಡೇಶನ್ 3 ದಿನಗಳಲ್ಲಿ ಶಿಬಿರವನ್ನು ಆಯೋಜಿಸುತ್ತಿದೆ.",
            category="CAMP",
        ),
    ])

    db.commit()
