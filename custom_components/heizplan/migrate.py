"""Umbenennen alter Entity-IDs (heizplan_* → heating_schedule_*)."""

from __future__ import annotations

import logging

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .const import ENTITY_PREFIX, OLD_ENTITY_PREFIX

_LOGGER = logging.getLogger(__name__)


def migrate_entity_ids(hass: HomeAssistant, entry_id: str) -> None:
    """heizplan_* → heating_schedule_* umbenennen; Datumsentität (bis 0.2.0) entfernen.

    Die Registry überträgt Verlauf und Statistik beim Umbenennen. Selbst vergebene IDs
    (ohne das alte Präfix) bleiben unberührt.
    """
    reg = er.async_get(hass)
    old = f"{OLD_ENTITY_PREFIX}_"
    for ent in list(er.async_entries_for_config_entry(reg, entry_id)):
        domain, object_id = ent.entity_id.split(".", 1)
        if domain == "date":
            reg.async_remove(ent.entity_id)
            continue
        if not object_id.startswith(old):
            continue
        new_id = f"{domain}.{ENTITY_PREFIX}_{object_id[len(old):]}"
        if reg.async_get(new_id) is not None:
            _LOGGER.warning("%s nicht umbenannt: %s existiert schon", ent.entity_id, new_id)
            continue
        reg.async_update_entity(ent.entity_id, new_entity_id=new_id)
        _LOGGER.info("Entity-ID umbenannt: %s → %s", ent.entity_id, new_id)
