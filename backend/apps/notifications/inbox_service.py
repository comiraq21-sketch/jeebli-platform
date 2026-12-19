"""Live Platform Incoming Alerts Inbox engine aggregating operational events for Admins."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.utils import timezone

from apps.accounts.models import MerchantProfile, RiderDocument, RiderProfile
from apps.billing.models import Subscription, SubscriptionPayment
from apps.notifications.models import AdminAlertAck
from apps.orders.models import Order
from apps.support.models import Complaint, Dispute, SupportTicket
from apps.wallets.models import Settlement, TopUpRequest

CATEGORY_LABELS: dict[str, str] = {
    "REPORTS": "بلاغات وشكاوى ونزاعات",
    "ORDERS": "الطلبات والتوصيل",
    "WALLETS": "تعبئة المحافظ والمالية",
    "SUBSCRIPTIONS": "الاشتراكات والباقات",
    "RIDERS": "المناديب والوثائق",
}


def _wallet_owner_info(wallet) -> tuple[str, str]:
    if not wallet:
        return "محفظة غير محددة", ""
    if wallet.owner_store:
        name = wallet.owner_store.name_ar
        phone = ""
        if getattr(wallet.owner_store, "merchant", None) and wallet.owner_store.merchant.user:
            phone = wallet.owner_store.merchant.user.phone
        return name, phone
    if wallet.owner_user:
        return wallet.owner_user.full_name or wallet.owner_user.phone, wallet.owner_user.phone
    return wallet.get_wallet_type_display(), ""


def _collect_platform_alerts() -> list[dict[str, Any]]:
    now = timezone.now()
    alerts: list[dict[str, Any]] = []

    # 1) REPORTS: Complaints, SupportTickets, Disputes -> target_nav = "support"
    for c in Complaint.objects.select_related("complainant", "order").order_by("-created_at")[:30]:
        req_action = c.status in (Complaint.Status.OPEN, Complaint.Status.INVESTIGATING)
        severity = (
            "URGENT"
            if c.status == Complaint.Status.OPEN
            else ("HIGH" if c.status == Complaint.Status.INVESTIGATING else "INFO")
        )
        actor_name = (c.complainant.full_name or c.complainant.phone) if c.complainant else "مستخدم"
        actor_phone = c.complainant.phone if c.complainant else ""
        order_ref = f" (طلب #{c.order.order_number})" if c.order else ""
        alerts.append(
            {
                "alert_key": f"complaint:{c.id}:{c.status}",
                "category": "REPORTS",
                "category_ar": CATEGORY_LABELS["REPORTS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": f"بلاغ / شكوى ضد {c.get_against_type_display()}{order_ref}",
                "body_ar": (c.description or "")[:160],
                "actor_name": actor_name,
                "actor_phone": actor_phone,
                "target_nav": "support",
                "entity_type": "Complaint",
                "entity_id": str(c.id),
                "status": c.status,
                "status_ar": c.get_status_display(),
                "amount_iqd": None,
                "created_at": c.created_at.isoformat(),
                "_ts": c.created_at.timestamp(),
            }
        )

    for t in SupportTicket.objects.select_related("user", "order").order_by("-created_at")[:30]:
        req_action = t.status in (SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS)
        severity = (
            "URGENT"
            if (req_action and t.priority == SupportTicket.Priority.URGENT)
            else ("HIGH" if req_action else "INFO")
        )
        actor_name = (t.user.full_name or t.user.phone) if t.user else "مستخدم"
        actor_phone = t.user.phone if t.user else ""
        order_ref = f" — طلب #{t.order.order_number}" if t.order else ""
        alerts.append(
            {
                "alert_key": f"ticket:{t.id}:{t.status}",
                "category": "REPORTS",
                "category_ar": CATEGORY_LABELS["REPORTS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": f"تذكرة دعم: {t.subject}{order_ref}",
                "body_ar": (t.description or "")[:160],
                "actor_name": actor_name,
                "actor_phone": actor_phone,
                "target_nav": "support",
                "entity_type": "SupportTicket",
                "entity_id": str(t.id),
                "status": t.status,
                "status_ar": t.get_status_display(),
                "amount_iqd": None,
                "created_at": t.created_at.isoformat(),
                "_ts": t.created_at.timestamp(),
            }
        )

    for d in Dispute.objects.select_related("opened_by", "order").order_by("-created_at")[:30]:
        req_action = d.status in (Dispute.Status.OPEN, Dispute.Status.UNDER_REVIEW)
        severity = "URGENT" if req_action else "INFO"
        actor_name = (d.opened_by.full_name or d.opened_by.phone) if d.opened_by else "مستخدم"
        actor_phone = d.opened_by.phone if d.opened_by else ""
        alerts.append(
            {
                "alert_key": f"dispute:{d.id}:{d.status}",
                "category": "REPORTS",
                "category_ar": CATEGORY_LABELS["REPORTS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": f"نزاع مالي على الطلب #{d.order.order_number}",
                "body_ar": f"الحالة: {d.get_status_display()} • {(d.decision or 'بانتظار الحسم والتحكيم')[:120]}",
                "actor_name": actor_name,
                "actor_phone": actor_phone,
                "target_nav": "support",
                "entity_type": "Dispute",
                "entity_id": str(d.id),
                "status": d.status,
                "status_ar": d.get_status_display(),
                "amount_iqd": int(d.disputed_amount_iqd or 0),
                "created_at": d.created_at.isoformat(),
                "_ts": d.created_at.timestamp(),
            }
        )

    # 2) ORDERS -> target_nav = "orders"
    order_qs = Order.objects.select_related("customer", "branch__store", "rider__user").order_by("-created_at")[:40]
    for o in order_qs:
        req_action = o.status in (
            Order.Status.CREATED,
            Order.Status.PENDING_MERCHANT,
            Order.Status.SEARCHING_RIDER,
            Order.Status.DISPUTED,
            Order.Status.FAILED,
        )
        if o.status in (Order.Status.DISPUTED, Order.Status.FAILED):
            severity = "URGENT"
        elif o.status in (
            Order.Status.CANCELLED,
            Order.Status.CREATED,
            Order.Status.PENDING_MERCHANT,
            Order.Status.SEARCHING_RIDER,
        ):
            severity = "HIGH"
        else:
            severity = "INFO"

        if o.status in (Order.Status.CREATED, Order.Status.PENDING_MERCHANT):
            title_ar = f"طلب جديد #{o.order_number} بانتظار الاستقبال"
        elif o.status == Order.Status.SEARCHING_RIDER:
            title_ar = f"الطلب #{o.order_number} بانتظار تعيين مندوب"
        elif o.status in (Order.Status.DISPUTED, Order.Status.FAILED):
            title_ar = f"تنبيه عاجل: الطلب #{o.order_number} ({o.get_status_display()})"
        elif o.status == Order.Status.CANCELLED:
            title_ar = f"تم إلغاء الطلب #{o.order_number}"
        else:
            title_ar = f"تحديث الطلب #{o.order_number} — {o.get_status_display()}"

        store_name = o.branch.store.name_ar if o.branch and o.branch.store else o.get_order_type_display()
        rider_name = (o.rider.user.full_name or o.rider.user.phone) if o.rider else "لم يُعيّن بعد"
        cust_name = (o.customer.full_name or o.customer.phone) if o.customer else "عميل"
        cust_phone = o.customer.phone if o.customer else ""
        alerts.append(
            {
                "alert_key": f"order:{o.id}:{o.status}",
                "category": "ORDERS",
                "category_ar": CATEGORY_LABELS["ORDERS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": title_ar,
                "body_ar": f"العميل: {cust_name} • المتجر: {store_name} • المندوب: {rider_name}",
                "actor_name": cust_name,
                "actor_phone": cust_phone,
                "target_nav": "orders",
                "entity_type": "Order",
                "entity_id": str(o.id),
                "status": o.status,
                "status_ar": o.get_status_display(),
                "amount_iqd": int(o.total_iqd or 0),
                "created_at": o.created_at.isoformat(),
                "_ts": o.created_at.timestamp(),
            }
        )

    # 3) WALLETS: TopUpRequest & Settlement -> target_nav = "wallets"
    for r in TopUpRequest.objects.select_related(
        "wallet__owner_user", "wallet__owner_store__merchant__user"
    ).order_by("-created_at")[:30]:
        req_action = r.status == TopUpRequest.Status.PENDING
        severity = "URGENT" if req_action else "INFO"
        owner_name, owner_phone = _wallet_owner_info(r.wallet)
        title_prefix = "طلب تعبئة محفظة بانتظار التأكيد" if req_action else f"تعبئة محفظة ({r.get_status_display()})"
        ref_part = f" • مرجع: {r.transfer_reference}" if r.transfer_reference else ""
        alerts.append(
            {
                "alert_key": f"topup:{r.id}:{r.status}",
                "category": "WALLETS",
                "category_ar": CATEGORY_LABELS["WALLETS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": f"{title_prefix} — {r.get_method_display()}",
                "body_ar": f"الحساب: {owner_name} • القناة: {r.get_channel_source_display()}{ref_part}",
                "actor_name": owner_name,
                "actor_phone": owner_phone,
                "target_nav": "wallets",
                "entity_type": "TopUpRequest",
                "entity_id": str(r.id),
                "status": r.status,
                "status_ar": r.get_status_display(),
                "amount_iqd": int(r.amount_iqd or 0),
                "created_at": r.created_at.isoformat(),
                "_ts": r.created_at.timestamp(),
            }
        )

    for s in Settlement.objects.select_related(
        "wallet__owner_user", "wallet__owner_store__merchant__user"
    ).order_by("-created_at")[:20]:
        req_action = s.status == Settlement.Status.PENDING
        severity = "HIGH" if req_action else "INFO"
        owner_name, owner_phone = _wallet_owner_info(s.wallet)
        alerts.append(
            {
                "alert_key": f"settlement:{s.id}:{s.status}",
                "category": "WALLETS",
                "category_ar": CATEGORY_LABELS["WALLETS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": f"تسوية مالية #{s.reference_no} ({s.get_status_display()})",
                "body_ar": f"المحفظة: {owner_name} • الفترة: {s.period_start} إلى {s.period_end}",
                "actor_name": owner_name,
                "actor_phone": owner_phone,
                "target_nav": "wallets",
                "entity_type": "Settlement",
                "entity_id": str(s.id),
                "status": s.status,
                "status_ar": s.get_status_display(),
                "amount_iqd": int(s.total_iqd or 0),
                "created_at": s.created_at.isoformat(),
                "_ts": s.created_at.timestamp(),
            }
        )

    # 4) SUBSCRIPTIONS -> target_nav = "subscriptions"
    for s in Subscription.objects.select_related("rider__user", "plan").order_by("-created_at")[:30]:
        rider_user = s.rider.user
        actor_name = rider_user.full_name or rider_user.phone
        expiring_soon = (
            s.status == Subscription.Status.ACTIVE
            and s.ends_at >= now
            and s.ends_at <= now + timedelta(days=5)
        )
        if s.status == Subscription.Status.PENDING:
            alert_key = f"sub:{s.id}:{s.status}"
            req_action = True
            severity = "HIGH"
            title_ar = f"طلب اشتراك جديد بانتظار التفعيل — {s.plan.name_ar}"
        elif expiring_soon:
            alert_key = f"sub_expiring:{s.id}:{s.ends_at.date().isoformat()}"
            req_action = True
            severity = "HIGH"
            title_ar = f"اشتراك قريب من الانتهاء — {actor_name}"
        else:
            alert_key = f"sub:{s.id}:{s.status}"
            req_action = False
            severity = "INFO"
            title_ar = f"تفعيل / تحديث اشتراك — {s.plan.name_ar}"

        alerts.append(
            {
                "alert_key": alert_key,
                "category": "SUBSCRIPTIONS",
                "category_ar": CATEGORY_LABELS["SUBSCRIPTIONS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": title_ar,
                "body_ar": f"المندوب: {actor_name} • ينتهي في: {s.ends_at.date().isoformat()}",
                "actor_name": actor_name,
                "actor_phone": rider_user.phone,
                "target_nav": "subscriptions",
                "entity_type": "Subscription",
                "entity_id": str(s.id),
                "status": s.status,
                "status_ar": s.get_status_display(),
                "amount_iqd": int(s.plan.price_iqd or 0),
                "created_at": s.created_at.isoformat(),
                "_ts": s.created_at.timestamp(),
            }
        )

    for p in SubscriptionPayment.objects.select_related(
        "subscription__rider__user", "subscription__plan"
    ).order_by("-created_at")[:25]:
        req_action = p.status == SubscriptionPayment.Status.PENDING
        severity = "URGENT" if req_action else "INFO"
        rider_user = p.subscription.rider.user
        actor_name = rider_user.full_name or rider_user.phone
        alerts.append(
            {
                "alert_key": f"sub_pay:{p.id}:{p.status}",
                "category": "SUBSCRIPTIONS",
                "category_ar": CATEGORY_LABELS["SUBSCRIPTIONS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": (
                    f"دفعة اشتراك معلقة بانتظار التفعيل ({p.subscription.plan.name_ar})"
                    if req_action
                    else f"دفعة اشتراك {p.get_status_display()} ({p.subscription.plan.name_ar})"
                ),
                "body_ar": f"المندوب: {actor_name} • الطريقة: {p.method}",
                "actor_name": actor_name,
                "actor_phone": rider_user.phone,
                "target_nav": "subscriptions",
                "entity_type": "SubscriptionPayment",
                "entity_id": str(p.id),
                "status": p.status,
                "status_ar": p.get_status_display(),
                "amount_iqd": int(p.amount_iqd or 0),
                "created_at": p.created_at.isoformat(),
                "_ts": p.created_at.timestamp(),
            }
        )

    # 5) RIDERS & DOCUMENTS (& pending Merchant reviews)
    for rp in RiderProfile.objects.filter(
        status__in=[RiderProfile.Status.NEW, RiderProfile.Status.PENDING_REVIEW]
    ).select_related("user").order_by("-created_at")[:25]:
        actor_name = rp.user.full_name or rp.user.phone
        alerts.append(
            {
                "alert_key": f"rider_review:{rp.id}:{rp.status}",
                "category": "RIDERS",
                "category_ar": CATEGORY_LABELS["RIDERS"],
                "severity": "HIGH",
                "requires_action": True,
                "title_ar": f"طلب انضمام مندوب بانتظار المراجعة — {actor_name}",
                "body_ar": f"الحالة: {rp.get_status_display()} • المدينة: {rp.city_name or 'غير محددة'}",
                "actor_name": actor_name,
                "actor_phone": rp.user.phone,
                "target_nav": "riders",
                "entity_type": "RiderProfile",
                "entity_id": str(rp.id),
                "status": rp.status,
                "status_ar": rp.get_status_display(),
                "amount_iqd": None,
                "created_at": rp.created_at.isoformat(),
                "_ts": rp.created_at.timestamp(),
            }
        )

    for doc in RiderDocument.objects.select_related("rider__user").order_by("-created_at")[:30]:
        req_action = doc.status == RiderDocument.Status.PENDING
        severity = "HIGH" if req_action else "INFO"
        rider_user = doc.rider.user
        actor_name = rider_user.full_name or rider_user.phone
        alerts.append(
            {
                "alert_key": f"rider_doc:{doc.id}:{doc.status}",
                "category": "RIDERS",
                "category_ar": CATEGORY_LABELS["RIDERS"],
                "severity": severity,
                "requires_action": req_action,
                "title_ar": (
                    f"مستند مندوب جديد بانتظار الاعتماد — {actor_name}"
                    if req_action
                    else f"مستند أرشيف المندوب ({doc.get_status_display()}) — {actor_name}"
                ),
                "body_ar": f"العنوان: {doc.title or doc.get_doc_type_display()} • رقم البطاقة: {doc.document_number or '—'}",
                "actor_name": actor_name,
                "actor_phone": rider_user.phone,
                "target_nav": "riders",
                "entity_type": "RiderDocument",
                "entity_id": str(doc.id),
                "status": doc.status,
                "status_ar": doc.get_status_display(),
                "amount_iqd": None,
                "created_at": doc.created_at.isoformat(),
                "_ts": doc.created_at.timestamp(),
            }
        )

    for mp in MerchantProfile.objects.filter(
        status=MerchantProfile.Status.PENDING_REVIEW
    ).select_related("user").order_by("-created_at")[:20]:
        actor_name = mp.business_name or mp.user.full_name or mp.user.phone
        alerts.append(
            {
                "alert_key": f"merchant_review:{mp.id}:{mp.status}",
                "category": "RIDERS",
                "category_ar": CATEGORY_LABELS["RIDERS"],
                "severity": "HIGH",
                "requires_action": True,
                "title_ar": f"طلب اعتماد متجر / مطعم — {actor_name}",
                "body_ar": f"صاحب الحساب: {mp.user.full_name or mp.user.phone} • بانتظار المراجعة",
                "actor_name": actor_name,
                "actor_phone": mp.user.phone,
                "target_nav": "merchants",
                "entity_type": "MerchantProfile",
                "entity_id": str(mp.id),
                "status": mp.status,
                "status_ar": mp.get_status_display(),
                "amount_iqd": None,
                "created_at": mp.created_at.isoformat(),
                "_ts": mp.created_at.timestamp(),
            }
        )

    return alerts


def get_all_inbox_alert_keys() -> list[str]:
    return [item["alert_key"] for item in _collect_platform_alerts()]


def build_platform_inbox(user, query_params=None) -> dict[str, Any]:
    params = query_params or {}
    acked_keys = set(
        AdminAlertAck.objects.filter(user=user).values_list("alert_key", flat=True)
    )
    alerts = _collect_platform_alerts()

    by_category: dict[str, dict[str, int]] = {
        cat: {"total": 0, "unread": 0, "action_required": 0}
        for cat in CATEGORY_LABELS
    }
    total_count = 0
    unread_count = 0
    action_required_count = 0
    urgent_count = 0

    for item in alerts:
        is_read = item["alert_key"] in acked_keys
        item["is_read"] = is_read
        total_count += 1
        if not is_read:
            unread_count += 1
        if item["requires_action"]:
            action_required_count += 1
        if item["severity"] == "URGENT" and (item["requires_action"] or not is_read):
            urgent_count += 1
        cat_bucket = by_category.get(item["category"])
        if cat_bucket is not None:
            cat_bucket["total"] += 1
            if not is_read:
                cat_bucket["unread"] += 1
            if item["requires_action"]:
                cat_bucket["action_required"] += 1

    category_filter = (params.get("category") or "").strip().upper()
    only_unread = str(params.get("only_unread") or "").strip().lower() in ("true", "1", "yes")
    only_action = str(params.get("only_action_required") or "").strip().lower() in ("true", "1", "yes")
    search = (params.get("search") or "").strip().lower()
    sort_mode = (params.get("sort") or "priority").strip().lower()
    try:
        page = max(1, int(params.get("page") or 1))
    except (TypeError, ValueError):
        page = 1
    raw_page_size = params.get("page_size") or params.get("limit") or 20
    try:
        page_size = max(1, min(100, int(raw_page_size)))
    except (TypeError, ValueError):
        page_size = 20

    filtered = alerts
    if category_filter and category_filter in CATEGORY_LABELS:
        filtered = [a for a in filtered if a["category"] == category_filter]
    if only_unread:
        filtered = [a for a in filtered if not a["is_read"]]
    if only_action:
        filtered = [a for a in filtered if a["requires_action"]]
    if search:
        filtered = [
            a
            for a in filtered
            if search in a["title_ar"].lower()
            or search in a["body_ar"].lower()
            or search in a["actor_name"].lower()
            or search in a["actor_phone"].lower()
        ]

    if sort_mode == "latest":
        filtered.sort(key=lambda a: -a["_ts"])
    else:
        filtered.sort(key=lambda a: (0 if a["requires_action"] else 1, 0 if not a["is_read"] else 1, -a["_ts"]))

    filtered_total = len(filtered)
    total_pages = max(1, (filtered_total + page_size - 1) // page_size)
    if page > total_pages:
        page = total_pages
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size
    from apps.accounts.rbac import mask_phone_number

    cleaned_items = [
        {
            k: (mask_phone_number(v) if k == "actor_phone" else v)
            for k, v in a.items()
            if k != "_ts"
        }
        for a in filtered[start_idx:end_idx]
    ]

    return {
        "summary": {
            "total_count": total_count,
            "unread_count": unread_count,
            "action_required_count": action_required_count,
            "urgent_count": urgent_count,
            "by_category": by_category,
        },
        "items": cleaned_items,
        "pagination": {
            "count": filtered_total,
            "next": f"?page={page + 1}&page_size={page_size}" if page < total_pages else None,
            "previous": f"?page={page - 1}&page_size={page_size}" if page > 1 else None,
            "page": page,
            "page_size": page_size,
            "total_items": filtered_total,
            "total_pages": total_pages,
        },
    }
