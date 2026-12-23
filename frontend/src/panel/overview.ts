import { css, html, nothing } from "lit";
import { define } from "../shared/define.ts";
import { clamp, deg, fmtMinutes, fmtWhen, has, minutesSince, num, STAGE_LABEL, tint } from "../shared/format.ts";
import { roomKind, STATUS } from "../shared/room.ts";
import type { Room } from "../shared/types.ts";
import { problemLabel, stageChip, status } from "./controls.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

/** Übersicht: eine Kachel pro Raum und „Heute geheizt“. */
class HeatingOverview extends StoreElement {
  render() {
    const rooms = this.store.data?.rooms ?? [];
    return html`<div class="tiles">${rooms.map((r) => this.tile(r))}</div>${this.heatToday(rooms)}`;
  }

  private tile(r: Room) {
    const target = this.store.target(r);
    const current = has(r.current_temperature) ? num(r.current_temperature) : "–";
    const label = `${r.name}: ${current} Grad, Soll ${has(target) ? num(target) : "–"}, ${STATUS[roomKind(r, target)].label}`;
    return html`<button class="tile" aria-label=${label} @click=${() => this.store.openRoom(r.id)}>
      <span class="th"><span class="tn">${r.name}</span>${status(r, target)}</span>
      <span class="tv"><span class="ti">${current}°</span><span class="ts">Soll <b>${deg(target)}</b></span></span>
      ${has(r.valve)
        ? html`<span class="vr"><span class="vb"><span style="width:${clamp(r.valve, 0, 100)}%"></span></span><span class="vl">Ventil ${num(clamp(r.valve, 0, 100), 0)} %</span></span>`
        : nothing}
      <span class="tf">${stageChip(r)}<span class="tn2">${this.next(r)}</span></span>
      <span class="tb">${this.badges(r)}</span>
    </button>`;
  }

  private next(r: Room): string {
    if (!r.next_change) return "";
    const when = fmtWhen(r.next_change);
    return `${r.next_stage ? STAGE_LABEL[r.next_stage] : ""} ${/^\d/.test(when) ? "ab " : ""}${when}`;
  }

  private badges(r: Room) {
    const badge = (text: string, color: string) => html`<span class="bd" style="background:${tint(color)};color:${color}">${text}</span>`;
    return [
      r.manual ? badge(`Manuell ${deg(r.manual.target)}`, "#6A4BC4") : nothing,
      r.paused
        ? badge(`Pause seit ${minutesSince(r.window_open_since)} min`, "#5E6470")
        : r.window_alert ? badge("Fenster schließen", "#C25A12") : nothing,
      r.humidity_alert ? badge("Feuchte hoch – lüften", "#2D6BDA") : nothing,
      r.underheat ? badge(`Seit ${fmtMinutes(minutesSince(r.underheat_since))} unter Soll`, "#B23A0A") : nothing,
      r.problem ? r.problems.map((p) => badge(problemLabel(r, p), "#D93F3F")) : nothing,
    ];
  }

  /** Ventilöffnung × Zeit, als Stunden „voll offen“. */
  private heatToday(all: Room[]) {
    const rooms = all.filter((r) => has(r.valve_hours_today));
    if (!rooms.length) return nothing;
    const max = Math.max(0.5, ...rooms.map((r) => r.valve_hours_today ?? 0));
    return html`<section class="card heat">
      <div class="hh"><h2>Heute geheizt</h2><span class="muted small">umgerechnet auf voll offenes Ventil – zum Vergleichen, keine Energiemessung</span></div>
      ${rooms.map((r) => {
        const hours = r.valve_hours_today ?? 0;
        const detail = (r.heating_hours_today ?? 0) > 0
          ? `${num(r.heating_hours_today ?? 0)} h offen${has(r.valve_avg_today) ? ` · Ø ${r.valve_avg_today} %` : ""}`
          : "nicht geheizt";
        return html`<button class="hrow" aria-label="${r.name}: ${num(hours)} Stunden voll offen, ${detail}" @click=${() => this.store.openRoom(r.id)}>
          <span class="hn">${r.name}</span>
          <span class="hb"><span style="width:${Math.round((100 * hours) / max)}%"></span></span>
          <span class="hv"><b>${num(hours)} h</b><span class="muted small">${detail}</span></span>
        </button>`;
      })}
    </section>`;
  }

  static styles = [
    baseStyles,
    css`
      .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; }
      .tile {
        display: flex; flex-direction: column; gap: 10px; text-align: left; padding: 18px; min-height: 190px; border-radius: 16px;
        border: 1px solid var(--divider-color, #e6e8ec); background: var(--card-background-color, #fff); transition: border-color 0.15s, box-shadow 0.15s;
      }
      .tile:hover { border-color: var(--primary-color, #03a9f4); box-shadow: 0 2px 10px rgba(0, 0, 0, 0.06); }
      .th, .tf { display: flex; justify-content: space-between; align-items: center; gap: 8px; width: 100%; }
      .tn { font-size: 16px; font-weight: 600; }
      .tv { display: flex; align-items: baseline; gap: 10px; }
      .ti { font-size: 44px; font-weight: 600; letter-spacing: -0.02em; line-height: 1; font-variant-numeric: tabular-nums; }
      .ts { font-size: 14px; color: var(--secondary-text-color); white-space: nowrap; }
      .ts b { color: var(--primary-text-color); }
      .vr { display: flex; align-items: center; gap: 10px; width: 100%; }
      .vb { display: block; flex: 1; height: 6px; border-radius: 3px; background: var(--divider-color, #eef0f3); overflow: hidden; }
      .vb span { display: block; height: 6px; background: #3d7bea; }
      .vl { font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; }
      .tf { font-size: 13px; color: var(--secondary-text-color); }
      .tn2 { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .tb { display: flex; flex-wrap: wrap; gap: 6px; min-height: 22px; }
      .sc { font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; white-space: nowrap; }
      .bd { font-size: 12px; padding: 3px 9px; border-radius: 999px; }
      .heat { margin-top: 16px; padding: 16px 20px; }
      .hh { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-bottom: 6px; }
      .hh h2 { margin: 0; font-size: 16px; font-weight: 600; }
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
      @media (prefers-reduced-motion: reduce) { .tile { transition: none; } }
      @container (max-width: 640px) {
        .tiles { grid-template-columns: 1fr; }
        .tile { min-height: 0; }
        .hrow { grid-template-columns: 1fr auto; grid-template-areas: "n v" "b b"; gap: 6px 10px; padding: 8px 4px; }
        .hn { grid-area: n; }
        .hv { grid-area: v; }
        .hb { grid-area: b; }
        .hv b { min-width: 0; }
      }
    `,
  ];
}

define("heating-manager-overview", HeatingOverview);
