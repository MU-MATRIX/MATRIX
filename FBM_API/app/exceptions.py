from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class FBMError(Exception):
    """Base class: every domain error maps to an HTTP status + a stable error code."""

    status_code = 400
    code = "fbm_error"

    def __init__(self, detail: str):
        self.detail = detail


class NotFoundError(FBMError):
    status_code, code = 404, "not_found"


class DuplicateError(FBMError):
    status_code, code = 409, "duplicate"


class LocationOccupiedError(FBMError):
    status_code, code = 409, "location_occupied"


class InsufficientWeightError(FBMError):
    status_code, code = 409, "insufficient_weight"


class OutOfBoundsError(FBMError):
    status_code, code = 422, "out_of_bounds"


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(FBMError)
    async def fbm_error_handler(request: Request, exc: FBMError):
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": exc.code, "detail": exc.detail},
        )
