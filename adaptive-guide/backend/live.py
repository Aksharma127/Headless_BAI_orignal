"""Small same-origin API used only by opted-in visitors."""
import os
from pathlib import Path
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

from .learning import LearningStore, RETENTION
from .ranking import DEFAULT

COOKIE = "bai_visit"
PREFIX = "/api/live"


class Consent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    consent: StrictBool


class Event(BaseModel):
    model_config = ConfigDict(extra="forbid")
    section: str
    event_id: str = Field(pattern="^[0-9a-f]{32}$")

    @field_validator("section")
    @classmethod
    def recognized(cls, name):
        if name not in DEFAULT:
            raise ValueError("Unrecognized live section")
        return name


def local_store():
    default = Path(__file__).resolve().parents[1] / "runtime" / "learning.sqlite3"
    return LearningStore(os.environ.get("BAI_DB_PATH", default))


def get_store(request: Request):
    return request.app.state.learning


def guard(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    if request.method != "GET":
        if request.headers.get("X-BAI-Action") != "live":
            raise HTTPException(403, "Missing live-page header")
        origin = request.headers.get("origin")
        if origin and origin != str(request.base_url).rstrip("/"):
            raise HTTPException(403, "Request must originate from this site")


def remember(response, request, token):
    response.set_cookie(COOKIE, token, max_age=RETENTION, path=PREFIX, httponly=True,
                        samesite="strict", secure=request.url.scheme == "https")


router = APIRouter(prefix=PREFIX, tags=["live"], dependencies=[Depends(guard)])


@router.get("/layout")
def read(request: Request, store=Depends(get_store)):
    """Read the shared order or this visitor's order without creating a profile."""
    return store.visit(request.cookies.get(COOKIE))


@router.post("/enable")
def enable(body: Consent, request: Request, response: Response, store=Depends(get_store)):
    if not body.consent:
        raise HTTPException(400, "Explicit opt-in required")
    token = request.cookies.get(COOKIE)
    if not token or not store.visit(token)["enabled"]:
        token = secrets.token_urlsafe(32)
    state = store.visit(token, "enable")
    remember(response, request, token)
    return state


@router.post("/events")
def record(body: Event, request: Request, response: Response, store=Depends(get_store)):
    token = request.cookies.get(COOKIE)
    state = store.visit(token, "event", body.section, body.event_id)
    if not state["enabled"]:
        raise HTTPException(403, "Enable learning before sending interactions")
    if state["accepted"]:
        remember(response, request, token)
    return state


@router.delete("/profile")
def forget(request: Request, response: Response, store=Depends(get_store)):
    """Forget the current browser and refresh the shared order without its vote."""
    state = store.visit(request.cookies.get(COOKIE), "forget")
    response.delete_cookie(COOKIE, path=PREFIX, httponly=True, samesite="strict",
                           secure=request.url.scheme == "https")
    return state
