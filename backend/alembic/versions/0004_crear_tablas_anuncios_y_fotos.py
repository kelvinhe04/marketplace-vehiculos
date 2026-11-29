"""crear tablas anuncios y fotos

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-29 15:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "anuncios",
        sa.Column("id", sa.Integer(), sa.Identity(), nullable=False),
        sa.Column("vendedor_id", sa.Integer(), nullable=False),
        sa.Column("marca", sa.String(length=50), nullable=False),
        sa.Column("modelo", sa.String(length=80), nullable=False),
        sa.Column("anio", sa.SmallInteger(), nullable=False),
        sa.Column("precio", sa.Integer(), nullable=False),
        sa.Column("kilometraje", sa.Integer(), nullable=False),
        sa.Column("condicion", sa.String(length=10), nullable=False),
        sa.Column("tipo_carroceria", sa.String(length=20), nullable=False),
        sa.Column("transmision", sa.String(length=20), nullable=False),
        sa.Column("combustible", sa.String(length=20), nullable=False),
        sa.Column("color", sa.String(length=30), nullable=False),
        sa.Column("ubicacion", sa.String(length=100), nullable=False),
        sa.Column("descripcion", sa.Text(), nullable=False),
        sa.Column(
            "caracteristicas",
            postgresql.ARRAY(sa.String(length=50)),
            server_default=sa.text("'{}'"),
            nullable=False,
        ),
        sa.Column(
            "estado",
            sa.String(length=20),
            server_default=sa.text("'pendiente'"),
            nullable=False,
        ),
        sa.Column("motivo_rechazo", sa.String(length=500), nullable=True),
        sa.Column(
            "creado_en",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "actualizado_en",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("aprobado_en", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["vendedor_id"], ["usuarios.id"], name="fk_anuncios_vendedor_id", ondelete="RESTRICT"
        ),
        sa.CheckConstraint("anio >= 1980", name="ck_anuncios_anio"),
        sa.CheckConstraint("precio BETWEEN 100 AND 1000000", name="ck_anuncios_precio"),
        sa.CheckConstraint("kilometraje BETWEEN 0 AND 1000000", name="ck_anuncios_kilometraje"),
        sa.CheckConstraint("condicion IN ('nuevo', 'usado')", name="ck_anuncios_condicion"),
        sa.CheckConstraint(
            "condicion <> 'nuevo' OR kilometraje <= 500", name="ck_anuncios_nuevo_km"
        ),
        sa.CheckConstraint(
            "tipo_carroceria IN ('sedan', 'suv', 'pickup', 'hatchback', 'coupe', 'van', 'otro')",
            name="ck_anuncios_tipo_carroceria",
        ),
        sa.CheckConstraint(
            "transmision IN ('automatica', 'manual')", name="ck_anuncios_transmision"
        ),
        sa.CheckConstraint(
            "combustible IN ('gasolina', 'diesel', 'hibrido', 'electrico')",
            name="ck_anuncios_combustible",
        ),
        sa.CheckConstraint(
            "char_length(descripcion) BETWEEN 1 AND 2000", name="ck_anuncios_descripcion"
        ),
        sa.CheckConstraint(
            "cardinality(caracteristicas) <= 20", name="ck_anuncios_caracteristicas"
        ),
        sa.CheckConstraint(
            "estado IN ('pendiente', 'aprobado', 'rechazado', 'pausado', 'retirado')",
            name="ck_anuncios_estado",
        ),
        sa.CheckConstraint(
            "(estado = 'rechazado') = (motivo_rechazo IS NOT NULL)", name="ck_anuncios_motivo"
        ),
        sa.CheckConstraint(
            "(estado IN ('aprobado', 'pausado', 'retirado')) = (aprobado_en IS NOT NULL)",
            name="ck_anuncios_aprobado_en",
        ),
    )
    op.create_index("ix_anuncios_vendedor_id", "anuncios", ["vendedor_id"])
    op.create_index(
        "ix_anuncios_estado_aprobado_en", "anuncios", ["estado", sa.text("aprobado_en DESC")]
    )
    op.create_index("ix_anuncios_precio", "anuncios", ["precio"])
    op.create_index("ix_anuncios_marca", "anuncios", [sa.text("lower(marca)")])

    op.create_table(
        "fotos",
        sa.Column("id", sa.Integer(), sa.Identity(), nullable=False),
        sa.Column("anuncio_id", sa.Integer(), nullable=False),
        sa.Column("url", sa.String(length=500), nullable=False),
        sa.Column("public_id", sa.String(length=255), nullable=True),
        sa.Column("orden", sa.SmallInteger(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["anuncio_id"], ["anuncios.id"], name="fk_fotos_anuncio_id", ondelete="CASCADE"
        ),
        sa.CheckConstraint("orden >= 0", name="ck_fotos_orden"),
    )
    op.create_index("ix_fotos_anuncio_id_orden", "fotos", ["anuncio_id", "orden"])


def downgrade() -> None:
    op.drop_index("ix_fotos_anuncio_id_orden", table_name="fotos")
    op.drop_table("fotos")
    op.drop_index("ix_anuncios_marca", table_name="anuncios")
    op.drop_index("ix_anuncios_precio", table_name="anuncios")
    op.drop_index("ix_anuncios_estado_aprobado_en", table_name="anuncios")
    op.drop_index("ix_anuncios_vendedor_id", table_name="anuncios")
    op.drop_table("anuncios")
