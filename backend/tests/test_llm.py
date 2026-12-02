import json
import logging
import math

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.services.llm import (
    FakeProvider,
    GeminiProvider,
    GroqProvider,
    LLMCuotaAgotada,
    LLMNoConfigurado,
    LLMNoDisponible,
    Mensaje,
    OllamaProvider,
    get_llm_provider,
)

CLAVE = "clave-secreta-de-prueba-123"
MENSAJES = [
    Mensaje("usuario", "Busco un SUV"),
    Mensaje("asistente", "¿Qué presupuesto tienes?"),
    Mensaje("usuario", "Unos 20 mil"),
]


def settings(**kwargs) -> Settings:
    return Settings(_env_file=None, jwt_secret="x", **kwargs)


class Servidor:
    """Transporte simulado que guarda las peticiones recibidas."""

    def __init__(self, respuesta: httpx.Response | Exception):
        self.respuesta = respuesta
        self.peticiones: list[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.peticiones.append(request)
        if isinstance(self.respuesta, Exception):
            raise self.respuesta
        return self.respuesta

    @property
    def transporte(self) -> httpx.MockTransport:
        return httpx.MockTransport(self)

    @property
    def cuerpo(self) -> dict:
        return json.loads(self.peticiones[0].content)


def vectores(n: int, dim: int = 768) -> list[list[float]]:
    return [[0.1] * dim for _ in range(n)]


# CA-14.1
@pytest.mark.parametrize(
    ("valor", "clase", "modelo"),
    [
        ("gemini", GeminiProvider, "gemini:gemini-embedding-001"),
        ("ollama", OllamaProvider, "ollama:nomic-embed-text"),
        ("groq", GroqProvider, "gemini:gemini-embedding-001"),
        ("fake", FakeProvider, "fake:bolsa-de-palabras-768"),
    ],
)
def test_seleccion_de_proveedor(valor, clase, modelo) -> None:
    proveedor = get_llm_provider(settings(llm_provider=valor))

    assert isinstance(proveedor, clase)
    assert proveedor.modelo_embeddings == modelo


def test_proveedor_por_defecto_es_ollama(monkeypatch) -> None:
    monkeypatch.delenv("LLM_PROVIDER")
    assert isinstance(get_llm_provider(settings()), OllamaProvider)


# CA-14.2
def test_proveedor_invalido_lista_los_validos() -> None:
    with pytest.raises(ValidationError) as exc:
        settings(llm_provider="openai")

    mensaje = str(exc.value)
    for valido in ("gemini", "ollama", "groq", "fake"):
        assert valido in mensaje


# CA-14.3
def test_arranca_sin_clave_y_falla_al_usar(client: TestClient) -> None:
    assert client.get("/api/health").status_code == 200
    gemini = get_llm_provider(settings(llm_provider="gemini", gemini_api_key=""))
    with pytest.raises(LLMNoConfigurado):
        gemini.generar_respuesta("s", MENSAJES)
    with pytest.raises(LLMNoConfigurado):
        gemini.embeber(["a"])
    groq = get_llm_provider(settings(llm_provider="groq", groq_api_key=""))
    with pytest.raises(LLMNoConfigurado):
        groq.generar_respuesta("s", MENSAJES)


# CA-14.4
def test_fake_embeber() -> None:
    fake = FakeProvider()
    a, b, c = fake.embeber(["SUV automático", "suv automatico", "pickup diésel"])

    assert all(len(v) == 768 for v in (a, b, c))
    assert all(math.isclose(math.sqrt(sum(x * x for x in v)), 1.0) for v in (a, b, c))
    assert a == b
    assert sum(x * y for x, y in zip(a, c, strict=True)) < sum(
        x * y for x, y in zip(a, b, strict=True)
    )
    assert fake.embeber(["SUV automático"])[0] == a


def test_fake_embeber_texto_sin_palabras() -> None:
    vector = FakeProvider().embeber(["!!!"])[0]

    assert vector[0] == 1.0
    assert sum(vector) == 1.0


# CA-14.5
def test_fake_generar_respuesta() -> None:
    fake = FakeProvider()
    texto = "Pregunta\n<catalogo>\n[#3] Toyota\n[#7] Kia\n</catalogo>"
    esperado = "Según el catálogo, estas opciones cumplen lo que buscas: [#3], [#7]."

    assert fake.generar_respuesta("s", [Mensaje("usuario", texto)]) == esperado
    assert fake.generar_respuesta("s", [Mensaje("usuario", texto)]) == esperado
    assert (
        fake.generar_respuesta("s", [Mensaje("usuario", "hola")])
        == "Respuesta de prueba del proveedor fake."
    )


# CA-14.6
def test_gemini_generar_respuesta() -> None:
    servidor = Servidor(
        httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "Hola [#1]"}]}}]})
    )
    proveedor = GeminiProvider(CLAVE, "modelo-chat", "modelo-emb", servidor.transporte)

    assert proveedor.generar_respuesta("SISTEMA", MENSAJES) == "Hola [#1]"

    assert "/models/modelo-chat:generateContent" in str(servidor.peticiones[0].url)
    cuerpo = servidor.cuerpo
    assert cuerpo["systemInstruction"]["parts"][0]["text"] == "SISTEMA"
    assert [c["role"] for c in cuerpo["contents"]] == ["user", "model", "user"]
    assert [c["parts"][0]["text"] for c in cuerpo["contents"]] == [m.texto for m in MENSAJES]
    assert cuerpo["generationConfig"]["temperature"] == 0.2
    assert cuerpo["generationConfig"]["maxOutputTokens"] == 512


def test_gemini_embeber() -> None:
    servidor = Servidor(
        httpx.Response(200, json={"embeddings": [{"values": v} for v in vectores(2)]})
    )
    proveedor = GeminiProvider(CLAVE, "modelo-chat", "modelo-emb", servidor.transporte)

    assert len(proveedor.embeber(["a", "b"])) == 2

    assert "models/modelo-emb:batchEmbedContents" in str(servidor.peticiones[0].url)
    assert all(r["outputDimensionality"] == 768 for r in servidor.cuerpo["requests"])
    assert proveedor.modelo_embeddings == "gemini:modelo-emb"


# CA-14.7
def test_ollama() -> None:
    chat = Servidor(httpx.Response(200, json={"message": {"role": "assistant", "content": "Hola"}}))
    proveedor = OllamaProvider("http://ollama.test:1234/", "m-chat", "m-emb", chat.transporte)
    assert proveedor.generar_respuesta("SISTEMA", MENSAJES) == "Hola"
    assert str(chat.peticiones[0].url) == "http://ollama.test:1234/api/chat"
    cuerpo = chat.cuerpo
    assert cuerpo["model"] == "m-chat"
    assert cuerpo["messages"][0] == {"role": "system", "content": "SISTEMA"}
    assert [m["role"] for m in cuerpo["messages"]] == ["system", "user", "assistant", "user"]
    assert cuerpo["options"]["temperature"] == 0.2

    emb = Servidor(httpx.Response(200, json={"embeddings": vectores(1)}))
    proveedor = OllamaProvider("http://ollama.test:1234", "m-chat", "m-emb", emb.transporte)
    assert len(proveedor.embeber(["a"])) == 1
    assert str(emb.peticiones[0].url) == "http://ollama.test:1234/api/embed"
    assert emb.cuerpo["model"] == "m-emb"
    assert proveedor.modelo_embeddings == "ollama:m-emb"


# CA-14.8
def test_groq_chat_y_embeddings_de_gemini() -> None:
    chat = Servidor(httpx.Response(200, json={"choices": [{"message": {"content": "Hola"}}]}))
    proveedor = GroqProvider(CLAVE, "m-groq", "clave-gemini", "m-emb", chat.transporte)
    assert proveedor.generar_respuesta("SISTEMA", MENSAJES) == "Hola"
    assert str(chat.peticiones[0].url).startswith("https://api.groq.com/")
    assert chat.cuerpo["model"] == "m-groq"
    assert chat.cuerpo["temperature"] == 0.2
    assert chat.peticiones[0].headers["authorization"] == f"Bearer {CLAVE}"

    emb = Servidor(httpx.Response(200, json={"embeddings": [{"values": v} for v in vectores(1)]}))
    proveedor = GroqProvider(CLAVE, "m-groq", "clave-gemini", "m-emb", emb.transporte)
    assert len(proveedor.embeber(["a"])) == 1
    assert "generativelanguage.googleapis.com" in str(emb.peticiones[0].url)
    assert "models/m-emb:" in str(emb.peticiones[0].url)
    assert proveedor.modelo_embeddings == "gemini:m-emb"


def proveedores_reales(servidor: Servidor):
    t = servidor.transporte
    return [
        GeminiProvider(CLAVE, "c", "e", t),
        GroqProvider(CLAVE, "c", CLAVE, "e", t),
        OllamaProvider("http://ollama.test", "c", "e", t),
    ]


# CA-14.9 y CA-14.12
@pytest.mark.parametrize(
    ("respuesta", "error"),
    [
        (httpx.Response(429), LLMCuotaAgotada),
        (httpx.Response(500), LLMNoDisponible),
        (httpx.Response(200, text="no es json"), LLMNoDisponible),
        (httpx.Response(200, json={"otra": "cosa"}), LLMNoDisponible),
        (httpx.ConnectError("sin conexión"), LLMNoDisponible),
        (httpx.ReadTimeout("tiempo agotado"), LLMNoDisponible),
    ],
)
def test_errores_del_proveedor_y_sin_reintentos(respuesta, error) -> None:
    for indice in range(3):
        servidor = Servidor(respuesta)
        proveedor = proveedores_reales(servidor)[indice]
        with pytest.raises(error):
            proveedor.generar_respuesta("s", MENSAJES)
        assert len(servidor.peticiones) == 1


@pytest.mark.parametrize("respuesta", [httpx.Response(429), httpx.Response(503)])
def test_errores_en_embeddings(respuesta) -> None:
    esperado = LLMCuotaAgotada if respuesta.status_code == 429 else LLMNoDisponible
    for proveedor in proveedores_reales(Servidor(respuesta)):
        with pytest.raises(esperado):
            proveedor.embeber(["a"])


# CA-14.10
def test_vectores_de_otra_dimension() -> None:
    gemini = Servidor(
        httpx.Response(200, json={"embeddings": [{"values": v} for v in vectores(1, 1024)]})
    )
    ollama = Servidor(httpx.Response(200, json={"embeddings": vectores(1, 1024)}))
    with pytest.raises(LLMNoDisponible):
        GeminiProvider(CLAVE, "c", "e", gemini.transporte).embeber(["a"])
    with pytest.raises(LLMNoDisponible):
        OllamaProvider("http://ollama.test", "c", "e", ollama.transporte).embeber(["a"])


def test_cantidad_de_vectores_distinta() -> None:
    servidor = Servidor(httpx.Response(200, json={"embeddings": vectores(1)}))
    with pytest.raises(LLMNoDisponible):
        OllamaProvider("http://ollama.test", "c", "e", servidor.transporte).embeber(["a", "b"])


# CA-14.11
@pytest.mark.parametrize(
    "respuesta",
    [httpx.Response(500, text=CLAVE), httpx.Response(429), httpx.ConnectError(CLAVE)],
)
def test_la_clave_no_aparece_en_logs_ni_errores(respuesta, caplog) -> None:
    caplog.set_level(logging.DEBUG)
    for proveedor in proveedores_reales(Servidor(respuesta))[:2]:
        with pytest.raises(Exception) as exc:  # noqa: B017
            proveedor.generar_respuesta("s", MENSAJES)
        assert CLAVE not in str(exc.value)
        assert exc.value.__cause__ is None
    assert CLAVE not in caplog.text


# CA-14.13
def test_valores_vacios_toman_el_defecto(monkeypatch) -> None:
    for nombre in (
        "GEMINI_CHAT_MODEL",
        "GROQ_CHAT_MODEL",
        "OLLAMA_CHAT_MODEL",
        "GEMINI_EMBEDDING_MODEL",
        "OLLAMA_EMBEDDING_MODEL",
    ):
        monkeypatch.setenv(nombre, "")

    s = Settings(_env_file=None)

    assert s.gemini_chat_model == "gemini-3.5-flash-lite"
    assert s.groq_chat_model == "llama-3.3-70b-versatile"
    assert s.ollama_chat_model == "llama3.2"
    assert s.gemini_embedding_model == "gemini-embedding-001"
    assert s.ollama_embedding_model == "nomic-embed-text"
