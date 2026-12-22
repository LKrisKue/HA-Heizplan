/* Heizung-Karte fürs Dashboard – im Stil des Menüpunkts „Heizung“.
 * Ohne Raum: kompakte Liste aller Räume (Ist, Soll, Zustand); Antippen öffnet die Raumseite.
 * Mit Raum: ein Raum mit – / + und Schnellwahl Komfort / Eco bis zum nächsten Wechsel.
 * Läuft ohne Build-Schritt. Daten über heating_manager/subscribe.
 *
 *   type: custom:heating-manager-card
 *   title: Heizung          # optional
 *   room: Wohnzimmer        # optional, Name oder ID
 */
const HP_VERSION = "1.5.0";
const STAGE_LABEL = { comfort: "Komfort", eco: "Eco" };
const STAGE_COLOR = {
  comfort: "var(--heating-manager-comfort, #E8701E)",
  eco: "var(--heating-manager-eco, #2F9E6E)",
};
const STATUS = {
  heat: ["#E8701E", "Heizt"], hold: ["#E8A33D", "Hält"], ok: ["#2F9E6E", "Erreicht"], wait: ["#6E7BB8", "Wartet"],
  slow: ["#C2410C", "Nicht warm"], air: ["#9AA1AD", "Fenster offen"], off: ["#9AA1AD", "Plan aus"], warn: ["#D93F3F", "Störung"],
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const has = (v) => v !== null && v !== undefined && v !== "";
const num = (v) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

class HeatingCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null;
    this._error = "";
    this._soll = null;
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
  }

  setConfig(config) {
    this._config = config || {};
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._connect();
  }

  connectedCallback() {
    if (this._hass && !this._unsub) this._connect();
  }

  disconnectedCallback() {
    if (this._unsub) {
      Promise.resolve(this._unsub).then((u) => typeof u === "function" && u()).catch(() => {});
      this._unsub = null;
    }
  }

  getCardSize() {
    return this._config && this._config.room ? 4 : 5;
  }

  getGridOptions() {
    return { columns: 6, min_columns: 4 };
  }

  static getStubConfig() {
    return { title: "Heizung" };
  }

  static getConfigElement() {
    return document.createElement("heating-manager-card-editor");
  }

  async _connect() {
    try {
      this._unsub = this._hass.connection.subscribeMessage(
        (d) => {
          this._data = d;
          this._error = "";
          this._render();
        },
        { type: "heating_manager/subscribe" }
      );
      await this._unsub;
    } catch (e) {
      this._error = (e && e.message) || "Heizung nicht erreichbar";
      this._render();
    }
  }

  _room() {
    const want = this._config && this._config.room;
    if (!want || !this._data) return null;
    return this._data.rooms.find((r) => r.id === want || r.name === want || r.slug === want) || null;
  }

  _target(r) {
    return r.manual && has(r.manual.target) ? r.manual.target : r.target;
  }

  _kind(r) {
    if (r.problem) return "warn";
    if (!r.active) return "off";
    if (r.paused) return "air";
    if (r.underheat) return "slow";
    const t = this._target(r);
    const below = has(r.current_temperature) && has(t) && r.current_temperature < t - 0.3;
    if (has(r.valve)) return r.valve > 5 ? (below ? "heat" : "hold") : below ? "wait" : "ok";
    return below ? "heat" : "ok";
  }

  _status(r) {
    const [c, l] = STATUS[this._kind(r)];
    return `<span class="st"><span class="dot" style="background:${c}"></span>${l}</span>`;
  }

  _note(r) {
    if (r.paused) return "Fenster offen";
    if (r.manual) return `Von Hand ${num(r.manual.target)}°`;
    return has(r.target) ? `Soll ${num(r.target)}°` : "";
  }

  _open(id) {
    history.pushState(null, "", `/heizung#room=${encodeURIComponent(id)}`);
    window.dispatchEvent(new CustomEvent("location-changed"));
  }

  async _call(msg) {
    try {
      const res = await this._hass.callWS(msg);
      if (res && res.rooms) this._data = res;
    } catch (e) {
      this._error = (e && e.message) || "Fehler";
    }
    this._render();
  }

  _onClick(e) {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const [act, a] = el.dataset.act.split(":");
    const r = this._room();
    if (act === "open") return this._open(a);
    if (act === "soll" && r) {
      const base = has(this._soll) ? this._soll : this._target(r);
      this._soll = Math.min(30, Math.max(5, Math.round((Number(base) + 0.5 * Number(a)) * 2) / 2));
      this._render();
      clearTimeout(this._t);
      this._t = setTimeout(async () => {
        const v = this._soll;
        await this._call({ type: "heating_manager/set_manual", room_id: r.id, target: v });
        this._soll = null;
        this._render();
      }, 700);
      return;
    }
    if (act === "quick" && r) return this._call({ type: "heating_manager/set_manual", room_id: r.id, stage: a });
    if (act === "reset" && r) return this._call({ type: "heating_manager/reset_manual", room_id: r.id });
  }

  _render() {
    if (!this._config) return;
    const title = this._config.title;
    let body;
    if (this._error) body = `<div class="msg">${esc(this._error)}</div>`;
    else if (!this._data) body = `<div class="msg">Lade …</div>`;
    else if (this._config.room) body = this._single();
    else body = this._list();
    const d = this._data;
    const heat = d ? d.rooms.filter((r) => ["heat", "hold"].includes(this._kind(r))).length : 0;
    const out = d && d.outdoor && has(d.outdoor.temperature) ? ` · außen ${num(d.outdoor.temperature)} °C` : "";
    const vac = d && d.vacation && d.vacation.active ? `<div class="vac">Urlaub – alle Räume ${num(d.vacation.temperature ?? 16)}°</div>` : "";
    this.shadowRoot.innerHTML = `${this._style()}<ha-card>
      ${this._config.room ? "" : `<div class="hd">${title ? `<h2>${esc(title)}</h2>` : "<span></span>"}${d ? `<span class="sub">${heat} heizen${out}</span>` : ""}</div>`}
      ${vac}${body}</ha-card>`;
  }

  _list() {
    const rows = this._data.rooms
      .map(
        (r) => `<button class="row" data-act="open:${r.id}" aria-label="${esc(r.name)} öffnen">
          <span class="bar" style="background:${STAGE_COLOR[r.stage] || "#9AA1AD"}"></span>
          <span class="nm"><span class="n">${esc(r.name)}</span><span class="nt">${esc(this._note(r))}</span></span>
          <span class="ist">${has(r.current_temperature) ? `${num(r.current_temperature)}°` : "–"}</span>
          ${this._status(r)}
        </button>`
      )
      .join("");
    return `<div class="list">${rows || '<div class="msg">Noch kein Raum eingerichtet.</div>'}</div>`;
  }

  _single() {
    const r = this._room();
    if (!r) return `<div class="msg">Raum „${esc(this._config.room)}“ nicht gefunden.</div>`;
    const t = has(this._soll) ? this._soll : this._target(r);
    const manual = has(this._soll) || !!r.manual;
    const quick = ["comfort", "eco"]
      .map((s) => `<button class="qs" style="--c:${STAGE_COLOR[s]}" data-act="quick:${s}">${STAGE_LABEL[s]}</button>`)
      .join("");
    return `<div class="one">
      <div class="oh"><button class="nmb" data-act="open:${r.id}">${esc(this._config.title || r.name)} ›</button>${this._status(r)}</div>
      <div class="ctl">
        <button class="pm" data-act="soll:-1" aria-label="Solltemperatur senken">–</button>
        <div class="val"><div class="ist">${has(r.current_temperature) ? `${num(r.current_temperature)}°` : "–"}</div>
          <div class="soll">${manual ? "Manuell" : "Soll"} <b>${has(t) ? `${num(t)}°` : "–"}</b>${r.reason === "vacation" ? ` · <span style="color:#2B8CBE">Urlaub</span>` : r.stage ? ` · <span style="color:${STAGE_COLOR[r.stage]}">${STAGE_LABEL[r.stage]}</span>` : ""}</div></div>
        <button class="pm" data-act="soll:1" aria-label="Solltemperatur erhöhen">+</button>
      </div>
      ${r.manual ? `<button class="reset" data-act="reset">Zurück zum Plan (${has(r.target) ? `${num(r.target)}°` : "–"})</button>` : ""}
      <div class="quick">${quick}</div>
    </div>`;
  }

  _style() {
    return `<style>
      ha-card { padding:16px; }
      button { font:inherit; color:inherit; cursor:pointer; }
      button:focus-visible { outline:2px solid var(--primary-color); outline-offset:2px; }
      .hd { display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-bottom:4px; }
      h2 { margin:0; font-size:17px; font-weight:600; } .sub { font-size:13px; color:var(--secondary-text-color); }
      .vac { margin:6px 0; padding:8px 12px; border-radius:10px; font-size:13px; background:color-mix(in srgb, #2F9E6E 14%, transparent); color:color-mix(in srgb, #1F7A55 65%, var(--primary-text-color)); }
      .msg { padding:16px 0; color:var(--secondary-text-color); }
      .row { display:flex; align-items:center; gap:12px; width:100%; min-height:52px; padding:6px 0; border:none; border-top:1px solid var(--divider-color,#eef0f3); background:none; text-align:left; }
      .row:first-child { border-top:none; }
      .bar { width:4px; height:30px; border-radius:2px; flex:none; }
      .nm { flex:1; min-width:0; display:flex; flex-direction:column; } .n { font-size:15px; font-weight:500; }
      .nt { font-size:12px; color:var(--secondary-text-color); }
      .row .ist { font-size:17px; font-weight:600; font-variant-numeric:tabular-nums; }
      .st { display:inline-flex; align-items:center; gap:5px; font-size:12px; color:var(--secondary-text-color); white-space:nowrap; } .row .st { min-width:84px; }
      .dot { width:8px; height:8px; border-radius:50%; flex:none; }
      .one { display:flex; flex-direction:column; gap:12px; }
      .oh { display:flex; justify-content:space-between; align-items:center; }
      .nmb { border:none; background:none; padding:0; font-size:16px; font-weight:600; }
      .ctl { display:flex; align-items:center; justify-content:space-between; gap:12px; }
      .pm { width:52px; height:52px; border-radius:50%; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-size:24px; }
      .val { text-align:center; } .val .ist { font-size:40px; font-weight:600; line-height:1; font-variant-numeric:tabular-nums; }
      .soll { font-size:13px; color:var(--secondary-text-color); margin-top:6px; } .soll b { color:var(--primary-text-color); }
      .reset { border:none; background:color-mix(in srgb, #7C5CD6 15%, transparent); color:color-mix(in srgb, #6A4BC4 65%, var(--primary-text-color)); border-radius:10px; min-height:38px; font-weight:600; }
      .quick { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; }
      .qs { min-height:42px; border-radius:12px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-weight:600; }
      .qs:hover { border-color:var(--c); color:var(--c); }
    </style>`;
  }
}

class HeatingCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._form) this._form.hass = hass;
    if (first) this._loadRooms();
  }

  async _loadRooms() {
    try {
      const data = await this._hass.callWS({ type: "heating_manager/get" });
      this._rooms = (data.rooms || []).map((r) => ({ value: r.name, label: r.name }));
    } catch (e) {
      this._rooms = [];
    }
    this._render();
  }

  _render() {
    if (!this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => ({ title: "Titel", room: "Raum" }[s.name] || s.name);
      this._form.computeHelper = (s) =>
        ({ room: "Ohne Raum: Liste aller Räume. Mit Raum: – / + und Schnellwahl. Alles Weitere im Menüpunkt Heizung." }[s.name] || "");
      this._form.addEventListener("value-changed", (ev) => {
        const cfg = { ...this._config, ...ev.detail.value };
        if (!cfg.room) delete cfg.room;
        if (!cfg.title) delete cfg.title;
        delete cfg.show_settings;
        delete cfg.show_vacation;
        this._config = cfg;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = [
      { name: "title", selector: { text: {} } },
      { name: "room", selector: { select: { mode: "dropdown", options: [{ value: "", label: "Alle Räume (Liste)" }, ...(this._rooms || [])] } } },
    ];
    this._form.data = { room: "", ...this._config };
  }
}

if (!customElements.get("heating-manager-card")) customElements.define("heating-manager-card", HeatingCard);
if (!customElements.get("heating-manager-card-editor")) customElements.define("heating-manager-card-editor", HeatingCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "heating-manager-card")) {
  window.customCards.push({
    type: "heating-manager-card",
    name: "Heizung",
    description: "Alle Räume auf einen Blick oder ein Raum mit – / + (alles Weitere im Menüpunkt Heizung)",
    preview: true,
  });
}
console.info(`%c HEATING-MANAGER-CARD %c ${HP_VERSION} `, "background:#E8701E;color:#fff", "background:#333;color:#fff");
