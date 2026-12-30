"""
Module 13 — System Models (Global configuration & feature flags).

Tables: system_settings
Schema: platform
"""

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, String, text
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class SystemSetting(Base):
    """Stores single-source-of-truth platform configuration values (e.g. active_design)."""

    __tablename__ = "system_settings"
    __table_args__ = (
        CheckConstraint(
            "key != 'active_design' OR value IN ('design_1', 'design_2', 'design_3')",
            name="ck_system_settings_active_design",
        ),
        {"schema": "platform"},
    )

    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_by: Mapped[str | None] = mapped_column(String(255), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=text("NOW()"),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
