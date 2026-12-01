"""Reindexa los embeddings del catálogo (#15, RN-72).

Uso, desde `backend/`:

    uv run python -m app.scripts.reindexar

Genera el embedding de cada anuncio `aprobado` o `pausado` que no lo tiene, cuyo contenido
cambió o cuyo modelo no es el configurado (en lotes de 100 como máximo), y borra los embeddings
de los anuncios en cualquier otro estado. Termina con código 0, o distinto de 0 si el proveedor
falla (lo ya indexado se conserva).
"""

import sys

from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.services.embeddings import reindexar
from app.services.llm import LLMError


def ejecutar(db: Session) -> int:
    try:
        resumen = reindexar(db)
    except LLMError as exc:
        db.rollback()
        print(f"Error del proveedor de LLM: {exc}", file=sys.stderr)
        print("La reindexación se detuvo; lo ya indexado se conservó.", file=sys.stderr)
        return 1
    print(
        f"Reindexación terminada: {resumen.indexados} anuncios indexados, "
        f"{resumen.al_dia} ya estaban al día, {resumen.borrados} embeddings borrados."
    )
    return 0


def main() -> int:
    with SessionLocal() as db:
        return ejecutar(db)


if __name__ == "__main__":
    sys.exit(main())
