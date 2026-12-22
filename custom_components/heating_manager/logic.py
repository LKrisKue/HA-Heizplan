"""Reine Planungslogik der Heizung (ohne Home-Assistant-Abhängigkeiten).

Alles hier ist bewusst frei von HA-Importen, damit es einzeln getestet werden kann.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

STAGES = ("comfort", "eco")
# Frühere Stufen und worauf sie beim Laden abgebildet werden (bis 1.3: „Nacht“)
LEGACY_STAGES = {"night": "eco"}
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")

DEFAULT_TEMPS: dict[str, float] = {"comfort": 21.0, "eco": 19.0}

# Programm intern: {"mon": [(minute_des_tages, stufe), ...], ...}
Program = dict[str, list[tuple[int, str]]]


def parse_hhmm(value: str) -> int:
    """'06:30' -> 390. Wirft ValueError bei ungültigem Format."""
    try:
        hh, mm = value.split(":")
        h, m = int(hh), int(mm)
    except (ValueError, AttributeError) as err:
        raise ValueError(f"Ungültige Uhrzeit: {value!r}") from err
    if not (0 <= h <= 23 and 0 <= m <= 59):
        raise ValueError(f"Ungültige Uhrzeit: {value!r}")
    return h * 60 + m


def format_hhmm(minute: int) -> str:
    return f"{minute // 60:02d}:{minute % 60:02d}"


def default_program() -> dict[str, list[dict[str, str]]]:
    """Startplan im Speicherformat (für JSON)."""
    workday = [
        {"start": "00:00", "stage": "eco"},
        {"start": "05:30", "stage": "comfort"},
        {"start": "08:00", "stage": "eco"},
        {"start": "16:00", "stage": "comfort"},
        {"start": "22:00", "stage": "eco"},
    ]
    weekend = [
        {"start": "00:00", "stage": "eco"},
        {"start": "07:00", "stage": "comfort"},
        {"start": "22:30", "stage": "eco"},
    ]
    return {
        "mon": list(workday),
        "tue": list(workday),
        "wed": list(workday),
        "thu": list(workday),
        "fri": list(workday),
        "sat": list(weekend),
        "sun": list(weekend),
    }


def parse_program(raw: dict[str, Any]) -> Program:
    """Prüft ein Programm im Speicherformat und liefert die interne Form.

    Regeln: alle sieben Tage vorhanden, erster Block um 00:00, Startzeiten streng
    aufsteigend, Stufen gültig. Aufeinanderfolgende Blöcke mit gleicher Stufe werden
    zusammengefasst.
    """
    if not isinstance(raw, dict):
        raise ValueError("Programm muss ein Objekt sein")
    result: Program = {}
    for day in DAYS:
        blocks = raw.get(day)
        if not isinstance(blocks, list) or not blocks:
            raise ValueError(f"Tag {day} fehlt oder ist leer")
        parsed: list[tuple[int, str]] = []
        last = -1
        for block in blocks:
            if not isinstance(block, dict):
                raise ValueError(f"Ungültiger Block an {day}")
            start = parse_hhmm(block.get("start", ""))
            stage = LEGACY_STAGES.get(block.get("stage"), block.get("stage"))
            if stage not in STAGES:
                raise ValueError(f"Ungültige Stufe {stage!r} an {day}")
            if start <= last:
                raise ValueError(f"Startzeiten an {day} müssen aufsteigen")
            last = start
            if parsed and parsed[-1][1] == stage:
                continue
            parsed.append((start, stage))
        if parsed[0][0] != 0:
            raise ValueError(f"Der erste Block an {day} muss um 00:00 beginnen")
        result[day] = parsed
    return result


def program_to_raw(program: Program) -> dict[str, list[dict[str, str]]]:
    return {
        day: [{"start": format_hhmm(m), "stage": s} for m, s in blocks]
        for day, blocks in program.items()
    }


Days = set[date] | frozenset[date]
NO_DAYS: frozenset[date] = frozenset()


def day_key(d: date, holidays: Days, school: Days = NO_DAYS) -> str:
    """Feiertage wie Sonntag; Ferientage (Mo–Fr) wie Samstag."""
    if d in holidays:
        return "sun"
    if d in school and d.weekday() < 5:
        return "sat"
    return DAYS[d.weekday()]


def stage_at(program: Program, dt: datetime, holidays: Days, school: Days = NO_DAYS) -> str:
    blocks = program[day_key(dt.date(), holidays, school)]
    minute = dt.hour * 60 + dt.minute
    stage = blocks[0][1]
    for start, st in blocks:
        if start <= minute:
            stage = st
        else:
            break
    return stage


def next_change(
    program: Program, dt: datetime, holidays: Days, school: Days = NO_DAYS
) -> tuple[datetime, str] | None:
    """Nächster Zeitpunkt, an dem sich die Stufe ändert (bis 8 Tage voraus)."""
    current = stage_at(program, dt, holidays, school)
    last_stage = current
    for offset in range(0, 9):
        d = dt.date() + timedelta(days=offset)
        for start, st in program[day_key(d, holidays, school)]:
            when = datetime.combine(d, time(start // 60, start % 60), tzinfo=dt.tzinfo)
            if when <= dt:
                continue
            if st != last_stage:
                return when, st
            last_stage = st
    return None


def _hotter(a: str, b: str, temps: dict[str, float]) -> str:
    return a if temps[a] >= temps[b] else b


def cap_to_eco(stage: str, temps: dict[str, float]) -> str:
    """Begrenzt eine Stufe auf höchstens Eco."""
    return stage if temps[stage] <= temps["eco"] else "eco"


@dataclass(frozen=True)
class Decision:
    stage: str
    target: float
    planned_stage: str
    reason: str  # "plan" | "vacation" | "away"


def decide(
    program: Program,
    temps: dict[str, float],
    now: datetime,
    holidays: Days,
    *,
    lead_minutes: int = 0,
    vacation: bool = False,
    away: bool = False,
    school: Days = NO_DAYS,
    vacation_temp: float | None = None,
) -> Decision:
    """Bestimmt Stufe und Solltemperatur.

    Vorheizen: Beginnt in `lead_minutes` Minuten eine wärmere Stufe, gilt sie schon jetzt.
    Urlaub: feste Urlaubstemperatur für alle Räume (ohne sie höchstens Eco).
    Abwesenheit begrenzt auf höchstens Eco.
    """
    now_stage = stage_at(program, now, holidays, school)
    planned = now_stage
    if lead_minutes > 0:
        ahead = stage_at(program, now + timedelta(minutes=lead_minutes), holidays, school)
        planned = _hotter(now_stage, ahead, temps)
    if vacation and vacation_temp is not None:
        stage = cap_to_eco(planned, temps)
        return Decision(stage=stage, target=float(vacation_temp), planned_stage=planned, reason="vacation")
    if vacation:
        stage, reason = cap_to_eco(planned, temps), "vacation"
    elif away:
        stage, reason = cap_to_eco(planned, temps), "away"
    else:
        stage, reason = planned, "plan"
    if stage == planned and reason != "plan":
        reason = "plan"  # Begrenzung hat nichts geändert
    return Decision(stage=stage, target=temps[stage], planned_stage=planned, reason=reason)


@dataclass
class WindowState:
    open_since: datetime | None = None
    closed_since: datetime | None = None
    paused: bool = False


def window_step(
    state: WindowState,
    any_open: bool,
    now: datetime,
    hvac_is_heat: bool,
    *,
    open_delay: int = 120,
    close_delay: int = 30,
) -> str | None:
    """Fensterpause. Verändert `state`; liefert 'pause', 'resume' oder None.

    Entspricht dem bisherigen Blueprint: Pause erst nach `open_delay` Sekunden offen
    und nur, wenn die Heizung auf Heizen steht; Wiederaufnahme, wenn alle Fenster
    `close_delay` Sekunden zu sind.
    """
    if not state.paused:
        state.closed_since = None
        if not any_open:
            state.open_since = None
            return None
        if state.open_since is None:
            state.open_since = now
        if (now - state.open_since).total_seconds() >= open_delay and hvac_is_heat:
            state.paused = True
            return "pause"
        return None
    # pausiert
    state.open_since = None
    if any_open:
        state.closed_since = None
        return None
    if state.closed_since is None:
        state.closed_since = now
    if (now - state.closed_since).total_seconds() >= close_delay:
        state.paused = False
        state.closed_since = None
        return "resume"
    return None
