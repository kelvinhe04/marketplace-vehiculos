"""crear tabla anuncio_embeddings

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-01 10:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from pgvector.sqlalchemy import Vector

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Sin índice vectorial (HNSW, IVFFlat): la búsqueda exacta basta y no pierde resultados (RN-73).
    op.create_table(
        "anuncio_embeddings",
        sa.Column("anuncio_id", sa.Integer(), nullable=False),
        sa.Column("modelo", sa.String(length=100), nullable=False),
        sa.Column("embedding", Vector(768), nullable=False),
        sa.Column("contenido", sa.Text(), nullable=False),
        sa.Column(
            "actualizado_en",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("anuncio_id"),
        sa.ForeignKeyConstraint(
            ["anuncio_id"],
            ["anuncios.id"],
            name="fk_anuncio_embeddings_anuncio_id",
            ondelete="CASCADE",
        ),
    )


def downgrade() -> None:
    op.drop_table("anuncio_embeddings")
