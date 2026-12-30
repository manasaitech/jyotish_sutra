"""add_system_settings

Revision ID: d4f1a2b3c4e5
Revises: ccee45bac0f5
Create Date: 2026-12-30 16:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd4f1a2b3c4e5'
down_revision: Union[str, Sequence[str], None] = 'ccee45bac0f5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create platform.system_settings and seed active_design = design_1."""
    op.create_table(
        'system_settings',
        sa.Column('key', sa.String(length=100), nullable=False),
        sa.Column('value', sa.String(length=255), nullable=False),
        sa.Column('updated_by', sa.String(length=255), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('NOW()'), nullable=False),
        sa.CheckConstraint(
            "key != 'active_design' OR value IN ('design_1', 'design_2', 'design_3')",
            name='ck_system_settings_active_design',
        ),
        sa.PrimaryKeyConstraint('key'),
        schema='platform',
    )
    op.execute(
        sa.text(
            "INSERT INTO platform.system_settings (key, value) "
            "VALUES ('active_design', 'design_1') "
            "ON CONFLICT (key) DO NOTHING"
        )
    )


def downgrade() -> None:
    """Drop platform.system_settings."""
    op.drop_table('system_settings', schema='platform')
