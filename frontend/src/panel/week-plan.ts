import { css, html, nothing } from "lit";
import { classMap } from "lit/directives/class-map.js";
import { define } from "../shared/define.ts";
import { DAY_LONG, DAY_SHORT, DAYS, deg, STAGE_LABEL, STAGES } from "../shared/format.ts";
import type { Block, Day, Room, Stage } from "../shared/types.ts";
import { icon, pill, STAGE_COLOR } from "./controls.ts";
import {
  blockEnd, cloneBlocks, fromMin, groupName, groupOf, moveStart, sameBlocks, SNAP, sortBlocks, splitLongest, todayKey, toMin, WEEKDAYS, WEEKEND,
  type DayLinks,
} from "./program.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

const pct = (minutes: number): number => minutes / 14.4;

/** Wochenplan: 7 Balken und darunter der Editor für den gewählten Tag. */
class HeatingWeekPlan extends StoreElement {
  private get day(): Day {
    return this.store.day ?? todayKey();
  }

  render() {
    const r = this.store.room;
    if (!r) return nothing;
    const links = this.store.linksFor(r);
    return html`<div class="week">
        ${DAYS.map((d) => this.dayBar(r, d, links))}
        <div class="scale"><span></span><span class="ticks"><i style="left:0">0</i><i style="left:25%">6</i><i style="left:50%">12</i><i style="left:75%">18</i><i style="left:100%">24 Uhr</i></span></div>
      </div>
      <div class="legend">
        ${STAGES.map((s) => html`<span><span class="dot sq" style="background:${STAGE_COLOR[s]}"></span>${STAGE_LABEL[s]} ${deg(r.temps[s])}</span>`)}
        <span class="muted">Feiertage wie Sonntag${r.school_weekend ? " · Ferien wie Samstag" : ""}</span>
      </div>
      ${this.store.admin ? this.editor(r, links) : nothing}`;
  }

  private dayBar(r: Room, d: Day, links: DayLinks) {
    const inGroup = groupOf(this.day, links).includes(d);
    const blocks = (inGroup && this.store.draft) || r.program[d];
    const now = new Date();
    const today = d === todayKey();
    return html`<button class="day ${classMap({ sel: d === this.day, grp: inGroup && d !== this.day, today })}" aria-label="${DAY_LONG[d]} bearbeiten"
      @click=${() => {
        this.store.day = d;
        this.setDraft(undefined);
      }}>
      <span class="dl">${DAY_SHORT[d]}</span><span class="dbar">${blocks.map((b, i) => {
        const start = toMin(b.start);
        const end = blockEnd(blocks, i);
        return html`<span class="seg" title="${b.start}–${end === 1440 ? "24:00" : fromMin(end)} ${STAGE_LABEL[b.stage]}"
          style="left:${pct(start)}%;width:${pct(end - start)}%;background:${STAGE_COLOR[b.stage]}"></span>`;
      })}${today ? html`<span class="now" style="left:${pct(now.getHours() * 60 + now.getMinutes())}%"></span>` : nothing}</span>
    </button>`;
  }

  private editor(r: Room, links: DayLinks) {
    const { draft, copyRooms } = this.store;
    const blocks = draft ?? r.program[this.day];
    const others = this.store.data?.rooms.filter((x) => x.id !== r.id) ?? [];
    const linkButton = (key: keyof DayLinks, label: string) =>
      html`<button class="tg ${classMap({ on: links[key] })}" aria-pressed=${links[key] ? "true" : "false"} @click=${() => this.toggleLink(r, key)}>${label}</button>`;
    return html`<div class="editor">
      <div class="et"><b>${groupName(groupOf(this.day, links))} bearbeiten</b><span class="muted small">${draft ? "nicht gespeichert" : "Übergänge ziehen"}</span></div>
      ${this.bigBar(blocks)} ${blocks.map((b, i) => this.blockRow(blocks, b, i))}
      <button class="add" @click=${() => this.setDraft(splitLongest(blocks))}>${icon("plus")}Zeitblock</button>
      <div class="links">
        ${linkButton("wd", "Mo–Fr gleich")} ${linkButton("we", "Sa–So gleich")}
        <span class="grow"></span>
        <button class="btn" ?disabled=${!draft} @click=${() => this.setDraft(undefined)}>Verwerfen</button>
        <button class="btn primary" ?disabled=${!draft} @click=${() => this.save(r)}>Speichern</button>
      </div>
      ${others.length
        ? html`<details class="copyr">
            <summary>Wochenplan auf andere Räume übertragen</summary>
            <div class="wrap">
              ${others.map((x) => pill(copyRooms.has(x.id), x.name, () => {
                if (!copyRooms.delete(x.id)) copyRooms.add(x.id);
                this.store.notify();
              }))}<button class="btn sm" ?disabled=${!copyRooms.size} @click=${() => this.copy(r, others)}>Übertragen</button>
            </div>
          </details>`
        : nothing}
    </div>`;
  }

  /** Große Leiste mit ziehbaren Übergängen. */
  private bigBar(blocks: Block[]) {
    return html`<div class="bigbar">
      ${blocks.map((b, i) => {
        const start = toMin(b.start);
        const width = blockEnd(blocks, i) - start;
        const edge = { first: i === 0, last: i === blocks.length - 1 };
        return html`<span class="bseg ${classMap(edge)}" style="left:${pct(start)}%;width:${pct(width)}%;background:${STAGE_COLOR[b.stage]}"><span>${width >= 150 ? `${STAGE_LABEL[b.stage]} ${b.start}` : ""}</span></span>`;
      })}
      ${blocks.map((b, i) => i === 0 ? nothing : html`<button class="hdl" style="left:${pct(toMin(b.start))}%" aria-label="Wechsel ${b.start} verschieben (Pfeiltasten: 15 Minuten)"
        @pointerdown=${(e: PointerEvent) => this.drag(e, i)} @keydown=${(e: KeyboardEvent) => this.nudge(e, blocks, i)}><span>${b.start}</span></button>`)}
    </div>`;
  }

  private blockRow(blocks: Block[], b: Block, i: number) {
    const change = (patch: Partial<Block>) => this.setDraft(blocks.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    return html`<div class="brow">
      ${i === 0
        ? html`<span class="time t0">00:00</span>`
        : html`<input type="time" class="time" step="900" aria-label="Beginn" .value=${b.start} @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            if (input.value) change({ start: input.value });
          }} @blur=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            if (!input.value) input.value = b.start; // geleert: alter Beginn gilt weiter
          }}>`}
      <span class="sgroup">${STAGES.map((s: Stage) => html`<button class="sbtn ${classMap({ on: b.stage === s })}" style="--c:${STAGE_COLOR[s]}" aria-pressed=${b.stage === s ? "true" : "false"}
        @click=${() => change({ stage: s })}>${STAGE_LABEL[s]}</button>`)}</span>
      ${i === 0
        ? html`<span class="ib"></span>`
        : html`<button class="icon" aria-label="Zeitblock löschen" @click=${() => this.setDraft(blocks.filter((_, k) => k !== i))}>${icon("close")}</button>`}
    </div>`;
  }

  // ---------------------------------------------------------------- Bedienung

  private setDraft(draft: Block[] | undefined): void {
    this.store.draft = draft;
    this.store.notify();
  }

  private move(i: number, minute: number): void {
    const current = this.store.draft ?? this.store.room?.program[this.day];
    if (!current?.[i]) return;
    const moved = moveStart(current, i, minute);
    if (moved[i].start !== current[i].start) this.setDraft(moved);
  }

  private drag(e: PointerEvent, i: number): void {
    const handle = e.currentTarget as HTMLElement;
    const rect = handle.parentElement!.getBoundingClientRect();
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
    const stop = new AbortController();
    const { signal } = stop;
    handle.addEventListener("pointermove", (ev) => this.move(i, ((ev.clientX - rect.left) / rect.width) * 1440), { signal });
    handle.addEventListener("pointerup", () => stop.abort(), { signal });
    handle.addEventListener("pointercancel", () => stop.abort(), { signal });
  }

  private nudge(e: KeyboardEvent, blocks: Block[], i: number): void {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    this.move(i, toMin(blocks[i].start) + (e.key === "ArrowRight" ? SNAP : -SNAP));
  }

  private async save(r: Room): Promise<void> {
    const draft = this.store.draft;
    if (!draft) return;
    const blocks = sortBlocks(draft);
    const program = { ...r.program };
    groupOf(this.day, this.store.linksFor(r)).forEach((d) => (program[d] = cloneBlocks(blocks)));
    const ok = await this.store.send({ type: "heating_manager/set_program", room_id: r.id, program }, "Wochenplan gespeichert");
    // Fehlgeschlagen oder inzwischen weiter bearbeitet: Entwurf behalten
    if (ok && this.store.draft === draft) this.setDraft(undefined);
  }

  /** „Mo–Fr gleich“ / „Sa–So gleich“ umschalten; beim Einschalten gilt der gewählte Tag für alle. */
  private toggleLink(r: Room, key: keyof DayLinks): void {
    const links = this.store.linksFor(r);
    if (links[key]) {
      links[key] = false;
      return this.store.notify();
    }
    const group = key === "wd" ? WEEKDAYS : WEEKEND;
    const day = this.store.day && group.includes(this.store.day) ? this.store.day : group[0];
    const source = (this.day === day && this.store.draft) || r.program[day];
    const differs = group.some((d) => !sameBlocks(r.program[d], source));
    if (differs && !confirm(`Plan von ${DAY_LONG[day]} für ${groupName(group)} übernehmen?`)) return;
    links[key] = true;
    this.store.day = day;
    this.setDraft(differs ? cloneBlocks(source) : undefined);
    if (differs) void this.save(r);
  }

  private async copy(r: Room, others: Room[]): Promise<void> {
    const targets = others.filter((x) => this.store.copyRooms.has(x.id));
    if (!confirm(`Wochenplan von ${r.name} für ${targets.map((x) => x.name).join(", ")} übernehmen? Deren bisherige Pläne werden ersetzt.`)) return;
    const ok = await this.store.send(
      { type: "heating_manager/copy_program", source_room_id: r.id, target_room_ids: targets.map((x) => x.id) },
      "Wochenplan übertragen"
    );
    if (!ok) return;
    targets.forEach((x) => this.store.forgetLinks(x.id));
    this.store.copyRooms.clear();
    this.store.notify();
  }

  static styles = [
    baseStyles,
    css`
      .week { display: flex; flex-direction: column; gap: 4px; }
      .day { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 3px 6px; border: none; border-radius: 8px; background: transparent; text-align: left; }
      .day:hover { background: var(--secondary-background-color); }
      .day.sel { background: color-mix(in srgb, var(--primary-color) 14%, transparent); }
      .day.grp { background: color-mix(in srgb, var(--primary-color) 6%, transparent); }
      .dl { width: 26px; font-size: 13px; font-weight: 600; color: var(--secondary-text-color); }
      .day.today .dl { color: var(--primary-color); }
      .dbar { position: relative; flex: 1; height: 22px; border-radius: 6px; overflow: hidden; background: var(--divider-color, #eceef1); }
      .seg { position: absolute; top: 0; bottom: 0; }
      .now { position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--primary-text-color); }
      .scale { display: flex; gap: 10px; padding: 0 6px; }
      .scale > span:first-child { width: 26px; }
      .ticks { position: relative; flex: 1; height: 14px; }
      .ticks i { position: absolute; transform: translateX(-50%); font-style: normal; font-size: 11px; color: var(--secondary-text-color); }
      .ticks i:first-child { transform: none; }
      .ticks i:last-child { transform: translateX(-100%); }
      .legend { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-top: 10px; font-size: 13px; }
      .legend span { display: inline-flex; align-items: center; gap: 6px; }
      .dot.sq { width: 10px; height: 10px; border-radius: 3px; }
      .editor { margin-top: 16px; padding: 16px; border-radius: 14px; background: var(--secondary-background-color, #f6f7f9); display: flex; flex-direction: column; gap: 8px; }
      .et { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; flex-wrap: wrap; }
      .bigbar { position: relative; height: 44px; border-radius: 10px; margin: 6px 0 18px; background: var(--divider-color, #e6e8ec); touch-action: none; }
      .bseg { position: absolute; top: 0; bottom: 0; display: flex; align-items: center; overflow: hidden; color: #fff; font-size: 12px; font-weight: 600; white-space: nowrap; }
      .bseg span { padding-left: 8px; }
      .bseg.first { border-top-left-radius: 10px; border-bottom-left-radius: 10px; }
      .bseg.last { border-top-right-radius: 10px; border-bottom-right-radius: 10px; }
      .hdl { position: absolute; top: -6px; bottom: -6px; width: 28px; margin-left: -14px; border: none; background: transparent; cursor: ew-resize; touch-action: none; padding: 0; }
      .hdl::before { content: ""; position: absolute; left: 12px; top: 2px; bottom: 2px; width: 4px; border-radius: 2px; background: var(--card-background-color, #fff); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25); }
      .hdl span { position: absolute; top: calc(100% + 1px); left: 50%; transform: translateX(-50%); font-size: 11px; color: var(--secondary-text-color); white-space: nowrap; }
      .brow { display: flex; align-items: center; gap: 8px; }
      .t0 { display: inline-block; text-align: center; color: var(--secondary-text-color); }
      .sgroup { display: flex; gap: 4px; flex: 1; min-width: 0; }
      .sbtn { flex: 1; min-height: 40px; padding: 0 4px; border-radius: 10px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 13.5px; min-width: 0; }
      .sbtn.on { background: var(--c); border-color: var(--c); color: #fff; font-weight: 600; }
      .ib { width: 40px; flex: none; }
      .links { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 4px; }
      .tg { min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 14px; }
      .tg.on { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
      .copyr { margin-top: 6px; font-size: 14px; }
      .copyr summary { cursor: pointer; color: var(--primary-color); font-weight: 600; padding: 6px 0; }
    `,
  ];
}

define("heating-manager-week-plan", HeatingWeekPlan);
