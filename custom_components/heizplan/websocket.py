"""WebSocket-Schnittstelle für die Heizplan-Karte."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DOMAIN
from .logic import STAGES


def _coordinator(hass: HomeAssistant):
    for entry in hass.config_entries.async_entries(DOMAIN):
        if getattr(entry, "runtime_data", None) is not None:
            return entry.runtime_data
    return None


@callback
def async_register_websocket(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_get)
    websocket_api.async_register_command(hass, ws_set_program)
    websocket_api.async_register_command(hass, ws_set_room)
    websocket_api.async_register_command(hass, ws_set_vacation)
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_set_offset)
    websocket_api.async_register_command(hass, ws_copy_program)
    websocket_api.async_register_command(hass, ws_set_order)


@websocket_api.websocket_command({vol.Required("type"): "heizplan/get"})
@callback
def ws_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizplan ist nicht geladen")
        return
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heizplan/set_program",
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
        vol.Required("type"): "heizplan/set_room",
        vol.Required("room_id"): str,
        vol.Optional("temps"): {vol.In(STAGES): vol.All(vol.Coerce(float), vol.Range(min=5, max=30))},
        vol.Optional("lead"): vol.All(vol.Coerce(int), vol.Range(min=0, max=180)),
        vol.Optional("active"): bool,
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
        vol.Required("type"): "heizplan/set_vacation",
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
        connection.send_error(msg["id"], "not_loaded", "Heizplan ist nicht geladen")
        return
    await coordinator.async_set_vacation(msg["active"])
    connection.send_result(msg["id"], coordinator.as_dict())


@websocket_api.websocket_command({vol.Required("type"): "heizplan/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Sendet den Zustand sofort und danach bei jeder Änderung."""
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizplan ist nicht geladen")
        return

    @callback
    def forward() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], coordinator.as_dict()))

    connection.subscriptions[msg["id"]] = coordinator.async_add_listener(forward)
    connection.send_result(msg["id"])
    forward()


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "heizplan/set_offset",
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
        vol.Required("type"): "heizplan/copy_program",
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
    {vol.Required("type"): "heizplan/set_order", vol.Required("order"): [str]}
)
@websocket_api.async_response
async def ws_set_order(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Heizplan ist nicht geladen")
        return
    await coordinator.async_set_room_order(msg["order"])
    connection.send_result(msg["id"], coordinator.as_dict())
