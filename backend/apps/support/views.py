"""Views for Support, Complaints, Disputes, Coupons, Promotions, CMS, FAQs, FeatureFlags, SystemSettings."""

from concurrent.futures import ThreadPoolExecutor
import json
import re
import urllib.parse
import urllib.request

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import RoleCode, User
from apps.accounts.permissions import IsPlatformAdmin, require_admin_permission
from apps.accounts.rbac import mask_phone_number
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.dispatch.services import build_live_rider_markers
from apps.merchants.models import MerchantStore, StoreBranch
from apps.merchants.permissions import IsAdminOrReadOnly, is_platform_admin
from apps.notifications.services import send_notification
from apps.support.models import (
    CMSPage,
    Complaint,
    Coupon,
    Dispute,
    FAQItem,
    FeatureFlag,
    Promotion,
    SupportTicket,
    SupportTicketMessage,
    SystemSetting,
)
from apps.support.serializers import (
    CMSPageSerializer,
    ComplaintSerializer,
    CouponSerializer,
    DisputeSerializer,
    FAQItemSerializer,
    FeatureFlagSerializer,
    PromotionSerializer,
    SupportTicketMessageSerializer,
    SupportTicketSerializer,
    SystemSettingSerializer,
)
from apps.wallets.models import Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


def _resolve_user_wallet(user: User) -> Wallet:
    existing = (
        Wallet.objects.filter(owner_user=user)
        .order_by("wallet_type")
        .first()
    )
    if existing is not None:
        return existing
    return get_or_create_wallet(wallet_type=Wallet.WalletType.CUSTOMER, owner_user=user)


class SupportTicketViewSet(viewsets.ModelViewSet):
    serializer_class = SupportTicketSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status", "priority", "category"]

    def get_queryset(self):
        qs = (
            SupportTicket.objects.select_related("user", "order", "assigned_admin")
            .annotate(messages_count=Count("messages"))
            .all()
        )
        if not is_platform_admin(self.request.user):
            qs = qs.filter(user=self.request.user)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(subject__icontains=search)
                | Q(description__icontains=search)
                | Q(user__full_name__icontains=search)
                | Q(user__phone__icontains=search)
                | Q(order__order_number__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        target_user = self.request.user
        raw_user_id = self.request.data.get("user_id")
        if is_platform_admin(self.request.user) and raw_user_id:
            target_user = User.objects.filter(id=raw_user_id).first() or self.request.user
        ticket = serializer.save(user=target_user)
        if is_platform_admin(self.request.user):
            record_audit_log(
                actor=self.request.user,
                action="SUPPORT_TICKET_CREATED",
                entity_type="SupportTicket",
                entity_id=str(ticket.id),
                after={"subject": ticket.subject, "user_id": str(target_user.id)},
                request=self.request,
            )

    def perform_update(self, serializer):
        if not is_platform_admin(self.request.user):
            raise PermissionDenied("تحديث حالة التذاكر مخصص لفريق الدعم والإدارة.")
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="SUPPORT_TICKET_UPDATED",
            entity_type="SupportTicket",
            entity_id=str(updated.id),
            after={"status": updated.status, "resolution_note": updated.resolution_note},
            request=self.request,
        )

    @action(detail=True, methods=["get"], url_path="messages")
    def messages(self, request, pk=None):
        ticket = self.get_object()
        msgs = ticket.messages.select_related("sender").all()
        if not is_platform_admin(request.user):
            msgs = msgs.filter(is_internal_note=False)
        return api_success(SupportTicketMessageSerializer(msgs, many=True).data)

    @action(detail=True, methods=["post"], url_path="reply")
    def reply(self, request, pk=None):
        ticket = self.get_object()
        body = str(request.data.get("body") or "").strip()
        if not body:
            raise ValidationError({"body": "محتوى الرد مطلوب."})
        admin_user = is_platform_admin(request.user)
        is_internal = bool(request.data.get("is_internal_note", False)) if admin_user else False

        msg = SupportTicketMessage.objects.create(
            ticket=ticket,
            sender=request.user,
            body=body,
            is_internal_note=is_internal,
        )

        if admin_user:
            new_status = request.data.get("status")
            new_priority = request.data.get("priority")
            new_assignee = request.data.get("assigned_admin")
            update_fields: list[str] = ["updated_at"]
            if new_status in SupportTicket.Status.values:
                ticket.status = new_status
                update_fields.append("status")
                if new_status in (SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED) and not is_internal:
                    ticket.resolution_note = body
                    update_fields.append("resolution_note")
            elif not is_internal and ticket.status == SupportTicket.Status.OPEN:
                ticket.status = SupportTicket.Status.IN_PROGRESS
                update_fields.append("status")

            if new_priority in SupportTicket.Priority.values:
                ticket.priority = new_priority
                update_fields.append("priority")
            if "assigned_admin" in request.data:
                ticket.assigned_admin = (
                    User.objects.filter(id=new_assignee).first() if new_assignee else None
                )
                update_fields.append("assigned_admin")
            elif not ticket.assigned_admin:
                ticket.assigned_admin = request.user
                update_fields.append("assigned_admin")

            ticket.save(update_fields=list(dict.fromkeys(update_fields)))

            notify_user = request.data.get("notify_user", True)
            if not is_internal and bool(notify_user):
                send_notification(
                    user=ticket.user,
                    channel="PUSH",
                    event_type="SUPPORT_TICKET_REPLY",
                    dedup_key=f"ticket-reply:{msg.id}",
                    title_ar=f"رد جديد على تذكرة الدعم: {ticket.subject[:60]}",
                    body_ar=body[:200],
                    priority="HIGH",
                    action_url="/support",
                )

            record_audit_log(
                actor=request.user,
                action="SUPPORT_TICKET_REPLIED",
                entity_type="SupportTicket",
                entity_id=str(ticket.id),
                after={"is_internal_note": is_internal, "status": ticket.status},
                request=request,
            )

        refreshed = SupportTicket.objects.select_related("user", "order", "assigned_admin").annotate(
            messages_count=Count("messages")
        ).get(pk=ticket.pk)
        return api_success(
            {
                "message": SupportTicketMessageSerializer(msg).data,
                "ticket": SupportTicketSerializer(refreshed).data,
            },
            status_code=status.HTTP_201_CREATED,
        )


class ComplaintViewSet(viewsets.ModelViewSet):
    serializer_class = ComplaintSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status", "against_type"]
    search_fields = ["subject", "description", "order__order_number", "complainant__full_name", "complainant__phone"]

    def get_queryset(self):
        qs = Complaint.objects.select_related("complainant", "order").all()
        if not is_platform_admin(self.request.user):
            qs = qs.filter(complainant=self.request.user)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(description__icontains=search)
                | Q(complainant__full_name__icontains=search)
                | Q(complainant__phone__icontains=search)
                | Q(order__order_number__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(complainant=self.request.user)

    def perform_update(self, serializer):
        if not is_platform_admin(self.request.user):
            raise PermissionDenied("معالجة الشكاوى مخصصة للإدارة.")
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="COMPLAINT_UPDATED",
            entity_type="Complaint",
            entity_id=str(updated.id),
            after={"status": updated.status, "resolution_note": updated.resolution_note},
            request=self.request,
        )

    @action(detail=True, methods=["post"], url_path="resolve")
    def resolve(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("معالجة الشكاوى مخصصة للإدارة.")
        complaint = self.get_object()
        new_status = str(request.data.get("status") or Complaint.Status.RESOLVED).strip()
        if new_status not in (
            Complaint.Status.INVESTIGATING,
            Complaint.Status.RESOLVED,
            Complaint.Status.DISMISSED,
        ):
            raise ValidationError({"status": "حالة الشكوى غير صالحة."})
        note = str(request.data.get("resolution_note") or "").strip()
        try:
            comp_iqd = int(request.data.get("compensation_iqd") or 0)
        except (TypeError, ValueError):
            comp_iqd = 0
        if comp_iqd < 0:
            raise ValidationError({"compensation_iqd": "مبلغ التعويض لا يمكن أن يكون سالباً."})

        wallet_credited = 0
        wallet_balance_after = None
        with transaction.atomic():
            complaint.status = new_status
            if note:
                complaint.resolution_note = note
            complaint.save(update_fields=["status", "resolution_note", "updated_at"])

            if comp_iqd > 0 and new_status == Complaint.Status.RESOLVED:
                raw_idem = str(request.headers.get("Idempotency-Key") or request.data.get("idempotency_key") or "").strip()
                if not raw_idem:
                    raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب لتعويض الشكاوى."})
                wallet = _resolve_user_wallet(complaint.complainant)
                entry, created = post_ledger_entry(
                    wallet_id=wallet.id,
                    entry_type=WalletLedger.EntryType.REFUND,
                    amount_iqd=comp_iqd,
                    reference_type="Complaint",
                    reference_id=str(complaint.id),
                    idempotency_key=f"complaint-comp:{complaint.id}",
                    description=f"تعويض شكوى دعم: {note[:100] or 'موافقة الإدارة'}",
                    actor=request.user,
                )
                wallet_credited = entry.amount_iqd if created else 0
                wallet_balance_after = entry.balance_after_iqd

        if bool(request.data.get("notify_complainant", True)):
            comp_txt = f" وتم إضافة تعويض {wallet_credited:,} د.ع لمحفظتك." if wallet_credited > 0 else ""
            send_notification(
                user=complaint.complainant,
                channel="PUSH",
                event_type="COMPLAINT_UPDATED",
                dedup_key=f"complaint-resolve:{complaint.id}:{complaint.status}:{wallet_credited}",
                title_ar=f"تحديث الشكوى: {complaint.get_status_display()}",
                body_ar=f"{note or 'تمت مراجعة شكواك من فريق الدعم.'}{comp_txt}",
                priority="HIGH",
                action_url="/support",
            )

        record_audit_log(
            actor=request.user,
            action="COMPLAINT_RESOLVED_ADMIN",
            entity_type="Complaint",
            entity_id=str(complaint.id),
            after={
                "status": complaint.status,
                "resolution_note": complaint.resolution_note,
                "wallet_credited_iqd": wallet_credited,
            },
            request=request,
        )
        return api_success(
            {
                "complaint": ComplaintSerializer(complaint).data,
                "wallet_credited_iqd": wallet_credited,
                "wallet_balance_after_iqd": wallet_balance_after,
            }
        )


class DisputeViewSet(viewsets.ModelViewSet):
    serializer_class = DisputeSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status"]
    search_fields = ["reason", "order__order_number", "opened_by__full_name", "opened_by__phone"]

    def get_queryset(self):
        qs = Dispute.objects.select_related("order", "opened_by", "resolved_by").all()
        if not is_platform_admin(self.request.user):
            qs = qs.filter(opened_by=self.request.user)
        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(order__order_number__icontains=search)
                | Q(opened_by__full_name__icontains=search)
                | Q(opened_by__phone__icontains=search)
                | Q(decision__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(opened_by=self.request.user)

    def perform_update(self, serializer):
        if not is_platform_admin(self.request.user):
            raise PermissionDenied("حل النزاعات مخصص للإدارة.")
        extra = {}
        new_status = serializer.validated_data.get("status")
        if new_status in {Dispute.Status.RESOLVED_REFUND, Dispute.Status.RESOLVED_REJECTED}:
            extra["resolved_by"] = self.request.user
            extra["resolved_at"] = timezone.now()
        updated = serializer.save(**extra)
        record_audit_log(
            actor=self.request.user,
            action="DISPUTE_UPDATED",
            entity_type="Dispute",
            entity_id=str(updated.id),
            after={"status": updated.status, "decision": updated.decision},
            request=self.request,
        )

    @action(detail=True, methods=["post"], url_path="resolve")
    def resolve(self, request, pk=None):
        if not is_platform_admin(request.user):
            raise PermissionDenied("التحكيم في النزاعات المالية مخصص للإدارة.")
        dispute = self.get_object()
        new_status = str(request.data.get("status") or "").strip()
        if new_status not in (
            Dispute.Status.UNDER_REVIEW,
            Dispute.Status.RESOLVED_REFUND,
            Dispute.Status.RESOLVED_REJECTED,
        ):
            raise ValidationError({"status": "حالة النزاع غير صالحة."})

        decision = str(request.data.get("decision") or "").strip()
        execute_wallet_refund = bool(request.data.get("execute_wallet_refund", True))
        try:
            refund_amount = int(
                request.data.get("refund_amount_iqd")
                if request.data.get("refund_amount_iqd") is not None
                else dispute.disputed_amount_iqd
            )
        except (TypeError, ValueError):
            refund_amount = int(dispute.disputed_amount_iqd or 0)
        if refund_amount < 0:
            raise ValidationError({"refund_amount_iqd": "مبلغ الاسترداد لا يمكن أن يكون سالباً."})

        wallet_refunded_iqd = 0
        refund_created = False
        wallet_balance_after = None

        with transaction.atomic():
            dispute.status = new_status
            if decision:
                dispute.decision = decision
            if new_status in (Dispute.Status.RESOLVED_REFUND, Dispute.Status.RESOLVED_REJECTED):
                dispute.resolved_by = request.user
                dispute.resolved_at = timezone.now()
            dispute.save(update_fields=["status", "decision", "resolved_by", "resolved_at", "updated_at"])

            if new_status == Dispute.Status.RESOLVED_REFUND and execute_wallet_refund and refund_amount > 0:
                raw_idem = str(request.headers.get("Idempotency-Key") or request.data.get("idempotency_key") or "").strip()
                if not raw_idem:
                    raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب لاسترداد النزاعات المالية."})
                wallet = _resolve_user_wallet(dispute.opened_by)
                entry, created = post_ledger_entry(
                    wallet_id=wallet.id,
                    entry_type=WalletLedger.EntryType.REFUND,
                    amount_iqd=refund_amount,
                    reference_type="Dispute",
                    reference_id=str(dispute.id),
                    idempotency_key=f"dispute-refund:{dispute.id}",
                    description=f"استرداد نزاع مالي للطلب {dispute.order.order_number}",
                    actor=request.user,
                )
                refund_created = created
                wallet_refunded_iqd = entry.amount_iqd if created else 0
                wallet_balance_after = entry.balance_after_iqd

        if bool(request.data.get("notify_user", True)):
            refund_msg = (
                f" وتم إيداع {wallet_refunded_iqd:,} د.ع في محفظتك."
                if wallet_refunded_iqd > 0
                else ""
            )
            send_notification(
                user=dispute.opened_by,
                channel="PUSH",
                event_type="DISPUTE_RESOLVED",
                dedup_key=f"dispute-resolve:{dispute.id}:{dispute.status}:{wallet_refunded_iqd}",
                title_ar=f"قرار النزاع على الطلب #{dispute.order.order_number}: {dispute.get_status_display()}",
                body_ar=f"{decision or 'تمت مراجعة النزاع المالي وإصدار القرار.'}{refund_msg}",
                priority="HIGH",
                action_url="/support",
            )

        record_audit_log(
            actor=request.user,
            action="DISPUTE_RESOLVED_ADMIN",
            entity_type="Dispute",
            entity_id=str(dispute.id),
            after={
                "status": dispute.status,
                "decision": dispute.decision,
                "wallet_refunded_iqd": wallet_refunded_iqd,
                "refund_created": refund_created,
            },
            request=request,
        )
        return api_success(
            {
                "dispute": DisputeSerializer(dispute).data,
                "wallet_refunded_iqd": wallet_refunded_iqd,
                "refund_created": refund_created,
                "wallet_balance_after_iqd": wallet_balance_after,
            }
        )


class CouponViewSet(viewsets.ModelViewSet):
    queryset = Coupon.objects.all()
    serializer_class = CouponSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["is_active", "discount_type"]
    search_fields = ["code"]


class PromotionViewSet(viewsets.ModelViewSet):
    queryset = Promotion.objects.select_related("store").all()
    serializer_class = PromotionSerializer
    permission_classes = [IsAdminOrReadOnly]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["is_active", "placement", "target_audience"]

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="PROMOTION_CREATED",
            entity_type="Promotion",
            entity_id=str(obj.id),
            after={"title_ar": obj.title_ar, "placement": obj.placement},
            request=self.request,
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="PROMOTION_UPDATED",
            entity_type="Promotion",
            entity_id=str(obj.id),
            after={"title_ar": obj.title_ar, "is_active": obj.is_active},
            request=self.request,
        )


class CMSPageViewSet(viewsets.ModelViewSet):
    serializer_class = CMSPageSerializer
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        if is_platform_admin(self.request.user):
            return CMSPage.objects.all()
        return CMSPage.objects.filter(is_published=True)

    def perform_create(self, serializer):
        obj = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="CMS_PAGE_CREATED",
            entity_type="CMSPage",
            entity_id=obj.slug,
            after={"title_ar": obj.title_ar, "page_type": obj.page_type},
            request=self.request,
        )

    def perform_update(self, serializer):
        next_ver = (serializer.instance.version or 1) + 1
        obj = serializer.save(version=next_ver)
        record_audit_log(
            actor=self.request.user,
            action="CMS_PAGE_UPDATED",
            entity_type="CMSPage",
            entity_id=obj.slug,
            after={"version": obj.version, "is_published": obj.is_published},
            request=self.request,
        )

    @action(detail=False, methods=["post"], url_path="seed-defaults")
    def seed_defaults(self, request):
        if not is_platform_admin(request.user):
            raise PermissionDenied("توليد الصفحات الافتراضية مخصص للإدارة.")
        from apps.support.cms_views import DEFAULT_LEGAL_PAGES

        created_count = 0
        for item in DEFAULT_LEGAL_PAGES:
            _, created = CMSPage.objects.get_or_create(slug=item["slug"], defaults=item)
            if created:
                created_count += 1
        if created_count > 0:
            record_audit_log(
                actor=request.user,
                action="CMS_DEFAULT_PAGES_SEEDED",
                entity_type="CMSPage",
                entity_id="defaults",
                after={"created_count": created_count},
                request=request,
            )
        return api_success(
            {"created_count": created_count, "total_pages": CMSPage.objects.count()}
        )


class FAQItemViewSet(viewsets.ModelViewSet):
    serializer_class = FAQItemSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["is_published", "target_audience", "category_ar"]

    def get_queryset(self):
        if is_platform_admin(self.request.user):
            return FAQItem.objects.all()
        return FAQItem.objects.filter(is_published=True)


class FeatureFlagViewSet(viewsets.ModelViewSet):
    queryset = FeatureFlag.objects.all()
    serializer_class = FeatureFlagSerializer
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    DEFAULT_FLAGS = [
        ("cod_payment_enabled", True, "تفعيل الدفع عند الاستلام (نطاق التجربة المغلقة)", False),
        ("partner_restaurants_only", True, "حصر الطلبات في المطاعم الشريكة المعتمدة", False),
        ("live_order_tracking", True, "تتبع الطلبات والمندوبين المباشر على الخريطة", False),
        ("zone_based_dispatch", True, "توزيع الطلبات والتسعير حسب الزونات الجغرافية", False),
        ("admin_mfa_enforced", True, "إلزامية التحقق الثنائي MFA لحسابات الإدارة", True),
        ("audit_ledger_integrity", True, "حماية سجل التدقيق وسلامة القيود المالية", True),
    ]

    def get_queryset(self):
        if not FeatureFlag.objects.exists():
            for key, enabled, desc, protected in self.DEFAULT_FLAGS:
                FeatureFlag.objects.get_or_create(
                    key=key,
                    defaults={
                        "is_enabled": enabled,
                        "description": desc,
                        "is_security_protected": protected,
                    },
                )
        return super().get_queryset()

    def perform_update(self, serializer):
        flag = serializer.instance
        new_enabled = serializer.validated_data.get("is_enabled", flag.is_enabled)
        # Section 14: Never allow disabling security or ledger integrity via feature flags
        if flag.is_security_protected and not new_enabled:
            raise ValidationError(
                {"is_enabled": "لا يمكن تعطيل مفاتيح الحماية أو سلامة القيود المالية عبر مفاتيح الميزات."}
            )
        before = {"is_enabled": flag.is_enabled}
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="FEATURE_FLAG_UPDATED",
            entity_type="FeatureFlag",
            entity_id=updated.key,
            before=before,
            after={"is_enabled": updated.is_enabled},
            request=self.request,
        )


class SystemSettingViewSet(viewsets.ModelViewSet):
    queryset = SystemSetting.objects.all()
    serializer_class = SystemSettingSerializer
    permission_classes = [IsAuthenticated, require_admin_permission("settings.view", "settings.manage")]

    def get_queryset(self):
        return SystemSetting.objects.all()

    def perform_update(self, serializer):
        updated = serializer.save()
        record_audit_log(
            actor=self.request.user,
            action="SYSTEM_SETTING_UPDATED",
            entity_type="SystemSetting",
            entity_id=updated.key,
            after={"value_json": updated.value_json},
            request=self.request,
        )


class AdminMapsConfigView(APIView):
    """Admin-only configuration for Google Maps JS API vs. Satellite fallback."""

    permission_classes = [IsAuthenticated, require_admin_permission("map.view", "map.manage")]

    def _get_payload(self):
        setting = SystemSetting.objects.filter(key="google_maps_config").first()
        val = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
        env_key = getattr(settings, "MAPS_API_KEY", "") or ""
        google_api_key = str(val.get("google_api_key") or env_key or "").strip()
        provider = str(val.get("provider") or ("google" if google_api_key else "leaflet_satellite"))
        if provider not in {"google", "leaflet_satellite"}:
            provider = "leaflet_satellite"
        return {
            "provider": provider,
            "google_api_key": google_api_key,
            "has_google_key": bool(google_api_key),
        }

    def get(self, request):
        return api_success(self._get_payload())

    def patch(self, request):
        current = self._get_payload()
        provider = str(request.data.get("provider", current["provider"]))
        if provider not in {"google", "leaflet_satellite"}:
            raise ValidationError({"provider": "المزود يجب أن يكون google أو leaflet_satellite."})
        if "google_api_key" in request.data:
            google_api_key = str(request.data.get("google_api_key") or "").strip()
        else:
            google_api_key = current["google_api_key"]

        if provider == "google" and not google_api_key:
            raise ValidationError({"google_api_key": "يرجى إدخال مفتاح Google Maps API أولاً."})

        setting, _ = SystemSetting.objects.get_or_create(
            key="google_maps_config",
            defaults={
                "is_public": False,
                "description": "إعدادات مزود الخرائط في لوحة الإدارة",
            },
        )
        setting.value_json = {
            "provider": provider,
            "google_api_key": google_api_key,
        }
        setting.save(update_fields=["value_json", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="MAPS_CONFIG_UPDATED",
            entity_type="SystemSetting",
            entity_id="google_maps_config",
            after={"provider": provider, "has_google_key": bool(google_api_key)},
            request=request,
        )
        return api_success(self._get_payload())


IRAQ_GOVERNORATES = [
    {"title": "بغداد", "subtitle": "محافظة بغداد، العراق", "lat": 33.3152, "lng": 44.3661, "zoom": 12, "keywords": "بغداد baghdad"},
    {"title": "البصرة", "subtitle": "محافظة البصرة، العراق", "lat": 30.5085, "lng": 47.7804, "zoom": 12, "keywords": "البصرة basra"},
    {"title": "نينوى", "subtitle": "الموصل — محافظة نينوى، العراق", "lat": 36.3489, "lng": 43.1577, "zoom": 11, "keywords": "نينوى الموصل mosul nineveh"},
    {"title": "أربيل", "subtitle": "محافظة أربيل، العراق", "lat": 36.1911, "lng": 44.0092, "zoom": 12, "keywords": "اربيل أربيل erbil hawler"},
    {"title": "النجف", "subtitle": "محافظة النجف الأشرف، العراق", "lat": 32.0000, "lng": 44.3360, "zoom": 11, "keywords": "النجف najaf"},
    {"title": "كربلاء", "subtitle": "محافظة كربلاء المقدسة، العراق", "lat": 32.6160, "lng": 44.0249, "zoom": 11, "keywords": "كربلاء karbala"},
    {"title": "كركوك", "subtitle": "محافظة كركوك، العراق", "lat": 35.4681, "lng": 44.3922, "zoom": 11, "keywords": "كركوك kirkuk"},
    {"title": "السليمانية", "subtitle": "محافظة السليمانية، العراق", "lat": 35.5650, "lng": 45.4329, "zoom": 11, "keywords": "السليمانية sulaymaniyah"},
    {"title": "دهوك", "subtitle": "محافظة دهوك، العراق", "lat": 36.8671, "lng": 42.9885, "zoom": 11, "keywords": "دهوك duhok dohuk"},
    {"title": "الأنبار", "subtitle": "الرمادي — محافظة الأنبار، العراق", "lat": 33.4258, "lng": 43.2992, "zoom": 11, "keywords": "الانبار الأنبار الرمادي الفلوجة anbar"},
    {"title": "بابل", "subtitle": "الحلة — محافظة بابل، العراق", "lat": 32.4722, "lng": 44.4217, "zoom": 11, "keywords": "بابل الحلة babylon hilla"},
    {"title": "ديالى", "subtitle": "بعقوبة — محافظة ديالى، العراق", "lat": 33.7481, "lng": 44.6436, "zoom": 11, "keywords": "ديالى بعقوبة diyala"},
    {"title": "ذي قار", "subtitle": "الناصرية — محافظة ذي قار، العراق", "lat": 31.0439, "lng": 46.2575, "zoom": 11, "keywords": "ذي قار الناصرية dhi qar nasiriyah"},
    {"title": "صلاح الدين", "subtitle": "تكريت — محافظة صلاح الدين، العراق", "lat": 34.6158, "lng": 43.6786, "zoom": 11, "keywords": "صلاح الدين تكريت سامراء salahuddin tikrit"},
    {"title": "القادسية", "subtitle": "الديوانية — محافظة القادسية، العراق", "lat": 31.9929, "lng": 44.9255, "zoom": 11, "keywords": "القادسية الديوانية qadisiyyah diwaniyah"},
    {"title": "المثنى", "subtitle": "السماوة — محافظة المثنى، العراق", "lat": 31.3320, "lng": 45.2944, "zoom": 11, "keywords": "المثنى السماوة muthanna samawah"},
    {"title": "ميسان", "subtitle": "العمارة — محافظة ميسان، العراق", "lat": 31.8356, "lng": 47.1448, "zoom": 11, "keywords": "ميسان العمارة maysan amarah"},
    {"title": "واسط", "subtitle": "الكوت — محافظة واسط، العراق", "lat": 32.5128, "lng": 45.8182, "zoom": 11, "keywords": "واسط الكوت wasit kut"},
]

IRAQ_QUICK_PLACES = IRAQ_GOVERNORATES + [
    # Major Iraqi cities, districts & subdistricts across all governorates
    {"title": "الفلوجة — الأنبار", "subtitle": "قضاء الفلوجة، محافظة الأنبار، العراق", "lat": 33.3491, "lng": 43.7860, "zoom": 13, "keywords": "الفلوجة الفلوجه قضاء الفلوجة fallujah الأنبار الانبار", "type": "city"},
    {"title": "الرمادي — الأنبار", "subtitle": "مركز محافظة الأنبار، العراق", "lat": 33.4258, "lng": 43.2992, "zoom": 13, "keywords": "الرمادي رمادي ramadi الأنبار الانبار", "type": "city"},
    {"title": "هيت — الأنبار", "subtitle": "قضاء هيت، محافظة الأنبار، العراق", "lat": 33.6396, "lng": 42.8266, "zoom": 13, "keywords": "هيت قضاء هيت hit الأنبار", "type": "city"},
    {"title": "حديثة — الأنبار", "subtitle": "قضاء حديثة، محافظة الأنبار، العراق", "lat": 34.1369, "lng": 42.3783, "zoom": 13, "keywords": "حديثة حديثه haditha الأنبار", "type": "city"},
    {"title": "القائم — الأنبار", "subtitle": "قضاء القائم، محافظة الأنبار، العراق", "lat": 34.3917, "lng": 41.0736, "zoom": 13, "keywords": "القائم قائم qaim الأنبار", "type": "city"},
    {"title": "تكريت — صلاح الدين", "subtitle": "مركز محافظة صلاح الدين، العراق", "lat": 34.6158, "lng": 43.6786, "zoom": 13, "keywords": "تكريت tikrit صلاح الدين", "type": "city"},
    {"title": "سامراء — صلاح الدين", "subtitle": "قضاء سامراء، محافظة صلاح الدين، العراق", "lat": 34.1983, "lng": 43.8742, "zoom": 13, "keywords": "سامراء سامرا samarra صلاح الدين", "type": "city"},
    {"title": "بيجي — صلاح الدين", "subtitle": "قضاء بيجي، محافظة صلاح الدين، العراق", "lat": 34.9296, "lng": 43.4925, "zoom": 13, "keywords": "بيجي baiji صلاح الدين", "type": "city"},
    {"title": "بلد — صلاح الدين", "subtitle": "قضاء بلد، محافظة صلاح الدين، العراق", "lat": 34.0149, "lng": 44.1456, "zoom": 13, "keywords": "بلد balad صلاح الدين", "type": "city"},
    {"title": "طوزخورماتو — صلاح الدين", "subtitle": "قضاء طوزخورماتو، صلاح الدين، العراق", "lat": 34.8881, "lng": 44.6326, "zoom": 13, "keywords": "طوزخورماتو طوز خورماتو tuz khurmatu", "type": "city"},
    {"title": "الكوفة — النجف", "subtitle": "قضاء الكوفة، محافظة النجف، العراق", "lat": 32.0294, "lng": 44.4008, "zoom": 13, "keywords": "الكوفة كوفة kufa النجف", "type": "city"},
    {"title": "الحلة — بابل", "subtitle": "مركز محافظة بابل، العراق", "lat": 32.4722, "lng": 44.4217, "zoom": 13, "keywords": "الحلة بابل hilla babylon", "type": "city"},
    {"title": "الكفل — بابل", "subtitle": "ناحية الكفل، محافظة بابل، العراق", "lat": 32.2266, "lng": 44.3769, "zoom": 13, "keywords": "الكفل كفل kifl بابل", "type": "city"},
    {"title": "المسيب — بابل", "subtitle": "قضاء المسيب، محافظة بابل، العراق", "lat": 32.7787, "lng": 44.2901, "zoom": 13, "keywords": "المسيب مسيب musayyib بابل", "type": "city"},
    {"title": "الهندية (طويريج) — كربلاء", "subtitle": "قضاء الهندية، محافظة كربلاء، العراق", "lat": 32.5467, "lng": 44.2225, "zoom": 13, "keywords": "الهندية طويريج hindiya كربلاء", "type": "city"},
    {"title": "كربلاء المقدسة", "subtitle": "مركز محافظة كربلاء، العراق", "lat": 32.6160, "lng": 44.0249, "zoom": 13, "keywords": "كربلاء المقدسة كربلا karbala", "type": "city"},
    {"title": "النجف الأشرف", "subtitle": "مركز محافظة النجف، العراق", "lat": 32.0000, "lng": 44.3360, "zoom": 13, "keywords": "النجف الاشرف نجف najaf", "type": "city"},
    {"title": "البصرة — مركز المدينة", "subtitle": "العشار، البصرة، العراق", "lat": 30.5085, "lng": 47.7804, "zoom": 12, "keywords": "البصرة العشار بصرة basra", "type": "city"},
    {"title": "الزبير — البصرة", "subtitle": "قضاء الزبير، محافظة البصرة، العراق", "lat": 30.3919, "lng": 47.7017, "zoom": 13, "keywords": "الزبير زبير zubair البصرة", "type": "city"},
    {"title": "الفاو — البصرة", "subtitle": "قضاء الفاو، محافظة البصرة، العراق", "lat": 29.9756, "lng": 48.4728, "zoom": 13, "keywords": "الفاو فاو faw البصرة", "type": "city"},
    {"title": "أم قصر — البصرة", "subtitle": "ميناء وناحية أم قصر، البصرة، العراق", "lat": 30.0369, "lng": 47.9261, "zoom": 13, "keywords": "ام قصر أم قصر umm qasr البصرة", "type": "city"},
    {"title": "القرنة — البصرة", "subtitle": "قضاء القرنة، شمال البصرة، العراق", "lat": 31.0156, "lng": 47.4336, "zoom": 13, "keywords": "القرنة قرنة qurna البصرة", "type": "city"},
    {"title": "شط العرب — البصرة", "subtitle": "قضاء شط العرب، محافظة البصرة، العراق", "lat": 30.5200, "lng": 47.8800, "zoom": 13, "keywords": "شط العرب shatt al arab البصرة", "type": "city"},
    {"title": "أربيل — قلعة أربيل", "subtitle": "مركز مدينة أربيل، إقليم كردستان", "lat": 36.1911, "lng": 44.0092, "zoom": 12, "keywords": "اربيل أربيل قلعة هولير erbil hawler", "type": "city"},
    {"title": "سوران — أربيل", "subtitle": "قضاء سوران، محافظة أربيل، العراق", "lat": 36.6531, "lng": 44.5441, "zoom": 13, "keywords": "سوران soran أربيل اربيل", "type": "city"},
    {"title": "شقلاوة — أربيل", "subtitle": "قضاء شقلاوة، محافظة أربيل، العراق", "lat": 36.4044, "lng": 44.3256, "zoom": 13, "keywords": "شقلاوة شقلاوه shaqlawa أربيل اربيل", "type": "city"},
    {"title": "زاخو — دهوك", "subtitle": "إدارة وقضاء زاخو، محافظة دهوك، العراق", "lat": 37.1487, "lng": 42.6859, "zoom": 13, "keywords": "زاخو zakho دهوك", "type": "city"},
    {"title": "حلبجة", "subtitle": "مدينة ومحافظة حلبجة، العراق", "lat": 35.1778, "lng": 45.9861, "zoom": 13, "keywords": "حلبجة حلبجه halabja السليمانية", "type": "city"},
    {"title": "كلار — السليمانية", "subtitle": "قضاء كلار (كرميان)، السليمانية، العراق", "lat": 34.6281, "lng": 45.3211, "zoom": 13, "keywords": "كلار kalar كرميان السليمانية", "type": "city"},
    {"title": "رانية — السليمانية", "subtitle": "قضاء رانية، محافظة السليمانية، العراق", "lat": 36.2564, "lng": 44.8819, "zoom": 13, "keywords": "رانية رانيا ranya السليمانية", "type": "city"},
    {"title": "السليمانية", "subtitle": "مركز مدينة السليمانية، العراق", "lat": 35.5650, "lng": 45.4329, "zoom": 12, "keywords": "السليمانية سليمانية sulaymaniyah", "type": "city"},
    {"title": "الموصل — نينوى", "subtitle": "مركز مدينة الموصل، نينوى", "lat": 36.3489, "lng": 43.1577, "zoom": 12, "keywords": "الموصل موصل نينوى mosul", "type": "city"},
    {"title": "تلعفر — نينوى", "subtitle": "قضاء تلعفر، محافظة نينوى، العراق", "lat": 36.3747, "lng": 42.4536, "zoom": 13, "keywords": "تلعفر تلعفر tal afar نينوى", "type": "city"},
    {"title": "سنجار — نينوى", "subtitle": "قضاء سنجار، محافظة نينوى، العراق", "lat": 36.3208, "lng": 41.8764, "zoom": 13, "keywords": "سنجار شنكال sinjar نينوى", "type": "city"},
    {"title": "الحمدانية (بغديدا) — نينوى", "subtitle": "قضاء الحمدانية، سهل نينوى، العراق", "lat": 36.2708, "lng": 43.3775, "zoom": 13, "keywords": "الحمدانية بغديدا قرقوش hamdaniya نينوى", "type": "city"},
    {"title": "كركوك", "subtitle": "مركز محافظة كركوك، العراق", "lat": 35.4681, "lng": 44.3922, "zoom": 12, "keywords": "كركوك kirkuk", "type": "city"},
    {"title": "بعقوبة — ديالى", "subtitle": "مركز محافظة ديالى، العراق", "lat": 33.7481, "lng": 44.6436, "zoom": 13, "keywords": "بعقوبة بعقوبه baqubah ديالى", "type": "city"},
    {"title": "خانقين — ديالى", "subtitle": "قضاء خانقين، محافظة ديالى، العراق", "lat": 34.3481, "lng": 45.3886, "zoom": 13, "keywords": "خانقين khanaqin ديالى", "type": "city"},
    {"title": "المقدادية — ديالى", "subtitle": "قضاء المقدادية (شهربان)، ديالى، العراق", "lat": 33.9781, "lng": 44.9361, "zoom": 13, "keywords": "المقدادية شهربان muqdadiyah ديالى", "type": "city"},
    {"title": "الشطرة — ذي قار", "subtitle": "قضاء الشطرة، محافظة ذي قار، العراق", "lat": 31.4094, "lng": 46.1728, "zoom": 13, "keywords": "الشطرة شطرة shatra ذي قار الناصرية", "type": "city"},
    {"title": "سوق الشيوخ — ذي قار", "subtitle": "قضاء سوق الشيوخ، ذي قار، العراق", "lat": 30.8925, "lng": 46.4631, "zoom": 13, "keywords": "سوق الشيوخ suq al shuyukh ذي قار", "type": "city"},
    {"title": "الرفاعي — ذي قار", "subtitle": "قضاء الرفاعي، محافظة ذي قار، العراق", "lat": 31.7167, "lng": 46.1083, "zoom": 13, "keywords": "الرفاعي رفاعي rifai ذي قار", "type": "city"},
    {"title": "الديوانية — القادسية", "subtitle": "مركز محافظة القادسية، العراق", "lat": 31.9929, "lng": 44.9255, "zoom": 13, "keywords": "الديوانية ديوانية القادسية diwaniyah", "type": "city"},
    {"title": "عفك — القادسية", "subtitle": "قضاء عفك، محافظة القادسية، العراق", "lat": 32.0636, "lng": 45.2492, "zoom": 13, "keywords": "عفك afak القادسية الديوانية", "type": "city"},
    {"title": "السماوة — المثنى", "subtitle": "مركز محافظة المثنى، العراق", "lat": 31.3320, "lng": 45.2944, "zoom": 13, "keywords": "السماوة سماوة المثنى samawah", "type": "city"},
    {"title": "الرميثة — المثنى", "subtitle": "قضاء الرميثة، محافظة المثنى، العراق", "lat": 31.5289, "lng": 45.2028, "zoom": 13, "keywords": "الرميثة رميثة rumaytha المثنى", "type": "city"},
    {"title": "العمارة — ميسان", "subtitle": "مركز محافظة ميسان، العراق", "lat": 31.8356, "lng": 47.1448, "zoom": 13, "keywords": "العمارة عمارة ميسان amarah", "type": "city"},
    {"title": "الكوت — واسط", "subtitle": "مركز محافظة واسط، العراق", "lat": 32.5128, "lng": 45.8182, "zoom": 13, "keywords": "الكوت كوت واسط kut", "type": "city"},
    {"title": "الصويرة — واسط", "subtitle": "قضاء الصويرة، محافظة واسط، العراق", "lat": 32.9261, "lng": 44.7758, "zoom": 13, "keywords": "الصويرة صويرة suwayrah واسط", "type": "city"},
    {"title": "النعمانية — واسط", "subtitle": "قضاء النعمانية، محافظة واسط، العراق", "lat": 32.5561, "lng": 45.4142, "zoom": 13, "keywords": "النعمانية نعمانية numaniya واسط", "type": "city"},
    {"title": "الحي — واسط", "subtitle": "قضاء الحي، محافظة واسط، العراق", "lat": 32.1742, "lng": 46.0433, "zoom": 13, "keywords": "الحي قضاء الحي hay واسط", "type": "city"},
    # Baghdad districts, suburbs, streets & key landmarks
    {"title": "المنصور — بغداد", "subtitle": "حي المنصور، الكرخ، بغداد", "lat": 33.3119, "lng": 44.3375, "zoom": 14, "keywords": "المنصور mansour بغداد كرخ", "type": "district"},
    {"title": "شارع 14 رمضان — المنصور", "subtitle": "مركز تجاري ومطاعم، المنصور، بغداد", "lat": 33.3145, "lng": 44.3428, "zoom": 15, "keywords": "14 رمضان شارع رمضان المنصور", "type": "street"},
    {"title": "الكرادة داخل — بغداد", "subtitle": "الكرادة، الرصافة، بغداد", "lat": 33.3019, "lng": 44.4267, "zoom": 14, "keywords": "الكرادة كرادة داخل karrada بغداد", "type": "district"},
    {"title": "زيونة — بغداد", "subtitle": "حي زيونة، شارع الربيعي، بغداد", "lat": 33.3324, "lng": 44.4488, "zoom": 14, "keywords": "زيونة الربيعي zayouna بغداد", "type": "district"},
    {"title": "الجادرية — بغداد", "subtitle": "الجادرية، الكرادة، بغداد", "lat": 33.2815, "lng": 44.3831, "zoom": 14, "keywords": "الجادرية جامعة بغداد jadriya", "type": "district"},
    {"title": "الأعظمية — بغداد", "subtitle": "حي الأعظمية، الرصافة، بغداد", "lat": 33.3727, "lng": 44.3614, "zoom": 14, "keywords": "الاعظمية الأعظمية adhamiyah بغداد", "type": "district"},
    {"title": "الكاظمية — بغداد", "subtitle": "مدينة الكاظمية، الكرخ، بغداد", "lat": 33.3792, "lng": 44.3395, "zoom": 14, "keywords": "الكاظمية كاظمية kadhimiya بغداد", "type": "district"},
    {"title": "ساحة الفردوس — بغداد", "subtitle": "مركز بغداد، السعدون", "lat": 33.3156, "lng": 44.4214, "zoom": 15, "keywords": "ساحة الفردوس السعدون بغداد firdos", "type": "landmark"},
    {"title": "ساحة التحرير — بغداد", "subtitle": "وسط بغداد، الباب الشرقي", "lat": 33.3278, "lng": 44.4094, "zoom": 15, "keywords": "ساحة التحرير الباب الشرقي تحرير بغداد tahrir", "type": "landmark"},
    {"title": "شارع المتنبي — بغداد", "subtitle": "الرصافة، وسط بغداد", "lat": 33.3418, "lng": 44.3899, "zoom": 16, "keywords": "شارع المتنبي متنبي mutanabbi بغداد", "type": "street"},
    {"title": "شارع فلسطين — بغداد", "subtitle": "الرصافة، بغداد", "lat": 33.3504, "lng": 44.4152, "zoom": 14, "keywords": "شارع فلسطين بغداد palestine", "type": "street"},
    {"title": "اليرموك — بغداد", "subtitle": "حي اليرموك، الكرخ، بغداد", "lat": 33.2981, "lng": 44.3274, "zoom": 14, "keywords": "اليرموك يرموك yarmouk بغداد", "type": "district"},
    {"title": "الدورة — بغداد", "subtitle": "جنوب بغداد", "lat": 33.2498, "lng": 44.3958, "zoom": 13, "keywords": "الدورة دورة dora بغداد", "type": "district"},
    {"title": "السيدية — بغداد", "subtitle": "الكرخ، بغداد", "lat": 33.2602, "lng": 44.3422, "zoom": 14, "keywords": "السيدية سيدية saidiya بغداد", "type": "district"},
    {"title": "العامرية — بغداد", "subtitle": "حي العامرية، غرب بغداد", "lat": 33.3067, "lng": 44.2878, "zoom": 14, "keywords": "العامرية عامرية amiriya بغداد", "type": "district"},
    {"title": "البياع — بغداد", "subtitle": "حي البياع، الكرخ، بغداد", "lat": 33.2719, "lng": 44.3375, "zoom": 14, "keywords": "البياع بياع bayaa بغداد", "type": "district"},
    {"title": "الشعب — بغداد", "subtitle": "منطقة الشعب، شمال شرق بغداد", "lat": 33.4094, "lng": 44.4017, "zoom": 14, "keywords": "الشعب شعب shaab بغداد", "type": "district"},
    {"title": "البنوك — بغداد", "subtitle": "حي البنوك، الرصافة، بغداد", "lat": 33.3944, "lng": 44.4022, "zoom": 14, "keywords": "البنوك بنوك bunook بغداد", "type": "district"},
    {"title": "حي الجامعة — بغداد", "subtitle": "الكرخ، بغداد", "lat": 33.3186, "lng": 44.2983, "zoom": 14, "keywords": "حي الجامعة جامعة jamia بغداد", "type": "district"},
    {"title": "الغزالية — بغداد", "subtitle": "غرب بغداد", "lat": 33.3372, "lng": 44.2749, "zoom": 14, "keywords": "الغزالية غزالية ghazaliya بغداد", "type": "district"},
    {"title": "أبو غريب — بغداد", "subtitle": "قضاء أبو غريب، غرب بغداد", "lat": 33.3056, "lng": 44.1844, "zoom": 13, "keywords": "ابو غريب أبو غريب abu ghraib بغداد", "type": "city"},
    {"title": "التاجي — بغداد", "subtitle": "قضاء التاجي، شمال بغداد", "lat": 33.5294, "lng": 44.2781, "zoom": 13, "keywords": "التاجي تاجي taji بغداد", "type": "city"},
    {"title": "المحمودية — بغداد", "subtitle": "قضاء المحمودية، جنوب بغداد", "lat": 33.0619, "lng": 44.3647, "zoom": 13, "keywords": "المحمودية محمودية mahmoudiya بغداد", "type": "city"},
    {"title": "المدائن (سلمان باك) — بغداد", "subtitle": "قضاء المدائن، جنوب شرق بغداد", "lat": 33.0989, "lng": 44.5819, "zoom": 13, "keywords": "المدائن مدائن سلمان باك madain بغداد", "type": "city"},
    {"title": "مدينة الصدر — بغداد", "subtitle": "شرق بغداد", "lat": 33.3894, "lng": 44.4581, "zoom": 13, "keywords": "مدينة الصدر صدر sadr city بغداد", "type": "district"},
    {"title": "مول المنصور — بغداد", "subtitle": "المنصور، شارع 14 رمضان، بغداد", "lat": 33.3203, "lng": 44.3528, "zoom": 16, "keywords": "مول المنصور mansour mall بغداد", "type": "landmark"},
    {"title": "بغداد مول — بغداد", "subtitle": "الحارثية، بغداد", "lat": 33.3164, "lng": 44.3653, "zoom": 16, "keywords": "بغداد مول الحارثية baghdad mall", "type": "landmark"},
    {"title": "مطار بغداد الدولي", "subtitle": "طريق المطار، بغداد", "lat": 33.2625, "lng": 44.2346, "zoom": 13, "keywords": "مطار بغداد الدولي airport", "type": "landmark"},
]

_COORDS_RE = re.compile(r"^\s*@?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$")
_AR_DIACRITICS_RE = re.compile(r"[\u064b-\u065f\u0670]")

IRAQ_LAT_MIN = 29.0
IRAQ_LAT_MAX = 37.45
IRAQ_LNG_MIN = 38.75
IRAQ_LNG_MAX = 48.65


def _in_iraq(lat: float, lng: float) -> bool:
    return IRAQ_LAT_MIN <= lat <= IRAQ_LAT_MAX and IRAQ_LNG_MIN <= lng <= IRAQ_LNG_MAX


def _normalize_ar(text: str) -> str:
    s = _AR_DIACRITICS_RE.sub("", (text or "").strip().lower())
    s = (
        s.replace("أ", "ا")
        .replace("إ", "ا")
        .replace("آ", "ا")
        .replace("ٱ", "ا")
        .replace("ة", "ه")
        .replace("ى", "ي")
        .replace("ؤ", "و")
        .replace("ئ", "ي")
    )
    return " ".join(s.split())


def _zoom_for_place_type(place_type: str) -> int:
    t = (place_type or "").lower()
    if t in {"road", "street", "residential", "pedestrian", "primary", "secondary", "restaurant", "cafe", "fast_food", "supermarket", "shop", "mall", "grocery", "school", "university", "hospital", "mosque", "fuel", "landmark", "poi", "middle eastern food"}:
        return 16
    if t in {"suburb", "neighbourhood", "neighborhood", "quarter", "district", "subdistrict"}:
        return 14
    if t in {"city", "town", "village", "county"}:
        return 13
    return 12


def _nominatim_iq_search(query: str, limit: int = 10) -> list[dict]:
    params = {
        "q": query,
        "format": "jsonv2",
        "countrycodes": "iq",
        "viewbox": f"{IRAQ_LNG_MIN},{IRAQ_LAT_MAX},{IRAQ_LNG_MAX},{IRAQ_LAT_MIN}",
        "bounded": "1",
        "addressdetails": "1",
        "accept-language": "ar,en",
        "limit": str(limit),
    }
    url = f"https://nominatim.openstreetmap.org/search?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "JEEBLI-Admin-Platform/1.0 (admin@jeebli.iq)"})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            items = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return []

    if not isinstance(items, list):
        return []

    out: list[dict] = []
    for item in items:
        if not isinstance(item, dict):
            continue
        try:
            lat = round(float(item["lat"]), 6)
            lng = round(float(item["lon"]), 6)
        except (KeyError, TypeError, ValueError):
            continue
        if not _in_iraq(lat, lng):
            continue
        display = str(item.get("display_name") or "")
        parts = [p.strip() for p in display.split(",") if p.strip()]
        title = str(item.get("name") or (parts[0] if parts else query))
        subtitle = "، ".join(parts[1:4]) if len(parts) > 1 else display
        place_type = str(item.get("type") or item.get("category") or "place")
        out.append(
            {
                "id": f"osm-{item.get('place_id', f'{lat}-{lng}')}",
                "title": title,
                "subtitle": subtitle,
                "display_name": display or title,
                "category": str(item.get("category") or "place"),
                "type": place_type,
                "lat": lat,
                "lng": lng,
                "zoom": _zoom_for_place_type(place_type),
            }
        )
    return out


def _photon_iq_search(query: str, limit: int = 10) -> list[dict]:
    params = {
        "q": query,
        "limit": str(limit),
        "bbox": f"{IRAQ_LNG_MIN},{IRAQ_LAT_MIN},{IRAQ_LNG_MAX},{IRAQ_LAT_MAX}",
    }
    url = f"https://photon.komoot.io/api/?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "JEEBLI-Admin-Platform/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return []

    if not isinstance(data, dict):
        return []
    features = data.get("features")
    if not isinstance(features, list):
        return []

    out: list[dict] = []
    for idx, feat in enumerate(features):
        if not isinstance(feat, dict):
            continue
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        if not isinstance(props, dict) or not isinstance(coords, list) or len(coords) < 2:
            continue
        cc = str(props.get("countrycode") or "").upper()
        country_name = str(props.get("country") or "").strip()
        if cc and cc != "IQ":
            continue
        if not cc and country_name not in {"العراق", "Iraq"}:
            continue
        try:
            lng = round(float(coords[0]), 6)
            lat = round(float(coords[1]), 6)
        except (TypeError, ValueError):
            continue
        if not _in_iraq(lat, lng):
            continue
        title = str(props.get("name") or props.get("city") or props.get("state") or query).strip()
        sub_parts = [
            str(props.get(k)).strip()
            for k in ("district", "city", "county", "state", "country")
            if props.get(k) and str(props.get(k)).strip() != title
        ]
        subtitle = "، ".join(list(dict.fromkeys(sub_parts))[:3]) or "العراق"
        place_type = str(props.get("osm_value") or props.get("type") or props.get("osm_key") or "place")
        osm_id = props.get("osm_id") or idx
        out.append(
            {
                "id": f"photon-{osm_id}-{lat}-{lng}",
                "title": title,
                "subtitle": subtitle,
                "display_name": f"{title}، {subtitle}",
                "category": str(props.get("osm_key") or "place"),
                "type": place_type,
                "lat": lat,
                "lng": lng,
                "zoom": _zoom_for_place_type(place_type),
            }
        )
    return out


def _arcgis_iq_search(query: str, limit: int = 10) -> list[dict]:
    params = {
        "SingleLine": query,
        "sourceCountry": "IRQ",
        "maxLocations": str(limit),
        "outFields": "PlaceName,Place_addr,City,Region,Type",
        "langCode": "AR",
        "f": "json",
    }
    url = f"https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "JEEBLI-Admin-Platform/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return []

    if not isinstance(data, dict):
        return []
    candidates = data.get("candidates")
    if not isinstance(candidates, list):
        return []

    out: list[dict] = []
    for idx, cand in enumerate(candidates):
        if not isinstance(cand, dict):
            continue
        loc = cand.get("location") or {}
        attrs = cand.get("attributes") or {}
        try:
            lat = round(float(loc["y"]), 6)
            lng = round(float(loc["x"]), 6)
        except (KeyError, TypeError, ValueError):
            continue
        if not _in_iraq(lat, lng):
            continue
        title = str(attrs.get("PlaceName") or cand.get("address") or query).strip()
        addr = str(attrs.get("Place_addr") or cand.get("address") or "").strip()
        city_region = "، ".join(
            list(dict.fromkeys([str(attrs.get("City") or "").strip(), str(attrs.get("Region") or "").strip(), "العراق"]))
        ).strip("، ")
        subtitle = addr if addr and addr != title else city_region
        place_type = str(attrs.get("Type") or "place")
        out.append(
            {
                "id": f"arcgis-{idx}-{lat}-{lng}",
                "title": title,
                "subtitle": subtitle,
                "display_name": f"{title} — {subtitle}" if subtitle else title,
                "category": "place",
                "type": place_type,
                "lat": lat,
                "lng": lng,
                "zoom": _zoom_for_place_type(place_type),
            }
        )
    return out


class AdminMapsSearchView(APIView):
    """Unified dynamic map search across Iraq coordinates, branches, riders, customers, and all Iraq places."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        scope = (request.query_params.get("scope") or "all").strip().lower()
        if scope not in {"all", "places", "branches", "riders", "customers"}:
            scope = "all"

        coordinates: list[dict] = []
        branches_out: list[dict] = []
        riders_out: list[dict] = []
        customers_out: list[dict] = []
        places_out: list[dict] = []

        if not q:
            return api_success(
                {
                    "query": "",
                    "coordinates": [],
                    "branches": [],
                    "riders": [],
                    "customers": [],
                    "places": [
                        {
                            "id": f"gov-{idx + 1}",
                            "title": p["title"],
                            "subtitle": p["subtitle"],
                            "display_name": p["subtitle"],
                            "category": "place",
                            "type": "governorate",
                            "lat": p["lat"],
                            "lng": p["lng"],
                            "zoom": p["zoom"],
                        }
                        for idx, p in enumerate(IRAQ_GOVERNORATES)
                    ],
                }
            )

        # 1) Direct lat, lng coordinate detection (Iraq bounds only)
        coord_match = _COORDS_RE.match(q)
        if coord_match:
            lat_v = float(coord_match.group(1))
            lng_v = float(coord_match.group(2))
            if _in_iraq(lat_v, lng_v):
                coordinates.append(
                    {
                        "id": f"coord-{lat_v:.6f}-{lng_v:.6f}",
                        "title": f"إحداثيات داخل العراق: {lat_v:.6f}, {lng_v:.6f}",
                        "subtitle": "انتقال مباشر إلى الموقع الجغرافي المحدد في العراق",
                        "display_name": f"{lat_v:.6f}, {lng_v:.6f}",
                        "category": "coordinate",
                        "type": "coordinate",
                        "lat": round(lat_v, 6),
                        "lng": round(lng_v, 6),
                        "zoom": 16,
                    }
                )

        q_norm = _normalize_ar(q)

        # 2) Local Merchant Branches (Restaurants, Markets, Supermarkets, Groceries)
        if scope in {"all", "branches"}:
            type_labels = {
                MerchantStore.StoreType.RESTAURANT: "مطعم",
                MerchantStore.StoreType.SUPERMARKET: "سوبر ماركت",
                MerchantStore.StoreType.MARKET: "سوق",
                MerchantStore.StoreType.GROCERY: "بقالة",
                MerchantStore.StoreType.OTHER: "أخرى",
            }
            branch_qs = (
                StoreBranch.objects.select_related("store", "city", "district")
                .filter(
                    Q(store__name_ar__icontains=q)
                    | Q(store__name_en__icontains=q)
                    | Q(name__icontains=q)
                    | Q(address_text__icontains=q)
                    | Q(city__name_ar__icontains=q)
                    | Q(district__name_ar__icontains=q)
                )
                .all()[:10]
            )
            for b in branch_qs:
                branches_out.append(
                    {
                        "id": str(b.id),
                        "store_id": str(b.store_id),
                        "kind": "store_branch",
                        "name": f"{b.store.name_ar} — {b.name}",
                        "branch_name": b.name,
                        "store_name": b.store.name_ar,
                        "store_name_en": b.store.name_en,
                        "store_type": b.store.store_type,
                        "store_type_ar": type_labels.get(b.store.store_type, b.store.store_type),
                        "city_id": str(b.city_id),
                        "city": b.city.name_ar,
                        "district_id": str(b.district_id) if b.district_id else None,
                        "district": b.district.name_ar if b.district else None,
                        "address": b.address_text,
                        "lat": float(b.lat),
                        "lng": float(b.lng),
                        "delivery_fee_iqd": b.delivery_fee_iqd,
                        "min_order_iqd": b.min_order_iqd,
                        "prep_time_minutes": b.prep_time_minutes,
                        "is_paused": b.is_paused,
                        "is_active": b.store.is_active,
                    }
                )

        # 3) Local Riders
        if scope in {"all", "riders"}:
            for r in build_live_rider_markers(limit=60):
                searchable = _normalize_ar(f"{r['name']} {r['phone']} {r['plate_number']} {r['city_name']}")
                if q_norm in searchable or q.lower() in searchable:
                    riders_out.append(r)
                    if len(riders_out) >= 10:
                        break

        # 3b) Local Customers with Map Locations
        if scope in {"all", "customers"}:
            customer_qs = (
                User.objects.filter(
                    user_roles__role__code=RoleCode.CUSTOMER,
                    customer_profile__default_lat__isnull=False,
                    customer_profile__default_lng__isnull=False,
                )
                .filter(
                    Q(full_name__icontains=q)
                    | Q(phone__icontains=q)
                    | Q(customer_profile__city_name__icontains=q)
                    | Q(customer_profile__default_address__icontains=q)
                )
                .select_related("customer_profile")
                .distinct()[:10]
            )
            for cu in customer_qs:
                prof = cu.customer_profile
                customers_out.append(
                    {
                        "id": str(cu.id),
                        "kind": "customer",
                        "name": cu.full_name or mask_phone_number(cu.phone),
                        "phone": mask_phone_number(cu.phone),
                        "city_name": prof.city_name,
                        "address": prof.default_address,
                        "loyalty_tier": prof.loyalty_tier,
                        "is_active": cu.is_active,
                        "is_verified": prof.is_verified,
                        "lat": float(prof.default_lat),
                        "lng": float(prof.default_lng),
                    }
                )

        # 4) Iraq-Wide Places, Cities, Districts, Streets, Markets & Landmarks
        if scope in {"all", "places"} and len(q) >= 2 and not coordinates:
            seen_coords: list[tuple[float, float]] = []

            def _is_duplicate(lat_v: float, lng_v: float) -> bool:
                return any(abs(lat_v - a) < 0.0015 and abs(lng_v - b) < 0.0015 for a, b in seen_coords)

            # Match built-in Iraqi cities, governorates, districts & landmarks using Arabic normalization
            for idx, qp in enumerate(IRAQ_QUICK_PLACES):
                text = _normalize_ar(f"{qp['title']} {qp['subtitle']} {qp['keywords']}")
                if q_norm in text:
                    places_out.append(
                        {
                            "id": f"iq-{idx}",
                            "title": qp["title"],
                            "subtitle": qp["subtitle"],
                            "display_name": qp["subtitle"],
                            "category": "place",
                            "type": str(qp.get("type") or "city"),
                            "lat": qp["lat"],
                            "lng": qp["lng"],
                            "zoom": qp["zoom"],
                        }
                    )
                    seen_coords.append((qp["lat"], qp["lng"]))

            # Concurrent Iraq-only queries across ArcGIS + Photon + Nominatim
            with ThreadPoolExecutor(max_workers=3) as pool:
                fut_arcgis = pool.submit(_arcgis_iq_search, q, 8)
                fut_photon = pool.submit(_photon_iq_search, q, 8)
                fut_nominatim = pool.submit(_nominatim_iq_search, q, 8)
                provider_batches = [fut_arcgis.result(), fut_photon.result(), fut_nominatim.result()]

            for batch in provider_batches:
                for p in batch:
                    if not _is_duplicate(p["lat"], p["lng"]):
                        places_out.append(p)
                        seen_coords.append((p["lat"], p["lng"]))

            places_out = places_out[:15]

        return api_success(
            {
                "query": q,
                "coordinates": coordinates,
                "branches": branches_out,
                "riders": riders_out,
                "customers": customers_out,
                "places": places_out,
            }
        )


class AdminMapsReverseGeocodeView(APIView):
    """Reverse-geocode coordinates into a readable Arabic address for Pick Mode."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        try:
            lat = round(float(request.query_params.get("lat", "")), 6)
            lng = round(float(request.query_params.get("lng", "")), 6)
        except (TypeError, ValueError):
            raise ValidationError({"coords": "يرجى تمرير إحداثيات lat و lng صحيحة."})

        fallback_addr = f"{lat:.5f}, {lng:.5f}"
        url = (
            "https://nominatim.openstreetmap.org/reverse?"
            + urllib.parse.urlencode(
                {
                    "format": "jsonv2",
                    "lat": str(lat),
                    "lon": str(lng),
                    "accept-language": "ar,en",
                }
            )
        )
        req = urllib.request.Request(url, headers={"User-Agent": "JEEBLI-Admin-Platform/1.0"})
        display_name = fallback_addr
        address_short = fallback_addr
        city = ""

        try:
            with urllib.request.urlopen(req, timeout=4) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, dict):
                display_name = str(data.get("display_name") or fallback_addr)
                addr = data.get("address") or {}
                city = str(
                    addr.get("city")
                    or addr.get("town")
                    or addr.get("state")
                    or addr.get("county")
                    or ""
                )
                parts = [
                    str(addr.get(k))
                    for k in ("road", "neighbourhood", "suburb", "quarter", "city_district", "city")
                    if addr.get(k)
                ]
                if parts:
                    # deduplicate preserving order
                    uniq = list(dict.fromkeys(parts))
                    address_short = "، ".join(uniq[:3])
                elif display_name != fallback_addr:
                    address_short = "، ".join([p.strip() for p in display_name.split(",")[:3]])
        except Exception:
            pass

        return api_success(
            {
                "display_name": display_name,
                "address_short": address_short,
                "city": city,
                "lat": lat,
                "lng": lng,
            }
        )
