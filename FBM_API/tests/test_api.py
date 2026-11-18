import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.config import settings
from app.database import Base, get_db
from app.main import app

HEADERS = {"X-API-Key": settings.api_key}


@pytest.fixture
async def client():
    # Fresh in-memory DB per test, injected through FastAPI's dependency overrides
    engine = create_async_engine(
        "sqlite+aiosqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    maker = async_sessionmaker(engine, expire_on_commit=False)

    async def override_get_db():
        async with maker() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
    await engine.dispose()


async def make_product(client, code="SDP 00101", name="Bev - Water"):
    r = await client.post(
        "/products",
        json={"name": name, "product_code": code, "category": "food"},
        headers=HEADERS,
    )
    assert r.status_code == 201, r.text
    return r.json()


async def make_warehouse(client, **extra):
    body = {"name": "Main", "location": "Milwaukee, WI", **extra}
    r = await client.post("/warehouses", json=body, headers=HEADERS)
    assert r.status_code == 201, r.text
    return r.json()


async def receive(client, product, warehouse, barcode, x=0, y=0, z=0, weight=500.0):
    return await client.post(
        "/pallets/receive",
        json={
            "barcode": barcode,
            "product_id": product["id"],
            "warehouse_id": warehouse["id"],
            "weight_lbs": weight,
            "x": x, "y": y, "z": z,
        },
        headers=HEADERS,
    )


async def test_health(client):
    assert (await client.get("/health")).json() == {"status": "ok"}


async def test_write_requires_api_key(client):
    r = await client.post("/products", json={"name": "x", "product_code": "SDP 00101", "category": "food"})
    assert r.status_code == 401


async def test_product_crud_and_validation(client):
    p = await make_product(client)
    assert (await client.get(f"/products/{p['id']}")).json()["product_code"] == "SDP 00101"

    r = await client.patch(f"/products/{p['id']}", json={"not_for_donation": True}, headers=HEADERS)
    assert r.json()["not_for_donation"] is True

    bad = await client.post(
        "/products",
        json={"name": "x", "product_code": "bad", "category": "food"},
        headers=HEADERS,
    )
    assert bad.status_code == 422

    dup = await client.post(
        "/products",
        json={"name": "y", "product_code": "SDP 00101", "category": "food"},
        headers=HEADERS,
    )
    assert dup.status_code == 409 and dup.json()["error"] == "duplicate"

    assert (await client.delete(f"/products/{p['id']}", headers=HEADERS)).status_code == 204
    assert (await client.get(f"/products/{p['id']}")).status_code == 404


async def test_list_filter_and_pagination(client):
    for i in range(3):
        await make_product(client, code=f"SDP 0010{i}", name=f"Item {i}")
    r = await client.get("/products", params={"limit": 2})
    assert len(r.json()) == 2
    r = await client.get("/products", params={"search": "item 2"})
    assert [p["name"] for p in r.json()] == ["Item 2"]


async def test_receive_rejects_occupied_and_out_of_bounds(client):
    p, w = await make_product(client), await make_warehouse(client, max_x=5, max_y=5)
    assert (await receive(client, p, w, "B1", x=1, y=1)).status_code == 201

    occupied = await receive(client, p, w, "B2", x=1, y=1)
    assert occupied.status_code == 409 and occupied.json()["error"] == "location_occupied"

    oob = await receive(client, p, w, "B3", x=99, y=1)
    assert oob.status_code == 422 and oob.json()["error"] == "out_of_bounds"


async def test_pick_reduces_weight_and_frees_location(client):
    p, w = await make_product(client), await make_warehouse(client)
    pallet = (await receive(client, p, w, "B1", x=2, y=2, weight=100)).json()

    r = await client.post(f"/pallets/{pallet['id']}/pick", json={"weight_lbs": 40}, headers=HEADERS)
    assert r.json()["weight_lbs"] == 60

    too_much = await client.post(f"/pallets/{pallet['id']}/pick", json={"weight_lbs": 999}, headers=HEADERS)
    assert too_much.status_code == 409

    r = await client.post(f"/pallets/{pallet['id']}/pick", json={"weight_lbs": 60}, headers=HEADERS)
    assert r.json()["status"] == "depleted"
    # location is free again
    assert (await receive(client, p, w, "B2", x=2, y=2)).status_code == 201


async def test_fifo_next_pallet_and_stock(client):
    p, w = await make_product(client), await make_warehouse(client)
    first = (await receive(client, p, w, "OLD", x=0, y=0, weight=100)).json()
    await receive(client, p, w, "NEW", x=1, y=0, weight=200)

    assert (await client.get(f"/products/{p['id']}/next-pallet")).json()["id"] == first["id"]
    stock = (await client.get(f"/products/{p['id']}/stock")).json()
    assert stock == {"product_id": p["id"], "pallet_count": 2, "total_weight_lbs": 300.0}
