"""Gemeinsame Basisklasse der Heizplan-Entitäten."""

from __future__ import annotations

from homeassistant.core import callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity

from .const import DOMAIN, ENTITY_PREFIX
from .coordinator import HeizplanCoordinator, RoomRuntime


class HeizplanEntity(Entity):
    """Entität, die bei Änderungen des Koordinators neu schreibt."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(
        self,
        coordinator: HeizplanCoordinator,
        platform: str,
        key: str,
        room: RoomRuntime | None = None,
    ) -> None:
        self.coordinator = coordinator
        self._room_id = room.room_id if room else None
        self._attr_translation_key = key
        scope = room.room_id if room else coordinator.entry.entry_id
        self._attr_unique_id = f"{scope}_{key}"
        # Vorgeschlagene (englische) Entity-ID: heating_schedule_<kennung>_<schlüssel>
        slug = room.slug if room else "global"
        self.entity_id = f"{platform}.{ENTITY_PREFIX}_{slug}_{key}"
        if room:
            self._attr_device_info = DeviceInfo(
                identifiers={(DOMAIN, room.room_id)},
                name=f"Heizplan {room.name}",
                manufacturer="Heizplan",
                model="Raum",
            )
        else:
            self._attr_device_info = DeviceInfo(
                identifiers={(DOMAIN, coordinator.entry.entry_id)},
                name="Heizplan",
                manufacturer="Heizplan",
                model="Übergreifend",
            )

    @property
    def room(self) -> RoomRuntime:
        assert self._room_id is not None
        return self.coordinator.rooms[self._room_id]

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(self.coordinator.async_add_listener(self._handle_update))

    @callback
    def _handle_update(self) -> None:
        self.async_write_ha_state()
