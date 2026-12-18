"""Admin Support Desk Stats, SLA & Canned Replies Settings, Public Contact, and CSV Exports."""

import csv
import io
from datetime import timedelta

from django.db.models import Q, Sum
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from apps.accounts.models import RoleCode, User
from apps.accounts.permissions import IsPlatformAdmin
from apps.accounts.services import record_audit_log
from apps.common.responses import api_success
from apps.orders.models import Order
from apps.support.models import Complaint, Coupon, Dispute, FAQItem, SupportTicket, SystemSetting

DEFAULT_SUPPORT_SETTINGS = {
    "support_phone": "+9647700000000",
    "support_whatsapp": "+9647700000000",
    "support_email": "support@jeebli.iq",
    "working_hours_ar": "يومياً من 8:00 صباحاً حتى 12:00 منتصف الليل",
    "auto_reply_ar": "شكراً لتواصلك مع دعم جيبلي، تم استلام طلبك وسيتم الرد عليك بأقرب وقت.",
    "sla_urgent_minutes": 30,
    "sla_normal_hours": 4,
    "max_instant_refund_iqd": 50000,
    "auto_notify_on_reply": True,
    "auto_notify_on_resolve": True,
    "canned_replies": [
        {
            "id": "delay-apology",
            "title": "تأخر الطلب",
            "body": "نعتذر عن تأخر طلبك. فريق العمليات يتابع مع المندوب الآن لتسليمه لك بأسرع وقت ممكن.",
        },
        {
            "id": "wallet-comp",
            "title": "تعويض محفظة",
            "body": "حرصاً على رضاكم، تم تعويضكم بإضافة مبلغ مالي إلى محفظتكم داخل التطبيق. نتمنى لكم تجربة أفضل.",
        },
        {
            "id": "payment-check",
            "title": "مشكلة دفع أو شحن",
            "body": "يرجى تزويدنا برقم المرجع أو صورة وصل التحويل ليتم التحقق ومعالجة الرصيد فوراً.",
        },
        {
            "id": "cancel-apology",
            "title": "اعتذار عن إلغاء",
            "body": "نعتذر عن إلغاء الطلب لظرف طارئ. في حال الدفع المسبق، تم إرجاع المبلغ بالكامل إلى محفظتك.",
        },
        {
            "id": "resolved-confirm",
            "title": "تأكيد حل المشكلة",
            "body": "تمت معالجة طلبكم وحل المشكلة بنجاح. يسعدنا تواصلكم معنا في أي وقت.",
        },
    ],
}


def get_support_settings() -> dict:
    setting = SystemSetting.objects.filter(key="support_desk_config").first()
    raw = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
    merged = {**DEFAULT_SUPPORT_SETTINGS, **raw}
    if not isinstance(merged.get("canned_replies"), list):
        merged["canned_replies"] = list(DEFAULT_SUPPORT_SETTINGS["canned_replies"])
    return merged


class AdminSupportStatsView(APIView):
    """Live Help Desk KPIs, SLA breach count, admin team options, and recent orders."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        cfg = get_support_settings()
        now = timezone.now()
        urgent_cutoff = now - timedelta(minutes=int(cfg.get("sla_urgent_minutes") or 30))
        normal_cutoff = now - timedelta(hours=int(cfg.get("sla_normal_hours") or 4))

        open_tickets_qs = SupportTicket.objects.filter(
            status__in=[SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS]
        )
        sla_breached_count = open_tickets_qs.filter(
            Q(priority=SupportTicket.Priority.URGENT, created_at__lt=urgent_cutoff)
            | (~Q(priority=SupportTicket.Priority.URGENT) & Q(created_at__lt=normal_cutoff))
        ).count()

        admins = [
            {
                "id": str(u.id),
                "full_name": u.full_name or u.phone,
                "phone": u.phone,
            }
            for u in User.objects.filter(
                Q(is_superuser=True)
                | Q(
                    user_roles__role__code__in=[
                        RoleCode.ADMIN_SUPER,
                        RoleCode.ADMIN_OPS,
                        RoleCode.ADMIN_SUPPORT,
                    ]
                )
            )
            .distinct()
            .order_by("full_name")[:40]
        ]

        recent_orders = [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "customer_name": o.customer.full_name or o.customer.phone,
                "total_iqd": int(o.total_iqd or 0),
                "status": o.status,
            }
            for o in Order.objects.select_related("customer").order_by("-created_at")[:40]
        ]

        return api_success(
            {
                "open_tickets": SupportTicket.objects.filter(status=SupportTicket.Status.OPEN).count(),
                "urgent_tickets": open_tickets_qs.filter(priority=SupportTicket.Priority.URGENT).count(),
                "in_progress_tickets": SupportTicket.objects.filter(
                    status=SupportTicket.Status.IN_PROGRESS
                ).count(),
                "resolved_tickets": SupportTicket.objects.filter(
                    status__in=[SupportTicket.Status.RESOLVED, SupportTicket.Status.CLOSED]
                ).count(),
                "total_tickets": SupportTicket.objects.count(),
                "open_complaints": Complaint.objects.filter(status=Complaint.Status.OPEN).count(),
                "investigating_complaints": Complaint.objects.filter(
                    status=Complaint.Status.INVESTIGATING
                ).count(),
                "resolved_complaints": Complaint.objects.filter(
                    status__in=[Complaint.Status.RESOLVED, Complaint.Status.DISMISSED]
                ).count(),
                "total_complaints": Complaint.objects.count(),
                "open_disputes": Dispute.objects.filter(
                    status__in=[Dispute.Status.OPEN, Dispute.Status.UNDER_REVIEW]
                ).count(),
                "open_disputes_amount_iqd": int(
                    Dispute.objects.filter(
                        status__in=[Dispute.Status.OPEN, Dispute.Status.UNDER_REVIEW]
                    ).aggregate(s=Sum("disputed_amount_iqd"))["s"]
                    or 0
                ),
                "resolved_refund_amount_iqd": int(
                    Dispute.objects.filter(status=Dispute.Status.RESOLVED_REFUND).aggregate(
                        s=Sum("disputed_amount_iqd")
                    )["s"]
                    or 0
                ),
                "total_disputes": Dispute.objects.count(),
                "active_coupons": Coupon.objects.filter(is_active=True).count(),
                "total_coupon_usages": int(Coupon.objects.aggregate(s=Sum("used_count"))["s"] or 0),
                "published_faqs": FAQItem.objects.filter(is_published=True).count(),
                "total_faqs": FAQItem.objects.count(),
                "sla_breached_count": sla_breached_count,
                "admins": admins,
                "recent_orders": recent_orders,
            }
        )


class AdminSupportSettingsView(APIView):
    """Read and update Support Desk SLA, channels, and canned replies."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        return api_success(get_support_settings())

    def put(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError({"settings": "صيغة إعدادات الدعم غير صالحة."})
        merged = get_support_settings()

        for sk in ("support_phone", "support_whatsapp", "support_email", "working_hours_ar", "auto_reply_ar"):
            if sk in request.data:
                merged[sk] = str(request.data.get(sk) or "").strip()
        for ik in ("sla_urgent_minutes", "sla_normal_hours", "max_instant_refund_iqd"):
            if ik in request.data:
                try:
                    merged[ik] = max(1, int(request.data.get(ik) or 1))
                except (TypeError, ValueError):
                    raise ValidationError({ik: "يرجى إدخال قيمة رقمية صالحة."})
        for bk in ("auto_notify_on_reply", "auto_notify_on_resolve"):
            if bk in request.data:
                merged[bk] = bool(request.data.get(bk))
        if "canned_replies" in request.data:
            raw_replies = request.data.get("canned_replies")
            if not isinstance(raw_replies, list):
                raise ValidationError({"canned_replies": "صيغة الردود الجاهزة يجب أن تكون قائمة."})
            cleaned = []
            for idx, item in enumerate(raw_replies):
                if not isinstance(item, dict):
                    continue
                title = str(item.get("title") or "").strip()
                body = str(item.get("body") or "").strip()
                if title and body:
                    cleaned.append(
                        {
                            "id": str(item.get("id") or f"cr-{idx + 1}").strip(),
                            "title": title,
                            "body": body,
                        }
                    )
            merged["canned_replies"] = cleaned

        setting, _ = SystemSetting.objects.get_or_create(
            key="support_desk_config",
            defaults={"is_public": False, "description": "إعدادات مركز الدعم والردود الجاهزة وSLA"},
        )
        setting.value_json = merged
        setting.save(update_fields=["value_json", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="SUPPORT_SETTINGS_UPDATED",
            entity_type="SystemSetting",
            entity_id="support_desk_config",
            after=merged,
            request=request,
        )
        return api_success(merged)


class PublicHelpContactView(APIView):
    """Public support contact channels unified with build_unified_public_settings (no dummy numbers)."""

    permission_classes = [AllowAny]

    def get(self, request):
        from apps.support.customer_app_views import build_unified_public_settings

        sup = build_unified_public_settings(request)["support"]
        return api_success(
            {
                "primary_channel": sup["primaryChannel"],
                "support_phone": sup["hotlineNumber"],
                "support_whatsapp": sup["whatsappNumber"],
                "support_email": sup["supportEmail"],
                "working_hours_ar": sup["workingHoursAr"],
            }
        )


class AdminSupportExportView(APIView):
    """Export tickets, complaints, or disputes to UTF-8 BOM CSV."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        section = (request.query_params.get("section") or "tickets").strip().lower()
        buf = io.StringIO()
        writer = csv.writer(buf)

        if section == "complaints":
            writer.writerow(["المشتكي", "الهاتف", "ضد", "رقم الطلب", "التفاصيل", "الحالة", "ملاحظة الحل", "التاريخ"])
            for c in Complaint.objects.select_related("complainant", "order").order_by("-created_at")[:500]:
                writer.writerow(
                    [
                        c.complainant.full_name or "—",
                        c.complainant.phone,
                        c.get_against_type_display(),
                        c.order.order_number if c.order else "—",
                        c.description,
                        c.get_status_display(),
                        c.resolution_note,
                        c.created_at.isoformat(),
                    ]
                )
            filename = "jeebli-complaints.csv"
        elif section == "disputes":
            writer.writerow(["رقم الطلب", "صاحب النزاع", "الهاتف", "المبلغ المتنازع عليه", "الحالة", "القرار", "التاريخ"])
            for d in Dispute.objects.select_related("order", "opened_by").order_by("-created_at")[:500]:
                writer.writerow(
                    [
                        d.order.order_number,
                        d.opened_by.full_name or "—",
                        d.opened_by.phone,
                        d.disputed_amount_iqd,
                        d.get_status_display(),
                        d.decision,
                        d.created_at.isoformat(),
                    ]
                )
            filename = "jeebli-disputes.csv"
        else:
            writer.writerow(["الموضوع", "المستخدم", "الهاتف", "رقم الطلب", "التصنيف", "الأولوية", "الحالة", "ملاحظة الحل", "التاريخ"])
            for t in SupportTicket.objects.select_related("user", "order").order_by("-created_at")[:500]:
                writer.writerow(
                    [
                        t.subject,
                        t.user.full_name or "—",
                        t.user.phone,
                        t.order.order_number if t.order else "—",
                        t.category,
                        t.get_priority_display(),
                        t.get_status_display(),
                        t.resolution_note,
                        t.created_at.isoformat(),
                    ]
                )
            filename = "jeebli-support-tickets.csv"

        resp = HttpResponse(buf.getvalue().encode("utf-8-sig"), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{filename}"'
        return resp
