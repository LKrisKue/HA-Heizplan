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
            async_add_entities(
                [
                    RoomProblem(coordinator, room),
                    RoomAlert(coordinator, room, "window_alert"),
                    RoomAlert(coordinator, room, "ventilate"),
                ],
                config_subentry_id=subentry_id,
            )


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


class RoomAlert(HeizplanEntity, BinarySensorEntity):
    """Fenster zu lange offen (bei Kälte) bzw. Luftfeuchte zu hoch – lüften."""

    def __init__(self, coordinator, room, key: str) -> None:
        super().__init__(coordinator, "binary_sensor", key, room)
        self._key = key

    @property
    def is_on(self) -> bool:
        return self.room.window_alert if self._key == "window_alert" else self.room.humidity_alert

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        room = self.room
        if self._key == "window_alert":
            return {"open_since": room.open_any_since.isoformat() if room.open_any_since else None}
        return {"humidity": room.current_humidity, "threshold": self.coordinator.humidity_threshold}
