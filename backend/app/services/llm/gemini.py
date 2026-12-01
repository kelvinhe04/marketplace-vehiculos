import httpx

from app.services.llm.base import (
    MAX_TOKENS_SALIDA,
    TEMPERATURA,
    LLMNoConfigurado,
    LLMNoDisponible,
    Mensaje,
    post_json,
    validar_vectores,
)

BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


class GeminiEmbeddings:
    """Embeddings de Gemini; también los usa Groq, que no tiene (RN-61)."""

    def __init__(
        self, api_key: str, embedding_model: str, transport: httpx.BaseTransport | None = None
    ):
        self.api_key = api_key
        self.embedding_model = embedding_model
        self.transport = transport
        self.modelo_embeddings = f"gemini:{embedding_model}"

    def embeber(self, textos: list[str]) -> list[list[float]]:
        if not self.api_key or not self.embedding_model:
            raise LLMNoConfigurado("Falta GEMINI_API_KEY para generar embeddings.")
        if not textos:
            return []
        modelo = f"models/{self.embedding_model}"
        cuerpo = {
            "requests": [
                {
                    "model": modelo,
                    "content": {"parts": [{"text": t}]},
                    "outputDimensionality": 768,
                }
                for t in textos
            ]
        }
        datos = post_json(
            "Gemini",
            f"{BASE_URL}/{modelo}:batchEmbedContents",
            cuerpo,
            {"x-goog-api-key": self.api_key},
            self.transport,
        )
        try:
            vectores = [e["values"] for e in datos["embeddings"]]
        except (KeyError, TypeError):
            raise LLMNoDisponible("Gemini devolvió una respuesta inesperada.") from None
        return validar_vectores("Gemini", vectores, len(textos))


class GeminiProvider(GeminiEmbeddings):
    def __init__(
        self,
        api_key: str,
        chat_model: str,
        embedding_model: str,
        transport: httpx.BaseTransport | None = None,
    ):
        super().__init__(api_key, embedding_model, transport)
        self.chat_model = chat_model

    def generar_respuesta(self, system: str, mensajes: list[Mensaje]) -> str:
        if not self.api_key or not self.chat_model:
            raise LLMNoConfigurado("Falta GEMINI_API_KEY para generar respuestas.")
        cuerpo = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [
                {
                    "role": "user" if m.rol == "usuario" else "model",
                    "parts": [{"text": m.texto}],
                }
                for m in mensajes
            ],
            "generationConfig": {
                "temperature": TEMPERATURA,
                "maxOutputTokens": MAX_TOKENS_SALIDA,
            },
        }
        datos = post_json(
            "Gemini",
            f"{BASE_URL}/models/{self.chat_model}:generateContent",
            cuerpo,
            {"x-goog-api-key": self.api_key},
            self.transport,
        )
        try:
            partes = datos["candidates"][0]["content"]["parts"]
            return "".join(p["text"] for p in partes)
        except (KeyError, IndexError, TypeError):
            raise LLMNoDisponible("Gemini devolvió una respuesta inesperada.") from None
