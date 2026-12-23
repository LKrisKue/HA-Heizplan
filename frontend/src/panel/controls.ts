/** Kleine Bausteine der Oberfläche als Vorlagen (Aussehen: styles.ts). */
import { html, nothing, type TemplateResult } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { live } from "lit/directives/live.js";
import { has, num, STAGE_LABEL, tint, VAC_COLOR } from "../shared/format.ts";
import { roomKind, STATUS } from "../shared/room.ts";
import type { Candidate, Room, Stage } from "../shared/types.ts";

// Feste Stufenfarben – überall gleich
export const STAGE_COLOR: Record<Stage, string> = { comfort: "#E8701E", eco: "#2F9E6E" };

const PROBLEM_LABEL: Record<string, string> = {
  thermostat: "Thermostat nicht erreichbar",
  temperature_sensor: "Raumfühler ohne Wert",
  battery: "Batterie schwach",
};

export const problemLabel = (r: Room, problem: string): string =>
  problem === "battery" && has(r.battery) ? `Batterie ${num(r.battery, 0)} %` : PROBLEM_LABEL[problem] ?? problem;

/** Zustand: nur Punkt + Text. */
export const status = (r: Room, target: number | null): TemplateResult => {
  const kind = roomKind(r, target);
  const problems = kind === "warn" ? r.problems.map((p) => problemLabel(r, p)).join(", ") : "";
  return html`<span class="st"><span class="dot" style="background:${STATUS[kind].color}"></span>${problems || STATUS[kind].label}</span>`;
};

export const stageChip = (r: Room) => {
  const chip = (color: string, label: string) => html`<span class="sc" style="background:${tint(color, 16)};color:${color}">${label}</span>`;
  if (r.reason === "vacation") return chip(VAC_COLOR, "Urlaub");
  return r.stage ? chip(STAGE_COLOR[r.stage], STAGE_LABEL[r.stage]) : nothing;
};

export const icon = (name: string): TemplateResult => html`<ha-icon icon="mdi:${name}"></ha-icon>`;

export const switchButton = (on: boolean, label: string, toggle: () => void): TemplateResult =>
  html`<button class="sw ${classMap({ on })}" role="switch" aria-checked=${on ? "true" : "false"} aria-label=${label} @click=${toggle}><span></span></button>`;

export const pill = (on: boolean, label: unknown, toggle: () => void): TemplateResult =>
  html`<button class="pill sm ${classMap({ on })}" aria-pressed=${on ? "true" : "false"} @click=${toggle}>${label}</button>`;

/** Zeile mit Beschriftung, Erklärung und Bedienelement. */
export const row = (label: unknown, control: unknown, hint: unknown = ""): TemplateResult =>
  html`<div class="row"><div><div>${label}</div>${hint ? html`<div class="muted small">${hint}</div>` : nothing}</div>${control}</div>`;

export const stepper = (label: string, value: unknown, unit: string, step: (dir: number) => void, hint: unknown = ""): TemplateResult =>
  row(
    label,
    html`<span class="stepper"
      ><button class="round" aria-label="${label} verringern" @click=${() => step(-1)}>${icon("minus")}</button>
      <b>${value}${unit ? html` <small>${unit}</small>` : nothing}</b>
      <button class="round" aria-label="${label} erhöhen" @click=${() => step(1)}>${icon("plus")}</button></span
    >`,
    hint
  );

export const select = (
  items: Candidate[],
  value: string | undefined,
  change: (value: string) => void,
  { empty = "– keiner –", allowEmpty = true, label = "" } = {}
): TemplateResult => {
  const current = value ?? "";
  const missing = current && !items.some((i) => i.entity_id === current);
  // live: Schlägt das Speichern fehl, springt die Auswahl auf den geltenden Wert zurück
  const option = (v: string, text: string) => html`<option value=${v} .selected=${live(v === current)}>${text}</option>`;
  return html`<select aria-label=${label || nothing} @change=${(e: Event) => change((e.target as HTMLSelectElement).value)}>
    ${allowEmpty ? option("", empty) : nothing}
    ${items.map((i) => option(i.entity_id, i.area ? `${i.name} · ${i.area}` : i.name))}
    ${missing ? option(current, current) : nothing}
  </select>`;
};
