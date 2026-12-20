import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest

os.environ["DATABASE_URL"] = "sqlite:///./test_lifeconnect.db"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402
from app.database.seed import seed_demo_data  # noqa: E402
from app.database.session import Base, SessionLocal, engine  # noqa: E402


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    if os.path.exists("./test_lifeconnect.db"):
        os.remove("./test_lifeconnect.db")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    yield
    engine.dispose()
    if os.path.exists("./test_lifeconnect.db"):
        try:
            os.remove("./test_lifeconnect.db")
        except PermissionError:
            pass


def _req(method: str, url: str, **kwargs) -> httpx.Response:
    async def _do():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
            return await ac.request(method, url, **kwargs)

    return asyncio.run(_do())


def _login(email: str, password: str = "LifeConnect@2026") -> dict:
    res = _req("POST", "/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()


def test_health():
    res = _req("GET", "/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_unauthenticated_blocked():
    assert _req("GET", "/api/v1/donors/me").status_code == 401
    assert _req("GET", "/api/v1/hospitals/patients").status_code == 401
    assert _req("GET", "/api/v1/inventory").status_code == 401


def test_donor_registration_and_rbac():
    reg = _req(
        "POST",
        "/api/v1/auth/register/donor",
        json={
            "full_name": "Test Donor",
            "email": "test.donor@example.in",
            "phone": "+919800012345",
            "password": "StrongPassword123!",
            "blood_group": "A+",
            "age": 25,
            "city": "Bengaluru",
            "health_data_consent": True,
            "privacy_policy_accepted": True,
            "terms_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = _req("GET", "/api/v1/donors/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["medically_verified_eligible"] is False

    avail = _req("PATCH", "/api/v1/donors/me/availability", json={"is_available": False}, headers=headers)
    assert avail.status_code == 200
    assert avail.json()["is_available"] is False

    # Donor CANNOT access patient records or blood bank inventory
    assert _req("GET", "/api/v1/hospitals/patients", headers=headers).status_code == 403
    assert _req("GET", "/api/v1/inventory", headers=headers).status_code == 403


def test_hospital_emergency_and_ai_matching():
    hosp_auth = _login("hospital@demo.lifeconnect.in")
    headers = {"Authorization": f"Bearer {hosp_auth['access_token']}"}

    em_res = _req(
        "POST",
        "/api/v1/emergencies",
        json={
            "blood_group": "O-",
            "blood_component": "Packed RBC",
            "units_required": 2,
            "urgency_level": "CRITICAL",
            "required_by": (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat(),
            "patient_reference_id": "PAT-TEST-991",
            "clinical_notes": "Urgent trauma support",
            "publish_immediately": True,
        },
        headers=headers,
    )
    assert em_res.status_code == 201, em_res.text
    em_id = em_res.json()["id"]
    assert em_res.json()["status"] == "PUBLISHED"

    # Invalid transition directly to FULFILLED from PUBLISHED must fail
    bad_trans = _req(
        "PATCH",
        f"/api/v1/emergencies/{em_id}/status",
        json={"status": "FULFILLED"},
        headers=headers,
    )
    assert bad_trans.status_code == 400

    # AI Matching
    match_res = _req(
        "POST",
        "/api/v1/ai/matching",
        json={"emergency_id": em_id, "max_distance_km": 50.0},
        headers=headers,
    )
    assert match_res.status_code == 200, match_res.text
    assert match_res.json()["total_candidates"] >= 1
    assert "clinical_disclaimer" in match_res.json()

    # Valid transition PUBLISHED -> CONFIRMED -> FULFILLED
    assert (
        _req("PATCH", f"/api/v1/emergencies/{em_id}/status", json={"status": "CONFIRMED"}, headers=headers).status_code
        == 200
    )
    assert (
        _req("PATCH", f"/api/v1/emergencies/{em_id}/status", json={"status": "FULFILLED"}, headers=headers).status_code
        == 200
    )


def test_blood_bank_inventory_and_ai_forecast():
    bb_auth = _login("bloodbank@demo.lifeconnect.in")
    headers = {"Authorization": f"Bearer {bb_auth['access_token']}"}

    inv = _req("GET", "/api/v1/inventory", headers=headers)
    assert inv.status_code == 200
    items = inv.json()["items"]
    assert len(items) >= 1
    batch_id = items[0]["id"]
    initial_avail = items[0]["available_units"]

    res = _req(
        "POST",
        f"/api/v1/inventory/{batch_id}/action",
        json={"action": "RESERVE", "units": 1, "notes": "Test reservation"},
        headers=headers,
    )
    assert res.status_code == 200
    assert res.json()["available_units"] == initial_avail - 1
    assert res.json()["reserved_units"] >= 1

    fc = _req("GET", "/api/v1/ai/forecast", headers=headers)
    assert fc.status_code == 200
    assert fc.json()["is_synthetic_demo"] is True
    assert len(fc.json()["forecasts"]) == 8


def test_ngo_workflows():
    ngo_auth = _login("ngo@demo.lifeconnect.in")
    headers = {"Authorization": f"Bearer {ngo_auth['access_token']}"}

    camp = _req(
        "POST",
        "/api/v1/ngos/camps",
        json={
            "title": "Koramangala Weekend Drive",
            "venue": "Koramangala Indoor Stadium",
            "city": "Bengaluru",
            "start_time": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
            "end_time": (datetime.now(timezone.utc) + timedelta(days=5, hours=6)).isoformat(),
            "target_units": 60,
        },
        headers=headers,
    )
    assert camp.status_code == 201

    vol = _req(
        "POST",
        "/api/v1/ngos/volunteers",
        json={"full_name": "Kiran Rao", "phone": "+919988776655", "city": "Bengaluru"},
        headers=headers,
    )
    assert vol.status_code == 201
    vol_id = vol.json()["id"]

    approve = _req("PATCH", f"/api/v1/ngos/volunteers/{vol_id}", json={"status": "APPROVED"}, headers=headers)
    assert approve.status_code == 200
    assert approve.json()["status"] == "APPROVED"


def test_unverified_institution_blocked_from_emergency():
    reg = _req(
        "POST",
        "/api/v1/auth/register/institution",
        json={
            "full_name": "Pending Rep",
            "email": "pending.hosp@example.in",
            "phone": "+919800099988",
            "password": "StrongPassword123!",
            "role": "HOSPITAL",
            "organization_name": "Unverified Clinic",
            "registration_number": "KA-UNVER-001",
            "address": "MG Road, Bengaluru",
            "city": "Bengaluru",
            "authorised_representative": "Pending Rep",
        },
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    em_res = _req(
        "POST",
        "/api/v1/emergencies",
        json={
            "blood_group": "O+",
            "blood_component": "Whole Blood",
            "units_required": 1,
            "urgency_level": "HIGH",
            "required_by": (datetime.now(timezone.utc) + timedelta(hours=6)).isoformat(),
            "patient_reference_id": "PAT-UNVER-1",
            "publish_immediately": True,
        },
        headers=headers,
    )
    assert em_res.status_code == 403


def test_google_signin_unconfigured_returns_503():
    res = _req("POST", "/api/v1/auth/google", json={"id_token": "dummy"})
    assert res.status_code == 503
