import { LitElement } from "lit";
import { property } from "lit/decorators.js";
import type { HeatingStore } from "./store.ts";

/** Element, das neu zeichnet, sobald sich im Store etwas ändert. */
export class StoreElement extends LitElement {
  @property({ attribute: false }) store!: HeatingStore;

  connectedCallback(): void {
    super.connectedCallback();
    this.store.attach(this);
    this.requestUpdate(); // Änderungen, während das Element nicht im Dokument war
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.store.detach(this);
  }
}
