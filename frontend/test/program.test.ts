import assert from "node:assert/strict";
import { test } from "node:test";
import { groupName, groupOf, linksOf, moveStart, sortBlocks, splitLongest, WEEKDAYS } from "../src/panel/program.ts";
import type { Block, Program } from "../src/shared/types.ts";

const blocks = (): Block[] => [
  { start: "00:00", stage: "eco" },
  { start: "06:00", stage: "comfort" },
  { start: "22:00", stage: "eco" },
];

test("Übergang rastet auf 15 Minuten und bleibt zwischen den Nachbarn", () => {
  assert.equal(moveStart(blocks(), 1, 368)[1].start, "06:15");
  assert.equal(moveStart(blocks(), 1, -50)[1].start, "00:15");
  assert.equal(moveStart(blocks(), 1, 1430)[1].start, "21:45");
  assert.equal(moveStart(blocks(), 2, 2000)[2].start, "23:45");
});

test("Verschieben ändert den ursprünglichen Plan nicht", () => {
  const original = blocks();
  moveStart(original, 1, 480);
  assert.deepEqual(original, blocks());
});

test("Neuer Zeitblock teilt den längsten und nimmt die andere Stufe", () => {
  assert.deepEqual(splitLongest(blocks())[2], { start: "14:00", stage: "eco" });
  assert.deepEqual(splitLongest([{ start: "00:00", stage: "eco" }])[1], { start: "12:00", stage: "comfort" });
});

test("Sortieren nach Beginn", () => {
  assert.deepEqual(sortBlocks(blocks().reverse()), blocks());
});

test("Mo–Fr und Sa–So werden gemeinsam bearbeitet, wenn sie gleich sind", () => {
  const program = Object.fromEntries([...WEEKDAYS, "sat", "sun"].map((d) => [d, blocks()])) as Program;
  program.sun = [{ start: "00:00", stage: "eco" }];
  const links = linksOf(program);
  assert.deepEqual(links, { wd: true, we: false });
  assert.equal(groupName(groupOf("wed", links)), "Mo–Fr");
  assert.equal(groupName(groupOf("sun", links)), "Sonntag");
});
