from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import Base, engine
from app.exceptions import register_exception_handlers
from app.routers import pallets, products, warehouses


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Dev convenience; use Alembic migrations in a real deployment.
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


app = FastAPI(
    title="alphAlpha API",
    summary="Warehouse inventory demo: products, warehouses, and weight-tracked pallets.",
    version="0.1.0",
    lifespan=lifespan,
)

register_exception_handlers(app)
app.include_router(products.router)
app.include_router(warehouses.router)
app.include_router(pallets.router)


@app.get("/", tags=["meta"])
async def home():
    return {"message": "Welcome to the alphAlpha API", "docs": "/docs"}


@app.get("/health", tags=["meta"])
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
