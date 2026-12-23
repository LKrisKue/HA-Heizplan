/** Sammelt – / +-Tipper und sendet je Raum erst nach einer kurzen Pause den letzten Wert. */
export class TargetSender {
  private pending = new Map<string, { value: number; timer?: ReturnType<typeof setTimeout> }>();
  private send: (roomId: string, value: number) => Promise<unknown>;
  private changed: () => void;
  private delay: number;

  constructor(send: (roomId: string, value: number) => Promise<unknown>, changed: () => void, delay = 700) {
    this.send = send;
    this.changed = changed;
    this.delay = delay;
  }

  /** Eingestellter, noch nicht bestätigter Wert. */
  get(roomId: string): number | undefined {
    return this.pending.get(roomId)?.value;
  }

  set(roomId: string, value: number): void {
    clearTimeout(this.pending.get(roomId)?.timer);
    const entry: { value: number; timer?: ReturnType<typeof setTimeout> } = { value };
    entry.timer = setTimeout(async () => {
      try {
        await this.send(roomId, value);
      } finally {
        // Wurde inzwischen weiter getippt, gilt schon der neuere Wert
        if (this.pending.get(roomId) === entry) this.pending.delete(roomId);
        this.changed();
      }
    }, this.delay);
    this.pending.set(roomId, entry);
    this.changed();
  }
}
