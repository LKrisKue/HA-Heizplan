import { css, html, nothing } from "lit";
import { state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { define } from "../shared/define.ts";
import { has, num } from "../shared/format.ts";
import type { HeatPeriod, HeatStats, Room, StatsDay } from "../shared/types.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

type Span = "today" | "7" | "30";
const SPANS: [Span, string][] = [["today", "Heute"], ["7", "7 Tage"], ["30", "30 Tage"]];

/** Tag aus „JJJJ-MM-TT“, mittags, damit keine Zeitverschiebung den Tag ändert. */
const toDate = (iso: string): Date => new Date(`${iso}T12:00:00`);

/** Heizzeit je Raum: heute oder über Wochen, mit Vergleich zum Zeitraum davor. */
class HeatingHeatHistory extends StoreElement {
  @state() private span: Span = "today";

  protected updated(): void {
    if (this.span !== "today") void this.store.loadStats();
  }

  render() {
    const rooms = (this.store.data?.rooms ?? []).filter((r) => has(r.valve_hours_today));
    if (!rooms.length) return nothing;
    return html`<section class="card">
      <div class="hh">
        <h2>Geheizt</h2>
        <span class="seg" role="group" aria-label="Zeitraum">${SPANS.map(([key, label]) =>
          html`<button class=${classMap({ on: key === this.span })} aria-pressed=${key === this.span ? "true" : "false"} @click=${() => (this.span = key)}>${label}</button>`
        )}</span>
      </div>
      <p class="muted small">Stunden umgerechnet auf voll offenes Ventil – zum Vergleichen, keine Energiemessung</p>
      ${this.span === "today" ? this.today(rooms) : this.period(rooms, this.span)}
    </section>`;
  }

  private today(rooms: Room[]) {
    const max = Math.max(0.5, ...rooms.map((r) => r.valve_hours_today ?? 0));
    return rooms.map((r) => {
      const open = r.heating_hours_today ?? 0;
      const detail = open > 0 ? `${num(open)} h offen${has(r.valve_avg_today) ? ` · Ø ${r.valve_avg_today} %` : ""}` : "nicht geheizt";
      return this.row(r, r.valve_hours_today ?? 0, max, detail);
    });
  }

  private period(rooms: Room[], span: "7" | "30") {
    const stats = this.store.stats;
    if (!stats) return html`<div class="empty">Lade Heizzeiten …</div>`;
    const { house, rooms: byRoom } = stats.periods[span];
    if (!house.days) return html`<div class="empty">Ab morgen steht hier die Heizzeit je Tag.</div>`;
    const max = Math.max(0.5, ...rooms.map((r) => byRoom[r.id]?.hours ?? 0));
    return html`${this.headline(house, span)}${this.chart(stats, Number(span))}
      ${rooms.map((r) => {
        const p = byRoom[r.id];
        return this.row(r, p?.hours ?? 0, max, has(p?.change) ? this.change(p.change) : "");
      })}`;
  }

  private headline(p: HeatPeriod, span: string) {
    const text = has(p.change)
      ? html`<b>${this.change(p.change)}</b> als in den ${span} Tagen davor, um das Wetter bereinigt`
      : `Vergleich möglich, sobald zwei Zeiträume zu ${span} Tagen erfasst sind (Urlaubstage zählen nicht)`;
    return html`<div class="total"><span class="big">${num(p.hours)} h</span><span class="small muted">${text}</span></div>`;
  }

  private change(percent: number): string {
    if (Math.abs(percent) < 3) return "etwa gleich viel";
    return `${Math.abs(percent)} % ${percent > 0 ? "mehr" : "weniger"}`;
  }

  /** Ein Balken je Tag, darunter Datum und Außentemperatur. */
  private chart(stats: HeatStats, count: number) {
    const days = stats.days.slice(-count);
    const max = Math.max(0.5, ...days.map((d) => d.hours ?? 0));
    const step = count > 7 ? 5 : 1;
    return html`<div class="chart ${classMap({ dense: count > 7 })}" role="list" aria-label="Heizzeit je Tag">
      ${days.map((d, i) => {
        const label = (days.length - 1 - i) % step === 0;
        return html`<div class="col" role="listitem" title=${this.describe(d)} aria-label=${this.describe(d)}>
          <span class="val">${count <= 7 && has(d.hours) ? num(d.hours) : ""}</span>
          <span class="track"><span class="fill ${classMap({ vac: d.vacation })}" style="height:${((d.hours ?? 0) / max) * 100}%"></span></span>
          <span class="day">${label ? toDate(d.date).toLocaleDateString("de-DE", count > 7 ? { day: "numeric", month: "numeric" } : { weekday: "short" }) : ""}</span>
          <span class="out">${label && has(d.outdoor) ? `${num(d.outdoor, 0)}°` : ""}</span>
        </div>`;
      })}
    </div>
    <p class="muted small legend">Unter den Tagen: mittlere Außentemperatur${days.some((d) => d.vacation) ? html` · <i></i>Urlaub` : nothing}</p>`;
  }

  private describe(d: StatsDay): string {
    const date = toDate(d.date).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
    return `${date}: ${has(d.hours) ? `${num(d.hours)} Stunden` : "nicht erfasst"}${has(d.outdoor) ? `, außen ${num(d.outdoor)} °C` : ""}${d.vacation ? ", Urlaub" : ""}`;
  }

  private row(r: Room, hours: number, max: number, detail: string) {
    return html`<button class="hrow" aria-label="${r.name}: ${num(hours)} Stunden voll offen${detail ? `, ${detail}` : ""}" @click=${() => this.store.openRoom(r.id)}>
      <span class="hn">${r.name}</span>
      <span class="hb"><span style="width:${Math.round((100 * hours) / max)}%"></span></span>
      <span class="hv"><b>${num(hours)} h</b><span class="muted small">${detail}</span></span>
    </button>`;
  }

  static styles = [
    baseStyles,
    css`
      :host { margin-top: 16px; }
      .card { padding: 16px 20px; }
      .hh { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
      h2 { margin: 0; font-size: 16px; font-weight: 600; }
      p { margin: 4px 0 8px; }
      .seg { display: flex; gap: 3px; padding: 3px; border-radius: 10px; background: var(--secondary-background-color, #e9ebef); }
      .seg button { min-height: 34px; padding: 0 12px; border: none; border-radius: 8px; background: transparent; color: var(--secondary-text-color); font-size: 13.5px; font-weight: 600; }
      .seg button.on { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
      .total { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin: 12px 0; }
      .total b { color: var(--primary-text-color); }
      .big { font-size: 30px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
      .chart { display: flex; gap: 8px; }
      .chart.dense { gap: 2px; }
      .col { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; font-size: 12px; color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
      .val { height: 18px; color: var(--primary-text-color); }
      .dense .val { height: 0; }
      .track { width: 100%; max-width: 44px; height: 110px; display: flex; align-items: flex-end; border-bottom: 1px solid var(--divider-color, #dadde3); }
      .fill { width: 100%; background: #e8701e; border-radius: 4px 4px 0 0; }
      .dense .fill { border-radius: 2px 2px 0 0; }
      .fill.vac, .legend i { background: #9aa1ad; }
      .day { height: 18px; margin-top: 4px; white-space: nowrap; }
      .out { height: 16px; white-space: nowrap; }
      .legend { margin-bottom: 12px; }
      .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 4px; }
      .hrow {
        all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 130px 1fr 210px; align-items: center;
        gap: 14px; width: 100%; padding: 8px 6px; border-radius: 10px;
      }
      .hrow:hover { background: var(--secondary-background-color, #f4f5f7); }
      .hrow:focus-visible { outline: 2px solid var(--primary-color, #3d7bea); }
      .hn { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .hb { display: block; height: 10px; border-radius: 5px; background: var(--divider-color, #eef0f3); overflow: hidden; }
      .hb span { display: block; height: 10px; border-radius: 5px; background: #e8701e; }
      .hv { display: flex; align-items: baseline; gap: 8px; white-space: nowrap; }
      .hv b { min-width: 52px; text-align: right; font-variant-numeric: tabular-nums; }
      @container (max-width: 640px) {
        .hrow { grid-template-columns: 1fr auto; grid-template-areas: "n v" "b b"; gap: 6px 10px; padding: 8px 4px; }
        .hn { grid-area: n; }
        .hv { grid-area: v; }
        .hb { grid-area: b; }
        .hv b { min-width: 0; }
      }
    `,
  ];
}

define("heating-manager-heat-history", HeatingHeatHistory);
