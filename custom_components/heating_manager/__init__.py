"""Heizung: Heizungs-Management mit Wochenplänen für Heizkörperthermostate."""

from __future__ import annotations

import json
import logging
import pathlib

import voluptuous as vol

from homeassistant.components import panel_custom
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, FRONTEND_URL, PANEL_PATH, PANEL_URL, STATIC_URL, VERSION
from .coordinator import HeatingCoordinator
from .websocket import async_register_websocket

_LOGGER = logging.getLogger(__name__)

PLATFORMS = ["binary_sensor", "number", "sensor", "switch"]

type HeatingConfigEntry = ConfigEntry[HeatingCoordinator]

SERVICE_SET_VACATION = "set_vacation"
SERVICE_APPLY_NOW = "apply_now"

SET_VACATION_SCHEMA = vol.Schema({vol.Required("active"): cv.boolean})


def _coordinator(hass: HomeAssistant) -> HeatingCoordinator:
    for entry in hass.config_entries.async_entries(DOMAIN):
        if getattr(entry, "runtime_data", None) is not None:
            return entry.runtime_data
    raise vol.Invalid("Heizung ist nicht geladen")


def _subentry_signature(entry: ConfigEntry) -> str:
    """Räume und Empfänger: ändern sie sich, wird neu geladen; Einstellungen nicht."""
    return json.dumps(
        sorted(
            (sid, sub.subentry_type, sub.title, dict(sub.data))
            for sid, sub in entry.subentries.items()
        ),
        sort_keys=True,
        default=str,
    )


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Panel, Karte, WebSocket und Dienste registrieren (einmalig)."""
    folder = pathlib.Path(__file__).parent / "frontend"
    await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL, str(folder), False)])
    add_extra_js_url(hass, f"{FRONTEND_URL}?v={VERSION}")
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_PATH,
        webcomponent_name="heating-manager-panel",
        module_url=f"{PANEL_URL}?v={VERSION}",
        sidebar_title="Heizung",
        sidebar_icon="mdi:radiator",
        require_admin=False,
        config={},
        embed_iframe=False,
    )
    async_register_websocket(hass)

    async def set_vacation(call: ServiceCall) -> None:
        await _coordinator(hass).async_set_vacation(call.data["active"])

    async def apply_now(call: ServiceCall) -> None:
        await _coordinator(hass).async_apply_now()

    hass.services.async_register(DOMAIN, SERVICE_SET_VACATION, set_vacation, SET_VACATION_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_APPLY_NOW, apply_now)
    return True


def _remove_retired_entities(hass: HomeAssistant, entry: HeatingConfigEntry) -> None:
    """Entitäten früherer Versionen entfernen (bis 1.3: Stufe „Nacht“)."""
    from homeassistant.helpers import entity_registry as er

    reg = er.async_get(hass)
    for ent in er.async_entries_for_config_entry(reg, entry.entry_id):
        if ent.unique_id.endswith("_temp_night"):
            reg.async_remove(ent.entity_id)


async def async_setup_entry(hass: HomeAssistant, entry: HeatingConfigEntry) -> bool:
    _remove_retired_entities(hass, entry)
    coordinator = HeatingCoordinator(hass, entry)
    await coordinator.async_start()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    hass.data.setdefault(DOMAIN, {})["signature"] = _subentry_signature(entry)
    entry.async_on_unload(entry.add_update_listener(_async_entry_updated))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: HeatingConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await entry.runtime_data.async_stop()
    return unloaded


async def _async_entry_updated(hass: HomeAssistant, entry: HeatingConfigEntry) -> None:
    """Nur Einstellungen geändert: ohne Neuladen übernehmen (Zeitgeber laufen weiter)."""
    store = hass.data.setdefault(DOMAIN, {})
    signature = _subentry_signature(entry)
    if signature == store.get("signature") and getattr(entry, "runtime_data", None) is not None:
        await entry.runtime_data.async_options_updated()
        return
    store["signature"] = signature
    await hass.config_entries.async_reload(entry.entry_id)
