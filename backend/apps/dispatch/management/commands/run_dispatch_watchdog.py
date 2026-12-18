"""Management command running the dispatch timeouts, auto-reassignment & escalation watchdog."""

from __future__ import annotations

import json
import time

from django.core.management.base import BaseCommand

from apps.dispatch.escalation import run_timeouts_and_escalations_sweep


class Command(BaseCommand):
    help = "Run the JEEBLI dispatch timeouts, auto-reassignment & escalation watchdog."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Run one sweep and exit.")
        parser.add_argument("--interval", type=int, default=30, help="Loop interval in seconds.")
        parser.add_argument("--merchant-timeout", type=int, default=5)
        parser.add_argument("--rider-timeout", type=int, default=3)
        parser.add_argument("--stuck-timeout", type=int, default=20)

    def handle(self, *args, **options):
        once = options["once"]
        interval = max(5, int(options["interval"]))
        while True:
            result = run_timeouts_and_escalations_sweep(
                merchant_timeout_min=options["merchant_timeout"],
                rider_timeout_min=options["rider_timeout"],
                stuck_stage_min=options["stuck_timeout"],
            )
            self.stdout.write(json.dumps(result, ensure_ascii=False))
            if once:
                break
            time.sleep(interval)
