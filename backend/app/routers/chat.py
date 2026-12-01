"""Endpoint del chatbot (#16): `POST /api/chat`, público (RN-74)."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.deps import SesionDb
from app.schemas.chat import ChatPeticion, ChatRespuesta
from app.services.chat import servicio
from app.services.llm import LLMProvider, get_llm_provider

router = APIRouter(tags=["chat"])


def get_proveedor_llm() -> LLMProvider:
    """Proveedor de `LLM_PROVIDER`. Las pruebas lo reemplazan con `dependency_overrides`."""
    return get_llm_provider()


@router.post("/chat", response_model=ChatRespuesta)
def chat(
    peticion: ChatPeticion,
    db: SesionDb,
    proveedor: Annotated[LLMProvider, Depends(get_proveedor_llm)],
):
    """Recomienda y compara vehículos usando solo anuncios públicos del catálogo."""
    return servicio.responder(db, peticion, proveedor)
