"""Analytics & Financial Reporting models (Operating & Platform Expenses)."""

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.common.models import UUIDTimeStampedModel


class PlatformExpense(UUIDTimeStampedModel):
    """Operating expenses & financial costs tracked against platform revenues in P&L reports."""

    class Category(models.TextChoices):
        MARKETING = "MARKETING", "تسويق وإعلانات"
        SALARIES = "SALARIES", "رواتب وأجور"
        SERVERS_TECH = "SERVERS_TECH", "سيرفرات وتقنية وبرمجة"
        OFFICE_RENT = "OFFICE_RENT", "إيجار ومصاريف مكتب"
        RIDER_INCENTIVES = "RIDER_INCENTIVES", "حوافز ومكافآت المناديب"
        COMPENSATION_LOSS = "COMPENSATION_LOSS", "تعويضات وخسائر تشغيلية"
        SUPPORT_OPS = "SUPPORT_OPS", "دعم فني وتشغيل يومي"
        OTHER = "OTHER", "مصاريف أخرى"

    class PaymentChannel(models.TextChoices):
        CASH = "CASH", "نقدي / صندوق"
        ZAIN_CASH = "ZAIN_CASH", "زين كاش"
        MASTERCARD = "MASTERCARD", "ماستر كارد / كي كارد"
        BANK_TRANSFER = "BANK_TRANSFER", "تحويل مصرفي"
        OTHER = "OTHER", "أخرى"

    title = models.CharField(max_length=180)
    category = models.CharField(
        max_length=32,
        choices=Category.choices,
        default=Category.OTHER,
        db_index=True,
    )
    amount_iqd = models.BigIntegerField()
    expense_date = models.DateField(default=timezone.localdate, db_index=True)
    payment_channel = models.CharField(
        max_length=24,
        choices=PaymentChannel.choices,
        default=PaymentChannel.CASH,
    )
    reference_no = models.CharField(max_length=120, blank=True, default="")
    notes = models.TextField(blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_platform_expenses",
    )

    class Meta:
        db_table = "analytics_platform_expenses"
        ordering = ["-expense_date", "-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount_iqd__gt=0),
                name="chk_platform_expense_positive",
            )
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.amount_iqd} IQD)"
