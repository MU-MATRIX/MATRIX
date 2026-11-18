from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    product_code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    category: Mapped[str] = mapped_column(String(20))  # "food" | "non-food"
    not_for_donation: Mapped[bool] = mapped_column(default=False)


class Warehouse(Base):
    __tablename__ = "warehouses"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    location: Mapped[str] = mapped_column(String(200))
    # Bounds of the pixelated x/y/z location map (inclusive, zero-indexed)
    max_x: Mapped[int] = mapped_column(Integer, default=99)
    max_y: Mapped[int] = mapped_column(Integer, default=99)
    max_z: Mapped[int] = mapped_column(Integer, default=0)


class Pallet(Base):
    __tablename__ = "pallets"
    __table_args__ = (UniqueConstraint("barcode"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    barcode: Mapped[str] = mapped_column(String(50), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("warehouses.id"), index=True)
    weight_lbs: Mapped[float] = mapped_column(Float)
    x: Mapped[int] = mapped_column(Integer)
    y: Mapped[int] = mapped_column(Integer)
    z: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="stored")  # stored | depleted
    received_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
