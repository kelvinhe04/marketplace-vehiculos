# Importa aquí cada modelo para que Alembic los registre en Base.metadata.
from app.models.anuncio import Anuncio, Foto
from app.models.embedding import AnuncioEmbedding
from app.models.favorito import Favorito
from app.models.usuario import Usuario

__all__ = ["Anuncio", "AnuncioEmbedding", "Favorito", "Foto", "Usuario"]
