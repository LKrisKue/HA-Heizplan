/** Rechnen mit Wochenplänen (ohne Oberfläche, siehe test/program.test.ts). */
import { clamp, DAY_LONG, DAYS } from "../shared/format.ts";
import type { Block, Day, Program } from "../shared/types.ts";

export const WEEKDAYS: Day[] = DAYS.slice(0, 5);
export const WEEKEND: Day[] = ["sat", "sun"];
export const SNAP = 15; // Minuten
const DAY_END = 1440;

/** Welche Tage gemeinsam bearbeitet werden: Mo–Fr und/oder Sa–So gleich. */
export interface DayLinks {
  wd: boolean;
  we: boolean;
}

export const toMin = (s: string): number => +s.slice(0, 2) * 60 + +s.slice(3, 5);
export const fromMin = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const todayKey = (): Day => DAYS[(new Date().getDay() + 6) % 7];
export const cloneBlocks = (blocks: Block[]): Block[] => blocks.map((b) => ({ ...b }));

export const sameBlocks = (a: Block[], b: Block[]): boolean =>
  a.length === b.length && a.every((x, i) => x.start === b[i].start && x.stage === b[i].stage);

export const linksOf = (p: Program): DayLinks => ({
  wd: WEEKDAYS.every((d) => sameBlocks(p[d], p.mon)),
  we: sameBlocks(p.sat, p.sun),
});

export const groupOf = (day: Day, links: DayLinks): Day[] => {
  if (links.wd && WEEKDAYS.includes(day)) return WEEKDAYS;
  if (links.we && WEEKEND.includes(day)) return WEEKEND;
  return [day];
};

export const groupName = (group: Day[]): string =>
  group.length === 5 ? "Mo–Fr" : group.length === 2 ? "Sa–So" : DAY_LONG[group[0]];

/** Ende des Blocks i in Minuten. */
export const blockEnd = (blocks: Block[], i: number): number => (i + 1 < blocks.length ? toMin(blocks[i + 1].start) : DAY_END);

/** Beginn von Block i verschieben: auf 15 min gerastet und zwischen den Nachbarn. */
export const moveStart = (blocks: Block[], i: number, minute: number): Block[] => {
  const lo = toMin(blocks[i - 1].start) + SNAP;
  const hi = blockEnd(blocks, i) - SNAP;
  const start = fromMin(clamp(Math.round(minute / SNAP) * SNAP, lo, hi));
  return blocks.map((b, k) => (k === i ? { ...b, start } : b));
};

/** Neuen Block einfügen: teilt den längsten und nimmt die andere Stufe. */
export const splitLongest = (blocks: Block[]): Block[] => {
  let best = 0;
  let len = 0;
  blocks.forEach((b, i) => {
    const l = blockEnd(blocks, i) - toMin(b.start);
    if (l > len) {
      len = l;
      best = i;
    }
  });
  const mid = toMin(blocks[best].start) + Math.round(len / 2 / SNAP) * SNAP;
  const added: Block = { start: fromMin(mid), stage: blocks[best].stage === "comfort" ? "eco" : "comfort" };
  return [...blocks.slice(0, best + 1), added, ...blocks.slice(best + 1)];
};

export const sortBlocks = (blocks: Block[]): Block[] => [...blocks].sort((a, b) => toMin(a.start) - toMin(b.start));
