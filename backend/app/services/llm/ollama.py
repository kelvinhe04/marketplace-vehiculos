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


class OllamaProvider:
    def __init__(
        self,
        base_url: str,
        chat_model: str,
        embedding_model: str,
        transport: httpx.BaseTransport | None = None,
    ):
        self.base_url = base_url.rstrip("/")
        self.chat_model = chat_model
        self.embedding_model = embedding_model
        self.transport = transport
        self.modelo_embeddings = f"ollama:{embedding_model}"

    def generar_respuesta(self, system: str, mensajes: list[Mensaje]) -> str:
        if not self.chat_model:
            raise LLMNoConfigurado("Falta OLLAMA_CHAT_MODEL.")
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
            "stream": False,
            "options": {"temperature": TEMPERATURA, "num_predict": MAX_TOKENS_SALIDA},
        }
        datos = post_json("Ollama", f"{self.base_url}/api/chat", cuerpo, None, self.transport)
        try:
            texto = datos["message"]["content"]
        except (KeyError, TypeError):
            raise LLMNoDisponible("Ollama devolvió una respuesta inesperada.") from None
        if not isinstance(texto, str):
            raise LLMNoDisponible("Ollama devolvió una respuesta inesperada.")
        return texto

    def embeber(self, textos: list[str]) -> list[list[float]]:
        if not self.embedding_model:
            raise LLMNoConfigurado("Falta OLLAMA_EMBEDDING_MODEL.")
        if not textos:
            return []
        cuerpo = {"model": self.embedding_model, "input": textos}
        datos = post_json("Ollama", f"{self.base_url}/api/embed", cuerpo, None, self.transport)
        return validar_vectores("Ollama", datos.get("embeddings"), len(textos))
