"""timescaledb_hypertable_and_history

Revision ID: b7e2f4a1c9d0
Revises: 83c29a5c5572
Create Date: 2026-12-04 13:40:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "b7e2f4a1c9d0"
down_revision: Union[str, Sequence[str], None] = "83c29a5c5572"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS timescaledb CASCADE;")
        op.execute("ALTER TABLE sensor_readings DROP CONSTRAINT IF EXISTS sensor_readings_pkey;")
        op.execute("ALTER TABLE sensor_readings ADD PRIMARY KEY (id, timestamp);")
        op.execute(
            "SELECT create_hypertable('sensor_readings', 'timestamp', if_not_exists => TRUE, migrate_data => TRUE);"
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE sensor_readings DROP CONSTRAINT IF EXISTS sensor_readings_pkey;")
        op.execute("ALTER TABLE sensor_readings ADD PRIMARY KEY (id);")
