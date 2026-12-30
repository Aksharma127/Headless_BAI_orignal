"""A small, deterministic K-means model for section preferences."""
import csv
from math import dist
from pathlib import Path
from statistics import fmean
from typing import Literal

Section = Literal["hero", "features", "pricing", "testimonials", "cta", "footer"]
DEFAULT = ("hero", "features", "pricing", "testimonials", "cta")
ALPHA = 0.2
COHORT_SHARE = 0.2
Vector = tuple[float, ...]


def preferences(events) -> Vector:
    weights = dict.fromkeys(DEFAULT, 0.0)
    for clicked in events:
        if clicked == "footer":
            continue
        for section in weights:
            weights[section] *= 1 - ALPHA
        weights[clicked] += ALPHA
    total = sum(weights.values()) or 1
    return tuple(weight / total for weight in weights.values())


def nearest(vector: Vector, centers: list[Vector]) -> int:
    return min(range(len(centers)), key=lambda i: dist(vector, centers[i]))


def fit(samples: list[Vector], k=3) -> list[Vector]:
    """Seed with distant examples, then repeat assignment and mean updates."""
    if not samples or k < 1:
        raise ValueError("Training requires sessions and a positive cluster count")
    centers = [samples[0]]
    while len(centers) < k:
        point = max(samples, key=lambda v: min(dist(v, center) for center in centers))
        if point in centers:
            break
        centers.append(point)
    for _ in range(50):
        groups = [[] for _ in centers]
        for point in samples:
            groups[nearest(point, centers)].append(point)
        updated = [tuple(map(fmean, zip(*group))) if group else old
                   for group, old in zip(groups, centers)]
        if updated == centers:
            break
        centers = updated
    return centers


def sessions():
    path = Path(__file__).resolve().parents[1] / "data" / "sessions.csv"
    with path.open(encoding="utf-8") as file:
        return [row for row in csv.reader(file) if row]


def train():
    rows = sessions()
    return fit([preferences(row) for row in rows]), len(rows)


CENTERS, SESSION_COUNT = train()


def rank(events: list[Section], centers=CENTERS) -> dict:
    vector = preferences(events)
    match = None
    # Give a new visitor direct control until three usable observations exist.
    if centers and sum(event != "footer" for event in events) >= 3:
        center = centers[nearest(vector, centers)]
        match = DEFAULT[center.index(max(center))]
        vector = tuple((1 - COHORT_SHARE) * observed + COHORT_SHARE * prior
                       for observed, prior in zip(vector, center))
    interest = dict(zip(DEFAULT, vector))
    order = sorted(interest, key=interest.get, reverse=True)
    return dict(layout_order=[*order, "footer"], interest=interest, match=match)
