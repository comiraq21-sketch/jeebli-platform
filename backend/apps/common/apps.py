from django.apps import AppConfig


class CommonConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.common"
    verbose_name = "Common"

    def ready(self):
        # Register OpenAPI authentication extensions for drf-spectacular
        import apps.common.openapi  # noqa: F401
