"""WebSocket-Schnittstelle für Panel und Karte der Heizung."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN, SUBENTRY_RECIPIENT, SUBENTRY_ROOM
from .setup_api import (
    async_delete_subentry,
    async_save_subentry,
    candidates,
    config_snapshot,
    set_options,
)
from .logic import STAGES


def _entry(hass: HomeAssistant):
    entries = hass.config_entries.async_entries(DOMAIN)
    return entries[0] if entries else None


def _coordinator(hass: HomeAssistant):
    for entry in hass.config_entries.async_entries(DOMAIN):
        if getattr(entry, "runtime_data", None) is not None:
            return entry.runtime_data
    return None


@callback
def async_register_websocket(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_get)
    websocket_api.async_register_command(hass, ws_stats)
    websocket_api.async_register_command(hass, ws_set_program)
    websocket_api.async_register_command(hass, ws_set_room)
    websocket_api.async_register_command(hass, ws_set_vacation)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_set_offset)
    websocket_api.async_register_command(hass, ws_copy_program)
    websocket_api.async_register_command(hass, ws_set_order)
    websocket_api.async_register_command(hass, ws_reset_manual)
    websocket_api.async_register_command(hass, ws_set_manual)
    websocket_api.async_register_command(hass, ws_config_get)
    websocket_api.async_register_command(hass, ws_options_set)
    websocket_api.async_register_command(hass, ws_subentry_save)
    websocket_api.async_register_command(hass, ws_subentry_delete)


@websocket_api.websocket_command({vol.Required("type"): "heating_manager/get"})
@callback
def ws_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht geladen")
        return
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.websocket_command({vol.Required("type"): "heating_manager/stats"})
@callback
def ws_stats(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Heizzeit der letzten Wochen."""
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht geladen")
        return
    connection.send_result(msg["id"], coordinator.stats())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/set_program",
        vol.Required("room_id"): str,
        vol.Required("program"): dict,
    }
)
@websocket_api.async_response
async def ws_set_program(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None or msg["room_id"] not in coordinator.rooms:
        connection.send_error(msg["id"], "not_found", "Raum nicht gefunden")
        return
    try:
        await coordinator.async_set_program(msg["room_id"], msg["program"])
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_program", str(err))
        return
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/set_room",
        vol.Required("room_id"): str,
        vol.Optional("temps"): {vol.In(STAGES): vol.All(vol.Coerce(float), vol.Range(min=5, max=30))},
        vol.Optional("lead"): vol.All(vol.Coerce(int), vol.Range(min=0, max=180)),
        vol.Optional("active"): bool,
        vol.Optional("preheat_auto"): bool,
        vol.Optional("preheat_reset"): True,
        vol.Optional("window_open_delay"): vol.All(vol.Coerce(int), vol.Range(min=0, max=900)),
        vol.Optional("window_close_delay"): vol.All(vol.Coerce(int), vol.Range(min=0, max=600)),
    }
)
@websocket_api.async_response
async def ws_set_room(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None or msg["room_id"] not in coordinator.rooms:
        connection.send_error(msg["id"], "not_found", "Raum nicht gefunden")
        return
    rid = msg["room_id"]
    for stage, value in msg.get("temps", {}).items():
        await coordinator.async_set_temp(rid, stage, value)
    if "lead" in msg:
        await coordinator.async_set_lead(rid, msg["lead"])
    if "preheat_auto" in msg:
        await coordinator.async_set_preheat_auto(rid, msg["preheat_auto"])
    if msg.get("preheat_reset"):
        await coordinator.async_reset_preheat(rid)
    if "active" in msg:
        await coordinator.async_set_active(rid, msg["active"])
    if "window_open_delay" in msg or "window_close_delay" in msg:
        await coordinator.async_set_window_delays(
            rid, msg.get("window_open_delay"), msg.get("window_close_delay")
        )
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/set_vacation",
        vol.Required("active"): bool,
        vol.Optional("until"): vol.Any(None, str),  # von alten Karten noch gesendet, wird ignoriert
    }
)
@websocket_api.async_response
async def ws_set_vacation(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht geladen")
        return
    await coordinator.async_set_vacation(msg["active"])
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.websocket_command({vol.Required("type"): "heating_manager/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Sendet den Zustand sofort und danach bei jeder Änderung – auch über ein Neuladen hinweg."""
    subscribers: set = hass.data.setdefault(DOMAIN, {}).setdefault("ws_subscribers", set())

    @callback
    def send(coordinator) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], coordinator.as_dict()))

    subscribers.add(send)

    @callback
    def unsubscribe() -> None:
        subscribers.discard(send)

    connection.subscriptions[msg["id"]] = unsubscribe
    connection.send_result(msg["id"])
    coordinator = _coordinator(hass)
    if coordinator is not None:
        send(coordinator)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/set_offset",
        vol.Required("room_id"): str,
        vol.Required("value"): vol.All(vol.Coerce(float), vol.Range(min=-10, max=10)),
    }
)
@websocket_api.async_response
async def ws_set_offset(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None or msg["room_id"] not in coordinator.rooms:
        connection.send_error(msg["id"], "not_found", "Raum nicht gefunden")
        return
    try:
        await coordinator.async_set_offset(msg["room_id"], msg["value"])
    except Exception as err:  # noqa: BLE001 - Fehler des Geräts an die Karte melden
        connection.send_error(msg["id"], "offset_failed", str(err))
        return
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/copy_program",
        vol.Required("source_room_id"): str,
        vol.Required("target_room_ids"): [str],
    }
)
@websocket_api.async_response
async def ws_copy_program(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None or msg["source_room_id"] not in coordinator.rooms:
        connection.send_error(msg["id"], "not_found", "Raum nicht gefunden")
        return
    await coordinator.async_copy_program(msg["source_room_id"], msg["target_room_ids"])
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "heating_manager/set_order", vol.Required("order"): [str]}
)
@websocket_api.async_response
async def ws_set_order(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht geladen")
        return
    await coordinator.async_set_room_order(msg["order"])
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.websocket_command(
    {vol.Required("type"): "heating_manager/reset_manual", vol.Required("room_id"): str}
)
@websocket_api.async_response
async def ws_reset_manual(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """„Zurück zum Plan“ – darf jeder Benutzer."""
    coordinator = _coordinator(hass)
    if coordinator is None or msg["room_id"] not in coordinator.rooms:
        connection.send_error(msg["id"], "not_found", "Raum nicht gefunden")
        return
    await coordinator.async_reset_manual(msg["room_id"])
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/set_manual",
        vol.Required("room_id"): str,
        vol.Exclusive("target", "what"): vol.All(vol.Coerce(float), vol.Range(min=5, max=30)),
        vol.Exclusive("stage", "what"): vol.In(list(STAGES)),
    }
)
@websocket_api.async_response
async def ws_set_manual(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Solltemperatur von Hand (– / +) oder Stufe bis zum nächsten Wechsel – darf jeder Benutzer."""
    coordinator = _coordinator(hass)
    if coordinator is None or msg["room_id"] not in coordinator.rooms:
        connection.send_error(msg["id"], "not_found", "Raum nicht gefunden")
        return
    if "target" not in msg and "stage" not in msg:
        connection.send_error(msg["id"], "invalid_format", "target oder stage angeben")
        return
    await coordinator.async_set_manual(msg["room_id"], target=msg.get("target"), stage=msg.get("stage"))
    connection.send_result(msg["id"], coordinator.as_dict())


# ---------------------------------------------------------------------- Einrichtung im Panel


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "heating_manager/config_get"})
@callback
def ws_config_get(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    entry = _entry(hass)
    if entry is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht eingerichtet")
        return
    connection.send_result(msg["id"], {**config_snapshot(entry), "candidates": candidates(hass)})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "heating_manager/options_set", vol.Required("options"): dict}
)
@callback
def ws_options_set(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    entry = _entry(hass)
    if entry is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht eingerichtet")
        return
    try:
        set_options(hass, entry, msg["options"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"], config_snapshot(entry))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heating_manager/subentry_save",
        vol.Required("subentry_type"): vol.In([SUBENTRY_ROOM, SUBENTRY_RECIPIENT]),
        vol.Optional("subentry_id"): str,
        vol.Required("data"): dict,
    }
)
@callback
def ws_subentry_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    entry = _entry(hass)
    if entry is None:
        connection.send_error(msg["id"], "not_loaded", "Heizung ist nicht eingerichtet")
        return
    try:
        sub_id = async_save_subentry(
            hass, entry, msg["subentry_type"], msg.get("subentry_id"), msg["data"]
        )
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid", str(err))
        return
    connection.send_result(msg["id"], {"subentry_id": sub_id, **config_snapshot(entry)})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "heating_manager/subentry_delete", vol.Required("subentry_id"): str}
)
@callback
def ws_subentry_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    entry = _entry(hass)
    if entry is None or msg["subentry_id"] not in entry.subentries:
        connection.send_error(msg["id"], "not_found", "Nicht gefunden")
        return
    async_delete_subentry(hass, entry, msg["subentry_id"])
    connection.send_result(msg["id"], config_snapshot(entry))
