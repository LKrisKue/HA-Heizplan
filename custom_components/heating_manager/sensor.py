"""Sensoren: aktuelle Stufe, Plan-Solltemperatur, nächster Wechsel, Heizzeit heute."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.const import UnitOfTemperature, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import HeatingConfigEntry
from .entity import HeatingEntity
from .logic import STAGES


async def async_setup_entry(
    hass: HomeAssistant,
    entry: HeatingConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    for subentry_id in entry.subentries:
        room = coordinator.rooms.get(subentry_id)
        if room is None:
            continue
        async_add_entities(
            [
                StageSensor(coordinator, room),
                TargetSensor(coordinator, room),
                NextChangeSensor(coordinator, room),
                HeatingHoursSensor(coordinator, room),
                ValveHoursSensor(coordinator, room),
            ],
            config_subentry_id=subentry_id,
        )


class StageSensor(HeatingEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = list(STAGES)

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "sensor", "stage", room)

    @property
    def native_value(self) -> str | None:
        return self.room.decision.stage if self.room.decision else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        room, decision = self.room, self.room.decision
        return {
            "planned_stage": decision.planned_stage if decision else None,
            "reason": decision.reason if decision else None,
            "window_paused": room.window.paused,
            "plan_active": room.active,
            "climate_entity": room.climate,
            "next_stage": room.next_stage,
            "current_temperature": room.current_temperature,
            "current_humidity": room.current_humidity,
            "temperature_entity": room.temp_sensor,
            "humidity_entity": room.humidity_sensor,
            "offset": room.offset,
            "offset_entity": room.offset_entity,
            "remote_measurement": room.remote_measurement,
            "school_holidays_weekend": room.school_weekend,
            "manual_target": room.manual_target,
            "manual_until": room.manual_until.isoformat() if room.manual_until else None,
            "battery": room.battery,
        }


class TargetSensor(HeatingEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "sensor", "target", room)

    @property
    def native_value(self) -> float | None:
        return self.room.decision.target if self.room.decision else None


class NextChangeSensor(HeatingEntity, SensorEntity):
    _attr_device_class = SensorDeviceClass.TIMESTAMP

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "sensor", "next_change", room)

    @property
    def native_value(self) -> datetime | None:
        return self.room.next_change_at


class HeatingHoursSensor(HeatingEntity, SensorEntity):
    """Wie lange das Ventil heute offen war (über 5 %). Beginnt um Mitternacht bei 0."""

    _attr_device_class = SensorDeviceClass.DURATION
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_native_unit_of_measurement = UnitOfTime.HOURS
    _attr_suggested_display_precision = 1

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "sensor", "heating_hours", room)

    @property
    def available(self) -> bool:
        return self.room.valve_entity is not None

    @property
    def native_value(self) -> float | None:
        return round(self.room.heat_seconds / 3600, 2) if self.room.valve_entity else None


class ValveHoursSensor(HeatingEntity, SensorEntity):
    """Heizzeit heute nach Ventilöffnung gewichtet: so lange, als wäre das Ventil ganz offen gewesen.
    Gut zum Vergleichen von Räumen und Tagen, keine Energiemessung."""

    _attr_device_class = SensorDeviceClass.DURATION
    _attr_state_class = SensorStateClass.TOTAL_INCREASING
    _attr_native_unit_of_measurement = UnitOfTime.HOURS
    _attr_suggested_display_precision = 2

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "sensor", "valve_hours", room)

    @property
    def available(self) -> bool:
        return self.room.valve_entity is not None

    @property
    def native_value(self) -> float | None:
        return round(self.room.valve_seconds / 3600, 2) if self.room.valve_entity else None

    @property
    def extra_state_attributes(self) -> dict:
        r = self.room
        return {
            "open_hours": round(r.heat_seconds / 3600, 2),
            "average_opening": round(100 * r.valve_seconds / r.heat_seconds) if r.heat_seconds >= 60 else None,
        }
