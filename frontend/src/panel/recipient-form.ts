import { html, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { define } from "../shared/define.ts";
import type { AlertType, RecipientConfig, Subentry } from "../shared/types.ts";
import { pill, select, switchButton } from "./controls.ts";
import { StoreElement } from "./store-element.ts";
import { baseStyles, formStyles } from "./styles.ts";

const ALERTS: [AlertType, string][] = [
  ["window", "Fenster offen"],
  ["humidity", "Luftfeuchte"],
  ["problem", "Störungen"],
  ["underheat", "Raum wird nicht warm"],
];

/** Empfänger ändern oder – ohne `recipient` – anlegen. Meldet „closed“, wenn fertig. */
class HeatingRecipientForm extends StoreElement {
  @property({ attribute: false }) recipient?: Subentry<RecipientConfig>;
  @state() private form!: RecipientConfig;

  protected willUpdate(): void {
    if (this.hasUpdated) return;
    const d = this.recipient?.data ?? {};
    this.form = {
      notify_action: d.notify_action ?? "",
      person_entity: d.person_entity ?? "",
      only_when_home: d.only_when_home !== false,
      alerts: d.alerts ?? ALERTS.map(([key]) => key),
    };
  }

  private change(patch: Partial<RecipientConfig>): void {
    this.form = { ...this.form, ...patch };
  }

  render() {
    const c = this.store.cfg?.candidates;
    if (!c) return nothing;
    const f = this.form;
    const rec = this.recipient;
    return html`<div class="form">
      <label>Handy / Benachrichtigung${select(c.notify, f.notify_action, (v) => this.change({ notify_action: v }), { empty: "– auswählen –" })}</label>
      <label>Person (für „nur wenn zu Hause“)${select(c.person, f.person_entity, (v) => this.change({ person_entity: v }))}</label>
      <div class="row"><span>Nur wenn diese Person zu Hause ist</span>${switchButton(f.only_when_home, "Nur wenn zu Hause", () => this.change({ only_when_home: !f.only_when_home }))}</div>
      <div class="row"><span>Hinweise</span><span class="wrap">${ALERTS.map(([key, label]) =>
        pill(f.alerts.includes(key), label, () =>
          this.change({ alerts: f.alerts.includes(key) ? f.alerts.filter((a) => a !== key) : [...f.alerts, key] })
        )
      )}</span></div>
      <div class="actions">
        ${rec ? html`<button class="btn danger" @click=${() => this.deleteRecipient(rec)}>Entfernen</button><span class="grow"></span>` : nothing}
        <button class="btn" @click=${this.close}>Abbrechen</button><button class="btn primary" @click=${this.save}>Speichern</button>
      </div>
    </div>`;
  }

  private close(): void {
    this.dispatchEvent(new CustomEvent("closed"));
  }

  private async save(): Promise<void> {
    const id = this.recipient ? { subentry_id: this.recipient.id } : {};
    const msg = { type: "heating_manager/subentry_save", subentry_type: "recipient", ...id, data: this.form };
    if (await this.store.configure(msg, "Empfänger gespeichert")) this.close();
  }

  private async deleteRecipient(rec: Subentry<RecipientConfig>): Promise<void> {
    if (!confirm("Diesen Empfänger entfernen?")) return;
    if (await this.store.configure({ type: "heating_manager/subentry_delete", subentry_id: rec.id }, "Empfänger entfernt")) this.close();
  }

  static styles = [baseStyles, formStyles];
}

define("heating-manager-recipient-form", HeatingRecipientForm);
