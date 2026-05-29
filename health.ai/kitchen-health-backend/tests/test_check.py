import pytest
from fastapi.testclient import TestClient

import main

client = TestClient(main.app)


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    # Keep prod latency realistic; make tests fast.
    monkeypatch.setattr(main, "SIMULATED_DELAY_SECONDS", 0)


def test_check_valid_returns_schema():
    resp = client.get("/check/12345678901234")
    assert resp.status_code == 200
    body = resp.json()
    assert body["health"]["license_no"] == "12345678901234"
    assert "rating" in body["health"] and "status" in body["health"]
    assert set(body["reviews"]) == {"sentiment", "review_count", "platform"}
    assert body["data_source"] == "simulated"


def test_check_is_deterministic():
    a = client.get("/check/12345678901234").json()
    b = client.get("/check/12345678901234").json()
    assert a == b


def test_check_rejects_non_digits():
    assert client.get("/check/abcdefghijklmn").status_code == 422


def test_check_rejects_wrong_length():
    assert client.get("/check/1234567890123").status_code == 422   # 13 digits
    assert client.get("/check/123456789012345").status_code == 422  # 15 digits
