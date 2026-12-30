"""Keep the original three thresholds without a NumPy dependency."""
from math import inf
from statistics import pvariance

SPATIAL_VARIANCE_THRESHOLD = 100.0
TEMPORAL_VARIANCE_THRESHOLD = 50.0
FREQUENCY_THRESHOLD = 10.0


def calculate_spatial_variance(x_coords, y_coords):
    if len(x_coords) < 2 or len(y_coords) < 2:
        return inf
    return pvariance(x_coords) + pvariance(y_coords)


def calculate_temporal_variance(timestamps):
    if len(timestamps) < 3:
        return inf
    return pvariance(b - a for a, b in zip(timestamps, timestamps[1:]))


def calculate_frequency(timestamps):
    if len(timestamps) < 2:
        return 0.0
    span_ms = timestamps[-1] - timestamps[0]
    return len(timestamps) * 1000 / span_ms if span_ms > 0 else inf


def is_bot(session_id, clicks):
    if len(clicks) < 3:
        return False
    times = [c["t"] for c in clicks]
    return (
        calculate_frequency(times) > FREQUENCY_THRESHOLD
        and calculate_temporal_variance(times) < TEMPORAL_VARIANCE_THRESHOLD
        and calculate_spatial_variance([c["x"] for c in clicks], [c["y"] for c in clicks])
        < SPATIAL_VARIANCE_THRESHOLD
    )
