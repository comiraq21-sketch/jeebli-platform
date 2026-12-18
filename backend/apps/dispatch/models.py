"""Dispatch, Atomic OrderAssignments, DeliveryTasks, DeliveryProofs, and LocationUpdates."""

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.accounts.models import RiderProfile
from apps.common.models import UUIDTimeStampedModel
from apps.orders.models import Order


class OrderAssignment(UUIDTimeStampedModel):
    class Status(models.TextChoices):
        OFFERED = "OFFERED", "معروض"
        ACCEPTED = "ACCEPTED", "مقبول"
        REJECTED = "REJECTED", "مرفوض"
        EXPIRED = "EXPIRED", "منتهي المهلة"
        REASSIGNED = "REASSIGNED", "معاد التعيين"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="assignments")
    rider = models.ForeignKey(RiderProfile, on_delete=models.CASCADE, related_name="assignments")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OFFERED)
    offered_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dispatch_order_assignments"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["order"],
                condition=Q(status="ACCEPTED"),
                name="uniq_single_accepted_assignment_per_order",
            )
        ]


class DeliveryTask(UUIDTimeStampedModel):
    class TaskType(models.TextChoices):
        PURCHASE = "PURCHASE", "شراء"
        PICKUP = "PICKUP", "استلام"
        DROPOFF = "DROPOFF", "تسليم"

    class Status(models.TextChoices):
        PENDING = "PENDING", "معلق"
        IN_PROGRESS = "IN_PROGRESS", "قيد التنفيذ"
        COMPLETED = "COMPLETED", "مكتمل"
        FAILED = "FAILED", "متعذر"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="delivery_tasks")
    task_sequence = models.PositiveSmallIntegerField(default=1)
    task_type = models.CharField(max_length=16, choices=TaskType.choices)
    address_text = models.CharField(max_length=255)
    lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "dispatch_delivery_tasks"
        ordering = ["task_sequence"]


class DeliveryProof(UUIDTimeStampedModel):
    class ProofType(models.TextChoices):
        OTP = "OTP", "رمز تحقق"
        PHOTO = "PHOTO", "صورة"
        SIGNATURE = "SIGNATURE", "توقيع"
        RECEIPT = "RECEIPT", "إيصال شراء"

    delivery_task = models.ForeignKey(DeliveryTask, on_delete=models.CASCADE, related_name="proofs")
    proof_type = models.CharField(max_length=16, choices=ProofType.choices)
    otp_verified = models.BooleanField(default=False)
    file_url = models.URLField(blank=True)
    captured_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )

    class Meta:
        db_table = "dispatch_delivery_proofs"


class LocationUpdate(UUIDTimeStampedModel):
    rider = models.ForeignKey(RiderProfile, on_delete=models.CASCADE, related_name="location_updates")
    order = models.ForeignKey(
        Order, on_delete=models.SET_NULL, null=True, blank=True, related_name="location_updates"
    )
    lat = models.DecimalField(max_digits=9, decimal_places=6)
    lng = models.DecimalField(max_digits=9, decimal_places=6)
    accuracy_m = models.FloatField(null=True, blank=True)
    recorded_at = models.DateTimeField()

    class Meta:
        db_table = "dispatch_location_updates"
        ordering = ["-recorded_at"]
