"""Heizplan: Wochenpläne mit Stufen für Heizkörperthermostate."""

from __future__ import annotations

from datetime import date
import logging
import pathlib

import voluptuous as vol

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, FRONTEND_URL, VERSION
from .coordinator import HeizplanCoordinator
from .websocket import async_register_websocket

_LOGGER = logging.getLogger(__name__)

PLATFORMS = ["binary_sensor", "date", "number", "sensor", "switch"]

type HeizplanConfigEntry = ConfigEntry[HeizplanCoordinator]

SERVICE_SET_VACATION = "set_vacation"
SERVICE_APPLY_NOW = "apply_now"

SET_VACATION_SCHEMA = vol.Schema(
    {vol.Required("active"): cv.boolean, vol.Optional("until"): cv.date}
)


def _coordinator(hass: HomeAssistant) -> HeizplanCoordinator:
    for entry in hass.config_entries.async_entries(DOMAIN):
        if getattr(entry, "runtime_data", None) is not None:
            return entry.runtime_data
    raise vol.Invalid("Heizplan ist nicht geladen")


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Karte ausliefern, WebSocket und Dienste registrieren (einmalig)."""
    js = pathlib.Path(__file__).parent / "frontend" / "heizplan-card.js"
    await hass.http.async_register_static_paths([StaticPathConfig(FRONTEND_URL, str(js), False)])
    add_extra_js_url(hass, f"{FRONTEND_URL}?v={VERSION}")
    async_register_websocket(hass)

    async def set_vacation(call: ServiceCall) -> None:
        until: date | None = call.data.get("until")
        await _coordinator(hass).async_set_vacation(call.data["active"], until)

    async def apply_now(call: ServiceCall) -> None:
        await _coordinator(hass).async_apply_now()

    hass.services.async_register(DOMAIN, SERVICE_SET_VACATION, set_vacation, SET_VACATION_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_APPLY_NOW, apply_now)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: HeizplanConfigEntry) -> bool:
    coordinator = HeizplanCoordinator(hass, entry)
    await coordinator.async_start()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: HeizplanConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await entry.runtime_data.async_stop()
    return unloaded


async def _async_reload(hass: HomeAssistant, entry: HeizplanConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)

