/** Gemeinsamer Zustand des Panels: Daten, Einrichtung, Navigation und Aufrufe an Home Assistant. */
import type { ReactiveControllerHost } from "lit";
import { errorText, has, num } from "../shared/format.ts";
import { roomTarget, stepTarget } from "../shared/room.ts";
import { TargetSender } from "../shared/target-sender.ts";
import type { Block, ConfigSnapshot, Day, HeatingConfig, HeatingData, HeatStats, HomeAssistant, Options, Room, WsMessage } from "../shared/types.ts";
import { HistoryCache } from "./history-data.ts";
import { linksOf, type DayLinks } from "./program.ts";

export type View = "overview" | "room" | "settings";
export type Tab = "plan" | "hist" | "setup";

const STATS_TTL = 10 * 60 * 1000;

export class HeatingStore {
  hass?: HomeAssistant;
  data?: HeatingData;
  cfg?: HeatingConfig;
  stats?: HeatStats;
  error = "";
  toast = { text: "", show: false };

  view: View = "overview";
  tab: Tab = "plan";
  roomId?: string;
  addingRoom = false;

  // Bearbeitung des Wochenplans; bleibt beim Wechsel der Reiter erhalten
  day?: Day;
  draft?: Block[];
  copyRooms = new Set<string>();
  private links = new Map<string, DayLinks>();

  readonly history = new HistoryCache(() => this.notify());
  readonly targets = new TargetSender(
    (roomId, value) => this.sendTarget(roomId, value),
    () => this.notify()
  );

  private hosts = new Set<ReactiveControllerHost>();
  private toastTimer?: ReturnType<typeof setTimeout>;
  private cfgLoading = false;
  private statsAt = 0;
  private awaitedRoom?: string;

  // ---------------------------------------------------------------- Anbindung der Elemente

  attach(host: ReactiveControllerHost): void {
    this.hosts.add(host);
  }

  detach(host: ReactiveControllerHost): void {
    this.hosts.delete(host);
  }

  notify(): void {
    this.hosts.forEach((h) => h.requestUpdate());
  }

  // ---------------------------------------------------------------- Lesen

  get admin(): boolean {
    return !!this.hass?.user?.is_admin;
  }

  get room(): Room | undefined {
    return this.data?.rooms.find((r) => r.id === this.roomId);
  }

  target(r: Room): number | null {
    return roomTarget(r, this.targets.get(r.id));
  }

  linksFor(r: Room): DayLinks {
    let links = this.links.get(r.id);
    if (!links) this.links.set(r.id, (links = linksOf(r.program)));
    return links;
  }

  forgetLinks(roomId: string): void {
    this.links.delete(roomId);
  }

  // ---------------------------------------------------------------- Daten

  receive(data: HeatingData): void {
    this.data = data;
    if (!this.room) this.selectRoom(data.rooms[0]?.id);
    if (this.view === "settings") this.openAwaitedRoom();
    this.notify();
  }

  fail(message: string): void {
    this.error = message;
    this.notify();
  }

  showToast(text: string): void {
    this.toast = { text, show: true };
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = { text, show: false };
      this.notify();
    }, 1800);
    this.notify();
  }

  private async call<T>(msg: WsMessage, apply: (result: T) => void, toast?: string): Promise<T | undefined> {
    if (!this.hass) return undefined;
    try {
      const result = await this.hass.callWS<T>(msg);
      this.error = "";
      apply(result);
      if (toast) this.showToast(toast);
      return result;
    } catch (e) {
      this.error = errorText(e, "Fehler");
      return undefined;
    } finally {
      this.notify();
    }
  }

  /** Aufruf, der den neuen Zustand aller Räume zurückgibt. */
  async send(msg: WsMessage, toast?: string): Promise<boolean> {
    return !!(await this.call<HeatingData>(msg, (data) => (this.data = data), toast));
  }

  /** Aufruf, der die neue Einrichtung zurückgibt (Einstellungen, Räume, Empfänger). */
  configure(msg: WsMessage, toast: string): Promise<(ConfigSnapshot & { subentry_id?: string }) | undefined> {
    return this.call<ConfigSnapshot & { subentry_id?: string }>(
      msg,
      ({ options, rooms, recipients }) => {
        if (this.cfg) this.cfg = { ...this.cfg, options, rooms, recipients };
      },
      toast
    );
  }

  async setOptions(options: Options): Promise<boolean> {
    return !!(await this.configure({ type: "heating_manager/options_set", options }, "Gespeichert"));
  }

  async loadConfig(): Promise<void> {
    if (!this.admin || !this.hass || this.cfgLoading) return;
    this.cfgLoading = true;
    try {
      this.cfg = await this.hass.callWS<HeatingConfig>({ type: "heating_manager/config_get" });
    } catch (e) {
      this.error = errorText(e, "Einstellungen nicht lesbar");
    }
    this.cfgLoading = false;
    this.notify();
  }

  /** Heizzeiten der letzten Wochen; sie ändern sich nur um Mitternacht, daher selten neu laden. */
  async loadStats(): Promise<void> {
    if (!this.hass || Date.now() - this.statsAt < STATS_TTL) return;
    this.statsAt = Date.now();
    try {
      this.stats = await this.hass.callWS<HeatStats>({ type: "heating_manager/stats" });
    } catch (e) {
      this.error = errorText(e, "Heizzeiten nicht lesbar");
    }
    this.notify();
  }

  // ---------------------------------------------------------------- Solltemperatur

  stepTarget(r: Room, dir: number): void {
    this.targets.set(r.id, stepTarget(this.target(r), dir));
  }

  private async sendTarget(roomId: string, value: number): Promise<void> {
    if (!(await this.send({ type: "heating_manager/set_manual", room_id: roomId, target: value }))) return;
    const plan = this.data?.rooms.find((r) => r.id === roomId)?.target;
    this.showToast(has(plan) && Math.abs(value - plan) < 0.05 ? "Zurück zum Plan" : `Von Hand ${num(value)}°`);
  }

  // ---------------------------------------------------------------- Navigation

  private selectRoom(id: string | undefined): void {
    if (id === this.roomId) return;
    this.roomId = id;
    this.draft = undefined;
    this.day = undefined;
    this.copyRooms.clear();
  }

  openView(view: View): void {
    this.view = view;
    this.draft = undefined;
    this.addingRoom = false;
    this.awaitedRoom = undefined;
    if (view === "settings") void this.loadConfig();
    this.notify();
  }

  openRoom(id: string, tab: Tab = this.tab): void {
    this.selectRoom(id);
    this.view = "room";
    this.openTab(tab);
  }

  /** Gerade angelegter Raum: Er erscheint in den Daten erst, wenn die Integration neu geladen hat. */
  openNewRoom(id: string): void {
    this.awaitedRoom = id;
    this.openAwaitedRoom();
  }

  private openAwaitedRoom(): void {
    const id = this.awaitedRoom;
    if (!id || !this.data?.rooms.some((r) => r.id === id)) return;
    this.awaitedRoom = undefined;
    this.openRoom(id, "setup");
  }

  openTab(tab: Tab): void {
    this.tab = tab;
    if (tab === "setup") void this.loadConfig();
    this.notify();
  }

  openAddRoom(): void {
    this.openView("settings");
    this.addingRoom = true;
  }
}
