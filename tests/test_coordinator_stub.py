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

PKG = pathlib.Path(__file__).parent.parent / "custom_components" / "heating_manager"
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
    import enum

    class CoreState(enum.Enum):
        not_running = "NOT_RUNNING"
        starting = "STARTING"
        running = "RUNNING"

    mod(
        "homeassistant.core",
        Event=_Any,
        HomeAssistant=_Any,
        CoreState=CoreState,
        callback=lambda f: f,
    )
    mod("homeassistant.const", EVENT_HOMEASSISTANT_STARTED="homeassistant_started")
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
    def __init__(self, state, attributes=None):
        self.state = state
        self.attributes = attributes or {}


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
        self.events_by = {}

    async def async_call(self, domain, service, data, blocking=False, return_response=False):
        self.calls.append((domain, service, data))
        if domain == "calendar":
            eid = data["entity_id"]
            return {eid: {"events": self.events_by.get(eid, self.events)}}
        if domain == "climate" and service == "set_hvac_mode":
            self.hass.states.d[data["entity_id"]] = FakeState(data["hvac_mode"])
        if domain == "number" and service == "set_value":
            old = self.hass.states.d.get(data["entity_id"])
            self.hass.states.d[data["entity_id"]] = FakeState(str(data["value"]), old.attributes if old else {})


class FakeHass:
    def __init__(self):
        self.states = FakeStates()
        self.services = FakeServices(self)
        self.data = {}

    def async_create_task(self, coro):
        coro.close()


class FakeSub:
    def __init__(self, title, data, subentry_type="room"):
        self.title, self.data, self.subentry_type = title, data, subentry_type


class FakeEntry:
    entry_id = "e1"

    def __init__(self, data, subentries):
        self.data, self.options, self.subentries = data, {}, subentries


@pytest.fixture
def env():
    clock = {"now": datetime(2026, 6, 15, 6, 0, tzinfo=TZ)}  # Montag
    _install_stubs(clock)
    for name in [n for n in sys.modules if n.startswith("heating_manager")]:
        del sys.modules[name]
    pkg = types.ModuleType("heating_manager")
    pkg.__path__ = [str(PKG)]
    sys.modules["heating_manager"] = pkg
    import importlib

    coord_mod = importlib.import_module("heating_manager.coordinator")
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
    c = coord_mod.HeatingCoordinator(hass, entry)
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
    assert temps_set(hass) == [19.0]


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


def test_vacation_stays_on_until_turned_off(env):
    clock, hass, c = env
    run(c.async_start())
    run(c.async_set_vacation(True))
    assert temps_set(hass)[-1] == 16.0  # Standard-Urlaubstemperatur
    clock["now"] = datetime(2026, 6, 25, 6, 0, tzinfo=TZ)  # zehn Tage später
    run(c._async_evaluate())
    assert c.vacation_active
    assert temps_set(hass)[-1] == 16.0
    run(c.async_set_vacation(False))
    assert temps_set(hass)[-1] == 21.0


def test_old_stored_vacation_date_is_dropped(env):
    clock, hass, c = env
    c._store.data = {"vacation": {"active": True, "until": "2026-06-10"}}
    run(c.async_start())
    assert c.vacation_active  # früher wäre er wegen des Datums ausgegangen
    assert c.as_dict()["vacation"]["until"] is None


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



def test_resume_rewrites_plan_even_if_unchanged(env):
    """Nach der Fensterpause wird der Planwert neu geschrieben, auch ohne Planwechsel."""
    clock, hass, c = env
    run(c.async_start())
    assert temps_set(hass) == [21.0]
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(seconds=121)
    run(c._async_evaluate())
    assert c.rooms["r1"].window.paused
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("off")
    run(c._async_evaluate())
    clock["now"] += timedelta(seconds=31)
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 21.0]


def test_rewrite_after_thermostat_was_unavailable(env):
    clock, hass, c = env
    run(c.async_start())
    hass.states.d["climate.bad"] = FakeState("unavailable")
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0]
    hass.states.d["climate.bad"] = FakeState("heat")
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 21.0]
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 21.0]  # nur einmal


def test_problem_after_ten_minutes(env):
    clock, hass, c = env
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "temperature_entity": "sensor.bad_temp"}
    hass.states.d["sensor.bad_temp"] = FakeState("20.0")
    run(c.async_start())
    assert not c.rooms["r1"].problem
    hass.states.d["sensor.bad_temp"] = FakeState("unavailable")
    run(c._async_evaluate())
    assert not c.rooms["r1"].problem
    assert c.rooms["r1"].problems == ("temperature_sensor",)
    clock["now"] += timedelta(minutes=10)
    run(c._async_evaluate())
    assert c.rooms["r1"].problem
    hass.states.d["sensor.bad_temp"] = FakeState("20.0")
    run(c._async_evaluate())
    assert not c.rooms["r1"].problem


def test_school_holidays_use_saturday_plan_only_for_opted_rooms(env):
    clock, hass, c = env
    c.entry.data["school_holiday_entity"] = "calendar.schulferien"
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "school_holidays_weekend": True}
    hass.services.events_by = {"calendar.schulferien": [{"start": "2026-06-15", "end": "2026-06-20", "summary": "Ferien"}]}
    run(c.async_start())
    assert c.school_today
    # Montag 06:00 in den Ferien: Samstagsplan -> noch Nacht (17)
    assert temps_set(hass) == [19.0]


def test_school_holidays_ignored_without_option(env):
    clock, hass, c = env
    c.entry.data["school_holiday_entity"] = "calendar.schulferien"
    hass.services.events_by = {"calendar.schulferien": [{"start": "2026-06-15", "end": "2026-06-20", "summary": "Ferien"}]}
    run(c.async_start())
    assert temps_set(hass) == [21.0]


def test_offset_display_and_set(env):
    clock, hass, c = env
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "offset_entity": "number.bad_offset"}
    hass.states.d["number.bad_offset"] = FakeState("0.0", {"min": -2.5, "max": 2.5, "step": 0.1})
    run(c.async_start())
    room = c.as_dict()["rooms"][0]
    assert room["offset"] == 0.0 and room["offset_limits"] == [-2.5, 2.5, 0.1]
    run(c.async_set_offset("r1", -0.5))
    assert c.as_dict()["rooms"][0]["offset"] == -0.5


def test_copy_program_and_diagnostics(env):
    clock, hass, c = env
    c.entry.subentries["r2"] = FakeSub(
        "Küche", {"name": "Küche", "slug": "kitchen", "climate_entity": "climate.kueche"}
    )
    hass.states.d["climate.kueche"] = FakeState("heat")
    run(c.async_start())
    prog = c.rooms["r1"].raw_program
    prog = {**prog, "mon": [{"start": "00:00", "stage": "eco"}]}
    run(c.async_set_program("r1", prog))
    run(c.async_copy_program("r1", ["r2"]))
    assert c.rooms["r2"].raw_program["mon"] == [{"start": "00:00", "stage": "eco"}]
    diag = c.diagnostics()
    assert diag["rooms"][0]["runtime"]["last_applied"] is not None
    assert "holidays" in diag


def test_window_delays_per_room(env):
    clock, hass, c = env
    run(c.async_start())
    room = c.rooms["r1"]
    assert (room.open_delay, room.close_delay) == (120, 30)  # Standard aus den Optionen
    run(c.async_set_window_delays("r1", open_delay=30, close_delay=10))
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(seconds=31)
    run(c._async_evaluate())
    assert room.window.paused  # schon nach 30 s statt 2 min
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("off")
    run(c._async_evaluate())
    clock["now"] += timedelta(seconds=11)
    run(c._async_evaluate())
    assert not room.window.paused
    saved = c._serialize()["rooms"]["r1"]
    assert (saved["open_delay"], saved["close_delay"]) == (30, 10)
    d = c.as_dict()["rooms"][0]
    assert d["has_windows"] and d["window_open_delay"] == 30


def test_room_order_is_stored_and_applied(env):
    clock, hass, c = env
    c.entry.subentries["r2"] = FakeSub("Küche", {"name": "Küche", "slug": "kitchen", "climate_entity": "climate.kueche"})
    c.entry.subentries["r3"] = FakeSub("Arbeitszimmer", {"name": "Arbeitszimmer", "slug": "office", "climate_entity": "climate.az"})
    hass.states.d["climate.kueche"] = FakeState("heat")
    hass.states.d["climate.az"] = FakeState("heat")
    run(c.async_start())
    # ohne Reihenfolge: nach Name
    assert [r["name"] for r in c.as_dict()["rooms"]] == ["Arbeitszimmer", "Bad", "Küche"]
    run(c.async_set_room_order(["r2", "r1"]))  # unvollständig: Rest hinten
    assert [r["id"] for r in c.as_dict()["rooms"]] == ["r2", "r1", "r3"]
    assert c._serialize()["room_order"] == ["r2", "r1", "r3"]
    run(c.async_set_room_order(["xx", "r3"]))  # Unbekannte ignorieren
    assert [r["id"] for r in c.as_dict()["rooms"]][0] == "r3"


def _notifies(hass):
    return [c[2] for c in hass.services.calls if c[:2] == ("script", "turn_on")]


def _vent_env(env, **extra):
    clock, hass, c = env
    c.entry.data.update(
        {
            "notify_script": "script.notify_people_home",
            "outdoor_temperature_entity": "sensor.draussen",
            "airing_auto": False,
            **extra,
        }
    )
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "humidity_entity": "sensor.bad_feuchte"}
    hass.states.d["sensor.draussen"] = FakeState("4.6")
    hass.states.d["sensor.bad_feuchte"] = FakeState("55")
    clock["now"] = datetime(2026, 6, 15, 12, 0, tzinfo=TZ)
    return clock, hass, c


def test_window_open_too_long_notifies_once(env):
    clock, hass, c = _vent_env(env)
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=14)
    run(c._async_evaluate())
    assert not c.rooms["r1"].window_alert and _notifies(hass) == []
    clock["now"] += timedelta(minutes=1)
    run(c._async_evaluate())
    assert c.rooms["r1"].window_alert
    n = _notifies(hass)
    assert len(n) == 1
    v = n[0]["variables"]
    assert v["title"] == "Bad: Fenster offen"
    assert v["message"] == "binary_sensor.bad_fenster ist seit 15 Minuten offen, draußen sind es 5 °C."
    assert v["tag"] == "window_bathroom" and v["url"] == "/lovelace/bathroom"
    clock["now"] += timedelta(minutes=5)
    run(c._async_evaluate())
    assert len(_notifies(hass)) == 1  # nicht wiederholen
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("off")
    run(c._async_evaluate())
    assert not c.rooms["r1"].window_alert


def test_window_alert_not_when_warm_outside(env):
    clock, hass, c = _vent_env(env)
    hass.states.d["sensor.draussen"] = FakeState("14")
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=20)
    run(c._async_evaluate())
    assert not c.rooms["r1"].window_alert and _notifies(hass) == []


def test_quiet_hours_delay_notification_until_morning(env):
    clock, hass, c = _vent_env(env)
    clock["now"] = datetime(2026, 6, 15, 23, 0, tzinfo=TZ)
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=20)
    run(c._async_evaluate())
    assert c.rooms["r1"].window_alert and _notifies(hass) == []  # Sensor ja, Nachricht nein
    clock["now"] = datetime(2026, 6, 16, 7, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert len(_notifies(hass)) == 1


def test_humidity_alert_with_hysteresis(env):
    clock, hass, c = _vent_env(env)
    run(c.async_start())
    hass.states.d["sensor.bad_feuchte"] = FakeState("66")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=10)
    run(c._async_evaluate())
    assert c.rooms["r1"].humidity_alert
    n = _notifies(hass)
    assert n[-1]["variables"]["title"] == "Bad lüften"
    assert n[-1]["variables"]["message"] == "Luftfeuchte 66 % – bitte kurz stoßlüften."
    # kurz unter 65, aber nicht unter 63: kein neuer Hinweis beim nächsten Überschreiten
    hass.states.d["sensor.bad_feuchte"] = FakeState("64")
    run(c._async_evaluate())
    hass.states.d["sensor.bad_feuchte"] = FakeState("66")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=10)
    run(c._async_evaluate())
    assert len(_notifies(hass)) == 1
    # deutlich gesunken, dann wieder hoch: neuer Hinweis
    hass.states.d["sensor.bad_feuchte"] = FakeState("60")
    run(c._async_evaluate())
    hass.states.d["sensor.bad_feuchte"] = FakeState("70")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=10)
    run(c._async_evaluate())
    assert len(_notifies(hass)) == 2


def test_no_script_means_sensor_only(env):
    clock, hass, c = _vent_env(env, notify_script=None)
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=16)
    run(c._async_evaluate())
    assert c.rooms["r1"].window_alert and _notifies(hass) == []



def _push(hass):
    return [(c[1], c[2]) for c in hass.services.calls if c[0] == "notify"]


def _open_window_long(clock, hass, c):
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    clock["now"] += timedelta(minutes=16)
    run(c._async_evaluate())


def test_recipients_get_push_by_presence_and_type(env):
    clock, hass, c = _vent_env(env, notify_script=None)
    c.entry.subentries["n1"] = FakeSub("Kris", {"notify_action": "notify.mobile_app_iphone_kris",
        "person_entity": "person.kris", "only_when_home": True, "alerts": ["window", "humidity"]}, "recipient")
    c.entry.subentries["n2"] = FakeSub("Franzi", {"notify_action": "notify.mobile_app_iphone_franzi",
        "person_entity": "person.franzi", "only_when_home": True, "alerts": ["window"]}, "recipient")
    c.entry.subentries["n3"] = FakeSub("Tablet", {"notify_action": "notify.mobile_app_tablet",
        "alerts": ["humidity"]}, "recipient")
    hass.states.d["person.kris"] = FakeState("home")
    hass.states.d["person.franzi"] = FakeState("not_home")
    _open_window_long(clock, hass, c)
    assert "n1" not in c.rooms  # Empfänger sind keine Räume
    pushes = _push(hass)
    assert [svc for svc, _ in pushes] == ["mobile_app_iphone_kris"]  # Franzi weg, Tablet nur Feuchte
    data = pushes[0][1]
    assert data["title"] == "Bad: Fenster offen"
    assert data["data"] == {"tag": "window_bathroom", "url": "/lovelace/bathroom", "group": "hinweise"}


def test_recipient_without_person_always_gets_it(env):
    clock, hass, c = _vent_env(env, notify_script=None)
    c.entry.subentries["n1"] = FakeSub("Tablet", {"notify_action": "notify.mobile_app_tablet",
        "only_when_home": True, "alerts": ["window"]}, "recipient")
    _open_window_long(clock, hass, c)
    assert [svc for svc, _ in _push(hass)] == ["mobile_app_tablet"]



def test_airing_duration_follows_outdoor_temperature(env):
    clock, hass, c = _vent_env(env, airing_auto=True)  # draußen 4,6 °C -> 8 min
    run(c.async_start())
    hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    run(c._async_evaluate())
    assert c.rooms["r1"].airing_minutes == 8
    clock["now"] += timedelta(minutes=7)
    run(c._async_evaluate())
    assert not c.rooms["r1"].window_alert
    clock["now"] += timedelta(minutes=1)
    run(c._async_evaluate())
    assert c.rooms["r1"].window_alert
    assert "seit 8 Minuten offen" in _notifies(hass)[-1]["variables"]["message"]


def test_dew_point_and_valve(env):
    clock, hass, c = env
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "temperature_entity": "sensor.t", "humidity_entity": "sensor.h"}
    hass.states.d["sensor.t"] = FakeState("21.5")
    hass.states.d["sensor.h"] = FakeState("53")
    run(c.async_start())
    room = c.as_dict()["rooms"][0]
    assert room["dew_point"] == 11.5


def test_valve_exercise_in_summer(env):
    clock, hass, c = env
    c.entry.data["valve_exercise"] = True
    clock["now"] = datetime(2026, 6, 17, 10, 59, tzinfo=TZ)  # Mittwoch
    run(c.async_start())
    first = temps_set(hass)[-1]
    clock["now"] = datetime(2026, 6, 17, 11, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert temps_set(hass)[-1] == 30.0
    clock["now"] = datetime(2026, 6, 17, 11, 3, tzinfo=TZ)
    run(c._async_evaluate())
    assert temps_set(hass)[-1] == first  # Planwert wieder da


def test_no_valve_exercise_in_winter(env):
    clock, hass, c = env
    c.entry.data["valve_exercise"] = True
    clock["now"] = datetime(2026, 12, 16, 11, 1, tzinfo=TZ)  # Mittwoch im Dezember
    run(c.async_start())
    assert 30.0 not in temps_set(hass)


# ---------------------------------------------------------------------- Handwert


def _set_manual(hass, value):
    hass.states.d["climate.bad"] = FakeState("heat", {"temperature": value})


def test_manual_value_held_until_next_plan_change(env):
    clock, hass, c = env
    run(c.async_start())  # 06:00 Komfort 21
    clock["now"] = datetime(2026, 6, 15, 6, 1, tzinfo=TZ)
    _set_manual(hass, 23.0)
    run(c._async_evaluate())
    assert c.rooms["r1"].manual_target is None  # Schonfrist nach dem Schreiben
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    run(c._async_evaluate())
    room = c.rooms["r1"]
    assert room.manual_target == 23.0 and room.manual_mode == "next"
    assert c.as_dict()["rooms"][0]["manual"]["target"] == 23.0
    clock["now"] = datetime(2026, 6, 15, 7, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0]  # nicht überschrieben
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)  # Eco
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 19.0]
    assert c.rooms["r1"].manual_target is None


def test_manual_with_fixed_duration(env):
    clock, hass, c = env
    c.entry.options = {**c.entry.data, "manual_hold": "120"}
    run(c.async_start())
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    _set_manual(hass, 23.0)
    run(c._async_evaluate())
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)  # Plan wechselt, Handwert gilt noch
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0]
    clock["now"] = datetime(2026, 6, 15, 8, 10, tzinfo=TZ)
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 19.0]


def test_manual_keep_and_reset(env):
    clock, hass, c = env
    c.entry.options = {**c.entry.data, "manual_hold": "keep"}
    run(c.async_start())
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    _set_manual(hass, 22.5)
    run(c._async_evaluate())
    clock["now"] = datetime(2026, 6, 15, 12, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0]
    run(c.async_reset_manual("r1"))
    assert temps_set(hass) == [21.0, 19.0]
    assert c.rooms["r1"].manual_target is None


def test_manual_rewritten_after_thermostat_outage_and_survives_restart(env):
    clock, hass, c = env
    run(c.async_start())
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    _set_manual(hass, 23.0)
    run(c._async_evaluate())
    hass.states.d["climate.bad"] = FakeState("unavailable")
    run(c._async_evaluate())
    hass.states.d["climate.bad"] = FakeState("heat", {"temperature": 20.0})
    run(c._async_evaluate())
    assert temps_set(hass) == [21.0, 23.0]  # Handwert, nicht Plan
    stored = c._serialize()["rooms"]["r1"]["manual"]
    assert stored["target"] == 23.0


def test_manual_ends_when_everyone_leaves(env):
    clock, hass, c = env
    run(c.async_start())
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    _set_manual(hass, 23.0)
    run(c._async_evaluate())
    hass.states.d["person.a"] = FakeState("not_home")
    run(c._async_evaluate())
    clock["now"] = datetime(2026, 6, 15, 6, 45, tzinfo=TZ)
    run(c._async_evaluate())
    assert c.rooms["r1"].manual_target is None
    assert temps_set(hass)[-1] == 19.0  # weg: höchstens Eco


def test_setting_back_to_plan_value_ends_manual(env):
    clock, hass, c = env
    run(c.async_start())
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    _set_manual(hass, 23.0)
    run(c._async_evaluate())
    _set_manual(hass, 21.0)
    run(c._async_evaluate())
    assert c.rooms["r1"].manual_target is None
    assert temps_set(hass) == [21.0]


# ---------------------------------------------------------------------- Batterie / Störungen


def test_low_battery_is_problem_and_pushed_once(env):
    clock, hass, c = env
    c.entry.subentries["n1"] = FakeSub("Kris", {"notify_action": "notify.mobile_app_iphone_kris",
        "alerts": ["problem"]}, "recipient")
    c.entry.subentries["n2"] = FakeSub("Franzi", {"notify_action": "notify.mobile_app_iphone_franzi",
        "alerts": ["window"]}, "recipient")
    clock["now"] = datetime(2026, 6, 15, 9, 0, tzinfo=TZ)
    run(c.async_start())
    c.rooms["r1"].battery_entities = ("sensor.bad_heizung_batterie",)
    hass.states.d["sensor.bad_heizung_batterie"] = FakeState("15", {})
    run(c._async_evaluate())
    assert c.rooms["r1"].battery == 15.0 and not c.rooms["r1"].problem
    clock["now"] = datetime(2026, 6, 15, 9, 11, tzinfo=TZ)
    run(c._async_evaluate())
    run(c._async_evaluate())
    pushes = [(s, d) for dom, s, d in hass.services.calls if dom == "notify"]
    assert [s for s, _ in pushes] == ["mobile_app_iphone_kris"]
    assert "Batterie schwach (15 %" in pushes[0][1]["message"]
    assert c.as_dict()["rooms"][0]["problems"] == ["battery"]
    # Batterie getauscht -> Störung weg, beim nächsten Mal wieder Push
    hass.states.d["sensor.bad_heizung_batterie"] = FakeState("100", {})
    run(c._async_evaluate())
    assert not c.rooms["r1"].problem and c.rooms["r1"].problem_notified == ()


# ---------------------------------------------------------------------- wird nicht warm / Heizzeit / Start


def test_underheat_after_an_hour_with_hint_and_push(env):
    clock, hass, c = env
    c.entry.subentries["n1"] = FakeSub("Kris", {"notify_action": "notify.mobile_app_iphone_kris"}, "recipient")
    clock["now"] = datetime(2026, 6, 15, 16, 0, tzinfo=TZ)  # Komfort 21
    run(c.async_start())
    room = c.rooms["r1"]
    room.temp_sensor = "sensor.bad_temp"
    room.valve_entity = "sensor.bad_ventil"
    hass.states.d["sensor.bad_temp"] = FakeState("20.0")
    hass.states.d["sensor.bad_ventil"] = FakeState("18")
    run(c._async_evaluate())
    clock["now"] = datetime(2026, 6, 15, 16, 59, tzinfo=TZ)
    run(c._async_evaluate())
    assert not room.underheat
    clock["now"] = datetime(2026, 6, 15, 17, 0, tzinfo=TZ)
    run(c._async_evaluate())
    run(c._async_evaluate())
    assert room.underheat
    pushes = [d for dom, s, d in hass.services.calls if dom == "notify"]
    assert len(pushes) == 1
    assert pushes[0]["title"] == "Bad: wird nicht warm"
    assert "20,0 °C statt 21,0 °C" in pushes[0]["message"] and "nur bis 18 %" in pushes[0]["message"]
    d = c.as_dict()["rooms"][0]
    assert d["underheat"] and d["heating"] is True
    # 20,9 °C: noch innerhalb der Hysterese -> bleibt
    hass.states.d["sensor.bad_temp"] = FakeState("20.7")
    run(c._async_evaluate())
    assert room.underheat
    hass.states.d["sensor.bad_temp"] = FakeState("20.9")
    run(c._async_evaluate())
    assert not room.underheat and not room.underheat_notified


def test_no_underheat_in_eco_or_window_pause(env):
    clock, hass, c = env
    clock["now"] = datetime(2026, 6, 15, 9, 0, tzinfo=TZ)  # Eco 19
    run(c.async_start())
    room = c.rooms["r1"]
    room.temp_sensor = "sensor.bad_temp"
    hass.states.d["sensor.bad_temp"] = FakeState("17.0")
    run(c._async_evaluate())
    clock["now"] = datetime(2026, 6, 15, 11, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert not room.underheat and room.underheat_since is None


def test_heating_hours_counted_and_reset_at_midnight(env):
    clock, hass, c = env
    clock["now"] = datetime(2026, 6, 15, 22, 0, tzinfo=TZ)
    run(c.async_start())
    room = c.rooms["r1"]
    room.valve_entity = "sensor.bad_ventil"
    hass.states.d["sensor.bad_ventil"] = FakeState("40")
    run(c._async_evaluate())
    for minute in range(1, 61):  # eine Stunde offen, Auswertung jede Minute
        clock["now"] = datetime(2026, 6, 15, 22, 0, tzinfo=TZ) + timedelta(minutes=minute)
        run(c._async_evaluate())
    hass.states.d["sensor.bad_ventil"] = FakeState("0")
    clock["now"] = datetime(2026, 6, 15, 23, 1, 30, tzinfo=TZ)
    run(c._async_evaluate())
    clock["now"] = datetime(2026, 6, 15, 23, 30, tzinfo=TZ)
    run(c._async_evaluate())
    assert abs(room.heat_seconds - 3690) < 1  # 60 min + 90 s bis zur Meldung „zu“
    assert c.as_dict()["rooms"][0]["heating_hours_today"] == 1.02
    assert c._serialize()["rooms"]["r1"]["heat"]["seconds"] == 3690
    # nach Öffnung gewichtet: 3690 s bei 40 % = 1476 s „voll offen“
    assert abs(room.valve_seconds - 1476) < 1
    d = c.as_dict()["rooms"][0]
    assert d["valve_hours_today"] == 0.41 and d["valve_avg_today"] == 40
    assert c._serialize()["rooms"]["r1"]["heat"]["valve_seconds"] == 1476
    clock["now"] = datetime(2026, 6, 16, 0, 0, 30, tzinfo=TZ)
    run(c._async_evaluate())
    assert room.heat_seconds == 0 and room.valve_seconds == 0


def test_calendars_loaded_after_home_assistant_started(env):
    clock, hass, c = env
    sys.modules["homeassistant.core"].CoreState  # vorhanden
    hass.state = sys.modules["homeassistant.core"].CoreState.starting
    listeners = {}

    class Bus:
        def async_listen_once(self, event, cb):
            listeners[event] = cb
            return lambda: None

    hass.bus = Bus()
    run(c.async_start())
    assert not any(dom == "calendar" for dom, s, d in hass.services.calls)
    assert "homeassistant_started" in listeners
    hass.state = sys.modules["homeassistant.core"].CoreState.running
    run(listeners["homeassistant_started"](None))
    assert any(dom == "calendar" for dom, s, d in hass.services.calls)


# ---------------------------------------------------------------------- Handwert aus der Oberfläche


def test_set_manual_from_panel_and_quick_stage(env):
    clock, hass, c = env
    run(c.async_start())  # 06:00 Komfort 21
    run(c.async_set_manual("r1", target=22.5))
    room = c.rooms["r1"]
    assert room.manual_target == 22.5 and room.manual_mode == "next"
    assert temps_set(hass)[-1] == 22.5
    # Schnellwahl Eco bis zum nächsten Wechsel
    run(c.async_set_manual("r1", stage="eco"))
    assert room.manual_target == 19 and temps_set(hass)[-1] == 19.0
    # nächster Planwechsel 08:00 (Eco) -> Planwert gleich, Handwert endet
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)
    run(c._async_evaluate())
    assert room.manual_target is None


def test_set_manual_to_plan_value_is_reset(env):
    clock, hass, c = env
    run(c.async_start())
    run(c.async_set_manual("r1", target=23))
    run(c.async_set_manual("r1", target=21))
    assert c.rooms["r1"].manual_target is None
    assert temps_set(hass)[-1] == 21.0


def test_own_write_seen_by_concurrent_evaluation_is_not_manual(env):
    """22:00-Fall: Während des Schreibens meldet das Thermostat schon den neuen Wert und eine
    zweite Auswertung läuft an – das darf kein Handwert werden."""
    import asyncio

    clock, hass, c = env
    hass.states.d["climate.bad"] = FakeState("heat", {"temperature": 21.0})
    run(c.async_start())  # 06:00 Komfort 21
    clock["now"] = datetime(2026, 6, 15, 8, 0, tzinfo=TZ)  # Eco 19
    orig = hass.services.async_call
    tasks = []

    async def call(domain, service, data, blocking=False, return_response=False):
        if domain == "climate" and service == "set_temperature":
            hass.states.d["climate.bad"] = FakeState("heat", {"temperature": data["temperature"]})
            tasks.append(asyncio.ensure_future(c._async_evaluate()))  # Zustandsänderung löst Auswertung aus
            await asyncio.sleep(0)
        return await orig(domain, service, data, blocking, return_response)

    hass.services.async_call = call

    async def go():
        await c._async_evaluate()
        await asyncio.gather(*tasks)

    run(go())
    assert temps_set(hass)[-1] == 19.0
    assert c.rooms["r1"].manual_target is None


def test_reported_plan_value_never_becomes_manual(env):
    clock, hass, c = env
    run(c.async_start())  # schreibt 21
    room = c.rooms["r1"]
    room.last_applied = 23.0  # z. B. veralteter Speicherstand
    room.last_written_at = None
    hass.states.d["climate.bad"] = FakeState("heat", {"temperature": 21.0})
    clock["now"] = datetime(2026, 6, 15, 6, 10, tzinfo=TZ)
    run(c._async_evaluate())
    assert room.manual_target is None and room.last_applied == 21.0


def test_vacation_uses_configured_temperature_in_all_rooms(env):
    clock, hass, c = env
    c.entry.options = {**c.entry.data, "vacation_temp": 14.5}
    run(c.async_start())
    assert temps_set(hass)[-1] == 21.0
    run(c.async_set_vacation(True))
    assert temps_set(hass)[-1] == 14.5
    d = c.as_dict()
    assert d["vacation"]["temperature"] == 14.5
    assert d["rooms"][0]["reason"] == "vacation" and d["rooms"][0]["target"] == 14.5
    assert c.rooms["r1"].manual_target is None
    run(c.async_set_vacation(False))
    assert temps_set(hass)[-1] == 21.0


def test_valve_hours_weight_changing_openings_and_survive_restart(env):
    clock, hass, c = env
    t0 = datetime(2026, 6, 15, 10, 0, tzinfo=TZ)
    clock["now"] = t0
    run(c.async_start())
    room = c.rooms["r1"]
    room.valve_entity = "sensor.bad_ventil"
    hass.states.d["sensor.bad_ventil"] = FakeState("10")
    run(c._async_evaluate())
    for minute in range(1, 121):  # 1 h bei 10 %, dann 1 h bei 100 %
        if minute == 61:
            hass.states.d["sensor.bad_ventil"] = FakeState("100")
        clock["now"] = t0 + timedelta(minutes=minute)
        run(c._async_evaluate())
    # 60 min × 10 % + 60 min × 100 % (der Wechsel zählt ab der Minute, in der er gemeldet wurde)
    assert abs(room.valve_seconds - (3600 * 0.1 + 3600 * 1.0)) < 60 * 0.9 + 1
    assert c.as_dict()["rooms"][0]["valve_avg_today"] in (54, 55, 56)
    saved = c._serialize()
    c2_rooms = saved["rooms"]["r1"]["heat"]
    assert c2_rooms["valve_seconds"] == round(room.valve_seconds)


# ---------------------------------------------------------------- 1.8: Vorheizen, Vergleich, Schimmel, Lüften


def _climate_env(env, start):
    """Raum mit Raumfühlern und Außenwerten; Eco 19 bis 05:30, dann Komfort 21."""
    clock, hass, c = env
    c.entry.data.update({"outdoor_temperature_entity": "sensor.aussen", "outdoor_humidity_entity": "sensor.aussen_f",
                         "notify_script": "script.s", "quiet_start": "00:00", "quiet_end": "00:00"})
    sub = c.entry.subentries["r1"]
    sub.data = {**sub.data, "temperature_entity": "sensor.t", "humidity_entity": "sensor.h"}
    hass.states.d.update({"sensor.t": FakeState("19"), "sensor.h": FakeState("50"),
                          "sensor.aussen": FakeState("0"), "sensor.aussen_f": FakeState("85")})
    clock["now"] = start
    return clock, hass, c


def _at(clock, c, when):
    clock["now"] = when
    run(c._async_evaluate())


def _samples(rate, n=3):
    return [{"day": "2026-01-01", "rate": rate, "outdoor": 0.0}] * n


def test_warmup_is_measured_and_stored(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 4, 0, tzinfo=TZ))
    run(c.async_start())
    room = c.rooms["r1"]
    _at(clock, c, datetime(2026, 1, 12, 5, 0, tzinfo=TZ))  # fester Vorlauf 30 min: noch nicht
    begin = datetime(2026, 1, 12, 5, 0, tzinfo=TZ) + timedelta(minutes=30 - room.lead + 0)
    _at(clock, c, begin)
    assert room.decision.stage == "comfort" and room.warmup
    hass.states.d["sensor.t"] = FakeState("20")
    _at(clock, c, begin + timedelta(minutes=20))
    assert not room.preheat_samples
    hass.states.d["sensor.t"] = FakeState("20.7")
    _at(clock, c, begin + timedelta(minutes=34))
    assert room.preheat_samples == [{"day": "2026-01-12", "rate": 20.0, "outdoor": 0.0}]
    assert c._serialize()["rooms"]["r1"]["preheat"]["samples"] == room.preheat_samples


@pytest.mark.parametrize("disturb", ["window", "manual", "vacation"])
def test_disturbed_warmup_is_not_learned(env, disturb):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 4, 0, tzinfo=TZ))
    run(c.async_start())
    room = c.rooms["r1"]
    _at(clock, c, datetime(2026, 1, 12, 5, 0, tzinfo=TZ))
    assert room.warmup
    if disturb == "window":
        hass.states.d["binary_sensor.bad_fenster"] = FakeState("on")
    elif disturb == "manual":
        run(c.async_set_manual("r1", target=23))
    else:
        run(c.async_set_vacation(True))
    hass.states.d["sensor.t"] = FakeState("21")
    _at(clock, c, datetime(2026, 1, 12, 5, 20, tzinfo=TZ))
    assert room.warmup is None and room.preheat_samples == []


def test_learned_preheat_starts_in_time_and_keeps_going(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 3, 0, tzinfo=TZ))
    run(c.async_start())
    room = c.rooms["r1"]
    room.preheat_samples = _samples(30)  # 1,7 K × 30 = 51 → 55 min
    _at(clock, c, datetime(2026, 1, 12, 4, 30, tzinfo=TZ))
    assert room.decision.stage == "eco"
    info = c.as_dict()["rooms"][0]["preheat"]
    assert info["learned"] and info["minutes"] == 55 and info["starts"].startswith("2026-01-12T04:35")
    _at(clock, c, datetime(2026, 1, 12, 4, 35, tzinfo=TZ))
    assert temps_set(hass)[-1] == 21.0
    # Raum wird warm, der Vorlauf wäre jetzt 0: trotzdem nicht zurück auf Eco
    hass.states.d["sensor.t"] = FakeState("21")
    for minute in (0, 29):
        _at(clock, c, datetime(2026, 1, 12, 5, minute, tzinfo=TZ))
        assert room.decision.stage == "comfort"
    assert c._serialize()["rooms"]["r1"]["preheat"]["for"].startswith("2026-01-12T05:30")
    _at(clock, c, datetime(2026, 1, 12, 5, 31, tzinfo=TZ))
    assert room.decision.stage == "comfort"
    _at(clock, c, datetime(2026, 1, 12, 8, 0, tzinfo=TZ))
    assert room.decision.stage == "eco" and room.preheat_for is None


def test_third_sample_during_fixed_preheat_does_not_stop_it(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 4, 0, tzinfo=TZ))
    run(c.async_start())
    room = c.rooms["r1"]
    room.preheat_samples = _samples(20, 2)
    _at(clock, c, datetime(2026, 1, 12, 5, 0, tzinfo=TZ))
    hass.states.d["sensor.t"] = FakeState("20.8")
    _at(clock, c, datetime(2026, 1, 12, 5, 20, tzinfo=TZ))
    assert len(room.preheat_samples) == 3
    _at(clock, c, datetime(2026, 1, 12, 5, 21, tzinfo=TZ))
    assert room.decision.stage == "comfort"


def test_warm_room_needs_no_preheat_and_switch_uses_fixed_time(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 3, 0, tzinfo=TZ))
    hass.states.d["sensor.t"] = FakeState("20.9")
    run(c.async_start())
    room = c.rooms["r1"]
    room.preheat_samples = _samples(30)
    _at(clock, c, datetime(2026, 1, 12, 5, 15, tzinfo=TZ))
    assert room.decision.stage == "eco"
    run(c.async_set_preheat_auto("r1", False))
    assert room.decision.stage == "comfort"  # fester Vorlauf 30 min
    run(c.async_reset_preheat("r1"))
    assert room.preheat_samples == []


def test_days_are_logged_and_survive_restart(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 0, 0, 5, tzinfo=TZ))
    run(c.async_start())
    room = c.rooms["r1"]
    room.valve_entity = "sensor.v"
    hass.states.d["sensor.v"] = FakeState("25")
    t = clock["now"]
    while t.day == 12:
        _at(clock, c, t)
        t += timedelta(minutes=4)
    _at(clock, c, datetime(2026, 1, 13, 0, 1, tzinfo=TZ))
    day = room.heat_log["2026-01-12"]
    assert day["valve"] == pytest.approx(6 * 3600, rel=0.01) and day["seen"] > 23 * 3600 and not day["vacation"]
    assert c.outdoor_log == {"2026-01-12": 0.0}
    last = c.stats()["days"][-1]
    assert last == {"date": "2026-01-12", "outdoor": 0.0, "hours": 6.0, "vacation": False}
    assert c.stats()["periods"]["7"]["rooms"]["r1"] == {"hours": 6.0, "days": 1, "change": None}
    c._store.data = c._serialize()
    run(c.async_start())
    assert c.rooms["r1"].heat_log["2026-01-12"] == day and c.outdoor_log


def test_humidity_limit_follows_wall_and_reminds_only_every_three_hours(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 12, 0, tzinfo=TZ))
    hass.states.d["sensor.t"] = FakeState("20")
    run(c.async_start())
    d = c.as_dict()["rooms"][0]
    assert d["humidity_limit"] == 55 and d["wall_humidity"] == 73 and d["airing_gain"] > 1
    hass.states.d["sensor.h"] = FakeState("60")  # unter den festen 65 %, aber an der Wand zu viel
    run(c._async_evaluate())
    _at(clock, c, clock["now"] + timedelta(minutes=10))
    assert c.rooms["r1"].humidity_alert
    assert "trockener" in _notifies(hass)[-1]["variables"]["message"]
    for hum, minutes in (("45", 1), ("60", 1), ("60", 11)):
        hass.states.d["sensor.h"] = FakeState(hum)
        _at(clock, c, clock["now"] + timedelta(minutes=minutes))
    assert c.rooms["r1"].humidity_alert and len(_notifies(hass)) == 1
    _at(clock, c, clock["now"] + timedelta(hours=3))
    assert len(_notifies(hass)) == 2


def test_no_airing_reminder_when_outside_is_more_humid(env):
    clock, hass, c = _climate_env(env, datetime(2026, 7, 13, 12, 0, tzinfo=TZ))
    hass.states.d.update({"sensor.t": FakeState("22"), "sensor.h": FakeState("85"),
                          "sensor.aussen": FakeState("26"), "sensor.aussen_f": FakeState("80")})
    run(c.async_start())
    _at(clock, c, clock["now"] + timedelta(minutes=10))
    room = c.rooms["r1"]
    assert room.humid and not room.humidity_alert and not room.airing_worth
    assert _notifies(hass) == []


def test_mold_warning_after_six_hours_only(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 10, 0, tzinfo=TZ))
    hass.states.d["sensor.t"] = FakeState("20")
    hass.states.d["sensor.h"] = FakeState("62")
    run(c.async_start())
    room = c.rooms["r1"]
    _at(clock, c, clock["now"] + timedelta(hours=5, minutes=50))
    assert room.humidity_alert and not room.mold_risk
    _at(clock, c, clock["now"] + timedelta(minutes=11))
    assert room.mold_risk
    titles = [n["variables"]["title"] for n in _notifies(hass)]
    assert titles == ["Bad lüften", "Bad: Schimmelgefahr"]
    hass.states.d["sensor.h"] = FakeState("45")
    run(c._async_evaluate())
    assert not room.mold_risk


def test_fixed_humidity_limit_can_be_chosen(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 12, 0, tzinfo=TZ))
    c.entry.data["humidity_auto"] = False
    hass.states.d["sensor.h"] = FakeState("62")
    run(c.async_start())
    _at(clock, c, clock["now"] + timedelta(hours=7))
    assert not c.rooms["r1"].humid and not c.rooms["r1"].mold_risk
    assert c.as_dict()["rooms"][0]["humidity_limit"] == 65


def test_airing_result(env):
    clock, hass, c = _climate_env(env, datetime(2026, 1, 12, 12, 0, tzinfo=TZ))
    hass.states.d["sensor.t"] = FakeState("20")
    hass.states.d["sensor.h"] = FakeState("62")
    run(c.async_start())
    room, t = c.rooms["r1"], clock["now"]

    def window(state, minute):
        hass.states.d["binary_sensor.bad_fenster"] = FakeState(state)
        _at(clock, c, t + timedelta(minutes=minute))

    window("on", 1)
    window("off", 6)
    window("on", 8)  # kurz zu und wieder auf: ein Lüften
    window("off", 11)
    hass.states.d["sensor.h"] = FakeState("48")
    window("off", 20)
    assert room.last_airing is None  # Fühler noch nicht angepasst
    window("off", 21)
    assert room.last_airing["minutes"] == 8
    assert (room.last_airing["before"], room.last_airing["after"], room.last_airing["grams"]) == (62, 48, 2.4)
    window("on", 30)
    window("off", 31)
    window("off", 45)
    assert room.last_airing["minutes"] == 8  # nur eine Minute offen: kein Lüften
    c._store.data = c._serialize()
    run(c.async_start())
    assert c.rooms["r1"].last_airing["after"] == 48
