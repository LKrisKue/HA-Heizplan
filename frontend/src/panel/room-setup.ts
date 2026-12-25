import { css, html, nothing } from "lit";
import { define } from "../shared/define.ts";
import { clamp, fmtSeconds, has, num, STAGE_LABEL, STAGES } from "../shared/format.ts";
import type { Room } from "../shared/types.ts";
import { row, stepper, switchButton } from "./controls.ts";
import "./room-form.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles } from "./styles.ts";

/** Einrichtung eines Raums: Temperaturen und Zeiten, daneben die Geräte. */
class HeatingRoomSetup extends StoreElement {
  render() {
    const r = this.store.room;
    const cfg = this.store.cfg?.rooms.find((x) => x.id === r?.id);
    if (!r || !cfg) return html`<div class="empty">Lade Einrichtung …</div>`;
    const set = (patch: Record<string, unknown>) =>
      this.store.send({ type: "heating_manager/set_room", room_id: r.id, ...patch }, "Gespeichert");
    const p = r.preheat;
    return html`<div class="setup">
      <div>
        <h3>Temperaturen &amp; Zeiten</h3>
        ${STAGES.map((s) => stepper(STAGE_LABEL[s], num(r.temps[s]), "°C", (dir) => set({ temps: { [s]: clamp(r.temps[s] + 0.5 * dir, 5, 30) } })))}
        ${row("Vorheizen selbst lernen", switchButton(p.auto, "Vorheizen selbst lernen", () => set({ preheat_auto: !p.auto })), this.learned(r))}
        ${p.auto && p.learned
          ? nothing
          : stepper("Vorheizen", r.lead, "min", (dir) => set({ lead: clamp(r.lead + 5 * dir, 0, 180) }), p.auto ? "gilt, bis genug gemessen ist" : "wärmere Stufe so viel früher")}
        ${r.has_windows
          ? html`${stepper("Fenster offen bis Pause", fmtSeconds(r.window_open_delay), "", (dir) => {
              const step = r.window_open_delay + dir <= 60 ? 15 : 30;
              void set({ window_open_delay: clamp(r.window_open_delay + step * dir, 0, 900) });
            })}${stepper("Fenster zu bis Weiterheizen", fmtSeconds(r.window_close_delay), "", (dir) =>
              set({ window_close_delay: clamp(r.window_close_delay + 5 * dir, 0, 600) })
            )}`
          : nothing}
        ${r.offset_entity ? this.offset(r) : nothing}
      </div>
      <div><heating-manager-room-form .store=${this.store} .room=${cfg}></heating-manager-room-form></div>
    </div>`;
  }

  private learned(r: Room) {
    const p = r.preheat;
    if (!p.auto) return "misst, wie schnell der Raum warm wird";
    if (!r.temperature_entity) return "braucht einen Temperaturfühler im Raum";
    if (!p.learned) return `${Math.min(p.samples, p.needed)} von ${p.needed} Messungen – je Wechsel auf Komfort eine`;
    const reset = () => {
      if (confirm(`Gelernte Aufheizzeit für ${r.name} verwerfen und neu messen?`)) {
        void this.store.send({ type: "heating_manager/set_room", room_id: r.id, preheat_reset: true }, "Lernt neu");
      }
    };
    return html`gelernt: rund ${p.per_degree} min je Grad (${p.samples} Messungen), höchstens 2 h früher ·
      <button class="inline" @click=${reset}>neu lernen</button>`;
  }

  private offset(r: Room) {
    const offset = r.offset ?? 0;
    const hint = !r.remote_measurement
      ? "korrigiert die Messung am Thermostat"
      : offset !== 0
        ? html`<b class="alert">Bei Fernmessung verfälscht ein Offset ≠ 0 die Regelung</b>`
        : "Fernmessung an – bleibt bei 0";
    return stepper(
      "Offset am Thermostat",
      has(r.offset) ? `${r.offset > 0 ? "+" : ""}${num(r.offset)}` : "–",
      "K",
      (dir) => {
        const [min, max, step] = r.offset_limits ?? [-5, 5, 0.5];
        const value = Math.round(clamp(offset + step * dir, min, max) * 100) / 100;
        void this.store.send({ type: "heating_manager/set_offset", room_id: r.id, value }, "Gespeichert");
      },
      hint
    );
  }

  static styles = [
    baseStyles,
    css`
      .setup { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 20px; }
      h3 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
      .inline { border: none; background: none; padding: 0; color: var(--primary-color); font-weight: 600; }
      .alert { color: var(--error-color, #d93f3f); }
    `,
  ];
}

define("heating-manager-room-setup", HeatingRoomSetup);
