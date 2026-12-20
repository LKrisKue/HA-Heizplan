"""Diagnosedaten für Heizplan."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from . import HeizplanConfigEntry


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: HeizplanConfigEntry
) -> dict[str, Any]:
    """Gesamter Zustand: Pläne, Kalendertage, letzte Schreibvorgänge, Fensterpausen."""
    return entry.runtime_data.diagnostics()
