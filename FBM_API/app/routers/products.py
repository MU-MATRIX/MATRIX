from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select

from app.dependencies import DB, PageParams, require_api_key
from app.exceptions import DuplicateError, NotFoundError
from app.models import Pallet, Product
from app.schemas import (
    PalletOut,
    ProductCreate,
    ProductOut,
    ProductStock,
    ProductUpdate,
)

router = APIRouter(prefix="/products", tags=["products"])


async def get_product_or_404(db, product_id: int) -> Product:
    product = await db.get(Product, product_id)
    if product is None:
        raise NotFoundError(f"Product {product_id} not found")
    return product


@router.post(
    "",
    response_model=ProductOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_api_key)],
    summary="Create a product",
)
async def create_product(payload: ProductCreate, db: DB):
    exists = await db.scalar(
        select(Product.id).where(Product.product_code == payload.product_code)
    )
    if exists:
        raise DuplicateError(f"Product code {payload.product_code} already exists")
    product = Product(**payload.model_dump())
    db.add(product)
    await db.commit()
    await db.refresh(product)
    return product


@router.get("", response_model=list[ProductOut], summary="List products")
async def list_products(
    db: DB,
    page: PageParams,
    category: Optional[str] = Query(None, pattern="^(food|non-food)$"),
    search: Optional[str] = Query(None, min_length=1, description="Name contains"),
):
    query = select(Product).order_by(Product.id)
    if category:
        query = query.where(Product.category == category)
    if search:
        query = query.where(Product.name.ilike(f"%{search}%"))
    result = await db.scalars(query.offset(page.skip).limit(page.limit))
    return result.all()


@router.get("/{product_id}", response_model=ProductOut)
async def get_product(product_id: int, db: DB):
    return await get_product_or_404(db, product_id)


@router.patch(
    "/{product_id}",
    response_model=ProductOut,
    dependencies=[Depends(require_api_key)],
)
async def update_product(product_id: int, payload: ProductUpdate, db: DB):
    product = await get_product_or_404(db, product_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(product, field, value)
    await db.commit()
    await db.refresh(product)
    return product


@router.delete(
    "/{product_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_api_key)],
)
async def delete_product(product_id: int, db: DB):
    product = await get_product_or_404(db, product_id)
    in_use = await db.scalar(select(func.count(Pallet.id)).where(Pallet.product_id == product_id))
    if in_use:
        raise DuplicateError("Cannot delete a product that still has pallets on record")
    await db.delete(product)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{product_id}/stock", response_model=ProductStock)
async def product_stock(product_id: int, db: DB):
    """Aggregate weight and pallet count currently in storage."""
    await get_product_or_404(db, product_id)
    count, total = (
        await db.execute(
            select(func.count(Pallet.id), func.coalesce(func.sum(Pallet.weight_lbs), 0.0)).where(
                Pallet.product_id == product_id, Pallet.status == "stored"
            )
        )
    ).one()
    return ProductStock(product_id=product_id, pallet_count=count, total_weight_lbs=total)


@router.get(
    "/{product_id}/next-pallet",
    response_model=PalletOut,
    summary="FIFO: oldest stored pallet of this product",
)
async def next_pallet(product_id: int, db: DB, warehouse_id: Optional[int] = None):
    await get_product_or_404(db, product_id)
    query = (
        select(Pallet)
        .where(Pallet.product_id == product_id, Pallet.status == "stored")
        .order_by(Pallet.received_at, Pallet.id)
        .limit(1)
    )
    if warehouse_id is not None:
        query = query.where(Pallet.warehouse_id == warehouse_id)
    pallet = await db.scalar(query)
    if pallet is None:
        raise NotFoundError(f"No stored pallets for product {product_id}")
    return pallet
