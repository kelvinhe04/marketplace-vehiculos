"""Capa de LLM intercambiable (#14). El proveedor se elige con LLM_PROVIDER (RN-60)."""

from app.config import Settings, get_settings
from app.services.llm.base import (
    LLMCuotaAgotada,
    LLMError,
    LLMNoConfigurado,
    LLMNoDisponible,
    LLMProvider,
    Mensaje,
)
from app.services.llm.fake import FakeProvider
from app.services.llm.gemini import GeminiProvider
from app.services.llm.groq import GroqProvider
from app.services.llm.ollama import OllamaProvider

__all__ = [
    "FakeProvider",
    "GeminiProvider",
    "GroqProvider",
    "LLMCuotaAgotada",
    "LLMError",
    "LLMNoConfigurado",
    "LLMNoDisponible",
    "LLMProvider",
    "Mensaje",
    "OllamaProvider",
    "get_llm_provider",
]


def get_llm_provider(settings: Settings | None = None) -> LLMProvider:
    """Crea el proveedor configurado. No falla si falta una clave: el error sale al usarlo."""
    s = settings or get_settings()
    match s.llm_provider:
        case "gemini":
            return GeminiProvider(s.gemini_api_key, s.gemini_chat_model, s.gemini_embedding_model)
        case "ollama":
            return OllamaProvider(s.ollama_base_url, s.ollama_chat_model, s.ollama_embedding_model)
        case "groq":
            return GroqProvider(
                s.groq_api_key, s.groq_chat_model, s.gemini_api_key, s.gemini_embedding_model
            )
        case _:
            return FakeProvider()
