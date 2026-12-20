"""Umbenennung und Übernahme mit Attrappen von Entity-Registry, Speicher und Einträgen."""

from __future__ import annotations

import importlib
import pathlib
import sys
import types

PKG = pathlib.Path(__file__).parent.parent / "custom_components" / "heating_manager"


class Ent:
    def __init__(self, entity_id, entry_id="e1", unique_id=""):
        self.entity_id, self.config_entry_id, self.unique_id = entity_id, entry_id, unique_id
        self.platform, self.config_subentry_id, self.device_id = "x", None, "dev"


class Reg:
    def __init__(self, ids):
        self.ents = {i: Ent(i) for i in ids}

    def async_get(self, eid):
        return self.ents.get(eid)

    def async_remove(self, eid):
        del self.ents[eid]

    def async_update_entity(self, eid, new_entity_id=None, config_subentry_id=None):
        ent = self.ents[eid]
        if config_subentry_id is not None:
            ent.config_subentry_id = config_subentry_id
        if new_entity_id:
            self.ents.pop(eid)
            ent.entity_id = new_entity_id
            self.ents[new_entity_id] = ent

    def async_update_entity_platform(self, eid, platform, new_config_entry_id, new_unique_id, new_device_id):
        ent = self.ents[eid]
        ent.platform, ent.config_entry_id, ent.unique_id, ent.device_id = platform, new_config_entry_id, new_unique_id, new_device_id


STORES = {}


class Store:
    def __init__(self, hass, version, key):
        self.key = key

    async def async_load(self):
        return STORES.get(self.key)

    async def async_save(self, data):
        STORES[self.key] = data

    async def async_remove(self):
        STORES.pop(self.key, None)


def _load(reg):
    def mod(name, **attrs):
        m = types.ModuleType(name)
        m.__dict__.update(attrs)
        sys.modules[name] = m
        return m

    mod("homeassistant")
    mod("homeassistant.core", HomeAssistant=object)
    helpers = mod("homeassistant.helpers")
    er = mod(
        "homeassistant.helpers.entity_registry",
        async_get=lambda hass: reg,
        async_entries_for_config_entry=lambda r, eid: [e for e in r.ents.values() if e.config_entry_id == eid],
    )
    helpers.entity_registry = er
    mod("homeassistant.helpers.storage", Store=Store)
    for name in [n for n in sys.modules if n.startswith("heating_manager")]:
        del sys.modules[name]
    pkg = types.ModuleType("heating_manager")
    pkg.__path__ = [str(PKG)]
    sys.modules["heating_manager"] = pkg
    return importlib.import_module("heating_manager.migrate")


def test_renames_and_removes_date():
    reg = Reg(
        [
            "sensor.heizplan_living_room_stage",
            "switch.heating_schedule_global_vacation",
            "date.heizplan_global_vacation_until",
            "sensor.my_own_name",  # selbst vergeben: bleibt
        ]
    )
    _load(reg).migrate_entity_ids(None, "e1")
    assert set(reg.ents) == {
        "sensor.heating_manager_living_room_stage",
        "switch.heating_manager_global_vacation",
        "sensor.my_own_name",
    }


def test_does_not_overwrite_existing_id():
    reg = Reg(["sensor.heizplan_a_stage", "sensor.heating_manager_a_stage"])
    _load(reg).migrate_entity_ids(None, "e1")
    assert "sensor.heizplan_a_stage" in reg.ents



class FakeSub:
    def __init__(self, unique_id):
        self.unique_id = unique_id


class FakeEntries:
    def __init__(self, entries):
        self.entries = entries
        self.unloaded, self.removed = [], []

    def async_get_entry(self, eid):
        return self.entries.get(eid)

    async def async_unload(self, eid):
        self.unloaded.append(eid)

    async def async_remove(self, eid):
        self.removed.append(eid)
        self.entries.pop(eid, None)


def test_take_over_from_heizplan():
    import asyncio

    reg = Reg([])
    for eid, uid in [
        ("sensor.heating_schedule_living_room_stage", "OLDSUB1_stage"),
        ("number.heating_schedule_living_room_temp_comfort", "OLDSUB1_temp_comfort"),
        ("switch.heating_schedule_global_vacation", "OLDENTRY_vacation"),
        ("date.heizplan_global_vacation_until", "OLDENTRY_vacation_until"),
    ]:
        reg.ents[eid] = Ent(eid, "OLDENTRY", uid)
    STORES.clear()
    STORES["heizplan.OLDENTRY"] = {
        "rooms": {"OLDSUB1": {"temps": {"comfort": 22.0}}},
        "room_order": ["OLDSUB1"],
        "vacation": {"active": True},
    }
    mig = _load(reg)
    hass = types.SimpleNamespace(config_entries=FakeEntries({"OLDENTRY": object()}))
    entry = types.SimpleNamespace(entry_id="NEWENTRY", subentries={"NEWSUB1": FakeSub("OLDSUB1"), "NEWREC": FakeSub("OLDREC")})
    asyncio.new_event_loop().run_until_complete(mig.async_migrate_from_heizplan(hass, entry, "OLDENTRY"))

    # Speicher mit neuen IDs, alter Speicher weg
    assert STORES["heating_manager.NEWENTRY"]["rooms"] == {"NEWSUB1": {"temps": {"comfort": 22.0}}}
    assert STORES["heating_manager.NEWENTRY"]["room_order"] == ["NEWSUB1"]
    assert STORES["heating_manager.NEWENTRY"]["vacation"] == {"active": True}
    assert "heizplan.OLDENTRY" not in STORES
    # Entitäten umgehängt und umbenannt, Datum entfernt
    stage = reg.ents["sensor.heating_manager_living_room_stage"]
    assert (stage.platform, stage.config_entry_id, stage.unique_id, stage.config_subentry_id) == (
        "heating_manager", "NEWENTRY", "NEWSUB1_stage", "NEWSUB1")
    vac = reg.ents["switch.heating_manager_global_vacation"]
    assert vac.unique_id == "NEWENTRY_vacation" and vac.config_subentry_id is None
    assert "number.heating_manager_living_room_temp_comfort" in reg.ents
    assert not any(e.startswith("date.") for e in reg.ents)
    # alter Eintrag entladen und entfernt
    assert hass.config_entries.unloaded == ["OLDENTRY"] and hass.config_entries.removed == ["OLDENTRY"]
