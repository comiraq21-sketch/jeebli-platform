"""Tests for health probes and OpenAPI schema generation."""

import pytest
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_health_and_openapi_endpoints():
    client = APIClient()

    portal = client.get("/")
    assert portal.status_code == 200
    body = portal.content.decode("utf-8")
    assert "جيبلي" in body
    assert "JEEBLI" in body
    assert "/admin/" in body
    assert "/api/docs/" in body

    live = client.get("/health/live/")
    assert live.status_code == 200
    assert live.json()["data"]["status"] == "alive"
    assert live.json()["data"]["currency"] == "IQD"
    assert live.json()["data"]["timezone"] == "Asia/Baghdad"

    ready = client.get("/health/ready/")
    assert ready.status_code == 200
    assert ready.json()["data"]["database"] == "connected"

    schema = client.get("/api/schema/")
    assert schema.status_code == 200

    docs = client.get("/api/docs/")
    assert docs.status_code == 200
