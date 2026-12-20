"""Datum: Urlaub bis."""

from __future__ import annotations

from datetime import date

from homeassistant.components.date import DateEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import HeizplanConfigEntry
from .entity import HeizplanEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: HeizplanConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([VacationUntil(entry.runtime_data)])


class VacationUntil(HeizplanEntity, DateEntity):
    """Letzter Urlaubstag. Ohne Datum gilt der Urlaubsmodus bis zum Ausschalten."""

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "date", "vacation_until")

    @property
    def native_value(self) -> date | None:
        return self.coordinator.vacation_until

    async def async_set_value(self, value: date) -> None:
        await self.coordinator.async_set_vacation(True, value)
