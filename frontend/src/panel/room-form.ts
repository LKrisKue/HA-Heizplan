import { html, nothing, type PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import { define } from "../shared/define.ts";
import type { RoomConfig, Subentry } from "../shared/types.ts";
import { pill, select, switchButton } from "./controls.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles, formStyles } from "./styles.ts";

const initial = (d: Partial<RoomConfig> = {}): RoomConfig => ({
  name: d.name ?? "",
  slug: d.slug ?? "",
  climate_entity: d.climate_entity ?? "",
  window_entities: [...(d.window_entities ?? [])],
  temperature_entity: d.temperature_entity ?? "",
  humidity_entity: d.humidity_entity ?? "",
  offset_entity: d.offset_entity ?? "",
  school_holidays_weekend: !!d.school_holidays_weekend,
});

/** Geräte eines Raums ändern oder – ohne `room` – einen Raum anlegen. */
class HeatingRoomForm extends StoreElement {
  @property({ attribute: false }) room?: Subentry<RoomConfig>;
  @state() private form = initial();
  @state() private dirty = false;

  protected willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("room") && (!this.hasUpdated || changed.get("room")?.id !== this.room?.id)) this.reset();
  }

  private reset(): void {
    this.form = initial(this.room?.data);
    this.dirty = false;
  }

  private change(patch: Partial<RoomConfig>): void {
    this.form = { ...this.form, ...patch };
    this.dirty = true;
  }

  render() {
    const c = this.store.cfg?.candidates;
    if (!c) return nothing;
    const f = this.form;
    const room = this.room;
    const area = c.climate.find((x) => x.entity_id === f.climate_entity)?.area_id;
    // Fensterkontakte aus dem Bereich des Thermostats zuerst
    const windows = [...c.window].sort((a, b) => Number(b.area_id === area) - Number(a.area_id === area));
    const text = (key: "name" | "slug", placeholder: string) =>
      html`<input .value=${f[key]} placeholder=${placeholder} @input=${(e: Event) => this.change({ [key]: (e.target as HTMLInputElement).value })}>`;
    return html`${room ? nothing : html`<h2>Raum hinzufügen</h2>`}
      <div class="form">
        <label>Thermostat${select(c.climate, f.climate_entity, (v) => this.pickClimate(v), { empty: "– auswählen –" })}</label>
        <label>Name${text("name", c.suggest[f.climate_entity]?.name || "z. B. Wohnzimmer")}</label>
        ${room
          ? html`<div class="muted small">Kennung <code>${f.slug}</code> → <code>sensor.heating_manager_${f.slug}_stage</code></div>`
          : html`<label>Kennung für Entity-IDs (englisch)${text("slug", "z. B. living_room")}</label>`}
        <div class="lbl">Fensterkontakte</div>
        <div class="wrap">
          ${windows.length
            ? windows.map((w) => pill(f.window_entities.includes(w.entity_id), w.area ? `${w.name} · ${w.area}` : w.name, () => this.toggleWindow(w.entity_id)))
            : html`<span class="muted small">Keine Fensterkontakte gefunden</span>`}
        </div>
        <label>Temperaturfühler (Anzeige)${select(c.temperature, f.temperature_entity, (v) => this.change({ temperature_entity: v }))}</label>
        <label>Feuchtefühler (Anzeige)${select(c.humidity, f.humidity_entity, (v) => this.change({ humidity_entity: v }))}</label>
        <label>Offset-Entität${select(c.number, f.offset_entity, (v) => this.change({ offset_entity: v }), { empty: "automatisch am Thermostat" })}</label>
        <div class="row">
          <div><div>Schulferien = Wochenende</div><div class="muted small">Mo–Fr in den Ferien gilt der Samstagsplan</div></div>
          ${switchButton(f.school_holidays_weekend, "Schulferien wie Wochenende", () => this.change({ school_holidays_weekend: !f.school_holidays_weekend }))}
        </div>
        <div class="actions">
          ${room
            ? html`<button class="btn danger" @click=${() => this.deleteRoom(room)}>Raum entfernen</button><span class="grow"></span>`
            : html`<button class="btn" @click=${this.cancel}>Abbrechen</button>`}
          <button class="btn primary" ?disabled=${!!room && !this.dirty} @click=${this.save}>${room ? "Änderungen speichern" : "Raum anlegen"}</button>
        </div>
        ${room ? html`<div class="muted small">Beim Speichern lädt die Heizung kurz neu.</div>` : nothing}
      </div>`;
  }

  /** Beim Wählen des Thermostats leere Felder mit Vorschlägen aus demselben Bereich füllen. */
  private pickClimate(climate: string): void {
    const f = this.form;
    const s = this.store.cfg?.candidates.suggest[climate] ?? {};
    this.change({
      climate_entity: climate,
      window_entities: !this.room || !f.window_entities.length ? [...(s.window_entities ?? [])] : f.window_entities,
      temperature_entity: f.temperature_entity || s.temperature_entity || "",
      humidity_entity: f.humidity_entity || s.humidity_entity || "",
      name: f.name || s.name || "",
    });
  }

  private toggleWindow(id: string): void {
    const list = this.form.window_entities;
    this.change({ window_entities: list.includes(id) ? list.filter((w) => w !== id) : [...list, id] });
  }

  private cancel(): void {
    this.store.addingRoom = false;
    this.store.notify();
  }

  private async save(): Promise<void> {
    const room = this.room;
    const result = await this.store.configure(
      { type: "heating_manager/subentry_save", subentry_type: "room", ...(room ? { subentry_id: room.id } : {}), data: this.form },
      room ? "Raum gespeichert" : "Raum angelegt"
    );
    if (!result) return;
    if (room) {
      await this.updateComplete; // neue Werte aus der Einrichtung übernehmen
      this.reset();
    } else if (result.subentry_id) {
      this.store.addingRoom = false;
      this.store.openNewRoom(result.subentry_id);
    }
  }

  private async deleteRoom(room: Subentry<RoomConfig>): Promise<void> {
    const text = `Raum „${room.title}“ entfernen? Wochenplan und Einstellungen dieses Raums gehen verloren. Das Thermostat behält seinen letzten Wert.`;
    if (!confirm(text)) return;
    if (await this.store.configure({ type: "heating_manager/subentry_delete", subentry_id: room.id }, "Raum entfernt")) this.store.openView("overview");
  }

  static styles = [baseStyles, formStyles];
}

define("heating-manager-room-form", HeatingRoomForm);
