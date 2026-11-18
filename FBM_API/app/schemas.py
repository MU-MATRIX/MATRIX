from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

# e.g. "SDP 00101" or "MFD 01720-t"
PRODUCT_CODE_PATTERN = r"^[A-Z]{3} \d{5}(-[a-z])?$"


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Products ----------
class ProductBase(BaseModel):
    name: str = Field(min_length=1, max_length=100, examples=["Bev - Water"])
    category: Literal["food", "non-food"]
    not_for_donation: bool = False


class ProductCreate(ProductBase):
    product_code: str = Field(pattern=PRODUCT_CODE_PATTERN, examples=["SDP 00101"])


class ProductUpdate(BaseModel):
    """PATCH body: every field optional. product_code is immutable."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    category: Optional[Literal["food", "non-food"]] = None
    not_for_donation: Optional[bool] = None


class ProductOut(ProductBase, ORMModel):
    id: int
    product_code: str


class ProductStock(BaseModel):
    product_id: int
    pallet_count: int
    total_weight_lbs: float


# ---------- Warehouses ----------
class WarehouseCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    location: str = Field(min_length=1, max_length=200)
    max_x: int = Field(default=99, ge=0)
    max_y: int = Field(default=99, ge=0)
    max_z: int = Field(default=0, ge=0)


class WarehouseOut(WarehouseCreate, ORMModel):
    id: int


# ---------- Pallets ----------
class PalletReceive(BaseModel):
    barcode: str = Field(min_length=1, max_length=50)
    product_id: int
    warehouse_id: int
    weight_lbs: float = Field(gt=0)
    x: int = Field(ge=0)
    y: int = Field(ge=0)
    z: int = Field(default=0, ge=0)


class PalletPick(BaseModel):
    weight_lbs: float = Field(gt=0, description="Weight of items removed from the pallet")


class PalletOut(ORMModel):
    id: int
    barcode: str
    product_id: int
    warehouse_id: int
    weight_lbs: float
    x: int
    y: int
    z: int
    status: str
    received_at: datetime
