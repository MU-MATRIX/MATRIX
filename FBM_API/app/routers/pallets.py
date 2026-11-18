import logging

from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy import select

from app.config import settings
from app.dependencies import DB, require_api_key
from app.exceptions import (
    DuplicateError,
    InsufficientWeightError,
    LocationOccupiedError,
    NotFoundError,
    OutOfBoundsError,
)
from app.models import Pallet, Product, Warehouse
from app.schemas import PalletOut, PalletPick, PalletReceive

router = APIRouter(prefix="/pallets", tags=["pallets"])
logger = logging.getLogger("fbm.audit")


def audit_pick(pallet_id: int, picked: float, remaining: float) -> None:
    """Runs after the response is sent (BackgroundTasks)."""
    logger.info("pallet=%s picked=%.2flbs remaining=%.2flbs", pallet_id, picked, remaining)
    if 0 < remaining < settings.low_pallet_weight_lbs:
        logger.warning("pallet=%s is low (%.2f lbs left)", pallet_id, remaining)


@router.post(
    "/receive",
    response_model=PalletOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_api_key)],
    summary="Receive a pallet and put it away at an (x, y, z) location",
    responses={
        404: {"description": "Product or warehouse not found"},
        409: {"description": "Duplicate barcode or location already occupied"},
        422: {"description": "Location outside the warehouse map"},
    },
)
async def receive_pallet(payload: PalletReceive, db: DB):
    if await db.get(Product, payload.product_id) is None:
        raise NotFoundError(f"Product {payload.product_id} not found")
    warehouse = await db.get(Warehouse, payload.warehouse_id)
    if warehouse is None:
        raise NotFoundError(f"Warehouse {payload.warehouse_id} not found")

    if not (
        payload.x <= warehouse.max_x and payload.y <= warehouse.max_y and payload.z <= warehouse.max_z
    ):
        raise OutOfBoundsError(
            f"({payload.x}, {payload.y}, {payload.z}) is outside warehouse bounds "
            f"({warehouse.max_x}, {warehouse.max_y}, {warehouse.max_z})"
        )

    if await db.scalar(select(Pallet.id).where(Pallet.barcode == payload.barcode)):
        raise DuplicateError(f"Barcode {payload.barcode} already exists")

    occupied = await db.scalar(
        select(Pallet.id).where(
            Pallet.warehouse_id == payload.warehouse_id,
            Pallet.x == payload.x,
            Pallet.y == payload.y,
            Pallet.z == payload.z,
            Pallet.status == "stored",
        )
    )
    if occupied:
        raise LocationOccupiedError(
            f"Location ({payload.x}, {payload.y}, {payload.z}) holds pallet {occupied}"
        )

    pallet = Pallet(**payload.model_dump())
    db.add(pallet)
    await db.commit()
    await db.refresh(pallet)
    return pallet


@router.get("/{pallet_id}", response_model=PalletOut)
async def get_pallet(pallet_id: int, db: DB):
    pallet = await db.get(Pallet, pallet_id)
    if pallet is None:
        raise NotFoundError(f"Pallet {pallet_id} not found")
    return pallet


@router.post(
    "/{pallet_id}/pick",
    response_model=PalletOut,
    dependencies=[Depends(require_api_key)],
    summary="Remove items from a pallet (reduces its weight)",
)
async def pick_from_pallet(
    pallet_id: int, payload: PalletPick, db: DB, background: BackgroundTasks
):
    pallet = await db.get(Pallet, pallet_id)
    if pallet is None:
        raise NotFoundError(f"Pallet {pallet_id} not found")
    if pallet.status != "stored":
        raise InsufficientWeightError(f"Pallet {pallet_id} is already depleted")
    if payload.weight_lbs > pallet.weight_lbs:
        raise InsufficientWeightError(
            f"Pallet has {pallet.weight_lbs} lbs; cannot pick {payload.weight_lbs} lbs"
        )

    pallet.weight_lbs = round(pallet.weight_lbs - payload.weight_lbs, 4)
    if pallet.weight_lbs == 0:
        pallet.status = "depleted"  # frees the x/y/z location
    await db.commit()
    await db.refresh(pallet)

    background.add_task(audit_pick, pallet.id, payload.weight_lbs, pallet.weight_lbs)
    return pallet
