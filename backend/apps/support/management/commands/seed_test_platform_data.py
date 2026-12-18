"""Management command to seed or safely purge tagged TEST platform data (including Live Chat threads)."""

from django.core.management.base import BaseCommand

from apps.support.test_data_views import purge_platform_test_data, seed_platform_test_data


class Command(BaseCommand):
    help = "Seed or safely purge tagged TEST platform data (customers, riders, merchants, orders, staff, live chat)."

    def add_arguments(self, parser):
        parser.add_argument("--purge", action="store_true", help="Safely remove all tagged TEST data.")

    def handle(self, *args, **options):
        if options["purge"]:
            deleted = purge_platform_test_data()
            self.stdout.write(self.style.SUCCESS(f"Purged TEST data safely: {deleted}"))
        else:
            res = seed_platform_test_data()
            self.stdout.write(self.style.SUCCESS(f"Seeded TEST data cleanly: {res['counts']}"))
