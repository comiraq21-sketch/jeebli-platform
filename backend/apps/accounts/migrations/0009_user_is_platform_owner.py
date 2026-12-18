# Generated manually for JEEBLI Platform Owner ironclad protection

from django.db import migrations, models


def mark_primary_platform_owner(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    owner = (
        User.objects.filter(phone="+9647844112111").first()
        or User.objects.filter(is_superuser=True).order_by("created_at").first()
    )
    if owner and not owner.is_platform_owner:
        owner.is_platform_owner = True
        owner.save(update_fields=["is_platform_owner"])


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0008_riderprofile_working_zone_ids"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="is_platform_owner",
            field=models.BooleanField(db_index=True, default=False),
        ),
        migrations.RunPython(mark_primary_platform_owner, migrations.RunPython.noop),
    ]
