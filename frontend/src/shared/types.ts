/** Datenformate der WebSocket-Schnittstelle (coordinator.as_dict, setup_api.config_snapshot). */

export type Stage = "comfort" | "eco";
export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface Block {
  start: string; // "HH:MM"
  stage: Stage;
}

export type Program = Record<Day, Block[]>;

export interface Manual {
  target: number;
  mode: string; // next | keep | Minuten
  since: string | null;
  until: string | null;
}

export interface Room {
  id: string;
  name: string;
  slug: string;
  climate: string;
  program: Program;
  temps: Record<Stage, number>;
  lead: number;
  active: boolean;
  paused: boolean;
  stage: Stage | null;
  target: number | null;
  reason: string | null;
  next_change: string | null;
  next_stage: Stage | null;
  current_temperature: number | null;
  current_humidity: number | null;
  school_weekend: boolean;
  has_windows: boolean;
  window_open_delay: number;
  window_close_delay: number;
  window_open_since: string | null;
  window_alert: boolean;
  airing_minutes: number | null;
  humidity_alert: boolean;
  /** Zu feucht, auch wenn Lüften gerade nicht hilft. */
  humid: boolean;
  mold_risk: boolean;
  /** Geschätzte Feuchte an kalten Wandstellen (%). */
  wall_humidity: number | null;
  humidity_limit: number;
  /** So viel trockener (g/m³) ist die Außenluft. */
  airing_gain: number | null;
  airing_worth: boolean;
  last_airing: { at: string; minutes: number; before: number; after: number; grams: number } | null;
  preheat: Preheat;
  offset_entity: string | null;
  offset: number | null;
  offset_limits: [number, number, number] | null;
  remote_measurement: boolean | null;
  problem: boolean;
  problems: string[];
  valve: number | null;
  valve_entity: string | null;
  temperature_entity: string | null;
  dew_point: number | null;
  battery: number | null;
  manual: Manual | null;
  heating_hours_today: number | null;
  valve_hours_today: number | null;
  valve_avg_today: number | null;
  underheat: boolean;
  underheat_since: string | null;
  underheat_hint: string | null;
}

export interface Preheat {
  auto: boolean;
  learned: boolean;
  samples: number;
  needed: number;
  per_degree: number | null;
  minutes: number;
  starts: string | null;
}

export interface StatsDay {
  date: string;
  outdoor: number | null;
  hours: number | null;
  vacation: boolean;
}

export interface HeatPeriod {
  hours: number;
  days: number;
  /** Änderung zum Zeitraum davor in %, um das Wetter bereinigt. */
  change: number | null;
}

export interface HeatStats {
  days: StatsDay[];
  periods: Record<"7" | "30", { house: HeatPeriod; rooms: Record<string, HeatPeriod | undefined> }>;
}

export interface HeatingData {
  days: Day[];
  rooms: Room[];
  holiday_today: boolean;
  holiday_next: string | null;
  school_today: boolean;
  outdoor: { temperature: number | null; humidity: number | null };
  presence: { entity_id: string; name: string; home: boolean }[];
  vacation: { active: boolean; temperature: number | null };
}

// ---------------------------------------------------------------- Einrichtung

export interface Candidate {
  entity_id: string;
  name: string;
  area?: string | null;
  area_id?: string | null;
}

export interface Suggestion {
  name?: string | null;
  window_entities?: string[];
  temperature_entity?: string | null;
  humidity_entity?: string | null;
}

export type CandidateKind =
  | "climate" | "window" | "temperature" | "humidity" | "number"
  | "person" | "calendar" | "holiday" | "script" | "notify";

export type Candidates = Record<CandidateKind, Candidate[]> & { suggest: Record<string, Suggestion> };

export interface Options {
  holiday_entity?: string;
  school_holiday_entity?: string;
  presence_entities?: string[];
  away_delay?: number;
  notify_script?: string;
  outdoor_temperature_entity?: string;
  outdoor_humidity_entity?: string;
  airing_auto?: boolean;
  valve_exercise?: boolean;
  manual_hold?: string;
  battery_low?: number;
  vacation_temp?: number;
  window_alert_minutes?: number;
  window_alert_below?: number;
  humidity_auto?: boolean;
  wall_insulation?: string;
  humidity_threshold?: number;
  humidity_minutes?: number;
  quiet_start?: string;
  quiet_end?: string;
}

export interface RoomConfig {
  name: string;
  slug: string;
  climate_entity: string;
  window_entities: string[];
  temperature_entity: string;
  humidity_entity: string;
  offset_entity: string;
  school_holidays_weekend: boolean;
}

export type AlertType = "window" | "humidity" | "problem" | "underheat";

export interface RecipientConfig {
  notify_action: string;
  person_entity: string;
  only_when_home: boolean;
  alerts: AlertType[];
}

export interface Subentry<T> {
  id: string;
  title: string;
  data: Partial<T>;
}

export interface ConfigSnapshot {
  options: Options;
  rooms: Subentry<RoomConfig>[];
  recipients: Subentry<RecipientConfig>[];
}

export interface HeatingConfig extends ConfigSnapshot {
  candidates: Candidates;
}

// ---------------------------------------------------------------- Home Assistant (nur was gebraucht wird)

export interface WsMessage {
  type: string;
  [key: string]: unknown;
}

export interface HomeAssistant {
  callWS<T>(msg: WsMessage): Promise<T>;
  connection: {
    subscribeMessage<T>(callback: (data: T) => void, msg: WsMessage): Promise<() => void>;
  };
  user?: { is_admin: boolean };
  states: Record<string, { state: string } | undefined>;
}
