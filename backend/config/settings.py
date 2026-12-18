"""Django settings for JEEBLI | جيبلي platform."""

from __future__ import annotations

import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent

env_file = REPO_ROOT / ".env"
if env_file.is_file():
    load_dotenv(env_file)

APP_ENV = os.getenv("APP_ENV", "development").lower()
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "dev-only-insecure-key-change-in-production")
DEBUG = os.getenv("DJANGO_DEBUG", "True").lower() in ("1", "true", "yes")

ALLOWED_HOSTS = [
    h.strip()
    for h in os.getenv(
        "DJANGO_ALLOWED_HOSTS",
        "api.jeebli.iq" if APP_ENV == "production" else "localhost,127.0.0.1,testserver,192.168.1.6,*",
    ).split(",")
    if h.strip()
]
if APP_ENV == "production":
    ALLOWED_HOSTS = [h for h in ALLOWED_HOSTS if h != "*"] or ["api.jeebli.iq"]

ADMIN_WEB_URL = os.getenv("ADMIN_WEB_URL", "").strip()
ENABLE_DEV_RIDER_SIMULATION = os.getenv(
    "ENABLE_DEV_RIDER_SIMULATION",
    "True" if (DEBUG and APP_ENV != "production") else "False",
).lower() in ("1", "true", "yes")

CORS_ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ALLOWED_ORIGINS",
        (
            "https://admin.jeebli.iq,https://portal.jeebli.iq,https://app.jeebli.iq"
            if APP_ENV == "production"
            else "http://localhost:5173,http://127.0.0.1:5173"
        ),
    ).split(",")
    if o.strip()
]
if DEBUG and APP_ENV != "production":
    for _dev_origin in (
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://desktop-clqti9o:5175",
        "http://desktop-clqti9o:5173",
    ):
        if _dev_origin not in CORS_ALLOWED_ORIGINS:
            CORS_ALLOWED_ORIGINS.append(_dev_origin)
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r"^http://100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\.\d+\.\d+:(5173|5175)$",
        r"^http://(localhost|127\.0\.0\.1|desktop-clqti9o):(5173|5175)$",
    ]

from corsheaders.defaults import default_headers as _cors_default_headers

CORS_ALLOW_HEADERS = [
    *_cors_default_headers,
    "idempotency-key",
    "Idempotency-Key",
]

# --- Localization, Currency & Timezone ---
LANGUAGE_CODE = os.getenv("DEFAULT_LANGUAGE", "ar")
TIME_ZONE = os.getenv("DEFAULT_TIMEZONE", "Asia/Baghdad")
USE_I18N = True
USE_TZ = True
DEFAULT_CURRENCY = os.getenv("DEFAULT_CURRENCY", "IQD")

LANGUAGES = [
    ("ar", "العربية"),
    ("en", "English"),
]

# --- Applications ---
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party
    "corsheaders",
    "rest_framework",
    "drf_spectacular",
    "django_filters",
    # JEEBLI domain apps
    "apps.common",
    "apps.accounts",
    "apps.merchants",
    "apps.catalog",
    "apps.orders",
    "apps.dispatch",
    "apps.wallets",
    "apps.billing",
    "apps.messaging",
    "apps.notifications",
    "apps.support",
    "apps.analytics",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "apps.common.middleware.SecurityHeadersMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "apps.common.middleware.MaintenanceModeMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# --- Database (Supabase PostgreSQL in staging/production) ---
# PostgreSQL (Supabase) is mandatory in staging/production or when USE_POSTGRES=True / DB_ENGINE=postgresql.
# In local development without an active PostgreSQL server, SQLite is used as a dev fallback.
USE_POSTGRES = (
    APP_ENV in ("staging", "production")
    or os.getenv("DB_ENGINE", "").lower() == "postgresql"
    or os.getenv("USE_POSTGRES", "False").lower() in ("1", "true", "yes")
)

DATABASE_URL = os.getenv("SUPABASE_DB_URL") or os.getenv("DATABASE_URL", "")

if USE_POSTGRES:
    if DATABASE_URL and DATABASE_URL.startswith(("postgres://", "postgresql://")):
        parsed_db = urlparse(DATABASE_URL)
        query_opts = {k: v[0] for k, v in parse_qs(parsed_db.query).items() if v}
        explicit_ssl_mode = os.getenv("DB_SSL_MODE", "").strip()
        if "sslmode" not in query_opts:
            if explicit_ssl_mode:
                query_opts["sslmode"] = explicit_ssl_mode
            elif "supabase" in (parsed_db.hostname or "") or (
                APP_ENV in ("staging", "production")
                and (parsed_db.hostname or "") not in ("postgres", "db", "localhost", "127.0.0.1")
            ):
                query_opts["sslmode"] = "require"
        DATABASES = {
            "default": {
                "ENGINE": "django.db.backends.postgresql",
                "NAME": (parsed_db.path or "/postgres").lstrip("/"),
                "USER": parsed_db.username or os.environ.get("POSTGRES_USER", "postgres"),
                "PASSWORD": parsed_db.password or os.environ.get("POSTGRES_PASSWORD", ""),
                "HOST": parsed_db.hostname or os.environ.get("POSTGRES_HOST", "localhost"),
                "PORT": str(parsed_db.port or os.environ.get("POSTGRES_PORT", "5432")),
                "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
                "DISABLE_SERVER_SIDE_CURSORS": os.getenv("DB_DISABLE_SERVER_SIDE_CURSORS", "True").lower()
                in ("1", "true", "yes"),
                "OPTIONS": query_opts,
            }
        }
    else:
        DATABASES = {
            "default": {
                "ENGINE": "django.db.backends.postgresql",
                "NAME": os.environ.get("POSTGRES_DB", "jeebli"),
                "USER": os.environ.get("POSTGRES_USER", "jeebli"),
                "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
                "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
                "PORT": os.environ.get("POSTGRES_PORT", "5432"),
                "CONN_MAX_AGE": int(os.getenv("DB_CONN_MAX_AGE", "60")),
            }
        }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- DRF & OpenAPI ---
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": (
        ["apps.common.renderers.JeebliJSONRenderer"]
        if (not DEBUG or APP_ENV == "production")
        else [
            "apps.common.renderers.JeebliJSONRenderer",
            "rest_framework.renderers.BrowsableAPIRenderer",
        ]
    ),
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "apps.accounts.authentication.SessionBoundJWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.JeebliPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "apps.common.exceptions.jeebli_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.ScopedRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "otp_request": "5/min",
        "otp_verify": "10/min",
        "admin_login": "10/min",
        "customer_login": "15/min",
        "portal_login": "15/min",
        "ai_assistant": "20/min",
        "export": "15/min",
        "webhook": "60/min",
        "rider_location": "120/min",
        "landing_contact": "5/min",
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": "JEEBLI | جيبلي API",
    "DESCRIPTION": "واجهة برمجة التطبيقات الرسمية لمنصة جيبلي للتوصيل والطلبات متعددة الخدمات.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    "SECURITY": [{"BearerAuth": []}],
    "APPEND_COMPONENTS": {
        "securitySchemes": {
            "BearerAuth": {
                "type": "http",
                "scheme": "bearer",
                "bearerFormat": "JWT",
                "description": "JWT Bearer access token bound to an active UserSession.",
            }
        }
    },
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
        "apps.common.openapi.add_standard_error_responses",
    ],
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(os.getenv("JWT_ACCESS_MINUTES", "30"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=int(os.getenv("JWT_REFRESH_DAYS", "14"))),
    "ROTATE_REFRESH_TOKENS": False,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# --- Security, OTP & Providers ---
OTP_EXPIRY_SECONDS = int(os.getenv("OTP_EXPIRY_SECONDS", "300"))
OTP_MAX_ATTEMPTS = int(os.getenv("OTP_MAX_ATTEMPTS", "5"))
ADMIN_MFA_REQUIRED = os.getenv(
    "ADMIN_MFA_REQUIRED",
    "True" if APP_ENV == "production" else "False",
).lower() in ("1", "true", "yes")

SMS_OTP_PROVIDER = os.getenv("SMS_OTP_PROVIDER", "console")
SMS_OTP_API_KEY = os.getenv("SMS_OTP_API_KEY", "")
MAPS_PROVIDER = os.getenv("MAPS_PROVIDER", "mock")
MAPS_API_KEY = os.getenv("MAPS_API_KEY", "")

# --- Payment Gateway (Server-Side Verification & HMAC Webhooks) ---
PAYMENT_GATEWAY_PROVIDER = os.getenv("PAYMENT_GATEWAY_PROVIDER", "manual_receipt")
PAYMENT_GATEWAY_API_KEY = os.getenv("PAYMENT_GATEWAY_API_KEY", "")
PAYMENT_GATEWAY_VERIFY_URL = os.getenv("PAYMENT_GATEWAY_VERIFY_URL", "")
PAYMENT_WEBHOOK_SECRET = os.getenv("PAYMENT_WEBHOOK_SECRET", "dev-webhook-secret-change-in-production")

# --- Supabase PostgreSQL & Read-Only Realtime Display Sync ---
SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_REALTIME_ENABLED = os.getenv("SUPABASE_REALTIME_ENABLED", "False").lower() in ("1", "true", "yes")

# --- Production Security, Redis Cache & Privacy-Redacting Structured Logging ---
ENABLE_PROD_API_DOCS = os.getenv("ENABLE_PROD_API_DOCS", "False").lower() in ("1", "true", "yes")
DJANGO_ADMIN_ENABLED = os.getenv(
    "DJANGO_ADMIN_ENABLED",
    "False" if APP_ENV == "production" else "True",
).lower() in ("1", "true", "yes")

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
USE_X_FORWARDED_HOST = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
CSRF_TRUSTED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CSRF_TRUSTED_ORIGINS",
        "https://api.jeebli.iq,https://admin.jeebli.iq,https://portal.jeebli.iq"
        if APP_ENV == "production"
        else "http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:8080",
    ).split(",")
    if o.strip()
]
if APP_ENV == "production" or not DEBUG:
    SECURE_SSL_REDIRECT = os.getenv("SECURE_SSL_REDIRECT", "True").lower() in ("1", "true", "yes")
    SECURE_HSTS_SECONDS = int(os.getenv("SECURE_HSTS_SECONDS", "31536000"))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SESSION_COOKIE_SECURE = os.getenv(
        "SESSION_COOKIE_SECURE",
        "True" if SECURE_SSL_REDIRECT else "False",
    ).lower() in ("1", "true", "yes")
    CSRF_COOKIE_SECURE = os.getenv(
        "CSRF_COOKIE_SECURE",
        "True" if SECURE_SSL_REDIRECT else "False",
    ).lower() in ("1", "true", "yes")
    SESSION_COOKIE_HTTPONLY = True
    CSRF_COOKIE_HTTPONLY = True

REDIS_URL = os.getenv("REDIS_URL", "").strip()
if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "jeebli-local-cache",
        }
    }

# --- Celery Worker & Beat Scheduler (tuned for 2GB RAM production server) ---
CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL") or REDIS_URL or "redis://redis:6379/1"
CELERY_RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND") or REDIS_URL or "redis://redis:6379/2"
CELERY_TIMEZONE = TIME_ZONE
CELERY_ENABLE_UTC = True
CELERY_TASK_TRACK_STARTED = True
CELERY_TASK_TIME_LIMIT = int(os.getenv("CELERY_TASK_TIME_LIMIT", "300"))
CELERY_WORKER_MAX_TASKS_PER_CHILD = int(os.getenv("CELERY_WORKER_MAX_TASKS_PER_CHILD", "200"))
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
CELERY_BEAT_SCHEDULE = {
    "dispatch-watchdog-sweep-60s": {
        "task": "apps.dispatch.tasks.run_dispatch_watchdog_sweep",
        "schedule": int(os.getenv("DISPATCH_WATCHDOG_INTERVAL_SECONDS", "60")),
    },
    "scheduled-database-backup-check-15m": {
        "task": "apps.support.tasks.run_scheduled_database_backup",
        "schedule": int(os.getenv("AUTO_BACKUP_CHECK_INTERVAL_SECONDS", "900")),
    },
}

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "jeebli_json": {
            "()": "apps.common.logging.PrivacyRedactingJSONFormatter",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "jeebli_json",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": os.getenv("LOG_LEVEL", "INFO"),
    },
}
