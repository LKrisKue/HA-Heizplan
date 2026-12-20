"""Binärsensoren: Sonntagsplan heute (Feiertag), alle weg."""

from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import HeizplanConfigEntry
from .entity import HeizplanEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: HeizplanConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    async_add_entities([HolidayToday(coordinator), AwayBinary(coordinator)])


class HolidayToday(HeizplanEntity, BinarySensorEntity):
    """An, wenn heute ein Feiertag ist (es gilt der Sonntagsplan)."""

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "binary_sensor", "holiday_today")

    @property
    def is_on(self) -> bool:
        return self.coordinator.holiday_today


class AwayBinary(HeizplanEntity, BinarySensorEntity):
    """An, wenn alle konfigurierten Personen länger als die Verzögerung weg sind."""

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "binary_sensor", "away")

    @property
    def is_on(self) -> bool:
        return self.coordinator.away
