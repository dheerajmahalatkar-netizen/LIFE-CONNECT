import math
from typing import Any, List
from app.models.models import DonorProfile, EmergencyRequest

# Medically standard compatibility rules for RBC / Whole Blood (recipient -> compatible donor groups)
RBC_COMPATIBILITY: dict[str, list[str]] = {
    "O-": ["O-"],
    "O+": ["O-", "O+"],
    "A-": ["O-", "A-"],
    "A+": ["O-", "O+", "A-", "A+"],
    "B-": ["O-", "B-"],
    "B+": ["O-", "O+", "B-", "B+"],
    "AB-": ["O-", "A-", "B-", "AB-"],
    "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
}

# Plasma compatibility (recipient -> compatible donor groups)
PLASMA_COMPATIBILITY: dict[str, list[str]] = {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A-", "A+", "AB-", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B-", "B+", "AB-", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"],
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def get_compatible_donor_groups(recipient_group: str, component: str) -> list[str]:
    comp_lower = (component or "Whole Blood").lower()
    if "plasma" in comp_lower:
        return PLASMA_COMPATIBILITY.get(recipient_group, [recipient_group])
    return RBC_COMPATIBILITY.get(recipient_group, [recipient_group])


def rank_matching_donors(
    emergency: EmergencyRequest,
    donors: List[DonorProfile],
    existing_responses: dict[str, str],
    max_distance_km: float = 25.0,
) -> dict[str, Any]:
    compatible_groups = get_compatible_donor_groups(emergency.blood_group, emergency.blood_component)
    candidates: list[dict[str, Any]] = []

    for donor in donors:
        if not donor.is_available:
            continue
        if donor.blood_group not in compatible_groups:
            continue

        d_lat = donor.latitude if (donor.share_location and donor.latitude is not None) else emergency.latitude
        d_lon = donor.longitude if (donor.share_location and donor.longitude is not None) else emergency.longitude
        distance_km = round(haversine_km(emergency.latitude, emergency.longitude, d_lat, d_lon), 1)

        if donor.share_location and donor.latitude is not None and distance_km > max_distance_km:
            continue

        score = 0.0
        reasons: list[str] = []

        # Exact blood group match gets priority
        if donor.blood_group == emergency.blood_group:
            score += 40.0
            reasons.append(f"Exact {donor.blood_group} blood group match")
        else:
            score += 25.0
            reasons.append(f"ABO/Rh compatible ({donor.blood_group} for {emergency.blood_group} {emergency.blood_component})")

        # Distance score (closer = higher)
        dist_score = max(0.0, 30.0 - (distance_km * 1.1))
        score += dist_score
        if donor.share_location and donor.latitude is not None:
            reasons.append(f"~{distance_km} km from hospital")
        else:
            reasons.append(f"Located in {donor.city} (exact coordinates hidden by privacy setting)")

        # Notification readiness
        if donor.notify_push or donor.notify_sms:
            score += 15.0
            reasons.append("Instant notification enabled")

        # Clinical verification & experience
        if donor.medically_verified_eligible:
            score += 10.0
            reasons.append("Prior clinical eligibility verified")
        if donor.total_donations > 0:
            score += min(5.0, float(donor.total_donations))
            reasons.append(f"{donor.total_donations} previous verified donation(s)")

        response_status = existing_responses.get(str(donor.id), "NOT_NOTIFIED")

        candidates.append(
            {
                "donor_id": str(donor.id),
                "donor_name": donor.user.full_name if donor.user else "Registered Donor",
                "blood_group": donor.blood_group,
                "city": donor.city,
                "locality": donor.locality or donor.city,
                "approx_distance_km": distance_km if donor.share_location else None,
                "is_available": donor.is_available,
                "match_score": round(score, 1),
                "match_reasons": reasons,
                "notification_status": "SENT" if response_status != "NOT_NOTIFIED" else "READY",
                "response_status": response_status,
            }
        )

    candidates.sort(key=lambda c: c["match_score"], reverse=True)

    return {
        "emergency_id": str(emergency.id),
        "request_code": emergency.request_code,
        "required_blood_group": emergency.blood_group,
        "required_component": emergency.blood_component,
        "compatible_groups": compatible_groups,
        "candidates": candidates,
        "total_candidates": len(candidates),
        "clinical_disclaimer": (
            "AI ranking is an operational decision-support tool only. Final medical compatibility, "
            "donor eligibility screening, and laboratory crossmatching must be performed by qualified "
            "medical professionals prior to donation or transfusion."
        ),
    }
