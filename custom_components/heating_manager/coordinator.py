"""Koordinator: hält Zustand, wertet Pläne aus und steuert die Thermostate."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
import asyncio
import json
import logging
import math
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState, Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    ALERT_TYPES,
    CONF_AIRING_AUTO,
    CONF_ALERTS,
    CONF_AWAY_DELAY,
    CONF_CLIMATE,
    CONF_CLOSE_DELAY,
    CONF_HOLIDAY_ENTITY,
    CONF_HUMIDITY_AUTO,
    CONF_HUMIDITY_MINUTES,
    CONF_HUMIDITY_SENSOR,
    CONF_HUMIDITY_THRESHOLD,
    CONF_NAME,
    CONF_NOTIFY_ACTION,
    CONF_NOTIFY_SCRIPT,
    CONF_NOTIFY_URL,
    CONF_OUTDOOR_HUMIDITY,
    CONF_OUTDOOR_SENSOR,
    CONF_QUIET_END,
    CONF_QUIET_START,
    CONF_OFFSET_ENTITY,
    CONF_ONLY_HOME,
    CONF_OPEN_DELAY,
    CONF_PERSON,
    CONF_PRESENCE,
    CONF_SCHOOL_ENTITY,
    CONF_SCHOOL_WEEKEND,
    CONF_TEMP_SENSOR,
    CONF_VALVE_EXERCISE,
    CONF_MANUAL_HOLD,
    CONF_BATTERY_LOW,
    CONF_VACATION_TEMP,
    CONF_WALL,
    CONF_WINDOW_ALERT_BELOW,
    CONF_WINDOW_ALERT_MINUTES,
    CONF_WINDOWS,
    DEFAULT_AIRING_AUTO,
    DEFAULT_AWAY_DELAY,
    DEFAULT_CLOSE_DELAY,
    DEFAULT_HUMIDITY_AUTO,
    DEFAULT_HUMIDITY_MINUTES,
    DEFAULT_HUMIDITY_THRESHOLD,
    DEFAULT_LEAD,
    DEFAULT_NOTIFY_URL,
    DEFAULT_OPEN_DELAY,
    DEFAULT_QUIET_END,
    DEFAULT_QUIET_START,
    DEFAULT_WINDOW_ALERT_BELOW,
    DEFAULT_VALVE_EXERCISE,
    DEFAULT_MANUAL_HOLD,
    DEFAULT_BATTERY_LOW,
    DEFAULT_VACATION_TEMP,
    DEFAULT_WALL,
    AIRING_MIN_SECONDS,
    AIRING_SETTLE_SECONDS,
    HUMIDITY_PUSH_HOURS,
    MOLD_HOURS,
    OUTDOOR_SMOOTH_HOURS,
    MANUAL_GRACE_SECONDS,
    VALVE_OPEN_PERCENT,
    UNDERHEAT_GAP,
    UNDERHEAT_MINUTES,
    UNDERHEAT_CLEAR_GAP,
    HEAT_GAP_MAX_SECONDS,
    DEFAULT_WINDOW_ALERT_MINUTES,
    DOMAIN,
    HOLIDAY_REFRESH_SECONDS,
    HUMIDITY_HYSTERESIS,
    PROBLEM_DELAY_SECONDS,
    STORAGE_VERSION,
    SUBENTRY_RECIPIENT,
    SUBENTRY_ROOM,
    TICK_SECONDS,
    VALVE_EXERCISE_MINUTES,
    VALVE_EXERCISE_MONTHS,
    VALVE_EXERCISE_START,
    VALVE_EXERCISE_TEMP,
    VALVE_EXERCISE_WEEKDAY,
)
from . import heatlog, moisture, preheat
from .logic import (
    DAYS,
    DEFAULT_TEMPS,
    NO_DAYS,
    STAGES,
    Decision,
    Program,
    WindowState,
    decide,
    default_program,
    next_change,
    parse_program,
    program_to_raw,
    stage_at,
    window_step,
)

_LOGGER = logging.getLogger(__name__)

RETRY_SECONDS = 60
BAD_STATES = ("unavailable", "unknown")


@dataclass
class RoomRuntime:
    """Laufzeit- und gespeicherter Zustand eines Raums."""

    room_id: str
    name: str
    slug: str
    climate: str
    windows: list[str]
    temp_sensor: str | None
    humidity_sensor: str | None
    school_weekend: bool
    offset_configured: str | None
    # gespeichert
    raw_program: dict[str, Any]
    program: Program
    temps: dict[str, float]
    lead: int
    active: bool
    last_applied: float | None
    open_delay: int = DEFAULT_OPEN_DELAY  # Sekunden offen bis Pause
    close_delay: int = DEFAULT_CLOSE_DELAY  # Sekunden zu bis Weiterheizen
    # Laufzeit
    window: WindowState = field(default_factory=WindowState)
    decision: Decision | None = None
    next_change_at: datetime | None = None
    next_stage: str | None = None
    available: bool = True
    retry_after: datetime | None = None
    current_temperature: float | None = None
    current_humidity: float | None = None
    offset_entity: str | None = None
    remote_entity: str | None = None
    valve_entity: str | None = None
    valve: float | None = None
    dew_point: float | None = None
    airing_minutes: int | None = None
    exercising: bool = False
    offset: float | None = None
    offset_limits: tuple[float, float, float] | None = None  # min, max, step
    remote_measurement: bool | None = None
    problem_since: datetime | None = None
    problem: bool = False
    problems: tuple[str, ...] = ()
    last_written_at: datetime | None = None
    # Lüften-Hinweise
    open_any_since: datetime | None = None
    humid_since: datetime | None = None
    window_alert: bool = False
    humidity_alert: bool = False
    window_notified: bool = False
    humidity_notified: bool = False
    # Handwert (Solltemperatur von Hand geändert)
    manual_target: float | None = None
    manual_since: datetime | None = None
    manual_until: datetime | None = None  # None = bis zum Planwechsel bzw. bis Zurücksetzen
    manual_plan_target: float | None = None  # Planwert beim Erkennen (für „bis zum Planwechsel“)
    manual_mode: str | None = None
    # Batterien (Thermostat und Raumfühler)
    battery_entities: tuple[str, ...] = ()
    battery: float | None = None
    battery_entity: str | None = None  # die mit dem niedrigsten Stand
    problem_notified: tuple[str, ...] = ()
    # Raum wird nicht warm
    underheat_since: datetime | None = None
    underheat: bool = False
    underheat_valve_max: float = 0.0
    underheat_notified: bool = False
    # Heizzeit heute (Ventil offen)
    heat_day: date | None = None
    heat_seconds: float = 0.0
    heat_last: datetime | None = None
    heat_open: bool = False
    heat_valve: float = 0.0  # Ventilstellung beim letzten Zählen
    valve_seconds: float = 0.0  # Sekunden × Öffnung (Anteil): Stunden „voll offen“
    seen_seconds: float = 0.0  # so lange lag heute eine Ventilstellung vor
    heat_known: bool = False
    heat_vacation: bool = False  # heute war (zeitweise) Urlaub
    heat_log: heatlog.DayLog = field(default_factory=dict)  # vergangene Tage
    # Vorheizen
    preheat_auto: bool = True
    preheat_samples: list[dict[str, Any]] = field(default_factory=list)
    preheat_minutes: int = 0  # Vorlauf, der gerade gelten würde
    preheat_for: datetime | None = None  # für diesen Wechsel läuft das Vorheizen schon
    warmup: dict[str, Any] | None = None  # laufende Messung: since, start, target, outdoor
    # Feuchte an der Wand und Lüften
    air_temperature: float | None = None
    wall_humidity: float | None = None
    humidity_limit: float | None = None
    airing_gain: float | None = None  # g/m³ trockenere Außenluft
    airing_worth: bool = True
    humid: bool = False  # zu feucht, egal ob Lüften gerade hilft
    humidity_pushed_at: datetime | None = None
    mold_since: datetime | None = None
    mold_risk: bool = False
    mold_notified: bool = False
    airing: dict[str, Any] | None = None  # laufendes Lüften
    last_airing: dict[str, Any] | None = None


class HeatingCoordinator:
    """Zentrale Steuerung. Entitäten melden sich über async_add_listener an."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}"
        )
        self.rooms: dict[str, RoomRuntime] = {}
        self.room_order: list[str] = []
        self.vacation_active = False
        self.vacation_until: date | None = None
        self.holidays: set[date] = set()
        self.school_days: set[date] = set()
        self.holiday_today = False
        self.school_today = False
        self.away = False
        self._away_since: datetime | None = None
        self._holiday_refreshed: datetime | None = None
        self._warned: set[str] = set()
        self._listeners: list[Callable[[], None]] = []
        self._unsubs: list[Callable[[], None]] = []
        self._last_periodic_save: datetime | None = None
        # Außentemperatur: träge nachgeführt (Wände) und als Tagesmittel (Vergleich)
        self.outdoor_smooth: float | None = None
        self.outdoor_log: dict[str, float] = {}
        self._outdoor_last: datetime | None = None
        self._outdoor_day: str | None = None
        self._outdoor_sum = 0.0
        self._outdoor_seconds = 0.0
        # Auswertungen nacheinander: sonst sieht eine zweite Auswertung den gerade geschriebenen
        # Wert am Thermostat, bevor die erste ihn als geschrieben vermerkt hat (→ falscher Handwert)
        self._eval_lock = asyncio.Lock()
        self._state_unsub: Callable[[], None] | None = None
        self._snapshot: Any = None
        self._running = False

    # ------------------------------------------------------------------ Konfig

    @property
    def _conf(self) -> dict[str, Any]:
        # Sobald die Optionen einmal gespeichert wurden, gelten sie vollständig
        # (so lassen sich auch Felder leeren, die bei der Einrichtung gesetzt wurden).
        return dict(self.entry.options) if self.entry.options else dict(self.entry.data)

    @property
    def holiday_entity(self) -> str | None:
        return self._conf.get(CONF_HOLIDAY_ENTITY) or None

    @property
    def school_entity(self) -> str | None:
        return self._conf.get(CONF_SCHOOL_ENTITY) or None

    @property
    def presence_entities(self) -> list[str]:
        return list(self._conf.get(CONF_PRESENCE) or [])

    @property
    def away_delay(self) -> int:
        return int(self._conf.get(CONF_AWAY_DELAY, DEFAULT_AWAY_DELAY))

    @property
    def open_delay(self) -> int:
        return int(self._conf.get(CONF_OPEN_DELAY, DEFAULT_OPEN_DELAY))

    @property
    def close_delay(self) -> int:
        return int(self._conf.get(CONF_CLOSE_DELAY, DEFAULT_CLOSE_DELAY))

    @property
    def notify_script(self) -> str | None:
        return self._conf.get(CONF_NOTIFY_SCRIPT) or None

    @property
    def outdoor_sensor(self) -> str | None:
        return self._conf.get(CONF_OUTDOOR_SENSOR) or None

    @property
    def outdoor_humidity_sensor(self) -> str | None:
        return self._conf.get(CONF_OUTDOOR_HUMIDITY) or None

    @property
    def airing_auto(self) -> bool:
        return bool(self._conf.get(CONF_AIRING_AUTO, DEFAULT_AIRING_AUTO))

    @property
    def valve_exercise(self) -> bool:
        return bool(self._conf.get(CONF_VALVE_EXERCISE, DEFAULT_VALVE_EXERCISE))

    def outdoor(self) -> tuple[float | None, float | None]:
        return self._read_number(self.outdoor_sensor), self._read_number(self.outdoor_humidity_sensor)

    def _exercise_now(self, now: datetime) -> bool:
        """Sommerpflege: Mi 11:00–11:03 in den Sommermonaten alle Ventile kurz öffnen."""
        if not self.valve_exercise or now.month not in VALVE_EXERCISE_MONTHS:
            return False
        if now.weekday() != VALVE_EXERCISE_WEEKDAY:
            return False
        start = now.replace(hour=VALVE_EXERCISE_START[0], minute=VALVE_EXERCISE_START[1], second=0, microsecond=0)
        return start <= now < start + timedelta(minutes=VALVE_EXERCISE_MINUTES)

    @property
    def window_alert_minutes(self) -> int:
        return int(self._conf.get(CONF_WINDOW_ALERT_MINUTES, DEFAULT_WINDOW_ALERT_MINUTES))

    @property
    def window_alert_below(self) -> float:
        return float(self._conf.get(CONF_WINDOW_ALERT_BELOW, DEFAULT_WINDOW_ALERT_BELOW))

    @property
    def humidity_threshold(self) -> float:
        return float(self._conf.get(CONF_HUMIDITY_THRESHOLD, DEFAULT_HUMIDITY_THRESHOLD))

    @property
    def humidity_minutes(self) -> int:
        return int(self._conf.get(CONF_HUMIDITY_MINUTES, DEFAULT_HUMIDITY_MINUTES))

    @property
    def humidity_auto(self) -> bool:
        return bool(self._conf.get(CONF_HUMIDITY_AUTO, DEFAULT_HUMIDITY_AUTO))

    @property
    def wall_factor(self) -> float:
        key = str(self._conf.get(CONF_WALL, DEFAULT_WALL))
        return moisture.WALL_FACTOR.get(key, moisture.WALL_FACTOR[DEFAULT_WALL])

    @property
    def manual_hold(self) -> str:
        return str(self._conf.get(CONF_MANUAL_HOLD, DEFAULT_MANUAL_HOLD))

    @property
    def battery_low(self) -> float:
        return float(self._conf.get(CONF_BATTERY_LOW, DEFAULT_BATTERY_LOW))

    @property
    def vacation_temp(self) -> float:
        return float(self._conf.get(CONF_VACATION_TEMP, DEFAULT_VACATION_TEMP))

    @property
    def recipients(self) -> list[dict[str, Any]]:
        return [
            dict(sub.data)
            for sub in self.entry.subentries.values()
            if getattr(sub, "subentry_type", None) == SUBENTRY_RECIPIENT
        ]

    def _quiet(self, now: datetime) -> bool:
        """Ruhezeit (Standard 22–7 Uhr): keine Benachrichtigungen."""
        try:
            start = time.fromisoformat(str(self._conf.get(CONF_QUIET_START, DEFAULT_QUIET_START)))
            end = time.fromisoformat(str(self._conf.get(CONF_QUIET_END, DEFAULT_QUIET_END)))
        except ValueError:
            return False
        t = now.time()
        if start == end:
            return False
        if start < end:
            return start <= t < end
        return t >= start or t < end

    # ------------------------------------------------------------------ Listener

    @callback
    def async_add_listener(self, update: Callable[[], None]) -> Callable[[], None]:
        self._listeners.append(update)

        @callback
        def remove() -> None:
            if update in self._listeners:
                self._listeners.remove(update)

        return remove

    @callback
    def _notify(self) -> None:
        for update in list(self._listeners):
            update()
        # Abos von Panel und Karte (überleben ein Neuladen der Integration)
        hub = getattr(self.hass, "data", {}).get(DOMAIN, {}) if hasattr(self.hass, "data") else {}
        for send in list(hub.get("ws_subscribers", ())):
            send(self)

    # ------------------------------------------------------------------ Start/Stop

    async def async_start(self) -> None:
        stored = await self._store.async_load() or {}
        stored_rooms: dict[str, Any] = stored.get("rooms", {})
        vac = stored.get("vacation", {})
        self.vacation_active = bool(vac.get("active", False))
        self.vacation_until = None  # seit 0.2.1 kein Enddatum mehr: an bis zum Ausschalten
        self.room_order = list(stored.get("room_order", []))
        outdoor = stored.get("outdoor") or {}
        self.outdoor_smooth = outdoor.get("smooth")
        self.outdoor_log = dict(outdoor.get("log") or {})
        self._outdoor_day = outdoor.get("day")
        self._outdoor_sum = float(outdoor.get("sum", 0))
        self._outdoor_seconds = float(outdoor.get("seconds", 0))

        self.rooms = {}
        for subentry_id, sub in self.entry.subentries.items():
            if getattr(sub, "subentry_type", SUBENTRY_ROOM) != SUBENTRY_ROOM:
                continue
            data = sub.data
            saved = stored_rooms.get(subentry_id, {})
            raw = saved.get("program") or default_program()
            try:
                program = parse_program(raw)
            except ValueError as err:
                _LOGGER.warning("Gespeicherter Plan für %s ungültig (%s), nutze Standard", sub.title, err)
                raw = default_program()
                program = parse_program(raw)
            raw = program_to_raw(program)  # alte Stufen (Nacht) gleich umgeschrieben
            temps = {s: float(saved.get("temps", {}).get(s, DEFAULT_TEMPS[s])) for s in STAGES}
            room = RoomRuntime(
                room_id=subentry_id,
                name=str(data[CONF_NAME]).strip(),
                slug=data.get("slug") or subentry_id,
                climate=data[CONF_CLIMATE],
                windows=list(data.get(CONF_WINDOWS) or []),
                temp_sensor=data.get(CONF_TEMP_SENSOR) or None,
                humidity_sensor=data.get(CONF_HUMIDITY_SENSOR) or None,
                school_weekend=bool(data.get(CONF_SCHOOL_WEEKEND, False)),
                offset_configured=data.get(CONF_OFFSET_ENTITY) or None,
                raw_program=raw,
                program=program,
                temps=temps,
                lead=int(saved.get("lead", DEFAULT_LEAD)),
                active=bool(saved.get("active", True)),
                last_applied=saved.get("last_applied"),
                open_delay=int(saved.get("open_delay", self.open_delay)),
                close_delay=int(saved.get("close_delay", self.close_delay)),
            )
            room.window.paused = bool(saved.get("paused", False))
            man = saved.get("manual") or {}
            if man.get("target") is not None:
                room.manual_target = float(man["target"])
                room.manual_plan_target = man.get("plan_target")
                room.manual_mode = man.get("mode")
                room.manual_since = dt_util.parse_datetime(man["since"]) if man.get("since") else None
                room.manual_until = dt_util.parse_datetime(man["until"]) if man.get("until") else None
            heat = saved.get("heat") or {}
            if heat.get("day"):
                try:
                    room.heat_day = date.fromisoformat(heat["day"])
                    room.heat_seconds = float(heat.get("seconds", 0))
                    room.valve_seconds = float(heat.get("valve_seconds", 0))
                    room.seen_seconds = float(heat.get("seen", 0))
                    room.heat_vacation = bool(heat.get("vacation", False))
                except ValueError:
                    pass
            room.heat_log = dict(saved.get("heat_log") or {})
            pre = saved.get("preheat") or {}
            room.preheat_auto = bool(pre.get("auto", True))
            room.preheat_samples = list(pre.get("samples") or [])
            room.preheat_for = dt_util.parse_datetime(pre["for"]) if pre.get("for") else None
            room.last_airing = saved.get("last_airing")
            self._find_device_entities(room)
            self.rooms[subentry_id] = room

        self._track_states()
        self._unsubs.append(
            async_track_time_interval(self.hass, self._tick, timedelta(seconds=TICK_SECONDS))
        )
        self._running = True
        if getattr(self.hass, "state", CoreState.running) is not CoreState.running:
            # Kalender sind beim Start oft noch nicht bereit: erst nach dem Hochfahren abrufen
            self._holiday_refreshed = dt_util.now()
            fired = False

            async def _started(_event: Event) -> None:
                nonlocal fired
                fired = True
                await self._async_refresh_calendars()
                await self._async_evaluate()

            unsub = self.hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _started)

            def _remove() -> None:
                if not fired:
                    unsub()

            self._unsubs.append(_remove)
        else:
            await self._async_refresh_calendars()
        await self._async_evaluate()
        self._save()

    def _track_states(self) -> None:
        """Zustandsänderungen der beteiligten Entitäten beobachten (neu nach Einstellungen)."""
        if self._state_unsub is not None:
            self._state_unsub()
            self._state_unsub = None
        watched = {r.climate for r in self.rooms.values()}
        for r in self.rooms.values():
            watched.update(r.windows)
            watched.update(
                e
                for e in (r.temp_sensor, r.humidity_sensor, r.offset_entity, r.remote_entity, r.valve_entity)
                if e
            )
            watched.update(r.battery_entities)
        watched.update(self.presence_entities)
        for e in (self.outdoor_sensor, self.outdoor_humidity_sensor, self.holiday_entity):
            if e:
                watched.add(e)
        if watched:
            self._state_unsub = async_track_state_change_event(
                self.hass, sorted(watched), self._state_changed
            )

    async def async_options_updated(self) -> None:
        """Einstellungen geändert: neu beobachten, Kalender neu lesen, auswerten."""
        self._track_states()
        self._holiday_refreshed = None
        self._snapshot = None
        await self._async_evaluate()

    async def async_stop(self) -> None:
        self._running = False
        if self._state_unsub is not None:
            self._state_unsub()
            self._state_unsub = None
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        await self._store.async_save(self._serialize())

    def _find_device_entities(self, room: RoomRuntime) -> None:
        """Offset und Fernmessung am Gerät des Thermostats suchen."""
        room.offset_entity = room.offset_configured
        try:
            from homeassistant.helpers import entity_registry as er
        except ImportError:  # Testumgebung ohne HA
            return
        try:
            reg = er.async_get(self.hass)
            entry = reg.async_get(room.climate)
            if entry is None or not entry.device_id:
                return
            for ent in er.async_entries_for_device(reg, entry.device_id):
                eid = ent.entity_id
                if room.offset_entity is None and eid.startswith("number.") and "offset" in eid:
                    room.offset_entity = eid
                if room.remote_entity is None and eid.startswith("binary_sensor.") and "remote_measurement" in eid:
                    room.remote_entity = eid
                if room.valve_entity is None and eid.startswith("sensor.") and "valve_position" in eid:
                    room.valve_entity = eid
        except Exception as err:  # noqa: BLE001 - nur Komfort, darf nichts blockieren
            _LOGGER.debug("Gerätesuche für %s fehlgeschlagen: %s", room.name, err)
        room.battery_entities = tuple(self._battery_entities(room))

    def _battery_entities(self, room: RoomRuntime) -> list[str]:
        """Batteriestand (%) der Geräte von Thermostat und Raumfühler."""
        try:
            from homeassistant.helpers import entity_registry as er
        except ImportError:  # Testumgebung ohne HA
            return []
        found: list[str] = []
        try:
            reg = er.async_get(self.hass)
            devices: list[str] = []
            for eid in (room.climate, room.temp_sensor, room.humidity_sensor):
                ent = reg.async_get(eid) if eid else None
                if ent is not None and ent.device_id and ent.device_id not in devices:
                    devices.append(ent.device_id)
            for dev in devices:
                for ent in er.async_entries_for_device(reg, dev):
                    eid = ent.entity_id
                    if not eid.startswith("sensor."):
                        continue
                    dc = ent.device_class or ent.original_device_class
                    if dc == "battery" or eid.endswith("_battery"):
                        if eid not in found:
                            found.append(eid)
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("Batteriesuche für %s fehlgeschlagen: %s", room.name, err)
        return found

    # ------------------------------------------------------------------ Speichern

    def _serialize(self) -> dict[str, Any]:
        return {
            "rooms": {
                rid: {
                    "program": r.raw_program,
                    "temps": r.temps,
                    "lead": r.lead,
                    "active": r.active,
                    "last_applied": r.last_applied,
                    "paused": r.window.paused,
                    "open_delay": r.open_delay,
                    "close_delay": r.close_delay,
                    "heat": (
                        {
                            "day": r.heat_day.isoformat(),
                            "seconds": round(r.heat_seconds),
                            "valve_seconds": round(r.valve_seconds),
                            "seen": round(r.seen_seconds),
                            "vacation": r.heat_vacation,
                        }
                        if r.heat_day
                        else None
                    ),
                    "heat_log": r.heat_log,
                    "preheat": {
                        "auto": r.preheat_auto,
                        "samples": r.preheat_samples,
                        "for": r.preheat_for.isoformat() if r.preheat_for else None,
                    },
                    "last_airing": r.last_airing,
                    "manual": (
                        {
                            "target": r.manual_target,
                            "plan_target": r.manual_plan_target,
                            "mode": r.manual_mode,
                            "since": r.manual_since.isoformat() if r.manual_since else None,
                            "until": r.manual_until.isoformat() if r.manual_until else None,
                        }
                        if r.manual_target is not None
                        else None
                    ),
                }
                for rid, r in self.rooms.items()
            },
            "vacation": {
                "active": self.vacation_active,
                "until": self.vacation_until.isoformat() if self.vacation_until else None,
            },
            "room_order": self.room_order,
            "outdoor": {
                "smooth": self.outdoor_smooth,
                "log": self.outdoor_log,
                "day": self._outdoor_day,
                "sum": round(self._outdoor_sum, 1),
                "seconds": round(self._outdoor_seconds),
            },
        }

    def _save(self) -> None:
        self._store.async_delay_save(self._serialize, 2)

    # ------------------------------------------------------------------ Ereignisse

    @callback
    def _state_changed(self, event: Event) -> None:
        self.hass.async_create_task(self._async_evaluate())

    async def _tick(self, _now: datetime) -> None:
        await self._async_evaluate()

    # ------------------------------------------------------------------ Kalender

    def _warn_once(self, key: str, msg: str, *args: Any) -> None:
        if key not in self._warned:
            _LOGGER.warning(msg, *args)
            self._warned.add(key)

    async def _async_calendar_days(self, entity: str, start: datetime, days: int) -> set[date] | None:
        """Tage mit Ereignissen im Kalender; None bei Fehler."""
        try:
            response = await self.hass.services.async_call(
                "calendar",
                "get_events",
                {
                    "entity_id": entity,
                    "start_date_time": start.isoformat(),
                    "end_date_time": (start + timedelta(days=days)).isoformat(),
                },
                blocking=True,
                return_response=True,
            )
        except Exception as err:  # noqa: BLE001 - Dienstfehler dürfen nichts blockieren
            self._warn_once(entity, "Kalender %s nicht abrufbar: %s", entity, err)
            return None
        self._warned.discard(entity)
        found: set[date] = set()
        for ev in (response or {}).get(entity, {}).get("events", []):
            found.update(_event_dates(ev))
        return found

    async def _async_refresh_calendars(self) -> None:
        now = dt_util.now()
        self._holiday_refreshed = now
        start = dt_util.start_of_local_day(now)
        failed = False

        entity = self.holiday_entity
        if not entity:
            self.holidays = set()
        elif entity.startswith("calendar."):
            days = await self._async_calendar_days(entity, start, 9)
            if days is None:
                failed = True
            else:
                self.holidays = days
        else:
            self._holiday_for_binary()

        school = self.school_entity
        if not school:
            self.school_days = set()
        else:
            days = await self._async_calendar_days(school, start, 9)
            if days is None:
                failed = True
            else:
                self.school_days = days

        if failed:
            # Nicht eine Stunde warten (z. B. Kalender beim Start noch nicht geladen)
            self._holiday_refreshed = now - timedelta(seconds=HOLIDAY_REFRESH_SECONDS - RETRY_SECONDS)

    def _holiday_for_binary(self) -> None:
        """Bei einem Sensor als Quelle den heutigen Tag laufend nachführen."""
        entity = self.holiday_entity
        if entity and not entity.startswith("calendar."):
            state = self.hass.states.get(entity)
            today = dt_util.now().date()
            self.holidays = {today} if state is not None and state.state == "on" else set()

    # ------------------------------------------------------------------ Anwesenheit

    def _compute_away(self, now: datetime) -> bool:
        people = self.presence_entities
        if not people:
            self._away_since = None
            return False
        states = [self.hass.states.get(p) for p in people]
        known = [s.state for s in states if s is not None and s.state not in BAD_STATES]
        if not known or any(s == "home" for s in known):
            self._away_since = None
            return False
        if self._away_since is None:
            self._away_since = now
        return (now - self._away_since).total_seconds() >= self.away_delay * 60

    # ------------------------------------------------------------------ Auswertung

    def _school_for(self, room: RoomRuntime) -> frozenset[date]:
        return frozenset(self.school_days) if room.school_weekend else NO_DAYS

    async def _async_evaluate(self, force: bool = False) -> None:
        async with self._eval_lock:
            await self._async_evaluate_locked(force)

    async def _async_evaluate_locked(self, force: bool = False) -> None:
        if not self._running:
            return
        now = dt_util.now()

        if (
            self._holiday_refreshed is None
            or (now - self._holiday_refreshed).total_seconds() >= HOLIDAY_REFRESH_SECONDS
            or self._holiday_refreshed.date() != now.date()
        ):
            await self._async_refresh_calendars()
        self._holiday_for_binary()
        self.holiday_today = now.date() in self.holidays
        self.school_today = now.date() in self.school_days

        self.away = self._compute_away(now)
        self._track_outdoor(now)

        for room in self.rooms.values():
            await self._async_evaluate_room(room, now, force)
        if self._last_periodic_save is None or (now - self._last_periodic_save).total_seconds() >= 300:
            self._last_periodic_save = now
            self._save()  # Heizzeit nicht verlieren

        snapshot = (
            self.outdoor(),
            tuple(self.hass.states.is_state(p, "home") for p in self.presence_entities),
            self.vacation_active,
            self.vacation_until,
            self.holiday_today,
            self.school_today,
            self.away,
            tuple(
                (
                    r.room_id,
                    r.decision,
                    r.next_change_at,
                    r.window.paused,
                    r.available,
                    r.active,
                    tuple(r.temps.items()),
                    r.lead,
                    r.open_delay,
                    r.close_delay,
                    r.current_temperature,
                    r.current_humidity,
                    r.offset,
                    r.remote_measurement,
                    r.problem,
                    r.problems,
                    r.window_alert,
                    r.humidity_alert,
                    r.humid,
                    r.mold_risk,
                    round(r.wall_humidity or 0),
                    round(r.humidity_limit or 0),
                    round(r.airing_gain or 0, 1),
                    str(r.last_airing),
                    r.preheat_auto,
                    r.preheat_minutes,
                    r.preheat_for,
                    len(r.preheat_samples),
                    r.valve,
                    r.airing_minutes,
                    r.exercising,
                    r.manual_target,
                    r.manual_until,
                    r.battery,
                    r.underheat,
                    round(r.heat_seconds / 360),
                    round(r.valve_seconds / 36),
                    json.dumps(r.raw_program, sort_keys=True),
                )
                for r in self.ordered_rooms()
            ),
        )
        if snapshot != self._snapshot:
            self._snapshot = snapshot
            self._notify()

    def _read_number(self, entity_id: str | None) -> float | None:
        if not entity_id:
            return None
        state = self.hass.states.get(entity_id)
        if state is None:
            return None
        try:
            return float(state.state)
        except (TypeError, ValueError):
            return None  # unknown / unavailable

    def _read_device_extras(self, room: RoomRuntime) -> None:
        room.offset = self._read_number(room.offset_entity)
        room.offset_limits = None
        if room.offset_entity:
            st = self.hass.states.get(room.offset_entity)
            attrs = getattr(st, "attributes", None) or {}
            try:
                room.offset_limits = (
                    float(attrs.get("min", -5)),
                    float(attrs.get("max", 5)),
                    float(attrs.get("step", 0.5)),
                )
            except (TypeError, ValueError):
                room.offset_limits = (-5.0, 5.0, 0.5)
        room.remote_measurement = None
        if room.remote_entity:
            st = self.hass.states.get(room.remote_entity)
            if st is not None and st.state not in BAD_STATES:
                room.remote_measurement = st.state == "on"

    def _count_heat(self, room: RoomRuntime, now: datetime) -> None:
        """Heizzeit heute (und je Tag für den Vergleich) = Zeit mit Ventil über VALVE_OPEN_PERCENT.
        Dazu nach Öffnung gewichtet: 1 h bei 10 % zählt 0,1 h „voll offen“."""
        today = now.date()
        if room.heat_day != today:
            if room.heat_day is not None and room.seen_seconds > 0:
                room.heat_log[room.heat_day.isoformat()] = {
                    "valve": round(room.valve_seconds),
                    "open": round(room.heat_seconds),
                    "seen": round(room.seen_seconds),
                    "vacation": room.heat_vacation,
                }
                room.heat_log = heatlog.prune(room.heat_log, today)
            room.heat_day = today
            room.heat_seconds = 0.0
            room.valve_seconds = 0.0
            room.seen_seconds = 0.0
            room.heat_vacation = False
            room.heat_last = None
        room.heat_vacation = room.heat_vacation or self.vacation_active
        if room.heat_last is not None and room.heat_known:
            gap = (now - room.heat_last).total_seconds()
            if 0 < gap <= HEAT_GAP_MAX_SECONDS:
                room.seen_seconds += gap
                if room.heat_open:
                    room.heat_seconds += gap
                    room.valve_seconds += gap * min(100.0, room.heat_valve) / 100
        room.heat_last = now
        room.heat_known = room.valve is not None
        room.heat_open = room.valve is not None and room.valve > VALVE_OPEN_PERCENT
        room.heat_valve = float(room.valve) if room.heat_open else 0.0

    def _track_outdoor(self, now: datetime) -> None:
        """Außentemperatur träge nachführen (Wände) und als Tagesmittel sammeln (Vergleich)."""
        day = now.date().isoformat()
        if self._outdoor_day != day:
            if self._outdoor_day and self._outdoor_seconds >= heatlog.FULL_DAY_SECONDS:
                self.outdoor_log[self._outdoor_day] = round(self._outdoor_sum / self._outdoor_seconds, 1)
                self.outdoor_log = heatlog.prune(self.outdoor_log, now.date())
            self._outdoor_day = day
            self._outdoor_sum = 0.0
            self._outdoor_seconds = 0.0
        outside = self._read_number(self.outdoor_sensor)
        if outside is None:
            self._outdoor_last = None
            return
        gap = (now - self._outdoor_last).total_seconds() if self._outdoor_last else 0.0
        self._outdoor_last = now
        if self.outdoor_smooth is None:
            self.outdoor_smooth = outside
        if 0 < gap <= HEAT_GAP_MAX_SECONDS:
            self._outdoor_sum += outside * gap
            self._outdoor_seconds += gap
        if gap > 0:
            share = 1 - math.exp(-gap / (OUTDOOR_SMOOTH_HOURS * 3600))
            self.outdoor_smooth += (outside - self.outdoor_smooth) * share

    def _preheat_lead(self, room: RoomRuntime, now: datetime, change: tuple[datetime, str] | None) -> int:
        """Vorlauf für `decide`: gelernt oder – solange nichts gelernt ist – der eingestellte Wert.

        Hat das Vorheizen einmal begonnen, läuft es bis zum Wechsel weiter: Der Raum wird dabei
        wärmer, der berechnete Vorlauf also kürzer, und die Heizung würde sonst wieder abschalten.
        """
        school = self._school_for(room)
        if change is None or room.temps[change[1]] <= room.temps[stage_at(room.program, now, self.holidays, school)]:
            room.preheat_minutes = 0
            room.preheat_for = None
            return 0
        when, stage = change
        rate = self.preheat_rate(room)
        if rate is None or room.current_temperature is None:
            room.preheat_minutes = room.lead
        else:
            room.preheat_minutes = preheat.lead_minutes(rate, room.current_temperature, room.temps[stage])
        remaining = (when - now).total_seconds() / 60
        if room.preheat_for != when:
            room.preheat_for = when if remaining <= room.preheat_minutes else None
        return math.ceil(remaining) if room.preheat_for else 0

    def preheat_rate(self, room: RoomRuntime) -> float | None:
        """Gelernte Minuten je Grad beim aktuellen Wetter; None = aus oder noch zu wenig gemessen."""
        if not room.preheat_auto:
            return None
        return preheat.minutes_per_degree(room.preheat_samples, self._read_number(self.outdoor_sensor))

    def _learn_warmup(self, room: RoomRuntime, climate_state: Any, now: datetime, before: Decision | None) -> None:
        """Vom Wechsel auf Komfort an messen, wie lange der Raum zum Warmwerden braucht."""
        decision = room.decision
        temp = room.current_temperature
        undisturbed = (
            decision is not None
            and decision.stage == "comfort"
            and decision.reason == "plan"
            and temp is not None
            and room.active
            and room.available
            and climate_state is not None
            and climate_state.state != "off"
            and room.manual_target is None
            and room.open_any_since is None
            and not room.window.paused
        )
        run = room.warmup
        if run is None:
            started = undisturbed and before is not None and before.stage != "comfort"
            if started and decision.target - preheat.REACHED_GAP - temp >= preheat.MIN_RISE:
                room.warmup = {
                    "since": now,
                    "start": temp,
                    "last": temp,
                    "target": decision.target,
                    "outdoor": self._read_number(self.outdoor_sensor),
                }
            return
        minutes = (now - run["since"]).total_seconds() / 60
        undisturbed = undisturbed and decision.target == run["target"]
        if undisturbed:
            run["last"] = temp
        reached = undisturbed and temp >= run["target"] - preheat.REACHED_GAP
        if undisturbed and not reached and minutes < preheat.MAX_RUN_MINUTES:
            return
        room.warmup = None
        sample = preheat.make_sample(minutes, run["last"] - run["start"], run["outdoor"], now.date().isoformat(), reached)
        if sample:
            room.preheat_samples = [*room.preheat_samples, sample][-preheat.MAX_SAMPLES :]
            _LOGGER.debug("%s: Aufheizen gemessen: %s", room.name, sample)
            self._save()

    def _effective_target(self, room: RoomRuntime) -> float | None:
        if room.manual_target is not None:
            return room.manual_target
        return room.decision.target if room.decision else None

    def _check_underheat(self, room: RoomRuntime, climate_state: Any, now: datetime) -> None:
        """Komfort (oder Handwert) verlangt, Raum bleibt aber deutlich darunter."""
        target = self._effective_target(room)
        wants_warm = room.manual_target is not None or (room.decision is not None and room.decision.stage == "comfort")
        ok_to_judge = (
            room.active
            and room.available
            and not room.window.paused
            and not room.exercising
            and not (self.vacation_active or self.away)
            and (climate_state is None or climate_state.state != "off")
            and room.current_temperature is not None
            and target is not None
            and wants_warm
        )
        if ok_to_judge and room.current_temperature < target - UNDERHEAT_GAP:
            if room.underheat_since is None:
                room.underheat_since = now
                room.underheat_valve_max = 0.0
            if room.valve is not None:
                room.underheat_valve_max = max(room.underheat_valve_max, room.valve)
            room.underheat = (now - room.underheat_since).total_seconds() >= UNDERHEAT_MINUTES * 60
            return
        if ok_to_judge and room.underheat and room.current_temperature < target - UNDERHEAT_CLEAR_GAP:
            return  # Hysterese: erst ab knapp unter Soll wieder gut
        room.underheat_since = None
        room.underheat = False
        room.underheat_valve_max = 0.0
        room.underheat_notified = False

    def underheat_hint(self, room: RoomRuntime) -> str:
        if room.valve_entity is None:
            return "Heizkörper prüfen: wird er richtig warm?"
        v = round(room.underheat_valve_max)
        if v >= 60:
            return f"Ventil war bis {v} % offen – der Heizkörper wird vermutlich nicht warm genug (Vorlauf/Heizkessel prüfen)."
        if v <= 30:
            return f"Ventil öffnet nur bis {v} % – das Thermostat regelt sehr zurückhaltend. Komfort etwas höher stellen hilft."
        return f"Ventil bis {v} % offen. Heizkörper prüfen: wird er richtig warm?"

    async def _async_notify_underheat(self, room: RoomRuntime, now: datetime) -> None:
        if not room.underheat or room.underheat_notified or self._quiet(now):
            return
        target = self._effective_target(room)
        mins = int((now - room.underheat_since).total_seconds() // 60) if room.underheat_since else UNDERHEAT_MINUTES
        ist = f"{room.current_temperature:.1f}".replace(".", ",")
        soll = f"{target:.1f}".replace(".", ",")
        msg = f"Seit {mins} min {ist} °C statt {soll} °C. " + self.underheat_hint(room)
        if await self._async_notify(room, "underheat", f"{room.name}: wird nicht warm", msg, f"underheat_{room.slug}"):
            room.underheat_notified = True

    def _read_battery(self, room: RoomRuntime) -> None:
        low: tuple[float, str] | None = None
        for eid in room.battery_entities:
            value = self._read_number(eid)
            if value is None:
                continue
            if low is None or value < low[0]:
                low = (value, eid)
        room.battery, room.battery_entity = low if low else (None, None)

    def _check_problem(self, room: RoomRuntime, now: datetime) -> None:
        problems: list[str] = []
        if not room.available:
            problems.append("thermostat")
        if room.temp_sensor and room.current_temperature is None:
            problems.append("temperature_sensor")
        if room.battery is not None and room.battery <= self.battery_low:
            problems.append("battery")
        if problems:
            if room.problem_since is None:
                room.problem_since = now
            room.problems = tuple(problems)
            room.problem = (now - room.problem_since).total_seconds() >= PROBLEM_DELAY_SECONDS
        else:
            room.problem_since = None
            room.problems = ()
            room.problem = False

    async def _async_notify_problem(self, room: RoomRuntime, now: datetime) -> None:
        """Störung per Push melden – einmal je neuer Störung, nicht in der Ruhezeit."""
        current = room.problems if room.problem else ()
        if not current:
            room.problem_notified = ()
            return
        new = [p for p in current if p not in room.problem_notified]
        if not new or self._quiet(now):
            return
        parts = []
        for p in new:
            if p == "thermostat":
                parts.append("Thermostat nicht erreichbar")
            elif p == "temperature_sensor":
                parts.append("Raumfühler liefert keinen Wert")
            elif p == "battery":
                name = self._name_of(room.battery_entity) if room.battery_entity else "Gerät"
                parts.append(f"Batterie schwach ({round(room.battery or 0)} % – {name})")
        msg = ", ".join(parts) + "."
        if await self._async_notify(room, "problem", f"{room.name}: Störung", msg, f"problem_{room.slug}"):
            room.problem_notified = tuple(current)

    async def _async_check_ventilation(self, room: RoomRuntime, now: datetime) -> None:
        """Fenster zu lange offen (bei Kälte) und Luftfeuchte zu hoch."""
        # Fenster
        open_now = [w for w in room.windows if self.hass.states.is_state(w, "on")]
        if open_now:
            if room.open_any_since is None:
                room.open_any_since = now
            outside = self._read_number(self.outdoor_sensor)
            cold = self.outdoor_sensor is None or (outside is not None and outside < self.window_alert_below)
            minutes = (airing_minutes(outside) if self.airing_auto else None) or self.window_alert_minutes
            room.airing_minutes = minutes
            long_open = (now - room.open_any_since).total_seconds() >= minutes * 60
            room.window_alert = long_open and cold
        else:
            room.open_any_since = None
            room.airing_minutes = None
            room.window_alert = False
            room.window_notified = False
        self._track_airing(room, now)
        if room.window_alert and not room.window_notified and not self._quiet(now):
            names = [self._name_of(w) for w in open_now]
            outside = self._read_number(self.outdoor_sensor)
            open_min = max(1, round((now - room.open_any_since).total_seconds() / 60))
            msg = f"{' und '.join(names)} {'ist' if len(names) == 1 else 'sind'} seit {open_min} Minuten offen"
            msg += f", draußen sind es {round(outside)} °C." if outside is not None else "."
            if await self._async_notify(room, "window", f"{room.name}: Fenster offen", msg, f"window_{room.slug}"):
                room.window_notified = True

        await self._async_check_humidity(room, now)

    def _track_airing(self, room: RoomRuntime, now: datetime) -> None:
        """Was hat das Lüften gebracht? Vergleicht die Feuchte beim Öffnen mit der 10 Minuten nach dem Schließen."""
        temp, hum = room.air_temperature, room.current_humidity
        run = room.airing
        if room.open_any_since is not None:
            if run is None:
                if temp is not None and hum is not None:
                    grams = moisture.absolute_humidity(temp, hum)
                    room.airing = {"at": now, "before": hum, "grams": grams, "open": 0.0, "opened": now, "closed": None}
            elif run["closed"] is not None:  # gleich noch einmal geöffnet: gehört dazu
                run["opened"], run["closed"] = now, None
            return
        if run is None:
            return
        if run["closed"] is None:
            run["closed"] = now
            run["open"] += (now - run["opened"]).total_seconds()
        if (now - run["closed"]).total_seconds() < AIRING_SETTLE_SECONDS:
            return
        room.airing = None
        if run["open"] < AIRING_MIN_SECONDS or temp is None or hum is None:
            return
        room.last_airing = {
            "at": run["at"].isoformat(),
            "minutes": round(run["open"] / 60),
            "before": round(run["before"]),
            "after": round(hum),
            "grams": round(run["grams"] - moisture.absolute_humidity(temp, hum), 1),
        }
        self._save()

    def _read_moisture(self, room: RoomRuntime) -> None:
        """Feuchte an kalten Wandstellen schätzen und prüfen, ob Lüften trockenere Luft bringt."""
        temp, hum = room.air_temperature, room.current_humidity
        room.wall_humidity = room.humidity_limit = room.airing_gain = None
        if temp is None or hum is None:
            return
        if self.outdoor_smooth is not None and self.outdoor_sensor:
            wall = moisture.wall_temperature(temp, self.outdoor_smooth, self.wall_factor)
            room.wall_humidity = moisture.wall_humidity(temp, hum, wall)
            room.humidity_limit = moisture.humidity_limit(temp, wall)
        outside, outside_hum = self.outdoor()
        if outside is not None and outside_hum is not None:
            room.airing_gain = moisture.airing_gain(temp, hum, outside, outside_hum)

    async def _async_check_humidity(self, room: RoomRuntime, now: datetime) -> None:
        """Ans Lüften erinnern, wenn es zu feucht ist und die Außenluft hilft; vor Schimmel warnen."""
        self._read_moisture(room)
        gain = room.airing_gain
        # ohne Außenfeuchte ist der Nutzen unbekannt: dann wie bisher erinnern
        room.airing_worth = gain is None or gain >= (
            moisture.WORTH_KEEP_GRAMS if room.humidity_alert else moisture.WORTH_GRAMS
        )
        hum = room.current_humidity
        auto = self.humidity_auto and room.humidity_limit is not None
        threshold = room.humidity_limit if auto else self.humidity_threshold
        if hum is not None and hum > threshold:
            if room.humid_since is None:
                room.humid_since = now
            room.humid = (now - room.humid_since).total_seconds() >= self.humidity_minutes * 60
        else:
            room.humid_since = None
            room.humid = False
            if hum is None or hum < threshold - HUMIDITY_HYSTERESIS:
                room.humidity_notified = False
        room.humidity_alert = room.humid and room.airing_worth

        # Schimmel: erst, wenn es lange an der Wand zu feucht bleibt (nicht nach dem Duschen)
        wall = room.wall_humidity if auto else None
        if wall is not None and wall >= moisture.MOLD_HUMIDITY:
            room.mold_since = room.mold_since or now
        elif wall is None or wall < moisture.MOLD_CLEAR:
            room.mold_since = None
            room.mold_notified = False
        room.mold_risk = room.mold_since is not None and (now - room.mold_since).total_seconds() >= MOLD_HOURS * 3600

        if self._quiet(now) or room.open_any_since is not None:
            return
        if room.mold_risk and not room.mold_notified:
            help_text = (
                "Stoßlüften lohnt sich gerade."
                if room.airing_worth
                else "Lüften hilft gerade nicht, draußen ist es zu feucht – etwas wärmer heizen hilft."
            )
            hours = int((now - room.mold_since).total_seconds() // 3600)
            msg = f"Seit {hours} Stunden ist die Luft an kalten Wänden zu feucht (geschätzt {round(wall)} %). {help_text}"
            if await self._async_notify(room, "humidity", f"{room.name}: Schimmelgefahr", msg, f"mold_{room.slug}"):
                room.mold_notified = True
                room.humidity_notified = True
                room.humidity_pushed_at = now
            return
        recently = (
            auto
            and room.humidity_pushed_at is not None
            and (now - room.humidity_pushed_at).total_seconds() < HUMIDITY_PUSH_HOURS * 3600
        )
        if room.humidity_alert and not room.humidity_notified and not recently:
            msg = f"Luftfeuchte {round(hum)} % – bitte kurz stoßlüften."
            if auto:
                msg = f"Luftfeuchte {round(hum)} % – zu feucht für kalte Wände. Bitte kurz stoßlüften"
                msg += ", draußen ist es trockener." if gain is not None else "."
            if await self._async_notify(room, "humidity", f"{room.name} lüften", msg, f"humidity_{room.slug}"):
                room.humidity_notified = True
                room.humidity_pushed_at = now

    def _name_of(self, entity_id: str) -> str:
        state = self.hass.states.get(entity_id)
        name = getattr(state, "name", None) if state is not None else None
        return str(name or entity_id)

    async def _async_notify(
        self, room: RoomRuntime, kind: str, title: str, message: str, tag: str
    ) -> bool:
        """An die eingestellten Empfänger (und/oder das Skript) senden.

        Ohne Empfänger und Skript: nur Sensor und Karte. Rückgabe False nur, wenn
        alles fehlschlug (dann wird es beim nächsten Durchlauf erneut versucht).
        """
        url = str(self._conf.get(CONF_NOTIFY_URL, DEFAULT_NOTIFY_URL)).replace("{room}", room.slug)
        attempts = 0
        sent = 0

        for rec in self.recipients:
            if kind not in (rec.get(CONF_ALERTS) or ALERT_TYPES):
                continue
            person = rec.get(CONF_PERSON)
            if person and rec.get(CONF_ONLY_HOME, True) and not self.hass.states.is_state(person, "home"):
                continue
            action = str(rec.get(CONF_NOTIFY_ACTION) or "")
            if not action.startswith("notify."):
                continue
            attempts += 1
            try:
                await self.hass.services.async_call(
                    "notify",
                    action.split(".", 1)[1],
                    {
                        "title": title,
                        "message": message,
                        "data": {"tag": tag, "url": url, "group": "hinweise"},
                    },
                    blocking=False,
                )
                sent += 1
            except Exception as err:  # noqa: BLE001
                self._warn_once(f"notify:{action}", "Benachrichtigung über %s fehlgeschlagen: %s", action, err)

        script = self.notify_script
        if script:
            attempts += 1
            try:
                await self.hass.services.async_call(
                    "script",
                    "turn_on",
                    {
                        "entity_id": script,
                        "variables": {"title": title, "message": message, "tag": tag, "url": url},
                    },
                    blocking=False,
                )
                sent += 1
            except Exception as err:  # noqa: BLE001
                self._warn_once(f"notify:{script}", "Benachrichtigung über %s fehlgeschlagen: %s", script, err)

        return attempts == 0 or sent > 0

    async def _async_evaluate_room(self, room: RoomRuntime, now: datetime, force: bool) -> None:
        # Raumfühler und Geräte-Extras: nur Anzeige, die Regelung macht das Thermostat selbst
        room.current_temperature = self._read_number(room.temp_sensor)
        room.current_humidity = self._read_number(room.humidity_sensor)
        self._read_device_extras(room)
        room.valve = self._read_number(room.valve_entity)
        self._count_heat(room, now)
        self._read_battery(room)
        temp_for_dew = room.current_temperature
        if temp_for_dew is None:
            cs = self.hass.states.get(room.climate)
            ct = getattr(cs, "attributes", {}).get("current_temperature") if cs is not None else None
            temp_for_dew = float(ct) if isinstance(ct, (int, float)) else None
        room.air_temperature = temp_for_dew
        room.dew_point = dew_point(temp_for_dew, room.current_humidity)

        climate_state = self.hass.states.get(room.climate)
        was_available = room.available
        room.available = climate_state is not None and climate_state.state not in BAD_STATES
        if room.available and not was_available:
            # Nach Ausfall (z. B. Batteriewechsel) den Planwert einmal neu schreiben
            room.last_applied = None
            room.retry_after = None
        self._check_problem(room, now)
        await self._async_notify_problem(room, now)
        await self._async_check_ventilation(room, now)

        # --- Fensterpause
        if room.windows and room.available:
            any_open = any(self.hass.states.is_state(w, "on") for w in room.windows)
            action = window_step(
                room.window,
                any_open,
                now,
                climate_state.state == "heat",
                open_delay=room.open_delay,
                close_delay=room.close_delay,
            )
            if action == "pause":
                if not await self._call_climate("set_hvac_mode", room, {"hvac_mode": "off"}):
                    room.window.paused = False  # erneut versuchen (open_since bleibt)
                self._save()
            elif action == "resume":
                if await self._call_climate("set_hvac_mode", room, {"hvac_mode": "heat"}):
                    # Thermostat kann nach "Aus" einen anderen Wert haben: Plan neu schreiben
                    room.last_applied = None
                else:
                    # Heizung nicht wieder eingeschaltet: pausiert bleiben und neu versuchen
                    room.window.paused = True
                    room.window.closed_since = now - timedelta(seconds=room.close_delay)
                # Zustand neu lesen, damit der Plan sofort angewendet werden kann
                climate_state = self.hass.states.get(room.climate)
                self._save()
        elif room.window.paused and not room.windows:
            room.window.paused = False  # Fenster wurden aus der Konfiguration entfernt

        # --- Plan
        school = self._school_for(room)
        change = next_change(room.program, now, self.holidays, school)
        room.next_change_at, room.next_stage = change if change else (None, None)
        before = room.decision
        room.decision = decide(
            room.program,
            room.temps,
            now,
            self.holidays,
            lead_minutes=self._preheat_lead(room, now, change),
            vacation=self.vacation_active,
            away=self.away,
            school=school,
            vacation_temp=self.vacation_temp,
        )
        self._learn_warmup(room, climate_state, now, before)
        self._check_underheat(room, climate_state, now)
        await self._async_notify_underheat(room, now)

        if force:
            room.last_applied = None
        if not room.active or room.window.paused or not room.available:
            room.exercising = False
            return
        if climate_state is not None and climate_state.state == "off":
            room.exercising = False
            return  # bewusst aus: erst anwenden, wenn wieder Heizen
        self._track_manual(room, climate_state, now)
        # Sommerpflege: kurz voll öffnen, danach schreibt der Vergleich den Planwert zurück
        room.exercising = self._exercise_now(now)
        if room.exercising:
            target = VALVE_EXERCISE_TEMP
        elif room.manual_target is not None:
            target = room.manual_target
        else:
            target = room.decision.target
        if room.last_applied == target:
            return
        if room.retry_after and now < room.retry_after:
            return
        room.last_written_at = now  # schon vor dem Schreiben: die Rückmeldung ist kein Handwert
        ok = await self._call_climate("set_temperature", room, {"temperature": target})
        if ok:
            room.last_applied = target
            room.last_written_at = now
            room.retry_after = None
            self._save()
        else:
            room.retry_after = now + timedelta(seconds=RETRY_SECONDS)

    def _clear_manual(self, room: RoomRuntime) -> None:
        room.manual_target = None
        room.manual_since = None
        room.manual_until = None
        room.manual_plan_target = None
        room.manual_mode = None

    def _track_manual(self, room: RoomRuntime, climate_state: Any, now: datetime) -> None:
        """Von Hand geänderte Solltemperatur erkennen, halten und wieder beenden."""
        plan = room.decision.target if room.decision else None
        # Ende des Handwerts
        if room.manual_target is not None:
            expired = False
            if self.vacation_active or self.away:
                expired = True
            elif room.manual_mode == "next":
                expired = plan is not None and room.manual_plan_target is not None and abs(plan - room.manual_plan_target) > 0.01
            elif room.manual_until is not None:
                expired = now >= room.manual_until
            if expired:
                self._clear_manual(room)
                room.last_applied = None  # Planwert gleich schreiben
                self._save()
                return
        if room.exercising or room.last_applied is None or climate_state is None:
            return
        if room.last_written_at is not None and (now - room.last_written_at).total_seconds() < MANUAL_GRACE_SECONDS:
            return  # Thermostat meldet nach dem Schreiben evtl. noch kurz den alten Wert
        raw = (getattr(climate_state, "attributes", None) or {}).get("temperature")
        if not isinstance(raw, (int, float)):
            return
        reported = float(raw)
        if abs(reported - room.last_applied) < 0.05:
            return
        if room.manual_target is None and plan is not None and abs(reported - plan) < 0.05:
            room.last_applied = reported  # steht auf dem Planwert: das ist kein Handwert
            return
        # Von Hand zurück auf den Planwert gestellt
        if room.manual_target is not None and plan is not None and abs(reported - plan) < 0.05:
            self._clear_manual(room)
            room.last_applied = reported
            self._save()
            return
        if self.vacation_active or self.away:
            return  # dann gilt der Plan (höchstens Eco) weiter
        mode = self.manual_hold
        room.manual_target = reported
        room.manual_since = now
        room.manual_mode = mode
        room.manual_plan_target = plan
        room.manual_until = None
        if mode not in ("next", "keep"):
            try:
                room.manual_until = now + timedelta(minutes=int(mode))
            except ValueError:
                room.manual_mode = "next"
        room.last_applied = reported  # nicht zurückschreiben
        _LOGGER.debug("%s: Handwert %.1f °C erkannt (%s)", room.name, reported, room.manual_mode)
        self._save()

    async def async_set_manual(self, room_id: str, target: float | None = None, stage: str | None = None) -> None:
        """Handwert aus der Oberfläche: feste Temperatur (gilt wie eingestellt) oder Stufe bis zum nächsten Wechsel."""
        room = self.rooms[room_id]
        if stage is not None:
            target = float(room.temps[stage])
            mode = "next"
        else:
            mode = self.manual_hold
        if target is None:
            raise ValueError("target oder stage nötig")
        target = round(max(5.0, min(30.0, float(target))) * 2) / 2
        now = dt_util.now()
        plan = room.decision.target if room.decision else None
        if plan is not None and abs(target - plan) < 0.05 and not (self.vacation_active or self.away):
            # Planwert gewählt: das ist „zurück zum Plan“
            await self.async_reset_manual(room_id)
            return
        room.manual_target = target
        room.manual_since = now
        room.manual_mode = mode
        room.manual_plan_target = plan
        room.manual_until = None
        if mode not in ("next", "keep"):
            try:
                room.manual_until = now + timedelta(minutes=int(mode))
            except ValueError:
                room.manual_mode = "next"
        room.last_applied = None  # gleich schreiben
        self._save()
        await self._async_evaluate()

    async def async_reset_manual(self, room_id: str) -> None:
        """„Zurück zum Plan“."""
        room = self.rooms[room_id]
        self._clear_manual(room)
        room.last_applied = None
        self._save()
        await self._async_evaluate()

    async def _call_climate(self, service: str, room: RoomRuntime, data: dict[str, Any]) -> bool:
        try:
            await self.hass.services.async_call(
                "climate",
                service,
                {"entity_id": room.climate, **data},
                blocking=True,
            )
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("%s: climate.%s fehlgeschlagen: %s", room.name, service, err)
            return False
        return True

    # ------------------------------------------------------------------ Bedienung

    async def async_set_active(self, room_id: str, active: bool) -> None:
        room = self.rooms[room_id]
        room.active = active
        if active:
            room.last_applied = None  # aktuellen Plan sofort anwenden
        self._save()
        await self._async_evaluate()

    async def async_set_temp(self, room_id: str, stage: str, value: float) -> None:
        room = self.rooms[room_id]
        room.temps[stage] = float(value)
        room.last_applied = None if room.active else room.last_applied
        self._save()
        await self._async_evaluate()

    async def async_set_lead(self, room_id: str, minutes: int) -> None:
        self.rooms[room_id].lead = int(minutes)
        self._save()
        await self._async_evaluate()

    async def async_set_preheat_auto(self, room_id: str, auto: bool) -> None:
        self.rooms[room_id].preheat_auto = auto
        self._save()
        await self._async_evaluate()

    async def async_reset_preheat(self, room_id: str) -> None:
        """Gelerntes vergessen (z. B. nach neuem Heizkörper oder Umräumen)."""
        room = self.rooms[room_id]
        room.preheat_samples = []
        room.warmup = None
        self._save()
        await self._async_evaluate()

    async def async_set_window_delays(
        self, room_id: str, open_delay: int | None = None, close_delay: int | None = None
    ) -> None:
        room = self.rooms[room_id]
        if open_delay is not None:
            room.open_delay = max(0, int(open_delay))
        if close_delay is not None:
            room.close_delay = max(0, int(close_delay))
        self._save()
        await self._async_evaluate()

    async def async_set_program(self, room_id: str, raw: dict[str, Any]) -> None:
        room = self.rooms[room_id]
        program = parse_program(raw)  # wirft ValueError
        room.program = program
        room.raw_program = program_to_raw(program)
        self._save()
        await self._async_evaluate()

    async def async_copy_program(self, source_id: str, target_ids: list[str]) -> None:
        source = self.rooms[source_id]
        for rid in target_ids:
            if rid == source_id or rid not in self.rooms:
                continue
            room = self.rooms[rid]
            room.program = parse_program(source.raw_program)
            room.raw_program = program_to_raw(room.program)
        self._save()
        await self._async_evaluate()

    def ordered_rooms(self) -> list[RoomRuntime]:
        """Räume in der eingestellten Reihenfolge; neue Räume hinten, nach Name."""
        pos = {rid: i for i, rid in enumerate(self.room_order)}
        return sorted(
            self.rooms.values(),
            key=lambda r: (pos.get(r.room_id, len(pos)), r.name.lower()),
        )

    async def async_set_room_order(self, order: list[str]) -> None:
        known = [rid for rid in order if rid in self.rooms]
        rest = [r.room_id for r in self.ordered_rooms() if r.room_id not in known]
        self.room_order = known + rest
        self._save()
        self._snapshot = None  # Abonnenten sofort benachrichtigen
        await self._async_evaluate()

    async def async_set_offset(self, room_id: str, value: float) -> None:
        room = self.rooms[room_id]
        if not room.offset_entity:
            raise ValueError("Für diesen Raum ist keine Offset-Entität bekannt")
        await self.hass.services.async_call(
            "number",
            "set_value",
            {"entity_id": room.offset_entity, "value": float(value)},
            blocking=True,
        )
        await self._async_evaluate()

    async def async_set_vacation(self, active: bool) -> None:
        """Urlaubsmodus bleibt an, bis er ausgeschaltet wird."""
        self.vacation_active = active
        self.vacation_until = None
        self._save()
        await self._async_evaluate()

    async def async_apply_now(self) -> None:
        await self._async_evaluate(force=True)

    # ------------------------------------------------------------------ Karte / Diagnose

    def preheat_dict(self, room: RoomRuntime) -> dict[str, Any]:
        rate = self.preheat_rate(room)
        waiting = room.decision is not None and room.decision.stage == "eco" and room.next_stage == "comfort"
        starts = room.next_change_at - timedelta(minutes=room.preheat_minutes) if waiting else None
        return {
            "auto": room.preheat_auto,
            "learned": rate is not None,
            "samples": len(room.preheat_samples),
            "needed": preheat.MIN_SAMPLES,
            "per_degree": round(rate) if rate is not None else None,
            "minutes": room.preheat_minutes,
            "starts": starts.isoformat() if starts and room.decision.reason == "plan" else None,
        }

    def stats(self) -> dict[str, Any]:
        """Heizzeit der letzten 30 vollen Tage und Vergleich mit dem Zeitraum davor."""
        today = dt_util.now().date()
        rooms = [r for r in self.ordered_rooms() if r.valve_entity]
        logs = [r.heat_log for r in rooms]
        return {
            "days": [
                {
                    "date": day,
                    "outdoor": self.outdoor_log.get(day),
                    "hours": round(sum(log[day]["valve"] for log in logs if day in log) / 3600, 1)
                    if any(day in log for log in logs)
                    else None,
                    "vacation": any(log.get(day, {}).get("vacation") for log in logs),
                }
                for day in heatlog.window(today, max(heatlog.PERIODS))
            ],
            "periods": {
                str(days): {
                    "house": heatlog.summarize(logs, self.outdoor_log, today, days),
                    "rooms": {r.room_id: heatlog.summarize([r.heat_log], self.outdoor_log, today, days) for r in rooms},
                }
                for days in heatlog.PERIODS
            },
        }

    def as_dict(self) -> dict[str, Any]:
        return {
            "days": list(DAYS),
            "stages": list(STAGES),
            "holiday_today": self.holiday_today,
            "school_today": self.school_today,
            "away": self.away,
            "outdoor": dict(zip(("temperature", "humidity"), self.outdoor())),
            "presence": [
                {
                    "entity_id": p,
                    "name": str(getattr(self.hass.states.get(p), "name", None) or p),
                    "home": self.hass.states.is_state(p, "home"),
                }
                for p in self.presence_entities
            ],
            "holiday_next": (
                lambda d: d.isoformat() if d else None
            )(min((d for d in self.holidays if d >= dt_util.now().date()), default=None)),
            "vacation": {
                "active": self.vacation_active,
                "until": self.vacation_until.isoformat() if self.vacation_until else None,
                "temperature": self.vacation_temp,
            },
            "rooms": [
                {
                    "id": r.room_id,
                    "name": r.name,
                    "climate": r.climate,
                    "program": r.raw_program,
                    "temps": r.temps,
                    "lead": r.lead,
                    "active": r.active,
                    "available": r.available,
                    "paused": r.window.paused,
                    "stage": r.decision.stage if r.decision else None,
                    "planned_stage": r.decision.planned_stage if r.decision else None,
                    "target": r.decision.target if r.decision else None,
                    "reason": r.decision.reason if r.decision else None,
                    "next_change": r.next_change_at.isoformat() if r.next_change_at else None,
                    "next_stage": r.next_stage,
                    "current_temperature": r.current_temperature,
                    "current_humidity": r.current_humidity,
                    "school_weekend": r.school_weekend,
                    "has_windows": bool(r.windows),
                    "window_open_delay": r.open_delay,
                    "window_close_delay": r.close_delay,
                    "offset_entity": r.offset_entity,
                    "offset": r.offset,
                    "offset_limits": list(r.offset_limits) if r.offset_limits else None,
                    "remote_measurement": r.remote_measurement,
                    "problem": r.problem,
                    "problems": list(r.problems),
                    "window_alert": r.window_alert,
                    "humidity_alert": r.humidity_alert,
                    "humid": r.humid,
                    "mold_risk": r.mold_risk,
                    "wall_humidity": round(r.wall_humidity) if r.wall_humidity is not None else None,
                    "humidity_limit": round(r.humidity_limit if self.humidity_auto and r.humidity_limit is not None else self.humidity_threshold),
                    "airing_gain": round(r.airing_gain, 1) if r.airing_gain is not None else None,
                    "airing_worth": r.airing_worth,
                    "last_airing": r.last_airing,
                    "preheat": self.preheat_dict(r),
                    "window_open_since": r.open_any_since.isoformat() if r.open_any_since else None,
                    "airing_minutes": r.airing_minutes,
                    "valve": r.valve,
                    "dew_point": r.dew_point,
                    "exercising": r.exercising,
                    "manual": (
                        {
                            "target": r.manual_target,
                            "mode": r.manual_mode,
                            "since": r.manual_since.isoformat() if r.manual_since else None,
                            "until": (
                                r.manual_until.isoformat()
                                if r.manual_until
                                else (r.next_change_at.isoformat() if r.manual_mode == "next" and r.next_change_at else None)
                            ),
                        }
                        if r.manual_target is not None
                        else None
                    ),
                    "battery": r.battery,
                    "battery_entity": r.battery_entity,
                    "heating": (r.valve > VALVE_OPEN_PERCENT) if r.valve is not None else None,
                    "heating_hours_today": round(r.heat_seconds / 3600, 2) if r.valve_entity else None,
                    "valve_hours_today": round(r.valve_seconds / 3600, 2) if r.valve_entity else None,
                    "valve_avg_today": (
                        round(100 * r.valve_seconds / r.heat_seconds) if r.valve_entity and r.heat_seconds >= 60 else None
                    ),
                    "underheat": r.underheat,
                    "underheat_since": r.underheat_since.isoformat() if r.underheat_since else None,
                    "underheat_hint": self.underheat_hint(r) if r.underheat else None,
                    "temperature_entity": r.temp_sensor,
                    "valve_entity": r.valve_entity,
                    "windows": list(r.windows),
                    "slug": r.slug,
                }
                for r in self.ordered_rooms()
            ],
        }

    def diagnostics(self) -> dict[str, Any]:
        data = self.as_dict()
        data["config"] = {k: v for k, v in self._conf.items()}
        data["outdoor_log"] = self.outdoor_log
        data["outdoor_smooth"] = self.outdoor_smooth
        data["holidays"] = sorted(d.isoformat() for d in self.holidays)
        data["school_days"] = sorted(d.isoformat() for d in self.school_days)
        data["holidays_refreshed"] = (
            self._holiday_refreshed.isoformat() if self._holiday_refreshed else None
        )
        for room_dict in data["rooms"]:
            r = self.rooms[room_dict["id"]]
            room_dict["runtime"] = {
                "last_applied": r.last_applied,
                "last_written_at": r.last_written_at.isoformat() if r.last_written_at else None,
                "retry_after": r.retry_after.isoformat() if r.retry_after else None,
                "window": {
                    "entities": r.windows,
                    "paused": r.window.paused,
                    "open_since": r.window.open_since.isoformat() if r.window.open_since else None,
                    "closed_since": r.window.closed_since.isoformat() if r.window.closed_since else None,
                },
                "temperature_entity": r.temp_sensor,
                "humidity_entity": r.humidity_sensor,
                "remote_entity": r.remote_entity,
                "problem_since": r.problem_since.isoformat() if r.problem_since else None,
                "battery_entities": list(r.battery_entities),
                "preheat_samples": r.preheat_samples,
                "preheat_for": r.preheat_for.isoformat() if r.preheat_for else None,
                "warmup": {**r.warmup, "since": r.warmup["since"].isoformat()} if r.warmup else None,
                "heat_log": r.heat_log,
                "problem_notified": list(r.problem_notified),
            }
        return data


def _event_dates(ev: dict[str, Any]) -> set[date]:
    """Tage eines Kalenderereignisses. Ganztägig: Ende ist exklusiv."""
    start_raw, end_raw = str(ev.get("start", "")), str(ev.get("end", ""))
    try:
        if len(start_raw) == 10:  # ganztägig "YYYY-MM-DD"
            start = date.fromisoformat(start_raw)
            end = date.fromisoformat(end_raw) if len(end_raw) == 10 else start + timedelta(days=1)
            days = max((end - start).days, 1)
            return {start + timedelta(days=i) for i in range(days)}
        return {datetime.fromisoformat(start_raw).date()}
    except ValueError:
        return set()


def dew_point(temp: float | None, humidity: float | None) -> float | None:
    """Taupunkt nach Magnus (°C)."""
    if temp is None or humidity is None or humidity <= 0:
        return None
    gamma = math.log(humidity / 100) + 17.62 * temp / (243.12 + temp)
    return round(243.12 * gamma / (17.62 - gamma), 1)


def airing_minutes(outside: float | None) -> int | None:
    """Empfohlene Stoßlüftdauer nach Außentemperatur."""
    if outside is None:
        return None
    if outside <= 0:
        return 5
    if outside <= 5:
        return 8
    if outside <= 10:
        return 10
    if outside <= 15:
        return 15
    return 20
