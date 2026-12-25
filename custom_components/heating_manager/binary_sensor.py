"""Binärsensoren: Feiertag heute, alle weg, Problem pro Raum."""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import HeatingConfigEntry
from .entity import HeatingEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: HeatingConfigEntry,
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
                    RoomUnderheat(coordinator, room),
                    RoomMold(coordinator, room),
                ],
                config_subentry_id=subentry_id,
            )


class HolidayToday(HeatingEntity, BinarySensorEntity):
    """An, wenn heute ein Feiertag ist (es gilt der Sonntagsplan)."""

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "binary_sensor", "holiday_today")

    @property
    def is_on(self) -> bool:
        return self.coordinator.holiday_today


class AwayBinary(HeatingEntity, BinarySensorEntity):
    """An, wenn alle konfigurierten Personen länger als die Verzögerung weg sind."""

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "binary_sensor", "away")

    @property
    def is_on(self) -> bool:
        return self.coordinator.away


class RoomProblem(HeatingEntity, BinarySensorEntity):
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


class RoomAlert(HeatingEntity, BinarySensorEntity):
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
        return {
            "humidity": room.current_humidity,
            "threshold": (
                round(room.humidity_limit)
                if self.coordinator.humidity_auto and room.humidity_limit is not None
                else self.coordinator.humidity_threshold
            ),
            "too_humid": room.humid,
            "airing_gain": round(room.airing_gain, 1) if room.airing_gain is not None else None,
            "last_airing": room.last_airing,
        }


class RoomUnderheat(HeatingEntity, BinarySensorEntity):
    """An, wenn der Raum seit einer Stunde deutlich unter dem Komfort-/Handwert bleibt."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "binary_sensor", "underheat", room)

    @property
    def is_on(self) -> bool:
        return self.room.underheat

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        room = self.room
        return {
            "since": room.underheat_since.isoformat() if room.underheat_since else None,
            "valve_max": round(room.underheat_valve_max) if room.underheat_since else None,
            "hint": self.coordinator.underheat_hint(room) if room.underheat else None,
        }


class RoomMold(HeatingEntity, BinarySensorEntity):
    """An, wenn die Luft an kalten Wandstellen seit Stunden zu feucht ist (geschätzt)."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "binary_sensor", "mold_risk", room)

    @property
    def is_on(self) -> bool:
        return self.room.mold_risk

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        room = self.room
        return {
            "wall_humidity": round(room.wall_humidity) if room.wall_humidity is not None else None,
            "since": room.mold_since.isoformat() if room.mold_since else None,
        }
