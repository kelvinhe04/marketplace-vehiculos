import logging
import secrets
from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger(__name__)

# El .env vive en la raíz del repositorio (un nivel arriba de backend/).
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Configuración de la app. Se lee de variables de entorno y del .env de la raíz."""

    model_config = SettingsConfigDict(env_file=ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    # Base de datos
    database_url: str = "postgresql+psycopg://marketplace:marketplace@localhost:5434/marketplace"
    test_database_url: str = (
        "postgresql+psycopg://marketplace:marketplace@localhost:5434/marketplace_test"
    )

    # Autenticación
    jwt_secret: str = ""
    jwt_expires_minutes: int = 480

    # LLM del chatbot
    llm_provider: Literal["ollama", "gemini", "groq", "fake"] = "fake"
    gemini_api_key: str = ""
    gemini_chat_model: str = "gemini-2.5-flash"
    gemini_embedding_model: str = "gemini-embedding-001"
    groq_api_key: str = ""
    groq_chat_model: str = ""
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str = ""

    # Imágenes (si está vacío, las fotos se guardan en backend/uploads/)
    cloudinary_url: str = ""

    # Frontend permitido por CORS
    frontend_url: str = "http://localhost:5173"

    @model_validator(mode="after")
    def generar_jwt_secret_si_falta(self) -> Self:
        if not self.jwt_secret:
            self.jwt_secret = secrets.token_urlsafe(48)
            logger.warning(
                "JWT_SECRET está vacío: se generó una clave aleatoria para esta ejecución. "
                "Los tokens dejarán de servir al reiniciar el servidor."
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
