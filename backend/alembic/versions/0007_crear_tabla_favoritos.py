"""crear tabla favoritos

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-05 12:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0007"
down_revision: str | Sequence[str] | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "favoritos",
        sa.Column("usuario_id", sa.Integer(), nullable=False),
        sa.Column("anuncio_id", sa.Integer(), nullable=False),
        sa.Column(
            "creado_en",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("usuario_id", "anuncio_id"),
        sa.ForeignKeyConstraint(
            ["usuario_id"], ["usuarios.id"], name="fk_favoritos_usuario_id", ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["anuncio_id"], ["anuncios.id"], name="fk_favoritos_anuncio_id", ondelete="CASCADE"
        ),
    )
    op.create_index("ix_favoritos_usuario_id_creado_en", "favoritos", ["usuario_id", "creado_en"])


def downgrade() -> None:
    op.drop_index("ix_favoritos_usuario_id_creado_en", table_name="favoritos")
    op.drop_table("favoritos")
