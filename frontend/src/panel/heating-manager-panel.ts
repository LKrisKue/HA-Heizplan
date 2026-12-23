import { css, html, LitElement, nothing } from "lit";
import { property } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { has, num } from "../shared/format.ts";
import { HeatingSubscription } from "../shared/subscription.ts";
import type { HeatingData, HomeAssistant } from "../shared/types.ts";
import { icon } from "./controls.ts";
import "./overview.ts";
import "./room-view.ts";
import "./settings.ts";
import { HeatingStore, type View } from "./store.ts";
import { baseStyles } from "./styles.ts";

/** Menüpunkt „Heizung“: Kopfzeile und die drei Bereiche Übersicht, Raumseite, Einstellungen. */
export class HeatingManagerPanel extends LitElement {
  @property({ type: Boolean }) narrow = false;

  private store = new HeatingStore();
  private subscription = new HeatingSubscription(
    this,
    (data) => this.receive(data),
    (message) => this.store.fail(message)
  );

  @property({ attribute: false })
  set hass(hass: HomeAssistant) {
    this.store.hass = hass;
    this.subscription.setHass(hass);
  }

  get hass(): HomeAssistant | undefined {
    return this.store.hass;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.store.attach(this);
    this.applyHash();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.store.detach(this);
  }

  private receive(data: HeatingData): void {
    const first = !this.store.data;
    this.store.receive(data);
    if (first) this.applyHash();
  }

  /** Sprung aus der Dashboard-Karte: /heizung#room=<ID oder Kennung>. */
  private applyHash(): void {
    const match = /room=([^&]+)/.exec(location.hash);
    if (!match || !this.store.data) return;
    const key = decodeURIComponent(match[1]);
    history.replaceState(history.state, "", location.pathname + location.search);
    const room = this.store.data.rooms.find((r) => r.id === key || r.slug === key);
    if (room) this.store.openRoom(room.id);
  }

  render() {
    const { store } = this;
    const { data, error, toast } = store;
    const vacation = data?.vacation;
    return html`<header class="top">
        <span class="menu"><ha-menu-button .hass=${this.hass} .narrow=${this.narrow}></ha-menu-button></span>
        <h1 class="title">Heizung</h1>
        <nav class="segnav" aria-label="Bereiche">
          ${this.navButton("overview", "Übersicht")}${store.admin ? this.navButton("settings", "Einstellungen") : nothing}
        </nav>
        <div class="info">${data ? this.info(data) : nothing}</div>
      </header>
      <main>
        ${!data
          ? html`<div class="empty">${error || "Lade …"}</div>`
          : html`${error ? html`<div class="err" role="alert">${icon("alert-circle-outline")}${error}</div>` : nothing}
            ${vacation?.active
              ? html`<div class="vacbar">Urlaub ist an – alle Räume heizen auf ${num(vacation.temperature ?? 16)} °C, bis du ihn ausschaltest.</div>`
              : nothing}
            ${this.body(data)}`}
      </main>
      <div class="toast ${classMap({ show: toast.show })}" role="status" aria-live="polite">${toast.text}</div>`;
  }

  private navButton(view: View, label: string) {
    const on = (this.store.view === "settings") === (view === "settings");
    return html`<button class=${classMap({ on })} aria-current=${on ? "page" : "false"} @click=${() => this.store.openView(view)}>${label}</button>`;
  }

  /** Kopfzeile: Außenwerte, wer zu Hause ist, nächster Feiertag, Urlaub. */
  private info(d: HeatingData) {
    const { temperature, humidity } = d.outdoor;
    const home = d.presence.filter((p) => p.home).map((p) => p.name);
    const vacation = d.vacation.active;
    const holiday = () => new Date(d.holiday_next ?? "").toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
    return html`${has(temperature) ? html`<span>Außen <b>${num(temperature)} °C</b>${has(humidity) ? ` · ${num(humidity, 0)} %` : ""}</span>` : nothing}
      ${d.presence.length ? html`<span>${home.length ? `${home.join(" & ")} zu Hause` : "Niemand zu Hause"}</span>` : nothing}
      ${d.holiday_today ? html`<span>Heute Feiertag</span>` : d.holiday_next ? html`<span>Feiertag ${holiday()}</span>` : nothing}
      ${d.school_today ? html`<span>Schulferien</span>` : nothing}
      <button class="vac ${classMap({ on: vacation })}" aria-pressed=${vacation ? "true" : "false"} @click=${() => this.toggleVacation(d)}>${vacation ? "Urlaub an" : "Urlaub"}</button>`;
  }

  private toggleVacation({ vacation }: HeatingData): void {
    const active = !vacation.active;
    const toast = active ? `Urlaub an – alle Räume ${num(vacation.temperature ?? 16)} °C` : "Urlaub aus";
    void this.store.send({ type: "heating_manager/set_vacation", active }, toast);
  }

  private body(d: HeatingData) {
    const { store } = this;
    if (store.view === "settings") return html`<heating-manager-settings .store=${store}></heating-manager-settings>`;
    if (!d.rooms.length) {
      return html`<div class="card empty">
        <ha-icon class="large" icon="mdi:radiator"></ha-icon>
        <p>Noch kein Raum eingerichtet.</p>
        ${store.admin ? html`<button class="btn primary" @click=${() => store.openAddRoom()}>Ersten Raum hinzufügen</button>` : nothing}
      </div>`;
    }
    return store.view === "room"
      ? html`<heating-manager-room-view .store=${store}></heating-manager-room-view>`
      : html`<heating-manager-overview .store=${store}></heating-manager-overview>`;
  }

  static styles = [
    baseStyles,
    css`
      :host {
        min-height: 100vh; background: var(--primary-background-color, #f4f5f7); color: var(--primary-text-color, #1e2228);
        font-family: var(--ha-font-family-body, Inter, Roboto, system-ui, sans-serif); container-type: inline-size;
      }
      .top { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; padding: 12px 24px; background: var(--card-background-color, #fff); border-bottom: 1px solid var(--divider-color, #e6e8ec); position: sticky; top: 0; z-index: 2; }
      .menu:has(:not(:defined)) { display: none; }
      .title { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.01em; }
      .segnav { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--secondary-background-color, #e9ebef); }
      .segnav button { min-height: 38px; padding: 0 16px; border: none; border-radius: 9px; background: transparent; color: var(--secondary-text-color); font-weight: 600; }
      .segnav button.on { background: var(--card-background-color, #fff); color: var(--primary-text-color); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12); }
      .info { margin-left: auto; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; font-size: 14px; color: var(--secondary-text-color); }
      .info b { color: var(--primary-text-color); }
      .vac { min-height: 38px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; }
      .vac.on { background: #2f9e6e; border-color: #2f9e6e; color: #fff; }
      .vacbar { margin-bottom: 16px; padding: 12px 16px; border-radius: 12px; background: color-mix(in srgb, #2f9e6e 14%, var(--card-background-color, #fff)); color: color-mix(in srgb, #1f7a55 70%, var(--primary-text-color)); font-weight: 500; }
      .err { display: flex; gap: 8px; align-items: center; padding: 12px 16px; border-radius: 12px; margin-bottom: 16px; background: color-mix(in srgb, #d93f3f 14%, var(--card-background-color, #fff)); color: var(--error-color, #d93f3f); }
      .large { --mdc-icon-size: 40px; color: var(--secondary-text-color); }
      main { max-width: 1200px; margin: 0 auto; padding: 20px 24px 64px; box-sizing: border-box; }
      .toast {
        position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 20px); opacity: 0; pointer-events: none; background: #1e2228; color: #fff;
        padding: 12px 18px; border-radius: 12px; font-size: 14px; transition: opacity 0.2s, transform 0.2s; z-index: 5;
      }
      .toast.show { opacity: 1; transform: translate(-50%, 0); }
      @media (prefers-reduced-motion: reduce) { .toast { transition: none; } }
      @container (max-width: 640px) {
        .top { padding: 10px 12px; }
        main { padding: 14px 12px 48px; }
        .title { font-size: 20px; }
        .segnav { order: 3; width: 100%; }
        .segnav button { flex: 1; }
        .info { order: 4; margin-left: 0; width: 100%; font-size: 13px; gap: 6px 12px; }
      }
    `,
  ];
}
