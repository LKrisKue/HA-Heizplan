import { css, html, nothing, svg, type PropertyValues } from "lit";
import { state } from "lit/decorators.js";
import { define } from "../shared/define.ts";
import { clamp, has, num, tint } from "../shared/format.ts";
import type { Room } from "../shared/types.ts";
import { toArea, toPath, toSeries, type HistoryEntry, type Point } from "./history-data.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

const HOURS_6 = 6 * 3600e3;
const VALVE_TICKS = [0, 25, 50, 75, 100]; // rechte Achse in %

/** Verlauf der letzten 24 Stunden: Ist, Soll, Ventil und Fensterpausen. */
class HeatingHistory extends StoreElement {
  /** Breite in echten Pixeln, damit die Schrift auf Handy und Desktop gleich groß ist. */
  @state() private width = 0;
  private observer = new ResizeObserver(([entry]) => (this.width = Math.round(entry.contentRect.width)));

  connectedCallback(): void {
    super.connectedCallback();
    this.observer.observe(this);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer.disconnect();
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    const { room, hass } = this.store;
    if (room && hass) void this.store.history.ensure(hass, room);
  }

  render() {
    const r = this.store.room;
    if (!r) return nothing;
    const entry = this.store.history.get(r.id);
    if (entry?.raw) return this.width ? this.chart(r, entry) : nothing;
    if (entry?.error && !entry.loading) {
      return this.message(entry.error, html`<button class="link" @click=${() => this.store.history.clear()}>Neu laden</button>`);
    }
    return this.message("Lade Verlauf …");
  }

  private message(text: string, action: unknown = nothing) {
    return html`<div class="rh"><h2>Verlauf · 24 Stunden</h2>${action}</div><div class="muted small hl">${text}</div>`;
  }

  private chart(r: Room, { raw = {}, start: t0 = 0, end: t1 = 0 }: HistoryEntry) {
    const { current, target, off, valve } = toSeries(r, raw);
    const values = [...current, ...target].map((p) => p.v).filter(has);
    if (!values.length) return this.message("Keine Werte aufgezeichnet.");

    const W = clamp(this.width, 300, 1600);
    const H = W < 500 ? 190 : 230;
    const [left, right, top, bottom] = [34, W - (r.valve_entity ? 42 : 8), 10, H - 24];
    let lo = Math.floor((Math.min(...values) - 0.5) * 2) / 2;
    let hi = Math.ceil((Math.max(...values) + 0.5) * 2) / 2;
    if (hi - lo < 3) {
      lo = Math.floor(((hi + lo) / 2 - 1.5) * 2) / 2;
      hi = lo + 3;
    }
    const x = (t: number) => left + ((clamp(t, t0, t1) - t0) / (t1 - t0)) * (right - left);
    const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * (bottom - top);
    const yValve = (v: number) => bottom - (clamp(v, 0, 100) / 100) * (bottom - top);
    const scale = { t0, t1, x };

    const pauses = this.pauses(off, t0, t1);
    const valveArea = toArea(toPath(valve, scale, yValve, true), bottom);
    const last = current.findLast((p) => p.v !== null)?.v;
    return html`<div class="rh"><h2>Verlauf · 24 Stunden</h2>
        <span class="hleg"><span><i style="background:#E8701E"></i>Ist</span><span><i class="dash"></i>Soll</span
          >${r.valve_entity ? html`<span><i style="background:${tint("#3D7BEA", 45)}"></i>Ventil</span>` : nothing
          }${pauses.length ? html`<span><i style="background:var(--divider-color,#e5e5e5)"></i>Fensterpause</span>` : nothing}</span></div>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf ${r.name}: Ist ${has(last) ? num(last) : "–"} Grad">
        ${pauses.map(([a, b]) => svg`<rect x=${x(a).toFixed(1)} y=${top} width=${Math.max(1, x(b) - x(a)).toFixed(1)} height=${bottom - top} class="hoff"></rect>`)}
        ${this.degrees(lo, hi).map((v) => svg`<line x1=${left} x2=${right} y1=${y(v).toFixed(1)} y2=${y(v).toFixed(1)} class="hg"></line>
          <text x=${left - 6} y=${(y(v) + 3.5).toFixed(1)} class="hy" text-anchor="end">${v}°</text>`)}
        ${this.hours(t0, t1).map((t) => svg`<line x1=${x(t).toFixed(1)} x2=${x(t).toFixed(1)} y1=${top} y2=${bottom} class="hg"></line>
          <text x=${x(t).toFixed(1)} y=${bottom + 17} class="hy" text-anchor="middle">${String(new Date(t).getHours()).padStart(2, "0")}:00</text>`)}
        ${valveArea ? svg`<path d=${valveArea} class="hvalve"></path>` : nothing}
        <path d=${toPath(target, scale, y, true)} class="hsoll"></path>
        <path d=${toPath(current, scale, y, false)} class="hist-line"></path>
        ${r.valve_entity
          ? VALVE_TICKS.map((v) => svg`<line x1=${right} x2=${right + 4} y1=${yValve(v).toFixed(1)} y2=${yValve(v).toFixed(1)} class="hg"></line>
              <text x=${right + 7} y=${(yValve(v) + 3.5).toFixed(1)} class="hy">${v} %</text>`)
          : nothing}
      </svg>`;
  }

  /** Zeiträume, in denen das Thermostat aus war. */
  private pauses(off: Point[], t0: number, t1: number): [number, number][] {
    return off
      .map((p, i): [number, number] | undefined => (p.v === null ? undefined : [p.t, off[i + 1]?.t ?? t1]))
      .filter((p): p is [number, number] => !!p && p[1] > t0);
  }

  private degrees(lo: number, hi: number): number[] {
    const out: number[] = [];
    for (let v = Math.ceil(lo); v <= hi; v += hi - lo > 6 ? 2 : 1) out.push(v);
    return out;
  }

  /** 0, 6, 12 und 18 Uhr im Zeitraum. */
  private hours(t0: number, t1: number): number[] {
    const first = new Date(t0);
    first.setMinutes(0, 0, 0);
    first.setHours(Math.ceil((first.getHours() + 1) / 6) * 6);
    const out: number[] = [];
    for (let t = first.getTime(); t < t1; t += HOURS_6) out.push(t);
    return out;
  }

  static styles = [
    baseStyles,
    css`
      .rh h2 { font-size: 16px; }
      .hl { padding: 24px 0; }
      svg { width: 100%; height: auto; display: block; margin-top: 8px; overflow: visible; }
      .hg { stroke: var(--divider-color, #e5e5e5); stroke-width: 1; }
      .hy { font-size: 11px; fill: var(--secondary-text-color); }
      .hoff { fill: var(--divider-color, #e5e5e5); opacity: 0.55; }
      .hvalve { fill: color-mix(in srgb, #3d7bea 22%, transparent); stroke: none; }
      .hsoll { fill: none; stroke: var(--primary-text-color); stroke-width: 1.6; stroke-dasharray: 5 4; }
      .hist-line { fill: none; stroke: #e8701e; stroke-width: 2.4; stroke-linejoin: round; }
      .hleg { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12.5px; color: var(--secondary-text-color); }
      .hleg span { display: inline-flex; align-items: center; gap: 6px; }
      .hleg i { width: 14px; height: 4px; border-radius: 2px; display: inline-block; }
      .hleg i.dash { background: repeating-linear-gradient(90deg, var(--primary-text-color) 0 5px, transparent 5px 8px); }
    `,
  ];
}

define("heating-manager-history", HeatingHistory);
