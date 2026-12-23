import assert from "node:assert/strict";
import { test } from "node:test";
import { toArea, toPath, toSeries } from "../src/panel/history-data.ts";

const scale = { t0: 0, t1: 100, x: (t: number) => t };
const y = (v: number) => v;

test("Wert vor dem Zeitraum gilt ab dem linken Rand", () => {
  assert.equal(toPath([{ t: -5, v: 1 }, { t: 50, v: 2 }], scale, y, true), "M0.0,1.0L50.0,1.0L50.0,2.0L100.0,2.0L100.0,2.0");
});

test("Fehlende Werte unterbrechen die Linie", () => {
  assert.equal(toPath([{ t: 0, v: 1 }, { t: 40, v: null }, { t: 60, v: 3 }], scale, y, true), "M0.0,1.0L40.0,1.0M60.0,3.0L100.0,3.0L100.0,3.0");
  assert.equal(toPath([], scale, y, false), "");
});

test("Fläche schließt jeden Abschnitt zur Grundlinie", () => {
  assert.equal(toArea("M0,1L5,2M8,3L9,4", 10), "M0,10L0,1L5,2L5,10ZM8,10L8,3L9,4L9,10Z");
});

test("Gekürzte Antwort: Attribute gelten bis zur nächsten Änderung", () => {
  const raw = {
    "climate.a": [
      { s: "heat", a: { temperature: 21, current_temperature: 19.5 }, lu: 1 },
      { s: "off", a: {}, lu: 2 },
      { s: "heat", lu: 3 },
    ],
  };
  const s = toSeries({ climate: "climate.a", temperature_entity: null, valve_entity: null }, raw);
  assert.deepEqual(s.target.map((p) => p.v), [21, null, 21]);
  assert.deepEqual(s.off.map((p) => p.v), [null, 1, null]);
  assert.deepEqual(s.current.map((p) => p.t), [1000, 2000, 3000]);
  assert.deepEqual(s.valve, []);
});
