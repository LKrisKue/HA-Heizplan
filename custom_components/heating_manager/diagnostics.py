"""Diagnosedaten für die Heizung."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from . import HeatingConfigEntry


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: HeatingConfigEntry
) -> dict[str, Any]:
    """Gesamter Zustand: Pläne, Kalendertage, letzte Schreibvorgänge, Fensterpausen."""
    return entry.runtime_data.diagnostics()
