import type { ReactiveController, ReactiveControllerHost } from "lit";
import { errorText } from "./format.ts";
import type { HeatingData, HomeAssistant } from "./types.ts";

/** Hält heating_manager/subscribe offen, solange das Element im Dokument ist. */
export class HeatingSubscription implements ReactiveController {
  private hass?: HomeAssistant;
  private connected = false;
  private current?: { stop?: Promise<() => void> };

  constructor(
    host: ReactiveControllerHost,
    private onData: (data: HeatingData) => void,
    private onError: (message: string) => void
  ) {
    host.addController(this);
  }

  setHass(hass: HomeAssistant): void {
    this.hass = hass;
    this.open();
  }

  hostConnected(): void {
    this.connected = true;
    this.open();
  }

  hostDisconnected(): void {
    this.connected = false;
    const sub = this.current;
    this.current = undefined;
    sub?.stop?.then((stop) => stop()).catch(() => {});
  }

  private open(): void {
    if (!this.hass || !this.connected || this.current) return;
    const sub: { stop?: Promise<() => void> } = {};
    this.current = sub;
    sub.stop = this.hass.connection.subscribeMessage<HeatingData>(
      (data) => {
        if (this.current === sub) this.onData(data);
      },
      { type: "heating_manager/subscribe" }
    );
    sub.stop.catch((e: unknown) => {
      if (this.current === sub) this.onError(errorText(e, "Heizung ist nicht erreichbar"));
    });
  }
}
