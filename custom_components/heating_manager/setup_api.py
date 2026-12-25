"""Einrichtung im Panel: Einstellungen, Räume und Empfänger lesen und schreiben.

Alles, was früher über „Geräte & Dienste“ lief, geht hierüber. Räume und Empfänger
bleiben Unterelemente des Eintrags (so funktionieren auch die Dialoge unter Geräte &
Dienste weiter); Änderungen daran laden die Integration neu. Einstellungen werden
ohne Neuladen übernommen.
"""

from __future__ import annotations

from types import MappingProxyType
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import slugify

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
    CONF_OFFSET_ENTITY,
    CONF_ONLY_HOME,
    CONF_OPEN_DELAY,
    CONF_OUTDOOR_HUMIDITY,
    CONF_OUTDOOR_SENSOR,
    CONF_PERSON,
    CONF_PRESENCE,
    CONF_QUIET_END,
    CONF_QUIET_START,
    CONF_SCHOOL_ENTITY,
    CONF_SCHOOL_WEEKEND,
    CONF_SLUG,
    CONF_TEMP_SENSOR,
    CONF_VALVE_EXERCISE,
    CONF_MANUAL_HOLD,
    CONF_BATTERY_LOW,
    CONF_VACATION_TEMP,
    CONF_WALL,
    DEFAULT_HUMIDITY_AUTO,
    DEFAULT_WALL,
    WALL_CHOICES,
    MANUAL_HOLD_CHOICES,
    DEFAULT_MANUAL_HOLD,
    DEFAULT_BATTERY_LOW,
    DEFAULT_VACATION_TEMP,
    CONF_WINDOW_ALERT_BELOW,
    CONF_WINDOW_ALERT_MINUTES,
    CONF_WINDOWS,
    DEFAULT_AIRING_AUTO,
    DEFAULT_AWAY_DELAY,
    DEFAULT_CLOSE_DELAY,
    DEFAULT_HUMIDITY_MINUTES,
    DEFAULT_HUMIDITY_THRESHOLD,
    DEFAULT_NOTIFY_URL,
    DEFAULT_OPEN_DELAY,
    DEFAULT_QUIET_END,
    DEFAULT_QUIET_START,
    DEFAULT_VALVE_EXERCISE,
    DEFAULT_WINDOW_ALERT_BELOW,
    DEFAULT_WINDOW_ALERT_MINUTES,
    SUBENTRY_RECIPIENT,
    SUBENTRY_ROOM,
)

_ENT = vol.Any(None, "", vol.Match(r"^[a-z_]+\.[a-z0-9_]+$"))
_TIME = vol.Match(r"^\d{2}:\d{2}(:\d{2})?$")

OPTIONS_SCHEMA = vol.Schema(
    {
        vol.Optional(CONF_HOLIDAY_ENTITY): _ENT,
        vol.Optional(CONF_SCHOOL_ENTITY): _ENT,
        vol.Optional(CONF_PRESENCE): [vol.Match(r"^person\.[a-z0-9_]+$")],
        vol.Optional(CONF_AWAY_DELAY): vol.All(vol.Coerce(float), vol.Range(min=0, max=240)),
        vol.Optional(CONF_OPEN_DELAY): vol.All(vol.Coerce(float), vol.Range(min=0, max=900)),
        vol.Optional(CONF_CLOSE_DELAY): vol.All(vol.Coerce(float), vol.Range(min=0, max=900)),
        vol.Optional(CONF_NOTIFY_SCRIPT): _ENT,
        vol.Optional(CONF_OUTDOOR_SENSOR): _ENT,
        vol.Optional(CONF_OUTDOOR_HUMIDITY): _ENT,
        vol.Optional(CONF_AIRING_AUTO): bool,
        vol.Optional(CONF_VALVE_EXERCISE): bool,
        vol.Optional(CONF_MANUAL_HOLD): vol.In(MANUAL_HOLD_CHOICES),
        vol.Optional(CONF_BATTERY_LOW): vol.All(vol.Coerce(float), vol.Range(min=5, max=50)),
        vol.Optional(CONF_VACATION_TEMP): vol.All(vol.Coerce(float), vol.Range(min=5, max=25)),
        vol.Optional(CONF_WINDOW_ALERT_MINUTES): vol.All(vol.Coerce(float), vol.Range(min=1, max=180)),
        vol.Optional(CONF_WINDOW_ALERT_BELOW): vol.All(vol.Coerce(float), vol.Range(min=-20, max=30)),
        vol.Optional(CONF_HUMIDITY_THRESHOLD): vol.All(vol.Coerce(float), vol.Range(min=40, max=95)),
        vol.Optional(CONF_HUMIDITY_MINUTES): vol.All(vol.Coerce(float), vol.Range(min=1, max=120)),
        vol.Optional(CONF_HUMIDITY_AUTO): bool,
        vol.Optional(CONF_WALL): vol.In(WALL_CHOICES),
        vol.Optional(CONF_QUIET_START): _TIME,
        vol.Optional(CONF_QUIET_END): _TIME,
        vol.Optional(CONF_NOTIFY_URL): str,
    }
)

DEFAULT_OPTIONS: dict[str, Any] = {
    CONF_AWAY_DELAY: DEFAULT_AWAY_DELAY,
    CONF_OPEN_DELAY: DEFAULT_OPEN_DELAY,
    CONF_CLOSE_DELAY: DEFAULT_CLOSE_DELAY,
    CONF_AIRING_AUTO: DEFAULT_AIRING_AUTO,
    CONF_VALVE_EXERCISE: DEFAULT_VALVE_EXERCISE,
    CONF_MANUAL_HOLD: DEFAULT_MANUAL_HOLD,
    CONF_BATTERY_LOW: DEFAULT_BATTERY_LOW,
    CONF_VACATION_TEMP: DEFAULT_VACATION_TEMP,
    CONF_WINDOW_ALERT_MINUTES: DEFAULT_WINDOW_ALERT_MINUTES,
    CONF_WINDOW_ALERT_BELOW: DEFAULT_WINDOW_ALERT_BELOW,
    CONF_HUMIDITY_THRESHOLD: DEFAULT_HUMIDITY_THRESHOLD,
    CONF_HUMIDITY_MINUTES: DEFAULT_HUMIDITY_MINUTES,
    CONF_HUMIDITY_AUTO: DEFAULT_HUMIDITY_AUTO,
    CONF_WALL: DEFAULT_WALL,
    CONF_QUIET_START: DEFAULT_QUIET_START,
    CONF_QUIET_END: DEFAULT_QUIET_END,
    CONF_NOTIFY_URL: DEFAULT_NOTIFY_URL,
}

ROOM_KEYS = (
    CONF_NAME, CONF_SLUG, CONF_CLIMATE, CONF_WINDOWS, CONF_TEMP_SENSOR, CONF_HUMIDITY_SENSOR,
    CONF_OFFSET_ENTITY, CONF_SCHOOL_WEEKEND,
)
RECIPIENT_KEYS = (CONF_NOTIFY_ACTION, CONF_PERSON, CONF_ONLY_HOME, CONF_ALERTS)


def current_options(entry: ConfigEntry) -> dict[str, Any]:
    return {**DEFAULT_OPTIONS, **dict(entry.options or entry.data)}


def config_snapshot(entry: ConfigEntry) -> dict[str, Any]:
    subs = sorted(entry.subentries.items(), key=lambda kv: kv[1].title.lower())
    return {
        "options": current_options(entry),
        "rooms": [
            {"id": sid, "title": sub.title, "data": dict(sub.data)}
            for sid, sub in subs
            if sub.subentry_type == SUBENTRY_ROOM
        ],
        "recipients": [
            {"id": sid, "title": sub.title, "data": dict(sub.data)}
            for sid, sub in subs
            if sub.subentry_type == SUBENTRY_RECIPIENT
        ],
    }


def set_options(hass: HomeAssistant, entry: ConfigEntry, patch: dict[str, Any]) -> None:
    patch = OPTIONS_SCHEMA(patch)
    new = current_options(entry)
    for key, value in patch.items():
        if value in (None, ""):
            new.pop(key, None)
        else:
            new[key] = value
    hass.config_entries.async_update_entry(entry, options=new)


# ---------------------------------------------------------------------- Räume und Empfänger


def _clean(data: dict[str, Any], keys: tuple[str, ...]) -> dict[str, Any]:
    return {k: v for k, v in data.items() if k in keys and v not in (None, "", [])}


def _validate_room(hass: HomeAssistant, entry: ConfigEntry, sub_id: str | None, data: dict) -> dict:
    data = _clean(data, ROOM_KEYS)
    data[CONF_NAME] = str(data.get(CONF_NAME, "")).strip()
    if not data[CONF_NAME]:
        raise vol.Invalid("Bitte einen Namen eingeben")
    climate = data.get(CONF_CLIMATE, "")
    if not str(climate).startswith("climate.") or hass.states.get(climate) is None:
        raise vol.Invalid("Bitte ein Thermostat auswählen")
    data[CONF_WINDOWS] = [w for w in data.get(CONF_WINDOWS, []) if str(w).startswith("binary_sensor.")]
    data[CONF_SCHOOL_WEEKEND] = bool(data.get(CONF_SCHOOL_WEEKEND, False))
    if sub_id:  # Kennung bleibt nach dem Anlegen fest (Entity-IDs)
        data[CONF_SLUG] = entry.subentries[sub_id].data.get(CONF_SLUG)
    else:
        slug = slugify(data.get(CONF_SLUG) or data[CONF_NAME])
        if not slug:
            raise vol.Invalid("Ungültige Kennung")
        if any(
            s.subentry_type == SUBENTRY_ROOM and s.data.get(CONF_SLUG) == slug
            for s in entry.subentries.values()
        ):
            raise vol.Invalid(f"Die Kennung „{slug}“ wird schon verwendet")
        data[CONF_SLUG] = slug
    return data


def _validate_recipient(hass: HomeAssistant, data: dict) -> dict:
    data = _clean(data, RECIPIENT_KEYS)
    action = str(data.get(CONF_NOTIFY_ACTION, ""))
    if not action.startswith("notify.") or not hass.services.has_service("notify", action.split(".", 1)[1]):
        raise vol.Invalid("Bitte eine Benachrichtigungs-Aktion auswählen")
    alerts = [a for a in data.get(CONF_ALERTS, ALERT_TYPES) if a in ALERT_TYPES]
    if not alerts:
        raise vol.Invalid("Mindestens einen Hinweis auswählen")
    data[CONF_ALERTS] = alerts
    data[CONF_ONLY_HOME] = bool(data.get(CONF_ONLY_HOME, True))
    return data


def _recipient_title(hass: HomeAssistant, data: dict) -> str:
    person = data.get(CONF_PERSON)
    if person and (state := hass.states.get(person)) is not None:
        return str(state.name)
    action = str(data.get(CONF_NOTIFY_ACTION, ""))
    return action.removeprefix("notify.").removeprefix("mobile_app_").replace("_", " ").title()


def async_save_subentry(
    hass: HomeAssistant, entry: ConfigEntry, subentry_type: str, sub_id: str | None, data: dict
) -> str:
    if sub_id and sub_id not in entry.subentries:
        raise vol.Invalid("Nicht gefunden")
    if subentry_type == SUBENTRY_ROOM:
        data = _validate_room(hass, entry, sub_id, data)
        title = data[CONF_NAME]
    else:
        data = _validate_recipient(hass, data)
        title = _recipient_title(hass, data)
    if sub_id:
        hass.config_entries.async_update_subentry(
            entry, entry.subentries[sub_id], data=data, title=title
        )
        return sub_id
    sub = ConfigSubentry(
        data=MappingProxyType(data), subentry_type=subentry_type, title=title, unique_id=None
    )
    hass.config_entries.async_add_subentry(entry, sub)
    return sub.subentry_id


def async_delete_subentry(hass: HomeAssistant, entry: ConfigEntry, sub_id: str) -> None:
    hass.config_entries.async_remove_subentry(entry, sub_id)


# ---------------------------------------------------------------------- Auswahllisten


def candidates(hass: HomeAssistant) -> dict[str, Any]:
    """Was in den Auswahllisten des Panels steht, mit Bereich; plus Vorschläge je Thermostat."""
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    area_reg = ar.async_get(hass)

    def area_of(entity_id: str) -> str | None:
        ent = ent_reg.async_get(entity_id)
        if ent is None:
            return None
        if ent.area_id:
            return ent.area_id
        if ent.device_id and (dev := dev_reg.async_get(ent.device_id)) is not None:
            return dev.area_id
        return None

    def item(state) -> dict[str, Any]:
        area_id = area_of(state.entity_id)
        area = area_reg.async_get_area(area_id) if area_id else None
        return {
            "entity_id": state.entity_id,
            "name": state.name,
            "area": area.name if area else None,
            "area_id": area_id,
        }

    lists: dict[str, list] = {k: [] for k in (
        "climate", "window", "temperature", "humidity", "number", "person", "calendar",
        "holiday", "script",
    )}
    for state in hass.states.async_all():
        domain = state.domain
        dc = state.attributes.get("device_class")
        if domain == "climate":
            lists["climate"].append(item(state))
        elif domain == "binary_sensor" and dc in ("window", "door", "opening"):
            lists["window"].append(item(state))
        elif domain == "binary_sensor":
            lists["holiday"].append(item(state))
        elif domain == "sensor" and dc == "temperature":
            lists["temperature"].append(item(state))
        elif domain == "sensor" and dc == "humidity":
            lists["humidity"].append(item(state))
        elif domain == "number" and "offset" in state.entity_id:
            lists["number"].append(item(state))
        elif domain == "person":
            lists["person"].append(item(state))
        elif domain == "calendar":
            lists["calendar"].append(item(state))
        elif domain == "script":
            lists["script"].append(item(state))
    for values in lists.values():
        values.sort(key=lambda i: ((i["area"] or "~").lower(), (i["name"] or "").lower()))
    lists["holiday"] = lists["calendar"] + [i for i in lists["holiday"] if "workday" in i["entity_id"]]

    notify = sorted(hass.services.async_services().get("notify", {}))
    lists["notify"] = [
        {"entity_id": f"notify.{s}", "name": s.removeprefix("mobile_app_").replace("_", " ").title()}
        for s in sorted(notify, key=lambda s: (not s.startswith("mobile_app_"), s))
        if s not in ("notify", "send_message", "persistent_notification")
    ]

    # Vorschläge je Thermostat: was im selben Bereich liegt bzw. am selben Gerät hängt
    suggest: dict[str, dict[str, Any]] = {}
    for c in lists["climate"]:
        area = c["area_id"]
        ent = ent_reg.async_get(c["entity_id"])
        device_id = ent.device_id if ent else None
        same_device = {
            e.entity_id for e in er.async_entries_for_device(ent_reg, device_id)
        } if device_id else set()

        def in_area(kind: str) -> list[str]:
            return [i["entity_id"] for i in lists[kind] if area and i["area_id"] == area]

        def pick(kind: str) -> str | None:
            found = [e for e in in_area(kind) if e not in same_device]
            found.sort(key=lambda e: ("thermostat" not in e, e))
            return found[0] if found else None

        suggest[c["entity_id"]] = {
            CONF_WINDOWS: in_area("window"),
            CONF_TEMP_SENSOR: pick("temperature"),
            CONF_HUMIDITY_SENSOR: pick("humidity"),
            CONF_OFFSET_ENTITY: next((e for e in same_device if e.startswith("number.") and "offset" in e), None),
            CONF_NAME: next((a.name for a in [area_reg.async_get_area(area)] if a), None) if area else None,
        }
    lists["suggest"] = suggest
    return lists
