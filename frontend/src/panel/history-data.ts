/** Verlauf laden und für das Diagramm aufbereiten (Rechnen: siehe test/history.test.ts). */
import { errorText } from "../shared/format.ts";
import type { HomeAssistant, Room } from "../shared/types.ts";

const TTL = 5 * 60 * 1000;
const HOURS_24 = 24 * 3600e3;

/** Ein Eintrag aus history_during_period – je nach Antwort gekürzt oder ausgeschrieben. */
export interface RawState {
  s?: string;
  state?: string;
  a?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  lu?: number;
  lc?: number;
  last_updated?: string;
  last_changed?: string;
}
export type RawHistory = Record<string, RawState[] | undefined>;

export interface Point {
  t: number;
  v: number | null;
}

export interface Series {
  current: Point[];
  target: Point[];
  off: Point[];
  valve: Point[];
}

export interface HistoryEntry {
  at: number;
  loading: boolean;
  start?: number;
  end?: number;
  raw?: RawHistory;
  error?: string;
}

export class HistoryCache {
  private entries = new Map<string, HistoryEntry>();
  private changed: () => void;

  constructor(changed: () => void) {
    this.changed = changed;
  }

  get(roomId: string): HistoryEntry | undefined {
    return this.entries.get(roomId);
  }

  clear(): void {
    this.entries.clear();
    this.changed();
  }

  /** Lädt die letzten 24 Stunden, wenn sie fehlen oder älter als 5 Minuten sind. */
  async ensure(hass: HomeAssistant, r: Room): Promise<void> {
    const old = this.entries.get(r.id);
    if (old && (old.loading || Date.now() - old.at < TTL)) return;
    this.entries.set(r.id, { ...old, at: Date.now(), loading: true }); // bisherige Werte solange weiter zeigen
    const end = Date.now();
    const start = end - HOURS_24;
    let entry: HistoryEntry;
    try {
      const raw = await hass.callWS<RawHistory | null>({
        type: "history/history_during_period",
        start_time: new Date(start).toISOString(),
        end_time: new Date(end).toISOString(),
        entity_ids: [r.climate, r.temperature_entity, r.valve_entity].filter(Boolean),
        minimal_response: false,
        no_attributes: false,
        significant_changes_only: false,
      });
      entry = { at: Date.now(), loading: false, start, end, raw: raw ?? {} };
    } catch (e) {
      entry = { at: Date.now(), loading: false, error: errorText(e, "Verlauf nicht verfügbar") };
    }
    this.entries.set(r.id, entry);
    this.changed();
  }
}

const toNumber = (v: unknown): number | null =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v);

const normalize = (e: RawState) => ({
  s: e.s ?? e.state,
  a: e.a ?? e.attributes ?? {},
  t: e.lu != null ? e.lu * 1000 : e.lc != null ? e.lc * 1000 : Date.parse(e.last_updated ?? e.last_changed ?? ""),
});

export const toSeries = (r: Pick<Room, "climate" | "temperature_entity" | "valve_entity">, raw: RawHistory): Series => {
  const rows = (id: string | null) => ((id && raw[id]) || []).map(normalize).filter((x) => !Number.isNaN(x.t));
  const values = (id: string | null): Point[] => rows(id).map((x) => ({ t: x.t, v: toNumber(x.s) }));
  let attrs: Record<string, unknown> = {};
  const climate = rows(r.climate).map((x) => {
    if (Object.keys(x.a).length) attrs = x.a; // gekürzte Antwort: Attribute nur bei Änderung
    return { t: x.t, s: x.s, target: x.s === "heat" ? toNumber(attrs.temperature) : null, current: toNumber(attrs.current_temperature) };
  });
  return {
    current: r.temperature_entity ? values(r.temperature_entity) : climate.map((x) => ({ t: x.t, v: x.current })),
    target: climate.map((x) => ({ t: x.t, v: x.target })),
    off: climate.map((x) => ({ t: x.t, v: x.s === "off" ? 1 : null })),
    valve: values(r.valve_entity),
  };
};

export interface Scale {
  t0: number;
  t1: number;
  x: (t: number) => number;
}

/** SVG-Pfad als Linie oder Stufen, mit Lücken bei fehlenden Werten. */
export const toPath = (points: Point[], { t0, t1, x }: Scale, y: (v: number) => number, step: boolean): string => {
  const at = (t: number, v: number) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`;
  const last = points.at(-1);
  const all = last ? [...points, { t: t1, v: last.v }] : [];
  let d = "";
  let pen = false;
  let prev: Point | undefined;
  for (const p of all) {
    if (p.t < t0) {
      prev = p; // nur der letzte Wert vor dem Zeitraum zählt
      continue;
    }
    if (prev && prev.v !== null && p.t > t0 && !pen) {
      d += `M${at(t0, prev.v)}`;
      pen = true;
    }
    if (p.v === null) {
      if (pen && step && prev && prev.v !== null) d += `L${at(p.t, prev.v)}`;
      pen = false;
    } else if (!pen) {
      d += `M${at(p.t, p.v)}`;
      pen = true;
    } else {
      if (step && prev && prev.v !== null) d += `L${at(p.t, prev.v)}`;
      d += `L${at(p.t, p.v)}`;
    }
    prev = p;
  }
  return d;
};

/** Fläche unter einem Pfad bis zur Grundlinie. */
export const toArea = (path: string, bottom: number): string =>
  path
    .split("M")
    .filter(Boolean)
    .map((segment) => {
      const points = segment.split("L");
      const x0 = points[0].split(",")[0];
      const x1 = points[points.length - 1].split(",")[0];
      return `M${x0},${bottom}L${segment}L${x1},${bottom}Z`;
    })
    .join("");
