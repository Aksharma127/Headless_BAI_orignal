"""All learning tests use temporary databases and an adjustable clock."""
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest

from backend.learning import DAY, RETENTION, LearningStore
from backend.main import app
from backend.ranking import DEFAULT

HEADERS = {"X-BAI-Action": "live"}
BASE = "/api/live"
FIRST = [*DEFAULT, "footer"]


def opt_in(client):
    reply = client.post(BASE + "/enable", json={"consent": True}, headers=HEADERS)
    assert reply.status_code == 200
    return reply


def event(client, section, identifier=None):
    return client.post(BASE + "/events", headers=HEADERS,
                       json={"section": section, "event_id": identifier or uuid4().hex})


@pytest.fixture
def clock():
    return [2_000_000_000.0]


@pytest.fixture
def db(tmp_path, clock):
    return LearningStore(tmp_path / "test.sqlite3", clock=lambda: clock[0])


def teach(store, clock, token, section, n=3):
    store.visit(token, "enable")
    for i in range(n):
        clock[0] += 2
        state = store.visit(token, "event", section, uuid4().hex)
        assert state["accepted"]
    return state


def test_no_implicit_tracking_or_synthetic_votes(client):
    for _ in range(3):
        client.post("/api/layout", json={"events": ["pricing"] * 30})
    state = client.get(BASE + "/layout")
    assert "no-store" in state.headers["cache-control"]
    assert "set-cookie" not in state.headers
    assert state.json()["layout_order"] == FIRST and not state.json()["enabled"]
    assert event(client, "hero").status_code == 403
    with app.state.learning.connect() as connection:
        assert connection.execute("SELECT COUNT(*) FROM profiles").fetchone()[0] == 0


def test_origin_and_consent_checks(client):
    assert client.post(BASE + "/enable", json={"consent": True}).status_code == 403
    assert client.post(BASE + "/enable", headers=HEADERS, json={"consent": False}).status_code == 400
    headers = {**HEADERS, "Origin": "https://example.invalid"}
    assert client.post(BASE + "/enable", headers=headers, json={"consent": True}).status_code == 403
    assert client.get("/runtime/learning.sqlite3").status_code == 404


def test_live_cookie_and_deletion(client, clock):
    app.state.learning.clock = lambda: clock[0]
    reply = opt_in(client)
    cookie = reply.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api/live" in cookie
    for i in range(3):
        clock[0] += 3
        result = event(client, "testimonials").json()
        assert result["actions"] == i + 1
    assert result["layout_order"][0] == "testimonials"
    assert client.get(BASE + "/layout").json()["source"] == "personal"
    assert client.delete(BASE + "/profile", headers=HEADERS).json()["enabled"] is False
    assert "bai_visit" not in client.cookies
    assert client.get(BASE + "/layout").json()["layout_order"] == FIRST
    assert event(client, "pricing").status_code == 403


def test_live_payload_is_minimal(client):
    opt_in(client)
    assert event(client, "footer").status_code == 422
    assert event(client, "unrecognized").status_code == 422
    extra = dict(event_id=uuid4().hex, section="pricing", email="unwanted")
    assert client.post(BASE + "/events", headers=HEADERS, json=extra).status_code == 422


def test_duplicate_and_burst_suppression(client):
    opt_in(client)
    uid = uuid4().hex
    assert event(client, "features", uid).json()["accepted"]
    assert event(client, "features", uid).json()["reason"] == "duplicate"
    assert event(client, "features").json()["reason"] == "too_fast"
    assert client.get(BASE + "/layout").json()["actions"] == 1


def test_personalization_survives_reopening_db(db, clock):
    assert teach(db, clock, "A", "pricing", 2)["layout_order"] == FIRST
    teach(db, clock, "A", "pricing", 1)
    reopened = LearningStore(db.path, clock=lambda: clock[0])
    assert reopened.visit("A")["layout_order"][0] == "pricing"
    assert reopened.visit("B")["layout_order"] == FIRST
    assert reopened.visit("A")["actions"] == 3


def test_individual_and_community_orders_are_distinct(db, clock):
    teach(db, clock, "A", "testimonials", 60)
    teach(db, clock, "B", "pricing")
    assert db.visit()["source"] == "original"
    teach(db, clock, "C", "pricing")
    assert db.visit()["source"] == "community"
    assert db.visit()["layout_order"][0] == "pricing"
    assert db.visit("A")["layout_order"][0] == "testimonials"
    db.visit("B", "forget")
    assert db.visit()["source"] == "original"
    assert not db.visit("B")["enabled"]


def test_cluster_retraining_and_revocation_across_processes(db, clock):
    other = LearningStore(db.path, clock=lambda: clock[0])
    for i in range(9):
        teach(db, clock, str(i), ["cta", "pricing", "features"][i % 3])
    assert other.visit()["cohorts"] == 3
    db.visit("0", "forget")
    assert other.visit()["cohorts"] == 0
    assert not other.visit("0")["enabled"]


def test_time_decay_and_expiry(db, clock):
    for token in ("A", "B"):
        teach(db, clock, token, "pricing", 10)
    clock[0] += 16 * DAY
    teach(db, clock, "C", "features")
    assert db.visit()["shared_order"][0] == "features"
    assert db.visit("A")["layout_order"][0] == "features"
    clock[0] += RETENTION
    assert not db.visit("C")["enabled"]
    assert db.visit()["layout_order"] == FIRST
    with db.connect() as connection:
        assert not connection.execute("SELECT * FROM profiles").fetchall()


def test_new_actions_reverse_old_preferences(db, clock):
    teach(db, clock, "A", "pricing", 10)
    assert teach(db, clock, "A", "features", 6)["layout_order"][0] == "features"


def test_concurrent_duplicates_only_count_once(db, clock):
    db.visit("A", "enable")
    uid = uuid4().hex
    with ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(lambda _: db.visit("A", "event", "hero", uid), range(10)))
    assert sum(item["accepted"] for item in results) == 1
    assert db.visit("A")["actions"] == 1
