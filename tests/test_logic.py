"""Tests für die reine Planungslogik (ohne Home Assistant)."""

from __future__ import annotations

import importlib.util
import pathlib
from datetime import date, datetime, timedelta, timezone

import pytest

_path = pathlib.Path(__file__).parent.parent / "custom_components" / "heating_manager" / "logic.py"
_spec = importlib.util.spec_from_file_location("heating_manager_logic", _path)
logic = importlib.util.module_from_spec(_spec)
import sys

sys.modules["heating_manager_logic"] = logic  # dataclasses braucht den Modulnamen
_spec.loader.exec_module(logic)

TZ = timezone(timedelta(hours=1))
TEMPS = {"comfort": 21.0, "eco": 19.0}


def at(y, m, d, hh, mm=0):
    return datetime(y, m, d, hh, mm, tzinfo=TZ)


@pytest.fixture
def program():
    return logic.parse_program(logic.default_program())


# --- Programm-Prüfung -------------------------------------------------------


def test_default_program_is_valid(program):
    assert set(program) == set(logic.DAYS)
    assert program["mon"][0] == (0, "eco")


def test_first_block_must_start_at_midnight():
    raw = logic.default_program()
    raw["mon"][0]["start"] = "00:30"
    with pytest.raises(ValueError):
        logic.parse_program(raw)


def test_times_must_ascend():
    raw = logic.default_program()
    raw["mon"][2]["start"] = "05:30"  # gleich wie davor
    with pytest.raises(ValueError):
        logic.parse_program(raw)


def test_invalid_stage_and_time():
    raw = logic.default_program()
    raw["tue"][1]["stage"] = "hot"
    with pytest.raises(ValueError):
        logic.parse_program(raw)
    raw = logic.default_program()
    raw["tue"][1]["start"] = "25:00"
    with pytest.raises(ValueError):
        logic.parse_program(raw)


def test_missing_day():
    raw = logic.default_program()
    del raw["sat"]
    with pytest.raises(ValueError):
        logic.parse_program(raw)


def test_adjacent_same_stage_merged():
    raw = logic.default_program()
    raw["mon"] = [
        {"start": "00:00", "stage": "eco"},
        {"start": "06:00", "stage": "eco"},
        {"start": "07:00", "stage": "comfort"},
    ]
    p = logic.parse_program(raw)
    assert p["mon"] == [(0, "eco"), (420, "comfort")]


def test_roundtrip():
    raw = logic.default_program()
    assert logic.program_to_raw(logic.parse_program(raw)) == raw


# --- Stufe und Feiertage ------------------------------------------------------


def test_stage_workday(program):
    # Montag 15.06.2026
    assert logic.stage_at(program, at(2026, 6, 15, 3), frozenset()) == "eco"
    assert logic.stage_at(program, at(2026, 6, 15, 5, 30), frozenset()) == "comfort"
    assert logic.stage_at(program, at(2026, 6, 15, 12), frozenset()) == "eco"
    assert logic.stage_at(program, at(2026, 6, 15, 17), frozenset()) == "comfort"
    assert logic.stage_at(program, at(2026, 6, 15, 23), frozenset()) == "eco"


def test_holiday_behaves_like_sunday(program):
    holiday = frozenset({date(2026, 12, 25)})  # Freitag
    # 06:00 am Freitag normal Komfort, 12:00 normal Eco ...
    assert logic.stage_at(program, at(2026, 12, 25, 12), frozenset()) == "eco"
    # ... am Feiertag gilt Sonntag: 12:00 Komfort, 05:30 noch Nacht
    assert logic.stage_at(program, at(2026, 12, 25, 12), holiday) == "comfort"
    assert logic.stage_at(program, at(2026, 12, 25, 5, 30), holiday) == "eco"


def test_next_change(program):
    when, stage = logic.next_change(program, at(2026, 6, 15, 12), frozenset())
    assert (when, stage) == (at(2026, 6, 15, 16), "comfort")
    # nach dem letzten Block des Tages: nächster Tag
    when, stage = logic.next_change(program, at(2026, 6, 15, 23), frozenset())
    assert when == at(2026, 6, 16, 5, 30) and stage == "comfort"


def test_next_change_skips_same_stage():
    raw = logic.default_program()
    raw["mon"] = [{"start": "00:00", "stage": "eco"}]
    raw["tue"] = [{"start": "00:00", "stage": "eco"}, {"start": "06:00", "stage": "comfort"}]
    p = logic.parse_program(raw)
    when, stage = logic.next_change(p, at(2026, 6, 15, 12), frozenset())
    assert when == at(2026, 6, 16, 6) and stage == "comfort"


# --- Entscheidung ----------------------------------------------------------------


def test_decide_plan(program):
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 6), frozenset())
    assert (d.stage, d.target, d.reason) == ("comfort", 21.0, "plan")


def test_decide_preheat(program):
    # Komfort beginnt 05:30; 45 Minuten Vorlauf -> ab 04:45 schon Komfort
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 4, 44), frozenset(), lead_minutes=45)
    assert d.stage == "eco"
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 4, 45), frozenset(), lead_minutes=45)
    assert d.stage == "comfort"


def test_preheat_does_not_lower_temperature(program):
    # 08:00 beginnt Eco (kühler) - Vorlauf darf nicht vorzeitig absenken
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 7, 30), frozenset(), lead_minutes=45)
    assert d.stage == "comfort"


def test_preheat_across_midnight_uses_next_day_holiday(program):
    holiday = frozenset({date(2026, 12, 25)})  # Feiertag 25.12.: erst 07:00 Komfort
    d = logic.decide(program, TEMPS, at(2026, 12, 24, 23, 59), holiday, lead_minutes=60)
    assert d.stage == "eco"


def test_decide_vacation_caps_to_eco(program):
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 6), frozenset(), vacation=True)
    assert (d.stage, d.target, d.reason) == ("eco", 19.0, "vacation")
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 2), frozenset(), vacation=True)
    assert (d.stage, d.target) == ("eco", 19.0)


def test_decide_away_caps_to_eco(program):
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 17), frozenset(), away=True)
    assert (d.stage, d.reason) == ("eco", "away")


def test_vacation_wins_over_away(program):
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 17), frozenset(), vacation=True, away=True)
    assert d.reason == "vacation"


def test_room_with_eco_above_comfort_edge():
    # Sonderfall: ungewöhnliche Temperaturen verändern nichts an der Logik
    temps = {"comfort": 20.0, "eco": 20.0}
    p = logic.parse_program(logic.default_program())
    d = logic.decide(p, temps, at(2026, 6, 15, 6), frozenset(), away=True)
    assert d.target == 20.0


# --- Fensterpause ------------------------------------------------------------------


def _step(ws, open_, t0, secs, heat=True):
    return logic.window_step(ws, open_, t0 + timedelta(seconds=secs), heat)


def test_window_pause_and_resume():
    t0 = at(2026, 6, 15, 12)
    ws = logic.WindowState()
    assert _step(ws, True, t0, 0) is None
    assert _step(ws, True, t0, 119) is None
    assert _step(ws, True, t0, 120) == "pause"
    assert ws.paused
    assert _step(ws, True, t0, 600) is None  # noch offen
    assert _step(ws, False, t0, 610) is None  # gerade zu
    assert _step(ws, False, t0, 639) is None
    assert _step(ws, False, t0, 640) == "resume"
    assert not ws.paused


def test_window_short_open_no_pause():
    t0 = at(2026, 6, 15, 12)
    ws = logic.WindowState()
    _step(ws, True, t0, 0)
    _step(ws, True, t0, 60)
    assert _step(ws, False, t0, 70) is None
    assert ws.open_since is None
    # neuer Versuch startet bei Null
    _step(ws, True, t0, 100)
    assert _step(ws, True, t0, 200) is None
    assert _step(ws, True, t0, 220) == "pause"


def test_window_no_pause_when_not_heating():
    t0 = at(2026, 6, 15, 12)
    ws = logic.WindowState()
    _step(ws, True, t0, 0, heat=False)
    assert _step(ws, True, t0, 500, heat=False) is None
    assert not ws.paused


def test_window_reopen_during_close_delay_resets():
    t0 = at(2026, 6, 15, 12)
    ws = logic.WindowState()
    _step(ws, True, t0, 0)
    assert _step(ws, True, t0, 120) == "pause"
    _step(ws, False, t0, 130)
    _step(ws, True, t0, 140)  # wieder auf
    assert _step(ws, False, t0, 150) is None
    assert _step(ws, False, t0, 170) is None
    assert _step(ws, False, t0, 180) == "resume"



def test_school_holiday_weekday_uses_saturday(program):
    school = frozenset({date(2026, 6, 15)})  # Montag
    assert logic.day_key(date(2026, 6, 15), frozenset(), school) == "sat"
    # Feiertag geht vor
    assert logic.day_key(date(2026, 6, 15), frozenset({date(2026, 6, 15)}), school) == "sun"
    # Wochenende bleibt wie es ist
    assert logic.day_key(date(2026, 6, 21), frozenset(), frozenset({date(2026, 6, 21)})) == "sun"
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 6), frozenset(), school=school)
    assert d.stage == "eco"


def test_legacy_night_stage_becomes_eco_and_merges():
    raw = logic.default_program()
    raw["mon"] = [
        {"start": "00:00", "stage": "night"},
        {"start": "07:00", "stage": "eco"},
        {"start": "08:00", "stage": "comfort"},
        {"start": "22:00", "stage": "night"},
    ]
    p = logic.parse_program(raw)
    assert p["mon"] == [(0, "eco"), (480, "comfort"), (1320, "eco")]
    assert logic.STAGES == ("comfort", "eco")


def test_decide_vacation_temperature_applies_to_every_stage(program):
    for hour in (2, 6, 17):
        d = logic.decide(program, TEMPS, at(2026, 6, 15, hour), frozenset(), vacation=True, away=True, vacation_temp=15.0)
        assert (d.target, d.reason) == (15.0, "vacation")
    d = logic.decide(program, TEMPS, at(2026, 6, 15, 6), frozenset(), vacation_temp=15.0)
    assert d.reason == "plan" and d.target == TEMPS[d.stage]
