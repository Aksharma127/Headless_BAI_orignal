"""Durable, opt-in learning from the live site only. No simulation inputs."""
import hashlib
import json
import sqlite3
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from .ranking import ALPHA, DEFAULT, fit, nearest

DAY = 86400
RETENTION = 30 * DAY
HALF_LIFE = 7 * DAY
MIN_ACTIONS = 3
MIN_PEOPLE = 3
CLUSTER_MIN = 9
MAX_PROFILES = 512
COOLDOWN = 0.6
ZERO = (0.0,) * len(DEFAULT)


def fingerprint(token):
    return hashlib.sha256(token.encode()).hexdigest()


def decay(age):
    return 2 ** (-max(0, age) / HALF_LIFE)


def normalize(values):
    total = sum(values) or 1
    return tuple(x / total for x in values)


def order(scores):
    keys = sorted(DEFAULT, key=dict(zip(DEFAULT, scores)).get, reverse=True)
    return [*keys, "footer"]


def mix(a, b, share):
    return tuple(x * (1 - share) + y * share for x, y in zip(a, b))


@dataclass
class Population:
    mean: tuple = ZERO
    centers: tuple = ()
    size: int = 0


def train(rows, now):
    """One normalized vector per browser. Age affects its vote in the shared order."""
    if len(rows) < MIN_PEOPLE:
        return Population()
    vectors = [normalize(json.loads(row["scores"])) for row in rows]
    votes = [decay(now - row["updated"]) for row in rows]
    mean = normalize([sum(x * w for x, w in zip(col, votes)) for col in zip(*vectors)])
    centers = ()
    if len(rows) >= CLUSTER_MIN:
        # Deterministic seed order, independent of which visitor clicked last.
        centers = tuple(fit(sorted(vectors)))
    return Population(mean, centers, len(rows))


def layout(row, population, now):
    shared = population.mean
    scores = shared
    mode = "community" if population.size else "original"
    actions = row["actions"] if row else 0
    if actions >= MIN_ACTIONS:
        own = normalize(json.loads(row["scores"]))
        age = now - row["updated"]
        # A visitor who has been away gradually returns to the current population.
        if population.centers:
            group = population.centers[nearest(own, population.centers)]
            own = mix(own, group, 0.2)
        scores = mix(shared, own, 0.85 * decay(age)) if population.size else own
        mode = "personal"
    return {
        "enabled": row is not None,
        "actions": actions,
        "minimum": MIN_ACTIONS,
        "source": mode,
        "layout_order": order(scores),
        "shared_order": order(shared),
        "community_ready": population.size > 0,
        "cohorts": len(population.centers),
    }


class LearningStore:
    """SQLite transactions serialize updates. Rebuild the derived model on demand."""

    def __init__(self, path, clock=time.time):
        self.path = Path(path)
        self.clock = clock
        self._lock = threading.Lock()
        self._version = None
        self._population = Population()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS profiles (
                    key TEXT PRIMARY KEY, scores TEXT NOT NULL,
                    actions INTEGER NOT NULL, updated REAL NOT NULL,
                    recent_ids TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS freshness ON profiles(updated DESC);
                CREATE TABLE IF NOT EXISTS model (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL);
                INSERT OR IGNORE INTO model VALUES(1, 0);
            """)

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def _population_for(self, db, now):
        revision = db.execute("SELECT revision FROM model WHERE id = 1").fetchone()[0]
        if revision != self._version:
            rows = db.execute(
                "SELECT scores, updated FROM profiles WHERE actions >= ? "
                "ORDER BY updated DESC, key LIMIT ?", (MIN_ACTIONS, MAX_PROFILES)
            ).fetchall()
            self._population = train(rows, now)
            self._version = revision
        return self._population

    def visit(self, token=None, operation="read", section=None, event_id=None):
        """No write creates an identity except an explicit enable request."""
        key = fingerprint(token) if token else None
        with self._lock, self.connect() as db:
            now = self.clock()
            db.execute("BEGIN IMMEDIATE")
            expired = db.execute("DELETE FROM profiles WHERE updated <= ?", (now - RETENTION,))
            dirty = expired.rowcount > 0
            if operation == "enable":
                db.execute("INSERT OR IGNORE INTO profiles VALUES(?, ?, 0, ?, '[]')",
                           (key, json.dumps(ZERO), now))
            if operation == "forget":
                dirty |= db.execute("DELETE FROM profiles WHERE key = ?", (key,)).rowcount > 0
            row = db.execute("SELECT * FROM profiles WHERE key = ?", (key,)).fetchone()
            reason = None
            if operation == "event":
                if not row:
                    reason = "consent_required"
                elif event_id in json.loads(row["recent_ids"]):
                    reason = "duplicate"
                elif row["actions"] and now - row["updated"] < COOLDOWN:
                    reason = "too_fast"
                else:
                    # Keep evidence mass until normalization so idle time matters on return.
                    keep = (1 - ALPHA) * decay(now - row["updated"])
                    scores = [x * keep for x in json.loads(row["scores"])]
                    scores[DEFAULT.index(section)] += ALPHA
                    recent = (json.loads(row["recent_ids"]) + [event_id])[-16:]
                    db.execute("UPDATE profiles SET scores=?, actions=actions+1, updated=?, "
                               "recent_ids=? WHERE key=?",
                               (json.dumps(scores), now, json.dumps(recent), key))
                    row = db.execute("SELECT * FROM profiles WHERE key = ?", (key,)).fetchone()
                    dirty |= row["actions"] >= MIN_ACTIONS
            if dirty:
                db.execute("UPDATE model SET revision = revision + 1 WHERE id = 1")
            db.commit()
            result = layout(row, self._population_for(db, now), now)
            if operation == "event":
                result.update(accepted=reason is None, reason=reason)
            return result
