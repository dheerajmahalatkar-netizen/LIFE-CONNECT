from datetime import datetime, timedelta, timezone
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, require_roles
from app.database.session import get_db
from app.models.models import (
    BloodBankProfile,
    BloodInventory,
    BloodInventoryTransaction,
    EmergencyRequest,
    User,
)
from app.schemas.schemas import InventoryAction, InventoryCreate
from app.services.audit_service import log_audit_event
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/inventory", tags=["Blood Bank & Inventory"])


def _serialize_inventory(item: BloodInventory) -> dict:
    now = datetime.now(timezone.utc)
    exp = item.expiry_date
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    is_expired = exp <= now
    is_expiring_soon = not is_expired and exp <= now + timedelta(days=5)
    effective_available = 0 if is_expired else item.available_units

    return {
        "id": str(item.id),
        "blood_bank_id": str(item.blood_bank_id),
        "batch_code": item.batch_code,
        "blood_group": item.blood_group,
        "blood_component": item.blood_component,
        "available_units": effective_available,
        "reserved_units": item.reserved_units,
        "quarantined_units": item.quarantined_units,
        "expired_units": item.expired_units + (item.available_units if is_expired else 0),
        "collection_date": item.collection_date.isoformat(),
        "expiry_date": item.expiry_date.isoformat(),
        "is_expired": is_expired,
        "is_expiring_soon": is_expiring_soon,
    }


@router.get("/blood-banks")
def list_blood_banks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    banks = db.query(BloodBankProfile).all()
    return {
        "items": [
            {
                "id": str(b.id),
                "name": b.bank_name,
                "city": b.city,
                "address": b.address,
                "contact_phone": b.contact_phone,
                "latitude": b.latitude,
                "longitude": b.longitude,
                "is_24x7": b.is_24x7,
                "verification_status": b.verification_status,
            }
            for b in banks
        ]
    }


@router.get("")
def list_inventory(
    current_user: User = Depends(require_roles("BLOOD_BANK", "HOSPITAL", "ADMIN")),
    db: Session = Depends(get_db),
):
    query = db.query(BloodInventory)
    if current_user.role == "BLOOD_BANK" and current_user.blood_bank_profile:
        query = query.filter(BloodInventory.blood_bank_id == current_user.blood_bank_profile.id)

    items = query.order_by(BloodInventory.expiry_date.asc()).all()
    serialized = [_serialize_inventory(i) for i in items]

    summary: dict[str, int] = {}
    for s in serialized:
        bg = s["blood_group"]
        summary[bg] = summary.get(bg, 0) + s["available_units"]

    low_stock_alerts = [bg for bg, total in summary.items() if total < 5]

    return {
        "items": serialized,
        "group_summary": summary,
        "low_stock_alerts": low_stock_alerts,
    }


@router.post("", status_code=201)
async def add_inventory_batch(
    payload: InventoryCreate,
    current_user: User = Depends(require_roles("BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    bank = current_user.blood_bank_profile
    if not bank:
        bank = db.query(BloodBankProfile).first()
    if not bank:
        raise HTTPException(status_code=400, detail="No blood bank profile found.")

    if db.query(BloodInventory).filter(BloodInventory.batch_code == payload.batch_code).first():
        raise HTTPException(status_code=409, detail="Batch code already exists.")

    item = BloodInventory(
        blood_bank_id=bank.id,
        batch_code=payload.batch_code,
        blood_group=payload.blood_group,
        blood_component=payload.blood_component,
        available_units=payload.available_units,
        collection_date=payload.collection_date,
        expiry_date=payload.expiry_date,
    )
    db.add(item)
    db.flush()

    db.add(
        BloodInventoryTransaction(
            inventory_id=item.id,
            blood_bank_id=bank.id,
            action="ADD",
            units_delta=payload.available_units,
            performed_by=current_user.id,
            notes=f"Initial batch {payload.batch_code} added",
        )
    )
    db.commit()
    db.refresh(item)

    await ws_manager.broadcast({"type": "INVENTORY_UPDATE", "blood_group": item.blood_group})
    return _serialize_inventory(item)


@router.post("/{inventory_id}/action")
async def perform_inventory_action(
    inventory_id: UUID,
    payload: InventoryAction,
    current_user: User = Depends(require_roles("BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    item = db.query(BloodInventory).filter(BloodInventory.id == inventory_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Inventory batch not found")

    if current_user.role == "BLOOD_BANK" and current_user.blood_bank_profile:
        if item.blood_bank_id != current_user.blood_bank_profile.id:
            raise HTTPException(status_code=403, detail="Cannot modify another blood bank's inventory")

    units = payload.units
    action = payload.action

    if action == "ADD":
        item.available_units += units
    elif action == "UPDATE":
        item.available_units = units
    elif action == "RESERVE":
        if item.available_units < units:
            raise HTTPException(status_code=400, detail="Insufficient available units to reserve")
        item.available_units -= units
        item.reserved_units += units
    elif action == "RELEASE":
        if item.reserved_units < units:
            raise HTTPException(status_code=400, detail="Insufficient reserved units to release")
        item.reserved_units -= units
        item.available_units += units
    elif action == "ISSUE":
        if item.reserved_units >= units:
            item.reserved_units -= units
        elif item.available_units >= units:
            item.available_units -= units
        else:
            raise HTTPException(status_code=400, detail="Insufficient stock to issue")
        if payload.emergency_id:
            em = db.query(EmergencyRequest).filter(EmergencyRequest.id == payload.emergency_id).first()
            if em:
                em.units_confirmed = min(em.units_required, em.units_confirmed + units)
                if em.units_confirmed >= em.units_required:
                    em.status = "CONFIRMED"
    elif action == "QUARANTINE":
        if item.available_units < units:
            raise HTTPException(status_code=400, detail="Insufficient available units to quarantine")
        item.available_units -= units
        item.quarantined_units += units
    elif action == "EXPIRE":
        if item.available_units < units:
            raise HTTPException(status_code=400, detail="Insufficient available units to mark expired")
        item.available_units -= units
        item.expired_units += units

    db.add(
        BloodInventoryTransaction(
            inventory_id=item.id,
            blood_bank_id=item.blood_bank_id,
            emergency_id=payload.emergency_id,
            action=action,
            units_delta=units,
            performed_by=current_user.id,
            notes=payload.notes,
        )
    )
    db.commit()
    db.refresh(item)

    log_audit_event(
        db,
        action=f"INVENTORY_{action}",
        resource_type="BloodInventory",
        resource_id=str(item.id),
        actor_user_id=current_user.id,
        actor_role=current_user.role,
        details=f"units={units}",
    )

    await ws_manager.broadcast({"type": "INVENTORY_UPDATE", "blood_group": item.blood_group})
    return _serialize_inventory(item)


@router.get("/transactions")
def list_inventory_transactions(
    current_user: User = Depends(require_roles("BLOOD_BANK", "ADMIN")),
    db: Session = Depends(get_db),
):
    query = db.query(BloodInventoryTransaction)
    if current_user.role == "BLOOD_BANK" and current_user.blood_bank_profile:
        query = query.filter(BloodInventoryTransaction.blood_bank_id == current_user.blood_bank_profile.id)
    txs = query.order_by(BloodInventoryTransaction.created_at.desc()).limit(100).all()
    return {
        "items": [
            {
                "id": str(t.id),
                "inventory_id": str(t.inventory_id),
                "action": t.action,
                "units_delta": t.units_delta,
                "notes": t.notes,
                "created_at": t.created_at.isoformat(),
            }
            for t in txs
        ]
    }
