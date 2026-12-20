"""Rauchtest des Koordinators mit minimalen Home-Assistant-Attrappen.

Ersetzt keinen Test gegen echtes Home Assistant, fängt aber Logik-/Tippfehler im
Zusammenspiel von Koordinator, Fensterpause, Feiertagen und Anwendung der Temperatur.
"""

from __future__ import annotations

import asyncio
import pathlib
import sys
import types
from datetime import date, datetime, timedelta, timezone

import pytest

PKG = pathlib.Path(__file__).parent.parent / "custom_components" / "heizplan"
TZ = timezone(timedelta(hours=1))


def _install_stubs(clock):
    def mod(name, **attrs):
        m = types.ModuleType(name)
        m.__dict__.update(attrs)
        sys.modules[name] = m
        return m

    class _Any:  # generische Platzhalterklasse
        def __class_getitem__(cls, item):
            return cls

    mod("homeassistant")
    mod("homeassistant.config_entries", ConfigEntry=_Any)
    mod(
        "homeassistant.core",
        Event=_Any,
        HomeAssistant=_Any,
        callback=lambda f: f,
    )
    mod("homeassistant.helpers")
    mod(
        "homeassistant.helpers.event",
        async_track_state_change_event=lambda hass, ids, cb: (lambda: None),
        async_track_time_interval=lambda hass, cb, iv: (lambda: None),
    )

    class Store(_Any):
        def __init__(self, hass, version, key):
            self.data = None

        async def async_load(self):
            return self.data

        def async_delay_save(self, fn, delay):
            self.data = fn()

        async def async_save(self, data):
            self.data = data

    mod("homeassistant.helpers.storage", Store=Store)
    mod("homeassistant.util")
    mod(
        "homeassistant.util.dt",
        now=lambda: clock["now"],
        start_of_local_day=lambda d: d.replace(hour=0, minute=0, second=0, microsecond=0),
    )
    sys.modules["homeassistant"].util = sys.modules["homeassistant.util"]
    sys.modules["homeassistant.util"].dt = sys.modules["homeassistant.util.dt"]


class FakeState:
    def __init__(self, state):
        self.state = state


class FakeStates:
    def __init__(self):
        self.d = {}

    def get(self, eid):
        return self.d.get(eid)

    def is_state(self, eid, st):
        s = self.d.get(eid)
        return s is not None and s.state == st


class FakeServices:
    def __init__(self, hass):
        self.hass = hass
        self.calls = []
        self.events = []

    async def async_call(self, domain, service, data, blocking=False, return_response=False):
        self.calls.append((domain, service, data))
        if domain == "calendar":
            return {data["entity_id"]: {"events": self.events}}
        if domain == "climate" and service == "set_hvac_mode":
            self.hass.states.d[data["entity_id"]] = FakeState(data["hvac_mode"])


class FakeHass:
    def __init__(self):
        self.states = FakeStates()
        self.services = FakeServices(self)

    def async_create_task(self, coro):
        coro.close()


class FakeSub:
    def __init__(self, title, data):
        self.title, self.data = title, data


class FakeEntry:
    entry_id = "e1"

    def __init__(self, data, subentries):
        self.data, self.options, self.subentries = data, {}, subentries


@pytest.fixture
def env():
    clock = {"now": datetime(2026, 6, 15, 6, 0, tzinfo=TZ)}  # Montag
    _install_stubs(clock)
    for name in [n for n in sys.modules if n.startswith("heizplan")]:
        del sys.modules[name]
    pkg = types.ModuleType("heizplan")
    pkg.__path__ = [str(PKG)]
    sys.modules["heizplan"] = pkg
    import importlib

    coord_mod = importlib.import_module("heizplan.coordinator")
    hass = FakeHass()
    hass.states.d["climate.bad"] = FakeState("heat")
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("off")
    hass.states.d["person.a"] = FakeState("home")
    entry = FakeEntry(
        {"holiday_entity": "calendar.feiertage", "presence_entities": ["person.a"], "away_delay": 30},
        {
            "r1": FakeSub(
                "Bad",
                {
                    "name": "Bad",
                    "slug": "bathroom",
                    "climate_entity": "climate.bad",
                    "window_entities": ["binary_sensor.bad_fenster"],
                },
            )
        },
    )
    c = coord_mod.HeizplanCoordinator(hass, entry)
    return clock, hass, c


def run(coro):
    return asyncio.new_event_loop().run_until_complete(coro)


def temps_set(hass):
    return [c[2]["temperature"] for c in hass.services.calls if c[:2] == ("climate", "set_temperature")]


def test_start_applies_plan_once(env):
    clock, hass, c = env
    run(c.async_start())
    assert temps_set(hass) == [21.0]  # 06:00 Montag = Komfort
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0]  # nichts doppelt


def test_stage_change_applies_new_temperature(env):
    clock, hass, c = env
    run(c.async_start())
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 19.0]


def test_holiday_from_calendar_uses_sunday_plan(env):
    clock, hass, c = env
    hass.services.events = [{"start": "2026-06-15", "end": "2026-06-16", "summary": "Feiertag"}]
    run(c.async_start())
    assert c.holiday_today
    # Sonntagsplan: 06:00 noch Nacht
    assert temps_set(hass) == [17.0]


def test_window_pause_and_resume(env):
    clock, hass, c = env
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(seconds=130)
    run(c._async_evaluate())
    assert hass.states.d["climate.bad"].state == "off"
    assert c.rooms["r1"].window.paused
    # während der Pause keine Temperatur schreiben, auch nicht bei Stufenwechsel
    clock["now"] = datetime(2026, 6, 15, 8, 30, tzinfo=TZ)
    n = len(temps_set(hass))
    run(c._async_evaluate())
    assert len(temps_set(hass)) == n
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("off")
    run(c._async_evaluate())
    clock["now"] += timedelta(seconds=31)
    run(c._async_evaluate())
    assert hass.states.d["climate.bad"].state == "heat"
    # Nach Wiederaufnahme wird der inzwischen geänderte Plan angewendet (Eco 19)
    assert temps_set(hass)[-1] == 19.0


def test_away_after_delay_caps_to_eco(env):
    clock, hass, c = env
    run(c.async_start())
    hass.states.d["person.a"] = FakeState("not_home")
    run(c._async_evaluate())
    assert not c.away
    clock["now"] += timedelta(minutes=31)
    run(c._async_evaluate())
    assert c.away
    assert temps_set(hass)[-1] == 19.0


def test_vacation_until_ends_next_day(env):
    clock, hass, c = env
    run(c.async_start())
    run(c.async_set_vacation(True, date(2026, 6, 15)))
    assert temps_set(hass)[-1] == 19.0
    clock["now"] = datetime(2026, 6, 16, 6, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert not c.vacation_active
    assert temps_set(hass)[-1] == 21.0


def test_manual_off_is_respected(env):
    clock, hass, c = env
    run(c.async_start())
    hass.states.d["climate.bad"] = FakeState("off")
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)
    n = len(temps_set(hass))
    run(c._async_evaluate())
    assert len(temps_set(hass)) == n  # nichts auf ein ausgeschaltetes Gerät


def test_plan_off_does_nothing_and_on_reapplies(env):
    clock, hass, c = env
    run(c.async_start())
    run(c.async_set_active("r1", False))
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)
    n = len(temps_set(hass))
    run(c._async_evaluate())
    assert len(temps_set(hass)) == n
    run(c.async_set_active("r1", True))
    assert temps_set(hass)[-1] == 19.0


def test_set_program_validates(env):
    clock, hass, c = env
    run(c.async_start())
    with pytest.raises(ValueError):
        run(c.async_set_program("r1", {"mon": []}))


def test_persistence_keeps_pause_flag(env):
    clock, hass, c = env
    run(c.async_start())
    c.rooms["r1"].window.paused = True
    saved = c._serialize()
    assert saved["rooms"]["r1"]["paused"] is True


def test_holiday_retry_after_failed_start(env):
    """Kalender beim Start noch nicht geladen: nach einer Minute neuer Versuch."""
    clock, hass, c = env
    hass.services.events = [{"start": "2026-06-15", "end": "2026-06-16", "summary": "Feiertag"}]
    real_call = hass.services.async_call
    state = {"fail": True}

    async def flaky(domain, service, data, blocking=False, return_response=False):
        if domain == "calendar" and state["fail"]:
            raise RuntimeError("Action calendar.get_events not found")
        return await real_call(domain, service, data, blocking, return_response)

    hass.services.async_call = flaky
    run(c.async_start())
    assert not c.holiday_today
    state["fail"] = False
    clock["now"] += timedelta(seconds=30)
    run(c._async_evaluate())
    assert not c.holiday_today  # noch innerhalb der Wartezeit
    clock["now"] += timedelta(seconds=31)
    run(c._async_evaluate())
    assert c.holiday_today


def test_room_sensors_are_read_for_display(env):
    clock, hass, c = env
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "name": "Bad ", "temperature_entity": "sensor.bad_temp",
                "humidity_entity": "sensor.bad_feuchte"}
    hass.states.d["sensor.bad_temp"] = FakeState("20.5")
    hass.states.d["sensor.bad_feuchte"] = FakeState("unavailable")
    run(c.async_start())
    room = c.as_dict()["rooms"][0]
    assert room["name"] == "Bad"
    assert room["current_temperature"] == 20.5
    assert room["current_humidity"] is None
    hass.states.d["sensor.bad_feuchte"] = FakeState("58")
    run(c._async_evaluate())
    assert c.as_dict()["rooms"][0]["current_humidity"] == 58.0
    # Anzeige ändert nichts an der Regelung
    assert temps_set(hass) == [21.0]
