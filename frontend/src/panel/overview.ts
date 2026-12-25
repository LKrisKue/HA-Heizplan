import { css, html, nothing } from "lit";
import { define } from "../shared/define.ts";
import { clamp, deg, fmtMinutes, fmtWhen, has, minutesSince, num, STAGE_LABEL, tint } from "../shared/format.ts";
import { roomKind, STATUS } from "../shared/room.ts";
import type { Room } from "../shared/types.ts";
import { problemLabel, stageChip, status } from "./controls.ts";
import "./heat-history.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

/** Übersicht: eine Kachel pro Raum und „Heute geheizt“. */
class HeatingOverview extends StoreElement {
  render() {
    const rooms = this.store.data?.rooms ?? [];
    return html`<div class="tiles">${rooms.map((r) => this.tile(r))}</div><heating-manager-heat-history .store=${this.store}></heating-manager-heat-history>`;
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
      r.mold_risk ? badge("Schimmelgefahr", "#B23A0A") : nothing,
      r.humidity_alert && !r.paused ? badge("Lüften lohnt sich", "#2D6BDA") : nothing,
      r.underheat ? badge(`Seit ${fmtMinutes(minutesSince(r.underheat_since))} unter Soll`, "#B23A0A") : nothing,
      r.problem ? r.problems.map((p) => badge(problemLabel(r, p), "#D93F3F")) : nothing,
    ];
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
      @media (prefers-reduced-motion: reduce) { .tile { transition: none; } }
      @container (max-width: 640px) {
        .tiles { grid-template-columns: 1fr; }
        .tile { min-height: 0; }
      }
    `,
  ];
}

define("heating-manager-overview", HeatingOverview);
