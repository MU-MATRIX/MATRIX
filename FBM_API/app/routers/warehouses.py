from typing import Literal, Optional

from fastapi import APIRouter, Depends, status
from sqlalchemy import select

from app.dependencies import DB, PageParams, require_api_key
from app.exceptions import NotFoundError
from app.models import Pallet, Warehouse
from app.schemas import PalletOut, WarehouseCreate, WarehouseOut

router = APIRouter(prefix="/warehouses", tags=["warehouses"])


async def get_warehouse_or_404(db, warehouse_id: int) -> Warehouse:
    warehouse = await db.get(Warehouse, warehouse_id)
    if warehouse is None:
        raise NotFoundError(f"Warehouse {warehouse_id} not found")
    return warehouse


@router.post(
    "",
    response_model=WarehouseOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_api_key)],
)
async def create_warehouse(payload: WarehouseCreate, db: DB):
    warehouse = Warehouse(**payload.model_dump())
    db.add(warehouse)
    await db.commit()
    await db.refresh(warehouse)
    return warehouse


@router.get("", response_model=list[WarehouseOut])
async def list_warehouses(db: DB, page: PageParams):
    result = await db.scalars(
        select(Warehouse).order_by(Warehouse.id).offset(page.skip).limit(page.limit)
    )
    return result.all()


@router.get("/{warehouse_id}", response_model=WarehouseOut)
async def get_warehouse(warehouse_id: int, db: DB):
    return await get_warehouse_or_404(db, warehouse_id)


@router.get("/{warehouse_id}/pallets", response_model=list[PalletOut])
async def warehouse_pallets(
    warehouse_id: int,
    db: DB,
    page: PageParams,
    status_filter: Optional[Literal["stored", "depleted"]] = None,
):
    await get_warehouse_or_404(db, warehouse_id)
    query = select(Pallet).where(Pallet.warehouse_id == warehouse_id).order_by(Pallet.id)
    if status_filter:
        query = query.where(Pallet.status == status_filter)
    result = await db.scalars(query.offset(page.skip).limit(page.limit))
    return result.all()
