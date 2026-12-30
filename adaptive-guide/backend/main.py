"""Live site and isolated simulation, served on one origin."""
import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from .filters.bot_detector import is_bot
from .live import get_store, local_store, router
from .ranking import ALPHA, CENTERS, COHORT_SHARE, DEFAULT, SESSION_COUNT, rank
from .schemas import History, IngestPayload, MAX_INTERACTIONS_PER_BATCH

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"


def load(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


PROFILES = {name: History(events=events).events for name, events in load("profiles.json").items()}
CACHED_ORDER = load("layout_order.json")
GEOMETRY = load("section_layout.json")
@asynccontextmanager
async def lifespan(app):
    app.state.learning = local_store()
    yield


app = FastAPI(title="BAI layout API", lifespan=lifespan)
app.include_router(router)
app.mount("/assets", StaticFiles(directory=WEB), name="assets")


def now():
    return datetime.now(timezone.utc).isoformat()


@app.get("/", include_in_schema=False)
def home():
    return FileResponse(WEB / "live.html", headers={"Cache-Control": "no-cache"})


@app.get("/simulator", include_in_schema=False)
def simulator():
    return FileResponse(WEB / "index.html", headers={"Cache-Control": "no-cache"})


@app.get("/frontend/demo-website/", include_in_schema=False)
@app.get("/frontend/demo-website/index.html", include_in_schema=False)
def old_demo():
    return RedirectResponse("/simulator")


@app.get("/health")
def health(store=Depends(get_store)):
    with store.connect() as db:
        db.execute("SELECT revision FROM model WHERE id=1").fetchone()
    return dict(status="ok", timestamp=now(), demo_mode=False, cache_loaded=bool(CACHED_ORDER),
                redis="not_configured", database="connected", storage="sqlite", learning="opt_in")


@app.get("/api/layout")
def layout():
    """The previous aggregate layout and the baseline for new simulations."""
    return dict(source="cache", timestamp=now(), layout_order=CACHED_ORDER,
                section_layout=GEOMETRY, default_order=[*DEFAULT, "footer"],
                profiles=PROFILES, alpha=ALPHA, limit=MAX_INTERACTIONS_PER_BATCH,
                training_sessions=SESSION_COUNT, cohorts=len(CENTERS), cohort_share=COHORT_SHARE)


@app.post("/api/layout")
def score(history: History):
    """Rank the supplied section IDs. No saved session state is required."""
    return rank(history.events)


@app.post("/api/ingest")
@app.post("/api/sync")
def ingest(payload: IngestPayload):
    """Accept legacy batches without pretending to store or map unknown clicks."""
    clicks = sorted(payload.interactions, key=lambda click: click.t)
    bot = is_bot(payload.session_id, [click.model_dump() for click in clicks])
    known = [click.section_id for click in clicks if click.section_id]
    return dict(status="ignored" if bot else "success", received=len(clicks),
                stored=False, unmapped=len(clicks) - len(known), is_bot=bot,
                **rank([] if bot else known))
