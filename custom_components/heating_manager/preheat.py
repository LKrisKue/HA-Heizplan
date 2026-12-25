"""Selbstlernendes Vorheizen (ohne Home-Assistant-Abhängigkeiten).

Jeder Wechsel auf Komfort ist eine Messung: Wie viele Minuten braucht der Raum je Grad?
Der Median ist robust gegen Ausreißer (Sonne, Kochen). Gibt es genug Messungen bei
verschiedenen Außentemperaturen, wird zusätzlich berücksichtigt, dass es bei Kälte länger dauert.
"""

from __future__ import annotations

import math
from statistics import median
from typing import Any

MIN_SAMPLES = 3  # erst danach gilt das Gelernte
MAX_SAMPLES = 20  # ältere Messungen fallen heraus
MAX_LEAD = 120  # Minuten
REACHED_GAP = 0.3  # K unter Soll gilt als warm (Thermostate regeln vorher zurück)
MIN_RISE = 0.5  # K – kleinere Anstiege sagen wenig aus
MAX_RUN_MINUTES = 240
PARTIAL_MINUTES = 60  # so lange muss eine abgebrochene Messung mindestens gelaufen sein
RATE_LIMITS = (3.0, 300.0)  # Minuten je Grad, alles andere ist ein Messfehler
MIN_OUTDOOR_SPREAD = 4.0  # K


def make_sample(minutes: float, rise: float, outdoor: float | None, day: str, reached: bool) -> dict[str, Any] | None:
    """Messung auswerten; None, wenn sie nichts taugt."""
    if rise < MIN_RISE or minutes <= 0 or (not reached and minutes < PARTIAL_MINUTES):
        return None
    rate = minutes / rise
    if not RATE_LIMITS[0] <= rate <= RATE_LIMITS[1]:
        return None
    return {"day": day, "rate": round(rate, 1), "outdoor": None if outdoor is None else round(outdoor, 1)}


def minutes_per_degree(samples: list[dict[str, Any]], outdoor: float | None) -> float | None:
    """Gelernte Minuten je Grad bei dieser Außentemperatur; None, solange zu wenig Messungen da sind."""
    if len(samples) < MIN_SAMPLES:
        return None
    base = median(s["rate"] for s in samples)
    points = [(s["outdoor"], s["rate"]) for s in samples if s.get("outdoor") is not None]
    if outdoor is None or len(points) < 5:
        return base
    temps = [p[0] for p in points]
    if max(temps) - min(temps) < MIN_OUTDOOR_SPREAD:
        return base
    slopes = [
        (y2 - y1) / (x2 - x1)
        for i, (x1, y1) in enumerate(points)
        for x2, y2 in points[i + 1 :]
        if abs(x2 - x1) >= 1
    ]
    if not slopes:
        return base
    # Kälter kann nur länger dauern; höchstens 10 % je Grad
    slope = max(-0.1 * base, min(0.0, median(slopes)))
    # nicht über den gemessenen Bereich hinaus hochrechnen
    x = max(min(temps), min(max(temps), outdoor))
    value = median(y - slope * px for px, y in points) + slope * x
    return max(0.5 * base, min(2 * base, value))


def lead_minutes(rate: float, current: float, target: float) -> int:
    """Vorlauf in Minuten, auf 5 aufgerundet, höchstens MAX_LEAD; 0, wenn es schon warm ist."""
    rise = target - REACHED_GAP - current
    if rise <= 0:
        return 0
    return min(MAX_LEAD, 5 * math.ceil(rise * rate / 5))
