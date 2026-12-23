/** Zustand eines Raums – gleich für Panel und Karte. */
import { clamp, has } from "./format.ts";
import type { Room } from "./types.ts";

export type RoomKind = "heat" | "hold" | "ok" | "wait" | "slow" | "air" | "off" | "warn";

export const STATUS: Record<RoomKind, { color: string; label: string; short?: string }> = {
  heat: { color: "#E8701E", label: "Heizt" },
  hold: { color: "#E8A33D", label: "Hält" },
  ok: { color: "#2F9E6E", label: "Erreicht" },
  wait: { color: "#6E7BB8", label: "Wartet" },
  slow: { color: "#C2410C", label: "Wird nicht warm", short: "Nicht warm" },
  air: { color: "#9AA1AD", label: "Fenster offen" },
  off: { color: "#9AA1AD", label: "Plan aus" },
  warn: { color: "#D93F3F", label: "Störung" },
};

/** Geltende Solltemperatur: noch nicht gesendeter Wert, Handwert oder Plan. */
export const roomTarget = (r: Room, pending?: number): number | null => {
  if (has(pending)) return pending;
  return r.manual && has(r.manual.target) ? r.manual.target : r.target;
};

export const roomKind = (r: Room, target: number | null = roomTarget(r)): RoomKind => {
  if (r.problem) return "warn";
  if (!r.active) return "off";
  if (r.paused) return "air";
  if (r.underheat) return "slow";
  const below = has(r.current_temperature) && has(target) && r.current_temperature < target - 0.3;
  // Die Eve-Thermostate melden nie „heizt“ – maßgeblich ist das Ventil
  if (has(r.valve)) {
    if (r.valve > 5) return below ? "heat" : "hold";
    return below ? "wait" : "ok";
  }
  return below ? "heat" : "ok";
};

/** Nächster Sollwert bei – / +: halbe Grade zwischen 5 und 30. */
export const stepTarget = (base: number | null, dir: number): number =>
  clamp(Math.round((Number(base) + 0.5 * dir) * 2) / 2, 5, 30);
