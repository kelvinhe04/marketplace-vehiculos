import re
from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# El .env vive en la raíz del repositorio (un nivel arriba de backend/).
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


def _entero(valor: object, variable: str, minimo: int) -> int:
    """Convierte el valor a entero >= `minimo`; si no puede, el error nombra la variable (RN-92)."""
    numero: int | None = None
    if not isinstance(valor, bool):
        texto = str(valor).strip()
        # Solo dígitos ASCII: `int()` aceptaría "1_0", "+5" y dígitos de otros alfabetos.
        numero = int(texto) if re.fullmatch(r"[0-9]+", texto) else None
    if numero is None or numero < minimo:
        raise ValueError(f"{variable} debe ser un número entero mayor o igual a {minimo}.")
    return numero


class Settings(BaseSettings):
    """Configuración de la app. Se lee de variables de entorno y del .env de la raíz."""

    # env_ignore_empty: una variable vacía (`NOMBRE=`) se trata como ausente y toma su valor
    # por defecto; si es obligatoria, falla igual que si faltara (RN-92).
    # hide_input_in_errors: si la validación falla, el error no imprime las demás variables
    # (podrían ser claves de API).
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
        hide_input_in_errors=True,
    )

    # Base de datos
    database_url: str = "postgresql+psycopg://marketplace:marketplace@localhost:5434/marketplace"
    test_database_url: str = (
        "postgresql+psycopg://marketplace:marketplace@localhost:5434/marketplace_test"
    )

    # Autenticación
    jwt_secret: str = ""
    jwt_expires_minutes: int = 480

    # LLM del chatbot
    llm_provider: Literal["gemini", "ollama", "groq", "fake"] = "ollama"
    gemini_api_key: str = ""
    gemini_chat_model: str = "gemini-3.5-flash-lite"
    gemini_embedding_model: str = "gemini-embedding-001"
    groq_api_key: str = ""
    groq_chat_model: str = "llama-3.3-70b-versatile"
    ollama_base_url: str = "http://localhost:11434"
    ollama_chat_model: str = "llama3.2"
    ollama_embedding_model: str = "nomic-embed-text"

    # Guardrails del chat (#17, RN-84 y RN-91). Sin valor: sin tope diario y 0 proxies.
    llm_max_llamadas_dia: int | None = None
    proxies_confiables: int = 0

    # Imágenes (si está vacío, las fotos se guardan en backend/uploads/)
    cloudinary_url: str = ""

    # Frontend permitido por CORS
    frontend_url: str = "http://localhost:5173"

    # Datos semilla (#13): las lee solo `app/scripts/seed.py`, que las exige (RN-54).
    seed_password: str = ""
    seed_admin_password: str = ""

    @field_validator("llm_max_llamadas_dia", mode="before")
    @classmethod
    def validar_tope_diario(cls, valor: object) -> int | None:
        if valor is None:  # sin valor: sin tope
            return None
        return _entero(valor, "LLM_MAX_LLAMADAS_DIA", minimo=1)

    @field_validator("proxies_confiables", mode="before")
    @classmethod
    def validar_proxies(cls, valor: object) -> int:
        return _entero(valor, "PROXIES_CONFIABLES", minimo=0)

    @model_validator(mode="after")
    def exigir_jwt_secret(self) -> Self:
        if not self.jwt_secret.strip():
            raise ValueError(
                "JWT_SECRET es obligatorio: defínelo en el archivo .env o en las variables "
                "de entorno."
            )
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
