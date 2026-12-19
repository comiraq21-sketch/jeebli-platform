"""API views for OTP auth, JWT session management, Admin MFA, rider onboarding, and audit logs."""

import csv
import uuid
from datetime import timedelta
from decimal import Decimal

import pyotp
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.conf import settings
from django.db import transaction
from django.db.models import BigIntegerField, Count, DateTimeField, IntegerField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import (
    AdminAuditLog,
    CustomerProfile,
    RiderDocument,
    RiderProfile,
    RoleCode,
    User,
    UserRole,
    UserSession,
)
from apps.accounts.permissions import IsPlatformAdmin, IsRider, require_admin_permission
from apps.accounts.serializers import (
    AdminAuditLogSerializer,
    AdminCustomerBulkStatusSerializer,
    AdminCustomerLoyaltyAdjustSerializer,
    AdminCustomerNotifySerializer,
    AdminCustomerSerializer,
    AdminCustomerWalletAdjustSerializer,
    AdminCustomerWriteSerializer,
    AdminLoginSerializer,
    AdminMFAToggleSerializer,
    AdminRiderBulkStatusSerializer,
    AdminRiderDocumentReviewSerializer,
    AdminRiderListSerializer,
    AdminRiderPasswordResetSerializer,
    AdminRiderStatusSerializer,
    AdminRiderWriteSerializer,
    AdminUserListSerializer,
    LogoutSerializer,
    OTPRequestSerializer,
    OTPVerifySerializer,
    RiderAppealSerializer,
    RiderDocumentSerializer,
    RiderDocumentUploadSerializer,
    RiderRegisterSerializer,
    TokenRefreshSerializer,
    UserMeSerializer,
    UserSessionSerializer,
)
from apps.accounts.services import (
    LOYALTY_TIER_RULES,
    TIER_ORDER,
    authenticate_admin_with_mfa,
    create_otp_request,
    ensure_role_profile,
    get_client_ip,
    grant_tier_promotion_discount,
    record_audit_log,
    verify_otp_and_create_session,
)
from apps.common.responses import api_success
from apps.notifications.models import Notification
from apps.notifications.services import send_notification
from apps.orders.models import Order
from apps.support.models import Complaint, LoyaltyAccount, LoyaltyTransaction, SupportTicket, SystemSetting
from apps.wallets.models import Settlement, Wallet, WalletLedger
from apps.wallets.services import get_or_create_wallet, post_ledger_entry


class OTPRequestView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "otp_request"

    def post(self, request):
        serializer = OTPRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        result = create_otp_request(**serializer.validated_data)
        return api_success(result, status_code=status.HTTP_200_OK)


class OTPVerifyView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "otp_verify"

    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user, tokens = verify_otp_and_create_session(
            phone=data["phone"],
            code=data["code"],
            purpose=data["purpose"],
            role_code=data["role"],
            full_name=data["full_name"],
            device_id=data["device_id"],
            device_platform=data["device_platform"],
            ip_address=get_client_ip(request),
        )
        return api_success(
            {
                "tokens": tokens,
                "user": UserMeSerializer(user).data,
            },
            status_code=status.HTTP_200_OK,
        )


class SessionTokenRefreshView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = TokenRefreshSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_refresh = serializer.validated_data["refresh"]
        try:
            refresh = RefreshToken(raw_refresh)
        except TokenError:
            raise AuthenticationFailed("رمز التحديث غير صالح أو منتهي الصلاحية.")

        sid = refresh.get("sid")
        if not sid:
            raise AuthenticationFailed("الجلسة غير صالحة.")

        session = UserSession.objects.filter(
            id=sid,
            revoked_at__isnull=True,
            expires_at__gt=timezone.now(),
        ).first()
        if session is None:
            raise AuthenticationFailed("تم إنهاء الجلسة مسبقاً.")

        access = refresh.access_token
        access["sid"] = str(session.id)
        return api_success({"access": str(access)})


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        now = timezone.now()
        if serializer.validated_data.get("all_devices"):
            UserSession.objects.filter(user=request.user, revoked_at__isnull=True).update(
                revoked_at=now
            )
        else:
            sid = getattr(request, "session_id", None)
            if sid:
                UserSession.objects.filter(id=sid, user=request.user).update(revoked_at=now)
        from apps.notifications.fcm_service import revoke_user_devices

        revoke_user_devices(request.user, device_id=str(request.data.get("device_id") or "").strip())
        return api_success({"logged_out": True})


class UserSessionListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSessionSerializer

    def get_queryset(self):
        return UserSession.objects.filter(user=self.request.user).order_by("-created_at")


class UserSessionRevokeView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        session = get_object_or_404(UserSession, id=pk, user=request.user)
        if session.revoked_at is None:
            session.revoked_at = timezone.now()
            session.save(update_fields=["revoked_at", "updated_at"])
        return api_success({"revoked": True, "session_id": str(session.id)})


class AdminLoginView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "admin_login"

    def post(self, request):
        serializer = AdminLoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user, tokens, mfa_setup = authenticate_admin_with_mfa(
            identifier=data["identifier"],
            password=data["password"],
            totp_code=data["totp_code"],
            device_id=data["device_id"],
            ip_address=get_client_ip(request),
        )
        if mfa_setup is not None:
            return api_success(mfa_setup, status_code=status.HTTP_200_OK)
        return api_success({"tokens": tokens, "user": UserMeSerializer(user).data})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return api_success(UserMeSerializer(request.user).data)

    def patch(self, request):
        serializer = UserMeSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return api_success(serializer.data)


class MeChangePasswordView(APIView):
    """Allow an authenticated user to change their own password securely."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        current_password = str(request.data.get("current_password", ""))
        new_password = str(request.data.get("new_password", ""))
        confirm_password = str(request.data.get("confirm_password", ""))

        if not current_password or not request.user.check_password(current_password):
            raise ValidationError({"current_password": "كلمة المرور الحالية غير صحيحة."})
        if len(new_password) < 8:
            raise ValidationError({"new_password": "كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل."})
        if confirm_password and new_password != confirm_password:
            raise ValidationError({"confirm_password": "كلمتا المرور غير متطابقتين."})
        if new_password == current_password:
            raise ValidationError({"new_password": "كلمة المرور الجديدة يجب أن تختلف عن الحالية."})

        request.user.set_password(new_password)
        request.user.save(update_fields=["password", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="SELF_PASSWORD_CHANGED",
            entity_type="User",
            entity_id=str(request.user.id),
            request=request,
        )
        return api_success({"updated": True, "message": "تم تغيير كلمة المرور بنجاح."})


class MeDeleteAccountView(APIView):
    """Real self-service account deactivation/deletion: disables user, revokes all sessions, and writes an AuditLog."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        confirm = request.data.get("confirm")
        if confirm is not True and str(confirm).strip().lower() not in {"true", "1", "yes"}:
            raise ValidationError({"confirm": "يرجى تأكيد طلب حذف الحساب صراحةً (confirm=true)."})
        reason = str(request.data.get("reason", "")).strip()[:300]
        user = request.user
        if user.is_superuser or user.is_staff:
            raise ValidationError({"detail": "لا يمكن حذف حساب إداري من هذا المسار."})

        with transaction.atomic():
            from apps.notifications.fcm_service import revoke_user_devices

            now = timezone.now()
            revoked_count = UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
                revoked_at=now
            )
            revoked_devices = revoke_user_devices(user)
            user.is_active = False
            user.save(update_fields=["is_active", "updated_at"])
            audit = record_audit_log(
                actor=user,
                action="ACCOUNT_SELF_DELETED",
                entity_type="User",
                entity_id=str(user.id),
                after={
                    "is_active": False,
                    "revoked_sessions": revoked_count,
                    "revoked_devices": revoked_devices,
                    "reason": reason,
                },
                request=request,
            )

        return api_success(
            {
                "deleted": True,
                "revoked_sessions": revoked_count,
                "audit_id": str(audit.id) if audit else None,
                "message": "تم تعطيل الحساب وإبطال جميع الجلسات بنجاح وتسجيل العملية في سجل الإدارة.",
            }
        )


class RiderRegisterView(APIView):
    permission_classes = [IsAuthenticated, IsRider]

    def post(self, request):
        ensure_role_profile(request.user, RoleCode.RIDER)
        profile = request.user.rider_profile
        serializer = RiderRegisterSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        full_name = serializer.validated_data.pop("full_name", None)
        if full_name:
            request.user.full_name = full_name
            request.user.save(update_fields=["full_name", "updated_at"])
        for attr, value in serializer.validated_data.items():
            setattr(profile, attr, value)
        if profile.status == RiderProfile.Status.NEW:
            profile.status = RiderProfile.Status.PENDING_REVIEW
        profile.save()
        return api_success(RiderRegisterSerializer(profile).data)


class RiderAppealView(APIView):
    permission_classes = [IsAuthenticated, IsRider]

    def post(self, request):
        profile = get_object_or_404(RiderProfile, user=request.user)
        if profile.status not in {RiderProfile.Status.REJECTED, RiderProfile.Status.SUSPENDED}:
            raise ValidationError({"status": "الاعتراض متاح فقط للحسابات المرفوضة أو الموقوفة."})
        serializer = RiderAppealSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        profile.appeal_note = serializer.validated_data["appeal_note"]
        profile.status = RiderProfile.Status.PENDING_REVIEW
        profile.save(update_fields=["appeal_note", "status", "updated_at"])
        return api_success(RiderRegisterSerializer(profile).data)


class AdminRiderStatusView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def patch(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        serializer = AdminRiderStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_status = serializer.validated_data["status"]
        reason = serializer.validated_data.get("rejection_reason", "")
        if new_status in {RiderProfile.Status.REJECTED, RiderProfile.Status.SUSPENDED} and not reason:
            raise ValidationError({"rejection_reason": "يجب توضيح سبب الرفض أو الإيقاف."})

        before = {
            "status": profile.status,
            "rejection_reason": profile.rejection_reason,
            "user_is_active": profile.user.is_active,
        }
        with transaction.atomic():
            profile.status = new_status
            profile.rejection_reason = reason
            update_fields = ["status", "rejection_reason", "updated_at"]
            if new_status in {RiderProfile.Status.REJECTED, RiderProfile.Status.SUSPENDED}:
                profile.is_online = False
                update_fields.append("is_online")
            profile.save(update_fields=update_fields)

            if new_status == RiderProfile.Status.ACTIVE and not profile.user.is_active:
                profile.user.is_active = True
                profile.user.save(update_fields=["is_active", "updated_at"])
            elif new_status == RiderProfile.Status.SUSPENDED:
                profile.user.is_active = False
                profile.user.save(update_fields=["is_active", "updated_at"])
                UserSession.objects.filter(user=profile.user, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )

            record_audit_log(
                actor=request.user,
                action="RIDER_STATUS_UPDATED",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                before=before,
                after={
                    "status": new_status,
                    "rejection_reason": reason,
                    "user_is_active": profile.user.is_active,
                },
                request=request,
            )
        fresh = _build_rider_queryset().get(pk=profile.pk)
        return api_success(AdminRiderListSerializer(fresh).data)


class AdminAuditLogListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    serializer_class = AdminAuditLogSerializer
    queryset = AdminAuditLog.objects.select_related("actor").all()

    def get_queryset(self):
        from apps.accounts.staff_views import _visible_audit_logs_queryset

        return _visible_audit_logs_queryset(self.request.user)
    filterset_fields = ["action", "entity_type", "entity_id"]
    search_fields = ["action", "entity_type", "entity_id", "actor__phone"]


class AdminUserListView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    serializer_class = AdminUserListSerializer
    filterset_fields = ["is_active", "preferred_language"]
    search_fields = ["phone", "email", "full_name"]

    def get_queryset(self):
        qs = User.objects.prefetch_related("user_roles__role").all()
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(user_roles__role__code=role).distinct()
        return qs


class AdminUserToggleActiveView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        target = get_object_or_404(User, id=pk)
        if target.id == request.user.id:
            raise ValidationError({"user": "لا يمكنك تعطيل حسابك الإداري النشط."})
        before = {"is_active": target.is_active}
        target.is_active = not target.is_active
        target.save(update_fields=["is_active", "updated_at"])
        record_audit_log(
            actor=request.user,
            action="USER_ACTIVE_TOGGLED",
            entity_type="User",
            entity_id=str(target.id),
            before=before,
            after={"is_active": target.is_active},
            request=request,
        )
        return api_success(AdminUserListSerializer(target).data)


def _build_rider_queryset():
    deliveries_count_sq = (
        Order.objects.filter(rider=OuterRef("pk"))
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    completed_count_sq = (
        Order.objects.filter(
            rider=OuterRef("pk"),
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED],
        )
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    active_count_sq = (
        Order.objects.filter(
            rider=OuterRef("pk"),
            status__in=[
                Order.Status.RIDER_ASSIGNED,
                Order.Status.EN_ROUTE_TO_PICKUP,
                Order.Status.ARRIVED_AT_PICKUP,
                Order.Status.PICKED_UP,
                Order.Status.EN_ROUTE_TO_CUSTOMER,
            ],
        )
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    wallet_balance_sq = (
        Wallet.objects.filter(
            owner_user=OuterRef("user_id"),
            wallet_type=Wallet.WalletType.RIDER,
        ).values("available_balance_iqd")[:1]
    )
    docs_count_sq = (
        RiderDocument.objects.filter(rider=OuterRef("pk"))
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    docs_approved_sq = (
        RiderDocument.objects.filter(rider=OuterRef("pk"), status=RiderDocument.Status.APPROVED)
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    docs_pending_sq = (
        RiderDocument.objects.filter(rider=OuterRef("pk"), status=RiderDocument.Status.PENDING)
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    docs_rejected_sq = (
        RiderDocument.objects.filter(rider=OuterRef("pk"), status=RiderDocument.Status.REJECTED)
        .values("rider")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )

    return (
        RiderProfile.objects.select_related("user")
        .prefetch_related("user__wallets", "user__sessions", "documents")
        .annotate(
            deliveries_count_ann=Coalesce(
                Subquery(deliveries_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            completed_deliveries_count_ann=Coalesce(
                Subquery(completed_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            active_deliveries_count_ann=Coalesce(
                Subquery(active_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            wallet_balance_iqd_ann=Coalesce(
                Subquery(wallet_balance_sq, output_field=BigIntegerField()),
                Value(0),
            ),
            documents_count_ann=Coalesce(
                Subquery(docs_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            approved_documents_count_ann=Coalesce(
                Subquery(docs_approved_sq, output_field=IntegerField()),
                Value(0),
            ),
            pending_documents_count_ann=Coalesce(
                Subquery(docs_pending_sq, output_field=IntegerField()),
                Value(0),
            ),
            rejected_documents_count_ann=Coalesce(
                Subquery(docs_rejected_sq, output_field=IntegerField()),
                Value(0),
            ),
        )
    )


def _filter_and_sort_riders(qs, query_params):
    search = (query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(user__phone__icontains=search)
            | Q(user__full_name__icontains=search)
            | Q(user__email__icontains=search)
            | Q(city_name__icontains=search)
            | Q(plate_number__icontains=search)
            | Q(national_id_number__icontains=search)
        )

    status_param = (query_params.get("status") or "").strip()
    if status_param:
        qs = qs.filter(status=status_param)

    vehicle_type = (query_params.get("vehicle_type") or "").strip()
    if vehicle_type:
        qs = qs.filter(vehicle_type=vehicle_type)

    is_online_param = (query_params.get("is_online") or "").strip().lower()
    if is_online_param in {"true", "1"}:
        qs = qs.filter(is_online=True)
    elif is_online_param in {"false", "0"}:
        qs = qs.filter(is_online=False)

    ordering = (query_params.get("ordering") or "newest").strip()
    order_map = {
        "newest": "-created_at",
        "oldest": "created_at",
        "most_deliveries": "-deliveries_count_ann",
        "highest_rating": "-rating_avg",
        "highest_wallet": "-wallet_balance_iqd_ann",
        "name": "user__full_name",
    }
    return qs.order_by(order_map.get(ordering, "-created_at"), "-created_at")


class AdminRiderListCreateView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    serializer_class = AdminRiderListSerializer
    filter_backends = []

    def get_queryset(self):
        return _filter_and_sort_riders(_build_rider_queryset(), self.request.query_params)

    def post(self, request):
        serializer = AdminRiderWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        raw_password = (data.get("password") or "").strip()
        if raw_password:
            try:
                validate_password(raw_password)
            except DjangoValidationError as exc:
                raise ValidationError({"password": " ".join(exc.messages)})

        requested_status = data.get("status", RiderProfile.Status.ACTIVE)
        is_active = data.get("is_active", requested_status != RiderProfile.Status.SUSPENDED)

        with transaction.atomic():
            user = User.objects.create_user(
                phone=data["phone"],
                password=raw_password or None,
                full_name=data["full_name"],
                email=data.get("email"),
                is_active=is_active,
            )
            ensure_role_profile(user, RoleCode.RIDER, full_name=user.full_name)
            profile = RiderProfile.objects.select_related("user").get(user=user)
            profile.vehicle_type = data.get("vehicle_type", RiderProfile.VehicleType.MOTORCYCLE)
            profile.plate_number = data.get("plate_number", "")
            profile.city_name = data.get("city_name", "")
            zone_ids = data.get("working_zone_ids", [])
            profile.working_zone_ids = zone_ids
            if zone_ids:
                from apps.dispatch.pricing_zones import get_dispatch_zones
                zmap = {str(z.get("id")): str(z.get("name_ar") or z.get("id")) for z in get_dispatch_zones()}
                profile.working_areas = [zmap.get(str(zid), str(zid)) for zid in zone_ids]
            else:
                profile.working_areas = data.get("working_areas", [])
            profile.national_id_number = data.get("national_id_number", "")
            profile.admin_notes = data.get("admin_notes", "")
            profile.status = requested_status
            profile.rejection_reason = data.get("rejection_reason", "")
            profile.is_online = bool(data.get("is_online", False)) and requested_status == RiderProfile.Status.ACTIVE
            profile.save()

            get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=user)

            record_audit_log(
                actor=request.user,
                action="RIDER_CREATED_BY_ADMIN",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                after={
                    "phone": user.phone,
                    "full_name": user.full_name,
                    "status": profile.status,
                    "vehicle_type": profile.vehicle_type,
                    "city_name": profile.city_name,
                },
                request=request,
            )

        fresh = _build_rider_queryset().get(pk=profile.pk)
        return api_success(AdminRiderListSerializer(fresh).data, status_code=status.HTTP_201_CREATED)


AdminRiderListView = AdminRiderListCreateView


class AdminRiderStatsView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        riders_qs = RiderProfile.objects.all()
        docs_qs = RiderDocument.objects.all()
        completed_deliveries = Order.objects.filter(
            rider__isnull=False,
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED],
        ).count()
        total_wallet_iqd = (
            Wallet.objects.filter(wallet_type=Wallet.WalletType.RIDER).aggregate(
                total=Sum("available_balance_iqd")
            )["total"]
            or 0
        )
        return api_success(
            {
                "total_riders": riders_qs.count(),
                "active_riders": riders_qs.filter(status=RiderProfile.Status.ACTIVE).count(),
                "online_riders": riders_qs.filter(is_online=True).count(),
                "pending_review_riders": riders_qs.filter(
                    status__in=[RiderProfile.Status.PENDING_REVIEW, RiderProfile.Status.NEW]
                ).count(),
                "suspended_riders": riders_qs.filter(status=RiderProfile.Status.SUSPENDED).count(),
                "rejected_riders": riders_qs.filter(status=RiderProfile.Status.REJECTED).count(),
                "total_documents": docs_qs.count(),
                "pending_documents": docs_qs.filter(status=RiderDocument.Status.PENDING).count(),
                "approved_documents": docs_qs.filter(status=RiderDocument.Status.APPROVED).count(),
                "rejected_documents": docs_qs.filter(status=RiderDocument.Status.REJECTED).count(),
                "total_completed_deliveries": int(completed_deliveries),
                "total_wallet_balance_iqd": int(total_wallet_iqd),
            }
        )


class AdminRiderExportView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = _filter_and_sort_riders(_build_rider_queryset(), request.query_params)[:1000]
        serialized = AdminRiderListSerializer(qs, many=True, context={"request": request}).data

        resp = HttpResponse(content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = 'attachment; filename="jeebli-riders.csv"'
        resp.write("\ufeff")
        writer = csv.writer(resp)
        writer.writerow(
            [
                "الاسم",
                "الهاتف",
                "رقم الهوية",
                "المدينة",
                "المركبة",
                "رقم اللوحة",
                "الحالة",
                "متصل الآن",
                "التوصيلات المكتملة",
                "التقييم",
                "رصيد المحفظة (د.ع)",
                "عدد المستندات المؤرشفة",
                "تاريخ الانضمام",
            ]
        )
        for row in serialized:
            writer.writerow(
                [
                    row["full_name"] or "",
                    row["phone"],
                    row["national_id_number"] or "",
                    row["city_name"] or "",
                    row["vehicle_type"],
                    row["plate_number"] or "",
                    row["status"],
                    "نعم" if row["is_online"] else "لا",
                    row["completed_deliveries_count"],
                    row["rating_avg"],
                    row["wallet_balance_iqd"],
                    row["documents_count"],
                    row["created_at"],
                ]
            )
        return resp


class AdminRiderBulkStatusView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        serializer = AdminRiderBulkStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        rider_ids = serializer.validated_data["rider_ids"]
        target_status = serializer.validated_data["status"]
        reason = serializer.validated_data.get("rejection_reason", "").strip()
        if target_status in {RiderProfile.Status.SUSPENDED, RiderProfile.Status.REJECTED} and not reason:
            reason = "إجراء جماعي من إدارة المنصة."

        targets = RiderProfile.objects.select_related("user").filter(id__in=rider_ids)
        now = timezone.now()
        updated_count = 0
        with transaction.atomic():
            for prof in targets:
                prof.status = target_status
                if target_status in {RiderProfile.Status.SUSPENDED, RiderProfile.Status.REJECTED}:
                    prof.is_online = False
                    prof.rejection_reason = reason
                else:
                    prof.rejection_reason = ""
                prof.save(update_fields=["status", "is_online", "rejection_reason", "updated_at"])

                if target_status == RiderProfile.Status.ACTIVE and not prof.user.is_active:
                    prof.user.is_active = True
                    prof.user.save(update_fields=["is_active", "updated_at"])
                elif target_status == RiderProfile.Status.SUSPENDED:
                    prof.user.is_active = False
                    prof.user.save(update_fields=["is_active", "updated_at"])
                    UserSession.objects.filter(user=prof.user, revoked_at__isnull=True).update(
                        revoked_at=now
                    )
                updated_count += 1

        record_audit_log(
            actor=request.user,
            action="RIDERS_BULK_STATUS_UPDATED",
            entity_type="RiderProfile",
            entity_id=",".join(str(x) for x in rider_ids[:10]),
            after={"status": target_status, "updated_count": updated_count},
            request=request,
        )
        return api_success({"updated_count": updated_count, "status": target_status})


class AdminMFASettingsView(APIView):
    """Manage admin MFA without ever exposing an already-confirmed TOTP secret.

    - GET: returns status only (`mfa_enabled`, `has_secret`, `mfa_enforced_by_policy`). NEVER returns `mfa_secret`.
    - PATCH: toggles MFA (refuses disabling when ADMIN_MFA_REQUIRED=True). NEVER returns `mfa_secret`.
    - POST:
        * action="start_rotation": requires `current_password` and (if MFA currently enabled) `current_totp_code`.
          Generates a new pending secret stored in cache (10 min) and returns one-time QR + manual secret.
        * action="confirm_rotation": verifies `new_totp_code` against the pending secret, commits it atomically,
          enables MFA, clears pending cache, and audits `ADMIN_MFA_ROTATED` (without logging any secret).
    """

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    ROTATION_CACHE_TTL = 600

    @staticmethod
    def _rotation_cache_key(user_id) -> str:
        return f"jeebli:mfa_rotate:{user_id}"

    def get(self, request):
        user = request.user
        return api_success(
            {
                "mfa_enabled": user.mfa_enabled,
                "has_secret": bool(user.mfa_secret),
                "mfa_enforced_by_policy": bool(getattr(settings, "ADMIN_MFA_REQUIRED", False)),
            }
        )

    def patch(self, request):
        serializer = AdminMFAToggleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enabled = serializer.validated_data["enabled"]
        user = request.user
        if not enabled and getattr(settings, "ADMIN_MFA_REQUIRED", False):
            raise ValidationError(
                {"enabled": "لا يمكن إيقاف المصادقة الثنائية لأن سياسة الأمان (ADMIN_MFA_REQUIRED) مفعّلة على خادم الإنتاج."}
            )
        before = {"mfa_enabled": user.mfa_enabled}
        if enabled and not user.mfa_secret:
            raise ValidationError(
                {"enabled": "يرجى استخدام خيار «إعادة ربط / تدوير المصادقة الثنائية» لإعداد وتأكيد الرمز الجديد."}
            )
        user.mfa_enabled = enabled
        user.save(update_fields=["mfa_enabled", "updated_at"])
        record_audit_log(
            actor=user,
            action="ADMIN_MFA_TOGGLED",
            entity_type="User",
            entity_id=str(user.id),
            before=before,
            after={"mfa_enabled": user.mfa_enabled},
            request=request,
        )
        return api_success(
            {
                "mfa_enabled": user.mfa_enabled,
                "has_secret": bool(user.mfa_secret),
                "mfa_enforced_by_policy": bool(getattr(settings, "ADMIN_MFA_REQUIRED", False)),
            }
        )

    def post(self, request):
        from django.core.cache import cache
        from apps.accounts.services import _build_totp_setup_payload

        user = request.user
        action = str(request.data.get("action") or "").strip().lower()

        if action == "start_rotation":
            current_password = str(request.data.get("current_password") or "")
            current_totp = str(request.data.get("current_totp_code") or "").strip().replace(" ", "")
            if not current_password or not user.check_password(current_password):
                raise ValidationError({"current_password": "كلمة المرور الحالية غير صحيحة."})
            if user.mfa_enabled and user.mfa_secret:
                if not current_totp or not pyotp.TOTP(user.mfa_secret).verify(current_totp, valid_window=1):
                    raise ValidationError({"current_totp_code": "رمز المصادقة الثنائية الحالي غير صحيح."})

            pending_secret = pyotp.random_base32()
            cache.set(self._rotation_cache_key(user.id), pending_secret, timeout=self.ROTATION_CACHE_TTL)

            # Build one-time QR payload using pending_secret without mutating user.mfa_secret yet
            tmp_user = User(
                id=user.id,
                phone=user.phone,
                email=user.email,
                full_name=user.full_name,
                mfa_secret=pending_secret,
            )
            enrollment = _build_totp_setup_payload(tmp_user)
            return api_success(
                {
                    "rotation_started": True,
                    "expires_in_seconds": self.ROTATION_CACHE_TTL,
                    **enrollment,
                }
            )

        if action == "confirm_rotation":
            new_totp = str(request.data.get("new_totp_code") or "").strip().replace(" ", "")
            pending_secret = cache.get(self._rotation_cache_key(user.id))
            if not pending_secret:
                raise ValidationError(
                    {"new_totp_code": "انتهت مهلة جلسة إعادة الربط (10 دقائق). يرجى البدء من جديد."}
                )
            if not new_totp or not pyotp.TOTP(str(pending_secret)).verify(new_totp, valid_window=1):
                raise ValidationError({"new_totp_code": "رمز التحقق الجديد غير صحيح، يرجى المحاولة مرة أخرى."})

            user.mfa_secret = str(pending_secret)
            user.mfa_enabled = True
            user.save(update_fields=["mfa_secret", "mfa_enabled", "updated_at"])
            cache.delete(self._rotation_cache_key(user.id))
            record_audit_log(
                actor=user,
                action="ADMIN_MFA_ROTATED",
                entity_type="User",
                entity_id=str(user.id),
                after={"mfa_enabled": True, "rotated": True},
                request=request,
            )
            return api_success(
                {
                    "rotated": True,
                    "mfa_enabled": True,
                    "has_secret": True,
                    "mfa_enforced_by_policy": bool(getattr(settings, "ADMIN_MFA_REQUIRED", False)),
                }
            )

        raise ValidationError({"action": "إجراء غير مدعوم. استخدم start_rotation أو confirm_rotation."})


def _build_customer_queryset():
    orders_count_sq = (
        Order.objects.filter(customer=OuterRef("pk"))
        .values("customer")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    completed_count_sq = (
        Order.objects.filter(
            customer=OuterRef("pk"),
            status__in=[Order.Status.DELIVERED, Order.Status.COMPLETED],
        )
        .values("customer")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    cancelled_count_sq = (
        Order.objects.filter(
            customer=OuterRef("pk"),
            status__in=[Order.Status.CANCELLED, Order.Status.FAILED],
        )
        .values("customer")
        .annotate(c=Count("id"))
        .values("c")[:1]
    )
    total_spent_sq = (
        Order.objects.filter(customer=OuterRef("pk"))
        .exclude(status__in=[Order.Status.CANCELLED, Order.Status.FAILED])
        .values("customer")
        .annotate(s=Sum("total_iqd"))
        .values("s")[:1]
    )
    last_order_sq = (
        Order.objects.filter(customer=OuterRef("pk"))
        .order_by("-created_at")
        .values("created_at")[:1]
    )
    wallet_balance_sq = (
        Wallet.objects.filter(
            owner_user=OuterRef("pk"),
            wallet_type=Wallet.WalletType.CUSTOMER,
        ).values("available_balance_iqd")[:1]
    )

    return (
        User.objects.filter(user_roles__role__code=RoleCode.CUSTOMER)
        .distinct()
        .select_related("customer_profile", "loyalty_account")
        .prefetch_related(
            "user_roles__role",
            "wallets",
            "sessions",
            "customer_orders",
            "support_tickets",
        )
        .annotate(
            orders_count_ann=Coalesce(
                Subquery(orders_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            completed_orders_count_ann=Coalesce(
                Subquery(completed_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            cancelled_orders_count_ann=Coalesce(
                Subquery(cancelled_count_sq, output_field=IntegerField()),
                Value(0),
            ),
            total_spent_iqd_ann=Coalesce(
                Subquery(total_spent_sq, output_field=BigIntegerField()),
                Value(0),
            ),
            last_order_at_ann=Subquery(last_order_sq, output_field=DateTimeField()),
            wallet_balance_iqd_ann=Coalesce(
                Subquery(wallet_balance_sq, output_field=BigIntegerField()),
                Value(0),
            ),
        )
    )


def _filter_and_sort_customers(qs, query_params):
    search = (query_params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(phone__icontains=search)
            | Q(full_name__icontains=search)
            | Q(email__icontains=search)
            | Q(customer_profile__city_name__icontains=search)
            | Q(customer_profile__default_address__icontains=search)
        )

    is_active = query_params.get("is_active")
    if is_active in {"true", "True", "1"}:
        qs = qs.filter(is_active=True)
    elif is_active in {"false", "False", "0"}:
        qs = qs.filter(is_active=False)

    loyalty_tier = (query_params.get("loyalty_tier") or "").strip()
    if loyalty_tier:
        qs = qs.filter(customer_profile__loyalty_tier=loyalty_tier)

    city = (query_params.get("city") or "").strip()
    if city:
        qs = qs.filter(customer_profile__city_name__icontains=city)

    marketing_opt_in = query_params.get("marketing_opt_in")
    if marketing_opt_in in {"true", "True", "1"}:
        qs = qs.filter(customer_profile__marketing_opt_in=True)
    elif marketing_opt_in in {"false", "False", "0"}:
        qs = qs.filter(customer_profile__marketing_opt_in=False)

    ordering = (query_params.get("ordering") or "newest").strip()
    ordering_map = {
        "newest": "-created_at",
        "oldest": "created_at",
        "orders": "-orders_count_ann",
        "spent": "-total_spent_iqd_ann",
        "balance": "-wallet_balance_iqd_ann",
    }
    return qs.order_by(ordering_map.get(ordering, "-created_at"), "-created_at")


class AdminCustomerStatsView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        customers = User.objects.filter(user_roles__role__code=RoleCode.CUSTOMER).distinct()
        since_30 = timezone.now() - timedelta(days=30)
        customer_ids = customers.values_list("id", flat=True)

        total_customers = customers.count()
        active_customers = customers.filter(is_active=True).count()
        suspended_customers = customers.filter(is_active=False).count()
        vip_gold_customers = customers.filter(
            customer_profile__loyalty_tier__in=[
                CustomerProfile.LoyaltyTier.VIP,
                CustomerProfile.LoyaltyTier.GOLD,
            ]
        ).count()
        new_last_30_days = customers.filter(created_at__gte=since_30).count()
        active_discount_customers = customers.filter(
            customer_profile__tier_discount_percent__gt=0,
            customer_profile__tier_discount_expires_at__gt=timezone.now(),
        ).count()
        tier_counts = {
            tier: customers.filter(customer_profile__loyalty_tier=tier).count()
            for tier in TIER_ORDER
        }

        orders_qs = Order.objects.filter(customer_id__in=customer_ids)
        total_customer_orders = orders_qs.count()
        total_customer_revenue_iqd = (
            orders_qs.exclude(status__in=[Order.Status.CANCELLED, Order.Status.FAILED])
            .aggregate(s=Sum("total_iqd"))["s"]
            or 0
        )
        total_wallet_balance_iqd = (
            Wallet.objects.filter(
                owner_user_id__in=customer_ids,
                wallet_type=Wallet.WalletType.CUSTOMER,
            ).aggregate(s=Sum("available_balance_iqd"))["s"]
            or 0
        )

        return api_success(
            {
                "total_customers": total_customers,
                "active_customers": active_customers,
                "suspended_customers": suspended_customers,
                "vip_gold_customers": vip_gold_customers,
                "active_discount_customers": active_discount_customers,
                "tier_counts": tier_counts,
                "tier_rules": LOYALTY_TIER_RULES,
                "new_last_30_days": new_last_30_days,
                "total_customer_orders": total_customer_orders,
                "total_customer_revenue_iqd": int(total_customer_revenue_iqd),
                "total_wallet_balance_iqd": int(total_wallet_balance_iqd),
            }
        )


class AdminCustomerExportView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request):
        qs = _filter_and_sort_customers(_build_customer_queryset(), request.query_params)
        serializer = AdminCustomerSerializer(qs, many=True, context={"request": request})

        response = HttpResponse(content_type="text/csv; charset=utf-8-sig")
        response["Content-Disposition"] = 'attachment; filename="jeebli-customers.csv"'
        writer = csv.writer(response)
        writer.writerow(
            [
                "المعرف",
                "الاسم",
                "الهاتف",
                "البريد الإلكتروني",
                "المدينة",
                "فئة الولاء",
                "النقاط",
                "رصيد المحفظة (د.ع)",
                "عدد الطلبات",
                "إجمالي الإنفاق (د.ع)",
                "الحالة",
                "تاريخ التسجيل",
            ]
        )
        for row in serializer.data:
            writer.writerow(
                [
                    row["id"],
                    row["full_name"],
                    row["phone"],
                    row["email"] or "",
                    row["city_name"],
                    row["loyalty_tier"],
                    row["loyalty_points"],
                    row["wallet_balance_iqd"],
                    row["orders_count"],
                    row["total_spent_iqd"],
                    "فعال" if row["is_active"] else "موقوف",
                    row["created_at"],
                ]
            )
        return response


class AdminCustomerBulkStatusView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request):
        serializer = AdminCustomerBulkStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        customer_ids = serializer.validated_data["customer_ids"]
        target_active = serializer.validated_data["is_active"]

        targets = User.objects.filter(
            id__in=customer_ids,
            user_roles__role__code=RoleCode.CUSTOMER,
        ).exclude(id=request.user.id).distinct()

        updated_ids: list[str] = []
        now = timezone.now()
        with transaction.atomic():
            for user in targets:
                if user.is_platform_admin or user.is_superuser:
                    continue
                if user.is_active != target_active:
                    user.is_active = target_active
                    user.save(update_fields=["is_active", "updated_at"])
                if not target_active:
                    UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
                        revoked_at=now
                    )
                updated_ids.append(str(user.id))

        record_audit_log(
            actor=request.user,
            action="CUSTOMERS_BULK_STATUS_UPDATED",
            entity_type="User",
            entity_id=",".join(updated_ids[:10]) or "none",
            after={"is_active": target_active, "updated_count": len(updated_ids)},
            request=request,
        )
        return api_success({"updated_count": len(updated_ids), "is_active": target_active})


class AdminCustomerListCreateView(generics.ListAPIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    serializer_class = AdminCustomerSerializer
    filter_backends = []

    def get_queryset(self):
        return _filter_and_sort_customers(_build_customer_queryset(), self.request.query_params)

    def post(self, request):
        serializer = AdminCustomerWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            user = User.objects.create_user(
                phone=data["phone"],
                full_name=data["full_name"],
                email=data.get("email"),
                preferred_language=data.get("preferred_language", User.Language.AR),
                is_active=data.get("is_active", True),
            )
            ensure_role_profile(user, RoleCode.CUSTOMER, full_name=user.full_name)
            profile, _ = CustomerProfile.objects.get_or_create(user=user)
            profile.loyalty_tier = data.get("loyalty_tier", CustomerProfile.LoyaltyTier.STANDARD)
            profile.marketing_opt_in = data.get("marketing_opt_in", True)
            profile.city_name = data.get("city_name", "")
            profile.default_address = data.get("default_address", "")
            profile.default_lat = (
                Decimal(f"{data['default_lat']:.6f}")
                if data.get("default_lat") is not None
                else None
            )
            profile.default_lng = (
                Decimal(f"{data['default_lng']:.6f}")
                if data.get("default_lng") is not None
                else None
            )
            profile.admin_notes = data.get("admin_notes", "")
            profile.is_verified = data.get("is_verified", True)
            profile.save()

            get_or_create_wallet(wallet_type=Wallet.WalletType.CUSTOMER, owner_user=user)
            LoyaltyAccount.objects.get_or_create(user=user)

            record_audit_log(
                actor=request.user,
                action="CUSTOMER_CREATED",
                entity_type="User",
                entity_id=str(user.id),
                after={
                    "phone": user.phone,
                    "full_name": user.full_name,
                    "email": user.email,
                    "loyalty_tier": profile.loyalty_tier,
                    "city_name": profile.city_name,
                    "default_lat": float(profile.default_lat) if profile.default_lat is not None else None,
                    "default_lng": float(profile.default_lng) if profile.default_lng is not None else None,
                },
                request=request,
            )

        fresh = _build_customer_queryset().get(pk=user.pk)
        return api_success(AdminCustomerSerializer(fresh).data, status_code=status.HTTP_201_CREATED)


class AdminCustomerDetailView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request, pk):
        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        base = AdminCustomerSerializer(customer, context={"request": request}).data

        recent_orders = [
            {
                "id": str(order.id),
                "order_number": order.order_number,
                "order_type": order.order_type,
                "status": order.status,
                "store_name": order.branch.store.name_ar if order.branch else None,
                "total_iqd": int(order.total_iqd or 0),
                "payment_method": order.payment_method,
                "created_at": order.created_at,
            }
            for order in Order.objects.filter(customer=customer)
            .select_related("branch__store")
            .order_by("-created_at")[:15]
        ]

        wallet_obj = Wallet.objects.filter(
            owner_user=customer, wallet_type=Wallet.WalletType.CUSTOMER
        ).first()
        if wallet_obj:
            recent_ledger = [
                {
                    "id": str(entry.id),
                    "entry_type": entry.entry_type,
                    "amount_iqd": int(entry.amount_iqd),
                    "balance_after_iqd": int(entry.balance_after_iqd),
                    "description": entry.description,
                    "created_at": entry.created_at,
                }
                for entry in wallet_obj.ledger_entries.order_by("-created_at")[:10]
            ]
            wallet_payload = {
                "id": str(wallet_obj.id),
                "available_balance_iqd": int(wallet_obj.available_balance_iqd),
                "held_balance_iqd": int(wallet_obj.held_balance_iqd),
                "recent_ledger": recent_ledger,
            }
        else:
            wallet_payload = {
                "id": None,
                "available_balance_iqd": 0,
                "held_balance_iqd": 0,
                "recent_ledger": [],
            }

        loyalty_obj = getattr(customer, "loyalty_account", None)
        if loyalty_obj:
            loyalty_payload = {
                "points_balance": int(loyalty_obj.points_balance),
                "lifetime_points": int(loyalty_obj.lifetime_points),
                "recent_transactions": [
                    {
                        "id": str(tx.id),
                        "points_delta": int(tx.points_delta),
                        "reason": tx.reason,
                        "created_at": tx.created_at,
                    }
                    for tx in loyalty_obj.transactions.order_by("-created_at")[:10]
                ],
            }
        else:
            loyalty_payload = {
                "points_balance": 0,
                "lifetime_points": 0,
                "recent_transactions": [],
            }

        support_tickets = [
            {
                "id": str(t.id),
                "category": t.category,
                "subject": t.subject,
                "priority": t.priority,
                "status": t.status,
                "created_at": t.created_at,
            }
            for t in SupportTicket.objects.filter(user=customer).order_by("-created_at")[:10]
        ]

        complaints = [
            {
                "id": str(c.id),
                "against_type": c.against_type,
                "description": c.description,
                "status": c.status,
                "created_at": c.created_at,
            }
            for c in Complaint.objects.filter(complainant=customer).order_by("-created_at")[:10]
        ]

        sessions = UserSessionSerializer(
            UserSession.objects.filter(user=customer).order_by("-created_at")[:10],
            many=True,
        ).data

        notifications = [
            {
                "id": str(n.id),
                "channel": n.channel,
                "event_type": n.event_type,
                "title_ar": n.title_ar,
                "body_ar": n.body_ar,
                "status": n.status,
                "created_at": n.created_at,
            }
            for n in Notification.objects.filter(user=customer).order_by("-created_at")[:10]
        ]

        return api_success(
            {
                **base,
                "recent_orders": recent_orders,
                "wallet": wallet_payload,
                "loyalty": loyalty_payload,
                "support_tickets": support_tickets,
                "complaints": complaints,
                "sessions": sessions,
                "notifications": notifications,
            }
        )

    def patch(self, request, pk):
        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        serializer = AdminCustomerWriteSerializer(instance=customer, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if "is_active" in data and not data["is_active"] and customer.id == request.user.id:
            raise ValidationError({"is_active": "لا يمكنك تعطيل حسابك الإداري النشط."})

        profile, _ = CustomerProfile.objects.get_or_create(user=customer)
        before = {
            "full_name": customer.full_name,
            "phone": customer.phone,
            "email": customer.email,
            "preferred_language": customer.preferred_language,
            "is_active": customer.is_active,
            "loyalty_tier": profile.loyalty_tier,
            "marketing_opt_in": profile.marketing_opt_in,
            "city_name": profile.city_name,
            "default_address": profile.default_address,
            "default_lat": float(profile.default_lat) if profile.default_lat is not None else None,
            "default_lng": float(profile.default_lng) if profile.default_lng is not None else None,
            "admin_notes": profile.admin_notes,
            "is_verified": profile.is_verified,
        }

        was_active = customer.is_active
        with transaction.atomic():
            user_fields = ["updated_at"]
            for field in ("full_name", "phone", "email", "preferred_language", "is_active"):
                if field in data:
                    setattr(customer, field, data[field])
                    user_fields.append(field)
            if len(user_fields) > 1:
                customer.save(update_fields=user_fields)

            if was_active and not customer.is_active:
                UserSession.objects.filter(user=customer, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )

            requested_tier = data.get("loyalty_tier")
            old_tier = profile.loyalty_tier
            promoted_upward = False
            if requested_tier and requested_tier != old_tier:
                try:
                    old_rank = TIER_ORDER.index(old_tier)
                    new_rank = TIER_ORDER.index(requested_tier)
                except ValueError:
                    old_rank, new_rank = 0, 0
                if new_rank > old_rank:
                    promoted_upward = grant_tier_promotion_discount(
                        profile,
                        requested_tier,
                        actor=request.user,
                        request=request,
                        notify=True,
                    )

            profile_fields = ["updated_at"]
            for field in (
                "loyalty_tier",
                "marketing_opt_in",
                "city_name",
                "default_address",
                "admin_notes",
                "is_verified",
            ):
                if field in data:
                    if field == "loyalty_tier" and promoted_upward:
                        continue
                    setattr(profile, field, data[field])
                    profile_fields.append(field)
            for coord_field in ("default_lat", "default_lng"):
                if coord_field in data:
                    coord_val = data[coord_field]
                    setattr(
                        profile,
                        coord_field,
                        Decimal(f"{coord_val:.6f}") if coord_val is not None else None,
                    )
                    profile_fields.append(coord_field)
            if requested_tier == CustomerProfile.LoyaltyTier.STANDARD and old_tier != requested_tier:
                profile.tier_discount_percent = 0
                profile.tier_discount_expires_at = None
                profile_fields.extend(["tier_discount_percent", "tier_discount_expires_at"])
            if len(profile_fields) > 1:
                profile.save(update_fields=profile_fields)

            after = {
                "full_name": customer.full_name,
                "phone": customer.phone,
                "email": customer.email,
                "preferred_language": customer.preferred_language,
                "is_active": customer.is_active,
                "loyalty_tier": profile.loyalty_tier,
                "marketing_opt_in": profile.marketing_opt_in,
                "city_name": profile.city_name,
                "default_address": profile.default_address,
                "admin_notes": profile.admin_notes,
                "is_verified": profile.is_verified,
            }
            record_audit_log(
                actor=request.user,
                action="CUSTOMER_UPDATED",
                entity_type="User",
                entity_id=str(customer.id),
                before=before,
                after=after,
                request=request,
            )

        fresh = _build_customer_queryset().get(pk=customer.pk)
        return api_success(AdminCustomerSerializer(fresh).data)

    def delete(self, request, pk):
        target = get_object_or_404(User, id=pk)
        if target.id == request.user.id or target.is_superuser or target.is_platform_admin:
            raise ValidationError({"user": "لا يمكن حذف حساب إداري أو حسابك الحالي."})
        if not target.has_role(RoleCode.CUSTOMER):
            raise ValidationError({"user": "الحساب المحدد ليس حساب عميل."})

        before = {
            "phone": target.phone,
            "full_name": target.full_name,
            "email": target.email,
            "is_active": target.is_active,
        }
        has_protected_history = (
            target.customer_orders.exists()
            or WalletLedger.objects.filter(wallet__owner_user=target).exists()
            or Settlement.objects.filter(wallet__owner_user=target).exists()
        )
        has_other_roles = target.user_roles.exclude(role__code=RoleCode.CUSTOMER).exists()

        with transaction.atomic():
            if not has_protected_history and not has_other_roles:
                target_id = str(target.id)
                target.delete()
                mode = "hard_delete"
                message = "تم حذف حساب العميل نهائياً."
            else:
                target_id = str(target.id)
                UserRole.objects.filter(user=target, role__code=RoleCode.CUSTOMER).delete()
                CustomerProfile.objects.filter(user=target).delete()
                UserSession.objects.filter(user=target, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )
                if not has_other_roles:
                    target.is_active = False
                    target.full_name = "عميل محذوف"
                    target.email = None
                    target.phone = f"del_{target.id.hex[:14]}"
                    target.save(
                        update_fields=["is_active", "full_name", "email", "phone", "updated_at"]
                    )
                mode = "archived_anonymized"
                message = (
                    "تم حذف العميل من القائمة وإخفاء بياناته مع الحفاظ على سجل الطلبات والقيود المالية للامتثال المحاسبي."
                )

            record_audit_log(
                actor=request.user,
                action="CUSTOMER_DELETED",
                entity_type="User",
                entity_id=target_id,
                before=before,
                after={"mode": mode},
                request=request,
            )

        return api_success({"deleted": True, "mode": mode, "message": message})


class AdminCustomerWalletAdjustView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        serializer = AdminCustomerWalletAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.CUSTOMER, owner_user=customer)
        raw_idem = str(
            request.headers.get("Idempotency-Key")
            or request.data.get("idempotency_key")
            or ""
        ).strip()
        if not raw_idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب للعمليات المالية."})
        idem_key = f"admin-cust-adj:{customer.id}:{raw_idem[:90]}"
        entry, created = post_ledger_entry(
            wallet_id=wallet.id,
            entry_type=data["entry_type"],
            amount_iqd=data["amount_iqd"],
            reference_type="AdminCustomerAdjustment",
            reference_id=str(customer.id),
            idempotency_key=idem_key,
            description=data["description"],
            actor=request.user,
        )
        wallet.refresh_from_db()

        if created:
            record_audit_log(
                actor=request.user,
                action="CUSTOMER_WALLET_ADJUSTED",
                entity_type="User",
                entity_id=str(customer.id),
                after={
                    "wallet_id": str(wallet.id),
                    "entry_type": data["entry_type"],
                    "amount_iqd": data["amount_iqd"],
                    "balance_after_iqd": wallet.available_balance_iqd,
                    "description": data["description"],
                },
                request=request,
            )
        return api_success(
            {
                "wallet_id": str(wallet.id),
                "available_balance_iqd": int(wallet.available_balance_iqd),
                "entry": {
                    "id": str(entry.id),
                    "entry_type": entry.entry_type,
                    "amount_iqd": int(entry.amount_iqd),
                    "balance_after_iqd": int(entry.balance_after_iqd),
                    "description": entry.description,
                    "created_at": entry.created_at,
                },
            }
        )


class AdminCustomerLoyaltyAdjustView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        serializer = AdminCustomerLoyaltyAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        delta = serializer.validated_data["points_delta"]
        reason = serializer.validated_data["reason"]

        with transaction.atomic():
            LoyaltyAccount.objects.get_or_create(user=customer)
            loyalty = LoyaltyAccount.objects.select_for_update().get(user=customer)
            new_balance = loyalty.points_balance + delta
            if new_balance < 0:
                raise ValidationError({"points_delta": "رصيد نقاط الولاء غير كافٍ لإجراء هذا الخصم."})

            before_points = loyalty.points_balance
            loyalty.points_balance = new_balance
            if delta > 0:
                loyalty.lifetime_points += delta
            loyalty.save(update_fields=["points_balance", "lifetime_points", "updated_at"])

            tx = LoyaltyTransaction.objects.create(
                loyalty_account=loyalty,
                points_delta=delta,
                reason=reason,
            )

            record_audit_log(
                actor=request.user,
                action="CUSTOMER_LOYALTY_ADJUSTED",
                entity_type="User",
                entity_id=str(customer.id),
                before={"points_balance": before_points},
                after={"points_balance": loyalty.points_balance, "delta": delta, "reason": reason},
                request=request,
            )

        return api_success(
            {
                "points_balance": int(loyalty.points_balance),
                "lifetime_points": int(loyalty.lifetime_points),
                "transaction": {
                    "id": str(tx.id),
                    "points_delta": int(tx.points_delta),
                    "reason": tx.reason,
                    "created_at": tx.created_at,
                },
            }
        )


class AdminCustomerNotifyView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        serializer = AdminCustomerNotifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        notif, _ = send_notification(
            user=customer,
            channel=data["channel"],
            event_type="ADMIN_DIRECT",
            dedup_key=f"admin-direct:{uuid.uuid4().hex}",
            title_ar=data["title_ar"],
            body_ar=data["body_ar"],
        )
        record_audit_log(
            actor=request.user,
            action="CUSTOMER_NOTIFICATION_SENT",
            entity_type="User",
            entity_id=str(customer.id),
            after={"channel": data["channel"], "title_ar": data["title_ar"]},
            request=request,
        )
        return api_success(
            {
                "id": str(notif.id),
                "channel": notif.channel,
                "event_type": notif.event_type,
                "title_ar": notif.title_ar,
                "body_ar": notif.body_ar,
                "status": notif.status,
                "created_at": notif.created_at,
            },
            status_code=status.HTTP_201_CREATED,
        )


class AdminCustomerResetPasswordView(APIView):
    """Securely reset a customer's password with dedicated RBAC permission, admin re-auth, session revocation & audit."""

    permission_classes = [IsAuthenticated, require_admin_permission("customers.reset_password")]

    def post(self, request, pk):
        import secrets
        import string

        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        if getattr(customer, "is_platform_owner", False) or customer.is_superuser:
            raise PermissionDenied("لا يمكن تنفيذ هذا الإجراء على حساب إدارة.")

        admin_password = str(request.data.get("admin_password") or "")
        admin_totp = str(request.data.get("admin_totp_code") or "").strip().replace(" ", "")

        # Require employee re-authentication via current password OR valid MFA TOTP
        reauth_ok = False
        if admin_password and request.user.check_password(admin_password):
            reauth_ok = True
        elif admin_totp and request.user.mfa_enabled and request.user.mfa_secret:
            if pyotp.TOTP(request.user.mfa_secret).verify(admin_totp, valid_window=1):
                reauth_ok = True

        if not reauth_ok:
            raise ValidationError(
                {"admin_password": "يرجى تأكيد هويتك بإدخال كلمة مرور حسابك الإداري أو رمز MFA الحالي."}
            )

        custom_pwd = str(request.data.get("new_password") or "").strip()
        if custom_pwd:
            if len(custom_pwd) < 8:
                raise ValidationError({"new_password": "كلمة المرور يجب أن تكون 8 أحرف على الأقل."})
            temp_password = custom_pwd
        else:
            alphabet = string.ascii_letters + string.digits + "!@#$"
            temp_password = "Jb!" + "".join(secrets.choice(alphabet) for _ in range(9))

        customer.set_password(temp_password)
        customer.save(update_fields=["password", "updated_at"])

        revoked_count = UserSession.objects.filter(user=customer, revoked_at__isnull=True).update(
            revoked_at=timezone.now()
        )
        record_audit_log(
            actor=request.user,
            action="CUSTOMER_PASSWORD_RESET",
            entity_type="User",
            entity_id=str(customer.id),
            after={"revoked_sessions": revoked_count, "must_change_on_next_login": True},
            request=request,
        )
        return api_success(
            {
                "reset": True,
                "customer_id": str(customer.id),
                "temporary_password": temp_password,
                "revoked_sessions": revoked_count,
                "must_change_on_next_login": True,
            }
        )


class AdminCustomerRevokeSessionsView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        customer = get_object_or_404(_build_customer_queryset(), id=pk)
        revoked_count = UserSession.objects.filter(user=customer, revoked_at__isnull=True).update(
            revoked_at=timezone.now()
        )
        record_audit_log(
            actor=request.user,
            action="CUSTOMER_SESSIONS_REVOKED",
            entity_type="User",
            entity_id=str(customer.id),
            after={"revoked_count": revoked_count},
            request=request,
        )
        return api_success({"revoked_count": revoked_count})


class AdminRevealUserPhoneView(APIView):
    """Audited explicit phone reveal for authorized staff (requires `customers.view_phone` or Platform Owner)."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        from rest_framework.exceptions import PermissionDenied

        from apps.accounts.rbac import user_has_permission
        from apps.accounts.staff_views import _guard_platform_owner_target

        target = get_object_or_404(User.objects.all(), id=pk)
        _guard_platform_owner_target(request, target, attempted_action="REVEAL_PHONE")
        if not (
            getattr(request.user, "is_platform_owner", False)
            or getattr(request.user, "is_superuser", False)
            or user_has_permission(request.user, "customers.view_phone")
        ):
            raise PermissionDenied("لا تملك صلاحية كشف أرقام الهواتف الكاملة (customers.view_phone).")

        record_audit_log(
            actor=request.user,
            action="PHONE_REVEALED",
            entity_type="User",
            entity_id=str(target.id),
            after={"revealed": True, "target_roles": sorted(target.role_codes)},
            request=request,
        )
        return api_success({"user_id": str(target.id), "phone": target.phone})


class AdminRiderDetailView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request, pk):
        profile = get_object_or_404(_build_rider_queryset(), id=pk)
        base = AdminRiderListSerializer(profile, context={"request": request}).data

        docs = RiderDocument.objects.filter(rider=profile).select_related("rider__user", "reviewed_by")
        recent_orders = [
            {
                "id": str(o.id),
                "order_number": o.order_number,
                "order_type": o.order_type,
                "status": o.status,
                "customer_name": o.customer.full_name or o.customer.phone,
                "store_name": o.branch.store.name_ar if o.branch and o.branch.store else None,
                "delivery_fee_iqd": int(o.delivery_fee_iqd or 0),
                "total_iqd": int(o.total_iqd or 0),
                "created_at": o.created_at,
            }
            for o in Order.objects.filter(rider=profile)
            .select_related("customer", "branch__store")
            .order_by("-created_at")[:25]
        ]

        wallet = Wallet.objects.filter(
            owner_user=profile.user, wallet_type=Wallet.WalletType.RIDER
        ).first()
        ledger = []
        if wallet:
            ledger = [
                {
                    "id": str(e.id),
                    "entry_type": e.entry_type,
                    "amount_iqd": int(e.amount_iqd),
                    "balance_after_iqd": int(e.balance_after_iqd),
                    "description": e.description,
                    "created_at": e.created_at,
                }
                for e in wallet.ledger_entries.all()[:20]
            ]

        sessions = UserSessionSerializer(
            profile.user.sessions.all().order_by("-created_at")[:15], many=True
        ).data

        notifications = [
            {
                "id": str(n.id),
                "channel": n.channel,
                "event_type": n.event_type,
                "title_ar": n.title_ar,
                "body_ar": n.body_ar,
                "status": n.status,
                "created_at": n.created_at,
            }
            for n in Notification.objects.filter(user=profile.user).order_by("-created_at")[:15]
        ]

        return api_success(
            {
                **base,
                "documents": RiderDocumentSerializer(docs, many=True).data,
                "recent_orders": recent_orders,
                "wallet": {
                    "id": str(wallet.id) if wallet else None,
                    "available_balance_iqd": int(wallet.available_balance_iqd) if wallet else 0,
                    "held_balance_iqd": int(wallet.held_balance_iqd) if wallet else 0,
                    "recent_ledger": ledger,
                },
                "sessions": sessions,
                "notifications": notifications,
            }
        )

    def patch(self, request, pk):
        profile = get_object_or_404(_build_rider_queryset(), id=pk)
        user = profile.user
        serializer = AdminRiderWriteSerializer(instance=profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        before = {
            "full_name": user.full_name,
            "phone": user.phone,
            "email": user.email,
            "is_active": user.is_active,
            "status": profile.status,
            "vehicle_type": profile.vehicle_type,
            "plate_number": profile.plate_number,
            "city_name": profile.city_name,
            "working_areas": profile.working_areas,
            "national_id_number": profile.national_id_number,
        }

        with transaction.atomic():
            user_fields = ["updated_at"]
            for f in ("full_name", "phone", "email", "is_active"):
                if f in data:
                    setattr(user, f, data[f])
                    user_fields.append(f)

            prof_fields = ["updated_at"]
            for f in (
                "vehicle_type",
                "plate_number",
                "city_name",
                "working_areas",
                "working_zone_ids",
                "national_id_number",
                "admin_notes",
                "status",
                "rejection_reason",
                "is_online",
            ):
                if f in data:
                    setattr(profile, f, data[f])
                    prof_fields.append(f)

            if "working_zone_ids" in data:
                from apps.dispatch.pricing_zones import get_dispatch_zones
                zmap = {str(z.get("id")): str(z.get("name_ar") or z.get("id")) for z in get_dispatch_zones()}
                profile.working_areas = [zmap.get(str(zid), str(zid)) for zid in data["working_zone_ids"]]
                if "working_areas" not in prof_fields:
                    prof_fields.append("working_areas")

            if data.get("status") == RiderProfile.Status.SUSPENDED or data.get("is_active") is False:
                profile.is_online = False
                if "is_online" not in prof_fields:
                    prof_fields.append("is_online")
                user.is_active = False
                if "is_active" not in user_fields:
                    user_fields.append("is_active")
                UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )
            elif data.get("status") == RiderProfile.Status.ACTIVE and "is_active" not in data:
                user.is_active = True
                if "is_active" not in user_fields:
                    user_fields.append("is_active")

            if len(user_fields) > 1:
                user.save(update_fields=user_fields)
            if len(prof_fields) > 1:
                profile.save(update_fields=prof_fields)

            record_audit_log(
                actor=request.user,
                action="RIDER_UPDATED",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                before=before,
                after={
                    "full_name": user.full_name,
                    "phone": user.phone,
                    "is_active": user.is_active,
                    "status": profile.status,
                    "vehicle_type": profile.vehicle_type,
                    "plate_number": profile.plate_number,
                    "city_name": profile.city_name,
                },
                request=request,
            )

        fresh = _build_rider_queryset().get(pk=profile.pk)
        return api_success(AdminRiderListSerializer(fresh).data)

    def delete(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        user = profile.user
        if user.id == request.user.id or user.is_superuser or user.is_platform_admin:
            raise ValidationError({"rider": "لا يمكن حذف حساب إداري."})

        before = {
            "rider_id": str(profile.id),
            "phone": user.phone,
            "full_name": user.full_name,
            "status": profile.status,
        }
        has_history = (
            Order.objects.filter(rider=profile).exists()
            or WalletLedger.objects.filter(wallet__owner_user=user).exists()
            or Settlement.objects.filter(wallet__owner_user=user).exists()
        )
        has_other_roles = user.user_roles.exclude(role__code=RoleCode.RIDER).exists()

        with transaction.atomic():
            rider_id_str = str(profile.id)
            if not has_history:
                if not has_other_roles:
                    user.delete()
                else:
                    UserRole.objects.filter(user=user, role__code=RoleCode.RIDER).delete()
                    profile.delete()
                mode = "hard_delete"
                message = "تم حذف المندوب نهائياً مع كافة بياناته."
            else:
                profile.status = RiderProfile.Status.SUSPENDED
                profile.is_online = False
                profile.rejection_reason = "حساب موقوف ومؤرشف — تم الحذف الإداري مع الاحتفاظ بسجل الطلبات والقيود المالية."
                profile.save(update_fields=["status", "is_online", "rejection_reason", "updated_at"])
                UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )
                if not has_other_roles:
                    user.is_active = False
                    user.save(update_fields=["is_active", "updated_at"])
                mode = "soft_suspended"
                message = "نظراً لوجود طلبات أو قيود مالية مرتبطة بالمندوب، تم إيقاف حسابه وأرشفته مع الحفاظ على المستندات والسجل المالي."

            record_audit_log(
                actor=request.user,
                action="RIDER_DELETED",
                entity_type="RiderProfile",
                entity_id=rider_id_str,
                before=before,
                after={"mode": mode},
                request=request,
            )

        return api_success({"deleted": True, "mode": mode, "message": message})


class AdminRiderResetPasswordView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        serializer = AdminRiderPasswordResetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_password = serializer.validated_data["new_password"]
        revoke = serializer.validated_data.get("revoke_sessions", True)

        try:
            validate_password(new_password, user=profile.user)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": " ".join(exc.messages)})

        revoked_count = 0
        with transaction.atomic():
            profile.user.set_password(new_password)
            profile.user.save(update_fields=["password", "updated_at"])
            if revoke:
                revoked_count = UserSession.objects.filter(
                    user=profile.user, revoked_at__isnull=True
                ).update(revoked_at=timezone.now())

            record_audit_log(
                actor=request.user,
                action="RIDER_PASSWORD_CHANGED",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                after={"revoked_sessions": revoked_count},
                request=request,
            )
        return api_success(
            {
                "updated": True,
                "revoked_sessions": revoked_count,
                "message": "تم تحديث كلمة مرور المندوب بنجاح.",
            }
        )


class AdminRiderToggleAccountView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        user = profile.user
        before = {"is_active": user.is_active, "status": profile.status}

        with transaction.atomic():
            new_active = not user.is_active
            user.is_active = new_active
            user.save(update_fields=["is_active", "updated_at"])

            if not new_active:
                profile.is_online = False
                profile.status = RiderProfile.Status.SUSPENDED
                if not profile.rejection_reason:
                    profile.rejection_reason = "تم إيقاف الحساب من قبل الإدارة."
                profile.save(update_fields=["is_online", "status", "rejection_reason", "updated_at"])
                UserSession.objects.filter(user=user, revoked_at__isnull=True).update(
                    revoked_at=timezone.now()
                )
            elif profile.status == RiderProfile.Status.SUSPENDED:
                profile.status = RiderProfile.Status.ACTIVE
                profile.rejection_reason = ""
                profile.save(update_fields=["status", "rejection_reason", "updated_at"])

            record_audit_log(
                actor=request.user,
                action="RIDER_ACCOUNT_TOGGLED",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                before=before,
                after={"is_active": user.is_active, "status": profile.status},
                request=request,
            )

        fresh = _build_rider_queryset().get(pk=profile.pk)
        return api_success(AdminRiderListSerializer(fresh).data)


class AdminRiderWalletAdjustView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        serializer = AdminCustomerWalletAdjustSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        wallet = get_or_create_wallet(wallet_type=Wallet.WalletType.RIDER, owner_user=profile.user)
        raw_idem = str(
            request.headers.get("Idempotency-Key")
            or request.data.get("idempotency_key")
            or ""
        ).strip()
        if not raw_idem:
            raise ValidationError({"idempotency_key": "مفتاح منع التكرار Idempotency-Key مطلوب للعمليات المالية."})
        idem_key = f"admin-rider-adj:{profile.id}:{raw_idem[:90]}"
        entry, created = post_ledger_entry(
            wallet_id=wallet.id,
            entry_type=data["entry_type"],
            amount_iqd=data["amount_iqd"],
            reference_type="AdminRiderAdjustment",
            reference_id=str(profile.id),
            idempotency_key=idem_key,
            description=data["description"],
            actor=request.user,
        )
        wallet.refresh_from_db()

        if created:
            record_audit_log(
                actor=request.user,
                action="RIDER_WALLET_ADJUSTED",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                after={
                    "wallet_id": str(wallet.id),
                    "entry_type": data["entry_type"],
                    "amount_iqd": data["amount_iqd"],
                    "balance_after_iqd": wallet.available_balance_iqd,
                },
                request=request,
            )
        return api_success(
            {
                "wallet_id": str(wallet.id),
                "available_balance_iqd": int(wallet.available_balance_iqd),
                "entry": {
                    "id": str(entry.id),
                    "entry_type": entry.entry_type,
                    "amount_iqd": int(entry.amount_iqd),
                    "balance_after_iqd": int(entry.balance_after_iqd),
                    "description": entry.description,
                    "created_at": entry.created_at,
                },
            }
        )


class AdminRiderNotifyView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        serializer = AdminCustomerNotifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        notif, _ = send_notification(
            user=profile.user,
            channel=data["channel"],
            event_type="ADMIN_DIRECT",
            dedup_key=f"admin-rider-direct:{uuid.uuid4().hex}",
            title_ar=data["title_ar"],
            body_ar=data["body_ar"],
        )
        record_audit_log(
            actor=request.user,
            action="RIDER_NOTIFICATION_SENT",
            entity_type="RiderProfile",
            entity_id=str(profile.id),
            after={"channel": data["channel"], "title_ar": data["title_ar"]},
            request=request,
        )
        return api_success(
            {
                "id": str(notif.id),
                "channel": notif.channel,
                "event_type": notif.event_type,
                "title_ar": notif.title_ar,
                "body_ar": notif.body_ar,
                "status": notif.status,
                "created_at": notif.created_at,
            },
            status_code=status.HTTP_201_CREATED,
        )


class AdminRiderRevokeSessionsView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        revoked_count = UserSession.objects.filter(
            user=profile.user, revoked_at__isnull=True
        ).update(revoked_at=timezone.now())
        record_audit_log(
            actor=request.user,
            action="RIDER_SESSIONS_REVOKED",
            entity_type="RiderProfile",
            entity_id=str(profile.id),
            after={"revoked_count": revoked_count},
            request=request,
        )
        return api_success({"revoked_count": revoked_count})


class AdminRiderApproveAllDocumentsView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        now = timezone.now()
        with transaction.atomic():
            approved_count = RiderDocument.objects.filter(
                rider=profile, status=RiderDocument.Status.PENDING
            ).update(
                status=RiderDocument.Status.APPROVED,
                reviewed_by=request.user,
                reviewed_at=now,
                is_archived=True,
                updated_at=now,
            )
            profile.status = RiderProfile.Status.ACTIVE
            profile.rejection_reason = ""
            profile.save(update_fields=["status", "rejection_reason", "updated_at"])
            if not profile.user.is_active:
                profile.user.is_active = True
                profile.user.save(update_fields=["is_active", "updated_at"])

            record_audit_log(
                actor=request.user,
                action="RIDER_ALL_DOCS_APPROVED_AND_ACTIVATED",
                entity_type="RiderProfile",
                entity_id=str(profile.id),
                after={"approved_docs": approved_count, "status": profile.status},
                request=request,
            )

        fresh = _build_rider_queryset().get(pk=profile.pk)
        docs = RiderDocument.objects.filter(rider=profile).select_related("rider__user", "reviewed_by")
        return api_success(
            {
                "rider": AdminRiderListSerializer(fresh).data,
                "documents": RiderDocumentSerializer(docs, many=True).data,
                "approved_count": approved_count,
            }
        )


class RiderDocumentSelfListCreateView(APIView):
    """Rider-facing endpoint (mobile app): upload onboarding docs into permanent archive."""

    permission_classes = [IsAuthenticated, IsRider]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        ensure_role_profile(request.user, RoleCode.RIDER)
        profile = request.user.rider_profile
        docs = RiderDocument.objects.filter(rider=profile).select_related("rider__user", "reviewed_by")
        return api_success(RiderDocumentSerializer(docs, many=True).data)

    def post(self, request):
        ensure_role_profile(request.user, RoleCode.RIDER)
        profile = request.user.rider_profile
        serializer = RiderDocumentUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        with transaction.atomic():
            doc = RiderDocument.objects.create(
                rider=profile,
                doc_type=data["doc_type"],
                title=data.get("title") or dict(RiderDocument.DocumentType.choices).get(data["doc_type"], ""),
                file=data.get("file"),
                external_url=(data.get("external_url") or "").strip(),
                document_number=(data.get("document_number") or "").strip(),
                expires_at=data.get("expires_at"),
                status=RiderDocument.Status.PENDING,
                uploaded_by_app=True,
                is_archived=True,
            )
            if profile.status == RiderProfile.Status.NEW:
                profile.status = RiderProfile.Status.PENDING_REVIEW
                profile.save(update_fields=["status", "updated_at"])

        return api_success(
            RiderDocumentSerializer(doc).data, status_code=status.HTTP_201_CREATED
        )


class AdminRiderDocumentArchiveView(APIView):
    """Admin Document Archive: browse, filter & upload permanent KYC documents for riders."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        qs = RiderDocument.objects.select_related("rider__user", "reviewed_by").all()

        rider_id = (request.query_params.get("rider_id") or "").strip()
        if rider_id:
            qs = qs.filter(rider_id=rider_id)

        doc_type = (request.query_params.get("doc_type") or "").strip()
        if doc_type:
            qs = qs.filter(doc_type=doc_type)

        doc_status = (request.query_params.get("status") or "").strip()
        if doc_status:
            qs = qs.filter(status=doc_status)

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(rider__user__full_name__icontains=search)
                | Q(rider__user__phone__icontains=search)
                | Q(rider__plate_number__icontains=search)
                | Q(rider__national_id_number__icontains=search)
                | Q(document_number__icontains=search)
                | Q(title__icontains=search)
            )

        all_docs = RiderDocument.objects.all()
        return api_success(
            {
                "documents": RiderDocumentSerializer(qs[:300], many=True).data,
                "required_types": [
                    {"code": code, "label_ar": label}
                    for code, label in RiderDocument.DocumentType.choices
                    if code != RiderDocument.DocumentType.OTHER
                ],
                "all_types": [
                    {"code": code, "label_ar": label}
                    for code, label in RiderDocument.DocumentType.choices
                ],
                "summary": {
                    "total": all_docs.count(),
                    "pending": all_docs.filter(status=RiderDocument.Status.PENDING).count(),
                    "approved": all_docs.filter(status=RiderDocument.Status.APPROVED).count(),
                    "rejected": all_docs.filter(status=RiderDocument.Status.REJECTED).count(),
                },
            }
        )

    def post(self, request):
        uploaded_files = list(request.FILES.getlist("files"))
        if not uploaded_files and "file" in request.FILES:
            uploaded_files = [request.FILES["file"]]

        serializer = RiderDocumentUploadSerializer(
            data=request.data, context={"has_files": bool(uploaded_files)}
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        rider_id = data.get("rider_id")
        if not rider_id:
            raise ValidationError({"rider_id": "يرجى تحديد المندوب."})
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=rider_id)

        doc_type = data.get("doc_type") or RiderDocument.DocumentType.OTHER
        doc_status = data.get("status") or RiderDocument.Status.APPROVED
        reviewed_by = request.user if doc_status != RiderDocument.Status.PENDING else None
        reviewed_at = timezone.now() if doc_status != RiderDocument.Status.PENDING else None
        doc_num = (data.get("document_number") or "").strip()
        residence_title = (data.get("title") or "").strip() or dict(
            RiderDocument.DocumentType.choices
        ).get(doc_type, "")
        ext_url = (data.get("external_url") or "").strip()

        created_docs: list[RiderDocument] = []
        with transaction.atomic():
            if doc_num and not profile.national_id_number:
                profile.national_id_number = doc_num
                profile.save(update_fields=["national_id_number", "updated_at"])

            if uploaded_files:
                for f in uploaded_files:
                    created_docs.append(
                        RiderDocument.objects.create(
                            rider=profile,
                            doc_type=doc_type,
                            title=residence_title,
                            file=f,
                            external_url=ext_url,
                            document_number=doc_num,
                            expires_at=data.get("expires_at"),
                            status=doc_status,
                            review_note=(data.get("review_note") or "").strip(),
                            reviewed_by=reviewed_by,
                            reviewed_at=reviewed_at,
                            uploaded_by_app=False,
                            is_archived=True,
                        )
                    )
            else:
                created_docs.append(
                    RiderDocument.objects.create(
                        rider=profile,
                        doc_type=doc_type,
                        title=residence_title,
                        file=data.get("file"),
                        external_url=ext_url,
                        document_number=doc_num,
                        expires_at=data.get("expires_at"),
                        status=doc_status,
                        review_note=(data.get("review_note") or "").strip(),
                        reviewed_by=reviewed_by,
                        reviewed_at=reviewed_at,
                        uploaded_by_app=False,
                        is_archived=True,
                    )
                )

            record_audit_log(
                actor=request.user,
                action="RIDER_DOCUMENT_ARCHIVED_BY_ADMIN",
                entity_type="RiderDocument",
                entity_id=str(created_docs[0].id),
                after={
                    "rider_id": str(profile.id),
                    "doc_type": doc_type,
                    "status": doc_status,
                    "count": len(created_docs),
                },
                request=request,
            )

        serialized = RiderDocumentSerializer(created_docs, many=True).data
        return api_success(
            {
                **serialized[0],
                "documents": serialized,
                "count": len(serialized),
            },
            status_code=status.HTTP_201_CREATED,
        )


class AdminRiderDocumentDetailView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, doc_id):
        doc = get_object_or_404(
            RiderDocument.objects.select_related("rider__user", "reviewed_by"), id=doc_id
        )
        serializer = AdminRiderDocumentReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        before = {"status": doc.status, "review_note": doc.review_note}

        update_fields = ["updated_at"]
        for field in ("status", "review_note", "title", "doc_type", "document_number", "expires_at", "external_url"):
            if field in data:
                setattr(doc, field, data[field])
                update_fields.append(field)
        if data.get("file") is not None:
            doc.file = data["file"]
            update_fields.append("file")
        if "status" in data:
            doc.reviewed_by = request.user
            doc.reviewed_at = timezone.now()
            update_fields.extend(["reviewed_by", "reviewed_at"])

        doc.save(update_fields=update_fields)
        record_audit_log(
            actor=request.user,
            action="RIDER_DOCUMENT_UPDATED",
            entity_type="RiderDocument",
            entity_id=str(doc.id),
            before=before,
            after={"status": doc.status, "review_note": doc.review_note},
            request=request,
        )
        return api_success(RiderDocumentSerializer(doc).data)

    def delete(self, request, doc_id):
        doc = get_object_or_404(RiderDocument, id=doc_id)
        doc_id_str = str(doc.id)
        rider_id_str = str(doc.rider_id)
        doc_type = doc.doc_type
        if doc.file:
            doc.file.delete(save=False)
        doc.delete()
        record_audit_log(
            actor=request.user,
            action="RIDER_DOCUMENT_DELETED",
            entity_type="RiderDocument",
            entity_id=doc_id_str,
            after={"rider_id": rider_id_str, "doc_type": doc_type},
            request=request,
        )
        return api_success({"deleted": True, "id": doc_id_str})


DEFAULT_RIDER_VEHICLE_TYPES = [
    {"code": "MOTORCYCLE", "label_ar": "دراجة نارية"},
    {"code": "CAR", "label_ar": "سيارة"},
    {"code": "BICYCLE", "label_ar": "دراجة هوائية"},
    {"code": "VAN", "label_ar": "فان"},
]


class AdminRiderVehicleTypesView(APIView):
    """Manage dynamic rider vehicle types stored in SystemSetting."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def _get_items(self) -> list[dict]:
        setting = SystemSetting.objects.filter(key="rider_vehicle_types").first()
        val = setting.value_json if setting and isinstance(setting.value_json, dict) else {}
        items = val.get("items")
        if isinstance(items, list) and items:
            return items
        return list(DEFAULT_RIDER_VEHICLE_TYPES)

    def get(self, request):
        return api_success(self._get_items())

    def put(self, request):
        raw_items = request.data.get("items")
        if not isinstance(raw_items, list) or not raw_items:
            raise ValidationError({"items": "يرجى توفير قائمة تحتوي على نوع مركبة واحد على الأقل."})

        cleaned: list[dict] = []
        seen_codes: set[str] = set()
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            label_ar = str(item.get("label_ar") or "").strip()
            if not label_ar:
                raise ValidationError({"items": "اسم نوع المركبة لا يمكن أن يكون فارغاً."})
            code = str(item.get("code") or "").strip().upper()
            if not code:
                code = f"VT_{uuid.uuid4().hex[:6].upper()}"
            while code in seen_codes:
                code = f"VT_{uuid.uuid4().hex[:6].upper()}"
            seen_codes.add(code)
            cleaned.append({"code": code, "label_ar": label_ar})

        if not cleaned:
            raise ValidationError({"items": "قائمة أنواع المركبات غير صالحة."})

        setting, _ = SystemSetting.objects.get_or_create(
            key="rider_vehicle_types",
            defaults={
                "is_public": True,
                "description": "أنواع مركبات المندوبين المخصصة في لوحة الإدارة",
            },
        )
        setting.value_json = {"items": cleaned}
        setting.save(update_fields=["value_json", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="RIDER_VEHICLE_TYPES_UPDATED",
            entity_type="SystemSetting",
            entity_id="rider_vehicle_types",
            after={"items": cleaned},
            request=request,
        )
        return api_success(cleaned)


class AdminRiderAvatarView(APIView):
    """Upload or remove personal profile photo for a rider."""

    permission_classes = [IsAuthenticated, IsPlatformAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        avatar_file = request.FILES.get("avatar") or request.FILES.get("file")
        if not avatar_file:
            raise ValidationError({"avatar": "يرجى اختيار الصورة الشخصية أولاً."})

        if profile.avatar:
            profile.avatar.delete(save=False)
        profile.avatar = avatar_file
        profile.save(update_fields=["avatar", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="RIDER_AVATAR_UPDATED",
            entity_type="RiderProfile",
            entity_id=str(profile.id),
            after={"has_avatar": True},
            request=request,
        )
        fresh = _build_rider_queryset().get(pk=profile.pk)
        return api_success(AdminRiderListSerializer(fresh).data)

    def delete(self, request, pk):
        profile = get_object_or_404(RiderProfile.objects.select_related("user"), id=pk)
        if profile.avatar:
            profile.avatar.delete(save=False)
            profile.avatar = None
            profile.save(update_fields=["avatar", "updated_at"])

        record_audit_log(
            actor=request.user,
            action="RIDER_AVATAR_REMOVED",
            entity_type="RiderProfile",
            entity_id=str(profile.id),
            after={"has_avatar": False},
            request=request,
        )
        fresh = _build_rider_queryset().get(pk=profile.pk)
        return api_success(AdminRiderListSerializer(fresh).data)
