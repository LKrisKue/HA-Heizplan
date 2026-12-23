import type { Day, Stage } from "./types.ts";

export const DAYS: Day[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const DAY_SHORT: Record<Day, string> = { mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So" };
export const DAY_LONG: Record<Day, string> = {
  mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag", fri: "Freitag", sat: "Samstag", sun: "Sonntag",
};
export const STAGES: Stage[] = ["comfort", "eco"];
export const STAGE_LABEL: Record<Stage, string> = { comfort: "Komfort", eco: "Eco" };
export const VAC_COLOR = "#2B8CBE";
export const NEUTRAL_COLOR = "#9AA1AD";

/** Wert vorhanden (0 und false zählen als vorhanden)? */
export const has = <T>(v: T | null | undefined | ""): v is T => v !== null && v !== undefined && v !== "";

export const num = (v: number | string, digits = 1): string =>
  Number(v).toLocaleString("de-DE", { minimumFractionDigits: digits === 0 ? 0 : 1, maximumFractionDigits: digits });

/** Temperatur mit Grad-Zeichen oder „–“. */
export const deg = (v: number | null | undefined): string => (has(v) ? `${num(v)}°` : "–");

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

export const tint = (color: string, percent = 14): string =>
  `color-mix(in srgb, ${color} ${percent}%, var(--card-background-color, #fff))`;

/** Sekunden als „45 s“, „2 min“ oder „1:30 min“. */
export const fmtSeconds = (sec: number): string => {
  if (sec < 60) return `${sec} s`;
  return sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} min` : `${sec / 60} min`;
};

/** Minuten als „45 min“ oder „1 h 05 min“. */
export const fmtMinutes = (mins: number): string =>
  mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min` : `${mins} min`;

export const minutesSince = (iso: string | null): number =>
  iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : 0;

/** Zeitpunkt als „18:00“, „morgen 06:00“ oder „Mo 06:00“. */
export const fmtWhen = (iso: string | null): string => {
  if (!iso) return "";
  const t = new Date(iso);
  const time = t.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const day = new Date();
  if (t.toDateString() === day.toDateString()) return time;
  day.setDate(day.getDate() + 1);
  if (t.toDateString() === day.toDateString()) return `morgen ${time}`;
  return `${t.toLocaleDateString("de-DE", { weekday: "short" })} ${time}`;
};

export const errorText = (e: unknown, fallback: string): string => {
  const message = (e as { message?: unknown } | null | undefined)?.message;
  return typeof message === "string" && message ? message : fallback;
};
