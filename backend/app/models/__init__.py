# Importa aquí cada modelo para que Alembic los registre en Base.metadata.
from app.models.anuncio import Anuncio, Foto
from app.models.usuario import Usuario

__all__ = ["Anuncio", "Foto", "Usuario"]
