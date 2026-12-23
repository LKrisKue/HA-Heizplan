import { css } from "lit";

/** Gemeinsames Aussehen aller Panel-Elemente. */
export const baseStyles = css`
  :host { display: block; }
  ha-icon { --mdc-icon-size: 18px; }
  button { font: inherit; cursor: pointer; color: inherit; }
  button[disabled] { opacity: 0.4; cursor: default; }
  button:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
  .muted { color: var(--secondary-text-color); }
  .small { font-size: 12.5px; }
  .grow { flex: 1; }
  .empty { padding: 48px 16px; text-align: center; color: var(--secondary-text-color); }
  .card { background: var(--card-background-color, #fff); border: 1px solid var(--divider-color, #e6e8ec); border-radius: 16px; padding: 20px; box-sizing: border-box; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .st { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--secondary-text-color); white-space: nowrap; }
  .link { border: none; background: none; color: var(--primary-color); font-weight: 600; min-height: 40px; padding: 0 4px; white-space: nowrap; }
  .rh { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .rh h2 { margin: 0; font-size: 20px; font-weight: 600; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--divider-color, #eef0f3); font-size: 15px; }
  .row:first-of-type { border-top: none; }
  .wrap { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .btn { min-height: 40px; padding: 0 16px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 600; }
  .btn.sm { min-height: 34px; padding: 0 12px; }
  .btn.primary { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
  .btn.danger { color: var(--error-color, #d93f3f); border-color: color-mix(in srgb, #d93f3f 45%, var(--card-background-color, #fff)); }
  .icon { display: inline-grid; place-items: center; width: 40px; height: 40px; flex: none; border-radius: 50%; border: none; background: transparent; }
  .icon:hover { background: var(--secondary-background-color); }
  .add {
    display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 42px; border-radius: 12px;
    border: 1px dashed var(--divider-color, #c9ced6); background: transparent; color: var(--primary-color); font-weight: 600; margin: 6px 0;
  }
  .pill { display: inline-flex; align-items: center; gap: 8px; min-height: 38px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); font-weight: 500; }
  .pill.on { background: var(--primary-text-color); color: var(--card-background-color, #fff); border-color: var(--primary-text-color); }
  .pill.sm { min-height: 34px; padding: 0 12px; font-size: 13.5px; }
  .sw { position: relative; width: 50px; height: 30px; flex: none; border-radius: 999px; border: none; padding: 0; background: var(--disabled-text-color, #c9ced6); transition: background 0.2s; }
  .sw span { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); transition: left 0.2s; }
  .sw.on { background: #2f9e6e; }
  .sw.on span { left: 23px; }
  .stepper { display: flex; align-items: center; gap: 6px; flex: none; }
  .stepper b { min-width: 76px; text-align: center; font-variant-numeric: tabular-nums; }
  .stepper small { font-weight: 400; color: var(--secondary-text-color); }
  .round { width: 38px; height: 38px; border-radius: 12px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); display: grid; place-items: center; }
  select, .form input { font: inherit; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); color: var(--primary-text-color); max-width: 100%; min-width: 0; }
  .row select { width: auto; max-width: min(260px, 58%); }
  .time { width: 100px; flex: none; box-sizing: border-box; padding: 8px; border-radius: 10px; border: 1px solid var(--divider-color, #dadde3); background: var(--card-background-color, #fff); color: var(--primary-text-color); font: inherit; }
  @media (prefers-reduced-motion: reduce) { .sw, .sw span { transition: none; } }
  @container (max-width: 640px) {
    .time { width: 84px; padding: 8px 4px; }
    .row select { width: 100%; }
    .row { flex-wrap: wrap; }
  }
`;

/** Formulare für Räume und Empfänger. */
export const formStyles = css`
  h2 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
  .form { display: flex; flex-direction: column; gap: 12px; padding-top: 4px; }
  .form label, .lbl { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--secondary-text-color); }
  .form label select, .form label input { width: 100%; box-sizing: border-box; color: var(--primary-text-color); font-size: 14px; }
  .actions { display: flex; gap: 8px; justify-content: flex-end; align-items: center; margin-top: 12px; flex-wrap: wrap; }
  code { font-size: 12px; background: var(--secondary-background-color); padding: 1px 5px; border-radius: 5px; }
`;
