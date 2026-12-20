"""Zahlen: Temperaturen je Stufe und Vorheizzeit pro Raum."""

from __future__ import annotations

from homeassistant.components.number import NumberDeviceClass, NumberEntity, NumberMode
from homeassistant.const import UnitOfTemperature, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import HeizplanConfigEntry
from .entity import HeizplanEntity
from .logic import STAGES


async def async_setup_entry(
    hass: HomeAssistant,
    entry: HeizplanConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    coordinator = entry.runtime_data
    for subentry_id in entry.subentries:
        room = coordinator.rooms.get(subentry_id)
        if room is None:
            continue
        entities: list[HeizplanEntity] = [StageTemperature(coordinator, room, s) for s in STAGES]
        entities.append(LeadTime(coordinator, room))
        entities.append(WindowDelay(coordinator, room, "window_open_delay", 0, 900, 5))
        entities.append(WindowDelay(coordinator, room, "window_close_delay", 0, 600, 5))
        async_add_entities(entities, config_subentry_id=subentry_id)


class StageTemperature(HeizplanEntity, NumberEntity):
    _attr_device_class = NumberDeviceClass.TEMPERATURE
    _attr_native_unit_of_measurement = UnitOfTemperature.CELSIUS
    _attr_native_min_value = 5.0
    _attr_native_max_value = 30.0
    _attr_native_step = 0.5
    _attr_mode = NumberMode.BOX

    def __init__(self, coordinator, room, stage: str) -> None:
        super().__init__(coordinator, "number", f"temp_{stage}", room)
        self._stage = stage

    @property
    def native_value(self) -> float:
        return self.room.temps[self._stage]

    async def async_set_native_value(self, value: float) -> None:
        await self.coordinator.async_set_temp(self._room_id, self._stage, value)


class LeadTime(HeizplanEntity, NumberEntity):
    _attr_native_unit_of_measurement = UnitOfTime.MINUTES
    _attr_native_min_value = 0
    _attr_native_max_value = 180
    _attr_native_step = 5
    _attr_mode = NumberMode.BOX

    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "number", "lead", room)

    @property
    def native_value(self) -> int:
        return self.room.lead

    async def async_set_native_value(self, value: float) -> None:
        await self.coordinator.async_set_lead(self._room_id, int(value))


class WindowDelay(HeizplanEntity, NumberEntity):
    """Fensterpause: Sekunden offen bis Pause bzw. zu bis Weiterheizen."""

    _attr_native_unit_of_measurement = UnitOfTime.SECONDS
    _attr_mode = NumberMode.BOX

    def __init__(self, coordinator, room, key: str, lo: int, hi: int, step: int) -> None:
        super().__init__(coordinator, "number", key, room)
        self._key = key
        self._attr_native_min_value = lo
        self._attr_native_max_value = hi
        self._attr_native_step = step

    @property
    def native_value(self) -> int:
        return self.room.open_delay if self._key == "window_open_delay" else self.room.close_delay

    async def async_set_native_value(self, value: float) -> None:
        if self._key == "window_open_delay":
            await self.coordinator.async_set_window_delays(self._room_id, open_delay=int(value))
        else:
            await self.coordinator.async_set_window_delays(self._room_id, close_delay=int(value))
