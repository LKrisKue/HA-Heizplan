import { css, html, LitElement, nothing } from "lit";
import { state } from "lit/decorators.js";
import { deg, errorText, has, NEUTRAL_COLOR, num, STAGE_LABEL, STAGES, VAC_COLOR } from "../shared/format.ts";
import { roomKind, roomTarget, STATUS, stepTarget } from "../shared/room.ts";
import { HeatingSubscription } from "../shared/subscription.ts";
import { TargetSender } from "../shared/target-sender.ts";
import type { HeatingData, HomeAssistant, Room, Stage, WsMessage } from "../shared/types.ts";
import type { CardConfig } from "./types.ts";

const STAGE_COLOR: Record<Stage, string> = {
  comfort: "var(--heating-manager-comfort, #E8701E)",
  eco: "var(--heating-manager-eco, #2F9E6E)",
};

/**
 * Dashboard-Karte im Stil des Menüpunkts „Heizung“.
 * Ohne Raum: Liste aller Räume, Antippen öffnet die Raumseite.
 * Mit Raum: ein Raum mit – / + und Schnellwahl bis zum nächsten Wechsel.
 *
 *   type: custom:heating-manager-card
 *   title: Heizung          # optional
 *   room: Wohnzimmer        # optional, Name, ID oder Kennung
 */
export class HeatingCard extends LitElement {
  @state() private config?: CardConfig;
  @state() private data?: HeatingData;
  @state() private error = "";
  private _hass?: HomeAssistant;

  private subscription = new HeatingSubscription(
    this,
    (data) => {
      this.data = data;
      this.error = "";
    },
    (message) => (this.error = message)
  );
  private targets = new TargetSender(
    (roomId, target) => this.send({ type: "heating_manager/set_manual", room_id: roomId, target }),
    () => this.requestUpdate()
  );

  setConfig(config: CardConfig): void {
    this.config = config ?? {};
  }

  // Bewusst nicht reaktiv: Home Assistant setzt hass bei jeder Zustandsänderung im Haus
  set hass(hass: HomeAssistant) {
    this._hass = hass;
    this.subscription.setHass(hass);
  }

  getCardSize(): number {
    return this.config?.room ? 4 : 5;
  }

  getGridOptions() {
    return { columns: 6, min_columns: 4 };
  }

  static getStubConfig() {
    return { title: "Heizung" };
  }

  static getConfigElement(): HTMLElement {
    return document.createElement("heating-manager-card-editor");
  }

  private async send(msg: WsMessage): Promise<void> {
    try {
      this.data = await this._hass?.callWS<HeatingData>(msg);
      this.error = "";
    } catch (e) {
      this.error = errorText(e, "Fehler");
    }
  }

  private open(r: Room): void {
    history.pushState(null, "", `/heizung#room=${encodeURIComponent(r.id)}`);
    window.dispatchEvent(new CustomEvent("location-changed"));
  }

  render() {
    if (!this.config) return nothing;
    const { config, data, error } = this;
    return html`<ha-card>
      ${config.room ? nothing : this.header(config.title, data)}
      ${data?.vacation.active ? html`<div class="vac">Urlaub – alle Räume ${num(data.vacation.temperature ?? 16)}°</div>` : nothing}
      ${error ? html`<div class="msg" role="alert">${error}</div>` : nothing}
      ${data ? (config.room ? this.single(data, config.room, config.title) : this.list(data)) : error ? nothing : html`<div class="msg">Lade …</div>`}
    </ha-card>`;
  }

  private header(title: string | undefined, data: HeatingData | undefined) {
    const heating = data?.rooms.filter((r) => ["heat", "hold"].includes(roomKind(r))).length ?? 0;
    const outdoor = data?.outdoor.temperature;
    return html`<div class="hd">
      ${title ? html`<h2>${title}</h2>` : html`<span></span>`}
      ${data ? html`<span class="sub">${heating} heizen${has(outdoor) ? ` · außen ${num(outdoor)} °C` : ""}</span>` : nothing}
    </div>`;
  }

  private status(r: Room) {
    const { color, label, short } = STATUS[roomKind(r, roomTarget(r, this.targets.get(r.id)))];
    return html`<span class="st"><span class="dot" style="background:${color}"></span>${short ?? label}</span>`;
  }

  private list(data: HeatingData) {
    if (!data.rooms.length) return html`<div class="msg">Noch kein Raum eingerichtet.</div>`;
    const note = (r: Room) => {
      if (r.paused) return "Fenster offen";
      if (r.manual) return `Von Hand ${deg(r.manual.target)}`;
      return has(r.target) ? `Soll ${deg(r.target)}` : "";
    };
    return html`<div class="list">${data.rooms.map((r) => html`<button class="row" aria-label="${r.name} öffnen" @click=${() => this.open(r)}>
      <span class="bar" style="background:${r.stage ? STAGE_COLOR[r.stage] : NEUTRAL_COLOR}"></span>
      <span class="nm"><span class="n">${r.name}</span><span class="nt">${note(r)}</span></span>
      <span class="ist">${deg(r.current_temperature)}</span>
      ${this.status(r)}
    </button>`)}</div>`;
  }

  private single(data: HeatingData, wanted: string, title?: string) {
    const r = data.rooms.find((x) => [x.id, x.name, x.slug].includes(wanted));
    if (!r) return html`<div class="msg">Raum „${wanted}“ nicht gefunden.</div>`;
    const pending = this.targets.get(r.id);
    const target = roomTarget(r, pending);
    const step = (dir: number) => this.targets.set(r.id, stepTarget(target, dir));
    const stage = r.reason === "vacation"
      ? html` · <span style="color:${VAC_COLOR}">Urlaub</span>`
      : r.stage ? html` · <span style="color:${STAGE_COLOR[r.stage]}">${STAGE_LABEL[r.stage]}</span>` : nothing;
    return html`<div class="one">
      <div class="oh"><button class="nmb" @click=${() => this.open(r)}>${title || r.name} ›</button>${this.status(r)}</div>
      <div class="ctl">
        <button class="pm" aria-label="Solltemperatur senken" @click=${() => step(-1)}>–</button>
        <div class="val">
          <div class="ist">${deg(r.current_temperature)}</div>
          <div class="soll">${has(pending) || r.manual ? "Manuell" : "Soll"} <b>${deg(target)}</b>${stage}</div>
        </div>
        <button class="pm" aria-label="Solltemperatur erhöhen" @click=${() => step(1)}>+</button>
      </div>
      ${r.manual
        ? html`<button class="reset" @click=${() => this.send({ type: "heating_manager/reset_manual", room_id: r.id })}>Zurück zum Plan (${deg(r.target)})</button>`
        : nothing}
      <div class="quick">${STAGES.map((s) => html`<button class="qs" style="--c:${STAGE_COLOR[s]}"
        @click=${() => this.send({ type: "heating_manager/set_manual", room_id: r.id, stage: s })}>${STAGE_LABEL[s]}</button>`)}</div>
    </div>`;
  }

  static styles = css`
    ha-card { padding: 16px; }
    button { font: inherit; color: inherit; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .hd { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 4px; }
    h2 { margin: 0; font-size: 17px; font-weight: 600; }
    .sub { font-size: 13px; color: var(--secondary-text-color); }
    .vac { margin: 6px 0; padding: 8px 12px; border-radius: 10px; font-size: 13px; background: color-mix(in srgb, #2f9e6e 14%, transparent); color: color-mix(in srgb, #1f7a55 65%, var(--primary-text-color)); }
    .msg { padding: 16px 0; color: var(--secondary-text-color); }
    .row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 6px 0; border: none; border-top: 1px solid var(--divider-color, #eef0f3); background: none; text-align: left; }
    .row:first-child { border-top: none; }
    .bar { width: 4px; height: 30px; border-radius: 2px; flex: none; }
    .nm { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .n { font-size: 15px; font-weight: 500; }
    .nt { font-size: 12px; color: var(--secondary-text-color); }
    .row .ist { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
    .st { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--secondary-text-color); white-space: nowrap; }
    .row .st { min-width: 84px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
    .one { display: flex; flex-direction: column; gap: 12px; }
    .oh { display: flex; justify-content: space-between; align-items: center; }
    .nmb { border: none; background: none; padding: 0; font-size: 16px; font-weight: 600; }
    .ctl { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .pm { width: 52px; height: 52px; border-radius: 50%; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-size: 24px; }
    .val { text-align: center; }
    .val .ist { font-size: 40px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; }
    .soll { font-size: 13px; color: var(--secondary-text-color); margin-top: 6px; }
    .soll b { color: var(--primary-text-color); }
    .reset { border: none; background: color-mix(in srgb, #7c5cd6 15%, transparent); color: color-mix(in srgb, #6a4bc4 65%, var(--primary-text-color)); border-radius: 10px; min-height: 38px; font-weight: 600; }
    .quick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .qs { min-height: 42px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; }
    .qs:hover { border-color: var(--c); color: var(--c); }
  `;
}
