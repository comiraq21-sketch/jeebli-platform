"""Celery tasks for JEEBLI dispatch watchdog and scheduled maintenance."""

from __future__ import annotations

import logging

from celery import shared_task

from apps.dispatch.escalation import run_timeouts_and_escalations_sweep

logger = logging.getLogger(__name__)


@shared_task(name="apps.dispatch.tasks.run_dispatch_watchdog_sweep")
def run_dispatch_watchdog_sweep(
    merchant_timeout_min: int = 5,
    rider_timeout_min: int = 3,
    stuck_stage_min: int = 20,
) -> dict:
    """Periodic dispatch watchdog sweep updating dispatch_watchdog_heartbeat."""
    result = run_timeouts_and_escalations_sweep(
        merchant_timeout_min=merchant_timeout_min,
        rider_timeout_min=rider_timeout_min,
        stuck_stage_min=stuck_stage_min,
    )
    logger.info("dispatch_watchdog_sweep_completed", extra={"summary": result})
    return result
