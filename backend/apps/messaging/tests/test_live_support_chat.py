"""Tests for Integrated Live Support Chat (Customer, Rider, Restaurant, Supermarket, Market & Admin)."""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.accounts.models import MerchantProfile, RoleCode, User
from apps.accounts.services import ensure_role, ensure_role_profile, issue_session_tokens
from apps.merchants.models import MerchantStore
from apps.notifications.models import Notification
from apps.support.models import SupportTicket


def _client(user: User) -> APIClient:
    tokens = issue_session_tokens(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    return c


@pytest.mark.django_db
def test_live_chat_multi_participant_detection_isolation_notes_attachments_and_ticket_escalation(
    settings, tmp_path
):
    settings.MEDIA_ROOT = str(tmp_path / "media")

    admin = User.objects.create_user(phone="+9647705200001", full_name="مشرف الدعم", is_superuser=True)
    admin.user_roles.create(role=ensure_role(RoleCode.ADMIN_SUPER))

    cust_a = User.objects.create_user(phone="+9647705200002", full_name="عميل أ")
    ensure_role_profile(cust_a, RoleCode.CUSTOMER)

    cust_b = User.objects.create_user(phone="+9647705200003", full_name="عميل ب")
    ensure_role_profile(cust_b, RoleCode.CUSTOMER)

    rider = User.objects.create_user(phone="+9647705200004", full_name="مندوب علي")
    ensure_role_profile(rider, RoleCode.RIDER)

    rest_owner = User.objects.create_user(phone="+9647705200005", full_name="صاحب مطعم")
    ensure_role_profile(rest_owner, RoleCode.MERCHANT_OWNER)
    rest_prof = MerchantProfile.objects.get(user=rest_owner)
    rest_store = MerchantStore.objects.create(
        merchant=rest_prof,
        store_type=MerchantStore.StoreType.RESTAURANT,
        name_ar="مطعم النخيل",
    )

    sup_owner = User.objects.create_user(phone="+9647705200006", full_name="صاحب سوبر ماركت")
    ensure_role_profile(sup_owner, RoleCode.MERCHANT_OWNER)
    sup_prof = MerchantProfile.objects.get(user=sup_owner)
    sup_store = MerchantStore.objects.create(
        merchant=sup_prof,
        store_type=MerchantStore.StoreType.SUPERMARKET,
        name_ar="سوبر ماركت الرافدين",
    )

    mkt_owner = User.objects.create_user(phone="+9647705200007", full_name="صاحب سوق")
    ensure_role_profile(mkt_owner, RoleCode.MERCHANT_OWNER)
    mkt_prof = MerchantProfile.objects.get(user=mkt_owner)
    mkt_store = MerchantStore.objects.create(
        merchant=mkt_prof,
        store_type=MerchantStore.StoreType.MARKET,
        name_ar="سوق بغداد المركزي",
    )

    a_client = _client(admin)
    ca_client = _client(cust_a)
    cb_client = _client(cust_b)
    r_client = _client(rider)
    rest_client = _client(rest_owner)
    sup_client = _client(sup_owner)
    mkt_client = _client(mkt_owner)

    # 1. Start chats from Customer, Rider, Restaurant, Supermarket, Market
    t_cust = ca_client.post(
        "/api/v1/messaging/live-chat/my-threads/",
        {"subject": "تأخر طلب", "initial_message": "مرحباً، أين طلبي؟"},
        format="json",
    )
    assert t_cust.status_code == 201
    t_cust_data = t_cust.json()["data"]["thread"]
    assert t_cust_data["participant_type"] == "CUSTOMER"
    assert t_cust_data["unread_admin_count"] == 1

    t_rider = r_client.post(
        "/api/v1/messaging/live-chat/my-threads/",
        {"initial_message": "أواجه مشكلة في العنوان"},
        format="json",
    )
    assert t_rider.status_code == 201
    assert t_rider.json()["data"]["thread"]["participant_type"] == "RIDER"

    t_rest = rest_client.post(
        "/api/v1/messaging/live-chat/my-threads/",
        {"initial_message": "نريد تعديل ساعات العمل"},
        format="json",
    )
    assert t_rest.status_code == 201
    t_rest_data = t_rest.json()["data"]["thread"]
    assert t_rest_data["participant_type"] == "RESTAURANT"
    assert t_rest_data["store_id"] == str(rest_store.id)

    t_sup = sup_client.post(
        "/api/v1/messaging/live-chat/my-threads/",
        {"initial_message": "تحديث مخزون السوبر ماركت"},
        format="json",
    )
    assert t_sup.status_code == 201
    assert t_sup.json()["data"]["thread"]["participant_type"] == "SUPERMARKET"
    assert t_sup.json()["data"]["thread"]["store_id"] == str(sup_store.id)

    t_mkt = mkt_client.post(
        "/api/v1/messaging/live-chat/my-threads/",
        {"initial_message": "استفسار من السوق"},
        format="json",
    )
    assert t_mkt.status_code == 201
    assert t_mkt.json()["data"]["thread"]["participant_type"] == "MARKET"
    assert t_mkt.json()["data"]["thread"]["store_id"] == str(mkt_store.id)

    rest_tid = t_rest_data["id"]
    cust_tid = t_cust_data["id"]

    # 2. Strict participant isolation
    assert cb_client.get(f"/api/v1/messaging/live-chat/threads/{cust_tid}/messages/").status_code == 403
    assert (
        cb_client.post(
            f"/api/v1/messaging/live-chat/threads/{cust_tid}/messages/",
            {"body": "اختراق"},
            format="json",
        ).status_code
        == 403
    )

    # 3. Admin summary + filters (non-admin denied)
    assert ca_client.get("/api/v1/messaging/live-chat/admin/summary/").status_code == 403
    sum_res = a_client.get("/api/v1/messaging/live-chat/admin/summary/")
    assert sum_res.status_code == 200
    assert sum_res.json()["data"]["total_unread_messages"] >= 5

    stores_only = a_client.get("/api/v1/messaging/live-chat/admin/threads/?participant_type=STORES_ALL")
    assert stores_only.status_code == 200
    assert len(stores_only.json()["data"]) == 3

    # 4. Internal staff note is hidden from Restaurant, public reply notifies & increments unread_user_count
    note_res = a_client.post(
        f"/api/v1/messaging/live-chat/threads/{rest_tid}/messages/",
        {"body": "ملاحظة داخلية للمشرفين", "is_internal_note": True},
        format="json",
    )
    assert note_res.status_code == 201
    assert note_res.json()["data"]["message"]["is_internal_note"] is True
    assert note_res.json()["data"]["thread"]["unread_user_count"] == 0

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    pub_reply = a_client.post(
        f"/api/v1/messaging/live-chat/threads/{rest_tid}/messages/",
        {
            "body": "تم تحديث ساعات العمل لمطعمكم بنجاح",
            "attachment": SimpleUploadedFile("proof.png", png_bytes, content_type="image/png"),
            "client_msg_id": "reply-1",
        },
        format="multipart",
    )
    assert pub_reply.status_code == 201
    assert pub_reply.json()["data"]["thread"]["unread_user_count"] == 1
    assert Notification.objects.filter(user=rest_owner, event_type="LIVE_CHAT_REPLY").exists()

    # Idempotency check
    dup = a_client.post(
        f"/api/v1/messaging/live-chat/threads/{rest_tid}/messages/",
        {"body": "تم تحديث ساعات العمل لمطعمكم بنجاح", "client_msg_id": "reply-1"},
        format="json",
    )
    assert dup.status_code == 200

    # Restaurant reads thread: internal note hidden, unread_user_count resets to 0
    rest_view = rest_client.get(f"/api/v1/messaging/live-chat/threads/{rest_tid}/messages/")
    assert rest_view.status_code == 200
    bodies = [m["body"] for m in rest_view.json()["data"]["messages"]]
    assert "ملاحظة داخلية للمشرفين" not in bodies
    assert "تم تحديث ساعات العمل لمطعمكم بنجاح" in bodies
    assert rest_view.json()["data"]["thread"]["unread_user_count"] == 0

    # 5. Admin detail context + PATCH status + escalate to SupportTicket + contacts directory
    detail_res = a_client.get(f"/api/v1/messaging/live-chat/admin/threads/{rest_tid}/")
    assert detail_res.status_code == 200
    d_data = detail_res.json()["data"]
    assert d_data["user_context"]["store"]["name_ar"] == "مطعم النخيل"

    patch_res = a_client.patch(
        f"/api/v1/messaging/live-chat/admin/threads/{rest_tid}/",
        {"status": "RESOLVED", "priority": "HIGH", "assigned_admin": "me"},
        format="json",
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["status"] == "RESOLVED"

    ticket_res = a_client.post(
        f"/api/v1/messaging/live-chat/admin/threads/{cust_tid}/convert-ticket/",
        {"subject": "تذكرة مصعدة من الدردشة"},
        format="json",
    )
    assert ticket_res.status_code == 201
    assert SupportTicket.objects.filter(id=ticket_res.json()["data"]["ticket_id"]).exists()

    contacts_res = a_client.get("/api/v1/messaging/live-chat/admin/contacts/?participant_type=STORES_ALL")
    assert contacts_res.status_code == 200
    assert len(contacts_res.json()["data"]) == 3

    proactive_res = a_client.post(
        "/api/v1/messaging/live-chat/admin/threads/start/",
        {"user_id": str(cust_b.id), "initial_message": "مرحباً، هذا تواصل من الدعم"},
        format="json",
    )
    assert proactive_res.status_code == 201

    # 6. Dynamic Live Chat Settings enforcement
    # Verify summary exposes chat_settings
    assert "chat_settings" in sum_res.json()["data"]

    # Welcome message was auto-created on cust_a's new thread
    cust_msgs = ca_client.get(f"/api/v1/messaging/live-chat/threads/{cust_tid}/messages/").json()["data"]["messages"]
    assert any(m["sender_side"] == "SYSTEM" for m in cust_msgs)

    # Restrict attachments to images only -> reject PDF
    a_client.put(
        "/api/v1/support/system/config/",
        {"live_chat": {"allow_images_only": True, "allow_customers": False}},
        format="json",
    )
    pdf_file = SimpleUploadedFile("doc.pdf", b"%PDF-1.4", content_type="application/pdf")
    rej_pdf = r_client.post(
        f"/api/v1/messaging/live-chat/threads/{t_rider.json()['data']['thread']['id']}/messages/",
        {"body": "ملف", "attachment": pdf_file},
        format="multipart",
    )
    assert rej_pdf.status_code == 400

    # Customer new chat rejected when allow_customers=False
    rej_cust = ca_client.post(
        "/api/v1/messaging/live-chat/my-threads/",
        {"reuse_open": False, "initial_message": "محاولة"},
        format="json",
    )
    assert rej_cust.status_code == 400

    # 7. Admin End Chat endpoint sends thank-you message, marks CLOSED & locks thread
    rider_tid = t_rider.json()["data"]["thread"]["id"]
    end_res = a_client.post(f"/api/v1/messaging/live-chat/admin/threads/{rider_tid}/end/", {}, format="json")
    assert end_res.status_code == 200
    assert end_res.json()["data"]["thread"]["status"] == "CLOSED"
    assert "شكراً لتواصلك معنا" in end_res.json()["data"]["closing_message"]["body"]
    after_end_user_post = r_client.post(
        f"/api/v1/messaging/live-chat/threads/{rider_tid}/messages/",
        {"body": "محاولة بعد الإغلاق"},
        format="json",
    )
    assert after_end_user_post.status_code == 400

    # 8. Voice notes (AUDIO): allowed even when allow_images_only=True, blocked when allow_voice_messages=False
    sup_tid = t_sup.json()["data"]["thread"]["id"]
    voice_ok = sup_client.post(
        f"/api/v1/messaging/live-chat/threads/{sup_tid}/messages/",
        {
            "attachment": SimpleUploadedFile("note.webm", b"OggS-fake-audio", content_type="audio/webm"),
            "duration_seconds": "14",
        },
        format="multipart",
    )
    assert voice_ok.status_code == 201
    v_msg = voice_ok.json()["data"]["message"]
    assert v_msg["message_type"] == "AUDIO"
    assert v_msg["attachment_duration_seconds"] == 14

    a_client.put(
        "/api/v1/support/system/config/",
        {"live_chat": {"allow_voice_messages": False, "max_voice_duration_sec": 60}},
        format="json",
    )
    voice_blocked = a_client.post(
        f"/api/v1/messaging/live-chat/threads/{sup_tid}/messages/",
        {
            "attachment": SimpleUploadedFile("note2.webm", b"OggS-fake-audio", content_type="audio/webm"),
            "duration_seconds": "8",
        },
        format="multipart",
    )
    assert voice_blocked.status_code == 400

    pub_cfg = APIClient().get("/api/v1/support/public/mobile-config/").json()["data"]
    assert pub_cfg["live_chat_public"]["allow_voice_messages"] is False
    assert pub_cfg["live_chat_public"]["max_voice_duration_sec"] == 60
