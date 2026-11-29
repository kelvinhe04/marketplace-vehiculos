"""telefono obligatorio para vendedores

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-29 12:00:00

"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Falla si la base ya tiene vendedores sin teléfono: hay que completarlos antes (RN-5).
    op.create_check_constraint(
        "ck_usuarios_telefono_vendedor",
        "usuarios",
        "rol <> 'vendedor' OR telefono IS NOT NULL",
    )


def downgrade() -> None:
    op.drop_constraint("ck_usuarios_telefono_vendedor", "usuarios", type_="check")
