"""Endpoint del chatbot (#16 y #17): `POST /api/chat`, público (RN-74)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.config import Settings, get_settings
from app.core.deps import SesionDb
from app.schemas.chat import ChatPeticion, ChatRespuesta
from app.services.chat import guardrails, servicio
from app.services.llm import LLMProvider, get_llm_provider

router = APIRouter(tags=["chat"])


def get_proveedor_llm() -> LLMProvider:
    """Proveedor de `LLM_PROVIDER`. Las pruebas lo reemplazan con `dependency_overrides`."""
    return get_llm_provider()


@router.post("/chat", response_model=ChatRespuesta)
def chat(
    peticion: ChatPeticion,
    request: Request,
    db: SesionDb,
    proveedor: Annotated[LLMProvider, Depends(get_proveedor_llm)],
    settings: Annotated[Settings, Depends(get_settings)],
):
    """Recomienda y compara vehículos usando solo anuncios públicos del catálogo."""
    # El límite por IP se aplica con el cuerpo ya validado (RN-75) y antes de todo lo demás.
    ip = guardrails.ip_del_cliente(
        # Un proxy puede agregar su IP en una línea de cabecera aparte: se unen todas.
        ",".join(request.headers.getlist("x-forwarded-for")),
        request.client.host if request.client else None,
        settings.proxies_confiables,
    )
    if not guardrails.limitador_ip.permitir(ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, guardrails.MENSAJE_LIMITE_IP)
    return servicio.responder(db, peticion, proveedor, settings.llm_max_llamadas_dia)
