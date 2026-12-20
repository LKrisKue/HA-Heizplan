"""Binärsensoren: Feiertag heute, alle weg, Problem pro Raum."""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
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
    for subentry_id in entry.subentries:
        room = coordinator.rooms.get(subentry_id)
        if room is not None:
            async_add_entities([RoomProblem(coordinator, room)], config_subentry_id=subentry_id)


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


class RoomProblem(HeizplanEntity, BinarySensorEntity):
    """An, wenn Thermostat oder Raumfühler seit 10 Minuten nicht erreichbar sind."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "binary_sensor", "problem", room)

    @property
    def is_on(self) -> bool:
        return self.room.problem

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        room = self.room
        return {
            "problems": list(room.problems),
            "since": room.problem_since.isoformat() if room.problem_since else None,
        }
