import { css, html, nothing } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { define } from "../shared/define.ts";
import { clamp, deg, fmtMinutes, fmtWhen, has, minutesSince, NEUTRAL_COLOR, num, STAGE_LABEL, STAGES, VAC_COLOR } from "../shared/format.ts";
import { roomKind, STATUS } from "../shared/room.ts";
import type { Room, Stage } from "../shared/types.ts";
import { STAGE_COLOR, status, switchButton } from "./controls.ts";
import "./history-chart.ts";
import "./room-setup.ts";
import { StoreElement } from "./store-element.ts";
import type { Tab } from "./store.ts";
import { baseStyles } from "./styles.ts";
import "./week-plan.ts";

const RING = 2 * Math.PI * 84;

/** Raumseite: Ring mit – / +, Schnellwahl, Raumwerte und die Reiter. */
class HeatingRoomView extends StoreElement {
  render() {
    const store = this.store;
    const r = store.room;
    if (!r) return nothing;
    const when = fmtWhen(r.next_change);
    const tabs: [Tab, string][] = [["plan", "Wochenplan"], ["hist", "Verlauf"]];
    if (store.admin) tabs.push(["setup", "Einrichtung"]);
    const tab = tabs.some(([key]) => key === store.tab) ? store.tab : "plan";
    return html`${this.strip(r)}
      <div class="split">
        <section class="card side">
          <div class="rh"><h2>${r.name}</h2>${status(r, store.target(r))}</div>
          ${this.ring(r)} ${this.banners(r)}
          <div class="quick">${STAGES.map((s) => this.quick(r, s))}</div>
          <div class="hint">Schnellwahl gilt bis zum nächsten Wechsel${when ? ` (${when})` : ""}</div>
          <div class="row"><span>Plan aktiv</span>${switchButton(r.active, "Plan aktiv", () =>
            store.send({ type: "heating_manager/set_room", room_id: r.id, active: !r.active }, r.active ? "Plan aus" : "Plan an")
          )}</div>
          ${this.stats(r)} ${this.air(r)}
        </section>
        <section class="card main">
          <div class="tabs" role="tablist">
            ${tabs.map(([key, label]) => html`<button role="tab" aria-selected=${key === tab ? "true" : "false"} class=${classMap({ on: key === tab })} @click=${() => store.openTab(key)}>${label}</button>`)}
          </div>
          ${tab === "plan"
            ? html`<heating-manager-week-plan .store=${store}></heating-manager-week-plan>`
            : tab === "hist"
              ? html`<heating-manager-history .store=${store}></heating-manager-history>`
              : html`<heating-manager-room-setup .store=${store}></heating-manager-room-setup>`}
        </section>
      </div>`;
  }

  private strip(active: Room) {
    return html`<div class="strip">
      <button class="link" @click=${() => this.store.openView("overview")}>‹ Übersicht</button>
      ${this.store.data?.rooms.map(
        (r) => html`<button class="rp ${classMap({ on: r === active })}" aria-current=${r === active ? "true" : "false"} @click=${() => this.store.openRoom(r.id)}>
          <span class="dot" style="background:${STATUS[roomKind(r, this.store.target(r))].color}"></span>${r.name}
          ${has(r.current_temperature) ? html`<span class="pt">${deg(r.current_temperature)}</span>` : nothing}
        </button>`
      )}
    </div>`;
  }

  private ring(r: Room) {
    const current = r.current_temperature;
    const target = this.store.target(r);
    const filled = has(current) ? clamp((current - 15) / 10, 0, 1) * RING : 0;
    const color = r.stage ? STAGE_COLOR[r.stage] : NEUTRAL_COLOR;
    const manual = !!r.manual || has(this.store.targets.get(r.id));
    return html`<div class="ringrow">
      <button class="big" aria-label="Solltemperatur senken" @click=${() => this.store.stepTarget(r, -1)}>–</button>
      <div class="ring">
        <svg viewBox="0 0 200 200" role="img" aria-label="${r.name}: ${has(current) ? num(current) : "–"} Grad, Soll ${has(target) ? num(target) : "–"}">
          <circle cx="100" cy="100" r="84" fill="none" class="rt" stroke-width="12"></circle>
          <circle cx="100" cy="100" r="84" fill="none" stroke=${color} stroke-width="12" stroke-linecap="round"
            stroke-dasharray="${filled.toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 100 100)"></circle>
        </svg>
        <div class="rv">
          <div class="rn">${has(current) ? num(current) : "–"}°</div>
          <div class="rs">${manual ? "Manuell" : "Soll"} <b>${deg(target)}</b></div>
          ${r.reason === "vacation"
            ? html`<div class="rs2" style="color:${VAC_COLOR}">Urlaub</div>`
            : r.stage ? html`<div class="rs2" style="color:${color}">${STAGE_LABEL[r.stage]}</div>` : nothing}
        </div>
      </div>
      <button class="big" aria-label="Solltemperatur erhöhen" @click=${() => this.store.stepTarget(r, 1)}>+</button>
    </div>`;
  }

  private quick(r: Room, stage: Stage) {
    const on = r.manual?.mode === "next" && Math.abs(r.manual.target - r.temps[stage]) < 0.05;
    return html`<button class="qs ${classMap({ on })}" style="--c:${STAGE_COLOR[stage]}" aria-pressed=${on ? "true" : "false"}
      @click=${() => this.store.send({ type: "heating_manager/set_manual", room_id: r.id, stage }, `${STAGE_LABEL[stage]} bis zum nächsten Wechsel`)}
    >${STAGE_LABEL[stage]}</button>`;
  }

  private banners(r: Room) {
    return [this.manualBanner(r), this.underheatBanner(r), this.airingBanner(r), this.humidityBanner(r)];
  }

  private manualBanner(r: Room) {
    const m = r.manual;
    if (!m) return nothing;
    const until = m.until ? `bis ${fmtWhen(m.until)}` : m.mode === "keep" ? "bis du zurückstellst" : "bis zum nächsten Wechsel";
    return html`<div class="ban manual">
      <span>Von Hand ${deg(m.target)} ${until} · Plan wäre ${deg(r.target)}</span>
      <button class="link" @click=${() => this.store.send({ type: "heating_manager/reset_manual", room_id: r.id }, "Zurück zum Plan")}>Zurück zum Plan</button>
    </div>`;
  }

  private underheatBanner(r: Room) {
    if (!r.underheat) return nothing;
    const target = this.store.target(r);
    return html`<div class="ban slow">
      <b>Wird seit ${fmtMinutes(minutesSince(r.underheat_since))} nicht warm</b> – ${has(r.current_temperature) ? num(r.current_temperature) : "–"} statt ${has(target) ? num(target) : "–"} °C
      <div class="bs">${r.underheat_hint}</div>
    </div>`;
  }

  private airingBanner(r: Room) {
    if (!r.paused && !r.window_alert) return nothing;
    const min = minutesSince(r.window_open_since);
    const enough = r.airing_minutes;
    const over = !!enough && min >= enough;
    const outdoor = this.store.data?.outdoor.temperature;
    return html`<div class="ban air ${classMap({ over })}">
      <b>Lüftet seit ${min} min${over ? " – bitte schließen" : ""}</b>
      <div class="bs">${enough
        ? has(outdoor) ? `bei ${num(outdoor)} °C draußen reichen ${enough} min` : `${enough} min reichen`
        : "Heizung pausiert, solange ein Fenster offen ist"}</div>
      <div class="bar"><span style="width:${enough ? Math.min(100, (min / enough) * 100) : 100}%"></span></div>
    </div>`;
  }

  private humidityBanner(r: Room) {
    if (r.window_open_since || (!r.humid && !r.mold_risk)) return nothing;
    const advice = !r.airing_worth
      ? "Lüften hilft gerade nicht: Draußen ist es nicht trockener. Etwas wärmer heizen hilft."
      : has(r.airing_gain) ? "Lüften lohnt sich: Draußen ist es trockener." : "Bitte kurz stoßlüften.";
    return html`<div class="ban air ${classMap({ slow: r.mold_risk })}">
      <b>${r.mold_risk ? "Schimmelgefahr – seit Stunden zu feucht" : "Luft zu feucht"}</b>
      <div class="bs">${advice}</div>
    </div>`;
  }

  /** Raumluft: Feuchte an kalten Wänden, Nutzen des Lüftens, letztes Lüften. */
  private air(r: Room) {
    if (!has(r.current_humidity)) return nothing;
    const line = (label: string, value: unknown, hint: string, alert = false) =>
      html`<div class="al"><span>${label}<small>${hint}</small></span><b class=${classMap({ alert })}>${value}</b></div>`;
    const gain = r.airing_gain;
    const last = r.last_airing;
    const change = last ? (last.grams >= 0.1 ? `${num(last.grams)} g/m³ trockener` : "nicht trockener") : "";
    return html`<div class="air">
      ${has(r.wall_humidity) ? line("An kalten Wänden", `ca. ${r.wall_humidity} %`, "geschätzt, kritisch ab 80 %", r.wall_humidity >= 80) : nothing}
      ${has(gain)
        ? line("Lüften", gain >= 1 ? "bringt etwas" : "bringt kaum etwas", gain > 0 ? `Außenluft ${num(gain)} g/m³ trockener` : `Außenluft ${num(-gain)} g/m³ feuchter`)
        : nothing}
      ${last ? line("Zuletzt gelüftet", `${last.before} → ${last.after} %`, `${this.when(last.at)}, ${last.minutes} min · ${change}`) : nothing}
    </div>`;
  }

  private when(iso: string): string {
    const t = new Date(iso);
    const time = t.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    const today = t.toDateString() === new Date().toDateString();
    return today ? `heute ${time}` : `${t.toLocaleDateString("de-DE", { day: "numeric", month: "numeric" })} ${time}`;
  }

  private stats(r: Room) {
    const cell = (label: string, value: unknown, alert = false) =>
      html`<div class="stat"><div class="sl">${label}</div><div class="sv ${classMap({ alert })}">${value}</div></div>`;
    const dewPoint = cell("Taupunkt", deg(r.dew_point));
    const remote = r.remote_measurement === null ? "–" : r.remote_measurement ? "an" : "aus";
    const fullHours = has(r.valve_hours_today) && (r.heating_hours_today ?? 0) > 0 ? html`<div class="ss">≈ ${num(r.valve_hours_today)} h voll offen</div>` : nothing;
    const starts = r.preheat.starts && !r.manual && r.preheat.minutes ? html`<div class="ss">heizt ab ${fmtWhen(r.preheat.starts)}</div>` : nothing;
    return html`<div class="stats">
      ${cell("Feuchte", has(r.current_humidity) ? `${num(r.current_humidity, 0)} %` : "–", (r.current_humidity ?? 0) > r.humidity_limit)}
      ${has(r.battery) ? dewPoint : cell("Fernmessung", remote)}
      ${cell("Ventil", has(r.valve) ? `${num(r.valve, 0)} %` : "–")}
      ${cell("Heute geheizt", has(r.heating_hours_today) ? html`${num(r.heating_hours_today)} h${fullHours}` : "–")}
      ${r.next_change ? cell(`Ab ${fmtWhen(r.next_change)}`, html`${r.next_stage ? STAGE_LABEL[r.next_stage] : "–"}${starts}`) : cell("Nächster Wechsel", "–")}
      ${has(r.battery) ? cell("Batterie", `${num(r.battery, 0)} %`, r.problems.includes("battery")) : dewPoint}
    </div>`;
  }

  static styles = [
    baseStyles,
    css`
      .strip { display: flex; align-items: center; gap: 8px; overflow-x: auto; margin-bottom: 16px; scrollbar-width: none; padding: 2px; }
      .strip::-webkit-scrollbar { display: none; }
      .rp { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); }
      .rp.on { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
      .pt { opacity: 0.7; }
      .split { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
      .side { flex: 1 1 320px; display: flex; flex-direction: column; gap: 12px; }
      .main { flex: 999 1 520px; min-width: 0; }
      .ringrow { display: flex; align-items: center; justify-content: center; gap: 16px; }
      .big { width: 52px; height: 52px; flex: none; border-radius: 50%; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 24px; line-height: 1; }
      .big:active { background: var(--secondary-background-color); }
      .ring { position: relative; width: 200px; height: 200px; }
      .ring svg { width: 100%; height: 100%; display: block; }
      .rt { stroke: var(--divider-color, #eef0f3); }
      .rv { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
      .rn { font-size: 46px; font-weight: 600; letter-spacing: -0.02em; line-height: 1; font-variant-numeric: tabular-nums; }
      .rs { font-size: 14px; color: var(--secondary-text-color); margin-top: 8px; }
      .rs b { color: var(--primary-text-color); }
      .rs2 { font-size: 12px; font-weight: 600; margin-top: 2px; }
      .ban { padding: 10px 14px; border-radius: 12px; font-size: 14px; --tone: #3d7bea; background: color-mix(in srgb, var(--tone) 13%, var(--card-background-color, #fff)); }
      .ban.manual { --tone: #7c5cd6; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: color-mix(in srgb, #5b43b8 65%, var(--primary-text-color)); }
      .ban.manual .link { color: inherit; }
      .ban.slow, .ban.air.slow { --tone: #c2410c; color: color-mix(in srgb, #b23a0a 70%, var(--primary-text-color)); }
      .ban.air { color: color-mix(in srgb, #2d6bda 70%, var(--primary-text-color)); }
      .ban.air.over { --tone: #e8701e; color: color-mix(in srgb, #c25a12 70%, var(--primary-text-color)); }
      .bs { font-size: 12.5px; margin-top: 2px; }
      .bar { height: 6px; border-radius: 3px; margin-top: 8px; overflow: hidden; background: color-mix(in srgb, currentColor 18%, transparent); }
      .bar span { display: block; height: 6px; background: currentColor; }
      .quick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .qs { min-height: 44px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; font-size: 14px; }
      .qs.on { background: color-mix(in srgb, var(--c) 15%, var(--card-background-color, #fff)); border-color: var(--c); color: var(--c); }
      .hint { font-size: 12px; color: var(--secondary-text-color); text-align: center; margin-top: -4px; }
      .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
      .stat { background: var(--secondary-background-color, #f4f5f7); border-radius: 12px; padding: 9px 12px; }
      .sl { font-size: 12px; color: var(--secondary-text-color); }
      .sv { font-size: 16px; font-weight: 600; margin-top: 2px; }
      .sv.alert { color: var(--error-color, #d93f3f); }
      .ss { font-size: 12px; font-weight: 400; color: var(--secondary-text-color); margin-top: 1px; }
      .air { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid var(--divider-color, #eef0f3); }
      .al { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 14px; }
      .al b { white-space: nowrap; font-weight: 600; }
      .al b.alert { color: var(--error-color, #d93f3f); }
      .al small { display: block; font-size: 12px; color: var(--secondary-text-color); }
      .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--divider-color, #eef0f3); margin: -4px 0 16px; }
      .tabs button { border: none; background: none; padding: 10px 0; font-size: 15px; font-weight: 600; color: var(--secondary-text-color); border-bottom: 2px solid transparent; margin-bottom: -1px; }
      .tabs button.on { color: var(--primary-text-color); border-color: var(--primary-text-color); }
      @container (max-width: 640px) {
        .big { width: 56px; height: 56px; }
        .ring { width: 180px; height: 180px; }
        .rn { font-size: 42px; }
        .tabs { gap: 18px; overflow-x: auto; }
      }
    `,
  ];
}

define("heating-manager-room-view", HeatingRoomView);
