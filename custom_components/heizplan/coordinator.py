"""Koordinator: hält Zustand, wertet Pläne aus und steuert die Thermostate."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import (
    CONF_AWAY_DELAY,
    CONF_CLIMATE,
    CONF_CLOSE_DELAY,
    CONF_HOLIDAY_ENTITY,
    CONF_HUMIDITY_SENSOR,
    CONF_NAME,
    CONF_OPEN_DELAY,
    CONF_PRESENCE,
    CONF_TEMP_SENSOR,
    CONF_WINDOWS,
    DEFAULT_AWAY_DELAY,
    DEFAULT_CLOSE_DELAY,
    DEFAULT_LEAD,
    DEFAULT_OPEN_DELAY,
    DOMAIN,
    HOLIDAY_REFRESH_SECONDS,
    STORAGE_VERSION,
    TICK_SECONDS,
)
from .logic import (
    DAYS,
    DEFAULT_TEMPS,
    STAGES,
    Decision,
    Program,
    WindowState,
    decide,
    default_program,
    next_change,
    parse_program,
    program_to_raw,
    window_step,
)

_LOGGER = logging.getLogger(__name__)

RETRY_SECONDS = 60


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
    # gespeichert
    raw_program: dict[str, Any]
    program: Program
    temps: dict[str, float]
    lead: int
    active: bool
    last_applied: float | None
    # Laufzeit
    window: WindowState = field(default_factory=WindowState)
    decision: Decision | None = None
    next_change_at: datetime | None = None
    next_stage: str | None = None
    available: bool = True
    retry_after: datetime | None = None
    current_temperature: float | None = None
    current_humidity: float | None = None


class HeizplanCoordinator:
    """Zentrale Steuerung. Entitäten melden sich über async_add_listener an."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self._store: Store[dict[str, Any]] = Store(
            hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}"
        )
        self.rooms: dict[str, RoomRuntime] = {}
        self.vacation_active = False
        self.vacation_until: date | None = None
        self.holidays: set[date] = set()
        self.holiday_today = False
        self.away = False
        self._away_since: datetime | None = None
        self._holiday_refreshed: datetime | None = None
        self._holiday_warned = False
        self._listeners: list[Callable[[], None]] = []
        self._unsubs: list[Callable[[], None]] = []
        self._snapshot: Any = None
        self._running = False

    # ------------------------------------------------------------------ Konfig

    @property
    def _conf(self) -> dict[str, Any]:
        return {**self.entry.data, **self.entry.options}

    @property
    def holiday_entity(self) -> str | None:
        return self._conf.get(CONF_HOLIDAY_ENTITY) or None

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

    # ------------------------------------------------------------------ Start/Stop

    async def async_start(self) -> None:
        stored = await self._store.async_load() or {}
        stored_rooms: dict[str, Any] = stored.get("rooms", {})
        vac = stored.get("vacation", {})
        self.vacation_active = bool(vac.get("active", False))
        until = vac.get("until")
        self.vacation_until = date.fromisoformat(until) if until else None

        self.rooms = {}
        for subentry_id, sub in self.entry.subentries.items():
            data = sub.data
            saved = stored_rooms.get(subentry_id, {})
            raw = saved.get("program") or default_program()
            try:
                program = parse_program(raw)
            except ValueError as err:
                _LOGGER.warning("Gespeicherter Plan für %s ungültig (%s), nutze Standard", sub.title, err)
                raw = default_program()
                program = parse_program(raw)
            temps = {s: float(saved.get("temps", {}).get(s, DEFAULT_TEMPS[s])) for s in STAGES}
            room = RoomRuntime(
                room_id=subentry_id,
                name=str(data[CONF_NAME]).strip(),
                slug=data.get("slug") or subentry_id,
                climate=data[CONF_CLIMATE],
                windows=list(data.get(CONF_WINDOWS) or []),
                temp_sensor=data.get(CONF_TEMP_SENSOR) or None,
                humidity_sensor=data.get(CONF_HUMIDITY_SENSOR) or None,
                raw_program=raw,
                program=program,
                temps=temps,
                lead=int(saved.get("lead", DEFAULT_LEAD)),
                active=bool(saved.get("active", True)),
                last_applied=saved.get("last_applied"),
            )
            room.window.paused = bool(saved.get("paused", False))
            self.rooms[subentry_id] = room

        watched = {r.climate for r in self.rooms.values()}
        for r in self.rooms.values():
            watched.update(r.windows)
            watched.update(e for e in (r.temp_sensor, r.humidity_sensor) if e)
        watched.update(self.presence_entities)
        if self.holiday_entity:
            watched.add(self.holiday_entity)
        if watched:
            self._unsubs.append(
                async_track_state_change_event(self.hass, sorted(watched), self._state_changed)
            )
        self._unsubs.append(
            async_track_time_interval(self.hass, self._tick, timedelta(seconds=TICK_SECONDS))
        )
        self._running = True
        await self._async_refresh_holidays()
        await self._async_evaluate()
        self._save()

    async def async_stop(self) -> None:
        self._running = False
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()
        await self._store.async_save(self._serialize())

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
                }
                for rid, r in self.rooms.items()
            },
            "vacation": {
                "active": self.vacation_active,
                "until": self.vacation_until.isoformat() if self.vacation_until else None,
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

    # ------------------------------------------------------------------ Feiertage

    async def _async_refresh_holidays(self) -> None:
        entity = self.holiday_entity
        now = dt_util.now()
        self._holiday_refreshed = now
        if not entity:
            self.holidays = set()
            return
        if entity.startswith("calendar."):
            start = dt_util.start_of_local_day(now)
            end = start + timedelta(days=4)
            try:
                response = await self.hass.services.async_call(
                    "calendar",
                    "get_events",
                    {
                        "entity_id": entity,
                        "start_date_time": start.isoformat(),
                        "end_date_time": end.isoformat(),
                    },
                    blocking=True,
                    return_response=True,
                )
            except Exception as err:  # noqa: BLE001 - Dienstfehler dürfen nichts blockieren
                if not self._holiday_warned:
                    _LOGGER.warning("Feiertage aus %s nicht abrufbar: %s", entity, err)
                    self._holiday_warned = True
                # Nicht eine Stunde warten (z. B. Kalender beim Start noch nicht geladen)
                self._holiday_refreshed = now - timedelta(
                    seconds=HOLIDAY_REFRESH_SECONDS - RETRY_SECONDS
                )
                return
            self._holiday_warned = False
            found: set[date] = set()
            events = (response or {}).get(entity, {}).get("events", [])
            for ev in events:
                found.update(_event_dates(ev))
            self.holidays = found
        else:
            # binary_sensor o. ä.: nur "heute" ist bekannt
            state = self.hass.states.get(entity)
            today = dt_util.now().date()
            self.holidays = {today} if state is not None and state.state == "on" else set()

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
        known = [s.state for s in states if s is not None and s.state not in ("unknown", "unavailable")]
        if not known or any(s == "home" for s in known):
            self._away_since = None
            return False
        if self._away_since is None:
            self._away_since = now
        return (now - self._away_since).total_seconds() >= self.away_delay * 60

    # ------------------------------------------------------------------ Auswertung

    async def _async_evaluate(self, force: bool = False) -> None:
        if not self._running:
            return
        now = dt_util.now()

        if (
            self._holiday_refreshed is None
            or (now - self._holiday_refreshed).total_seconds() >= HOLIDAY_REFRESH_SECONDS
            or self._holiday_refreshed.date() != now.date()
        ):
            await self._async_refresh_holidays()
        self._holiday_for_binary()
        self.holiday_today = now.date() in self.holidays

        if self.vacation_active and self.vacation_until and now.date() > self.vacation_until:
            self.vacation_active = False
            self.vacation_until = None
            self._save()

        self.away = self._compute_away(now)

        for room in self.rooms.values():
            await self._async_evaluate_room(room, now, force)

        snapshot = (
            self.vacation_active,
            self.vacation_until,
            self.holiday_today,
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
                    r.current_temperature,
                    r.current_humidity,
                )
                for r in self.rooms.values()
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

    async def _async_evaluate_room(self, room: RoomRuntime, now: datetime, force: bool) -> None:
        # Raumfühler: nur Anzeige, die Regelung macht das Thermostat selbst
        room.current_temperature = self._read_number(room.temp_sensor)
        room.current_humidity = self._read_number(room.humidity_sensor)

        climate_state = self.hass.states.get(room.climate)
        room.available = climate_state is not None and climate_state.state not in (
            "unavailable",
            "unknown",
        )

        # --- Fensterpause
        if room.windows and room.available:
            any_open = any(self.hass.states.is_state(w, "on") for w in room.windows)
            action = window_step(
                room.window,
                any_open,
                now,
                climate_state.state == "heat",
                open_delay=self.open_delay,
                close_delay=self.close_delay,
            )
            if action == "pause":
                if not await self._call_climate("set_hvac_mode", room, {"hvac_mode": "off"}):
                    room.window.paused = False  # erneut versuchen (open_since bleibt)
                self._save()
            elif action == "resume":
                if not await self._call_climate("set_hvac_mode", room, {"hvac_mode": "heat"}):
                    # Heizung nicht wieder eingeschaltet: pausiert bleiben und neu versuchen
                    room.window.paused = True
                    room.window.closed_since = now - timedelta(seconds=self.close_delay)
                # Zustand neu lesen, damit der Plan sofort angewendet werden kann
                climate_state = self.hass.states.get(room.climate)
                self._save()
        elif room.window.paused and not room.windows:
            room.window.paused = False  # Fenster wurden aus der Konfiguration entfernt

        # --- Plan
        room.decision = decide(
            room.program,
            room.temps,
            now,
            self.holidays,
            lead_minutes=room.lead,
            vacation=self.vacation_active,
            away=self.away,
        )
        change = next_change(room.program, now, self.holidays)
        room.next_change_at, room.next_stage = change if change else (None, None)

        if force:
            room.last_applied = None
        if not room.active or room.window.paused or not room.available:
            return
        if climate_state is not None and climate_state.state == "off":
            return  # bewusst aus: erst anwenden, wenn wieder Heizen
        if room.last_applied == room.decision.target:
            return
        if room.retry_after and now < room.retry_after:
            return
        ok = await self._call_climate(
            "set_temperature", room, {"temperature": room.decision.target}
        )
        if ok:
            room.last_applied = room.decision.target
            room.retry_after = None
            self._save()
        else:
            room.retry_after = now + timedelta(seconds=RETRY_SECONDS)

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

    async def async_set_program(self, room_id: str, raw: dict[str, Any]) -> None:
        room = self.rooms[room_id]
        program = parse_program(raw)  # wirft ValueError
        room.program = program
        room.raw_program = program_to_raw(program)
        self._save()
        await self._async_evaluate()

    async def async_set_vacation(self, active: bool, until: date | None = None) -> None:
        self.vacation_active = active
        self.vacation_until = until if active else None
        self._save()
        await self._async_evaluate()

    async def async_apply_now(self) -> None:
        await self._async_evaluate(force=True)

    # ------------------------------------------------------------------ Karte

    def as_dict(self) -> dict[str, Any]:
        return {
            "days": list(DAYS),
            "stages": list(STAGES),
            "holiday_today": self.holiday_today,
            "away": self.away,
            "vacation": {
                "active": self.vacation_active,
                "until": self.vacation_until.isoformat() if self.vacation_until else None,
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
                }
                for r in self.rooms.values()
            ],
        }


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
