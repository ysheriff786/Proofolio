"""admin roles, audit log and portfolio privacy

Revision ID: f3b7c1a9d2e4
Revises: d9cab8e8ff31
Create Date: 2027-01-02 10:00:00.000000

Non-destructive migration: existing rows receive safe defaults (all existing
accounts become active students; existing portfolios keep showing all sections).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f3b7c1a9d2e4"
down_revision: Union[str, None] = "d9cab8e8ff31"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("role", sa.String(length=20), nullable=False, server_default="student"),
    )
    op.add_column(
        "users",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
    )
    op.create_index(op.f("ix_users_role"), "users", ["role"], unique=False)

    op.add_column(
        "student_profiles",
        sa.Column("career_interests", sa.String(length=300), nullable=False, server_default=""),
    )

    for column in (
        "show_about",
        "show_education",
        "show_skills",
        "show_certificates",
        "show_github",
        "show_linkedin",
        "show_timeline",
        "show_location",
    ):
        op.add_column(
            "portfolios",
            sa.Column(column, sa.Boolean(), nullable=False, server_default=sa.true()),
        )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("admin_id", sa.Uuid(), nullable=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("target_user_id", sa.Uuid(), nullable=True),
        sa.Column("meta", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["admin_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["target_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_audit_logs_admin_id"), "audit_logs", ["admin_id"], unique=False)
    op.create_index(op.f("ix_audit_logs_action"), "audit_logs", ["action"], unique=False)
    op.create_index(
        op.f("ix_audit_logs_target_user_id"), "audit_logs", ["target_user_id"], unique=False
    )
    op.create_index(op.f("ix_audit_logs_created_at"), "audit_logs", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_audit_logs_created_at"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_target_user_id"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_action"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_admin_id"), table_name="audit_logs")
    op.drop_table("audit_logs")

    for column in (
        "show_location",
        "show_timeline",
        "show_linkedin",
        "show_github",
        "show_certificates",
        "show_skills",
        "show_education",
        "show_about",
    ):
        op.drop_column("portfolios", column)

    op.drop_column("student_profiles", "career_interests")

    op.drop_index(op.f("ix_users_role"), table_name="users")
    op.drop_column("users", "is_active")
    op.drop_column("users", "role")
