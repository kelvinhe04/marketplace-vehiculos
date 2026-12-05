from fastapi import APIRouter, FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.core.errors import manejar_error_de_validacion
from app.routers import admin, anuncios, auth, chat, favoritos, health, vendedores
from app.services.almacenamiento import UPLOADS_DIR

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
api_router.include_router(anuncios.router)
api_router.include_router(admin.router)
api_router.include_router(vendedores.router)
api_router.include_router(favoritos.router)
api_router.include_router(chat.router)

app.include_router(api_router)

# Fotos subidas sin Cloudinary: `GET /uploads/<ruta>` (fuera de /api, RN-33).
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")
