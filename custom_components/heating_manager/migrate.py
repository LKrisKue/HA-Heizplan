"""Umbenennen alter Entity-IDs (heizplan_* / heating_schedule_* → heating_manager_*)."""

from __future__ import annotations

import logging

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er

from .const import ENTITY_PREFIX, OLD_ENTITY_PREFIXES

_LOGGER = logging.getLogger(__name__)


def migrate_entity_ids(hass: HomeAssistant, entry_id: str) -> None:
    """heizplan_* und heating_schedule_* → heating_manager_* umbenennen; Datumsentität (bis 0.2.0) entfernen.

    Die Registry überträgt Verlauf und Statistik beim Umbenennen. Selbst vergebene IDs
    (ohne das alte Präfix) bleiben unberührt.
    """
    reg = er.async_get(hass)
    for ent in list(er.async_entries_for_config_entry(reg, entry_id)):
        domain, object_id = ent.entity_id.split(".", 1)
        if domain == "date":
            reg.async_remove(ent.entity_id)
            continue
        old = next((f"{p}_" for p in OLD_ENTITY_PREFIXES if object_id.startswith(f"{p}_")), None)
        if old is None:
            continue
        new_id = f"{domain}.{ENTITY_PREFIX}_{object_id[len(old):]}"
        if reg.async_get(new_id) is not None:
            _LOGGER.warning("%s nicht umbenannt: %s existiert schon", ent.entity_id, new_id)
            continue
        reg.async_update_entity(ent.entity_id, new_entity_id=new_id)
        _LOGGER.info("Entity-ID umbenannt: %s → %s", ent.entity_id, new_id)


async def async_migrate_from_heizplan(hass: HomeAssistant, entry, old_entry_id: str) -> None:
    """Übernahme einer Einrichtung der alten Integration „heizplan“ (bis 0.3.x).

    Der Config-Flow hat Optionen und Unterelemente schon kopiert; jedes neue
    Unterelement trägt als unique_id die ID seines alten Gegenstücks. Hier folgen:
    1. Speicher (Pläne, Temperaturen, Urlaub, Reihenfolge …) mit den neuen IDs,
    2. Entitäten: an die neue Integration umhängen und zu heating_manager_* umbenennen
       (Verlauf und Statistik bleiben erhalten),
    3. alten Eintrag und alten Speicher entfernen.
    """
    from homeassistant.helpers.storage import Store

    from .const import DOMAIN, OLD_DOMAIN, STORAGE_VERSION

    sub_map = {
        sub.unique_id: sub_id for sub_id, sub in entry.subentries.items() if sub.unique_id
    }
    scope_map = {**sub_map, old_entry_id: entry.entry_id}

    old_entry = hass.config_entries.async_get_entry(old_entry_id)
    if old_entry is not None:
        try:
            await hass.config_entries.async_unload(old_entry_id)
        except Exception as err:  # noqa: BLE001 - alte Integration evtl. ohne Code
            _LOGGER.debug("Alter Eintrag ließ sich nicht entladen: %s", err)

    # 1. Speicher
    old_store: Store = Store(hass, STORAGE_VERSION, f"{OLD_DOMAIN}.{old_entry_id}")
    old = await old_store.async_load() or {}
    new = dict(old)
    new["rooms"] = {sub_map.get(k, k): v for k, v in (old.get("rooms") or {}).items()}
    new["room_order"] = [sub_map.get(k, k) for k in (old.get("room_order") or [])]
    await Store(hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}").async_save(new)

    # 2. Entitäten
    reg = er.async_get(hass)
    for ent in list(er.async_entries_for_config_entry(reg, old_entry_id)):
        domain, object_id = ent.entity_id.split(".", 1)
        if domain == "date":
            reg.async_remove(ent.entity_id)
            continue
        scope, _, key = ent.unique_id.partition("_")
        # unique_id = "<scope>_<schlüssel>", scope = Unterelement- oder Eintrags-ID (ohne "_")
        new_scope = scope_map.get(scope)
        if new_scope is None or not key:
            reg.async_remove(ent.entity_id)
            continue
        old_prefix = next(
            (f"{p}_" for p in OLD_ENTITY_PREFIXES if object_id.startswith(f"{p}_")), None
        )
        new_object = f"{ENTITY_PREFIX}_{object_id[len(old_prefix):]}" if old_prefix else object_id
        new_id = f"{domain}.{new_object}"
        try:
            reg.async_update_entity_platform(
                ent.entity_id,
                DOMAIN,
                new_config_entry_id=entry.entry_id,
                new_unique_id=f"{new_scope}_{key}",
                new_device_id=None,
            )
            kwargs = {}
            if new_scope != entry.entry_id:
                kwargs["config_subentry_id"] = new_scope
            if new_id != ent.entity_id and reg.async_get(new_id) is None:
                kwargs["new_entity_id"] = new_id
            if kwargs:
                reg.async_update_entity(ent.entity_id, **kwargs)
        except Exception as err:  # noqa: BLE001 - lieber neu anlegen als abbrechen
            _LOGGER.warning("%s konnte nicht übernommen werden (%s), wird neu angelegt", ent.entity_id, err)
            if reg.async_get(ent.entity_id) is not None:
                reg.async_remove(ent.entity_id)

    # 3. Aufräumen
    if hass.config_entries.async_get_entry(old_entry_id) is not None:
        await hass.config_entries.async_remove(old_entry_id)
    await old_store.async_remove()
    _LOGGER.info("Einrichtung von Heizplan übernommen (%d Unterelemente)", len(sub_map))
