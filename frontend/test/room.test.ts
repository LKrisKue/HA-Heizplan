import assert from "node:assert/strict";
import { test } from "node:test";
import { roomKind, roomTarget, stepTarget } from "../src/shared/room.ts";
import { TargetSender } from "../src/shared/target-sender.ts";
import type { Room } from "../src/shared/types.ts";

const room = (patch: Partial<Room> = {}) =>
  ({ active: true, paused: false, problem: false, underheat: false, manual: null, target: 21, current_temperature: 20, valve: 30, ...patch }) as Room;

test("Zustand richtet sich nach dem Ventil", () => {
  assert.equal(roomKind(room()), "heat");
  assert.equal(roomKind(room({ current_temperature: 21 })), "hold");
  assert.equal(roomKind(room({ valve: 0 })), "wait");
  assert.equal(roomKind(room({ valve: 0, current_temperature: 21 })), "ok");
  assert.equal(roomKind(room({ valve: null })), "heat");
});

test("Störung, Plan aus und Fenster gehen vor", () => {
  assert.equal(roomKind(room({ problem: true, active: false })), "warn");
  assert.equal(roomKind(room({ active: false, paused: true })), "off");
  assert.equal(roomKind(room({ paused: true, underheat: true })), "air");
});

test("Solltemperatur: Eingabe vor Handwert vor Plan", () => {
  const r = room({ manual: { target: 22, mode: "next", since: null, until: null } });
  assert.equal(roomTarget(room()), 21);
  assert.equal(roomTarget(r), 22);
  assert.equal(roomTarget(r, 23.5), 23.5);
  assert.equal(stepTarget(30, 1), 30);
  assert.equal(stepTarget(20.3, 1), 21);
});

test("– / +: letzter Wert je Raum, auch wenn während des Sendens weiter getippt wird", async () => {
  const sent: [string, number][] = [];
  let finish = () => {};
  const sender = new TargetSender(
    (id, value) => {
      sent.push([id, value]);
      return new Promise<void>((resolve) => (finish = resolve));
    },
    () => {},
    5
  );
  const wait = () => new Promise((resolve) => setTimeout(resolve, 25));
  sender.set("a", 20);
  sender.set("a", 21);
  await wait();
  const finishFirst = finish;
  sender.set("a", 22);
  finishFirst();
  await Promise.resolve();
  assert.equal(sender.get("a"), 22);
  await wait();
  finish();
  await wait();
  assert.deepEqual(sent, [["a", 21], ["a", 22]]);
  assert.equal(sender.get("a"), undefined);
});
