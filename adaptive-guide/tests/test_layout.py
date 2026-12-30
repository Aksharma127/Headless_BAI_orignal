from html.parser import HTMLParser

import pytest

from backend.ranking import CENTERS, DEFAULT, fit, preferences, rank


@pytest.mark.parametrize("profile,expected", [
    ("Bargain Hunter", "pricing"),
    ("Feature Researcher", "features"),
    ("Proof Seeker", "testimonials"),
])
def test_profiles_are_scored_by_the_api(client, profile, expected):
    config = client.get("/api/layout").json()
    visit = config["profiles"][profile]
    assert len(visit) == 6
    response = client.post("/api/layout", json={"events": visit})
    assert response.status_code == 200
    result = response.json()
    assert result["match"] == result["layout_order"][0] == expected
    assert result["layout_order"][-1] == "footer"
    assert sum(result["interest"].values()) == pytest.approx(1.0)


def test_empty_and_footer_only_preserve_default():
    assert rank([]) == rank(["footer"] * 4)
    assert rank([])["layout_order"] == [*DEFAULT, "footer"]


def test_newest_click_carries_more_weight():
    first = rank(["features", "pricing"])
    assert first["interest"]["pricing"] == pytest.approx(1 / 1.8)
    assert first["match"] is None
    assert rank(["pricing", "features"])["layout_order"][0] == "features"


def test_centroids_influence_the_third_click():
    assert len(CENTERS) == 3
    assert {DEFAULT[c.index(max(c))] for c in CENTERS} == {"pricing", "features", "testimonials"}
    click = ["features"] * 3
    assert 0.8 < rank(click)["interest"]["features"] < rank(click, [])["interest"]["features"]


def test_training_is_deterministic_even_with_duplicate_sessions():
    a, b = preferences(["cta"]), preferences(["pricing"])
    assert fit([a, a, b, b]) == [a, b]


@pytest.mark.parametrize("events", [["made-up"], ["hero"] * 501, [None]])
def test_bad_history_rejected(client, events):
    assert client.post("/api/layout", json={"events": events}).status_code == 422


def test_visits_are_isolated(client):
    client.post("/api/layout", json={"events": ["testimonials"] * 6})
    assert client.post("/api/layout", json={"events": []}).json() == rank([])


@pytest.mark.parametrize("route", ["/api/sync", "/api/ingest"])
def test_legacy_clicks_without_labels_are_unmapped(client, route):
    body = {"session_id": "test", "viewport": {"w": 900, "h": 640}, "interactions": [
        {"x": 20, "y": 30, "t": 1}, {"x": 25, "y": 50, "t": 2, "section_id": "cta"}]}
    result = client.post(route, json=body).json()
    assert result["stored"] is False
    assert result["unmapped"] == 1 and result["layout_order"][0] == "cta"


def test_bot_batch_does_not_change_order(client):
    clicks = [dict(x=2, y=2, t=i, section_id="pricing") for i in range(1, 8)]
    result = client.post("/api/ingest", json=dict(session_id="test", viewport={}, interactions=clicks)).json()
    assert result["is_bot"] and result["status"] == "ignored"
    assert result["layout_order"] == rank([])["layout_order"]


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.assets = set()
        self.sections = []
        self.ids = set()
        self.labels = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            assert attrs["id"] not in self.ids
            self.ids.add(attrs["id"])
        self.labels.update(attrs.get("aria-labelledby", "").split())
        if "data-section" in attrs:
            self.sections.append(attrs["data-section"])
        for key in ("src", "href"):
            value = attrs.get(key, "")
            if value.startswith("/assets/"):
                self.assets.add(value)


@pytest.mark.parametrize("route,script", [("/", "guide.js"), ("/simulator", "app.js")])
def test_page_and_assets_are_available(client, route, script):
    response = client.get(route)
    assert response.status_code == 200
    page = Page()
    page.feed(response.text)
    page.close()
    assert page.sections == [*DEFAULT, "footer"]
    assert page.labels <= page.ids
    paths = {url.partition("?")[0] for url in page.assets}
    assert {"/assets/" + script, "/assets/theme.js", "/assets/base.css"} <= paths
    for asset in page.assets | {"/assets/bai.js", "/assets/learning.js"}:
        reply = client.get(asset)
        assert reply.status_code == 200 and reply.content, asset
    assert client.get("/data/sessions.csv").status_code == 404
