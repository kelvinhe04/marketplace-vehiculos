from fastapi import APIRouter, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.core.errors import manejar_error_de_validacion
from app.routers import auth, health

settings = get_settings()

app = FastAPI(title="Marketplace de Vehículos API")

app.add_exception_handler(RequestValidationError, manejar_error_de_validacion)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url.rstrip("/")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(auth.router)

app.include_router(api_router)
