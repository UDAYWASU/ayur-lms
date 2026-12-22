"""attendance status and mentor

Revision ID: 50d4171a64ed
Revises: c39b703c26b9
Create Date: 2026-12-22 11:20:14.676124

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '50d4171a64ed'
down_revision: Union[str, Sequence[str], None] = 'c39b703c26b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("mentor_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_users_mentor_id", "users", "users", ["mentor_id"], ["id"])
    op.add_column("attendance", sa.Column("status", sa.String(20), nullable=True))
    op.add_column("attendance", sa.Column("reason", sa.String(), nullable=True))
    op.execute("UPDATE attendance SET status = CASE WHEN present THEN 'present' ELSE 'absent' END")
    op.alter_column("attendance", "status", nullable=False)
    op.drop_column("attendance", "present")


def downgrade() -> None:
    op.add_column("attendance", sa.Column("present", sa.Boolean(), nullable=True))
    op.execute("UPDATE attendance SET present = (status <> 'absent')")
    op.alter_column("attendance", "present", nullable=False)
    op.drop_column("attendance", "reason")
    op.drop_column("attendance", "status")
    op.drop_constraint("fk_users_mentor_id", "users", type_="foreignkey")
    op.drop_column("users", "mentor_id")