"""Heizzeit je Tag über Wochen vergleichen (ohne Home-Assistant-Abhängigkeiten).

Verglichen wird die Heizzeit je Gradtag: An kalten Tagen muss mehr geheizt werden, das soll nicht
wie ein höherer Verbrauch aussehen. Gradtage nach G20/15: unter 15 °C draußen zählt der Abstand zu 20 °C.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

KEEP_DAYS = 62  # zwei Zeiträume zu 30 Tagen
PERIODS = {7: 5, 30: 18}  # Tage → so viele brauchbare Tage braucht jeder der beiden Zeiträume
FULL_DAY_SECONDS = 20 * 3600  # weniger erfasst: Tag zählt nicht für den Vergleich

# Tag (ISO) → {"valve": s voll offen, "open": s offen, "seen": s erfasst, "vacation": bool}
DayLog = dict[str, dict[str, Any]]


def degree_days(outdoor: float) -> float:
    return 20 - outdoor if outdoor < 15 else 0.0


def prune(log: dict[str, Any], today: date) -> dict[str, Any]:
    oldest = (today - timedelta(days=KEEP_DAYS)).isoformat()
    return {d: v for d, v in log.items() if d >= oldest}


def window(today: date, days: int, back: int = 0) -> list[str]:
    """`days` volle Tage bis gestern; back=1 ist der Zeitraum davor."""
    end = today - timedelta(days=1 + back * days)
    return [(end - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]


def _usable(logs: list[DayLog], outdoor: dict[str, float], day: str) -> bool:
    if day not in outdoor or degree_days(outdoor[day]) <= 0:
        return False
    entries = [log.get(day) for log in logs]
    return all(e and e.get("seen", 0) >= FULL_DAY_SECONDS and not e.get("vacation") for e in entries)


def summarize(logs: list[DayLog], outdoor: dict[str, float], today: date, days: int) -> dict[str, Any]:
    """Summe der letzten `days` Tage und Änderung zum Zeitraum davor (%, um das Wetter bereinigt)."""
    current = window(today, days)
    known = [d for d in current if any(d in log for log in logs)]
    seconds = sum(log[d]["valve"] for log in logs for d in current if d in log)
    result: dict[str, Any] = {"hours": round(seconds / 3600, 1), "days": len(known), "change": None}
    rates = []
    for span in (window(today, days, 1), current):
        usable = [d for d in span if _usable(logs, outdoor, d)]
        if not logs or len(usable) < PERIODS[days]:
            return result
        heat = sum(log[d]["valve"] for log in logs for d in usable)
        rates.append(heat / sum(degree_days(outdoor[d]) for d in usable))
    if rates[0] >= 60:  # sonst wurde kaum geheizt, Prozente wären sinnlos
        result["change"] = round(100 * (rates[1] / rates[0] - 1))
    return result
