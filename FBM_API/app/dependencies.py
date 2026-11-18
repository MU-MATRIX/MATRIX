import secrets
from dataclasses import dataclass
from typing import Annotated, Optional

from fastapi import Depends, HTTPException, Query, Security, status
from fastapi.security import APIKeyHeader
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_db

DB = Annotated[AsyncSession, Depends(get_db)]

_api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


async def require_api_key(key: Optional[str] = Security(_api_key_header)) -> None:
    """Guards write endpoints. Shows up as an 'Authorize' button in /docs."""
    if key is None or not secrets.compare_digest(key, settings.api_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid API key",
        )


@dataclass
class Pagination:
    skip: int
    limit: int


def pagination(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
) -> Pagination:
    return Pagination(skip=skip, limit=limit)


PageParams = Annotated[Pagination, Depends(pagination)]
