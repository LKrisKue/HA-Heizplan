import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import { keyed } from "lit/directives/keyed.js";
import { define } from "../shared/define.ts";
import { clamp, num } from "../shared/format.ts";
import type { Candidate, HeatingConfig, Options, RecipientConfig, Subentry } from "../shared/types.ts";
import { icon, pill, row, select, stepper, switchButton } from "./controls.ts";
import "./recipient-form.ts";
import "./room-form.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

const MANUAL_HOLD: Candidate[] = [
  { entity_id: "next", name: "bis Planwechsel" },
  { entity_id: "60", name: "1 Stunde" },
  { entity_id: "120", name: "2 Stunden" },
  { entity_id: "240", name: "4 Stunden" },
  { entity_id: "keep", name: "bis Zurückstellen" },
];

const WALLS: Candidate[] = [
  { entity_id: "good", name: "gut gedämmt" },
  { entity_id: "normal", name: "normal" },
  { entity_id: "old", name: "Altbau, kalte Wände" },
];

// Schrittweite, Minimum, Maximum, Vorgabe
const STEPS = {
  away_delay: [5, 0, 240, 0],
  vacation_temp: [0.5, 5, 25, 16],
  window_alert_minutes: [1, 1, 180, 0],
  window_alert_below: [0.5, -20, 30, 0],
  humidity_threshold: [1, 40, 95, 0],
  humidity_minutes: [1, 1, 120, 0],
  battery_low: [5, 5, 50, 20],
} as const;
type StepKey = keyof typeof STEPS;

type EntityKey =
  | "holiday_entity" | "school_holiday_entity" | "outdoor_temperature_entity" | "outdoor_humidity_entity" | "notify_script";

/** Einstellungen fürs ganze Haus. */
class HeatingSettings extends StoreElement {
  @state() private editing?: string; // Empfänger-ID oder „new“

  render() {
    const cfg = this.store.cfg;
    if (!this.store.admin) return html`<div class="card empty">Einstellungen sind nur für Administratoren.</div>`;
    if (!cfg) return html`<div class="empty">Lade Einstellungen …</div>`;
    return html`<div class="grid">${this.presence(cfg)}${this.holidays(cfg)}${this.airing(cfg)}${this.recipients(cfg)}${this.rooms()}</div>`;
  }

  private set(options: Options): Promise<boolean> {
    return this.store.setOptions(options);
  }

  private step(key: StepKey, label: string, unit: string, hint = "") {
    const [size, min, max, fallback] = STEPS[key];
    const value = Number(this.store.cfg?.options[key] ?? fallback);
    const text = size < 1 ? num(value) : value;
    return stepper(label, text, unit, (dir) => this.set({ [key]: clamp(value + size * dir, min, max) }), hint);
  }

  private entity(key: EntityKey, label: string, items: Candidate[], hint = "") {
    return row(label, select(items, this.store.cfg?.options[key], (v) => this.set({ [key]: v }), { label }), hint);
  }

  private toggle(key: "airing_auto" | "valve_exercise" | "humidity_auto", on: boolean, label: string, hint: string) {
    return row(label, switchButton(on, label, () => this.set({ [key]: !on })), hint);
  }

  private presence({ options, candidates }: HeatingConfig) {
    const selected = options.presence_entities ?? [];
    const persons = candidates.person.map((p) => {
      const on = selected.includes(p.entity_id);
      const home = this.store.hass?.states[p.entity_id]?.state === "home";
      return pill(on, `${p.name}${on ? ` · ${home ? "da" : "weg"}` : ""}`, () =>
        this.set({ presence_entities: on ? selected.filter((id) => id !== p.entity_id) : [...selected, p.entity_id] })
      );
    });
    const hold = select(MANUAL_HOLD, options.manual_hold || "next", (v) => this.set({ manual_hold: v }), { allowEmpty: false, label: "Handänderung gilt" });
    return html`<section class="card">
      <h2>Anwesenheit</h2>
      ${row("Wer wohnt hier?", html`<span class="wrap">${persons.length ? persons : html`<span class="muted small">Keine Personen</span>`}</span>`, "Sind alle weg, wird auf Eco abgesenkt")}
      ${this.step("away_delay", "Absenken nach", "min", "damit kurze Wege nichts auslösen")}
      ${this.step("vacation_temp", "Urlaubstemperatur", "°C", "gilt in allen Räumen, solange Urlaub an ist")}
      ${row("Handänderung gilt", hold, "am Thermostat, in einer App oder mit – / +")}
    </section>`;
  }

  private holidays({ options, candidates }: HeatingConfig) {
    return html`<section class="card">
      <h2>Feiertage &amp; Ferien</h2>
      ${this.entity("holiday_entity", "Feiertage", candidates.holiday, "gelten wie Sonntag")}
      ${this.entity("school_holiday_entity", "Schulferien", candidates.calendar, "Mo–Fr Samstagsplan in Räumen mit dieser Option")}
      ${this.toggle("valve_exercise", !!options.valve_exercise, "Sommerpflege Ventile", "Mai–Sept. mittwochs 11 Uhr 3 min ganz öffnen")}
    </section>`;
  }

  private airing({ options, candidates }: HeatingConfig) {
    const auto = options.airing_auto !== false;
    const wallLimit = options.humidity_auto !== false;
    return html`<section class="card">
      <h2>Lüften &amp; Hinweise</h2>
      ${this.entity("outdoor_temperature_entity", "Außentemperatur", candidates.temperature)}
      ${this.entity("outdoor_humidity_entity", "Außenfeuchte", candidates.humidity, "damit Lüften nur empfohlen wird, wenn es hilft")}
      ${this.toggle("airing_auto", auto, "Lüftdauer nach Außentemperatur", "≤0 °C 5 min · ≤5 °C 8 · ≤10 °C 10 · ≤15 °C 15 · sonst 20 min")}
      ${auto ? nothing : this.step("window_alert_minutes", "Fenster offen: erinnern nach", "min")}
      ${this.step("window_alert_below", "Nur wenn draußen unter", "°C")}
      ${this.toggle("humidity_auto", wallLimit, "Schimmelschutz", "Feuchtegrenze nach Raum- und Außentemperatur statt fest")}
      ${wallLimit
        ? row("Außenwände", select(WALLS, options.wall_insulation || "normal", (v) => this.set({ wall_insulation: v }), { allowEmpty: false, label: "Außenwände" }),
            options.outdoor_temperature_entity ? "je kälter die Wand, desto früher der Hinweis" : html`<b class="alert">Braucht einen Fühler für die Außentemperatur</b>`)
        : nothing}
      ${wallLimit && options.outdoor_temperature_entity ? nothing : this.step("humidity_threshold", "Lüften bei Feuchte über", "%")}
      ${this.step("humidity_minutes", "Hinweis, wenn zu feucht seit", "min")}
      <div class="row"><div>Ruhezeit</div><span class="wrap">${this.time("quiet_start", "Ruhezeit ab")} bis ${this.time("quiet_end", "Ruhezeit bis")}</span></div>
    </section>`;
  }

  private time(key: "quiet_start" | "quiet_end", label: string) {
    const saved = () => String(this.store.cfg?.options[key] ?? "").slice(0, 5);
    return html`<input type="time" class="time" aria-label=${label} .value=${saved()}
      @change=${async (e: Event) => {
        const input = e.target as HTMLInputElement;
        if (input.value && !(await this.set({ [key]: `${input.value}:00` }))) input.value = saved();
      }}
      @blur=${(e: Event) => {
        const input = e.target as HTMLInputElement;
        if (!input.value) input.value = saved(); // geleert: gespeicherte Zeit gilt weiter
      }}>`;
  }

  private recipients({ recipients, candidates }: HeatingConfig) {
    return html`<section class="card">
      <h2>Empfänger</h2>
      ${recipients.length
        ? recipients.map((r) => (this.editing === r.id ? this.recipientForm(r) : this.recipientRow(r, candidates.notify)))
        : html`<div class="muted small row">Noch keine Empfänger – Hinweise erscheinen dann nur hier und als Sensoren.</div>`}
      ${this.editing === "new"
        ? this.recipientForm()
        : html`<button class="add" @click=${() => (this.editing = "new")}>${icon("plus")}Empfänger</button>`}
      ${this.step("battery_low", "Störung bei Batterie unter", "%", "Thermostat und Raumfühler")}
      ${this.entity("notify_script", "Zusätzlich Skript", candidates.script, "bekommt title, message, tag, url")}
    </section>`;
  }

  private recipientRow({ id, title, data }: Subentry<RecipientConfig>, notify: Candidate[]) {
    const action = notify.find((n) => n.entity_id === data.notify_action)?.name ?? data.notify_action;
    const count = data.alerts?.length ?? 0;
    return html`<div class="row">
      <div><b>${title}</b><div class="muted small">${action}${data.person_entity && data.only_when_home !== false ? " · nur wenn zu Hause" : ""}</div></div>
      <span class="group"><span class="muted small count">${count} ${count === 1 ? "Hinweisart" : "Hinweisarten"}</span>
        <button class="icon" aria-label="${title} bearbeiten" @click=${() => (this.editing = id)}>${icon("pencil")}</button></span>
    </div>`;
  }

  private recipientForm(recipient?: Subentry<RecipientConfig>) {
    return keyed(
      recipient?.id,
      html`<heating-manager-recipient-form .store=${this.store} .recipient=${recipient} @closed=${() => (this.editing = undefined)}></heating-manager-recipient-form>`
    );
  }

  private rooms() {
    const rooms = this.store.data?.rooms ?? [];
    const move = (i: number, dir: number) => {
      const order = rooms.map((r) => r.id);
      [order[i], order[i + dir]] = [order[i + dir], order[i]];
      void this.store.send({ type: "heating_manager/set_order", order });
    };
    return html`<section class="card">
      <h2>Räume</h2>
      ${rooms.map((r, i) => html`<div class="row">
        <span class="group">
          <button class="icon" ?disabled=${i === 0} aria-label="${r.name} nach oben" @click=${() => move(i, -1)}>${icon("chevron-up")}</button>
          <button class="icon" ?disabled=${i === rooms.length - 1} aria-label="${r.name} nach unten" @click=${() => move(i, 1)}>${icon("chevron-down")}</button>
          ${r.name}</span>
        <button class="link" @click=${() => this.store.openRoom(r.id, "setup")}>Einrichten ›</button>
      </div>`)}
      ${this.store.addingRoom
        ? html`<heating-manager-room-form .store=${this.store}></heating-manager-room-form>`
        : html`<button class="add" @click=${() => this.store.openAddRoom()}>${icon("plus")}Raum hinzufügen</button>`}
    </section>`;
  }

  static styles = [
    baseStyles,
    css`
      .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 16px; align-items: start; }
      h2 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
      .group { display: flex; align-items: center; gap: 4px; }
      .alert { color: var(--error-color, #d93f3f); }
      .count { white-space: nowrap; }
    `,
  ];
}

define("heating-manager-settings", HeatingSettings);
