from django.core.management.base import BaseCommand

from apps.merchants.models import City


IRAQ_GOVERNORATES = [
    ("Baghdad", "بغداد"),
    ("Basra", "البصرة"),
    ("Nineveh", "نينوى"),
    ("Erbil", "أربيل"),
    ("Najaf", "النجف"),
    ("Karbala", "كربلاء"),
    ("Kirkuk", "كركوك"),
    ("Sulaymaniyah", "السليمانية"),
    ("Duhok", "دهوك"),
    ("Anbar", "الأنبار"),
    ("Babylon", "بابل"),
    ("Diyala", "ديالى"),
    ("Dhi Qar", "ذي قار"),
    ("Saladin", "صلاح الدين"),
    ("Al-Qadisiyyah", "القادسية"),
    ("Muthanna", "المثنى"),
    ("Maysan", "ميسان"),
    ("Wasit", "واسط"),
]


class Command(BaseCommand):
    """Ensure all 18 Iraqi governorates exist in the City table."""

    help = "Seed all 18 Iraqi governorates into merchants_cities idempotently."

    def handle(self, *args, **options):
        created_count = 0
        for name_en, name_ar in IRAQ_GOVERNORATES:
            city, created = City.objects.get_or_create(
                name_en=name_en,
                defaults={
                    "name_ar": name_ar,
                    "governorate_ar": name_ar,
                    "is_active": True,
                },
            )
            if created:
                created_count += 1
            else:
                updates = []
                if not city.governorate_ar:
                    city.governorate_ar = name_ar
                    updates.append("governorate_ar")
                if not city.is_active:
                    city.is_active = True
                    updates.append("is_active")
                if updates:
                    city.save(update_fields=updates)

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded Iraqi governorates: {created_count} created, "
                f"{City.objects.count()} total cities."
            )
        )
