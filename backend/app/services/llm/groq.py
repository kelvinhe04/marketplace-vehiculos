import httpx

from app.services.llm.base import (
    MAX_TOKENS_SALIDA,
    TEMPERATURA,
    LLMNoConfigurado,
    LLMNoDisponible,
    Mensaje,
    post_json,
)
from app.services.llm.gemini import GeminiEmbeddings

URL = "https://api.groq.com/openai/v1/chat/completions"


class GroqProvider(GeminiEmbeddings):
    """Chat con Groq; los embeddings son los de Gemini (RN-61)."""

    def __init__(
        self,
        api_key: str,
        chat_model: str,
        gemini_api_key: str,
        gemini_embedding_model: str,
        transport: httpx.BaseTransport | None = None,
    ):
        super().__init__(gemini_api_key, gemini_embedding_model, transport)
        self.groq_api_key = api_key
        self.chat_model = chat_model

    def generar_respuesta(self, system: str, mensajes: list[Mensaje]) -> str:
        if not self.groq_api_key or not self.chat_model:
            raise LLMNoConfigurado("Falta GROQ_API_KEY para generar respuestas.")
        cuerpo = {
            "model": self.chat_model,
            "messages": [
                {"role": "system", "content": system},
                *[
                    {
                        "role": "user" if m.rol == "usuario" else "assistant",
                        "content": m.texto,
                    }
                    for m in mensajes
                ],
            ],
            "temperature": TEMPERATURA,
            "max_tokens": MAX_TOKENS_SALIDA,
        }
        datos = post_json(
            "Groq",
            URL,
            cuerpo,
            {"Authorization": f"Bearer {self.groq_api_key}"},
            self.transport,
        )
        try:
            texto = datos["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError):
            raise LLMNoDisponible("Groq devolvió una respuesta inesperada.") from None
        if not isinstance(texto, str):
            raise LLMNoDisponible("Groq devolvió una respuesta inesperada.")
        return texto
