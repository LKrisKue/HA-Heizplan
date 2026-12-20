"""Schalter: Plan pro Raum aktiv, Urlaubsmodus."""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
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
    for subentry_id in entry.subentries:
        room = coordinator.rooms.get(subentry_id)
        if room is not None:
            async_add_entities([PlanSwitch(coordinator, room)], config_subentry_id=subentry_id)
    async_add_entities([VacationSwitch(coordinator)])


class PlanSwitch(HeizplanEntity, SwitchEntity):
    def __init__(self, coordinator, room) -> None:
        super().__init__(coordinator, "switch", "plan_active", room)

    @property
    def is_on(self) -> bool:
        return self.room.active

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self.coordinator.async_set_active(self._room_id, True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self.coordinator.async_set_active(self._room_id, False)


class VacationSwitch(HeizplanEntity, SwitchEntity):
    def __init__(self, coordinator) -> None:
        super().__init__(coordinator, "switch", "vacation")

    @property
    def is_on(self) -> bool:
        return self.coordinator.vacation_active

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self.coordinator.async_set_vacation(True, self.coordinator.vacation_until)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self.coordinator.async_set_vacation(False)
