export interface CardConfig {
  type?: string;
  title?: string;
  /** Name, ID oder Kennung; ohne: Liste aller Räume. */
  room?: string;
  [key: string]: unknown;
}
