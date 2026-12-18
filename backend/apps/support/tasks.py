"""Celery scheduled tasks for JEEBLI platform support (automatic server backups)."""

from __future__ import annotations

import logging

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(name="apps.support.tasks.run_scheduled_database_backup")
def run_scheduled_database_backup(force: bool = False) -> dict:
    """Check backup policy (DAILY / WEEKLY / MONTHLY) and execute an automatic server backup when due."""
    from apps.support.system_settings_views import execute_scheduled_backup_if_due

    result = execute_scheduled_backup_if_due(force=force)
    logger.info("scheduled_database_backup_check", extra={"summary": result})
    return result
