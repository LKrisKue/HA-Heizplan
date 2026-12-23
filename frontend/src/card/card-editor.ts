import { html, LitElement, nothing } from "lit";
import { state } from "lit/decorators.js";
import type { HeatingData, HomeAssistant } from "../shared/types.ts";
import type { CardConfig } from "./types.ts";

const LABELS: Record<string, string> = { title: "Titel", room: "Raum" };
const HELPERS: Record<string, string> = {
  room: "Ohne Raum: Liste aller Räume. Mit Raum: – / + und Schnellwahl. Alles Weitere im Menüpunkt Heizung.",
};

const computeLabel = (s: { name: string }) => LABELS[s.name] ?? s.name;
const computeHelper = (s: { name: string }) => HELPERS[s.name] ?? "";

/** Einstellungen der Karte im Dashboard-Editor. */
export class HeatingCardEditor extends LitElement {
  @state() private config?: CardConfig;
  @state() private rooms: { value: string; label: string }[] = [];
  @state() private _hass?: HomeAssistant;

  setConfig(config: CardConfig): void {
    this.config = { ...config };
  }

  set hass(hass: HomeAssistant) {
    const first = !this._hass;
    this._hass = hass;
    if (first) void this.loadRooms(hass);
  }

  private async loadRooms(hass: HomeAssistant): Promise<void> {
    try {
      const data = await hass.callWS<HeatingData>({ type: "heating_manager/get" });
      this.rooms = data.rooms.map((r) => ({ value: r.name, label: r.name }));
    } catch {
      this.rooms = []; // Integration nicht geladen: nur „Alle Räume“ anbieten
    }
  }

  render() {
    if (!this.config || !this._hass) return nothing;
    const options = [{ value: "", label: "Alle Räume (Liste)" }, ...this.rooms];
    const schema = [
      { name: "title", selector: { text: {} } },
      { name: "room", selector: { select: { mode: "dropdown", options } } },
    ];
    return html`<ha-form .hass=${this._hass} .schema=${schema} .data=${{ room: "", ...this.config }}
      .computeLabel=${computeLabel} .computeHelper=${computeHelper} @value-changed=${this.changed}></ha-form>`;
  }

  private changed(e: CustomEvent<{ value: CardConfig }>): void {
    e.stopPropagation();
    const config: CardConfig = { ...this.config, ...e.detail.value };
    if (!config.room) delete config.room;
    if (!config.title) delete config.title;
    // Optionen früherer Versionen
    delete config.show_settings;
    delete config.show_vacation;
    this.config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }
}
