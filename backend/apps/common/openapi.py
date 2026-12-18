"""OpenAPI / drf-spectacular security scheme and standard error response hooks."""

from __future__ import annotations

from drf_spectacular.extensions import OpenApiAuthenticationExtension


class SessionBoundJWTAuthenticationScheme(OpenApiAuthenticationExtension):
    """Register SessionBoundJWTAuthentication as HTTP Bearer JWT in OpenAPI."""

    target_class = "apps.accounts.authentication.SessionBoundJWTAuthentication"
    name = "BearerAuth"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "JWT Bearer access token bound to an active UserSession.",
        }


DOCUMENTED_ERROR_PREFIXES = (
    "/api/v1/auth/",
    "/api/v1/accounts/",
    "/api/v1/orders/",
    "/api/v1/wallets/",
    "/api/v1/catalog/",
    "/api/v1/billing/",
    "/api/v1/regions/",
    "/api/v1/merchants/",
    "/api/v1/support/",
    "/api/v1/notifications/",
    "/api/v1/dispatch/",
    "/api/v1/analytics/",
    "/api/v1/messaging/",
)

HTTP_METHODS = {"get", "post", "put", "patch", "delete"}


SETTINGS_CONCURRENCY_PATHS = {
    "/api/v1/support/system/config/",
    "/api/v1/support/customer-app-config/",
}

PAGINATED_LIST_FILTERS: dict[str, list[str]] = {
    "/api/v1/orders/": ["status", "order_type", "payment_method"],
    "/api/v1/accounts/admin/customers/": ["is_active", "loyalty_tier", "ordering"],
    "/api/v1/accounts/admin/riders/": ["status", "is_online", "vehicle_type"],
    "/api/v1/merchants/admin/stores/": ["store_type", "city", "is_active", "is_featured"],
    "/api/v1/wallets/": ["wallet_type"],
    "/api/v1/wallets/topups/": ["status", "method", "channel_source"],
    "/api/v1/wallets/admin/ledger/": ["entry_type", "wallet_type"],
    "/api/v1/support/tickets/": ["status", "priority"],
    "/api/v1/support/complaints/": ["status", "against_type"],
    "/api/v1/support/disputes/": ["status"],
    "/api/v1/billing/commissions/": ["order", "rule"],
    "/api/v1/accounts/admin/audit-logs/": ["action", "entity_type", "entity_id"],
    "/api/v1/notifications/": ["status", "channel"],
    "/api/v1/notifications/items/": ["status", "channel"],
    "/api/v1/notifications/admin/campaigns/": ["channel", "audience_segment"],
    "/api/v1/notifications/admin/inbox/": ["category", "only_unread", "only_action_required", "sort"],
}


def _is_financial_mutation_path(path_str: str, method: str) -> bool:
    if method.lower() != "post":
        return False
    if path_str.startswith("/api/v1/wallets/"):
        return True
    if path_str in {
        "/api/v1/billing/admin/rider-deposits/",
        "/api/v1/billing/admin/merchant-payouts/",
        "/api/v1/billing/subscriptions/manual-activate/",
        "/api/v1/orders/",
    }:
        return True
    if path_str.endswith("/wallet-adjust/"):
        return True
    if "/complaints/" in path_str and path_str.endswith("/resolve/"):
        return True
    if "/disputes/" in path_str and path_str.endswith("/resolve/"):
        return True
    return False


def add_standard_error_responses(result: dict, generator, request, public: bool) -> dict:
    """Ensure BearerAuth securityScheme, 400/401/403/409 responses, expected_updated_at, and Idempotency-Key."""
    components = result.setdefault("components", {})
    security_schemes = components.setdefault("securitySchemes", {})
    security_schemes.setdefault(
        "BearerAuth",
        {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "JWT Bearer access token bound to an active UserSession.",
        },
    )

    schemas = components.setdefault("schemas", {})
    schemas.setdefault(
        "ApiSuccessEnvelope",
        {
            "type": "object",
            "properties": {
                "success": {"type": "boolean", "example": True},
                "data": {"type": "object", "additionalProperties": True},
            },
            "required": ["success", "data"],
        },
    )

    schemas.setdefault(
        "ApiErrorEnvelope",
        {
            "type": "object",
            "properties": {
                "success": {"type": "boolean", "example": False},
                "error": {
                    "type": "object",
                    "properties": {
                        "code": {"type": "string", "example": "VALIDATION_ERROR"},
                        "message": {"type": "string", "example": "حدث خطأ أثناء معالجة الطلب."},
                        "details": {"type": "object", "additionalProperties": True},
                    },
                    "required": ["code", "message", "details"],
                },
            },
            "required": ["success", "error"],
        },
    )

    schemas.setdefault(
        "PaginatedListResponse",
        {
            "type": "object",
            "properties": {
                "count": {"type": "integer", "example": 120},
                "next": {"type": "string", "format": "uri", "nullable": True},
                "previous": {"type": "string", "format": "uri", "nullable": True},
                "results": {"type": "array", "items": {"type": "object"}},
                "success": {"type": "boolean", "example": True},
                "data": {"type": "array", "items": {"type": "object"}},
                "meta": {
                    "type": "object",
                    "properties": {
                        "pagination": {
                            "type": "object",
                            "properties": {
                                "count": {"type": "integer"},
                                "next": {"type": "string", "format": "uri", "nullable": True},
                                "previous": {"type": "string", "format": "uri", "nullable": True},
                                "page": {"type": "integer"},
                                "page_size": {"type": "integer"},
                                "total_items": {"type": "integer"},
                                "total_pages": {"type": "integer"},
                            },
                            "required": ["count", "next", "previous", "page", "page_size", "total_items", "total_pages"],
                        }
                    },
                },
            },
            "required": ["count", "next", "previous", "results"],
        },
    )

    error_content = {
        "application/json": {
            "schema": {"$ref": "#/components/schemas/ApiErrorEnvelope"},
        }
    }

    idempotency_header_param = {
        "name": "Idempotency-Key",
        "in": "header",
        "required": True,
        "description": "Required unique client-generated key to guarantee idempotent execution of financial mutations and prevent duplicate ledger entries on retry.",
        "schema": {"type": "string", "maxLength": 140},
    }

    paths = result.get("paths", {})
    for path_str, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue

        # Document 400/401/403 on core API paths
        if path_str.startswith(DOCUMENTED_ERROR_PREFIXES):
            for method, operation in path_item.items():
                if method.lower() not in HTTP_METHODS or not isinstance(operation, dict):
                    continue
                responses = operation.setdefault("responses", {})
                responses.setdefault(
                    "400",
                    {
                        "description": "Bad Request / Validation Error",
                        "content": error_content,
                    },
                )
                responses.setdefault(
                    "401",
                    {
                        "description": "Unauthorized / Missing or Invalid Bearer Token",
                        "content": error_content,
                    },
                )
                responses.setdefault(
                    "403",
                    {
                        "description": "Forbidden / Insufficient Role or Permission",
                        "content": error_content,
                    },
                )
                if any(
                    tok in path_str
                    for tok in ("login", "/otp/", "/ai-assistant/", "/export/", "/webhook", "/location/")
                ):
                    responses.setdefault(
                        "429",
                        {
                            "description": "Too Many Requests / Rate limit exceeded",
                            "content": error_content,
                        },
                    )

        # Document expected_updated_at + 409 Conflict on settings PUT endpoints
        if path_str in SETTINGS_CONCURRENCY_PATHS and isinstance(path_item.get("put"), dict):
            put_op = path_item["put"]
            responses = put_op.setdefault("responses", {})
            responses.setdefault(
                "409",
                {
                    "description": "Conflict / Stale settings version (expected_updated_at mismatch)",
                    "content": error_content,
                },
            )
            req_body = put_op.setdefault(
                "requestBody",
                {
                    "required": True,
                    "content": {
                        "application/json": {
                            "schema": {"type": "object", "properties": {}},
                        }
                    },
                },
            )
            app_json = req_body.setdefault("content", {}).setdefault("application/json", {})
            body_schema = app_json.setdefault("schema", {"type": "object", "properties": {}})
            if isinstance(body_schema, dict) and body_schema.get("type") == "object":
                props = body_schema.setdefault("properties", {})
                props.setdefault(
                    "expected_updated_at",
                    {
                        "type": "string",
                        "format": "date-time",
                        "description": "Last known updated_at timestamp for optimistic concurrency control; returns 409 if stale.",
                    },
                )

        # Document pagination (page, page_size, search, filters) + unified paginated response schema
        if path_str in PAGINATED_LIST_FILTERS and isinstance(path_item.get("get"), dict):
            get_op = path_item["get"]
            params = get_op.setdefault("parameters", [])
            existing_query_names = {
                p.get("name") for p in params if isinstance(p, dict) and p.get("in") == "query"
            }
            standard_query_params = [
                {
                    "name": "page",
                    "in": "query",
                    "required": False,
                    "description": "1-based page number.",
                    "schema": {"type": "integer", "minimum": 1, "default": 1},
                },
                {
                    "name": "page_size",
                    "in": "query",
                    "required": False,
                    "description": "Number of items per page (max 100).",
                    "schema": {"type": "integer", "minimum": 1, "maximum": 100, "default": 20},
                },
                {
                    "name": "search",
                    "in": "query",
                    "required": False,
                    "description": "Server-side search term.",
                    "schema": {"type": "string"},
                },
            ]
            for flt in PAGINATED_LIST_FILTERS[path_str]:
                standard_query_params.append(
                    {
                        "name": flt,
                        "in": "query",
                        "required": False,
                        "description": f"Filter results by {flt}.",
                        "schema": {"type": "string"},
                    }
                )
            for qp in standard_query_params:
                if qp["name"] not in existing_query_names:
                    params.append(qp)
                    existing_query_names.add(qp["name"])

            responses = get_op.setdefault("responses", {})
            ok_resp = responses.setdefault("200", {"description": "Paginated list response"})
            ok_content = ok_resp.setdefault("content", {})
            ok_content.setdefault(
                "application/json",
                {"schema": {"$ref": "#/components/schemas/PaginatedListResponse"}},
            )

        # Strict requestBody schemas (additionalProperties: false) & 409 on atomic rider accept
        strict_contracts: dict[tuple[str, str], dict] = {
            ("/api/v1/support/public/customer-login/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["identifier", "password"],
                "properties": {
                    "identifier": {"type": "string", "maxLength": 160},
                    "password": {"type": "string", "minLength": 8, "maxLength": 128},
                },
            },
            ("/api/v1/merchants/portal/login/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["identifier", "password"],
                "properties": {
                    "identifier": {"type": "string", "maxLength": 160},
                    "password": {"type": "string", "minLength": 8, "maxLength": 128},
                },
            },
            ("/api/v1/auth/admin/login/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["identifier", "password"],
                "properties": {
                    "identifier": {"type": "string", "maxLength": 160},
                    "password": {"type": "string", "minLength": 8, "maxLength": 128},
                    "mfa_code": {"type": "string", "maxLength": 12},
                },
            },
            ("/api/v1/auth/otp/request/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["phone"],
                "properties": {
                    "phone": {"type": "string", "maxLength": 24},
                    "purpose": {"type": "string", "maxLength": 32},
                },
            },
            ("/api/v1/auth/otp/verify/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["phone", "code"],
                "properties": {
                    "phone": {"type": "string", "maxLength": 24},
                    "code": {"type": "string", "minLength": 4, "maxLength": 8},
                    "device_id": {"type": "string", "maxLength": 120},
                    "device_platform": {"type": "string", "maxLength": 32},
                },
            },
            ("/api/v1/merchants/portal/orders/{pk}/status/", "patch"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["status"],
                "properties": {
                    "status": {"type": "string", "enum": ["MERCHANT_ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "CANCELLED"]},
                    "prep_time_minutes": {"type": "integer", "minimum": 5, "maximum": 180},
                    "reason": {"type": "string", "maxLength": 255},
                },
            },
            ("/api/v1/merchants/portal/orders/{id}/status/", "patch"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["status"],
                "properties": {
                    "status": {"type": "string", "enum": ["MERCHANT_ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "CANCELLED"]},
                    "prep_time_minutes": {"type": "integer", "minimum": 5, "maximum": 180},
                    "reason": {"type": "string", "maxLength": 255},
                },
            },
            ("/api/v1/dispatch/orders/{order_id}/accept/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "properties": {},
            },
            ("/api/v1/dispatch/orders/{order_id}/reject/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["reason"],
                "properties": {"reason": {"type": "string", "minLength": 2, "maxLength": 255}},
            },
            ("/api/v1/dispatch/orders/{order_id}/contact/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["target"],
                "properties": {
                    "target": {"type": "string", "enum": ["MERCHANT", "CUSTOMER"]},
                    "message_type": {"type": "string", "enum": ["ARRIVED_PICKUP", "ARRIVED_DROPOFF", "WAITING", "CUSTOM"]},
                    "message": {"type": "string", "maxLength": 300},
                },
            },
            ("/api/v1/dispatch/orders/{order_id}/proof/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["proof_type"],
                "properties": {
                    "task_type": {"type": "string", "enum": ["PURCHASE", "PICKUP", "DROPOFF"]},
                    "address_text": {"type": "string", "maxLength": 255},
                    "proof_type": {"type": "string", "enum": ["OTP", "PHOTO", "SIGNATURE", "RECEIPT"]},
                    "otp_verified": {"type": "boolean"},
                    "file_url": {"type": "string", "format": "uri"},
                },
            },
            ("/api/v1/dispatch/rider/availability/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["is_online"],
                "properties": {"is_online": {"type": "boolean"}},
            },
            ("/api/v1/dispatch/riders/{rider_id}/location/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["lat", "lng"],
                "properties": {
                    "order": {"type": "string", "format": "uuid"},
                    "lat": {"type": "number"},
                    "lng": {"type": "number"},
                    "accuracy_m": {"type": "number"},
                    "heading_deg": {"type": "number", "minimum": 0, "maximum": 360},
                    "speed_kmh": {"type": "number", "minimum": 0},
                    "recorded_at": {"type": "string", "format": "date-time"},
                },
            },
            ("/api/v1/dispatch/route/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["origin_lat", "origin_lng", "dest_lat", "dest_lng"],
                "properties": {
                    "origin_lat": {"type": "number", "minimum": -90, "maximum": 90},
                    "origin_lng": {"type": "number", "minimum": -180, "maximum": 180},
                    "dest_lat": {"type": "number", "minimum": -90, "maximum": 90},
                    "dest_lng": {"type": "number", "minimum": -180, "maximum": 180},
                },
            },
            ("/api/v1/notifications/devices/register/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["token", "role", "platform"],
                "properties": {
                    "token": {"type": "string", "minLength": 12, "maxLength": 512},
                    "role": {"type": "string", "enum": ["CUSTOMER", "MERCHANT", "RIDER", "ADMIN"]},
                    "platform": {"type": "string", "enum": ["ANDROID", "IOS", "WEB"]},
                    "device_id": {"type": "string", "maxLength": 120},
                },
            },
            ("/api/v1/notifications/devices/unregister/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "properties": {
                    "token": {"type": "string", "maxLength": 512},
                    "device_id": {"type": "string", "maxLength": 120},
                },
            },
            ("/api/v1/wallets/payments/webhook/{provider}/", "post"): {
                "type": "object",
                "additionalProperties": False,
                "required": ["external_payment_id"],
                "properties": {
                    "external_payment_id": {"type": "string", "maxLength": 160},
                    "event_id": {"type": "string", "maxLength": 160},
                    "status": {"type": "string", "enum": ["COMPLETED", "PAID", "FAILED", "CANCELLED"]},
                    "amount_iqd": {"type": "integer", "minimum": 0},
                    "currency": {"type": "string", "enum": ["IQD"]},
                    "provider_reference": {"type": "string", "maxLength": 160},
                    "timestamp": {"type": "string", "format": "date-time"},
                },
            },
        }
        for method, operation in path_item.items():
            if not isinstance(operation, dict):
                continue
            m_low = method.lower()
            strict_schema = strict_contracts.get((path_str, m_low))
            if strict_schema is not None:
                operation["requestBody"] = {
                    "required": bool(strict_schema.get("required")),
                    "content": {"application/json": {"schema": strict_schema}},
                }
            if path_str == "/api/v1/wallets/payments/webhook/{provider}/" and m_low == "post":
                params = operation.setdefault("parameters", [])
                if not any(isinstance(p, dict) and p.get("name") == "X-Payment-Signature" for p in params):
                    params.append(
                        {
                            "name": "X-Payment-Signature",
                            "in": "header",
                            "required": True,
                            "description": "HMAC-SHA256 hex signature of raw request body.",
                            "schema": {"type": "string"},
                        }
                    )
                if not any(isinstance(p, dict) and p.get("name") == "Idempotency-Key" for p in params):
                    params.append(
                        {
                            "name": "Idempotency-Key",
                            "in": "header",
                            "required": False,
                            "description": "Optional provider event idempotency key; duplicate deliveries return idempotent_replay: true without double-crediting.",
                            "schema": {"type": "string", "maxLength": 140},
                        }
                    )
                operation.setdefault("responses", {})["200"] = {
                    "description": "Webhook processed or safely replayed (idempotent_replay=true on duplicate).",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "success": {"type": "boolean"},
                                    "data": {
                                        "type": "object",
                                        "properties": {
                                            "payment": {"type": "object"},
                                            "wallet_credited": {"type": "boolean"},
                                            "idempotent_replay": {"type": "boolean"},
                                        },
                                    },
                                },
                            }
                        }
                    },
                }
            if path_str == "/api/v1/dispatch/orders/{order_id}/accept/" and m_low == "post":
                operation.setdefault("responses", {})["409"] = {
                    "description": "Conflict — Order already accepted atomically by another rider.",
                    "content": error_content,
                }
            if path_str == "/api/v1/dispatch/route/" and m_low == "post":
                operation.setdefault("responses", {})["200"] = {
                    "description": "Road routing geometry, distance_km, eta_minutes, and turn-by-turn steps.",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "success": {"type": "boolean"},
                                    "data": {
                                        "type": "object",
                                        "properties": {
                                            "provider": {"type": "string"},
                                            "is_road_route": {"type": "boolean"},
                                            "distance_km": {"type": "number"},
                                            "eta_minutes": {"type": "integer"},
                                            "polyline": {
                                                "type": "array",
                                                "items": {"type": "array", "items": {"type": "number"}},
                                            },
                                            "steps": {
                                                "type": "array",
                                                "items": {
                                                    "type": "object",
                                                    "properties": {
                                                        "type": {"type": "string"},
                                                        "modifier": {"type": "string"},
                                                        "road_name": {"type": "string"},
                                                        "distance_m": {"type": "number"},
                                                    },
                                                },
                                            },
                                        },
                                    },
                                },
                            }
                        }
                    },
                }
            if path_str == "/api/v1/dispatch/rider/summary/" and m_low == "get":
                operation.setdefault("responses", {})["200"] = {
                    "description": "Rider operations summary including online state, earnings, COD held/limit, last GPS & active_order.",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "success": {"type": "boolean"},
                                    "data": {
                                        "type": "object",
                                        "properties": {
                                            "rider_id": {"type": "string"},
                                            "full_name": {"type": "string"},
                                            "status": {"type": "string"},
                                            "is_online": {"type": "boolean"},
                                            "working_areas": {"type": "array", "items": {"type": "string"}},
                                            "held_cash_iqd": {"type": "integer"},
                                            "cash_limit_iqd": {"type": "integer"},
                                            "earnings_iqd": {"type": "integer"},
                                            "at_cash_limit": {"type": "boolean"},
                                            "rider_last_lat": {"type": "number"},
                                            "rider_last_lng": {"type": "number"},
                                            "active_order": {"type": "object", "nullable": True},
                                        },
                                    },
                                },
                            }
                        }
                    },
                }
            if path_str == "/api/v1/dispatch/available-orders/" and m_low == "get":
                operation.setdefault("responses", {})["200"] = {
                    "description": "Privacy-safe list of available dispatch offers (customer_phone & exact street redacted before acceptance).",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "success": {"type": "boolean"},
                                    "data": {
                                        "type": "array",
                                        "items": {
                                            "type": "object",
                                            "properties": {
                                                "id": {"type": "string", "format": "uuid"},
                                                "order_number": {"type": "string"},
                                                "store_name": {"type": "string"},
                                                "pickup_address_text": {"type": "string"},
                                                "pickup_lat": {"type": "number"},
                                                "pickup_lng": {"type": "number"},
                                                "dropoff_area": {"type": "string"},
                                                "dropoff_lat": {"type": "number"},
                                                "dropoff_lng": {"type": "number"},
                                                "rider_earning_iqd": {"type": "integer"},
                                                "total_iqd": {"type": "integer"},
                                                "prep_time_minutes": {"type": "integer"},
                                            },
                                        },
                                    },
                                },
                            }
                        }
                    },
                }

        # Document Idempotency-Key header and explicit write contracts (requestBody + success response)
        for method, operation in path_item.items():
            if not isinstance(operation, dict):
                continue
            m_low = method.lower()
            if _is_financial_mutation_path(path_str, method):
                params = operation.setdefault("parameters", [])
                if not any(
                    isinstance(p, dict) and p.get("name") == "Idempotency-Key" and p.get("in") == "header"
                    for p in params
                ):
                    params.append(dict(idempotency_header_param))
                fin_resps = operation.setdefault("responses", {})
                replay_desc = "Idempotent replay (or synchronous success): returns original result with idempotent_replay=true without duplicating ledger/balance."
                existing_200 = fin_resps.get("200")
                if isinstance(existing_200, dict):
                    cur_desc = str(existing_200.get("description") or "").strip()
                    if "idempotent_replay" not in cur_desc:
                        existing_200["description"] = f"{cur_desc} — {replay_desc}" if cur_desc else replay_desc
                    existing_200.setdefault(
                        "content",
                        {"application/json": {"schema": {"$ref": "#/components/schemas/ApiSuccessEnvelope"}}},
                    )
                else:
                    fin_resps["200"] = {
                        "description": replay_desc,
                        "content": {
                            "application/json": {
                                "schema": {"$ref": "#/components/schemas/ApiSuccessEnvelope"}
                            }
                        },
                    }
                fin_resps.setdefault(
                    "409",
                    {
                        "description": "Conflict: Idempotency-Key reused with a different request payload.",
                        "content": error_content,
                    },
                )

            if path_str.startswith(DOCUMENTED_ERROR_PREFIXES) and m_low in {"post", "put", "patch"}:
                responses = operation.setdefault("responses", {})
                if not any(code.startswith("2") for code in responses.keys()):
                    responses["201" if m_low == "post" else "200"] = {
                        "description": "Operation succeeded",
                        "content": {
                            "application/json": {
                                "schema": {"$ref": "#/components/schemas/ApiSuccessEnvelope"}
                            }
                        },
                    }
                for code, resp in responses.items():
                    if code.startswith("2") and code != "204" and isinstance(resp, dict) and not resp.get("content"):
                        resp["content"] = {
                            "application/json": {
                                "schema": {"$ref": "#/components/schemas/ApiSuccessEnvelope"}
                            }
                        }
                if path_str == "/api/v1/catalog/stores/{store_id}/products/import/" and m_low == "post":
                    operation["requestBody"] = {
                        "required": True,
                        "content": {
                            "multipart/form-data": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "file": {"type": "string", "format": "binary", "description": "CSV/XLSX products file"},
                                    },
                                    "required": ["file"],
                                }
                            }
                        },
                    }
                    responses["200"] = {
                        "description": "Import summary",
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "success": {"type": "boolean"},
                                        "data": {
                                            "type": "object",
                                            "properties": {
                                                "created": {"type": "integer"},
                                                "updated": {"type": "integer"},
                                                "errors": {"type": "array", "items": {"type": "string"}},
                                            },
                                        },
                                    },
                                }
                            }
                        },
                    }
                elif path_str == "/api/v1/billing/subscriptions/manual-activate/" and m_low == "post":
                    operation["requestBody"] = {
                        "required": True,
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "rider_id": {"type": "string", "format": "uuid"},
                                        "plan_id": {"type": "string", "format": "uuid"},
                                        "amount_iqd": {"type": "integer"},
                                        "method": {"type": "string", "example": "CASH"},
                                        "transfer_reference": {"type": "string"},
                                        "reference_note": {"type": "string"},
                                    },
                                    "required": ["rider_id", "plan_id"],
                                }
                            }
                        },
                    }
                    responses["201"] = {
                        "description": "Subscription activated",
                        "content": {"application/json": {"schema": {"type": "object"}}},
                    }
                elif path_str == "/api/v1/support/cms/migrate-from-customer-app/" and m_low == "post":
                    operation["requestBody"] = {
                        "required": False,
                        "content": {"application/json": {"schema": {"type": "object"}}},
                    }
                    responses["200"] = {
                        "description": "Lossless CMS migration report",
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "success": {"type": "boolean"},
                                        "data": {
                                            "type": "object",
                                            "properties": {
                                                "before": {"type": "object"},
                                                "after": {"type": "object"},
                                                "source_counts": {"type": "object"},
                                                "migrated": {"type": "object"},
                                                "zero_loss_verified": {"type": "boolean"},
                                            },
                                        },
                                    },
                                }
                            }
                        },
                    }
                elif path_str == "/api/v1/support/public/ai-assistant/" and m_low == "post":
                    operation["requestBody"] = {
                        "required": True,
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "message": {"type": "string", "maxLength": 1000, "example": "كيف أتابع طلبي؟"},
                                    },
                                    "required": ["message"],
                                }
                            }
                        },
                    }
                    responses["200"] = {
                        "description": "AI assistant reply or local_fallback indicator",
                        "content": {
                            "application/json": {
                                "schema": {
                                    "type": "object",
                                    "properties": {
                                        "success": {"type": "boolean"},
                                        "data": {
                                            "type": "object",
                                            "properties": {
                                                "reply": {"type": "string", "nullable": True},
                                                "provider": {"type": "string", "example": "gemini_proxy"},
                                            },
                                        },
                                    },
                                }
                            }
                        },
                    }
                elif "requestBody" not in operation:
                    operation["requestBody"] = {
                        "required": False,
                        "content": {"application/json": {"schema": {"type": "object", "additionalProperties": True}}},
                    }

    return result
