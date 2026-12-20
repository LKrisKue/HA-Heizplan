"""Umbenennung heizplan_* → heating_schedule_* mit einer Attrappe der Entity-Registry."""

from __future__ import annotations

import importlib
import pathlib
import sys
import types

PKG = pathlib.Path(__file__).parent.parent / "custom_components" / "heizplan"


class Ent:
    def __init__(self, entity_id, entry_id="e1"):
        self.entity_id, self.config_entry_id = entity_id, entry_id


class Reg:
    def __init__(self, ids):
        self.ents = {i: Ent(i) for i in ids}

    def async_get(self, eid):
        return self.ents.get(eid)

    def async_remove(self, eid):
        del self.ents[eid]

    def async_update_entity(self, eid, new_entity_id):
        ent = self.ents.pop(eid)
        ent.entity_id = new_entity_id
        self.ents[new_entity_id] = ent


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
    for name in [n for n in sys.modules if n.startswith("heizplan")]:
        del sys.modules[name]
    pkg = types.ModuleType("heizplan")
    pkg.__path__ = [str(PKG)]
    sys.modules["heizplan"] = pkg
    return importlib.import_module("heizplan.migrate")


def test_renames_and_removes_date():
    reg = Reg(
        [
            "sensor.heizplan_living_room_stage",
            "switch.heizplan_global_vacation",
            "date.heizplan_global_vacation_until",
            "sensor.my_own_name",  # selbst vergeben: bleibt
        ]
    )
    _load(reg).migrate_entity_ids(None, "e1")
    assert set(reg.ents) == {
        "sensor.heating_schedule_living_room_stage",
        "switch.heating_schedule_global_vacation",
        "sensor.my_own_name",
    }


def test_does_not_overwrite_existing_id():
    reg = Reg(["sensor.heizplan_a_stage", "sensor.heating_schedule_a_stage"])
    _load(reg).migrate_entity_ids(None, "e1")
    assert "sensor.heizplan_a_stage" in reg.ents
