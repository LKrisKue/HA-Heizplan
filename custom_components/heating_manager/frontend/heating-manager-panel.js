/* Heizung – Panel in der Seitenleiste.
 * Übersicht (Kacheln) → Raumseite (Ring, – / +, Schnellwahl, Wochenplan, Verlauf, Einrichtung)
 * und Einstellungen fürs ganze Haus. Läuft ohne Build-Schritt; Daten über die WebSocket-Schnittstelle.
 */
const HM_VERSION = "1.6.0";
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WEEKDAYS = DAYS.slice(0, 5);
const WEEKEND = ["sat", "sun"];
const DAY_SHORT = { mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So" };
const DAY_LONG = { mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag", fri: "Freitag", sat: "Samstag", sun: "Sonntag" };
const STAGES = ["comfort", "eco"];
const STAGE_LABEL = { comfort: "Komfort", eco: "Eco" };
const VAC_COLOR = "#2B8CBE";
// Feste Stufenfarben – überall gleich
const STAGE_COLOR = { comfort: "#E8701E", eco: "#2F9E6E" };
// Zustand: nur Punkt + Text
const STATUS = {
  heat: { color: "#E8701E", label: "Heizt" },
  hold: { color: "#E8A33D", label: "Hält" },
  ok: { color: "#2F9E6E", label: "Erreicht" },
  wait: { color: "#6E7BB8", label: "Wartet" },
  slow: { color: "#C2410C", label: "Wird nicht warm" },
  air: { color: "#9AA1AD", label: "Fenster offen" },
  off: { color: "#9AA1AD", label: "Plan aus" },
  warn: { color: "#D93F3F", label: "Störung" },
};
const PROBLEM_LABEL = { thermostat: "Thermostat nicht erreichbar", temperature_sensor: "Raumfühler ohne Wert", battery: "Batterie schwach" };
const MANUAL_HOLD = [
  { entity_id: "next", name: "bis Planwechsel" },
  { entity_id: "60", name: "1 Stunde" },
  { entity_id: "120", name: "2 Stunden" },
  { entity_id: "240", name: "4 Stunden" },
  { entity_id: "keep", name: "bis Zurückstellen" },
];
const HIST_TTL = 5 * 60 * 1000;
const SNAP = 15; // Minuten beim Ziehen im Wochenplan

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const has = (v) => v !== null && v !== undefined && v !== "";
const num = (v, d = 1) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: d === 0 ? 0 : 1, maximumFractionDigits: d });
const toMin = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const tint = (c, p = 14) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color, #fff))`;
const fmtDur = (sec) => (sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} min` : `${sec / 60} min`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const todayKey = () => DAYS[(new Date().getDay() + 6) % 7];

class HeatingManagerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null;
    this._cfg = null;
    this._hist = {};
    this._view = "overview"; // overview | room | settings
    this._tab = "plan"; // plan | hist | setup
    this._roomId = null;
    this._day = null;
    this._draft = null;
    this._copyRooms = new Set();
    this._link = {}; // pro Raum: { wd: bool, we: bool } – Mo–Fr / Sa–So gleich
    this._addRoom = false;
    this._form = null; // Raum- oder Empfängerformular
    this._recEdit = null;
    this._soll = {}; // – / + vor dem Senden
    this._error = "";
    this._pending = false;
    this._root();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._connect();
    if (this._menu) this._menu.hass = hass;
  }

  set narrow(v) {
    this._narrow = v;
    if (this._menu) this._menu.narrow = v;
  }

  connectedCallback() {
    if (this._hass && !this._unsub) this._connect();
    if (this._data && this._applyHash()) this._render();
  }

  // Sprung aus der Dashboard-Karte: /heizung#room=<id oder kennung>
  _applyHash() {
    const m = /room=([^&]+)/.exec(location.hash || "");
    if (!m || !this._data) return false;
    const key = decodeURIComponent(m[1]);
    const hit = this._data.rooms.find((r) => r.id === key || r.slug === key);
    history.replaceState(history.state, "", location.pathname + location.search);
    if (!hit) return false;
    this._view = "room";
    this._roomId = hit.id;
    return true;
  }

  disconnectedCallback() {
    if (this._unsub) {
      Promise.resolve(this._unsub).then((u) => typeof u === "function" && u()).catch(() => {});
      this._unsub = null;
    }
  }

  get _admin() {
    return !!(this._hass && this._hass.user && this._hass.user.is_admin);
  }

  async _connect() {
    try {
      this._unsub = this._hass.connection.subscribeMessage((d) => this._receive(d), { type: "heating_manager/subscribe" });
      await this._unsub;
    } catch (e) {
      this._error = (e && e.message) || "Heizung ist nicht geladen";
      this._render();
    }
  }

  _receive(data) {
    const first = !this._data;
    this._data = data;
    if (first) this._applyHash();
    if (!this._roomId || !data.rooms.some((r) => r.id === this._roomId)) this._roomId = data.rooms[0] ? data.rooms[0].id : null;
    const f = this.shadowRoot.activeElement;
    if (this._draft || this._dragging || (f && /INPUT|SELECT/.test(f.tagName))) {
      this._pending = true;
      return;
    }
    this._render();
  }

  async _ws(msg, { cfg = false, toast = "" } = {}) {
    try {
      const res = await this._hass.callWS(msg);
      this._error = "";
      if (cfg && res) this._cfg = { ...this._cfg, ...res };
      else if (res && res.rooms && res.days) this._data = res;
      if (toast) this._toast(toast);
      return res || true;
    } catch (e) {
      this._error = (e && e.message) || "Fehler";
      return null;
    } finally {
      this._render();
    }
  }

  async _loadCfg() {
    if (!this._admin || this._cfgLoading) return;
    this._cfgLoading = true;
    try {
      this._cfg = await this._hass.callWS({ type: "heating_manager/config_get" });
    } catch (e) {
      this._error = (e && e.message) || "Einstellungen nicht lesbar";
    }
    this._cfgLoading = false;
    this._render();
  }

  _toast(text) {
    const t = this.shadowRoot.getElementById("toast");
    if (!t) return;
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove("show"), 1800);
  }

  // ------------------------------------------------------------------ Grundgerüst

  _root() {
    this.shadowRoot.innerHTML = `${this._style()}
      <div class="app">
        <header class="top">
          <span class="menu"></span>
          <h1 class="title">Heizung</h1>
          <nav class="segnav" id="nav" aria-label="Bereiche"></nav>
          <div class="info" id="info"></div>
        </header>
        <main id="main"></main>
        <div class="toast" id="toast" role="status" aria-live="polite"></div>
      </div>`;
    const holder = this.shadowRoot.querySelector(".menu");
    if (customElements.get("ha-menu-button")) {
      this._menu = document.createElement("ha-menu-button");
      holder.appendChild(this._menu);
    }
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
    this.shadowRoot.addEventListener("keydown", (e) => this._onKey(e));
    this.shadowRoot.addEventListener("pointerdown", (e) => this._dragStart(e));
  }

  _render() {
    this._pending = false;
    const $ = (id) => this.shadowRoot.getElementById(id);
    const d = this._data;
    const tabs = [["overview", "Übersicht"]];
    if (this._admin) tabs.push(["settings", "Einstellungen"]);
    const navOn = this._view === "settings" ? "settings" : "overview";
    $("nav").innerHTML = tabs
      .map(([v, l]) => `<button data-act="view:${v}" class="${navOn === v ? "on" : ""}" aria-current="${navOn === v ? "page" : "false"}">${l}</button>`)
      .join("");
    if (!d) {
      $("info").innerHTML = "";
      this._setMain(`<div class="empty">${esc(this._error || "Lade …")}</div>`);
      return;
    }
    $("info").innerHTML = this._info();
    let body = "";
    if (!d.rooms.length && this._view !== "settings") body = this._noRooms();
    else if (this._view === "room") body = this._roomView();
    else if (this._view === "settings") body = this._settings();
    else body = this._overview();
    const vac = d.vacation && d.vacation.active
      ? `<div class="vacbar">Urlaub ist an – alle Räume heizen auf ${num(d.vacation.temperature ?? 16)} °C, bis du ihn ausschaltest.</div>` : "";
    this._setMain(`${this._error ? `<div class="err"><ha-icon icon="mdi:alert-circle-outline"></ha-icon>${esc(this._error)}</div>` : ""}${vac}${body}`);
  }

  // Kopfzeile: Außen, wer zu Hause ist, nächster Feiertag, Urlaub
  _info() {
    const d = this._data;
    const o = d.outdoor || {};
    const parts = [];
    if (has(o.temperature)) parts.push(`<span>Außen <b>${num(o.temperature)} °C</b>${has(o.humidity) ? ` · ${num(o.humidity, 0)} %` : ""}</span>`);
    if ((d.presence || []).length) {
      const home = d.presence.filter((p) => p.home).map((p) => p.name);
      parts.push(`<span>${home.length ? `${esc(home.join(" & "))} zu Hause` : "Niemand zu Hause"}</span>`);
    }
    if (d.holiday_today) parts.push(`<span>Heute Feiertag</span>`);
    else if (d.holiday_next) parts.push(`<span>Feiertag ${new Date(d.holiday_next).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}</span>`);
    if (d.school_today) parts.push(`<span>Schulferien</span>`);
    const vac = !!(d.vacation && d.vacation.active);
    parts.push(`<button class="vac ${vac ? "on" : ""}" data-act="vac-toggle" aria-pressed="${vac}">${vac ? "Urlaub an" : "Urlaub"}</button>`);
    return parts.join("");
  }

  _scroller() {
    let el = this;
    for (let i = 0; i < 40 && el; i++) {
      el = el.parentNode || el.host;
      if (!el || el === document) break;
      if (el.nodeType === 1) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight > el.clientHeight) return el;
      }
    }
    return document.scrollingElement || document.documentElement;
  }

  _setMain(html) {
    const main = this.shadowRoot.getElementById("main");
    const key = `${this._view}|${this._tab}|${this._roomId}`;
    const same = key === this._mainKey;
    this._mainKey = key;
    if (!same) {
      this._keepTop = null;
      main.style.minHeight = "";
      main.innerHTML = html;
      return;
    }
    const sc = this._scroller();
    const top = this._keepTop != null ? this._keepTop : sc ? sc.scrollTop : 0;
    const act = this.shadowRoot.activeElement;
    const focus = act && main.contains(act)
      ? { sel: act.getAttribute("data-field") ? `[data-field="${act.getAttribute("data-field")}"]` : act.getAttribute("data-act") ? `[data-act="${act.getAttribute("data-act")}"]` : null,
          start: act.selectionStart, end: act.selectionEnd }
      : null;
    main.style.minHeight = `${Math.max(main.offsetHeight, parseFloat(main.style.minHeight) || 0)}px`;
    main.innerHTML = html;
    const placeholder = !!main.querySelector(".empty");
    if (sc) sc.scrollTop = top;
    if (placeholder) {
      this._keepTop = top;
    } else {
      this._keepTop = null;
      main.style.minHeight = "";
      if (sc && Math.abs(sc.scrollTop - top) > 1) sc.scrollTop = top;
    }
    if (focus && focus.sel) {
      const el = main.querySelector(focus.sel);
      if (el) {
        el.focus({ preventScroll: true });
        try {
          if (focus.start != null && el.setSelectionRange) el.setSelectionRange(focus.start, focus.end);
        } catch (e) {
          /* Feldtyp ohne Auswahl */
        }
      }
    }
  }

  _noRooms() {
    return `<div class="card empty">
      <ha-icon icon="mdi:radiator" style="--mdc-icon-size:40px;color:var(--secondary-text-color)"></ha-icon>
      <p>Noch kein Raum eingerichtet.</p>
      ${this._admin ? `<button class="btn primary" data-act="add-room">Ersten Raum hinzufügen</button>` : ""}
    </div>`;
  }

  // ------------------------------------------------------------------ Hilfen

  _target(r) {
    if (has(this._soll[r.id])) return this._soll[r.id];
    return r.manual && has(r.manual.target) ? r.manual.target : r.target;
  }

  _kind(r) {
    if (r.problem) return "warn";
    if (!r.active) return "off";
    if (r.paused) return "air";
    if (r.underheat) return "slow";
    const t = this._target(r);
    const below = has(r.current_temperature) && has(t) && r.current_temperature < t - 0.3;
    // Die Eve-Thermostate melden nie „heizt“ – maßgeblich ist das Ventil
    if (has(r.valve)) {
      if (r.valve > 5) return below ? "heat" : "hold";
      return below ? "wait" : "ok";
    }
    return below ? "heat" : "ok";
  }

  _status(r) {
    const kind = this._kind(r);
    const k = STATUS[kind];
    let label = k.label;
    if (kind === "warn") label = (r.problems || []).map((p) => (p === "battery" && has(r.battery) ? `Batterie ${num(r.battery, 0)} %` : PROBLEM_LABEL[p] || p)).join(", ") || k.label;
    return `<span class="st"><span class="dot" style="background:${k.color}"></span>${esc(label)}</span>`;
  }

  _stageChip(stage, reason) {
    if (reason === "vacation") return `<span class="sc" style="background:${tint(VAC_COLOR, 16)};color:${VAC_COLOR}">Urlaub</span>`;
    if (!stage) return "";
    return `<span class="sc" style="background:${tint(STAGE_COLOR[stage], 16)};color:${STAGE_COLOR[stage]}">${STAGE_LABEL[stage]}</span>`;
  }

  _next(r) {
    if (!r.next_change) return "";
    const t = this._fmtNext(r.next_change);
    return `${STAGE_LABEL[r.next_stage] || ""} ${/^\d/.test(t) ? "ab " : ""}${t}`;
  }

  _badges(r) {
    const b = [];
    const pill = (t, c) => b.push(`<span class="bd" style="background:${tint(c, 14)};color:${c}">${esc(t)}</span>`);
    if (r.manual) pill(`Manuell ${num(r.manual.target)}°`, "#6A4BC4");
    if (r.paused) pill(`Pause seit ${this._openMin(r.window_open_since)} min`, "#5E6470");
    else if (r.window_alert) pill("Fenster schließen", "#C25A12");
    if (r.humidity_alert) pill("Feuchte hoch – lüften", "#2D6BDA");
    if (r.underheat) pill(`Seit ${this._dur(this._openMin(r.underheat_since))} unter Soll`, "#B23A0A");
    if (r.problem) (r.problems || []).forEach((p) => pill(p === "battery" && has(r.battery) ? `Batterie ${num(r.battery, 0)} %` : PROBLEM_LABEL[p] || p, "#D93F3F"));
    return b.join("");
  }

  _dur(mins) {
    return mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min` : `${mins} min`;
  }

  _fmtNext(iso) {
    if (!iso) return "";
    const t = new Date(iso);
    const now = new Date();
    const time = t.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (t.toDateString() === now.toDateString()) return time;
    const tm = new Date(now);
    tm.setDate(now.getDate() + 1);
    if (t.toDateString() === tm.toDateString()) return `morgen ${time}`;
    return `${t.toLocaleDateString("de-DE", { weekday: "short" })} ${time}`;
  }

  _openMin(iso) {
    return iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)) : 0;
  }

  // ------------------------------------------------------------------ Übersicht

  _overview() {
    const tiles = this._data.rooms
      .map((r) => {
        const t = this._target(r);
        const ist = has(r.current_temperature) ? num(r.current_temperature) : "–";
        const valve = has(r.valve) ? Math.max(0, Math.min(100, r.valve)) : null;
        return `<button class="tile" data-act="room:${r.id}" aria-label="${esc(r.name)}: ${ist} Grad, Soll ${has(t) ? num(t) : "–"}, ${esc(STATUS[this._kind(r)].label)}">
          <span class="th"><span class="tn">${esc(r.name)}</span>${this._status(r)}</span>
          <span class="tv"><span class="ti">${ist}°</span><span class="ts">Soll <b>${has(t) ? `${num(t)}°` : "–"}</b></span></span>
          ${valve !== null ? `<span class="vr"><span class="vb"><span style="width:${valve}%"></span></span><span class="vl">Ventil ${num(valve, 0)} %</span></span>` : ""}
          <span class="tf">${this._stageChip(r.stage, r.reason)}<span class="tn2">${esc(this._next(r))}</span></span>
          <span class="tb">${this._badges(r)}</span>
        </button>`;
      })
      .join("");
    return `<div class="tiles">${tiles}</div>${this._heatToday()}`;
  }

  // Heute geheizt: Ventilöffnung × Zeit, als Stunden „voll offen“
  _heatToday() {
    const rooms = this._data.rooms.filter((r) => has(r.valve_hours_today));
    if (!rooms.length) return "";
    const max = Math.max(0.5, ...rooms.map((r) => r.valve_hours_today));
    const rows = rooms
      .map((r) => {
        const w = Math.round((100 * r.valve_hours_today) / max);
        const detail = r.heating_hours_today > 0
          ? `${num(r.heating_hours_today)} h offen${has(r.valve_avg_today) ? ` · Ø ${r.valve_avg_today} %` : ""}`
          : "nicht geheizt";
        return `<button class="hrow" data-act="room:${r.id}" aria-label="${esc(r.name)}: ${num(r.valve_hours_today)} Stunden voll offen, ${esc(detail)}">
          <span class="hn">${esc(r.name)}</span>
          <span class="hb"><span style="width:${w}%"></span></span>
          <span class="hv"><b>${num(r.valve_hours_today)} h</b><span class="muted small">${esc(detail)}</span></span>
        </button>`;
      })
      .join("");
    return `<section class="card heat">
      <div class="hh"><h2>Heute geheizt</h2><span class="muted small">umgerechnet auf voll offenes Ventil – zum Vergleichen, keine Energiemessung</span></div>
      ${rows}
    </section>`;
  }

  // ------------------------------------------------------------------ Raumseite

  _strip(activeId) {
    return `<div class="strip"><button class="link" data-act="view:overview">‹ Übersicht</button>${this._data.rooms
      .map(
        (r) => `<button class="rp ${r.id === activeId ? "on" : ""}" data-act="room:${r.id}" aria-current="${r.id === activeId}">
          <span class="dot" style="background:${STATUS[this._kind(r)].color}"></span>${esc(r.name)}
          ${has(r.current_temperature) ? `<span class="pt">${num(r.current_temperature)}°</span>` : ""}</button>`
      )
      .join("")}</div>`;
  }

  _ring(r) {
    const ist = r.current_temperature;
    const t = this._target(r);
    const p = has(ist) ? Math.min(1, Math.max(0, (ist - 15) / 10)) : 0;
    const C = 2 * Math.PI * 84;
    const col = STAGE_COLOR[r.stage] || "#9AA1AD";
    const manual = has(this._soll[r.id]) || !!r.manual;
    return `<div class="ringrow">
      <button class="big" data-act="soll:-1" aria-label="Solltemperatur senken">–</button>
      <div class="ring"><svg viewBox="0 0 200 200" role="img" aria-label="${esc(r.name)}: ${has(ist) ? num(ist) : "–"} Grad, Soll ${has(t) ? num(t) : "–"}">
        <circle cx="100" cy="100" r="84" fill="none" class="rt" stroke-width="12"/>
        <circle cx="100" cy="100" r="84" fill="none" stroke="${col}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(p * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 100 100)"/>
      </svg><div class="rv"><div class="rn">${has(ist) ? num(ist) : "–"}°</div>
        <div class="rs">${manual ? "Manuell" : "Soll"} <b>${has(t) ? `${num(t)}°` : "–"}</b></div>${r.reason === "vacation" ? `<div class="rs2" style="color:${VAC_COLOR}">Urlaub</div>` : r.stage ? `<div class="rs2" style="color:${col}">${STAGE_LABEL[r.stage]}</div>` : ""}</div></div>
      <button class="big" data-act="soll:1" aria-label="Solltemperatur erhöhen">+</button>
    </div>`;
  }

  _banners(r) {
    let out = "";
    if (r.manual) {
      const m = r.manual;
      const until = m.until ? `bis ${this._fmtNext(m.until)}` : m.mode === "keep" ? "bis du zurückstellst" : "bis zum nächsten Wechsel";
      out += `<div class="ban manual"><span>Von Hand ${num(m.target)}° ${esc(until)} · Plan wäre ${has(r.target) ? `${num(r.target)}°` : "–"}</span>
        <button class="link" data-act="manual-reset">Zurück zum Plan</button></div>`;
    }
    if (r.underheat) {
      out += `<div class="ban slow"><b>Wird seit ${this._dur(this._openMin(r.underheat_since))} nicht warm</b> – ${num(r.current_temperature)} statt ${num(this._target(r))} °C<div class="bs">${esc(r.underheat_hint || "")}</div></div>`;
    }
    if (r.paused || r.window_alert) {
      const min = this._openMin(r.window_open_since);
      const rec = r.airing_minutes;
      const over = rec && min >= rec;
      const pct = rec ? Math.min(100, (min / rec) * 100) : 100;
      out += `<div class="ban air ${over ? "over" : ""}"><b>${over ? `Lüftet seit ${min} min – bitte schließen` : `Lüftet seit ${min} min`}</b>
        <div class="bs">${rec ? `bei ${num(((this._data.outdoor || {}).temperature) ?? 0)} °C draußen reichen ${rec} min` : "Heizung pausiert, solange ein Fenster offen ist"}</div>
        <div class="bar"><span style="width:${pct}%"></span></div></div>`;
    }
    if (r.humidity_alert) out += `<div class="ban air"><b>Luftfeuchte hoch – bitte lüften</b></div>`;
    return out;
  }

  _stats(r) {
    const humC = !has(r.current_humidity) ? "" : r.current_humidity >= 65 ? "color:var(--error-color,#d93f3f)" : "";
    const cell = (l, v, style = "") => `<div class="stat"><div class="sl">${l}</div><div class="sv" style="${style}">${v}</div></div>`;
    const nx = r.next_change ? cell(`Ab ${this._fmtNext(r.next_change)}`, STAGE_LABEL[r.next_stage] || "–") : cell("Nächster Wechsel", "–");
    const bat = has(r.battery) ? cell("Batterie", `${num(r.battery, 0)} %`, r.problems && r.problems.includes("battery") ? "color:var(--error-color,#d93f3f)" : "") : cell("Taupunkt", has(r.dew_point) ? `${num(r.dew_point)}°` : "–");
    return `<div class="stats">
      ${cell("Feuchte", has(r.current_humidity) ? `${num(r.current_humidity, 0)} %` : "–", humC)}
      ${has(r.battery) ? cell("Taupunkt", has(r.dew_point) ? `${num(r.dew_point)}°` : "–") : cell("Fernmessung", r.remote_measurement ? "an" : r.remote_measurement === false ? "aus" : "–")}
      ${cell("Ventil", has(r.valve) ? `${num(r.valve, 0)} %` : "–")}
      ${cell("Heute geheizt", has(r.heating_hours_today)
        ? `${num(r.heating_hours_today)} h${has(r.valve_hours_today) && r.heating_hours_today > 0 ? `<div class="ss">≈ ${num(r.valve_hours_today)} h voll offen</div>` : ""}`
        : "–")}
      ${nx}
      ${bat}
    </div>`;
  }

  _roomView() {
    const r = this._data.rooms.find((x) => x.id === this._roomId) || this._data.rooms[0];
    const nt = r.next_change ? this._fmtNext(r.next_change) : "";
    const quick = STAGES.map((s) => {
      const on = r.manual && r.manual.mode === "next" && Math.abs(r.manual.target - r.temps[s]) < 0.05;
      return `<button class="qs ${on ? "on" : ""}" style="--c:${STAGE_COLOR[s]}" data-act="quick:${s}" aria-pressed="${!!on}">${STAGE_LABEL[s]}</button>`;
    }).join("");
    const tabs = [["plan", "Wochenplan"], ["hist", "Verlauf"]].concat(this._admin ? [["setup", "Einrichtung"]] : []);
    const tab = tabs.some(([k]) => k === this._tab) ? this._tab : "plan";
    let body = "";
    if (tab === "plan") body = this._plan(r);
    else if (tab === "hist") body = this._history(r);
    else body = this._setup(r);
    return `${this._strip(r.id)}
      <div class="split">
        <section class="card side">
          <div class="rh"><h2>${esc(r.name)}</h2>${this._status(r)}</div>
          ${this._ring(r)}
          ${this._banners(r)}
          <div class="quick">${quick}</div>
          <div class="hint">Schnellwahl gilt bis zum nächsten Wechsel${nt ? ` (${esc(nt)})` : ""}</div>
          <div class="row"><span>Plan aktiv</span>${this._switch("plan-toggle", r.active, "Plan aktiv")}</div>
          ${this._stats(r)}
        </section>
        <section class="card main">
          <div class="tabs" role="tablist">${tabs
            .map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? "on" : ""}" data-act="tab:${k}">${l}</button>`)
            .join("")}</div>
          ${body}
        </section>
      </div>`;
  }

  // ------------------------------------------------------------------ Wochenplan

  _links(r) {
    if (!this._link[r.id]) {
      const p = r.program;
      this._link[r.id] = { wd: WEEKDAYS.every((d) => same(p[d], p.mon)), we: same(p.sat, p.sun) };
    }
    return this._link[r.id];
  }

  _plan(r) {
    const today = todayKey();
    const day = this._day || today;
    const link = this._links(r);
    const nowPct = ((new Date().getHours() * 60 + new Date().getMinutes()) / 1440) * 100;
    const week = DAYS.map((dd) => {
      const blocks = this._draft && (dd === day || this._groupOf(dd, link).includes(day)) ? this._draft : r.program[dd];
      const segs = blocks
        .map((b, i) => {
          const a = toMin(b.start);
          const e = i + 1 < blocks.length ? toMin(blocks[i + 1].start) : 1440;
          return `<span class="seg" style="left:${a / 14.4}%;width:${(e - a) / 14.4}%;background:${STAGE_COLOR[b.stage]}" title="${b.start}–${e === 1440 ? "24:00" : fromMin(e)} ${STAGE_LABEL[b.stage]}"></span>`;
        })
        .join("");
      const inGroup = this._groupOf(day, link).includes(dd);
      return `<button class="day ${dd === day ? "sel" : inGroup ? "grp" : ""} ${dd === today ? "today" : ""}" data-act="day:${dd}" aria-label="${DAY_LONG[dd]} bearbeiten">
        <span class="dl">${DAY_SHORT[dd]}</span><span class="dbar">${segs}${dd === today ? `<span class="now" style="left:${nowPct}%"></span>` : ""}</span></button>`;
    }).join("");
    const legend = STAGES.map((s) => `<span><span class="dot sq" style="background:${STAGE_COLOR[s]}"></span>${STAGE_LABEL[s]} ${num(r.temps[s])}°</span>`).join("");
    return `<div class="week">${week}
        <div class="scale"><span></span><span class="ticks"><i style="left:0">0</i><i style="left:25%">6</i><i style="left:50%">12</i><i style="left:75%">18</i><i style="left:100%">24 Uhr</i></span></div>
      </div>
      <div class="legend">${legend}<span class="muted">Feiertage wie Sonntag${r.school_weekend ? " · Ferien wie Samstag" : ""}</span></div>
      ${this._admin ? this._editor(r, day, link) : ""}`;
  }

  _groupOf(day, link) {
    if (link.wd && WEEKDAYS.includes(day)) return WEEKDAYS;
    if (link.we && WEEKEND.includes(day)) return WEEKEND;
    return [day];
  }

  _editor(r, day, link) {
    const blocks = this._draft || r.program[day];
    const group = this._groupOf(day, link);
    const name = group.length === 5 ? "Mo–Fr" : group.length === 2 ? "Sa–So" : DAY_LONG[day];
    // große Leiste mit ziehbaren Übergängen
    const segs = blocks
      .map((b, i) => {
        const a = toMin(b.start);
        const e = i + 1 < blocks.length ? toMin(blocks[i + 1].start) : 1440;
        return `<span class="bseg" data-seg="${i}" style="left:${a / 14.4}%;width:${(e - a) / 14.4}%;background:${STAGE_COLOR[b.stage]}"><span>${e - a >= 150 ? `${STAGE_LABEL[b.stage]} ${b.start}` : ""}</span></span>`;
      })
      .join("");
    const handles = blocks
      .map((b, i) => (i === 0 ? "" : `<button class="hdl" data-handle="${i}" style="left:${toMin(b.start) / 14.4}%" aria-label="Wechsel ${b.start} verschieben (Pfeiltasten: 15 Minuten)"><span>${b.start}</span></button>`))
      .join("");
    const rows = blocks
      .map(
        (b, i) => `<div class="brow">
          ${i === 0 ? `<span class="t0">00:00</span>` : `<input type="time" class="time" step="900" data-field="blk-time:${i}" value="${b.start}" aria-label="Beginn">`}
          <span class="sgroup">${STAGES.map((s) => `<button class="sbtn ${b.stage === s ? "on" : ""}" style="--c:${STAGE_COLOR[s]}" data-act="stage:${i}:${s}">${STAGE_LABEL[s]}</button>`).join("")}</span>
          ${i === 0 ? `<span class="ib"></span>` : `<button class="icon" data-act="blk-del:${i}" aria-label="Zeitblock löschen"><ha-icon icon="mdi:close"></ha-icon></button>`}
        </div>`
      )
      .join("");
    const others = this._data.rooms.filter((x) => x.id !== r.id);
    return `<div class="editor">
      <div class="et"><b>${name} bearbeiten</b>${this._draft ? `<span class="muted small">nicht gespeichert</span>` : `<span class="muted small">Übergänge ziehen</span>`}</div>
      <div class="bigbar" id="bigbar">${segs}${handles}</div>
      ${rows}
      <button class="add" data-act="blk-add"><ha-icon icon="mdi:plus"></ha-icon>Zeitblock</button>
      <div class="links">
        <button class="tg ${link.wd ? "on" : ""}" data-act="link:wd" aria-pressed="${link.wd}">Mo–Fr gleich</button>
        <button class="tg ${link.we ? "on" : ""}" data-act="link:we" aria-pressed="${link.we}">Sa–So gleich</button>
        <span class="grow"></span>
        <button class="btn" data-act="draft-cancel" ${this._draft ? "" : "disabled"}>Verwerfen</button>
        <button class="btn primary" data-act="draft-save" ${this._draft ? "" : "disabled"}>Speichern</button>
      </div>
      ${others.length ? `<details class="copyr"><summary>Wochenplan auf andere Räume übertragen</summary><div class="wrap">${others
        .map((x) => `<button class="pill sm ${this._copyRooms.has(x.id) ? "on" : ""}" data-act="copyroom:${x.id}">${esc(x.name)}</button>`)
        .join("")}<button class="btn sm" data-act="copyrooms" ${this._copyRooms.size ? "" : "disabled"}>Übertragen</button></div></details>` : ""}
    </div>`;
  }

  _dragStart(e) {
    const h = e.target.closest && e.target.closest("[data-handle]");
    if (!h) return;
    const r = this._room();
    const day = this._day || todayKey();
    this._draft = this._draft || JSON.parse(JSON.stringify(r.program[day]));
    const i = +h.dataset.handle;
    const bar = this.shadowRoot.getElementById("bigbar");
    const rect = bar.getBoundingClientRect();
    this._dragging = true;
    h.setPointerCapture(e.pointerId);
    e.preventDefault();
    const move = (ev) => this._moveHandle(i, ((ev.clientX - rect.left) / rect.width) * 1440, false);
    const up = () => {
      h.removeEventListener("pointermove", move);
      h.removeEventListener("pointerup", up);
      h.removeEventListener("pointercancel", up);
      this._dragging = false;
      this._render();
    };
    h.addEventListener("pointermove", move);
    h.addEventListener("pointerup", up);
    h.addEventListener("pointercancel", up);
  }

  // Übergang i auf Minute m setzen (auf 15 min gerastet, zwischen den Nachbarn)
  _moveHandle(i, m, rerender = true) {
    const bl = this._draft;
    const lo = toMin(bl[i - 1].start) + SNAP;
    const hi = (i + 1 < bl.length ? toMin(bl[i + 1].start) : 1440) - SNAP;
    const v = Math.min(hi, Math.max(lo, Math.round(m / SNAP) * SNAP));
    bl[i].start = fromMin(v);
    if (rerender) return this._render();
    // beim Ziehen nur die Leiste anpassen, nicht neu aufbauen
    const bar = this.shadowRoot.getElementById("bigbar");
    if (!bar) return;
    bl.forEach((b, k) => {
      const seg = bar.querySelector(`[data-seg="${k}"]`);
      const a = toMin(b.start);
      const e = k + 1 < bl.length ? toMin(bl[k + 1].start) : 1440;
      if (seg) {
        seg.style.left = `${a / 14.4}%`;
        seg.style.width = `${(e - a) / 14.4}%`;
        seg.firstElementChild.textContent = e - a >= 150 ? `${STAGE_LABEL[b.stage]} ${b.start}` : "";
      }
    });
    const h = bar.querySelector(`[data-handle="${i}"]`);
    if (h) {
      h.style.left = `${v / 14.4}%`;
      h.firstElementChild.textContent = bl[i].start;
    }
  }

  _onKey(e) {
    const h = e.target.closest && e.target.closest("[data-handle]");
    if (h && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      const r = this._room();
      const day = this._day || todayKey();
      this._draft = this._draft || JSON.parse(JSON.stringify(r.program[day]));
      const i = +h.dataset.handle;
      this._moveHandle(i, toMin(this._draft[i].start) + (e.key === "ArrowRight" ? SNAP : -SNAP));
    }
  }

  // ------------------------------------------------------------------ Einrichtung (pro Raum)

  _setup(r) {
    if (!this._cfg) {
      this._loadCfg();
      return `<div class="empty">Lade Einrichtung …</div>`;
    }
    const cfgRoom = this._cfg.rooms.find((x) => x.id === r.id);
    if (!cfgRoom) return `<div class="empty">Lade Einrichtung …</div>`;
    const steps = `${STAGES.map((s) => this._stepper(`temp:${s}`, num(r.temps[s]), "°C", STAGE_LABEL[s])).join("")}
      ${this._stepper("lead", r.lead, "min", "Vorheizen", "wärmere Stufe so viel früher")}
      ${r.has_windows ? `${this._stepper("wopen", fmtDur(r.window_open_delay), "", "Fenster offen bis Pause")}${this._stepper("wclose", fmtDur(r.window_close_delay), "", "Fenster zu bis Weiterheizen")}` : ""}
      ${r.offset_entity ? this._stepper("offset", `${r.offset > 0 ? "+" : ""}${has(r.offset) ? num(r.offset) : "–"}`, "K", "Offset am Thermostat", r.remote_measurement ? (Number(r.offset) !== 0 ? "<b style='color:var(--error-color,#d93f3f)'>Bei Fernmessung verfälscht ein Offset ≠ 0 die Regelung</b>" : "Fernmessung an – bleibt bei 0") : "korrigiert die Messung am Thermostat") : ""}`;
    return `<div class="setup">
      <div class="sblock"><h3>Temperaturen &amp; Zeiten</h3>${steps}</div>
      <div class="sblock">${this._roomForm(cfgRoom)}</div>
    </div>`;
  }

  // ------------------------------------------------------------------ Einstellungen (Haus)

  _settings() {
    if (!this._admin) return `<div class="card empty">Einstellungen sind nur für Administratoren.</div>`;
    if (!this._cfg) {
      this._loadCfg();
      return `<div class="empty">Lade Einstellungen …</div>`;
    }
    const c = this._cfg.candidates;
    const o = this._cfg.options;
    const pres = new Set(o.presence_entities || []);
    const persons = c.person
      .map((p) => {
        const here = this._hass.states[p.entity_id] && this._hass.states[p.entity_id].state === "home";
        return `<button class="pill sm ${pres.has(p.entity_id) ? "on" : ""}" data-act="person:${p.entity_id}">${esc(p.name)}${pres.has(p.entity_id) ? ` · ${here ? "da" : "weg"}` : ""}</button>`;
      })
      .join("");
    const rec = this._cfg.recipients
      .map((r) => {
        if (this._recEdit === r.id) return this._recipientForm(r);
        const d = r.data;
        const action = c.notify.find((n) => n.entity_id === d.notify_action);
        return `<div class="row"><div><b>${esc(r.title)}</b><div class="muted small">${esc(action ? action.name : d.notify_action)}${d.person_entity && d.only_when_home !== false ? " · nur wenn zu Hause" : ""}</div></div>
          <span class="rowr"><span class="muted small" style="white-space:nowrap">${(d.alerts || []).length} ${(d.alerts || []).length === 1 ? "Hinweisart" : "Hinweisarten"}</span>
          <button class="icon" data-act="rec-edit:${r.id}" aria-label="${esc(r.title)} bearbeiten"><ha-icon icon="mdi:pencil"></ha-icon></button></span></div>`;
      })
      .join("");
    const rooms = this._data.rooms
      .map(
        (r, i, a) => `<div class="row"><span class="rowl">
            <button class="icon" data-act="order:${r.id}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(r.name)} nach oben"><ha-icon icon="mdi:chevron-up"></ha-icon></button>
            <button class="icon" data-act="order:${r.id}:1" ${i === a.length - 1 ? "disabled" : ""} aria-label="${esc(r.name)} nach unten"><ha-icon icon="mdi:chevron-down"></ha-icon></button>
            ${esc(r.name)}</span>
          <button class="link" data-act="room-setup:${r.id}">Einrichten ›</button></div>`
      )
      .join("");
    const auto = o.airing_auto !== false;
    return `<div class="grid">
      <section class="card sec">
        <h2>Anwesenheit</h2>
        <div class="row"><div><div>Wer wohnt hier?</div><div class="muted small">Sind alle weg, wird auf Eco abgesenkt</div></div><span class="wrap">${persons || '<span class="muted small">Keine Personen</span>'}</span></div>
        ${this._stepper("opt:away_delay", Number(o.away_delay || 0), "min", "Absenken nach", "damit kurze Wege nichts auslösen")}
        ${this._stepper("opt:vacation_temp", num(o.vacation_temp ?? 16), "°C", "Urlaubstemperatur", "gilt in allen Räumen, solange Urlaub an ist")}
        <div class="row"><div><div>Handänderung gilt</div><div class="muted small">am Thermostat, in einer App oder mit – / +</div></div>${this._select("opt:manual_hold", MANUAL_HOLD, o.manual_hold || "next", { allowEmpty: false })}</div>
      </section>
      <section class="card sec">
        <h2>Feiertage &amp; Ferien</h2>
        <div class="row"><div><div>Feiertage</div><div class="muted small">gelten wie Sonntag</div></div>${this._select("opt:holiday_entity", c.holiday, o.holiday_entity)}</div>
        <div class="row"><div><div>Schulferien</div><div class="muted small">Mo–Fr Samstagsplan in Räumen mit dieser Option</div></div>${this._select("opt:school_holiday_entity", c.calendar, o.school_holiday_entity)}</div>
        <div class="row"><div><div>Sommerpflege Ventile</div><div class="muted small">Mai–Sept. mittwochs 11 Uhr 3 min ganz öffnen</div></div>${this._switch("opt-toggle:valve_exercise", !!o.valve_exercise, "Sommerpflege Ventile")}</div>
      </section>
      <section class="card sec">
        <h2>Lüften &amp; Hinweise</h2>
        <div class="row"><div>Außentemperatur</div>${this._select("opt:outdoor_temperature_entity", c.temperature, o.outdoor_temperature_entity)}</div>
        <div class="row"><div>Außenfeuchte</div>${this._select("opt:outdoor_humidity_entity", c.humidity, o.outdoor_humidity_entity)}</div>
        <div class="row"><div><div>Lüftdauer nach Außentemperatur</div><div class="muted small">≤0 °C 5 min · ≤5 °C 8 · ≤10 °C 10 · ≤15 °C 15 · sonst 20 min</div></div>${this._switch("opt-toggle:airing_auto", auto, "Lüftdauer nach Außentemperatur")}</div>
        ${auto ? "" : this._stepper("opt:window_alert_minutes", Number(o.window_alert_minutes), "min", "Fenster offen: erinnern nach")}
        ${this._stepper("opt:window_alert_below", num(o.window_alert_below), "°C", "Nur wenn draußen unter")}
        ${this._stepper("opt:humidity_threshold", Number(o.humidity_threshold), "%", "Lüften bei Feuchte über")}
        ${this._stepper("opt:humidity_minutes", Number(o.humidity_minutes), "min", "…mindestens")}
        <div class="row"><div>Ruhezeit</div><span class="wrap"><input type="time" class="time" data-field="opt:quiet_start" value="${esc(String(o.quiet_start).slice(0, 5))}"> bis
          <input type="time" class="time" data-field="opt:quiet_end" value="${esc(String(o.quiet_end).slice(0, 5))}"></span></div>
      </section>
      <section class="card sec">
        <h2>Empfänger</h2>
        ${rec || '<div class="muted small row">Noch keine Empfänger – Hinweise erscheinen dann nur hier und als Sensoren.</div>'}
        ${this._recEdit === "new" ? this._recipientForm(null) : `<button class="add" data-act="rec-edit:new"><ha-icon icon="mdi:plus"></ha-icon>Empfänger</button>`}
        ${this._stepper("opt:battery_low", Number(o.battery_low || 20), "%", "Störung bei Batterie unter", "Thermostat und Raumfühler")}
        <div class="row"><div><div>Zusätzlich Skript</div><div class="muted small">bekommt title, message, tag, url</div></div>${this._select("opt:notify_script", c.script, o.notify_script)}</div>
      </section>
      <section class="card sec">
        <h2>Räume</h2>
        ${rooms}
        ${this._addRoom ? this._roomForm(null) : `<button class="add" data-act="add-room"><ha-icon icon="mdi:plus"></ha-icon>Raum hinzufügen</button>`}
      </section>
    </div>`;
  }

  _select(field, list, value, { empty = "– keiner –", allowEmpty = true } = {}) {
    const opts = (allowEmpty ? [`<option value="">${empty}</option>`] : [])
      .concat(
        list.map((i) => `<option value="${esc(i.entity_id)}" ${i.entity_id === value ? "selected" : ""}>${esc(i.name)}${i.area ? ` · ${esc(i.area)}` : ""}</option>`)
      );
    if (value && !list.some((i) => i.entity_id === value)) opts.push(`<option value="${esc(value)}" selected>${esc(value)}</option>`);
    return `<select data-field="${field}">${opts.join("")}</select>`;
  }

  _switch(act, on, label) {
    return `<button class="sw ${on ? "on" : ""}" data-act="${act}" role="switch" aria-checked="${on ? "true" : "false"}" aria-label="${esc(label)}"><span></span></button>`;
  }

  _stepper(key, value, unit, label, hint = "") {
    return `<div class="row"><div><div>${label}</div>${hint ? `<div class="muted small">${hint}</div>` : ""}</div>
      <span class="stepper"><button class="round" data-act="step:${key}:-1" aria-label="${esc(label)} verringern"><ha-icon icon="mdi:minus"></ha-icon></button>
      <b>${value}${unit ? ` <small>${unit}</small>` : ""}</b>
      <button class="round" data-act="step:${key}:1" aria-label="${esc(label)} erhöhen"><ha-icon icon="mdi:plus"></ha-icon></button></span></div>`;
  }

  _recipientForm(rec) {
    const c = this._cfg.candidates;
    if (!this._form || this._form.kind !== "recipient" || this._form.id !== (rec ? rec.id : "new")) {
      const d = rec ? rec.data : {};
      this._form = { kind: "recipient", id: rec ? rec.id : "new", data: { notify_action: d.notify_action || "", person_entity: d.person_entity || "", only_when_home: d.only_when_home !== false, alerts: d.alerts || ["window", "humidity", "problem", "underheat"] } };
    }
    const f = this._form.data;
    return `<div class="form">
      <label>Handy / Benachrichtigung${this._select("form:notify_action", c.notify, f.notify_action, { empty: "– auswählen –" })}</label>
      <label>Person (für „nur wenn zu Hause“)${this._select("form:person_entity", c.person, f.person_entity)}</label>
      <div class="row"><span>Nur wenn diese Person zu Hause ist</span>${this._switch("form-toggle:only_when_home", f.only_when_home, "Nur wenn zu Hause")}</div>
      <div class="row"><span>Hinweise</span><span class="wrap">
        <button class="pill sm ${f.alerts.includes("window") ? "on" : ""}" data-act="form-alert:window">Fenster offen</button>
        <button class="pill sm ${f.alerts.includes("humidity") ? "on" : ""}" data-act="form-alert:humidity">Luftfeuchte</button>
        <button class="pill sm ${f.alerts.includes("problem") ? "on" : ""}" data-act="form-alert:problem">Störungen</button>
        <button class="pill sm ${f.alerts.includes("underheat") ? "on" : ""}" data-act="form-alert:underheat">Raum wird nicht warm</button></span></div>
      <div class="actions">${rec ? `<button class="btn danger" data-act="rec-del:${rec.id}">Entfernen</button><span class="grow"></span>` : ""}
        <button class="btn" data-act="form-cancel">Abbrechen</button><button class="btn primary" data-act="rec-save">Speichern</button></div>
    </div>`;
  }

  _roomForm(cfgRoom) {
    const c = this._cfg.candidates;
    const id = cfgRoom ? cfgRoom.id : "new";
    if (!this._form || this._form.kind !== "room" || this._form.id !== id) {
      const d = cfgRoom ? cfgRoom.data : {};
      this._form = {
        kind: "room", id, dirty: false,
        data: { name: d.name || "", slug: d.slug || "", climate_entity: d.climate_entity || "", window_entities: [...(d.window_entities || [])], temperature_entity: d.temperature_entity || "", humidity_entity: d.humidity_entity || "", offset_entity: d.offset_entity || "", school_holidays_weekend: !!d.school_holidays_weekend },
      };
    }
    const f = this._form.data;
    const sug = (c.suggest && c.suggest[f.climate_entity]) || {};
    const winSel = new Set(f.window_entities);
    const area = (c.climate.find((x) => x.entity_id === f.climate_entity) || {}).area_id;
    const wins = [...c.window].sort((a, b) => (b.area_id === area) - (a.area_id === area));
    return `<section class="sec">
      <h2>${cfgRoom ? "Geräte" : "Raum hinzufügen"}</h2>
      <div class="form">
        <label>Thermostat${this._select("form:climate_entity", c.climate, f.climate_entity, { empty: "– auswählen –" })}</label>
        <label>Name<input data-field="form:name" value="${esc(f.name)}" placeholder="${esc(sug.name || "z. B. Wohnzimmer")}"></label>
        ${cfgRoom ? `<div class="muted small">Kennung <code>${esc(f.slug)}</code> → <code>sensor.heating_manager_${esc(f.slug)}_stage</code></div>`
          : `<label>Kennung für Entity-IDs (englisch)<input data-field="form:slug" value="${esc(f.slug)}" placeholder="z. B. living_room"></label>`}
        <div class="lbl">Fensterkontakte</div>
        <div class="wrap">${wins.map((w) => `<button class="pill sm ${winSel.has(w.entity_id) ? "on" : ""}" data-act="form-win:${w.entity_id}">${esc(w.name)}${w.area ? ` · ${esc(w.area)}` : ""}</button>`).join("") || '<span class="muted small">Keine Fensterkontakte gefunden</span>'}</div>
        <label>Temperaturfühler (Anzeige)${this._select("form:temperature_entity", c.temperature, f.temperature_entity)}</label>
        <label>Feuchtefühler (Anzeige)${this._select("form:humidity_entity", c.humidity, f.humidity_entity)}</label>
        <label>Offset-Entität${this._select("form:offset_entity", c.number, f.offset_entity, { empty: "automatisch am Thermostat" })}</label>
        <div class="row"><div><div>Schulferien = Wochenende</div><div class="muted small">Mo–Fr in den Ferien gilt der Samstagsplan</div></div>${this._switch("form-toggle:school_holidays_weekend", f.school_holidays_weekend, "Schulferien wie Wochenende")}</div>
        <div class="actions">${cfgRoom ? `<button class="btn danger" data-act="room-del">Raum entfernen</button><span class="grow"></span>` : `<button class="btn" data-act="form-cancel">Abbrechen</button>`}
          <button class="btn primary" data-act="room-save" ${this._form.dirty || !cfgRoom ? "" : "disabled"}>${cfgRoom ? "Änderungen speichern" : "Raum anlegen"}</button></div>
        ${cfgRoom ? `<div class="muted small">Beim Speichern lädt die Heizung kurz neu.</div>` : ""}
      </div>
    </section>`;
  }

  // ------------------------------------------------------------------ Bedienung

  _room() {
    return this._data.rooms.find((r) => r.id === this._roomId);
  }

  _openRoom(id, tab) {
    if (id !== this._roomId) {
      this._draft = null;
      this._day = null;
      this._copyRooms.clear();
      this._form = null;
    }
    this._view = "room";
    this._roomId = id;
    if (tab) this._tab = tab;
    if (this._tab === "setup") this._loadCfg();
    this._render();
  }

  _sendSoll(r, v) {
    this._soll[r.id] = v;
    this._render();
    clearTimeout(this._sollT);
    this._sollT = setTimeout(async () => {
      const val = this._soll[r.id];
      const ok = await this._ws({ type: "heating_manager/set_manual", room_id: r.id, target: val });
      delete this._soll[r.id];
      if (ok) this._toast(Math.abs(val - r.target) < 0.05 ? "Zurück zum Plan" : `Von Hand ${num(val)}°`);
      this._render();
    }, 700);
  }

  async _saveDraft() {
    const r = this._room();
    const day = this._day || todayKey();
    const blocks = this._draft.slice().sort((x, y) => toMin(x.start) - toMin(y.start));
    const program = JSON.parse(JSON.stringify(r.program));
    this._groupOf(day, this._links(r)).forEach((x) => (program[x] = JSON.parse(JSON.stringify(blocks))));
    const draft = this._draft;
    this._draft = null;
    const ok = await this._ws({ type: "heating_manager/set_program", room_id: r.id, program }, { toast: "Wochenplan gespeichert" });
    if (!ok) this._draft = draft;
    this._render();
  }

  async _onClick(e) {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const [act, a, b] = el.dataset.act.split(":");
    const d = this._data;
    switch (act) {
      case "view":
        this._view = a;
        if (a === "settings") this._loadCfg();
        this._draft = null;
        this._form = null;
        this._recEdit = null;
        this._addRoom = false;
        return this._render();
      case "room":
        return this._openRoom(a);
      case "room-setup":
        return this._openRoom(a, "setup");
      case "tab":
        this._tab = a;
        this._form = null;
        if (a === "setup") this._loadCfg();
        return this._render();
      case "add-room":
        this._view = "settings";
        this._addRoom = true;
        this._form = null;
        this._loadCfg();
        return this._render();
      case "day":
        this._day = a;
        this._draft = null;
        return this._render();
      case "soll": {
        const r = this._room();
        const base = this._target(r);
        return this._sendSoll(r, Math.min(30, Math.max(5, Math.round((Number(base) + 0.5 * Number(a)) * 2) / 2)));
      }
      case "quick": {
        const r = this._room();
        return this._ws({ type: "heating_manager/set_manual", room_id: r.id, stage: a }, { toast: `${STAGE_LABEL[a]} bis zum nächsten Wechsel` });
      }
      case "manual-reset":
        return this._ws({ type: "heating_manager/reset_manual", room_id: this._roomId }, { toast: "Zurück zum Plan" });
      case "plan-toggle": {
        const r = this._room();
        return this._ws({ type: "heating_manager/set_room", room_id: r.id, active: !r.active }, { toast: r.active ? "Plan aus" : "Plan an" });
      }
      case "stage":
      case "blk-del":
      case "blk-add": {
        const r = this._room();
        const day = this._day || todayKey();
        this._draft = this._draft || JSON.parse(JSON.stringify(r.program[day]));
        if (act === "stage") this._draft[+a].stage = b;
        if (act === "blk-del") this._draft.splice(+a, 1);
        if (act === "blk-add") {
          // längsten Block teilen
          let best = 0, len = 0;
          this._draft.forEach((x, i) => {
            const l = (i + 1 < this._draft.length ? toMin(this._draft[i + 1].start) : 1440) - toMin(x.start);
            if (l > len) { len = l; best = i; }
          });
          const mid = toMin(this._draft[best].start) + Math.round(len / 2 / SNAP) * SNAP;
          const cur = this._draft[best].stage;
          this._draft.splice(best + 1, 0, { start: fromMin(mid), stage: cur === "comfort" ? "eco" : "comfort" });
        }
        return this._render();
      }
      case "draft-cancel":
        this._draft = null;
        return this._render();
      case "draft-save":
        return this._saveDraft();
      case "link": {
        const r = this._room();
        const link = this._links(r);
        const group = a === "wd" ? WEEKDAYS : WEEKEND;
        if (link[a]) {
          link[a] = false;
          return this._render();
        }
        const day = this._day && group.includes(this._day) ? this._day : group[0];
        const src = this._draft && (this._day || todayKey()) === day ? this._draft : r.program[day];
        const differ = group.some((x) => !same(r.program[x], src));
        if (differ && !confirm(`Plan von ${DAY_LONG[day]} für ${a === "wd" ? "Mo–Fr" : "Sa–So"} übernehmen?`)) return;
        link[a] = true;
        this._day = day;
        if (differ) {
          this._draft = JSON.parse(JSON.stringify(src));
          return this._saveDraft();
        }
        return this._render();
      }
      case "copyroom":
        this._copyRooms.has(a) ? this._copyRooms.delete(a) : this._copyRooms.add(a);
        return this._render();
      case "copyrooms": {
        const src = this._room();
        const names = d.rooms.filter((r) => this._copyRooms.has(r.id)).map((r) => r.name).join(", ");
        if (!confirm(`Wochenplan von ${src.name} für ${names} übernehmen? Deren bisherige Pläne werden ersetzt.`)) return;
        const ok = await this._ws({ type: "heating_manager/copy_program", source_room_id: src.id, target_room_ids: [...this._copyRooms] }, { toast: "Wochenplan übertragen" });
        if (ok) {
          this._copyRooms.forEach((id) => delete this._link[id]);
          this._copyRooms.clear();
        }
        return this._render();
      }
      case "hist-reload":
        this._hist = {};
        return this._render();
      case "vac-toggle": {
        const on = !(d.vacation && d.vacation.active);
        const vt = num((d.vacation && d.vacation.temperature) ?? 16);
        return this._ws({ type: "heating_manager/set_vacation", active: on }, { toast: on ? `Urlaub an – alle Räume ${vt} °C` : "Urlaub aus" });
      }
      case "person": {
        const set = new Set(this._cfg.options.presence_entities || []);
        set.has(a) ? set.delete(a) : set.add(a);
        return this._ws({ type: "heating_manager/options_set", options: { presence_entities: [...set] } }, { cfg: true, toast: "Gespeichert" });
      }
      case "opt-toggle": {
        const cur = a === "airing_auto" ? this._cfg.options[a] !== false : !!this._cfg.options[a];
        return this._ws({ type: "heating_manager/options_set", options: { [a]: !cur } }, { cfg: true, toast: "Gespeichert" });
      }
      case "step":
        return this._step(a, b, +el.dataset.act.split(":").pop());
      case "order": {
        const ids = d.rooms.map((r) => r.id);
        const i = ids.indexOf(a);
        const j = i + Number(b);
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        return this._ws({ type: "heating_manager/set_order", order: ids });
      }
      case "rec-edit":
        this._recEdit = a;
        this._form = null;
        return this._render();
      case "form-cancel":
        this._recEdit = null;
        this._addRoom = false;
        this._form = null;
        return this._render();
      case "form-toggle":
        this._form.data[a] = !this._form.data[a];
        this._form.dirty = true;
        return this._render();
      case "form-alert": {
        const al = new Set(this._form.data.alerts);
        al.has(a) ? al.delete(a) : al.add(a);
        this._form.data.alerts = [...al];
        return this._render();
      }
      case "form-win": {
        const w = new Set(this._form.data.window_entities);
        w.has(a) ? w.delete(a) : w.add(a);
        this._form.data.window_entities = [...w];
        this._form.dirty = true;
        return this._render();
      }
      case "rec-save": {
        const res = await this._ws({ type: "heating_manager/subentry_save", subentry_type: "recipient", ...(this._form.id !== "new" ? { subentry_id: this._form.id } : {}), data: this._form.data }, { cfg: true, toast: "Empfänger gespeichert" });
        if (res) {
          this._recEdit = null;
          this._form = null;
          this._render();
        }
        return;
      }
      case "rec-del": {
        if (!confirm("Diesen Empfänger entfernen?")) return;
        const res = await this._ws({ type: "heating_manager/subentry_delete", subentry_id: a }, { cfg: true, toast: "Empfänger entfernt" });
        if (res) {
          this._recEdit = null;
          this._form = null;
          this._render();
        }
        return;
      }
      case "room-save": {
        const isNew = this._form.id === "new";
        const res = await this._ws({ type: "heating_manager/subentry_save", subentry_type: "room", ...(isNew ? {} : { subentry_id: this._form.id }), data: this._form.data }, { cfg: true, toast: isNew ? "Raum angelegt" : "Raum gespeichert" });
        if (res) {
          this._form = null;
          if (isNew) {
            this._addRoom = false;
            if (res.subentry_id) {
              this._view = "room";
              this._roomId = res.subentry_id;
              this._tab = "setup";
            }
          }
          this._render();
        }
        return;
      }
      case "room-del": {
        const name = this._form.data.name;
        if (!confirm(`Raum „${name}“ entfernen? Wochenplan und Einstellungen dieses Raums gehen verloren. Das Thermostat behält seinen letzten Wert.`)) return;
        const res = await this._ws({ type: "heating_manager/subentry_delete", subentry_id: this._form.id }, { cfg: true, toast: "Raum entfernt" });
        if (res) {
          this._form = null;
          this._view = "overview";
          this._render();
        }
        return;
      }
    }
  }

  _step(kind, key, dir) {
    if (kind === "opt") {
      const o = this._cfg.options;
      const cfg = {
        away_delay: [5, 0, 240], battery_low: [5, 5, 50], window_alert_minutes: [1, 1, 180], window_alert_below: [0.5, -20, 30],
        humidity_threshold: [1, 40, 95], humidity_minutes: [1, 1, 120], vacation_temp: [0.5, 5, 25],
      }[key];
      const cur = o[key] ?? (key === "vacation_temp" ? 16 : 0);
      const v = Math.min(cfg[2], Math.max(cfg[1], Number(cur || 0) + cfg[0] * dir));
      return this._ws({ type: "heating_manager/options_set", options: { [key]: v } }, { cfg: true, toast: "Gespeichert" });
    }
    const r = this._room();
    if (!r) return;
    const t = { toast: "Gespeichert" };
    if (kind === "temp") {
      const v = Math.min(30, Math.max(5, r.temps[key] + 0.5 * dir));
      return this._ws({ type: "heating_manager/set_room", room_id: r.id, temps: { [key]: v } }, t);
    }
    if (kind === "lead") return this._ws({ type: "heating_manager/set_room", room_id: r.id, lead: Math.min(180, Math.max(0, r.lead + 5 * dir)) }, t);
    if (kind === "wopen") {
      const st = r.window_open_delay + dir <= 60 ? 15 : 30;
      return this._ws({ type: "heating_manager/set_room", room_id: r.id, window_open_delay: Math.min(900, Math.max(0, r.window_open_delay + st * dir)) }, t);
    }
    if (kind === "wclose") return this._ws({ type: "heating_manager/set_room", room_id: r.id, window_close_delay: Math.min(600, Math.max(0, r.window_close_delay + 5 * dir)) }, t);
    if (kind === "offset") {
      const [mn, mx, st] = r.offset_limits || [-5, 5, 0.5];
      const v = Math.round(Math.min(mx, Math.max(mn, (Number(r.offset) || 0) + st * dir)) * 100) / 100;
      return this._ws({ type: "heating_manager/set_offset", room_id: r.id, value: v }, t);
    }
  }

  _onChange(e) {
    const el = e.target.closest("[data-field]");
    if (!el) return;
    const [kind, key] = el.dataset.field.split(":");
    const value = el.value;
    if (kind === "opt") {
      return this._ws({ type: "heating_manager/options_set", options: { [key]: key.startsWith("quiet") ? `${value}:00` : value } }, { cfg: true, toast: "Gespeichert" });
    }
    if (kind === "blk-time") {
      const r = this._room();
      const day = this._day || todayKey();
      this._draft = this._draft || JSON.parse(JSON.stringify(r.program[day]));
      this._draft[+key].start = value;
      return this._render();
    }
    if (kind === "form") {
      const f = this._form.data;
      f[key] = value;
      this._form.dirty = true;
      if (key === "climate_entity" && this._form.kind === "room") {
        const s = (this._cfg.candidates.suggest || {})[value] || {};
        if (this._form.id === "new" || !f.window_entities.length) f.window_entities = s.window_entities || [];
        if (!f.temperature_entity && s.temperature_entity) f.temperature_entity = s.temperature_entity;
        if (!f.humidity_entity && s.humidity_entity) f.humidity_entity = s.humidity_entity;
        if (!f.name && s.name) f.name = s.name;
      }
      return this._render();
    }
  }

  // ------------------------------------------------------------------ Verlauf

  async _loadHist(r) {
    const h = this._hist[r.id];
    if (h && (h.loading || Date.now() - h.at < HIST_TTL)) return;
    this._hist[r.id] = { loading: true, at: Date.now() };
    const end = new Date();
    const start = new Date(end.getTime() - 24 * 3600e3);
    const ids = [r.climate, r.temperature_entity, r.valve_entity].filter(Boolean);
    let entry;
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: ids,
        minimal_response: false,
        no_attributes: false,
        significant_changes_only: false,
      });
      entry = { at: Date.now(), start: start.getTime(), end: end.getTime(), res: res || {} };
    } catch (e) {
      entry = { at: Date.now(), error: (e && e.message) || "Verlauf nicht verfügbar" };
    }
    this._hist[r.id] = entry;
    if (this._view === "room" && this._roomId === r.id) this._render();
    else if (this._view === "room" && !this._roomId) this._render();
  }

  _histSeries(r, h) {
    const norm = (e) => ({
      s: e.s !== undefined ? e.s : e.state,
      a: e.a || e.attributes || {},
      t: e.lu != null ? e.lu * 1000 : e.lc != null ? e.lc * 1000 : Date.parse(e.last_updated || e.last_changed),
    });
    const rows = (id) => (id && h.res[id] ? h.res[id].map(norm).filter((x) => !Number.isNaN(x.t)) : []);
    const fl = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
    const clim = rows(r.climate);
    let attrs = {};
    const climPts = clim.map((x) => {
      attrs = Object.keys(x.a).length ? x.a : attrs; // komprimierte Antwort: Attribute nur bei Änderung
      return { t: x.t, s: x.s, set: x.s === "heat" ? fl(attrs.temperature) : null, cur: fl(attrs.current_temperature) };
    });
    const ist = r.temperature_entity
      ? rows(r.temperature_entity).map((x) => ({ t: x.t, v: fl(x.s) }))
      : climPts.map((x) => ({ t: x.t, v: x.cur }));
    const soll = climPts.map((x) => ({ t: x.t, v: x.set }));
    const off = climPts.map((x) => ({ t: x.t, v: x.s === "off" ? 1 : null }));
    const valve = rows(r.valve_entity).map((x) => ({ t: x.t, v: fl(x.s) }));
    return { ist, soll, off, valve };
  }

  _history(r) {
    const h = this._hist[r.id];
    if (!h || h.loading) {
      this._loadHist(r);
      return `<div class="hist"><div class="rh"><h2>Verlauf · 24 Stunden</h2></div><div class="muted small hl">Lade Verlauf …</div></div>`;
    }
    if (h.error) {
      return `<div class="hist"><div class="rh"><h2>Verlauf · 24 Stunden</h2><button class="link" data-act="hist-reload">Neu laden</button></div><div class="muted small hl">${esc(h.error)}</div></div>`;
    }
    if (Date.now() - h.at > HIST_TTL) this._loadHist(r);
    const { ist, soll, off, valve } = this._histSeries(r, h);
    // Breite in echten Pixeln, damit die Schrift auf Handy und Desktop gleich groß ist
    const W = Math.max(300, Math.min(1600, ((this.shadowRoot.querySelector(".split .main") || this.shadowRoot.getElementById("main") || {}).clientWidth || 900) - 42));
    const H = W < 500 ? 190 : 230, L = 34, R = W - (r.valve_entity ? 38 : 8), T = 10, B = H - 24;
    const t0 = h.start, t1 = h.end;
    const X = (t) => L + ((Math.max(t0, Math.min(t1, t)) - t0) / (t1 - t0)) * (R - L);
    const vals = ist.concat(soll).map((p) => p.v).filter((v) => v !== null);
    if (!vals.length) {
      return `<div class="hist"><div class="rh"><h2>Verlauf · 24 Stunden</h2></div><div class="muted small hl">Keine Werte aufgezeichnet.</div></div>`;
    }
    let lo = Math.floor((Math.min(...vals) - 0.5) * 2) / 2;
    let hi = Math.ceil((Math.max(...vals) + 0.5) * 2) / 2;
    if (hi - lo < 3) { const m = (hi + lo) / 2; lo = Math.floor((m - 1.5) * 2) / 2; hi = lo + 3; }
    const Y = (v) => B - ((v - lo) / (hi - lo)) * (B - T);
    const YV = (v) => B - (Math.max(0, Math.min(100, v)) / 100) * (B - T);
    // Stufen- oder Linienpfad mit Lücken bei null
    const path = (pts, yf, step) => {
      let d = "", pen = false, prev = null;
      const all = pts.concat(pts.length ? [{ t: t1, v: pts[pts.length - 1].v }] : []);
      for (const p of all) {
        if (p.t < t0 && all.some((q) => q.t >= t0)) { prev = p; continue; }
        const start = prev && prev.v !== null && p.t > t0 && !pen ? prev : null;
        if (start) { d += `M${X(t0).toFixed(1)},${yf(start.v).toFixed(1)}`; pen = true; prev = start; }
        if (p.v === null) { if (pen && step && prev) d += `L${X(p.t).toFixed(1)},${yf(prev.v).toFixed(1)}`; pen = false; prev = p; continue; }
        const x = X(p.t).toFixed(1), y = yf(p.v).toFixed(1);
        if (!pen) { d += `M${x},${y}`; pen = true; }
        else if (step) d += `L${x},${yf(prev.v).toFixed(1)}L${x},${y}`;
        else d += `L${x},${y}`;
        prev = p;
      }
      return d;
    };
    const vpath = path(valve, YV, true);
    const varea = vpath
      .split("M")
      .filter(Boolean)
      .map((seg) => {
        const pts = seg.split("L");
        const x0 = pts[0].split(",")[0];
        const x1 = pts[pts.length - 1].split(",")[0];
        return `M${x0},${B}L${seg}L${x1},${B}Z`;
      })
      .join("");
    // Fensterpausen (Thermostat aus) schattieren
    let shade = "";
    for (let i = 0; i < off.length; i++) {
      if (off[i].v === null) continue;
      const a = off[i].t, e = i + 1 < off.length ? off[i + 1].t : t1;
      if (e <= t0) continue;
      shade += `<rect x="${X(a).toFixed(1)}" y="${T}" width="${Math.max(1, X(e) - X(a)).toFixed(1)}" height="${B - T}" class="hoff"/>`;
    }
    const grid = [];
    for (let v = Math.ceil(lo); v <= hi; v += hi - lo > 6 ? 2 : 1) {
      grid.push(`<line x1="${L}" x2="${R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="hg"/><text x="${L - 6}" y="${(Y(v) + 3.5).toFixed(1)}" class="hy" text-anchor="end">${v}°</text>`);
    }
    const ticks = [];
    const first = new Date(t0); first.setMinutes(0, 0, 0); first.setHours(Math.ceil((first.getHours() + 1) / 6) * 6);
    for (let t = first.getTime(); t < t1; t += 6 * 3600e3) {
      ticks.push(`<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${T}" y2="${B}" class="hg"/><text x="${X(t).toFixed(1)}" y="${B + 17}" class="hy" text-anchor="middle">${String(new Date(t).getHours()).padStart(2, "0")}:00</text>`);
    }
    const lastIst = [...ist].reverse().find((p) => p.v !== null);
    return `<div class="hist">
      <div class="rh"><h2>Verlauf · 24 Stunden</h2>
        <span class="hleg"><span><i style="background:#E8701E"></i>Ist</span><span><i class="dash"></i>Soll</span>${r.valve_entity ? `<span><i style="background:${tint("#3D7BEA", 45)}"></i>Ventil</span>` : ""}${shade ? `<span><i style="background:var(--divider-color,#e5e5e5)"></i>Fensterpause</span>` : ""}</span></div>
      <svg viewBox="0 0 ${W} ${H}" class="hsvg" role="img" aria-label="Verlauf ${esc(r.name)}: Ist ${lastIst ? num(lastIst.v) : "–"} Grad">
        ${shade}${grid.join("")}${ticks.join("")}
        ${varea ? `<path d="${varea}" class="hvalve"/>` : ""}
        <path d="${path(soll, Y, true)}" class="hsoll"/>
        <path d="${path(ist, Y, false)}" class="hist-line"/>
        ${r.valve_entity ? `<text x="${R + 4}" y="${T + 4}" class="hy">100 %</text><text x="${R + 4}" y="${B + 3}" class="hy">0 %</text>` : ""}
      </svg>
    </div>`;
  }

  // ------------------------------------------------------------------ Aussehen

  _style() {
    return `<style>
      :host { display:block; min-height:100vh; background:var(--primary-background-color,#f4f5f7); color:var(--primary-text-color,#1e2228);
        font-family:var(--ha-font-family-body, Inter, Roboto, system-ui, sans-serif); container-type:inline-size; }
      ha-icon { --mdc-icon-size:18px; }
      button { font:inherit; cursor:pointer; color:inherit; }
      button[disabled] { opacity:.4; cursor:default; }
      button:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible { outline:2px solid var(--primary-color,#03a9f4); outline-offset:2px; }
      .muted { color:var(--secondary-text-color); } .small { font-size:12.5px; } .grow { flex:1; }
      .top { display:flex; flex-wrap:wrap; align-items:center; gap:12px 20px; padding:12px 24px; background:var(--card-background-color,#fff); border-bottom:1px solid var(--divider-color,#e6e8ec); position:sticky; top:0; z-index:2; }
      .menu:empty { display:none; }
      .title { margin:0; font-size:22px; font-weight:700; letter-spacing:-.01em; }
      .segnav { display:flex; gap:4px; padding:4px; border-radius:12px; background:var(--secondary-background-color,#e9ebef); }
      .segnav button { min-height:38px; padding:0 16px; border:none; border-radius:9px; background:transparent; color:var(--secondary-text-color); font-weight:600; }
      .segnav button.on { background:var(--card-background-color,#fff); color:var(--primary-text-color); box-shadow:0 1px 2px rgba(0,0,0,.12); }
      .info { margin-left:auto; display:flex; flex-wrap:wrap; align-items:center; gap:8px 18px; font-size:14px; color:var(--secondary-text-color); }
      .info b { color:var(--primary-text-color); }
      .vac { min-height:38px; padding:0 16px; border-radius:999px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-weight:600; }
      .vac.on { background:#2F9E6E; border-color:#2F9E6E; color:#fff; }
      .vacbar { margin-bottom:16px; padding:12px 16px; border-radius:12px; background:${tint("#2F9E6E", 14)}; color:color-mix(in srgb, #1F7A55 70%, var(--primary-text-color)); font-weight:500; }
      main { max-width:1200px; margin:0 auto; padding:20px 24px 64px; box-sizing:border-box; }
      .empty { padding:48px 16px; text-align:center; color:var(--secondary-text-color); }
      .err { display:flex; gap:8px; align-items:center; padding:12px 16px; border-radius:12px; margin-bottom:16px; background:${tint("#D93F3F", 14)}; color:var(--error-color,#d93f3f); }
      .card { background:var(--card-background-color,#fff); border:1px solid var(--divider-color,#e6e8ec); border-radius:16px; padding:20px; box-sizing:border-box; }
      .dot { display:inline-block; width:8px; height:8px; border-radius:50%; flex:none; } .dot.sq { width:10px; height:10px; border-radius:3px; }
      .st { display:inline-flex; align-items:center; gap:6px; font-size:13px; color:var(--secondary-text-color); white-space:nowrap; }
      .sc { font-size:12px; font-weight:600; padding:3px 9px; border-radius:999px; white-space:nowrap; }
      .bd { font-size:12px; padding:3px 9px; border-radius:999px; }
      /* Übersicht */
      .tiles { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:16px; }
      .tile { display:flex; flex-direction:column; gap:10px; text-align:left; padding:18px; min-height:190px; border-radius:16px; border:1px solid var(--divider-color,#e6e8ec);
        background:var(--card-background-color,#fff); transition:border-color .15s, box-shadow .15s; }
      .tile:hover { border-color:var(--primary-color,#03a9f4); box-shadow:0 2px 10px rgba(0,0,0,.06); }
      .th, .tf { display:flex; justify-content:space-between; align-items:center; gap:8px; width:100%; }
      .tn { font-size:16px; font-weight:600; }
      .tv { display:flex; align-items:baseline; gap:10px; }
      .ti { font-size:44px; font-weight:600; letter-spacing:-.02em; line-height:1; font-variant-numeric:tabular-nums; }
      .ts { font-size:14px; color:var(--secondary-text-color); white-space:nowrap; } .ts b { color:var(--primary-text-color); }
      .vb { display:block; flex:1; height:6px; border-radius:3px; background:var(--divider-color,#eef0f3); overflow:hidden; }
      .vb span { display:block; height:6px; background:#3D7BEA; }
      .tf { font-size:13px; color:var(--secondary-text-color); } .tn2 { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .vr { display:flex; align-items:center; gap:10px; width:100%; } .vl { font-size:12px; color:var(--secondary-text-color); white-space:nowrap; }
      .tb { display:flex; flex-wrap:wrap; gap:6px; min-height:22px; }
      /* Raumseite */
      .strip { display:flex; align-items:center; gap:8px; overflow-x:auto; margin-bottom:16px; scrollbar-width:none; padding:2px; }
      .strip::-webkit-scrollbar { display:none; }
      .rp { display:inline-flex; align-items:center; gap:7px; white-space:nowrap; min-height:38px; padding:0 14px; border-radius:999px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); }
      .rp.on { background:var(--primary-text-color); color:var(--card-background-color,#fff); border-color:var(--primary-text-color); }
      .pt { opacity:.7; }
      .link { border:none; background:none; color:var(--primary-color); font-weight:600; min-height:40px; padding:0 4px; white-space:nowrap; }
      .split { display:flex; flex-wrap:wrap; gap:16px; align-items:flex-start; }
      .split .side { flex:1 1 320px; display:flex; flex-direction:column; gap:12px; } .split .main { flex:999 1 520px; min-width:0; }
      .rh { display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .rh h2 { margin:0; font-size:20px; font-weight:600; }
      .ringrow { display:flex; align-items:center; justify-content:center; gap:16px; }
      .big { width:52px; height:52px; flex:none; border-radius:50%; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-size:24px; line-height:1; }
      .big:active { background:var(--secondary-background-color); }
      .ring { position:relative; width:200px; height:200px; } .ring svg { width:100%; height:100%; display:block; }
      .rt { stroke:var(--divider-color,#eef0f3); }
      .rv { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; }
      .rn { font-size:46px; font-weight:600; letter-spacing:-.02em; line-height:1; font-variant-numeric:tabular-nums; }
      .rs { font-size:14px; color:var(--secondary-text-color); margin-top:8px; } .rs b { color:var(--primary-text-color); } .rs2 { font-size:12px; font-weight:600; margin-top:2px; }
      .ban { padding:10px 14px; border-radius:12px; font-size:14px; }
      .ban.manual { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; background:${tint("#7C5CD6", 13)}; color:color-mix(in srgb, #5B43B8 65%, var(--primary-text-color)); }
      .ban.manual .link { color:inherit; }
      .ban.slow { background:${tint("#C2410C", 12)}; color:color-mix(in srgb, #B23A0A 70%, var(--primary-text-color)); }
      .ban.air { background:${tint("#3D7BEA", 13)}; color:color-mix(in srgb, #2D6BDA 70%, var(--primary-text-color)); } .ban.air.over { background:${tint("#E8701E", 15)}; color:color-mix(in srgb, #C25A12 70%, var(--primary-text-color)); }
      .bs { font-size:12.5px; margin-top:2px; }
      .bar { height:6px; border-radius:3px; margin-top:8px; overflow:hidden; background:color-mix(in srgb, currentColor 18%, transparent); }
      .bar span { display:block; height:6px; background:currentColor; }
      .quick { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; }
      .qs { min-height:44px; border-radius:12px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-weight:600; font-size:14px; }
      .qs.on { background:${"color-mix(in srgb, var(--c) 15%, var(--card-background-color,#fff))"}; border-color:var(--c); color:var(--c); }
      .hint { font-size:12px; color:var(--secondary-text-color); text-align:center; margin-top:-4px; }
      .stats { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:8px; }
      .stat { background:var(--secondary-background-color,#f4f5f7); border-radius:12px; padding:9px 12px; }
      .ss { font-size:12px; font-weight:400; color:var(--secondary-text-color); margin-top:1px; }
      .heat { margin-top:16px; padding:16px 20px; }
      .hh { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; margin-bottom:6px; } .hh h2 { margin:0; font-size:16px; font-weight:600; }
      .hrow { all:unset; box-sizing:border-box; cursor:pointer; display:grid; grid-template-columns:130px 1fr 210px; align-items:center; gap:14px; width:100%; padding:8px 6px; border-radius:10px; }
      .hrow:hover { background:var(--secondary-background-color,#f4f5f7); } .hrow:focus-visible { outline:2px solid var(--primary-color,#3D7BEA); }
      .hn { font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hb { display:block; height:10px; border-radius:5px; background:var(--divider-color,#eef0f3); overflow:hidden; }
      .hb span { display:block; height:10px; border-radius:5px; background:#E8701E; }
      .hv { display:flex; align-items:baseline; gap:8px; white-space:nowrap; } .hv b { min-width:52px; text-align:right; font-variant-numeric:tabular-nums; }
      .sl { font-size:12px; color:var(--secondary-text-color); } .sv { font-size:16px; font-weight:600; margin-top:2px; }
      .tabs { display:flex; gap:24px; border-bottom:1px solid var(--divider-color,#eef0f3); margin:-4px 0 16px; }
      .tabs button { border:none; background:none; padding:10px 0; font-size:15px; font-weight:600; color:var(--secondary-text-color); border-bottom:2px solid transparent; margin-bottom:-1px; }
      .tabs button.on { color:var(--primary-text-color); border-color:var(--primary-text-color); }
      /* Wochenplan */
      .week { display:flex; flex-direction:column; gap:4px; }
      .day { display:flex; align-items:center; gap:10px; min-height:36px; padding:3px 6px; border:none; border-radius:8px; background:transparent; text-align:left; }
      .day:hover { background:var(--secondary-background-color); } .day.sel { background:color-mix(in srgb, var(--primary-color) 14%, transparent); }
      .day.grp { background:color-mix(in srgb, var(--primary-color) 6%, transparent); }
      .dl { width:26px; font-size:13px; font-weight:600; color:var(--secondary-text-color); } .day.today .dl { color:var(--primary-color); }
      .dbar { position:relative; flex:1; height:22px; border-radius:6px; overflow:hidden; background:var(--divider-color,#eceef1); }
      .seg { position:absolute; top:0; bottom:0; } .now { position:absolute; top:-2px; bottom:-2px; width:2px; background:var(--primary-text-color); }
      .scale { display:flex; gap:10px; padding:0 6px; } .scale > span:first-child { width:26px; } .ticks { position:relative; flex:1; height:14px; }
      .ticks i { position:absolute; transform:translateX(-50%); font-style:normal; font-size:11px; color:var(--secondary-text-color); }
      .ticks i:first-child { transform:none; } .ticks i:last-child { transform:translateX(-100%); }
      .legend { display:flex; flex-wrap:wrap; gap:8px 16px; margin-top:10px; font-size:13px; } .legend span { display:inline-flex; align-items:center; gap:6px; }
      .editor { margin-top:16px; padding:16px; border-radius:14px; background:var(--secondary-background-color,#f6f7f9); display:flex; flex-direction:column; gap:8px; }
      .et { display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap; }
      .bigbar { position:relative; height:44px; border-radius:10px; overflow:visible; margin:6px 0 18px; background:var(--divider-color,#e6e8ec); touch-action:none; }
      .bseg { position:absolute; top:0; bottom:0; display:flex; align-items:center; overflow:hidden; color:#fff; font-size:12px; font-weight:600; white-space:nowrap; }
      .bseg span { padding-left:8px; } .bseg:first-child { border-radius:10px 0 0 10px; } .bseg:nth-last-child(1 of .bseg) { border-radius:0 10px 10px 0; }
      .hdl { position:absolute; top:-6px; bottom:-6px; width:28px; margin-left:-14px; border:none; background:transparent; cursor:ew-resize; touch-action:none; padding:0; }
      .hdl::before { content:""; position:absolute; left:12px; top:2px; bottom:2px; width:4px; border-radius:2px; background:var(--card-background-color,#fff); box-shadow:0 0 0 1px rgba(0,0,0,.25); }
      .hdl span { position:absolute; top:calc(100% + 1px); left:50%; transform:translateX(-50%); font-size:11px; color:var(--secondary-text-color); white-space:nowrap; }
      .brow { display:flex; align-items:center; gap:8px; }
      .time, .t0 { width:100px; flex:none; box-sizing:border-box; padding:8px; border-radius:10px; border:1px solid var(--divider-color,#dadde3);
        background:var(--card-background-color,#fff); color:var(--primary-text-color); font:inherit; }
      .t0 { display:inline-block; text-align:center; color:var(--secondary-text-color); }
      .sgroup { display:flex; gap:4px; flex:1; min-width:0; }
      .sbtn { flex:1; min-height:40px; padding:0 4px; border-radius:10px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-size:13.5px; min-width:0; }
      .sbtn.on { background:var(--c); border-color:var(--c); color:#fff; font-weight:600; }
      .ib { width:40px; flex:none; }
      .icon { display:inline-grid; place-items:center; width:40px; height:40px; flex:none; border-radius:50%; border:none; background:transparent; }
      .icon:hover { background:var(--secondary-background-color); }
      .add { display:flex; align-items:center; justify-content:center; gap:6px; width:100%; min-height:42px; border-radius:12px;
        border:1px dashed var(--divider-color,#c9ced6); background:transparent; color:var(--primary-color); font-weight:600; margin:6px 0; }
      .links { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:4px; }
      .tg { min-height:38px; padding:0 14px; border-radius:999px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-size:14px; }
      .tg.on { background:var(--primary-text-color); color:var(--card-background-color,#fff); border-color:var(--primary-text-color); }
      .copyr { margin-top:6px; font-size:14px; } .copyr summary { cursor:pointer; color:var(--primary-color); font-weight:600; padding:6px 0; }
      .btn { min-height:40px; padding:0 16px; border-radius:12px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); font-weight:600; }
      .btn.sm { min-height:34px; padding:0 12px; } .btn.primary { background:var(--primary-text-color); color:var(--card-background-color,#fff); border-color:var(--primary-text-color); }
      .btn.danger { color:var(--error-color,#d93f3f); border-color:${tint("#D93F3F", 45)}; }
      .actions { display:flex; gap:8px; justify-content:flex-end; align-items:center; margin-top:12px; flex-wrap:wrap; }
      /* Verlauf */
      .hist .rh h2 { font-size:16px; } .hl { padding:24px 0; }
      .hsvg { width:100%; height:auto; display:block; margin-top:8px; overflow:visible; }
      .hg { stroke:var(--divider-color,#e5e5e5); stroke-width:1; } .hy { font-size:11px; fill:var(--secondary-text-color); }
      .hoff { fill:var(--divider-color,#e5e5e5); opacity:.55; }
      .hvalve { fill:color-mix(in srgb, #3D7BEA 22%, transparent); stroke:none; }
      .hsoll { fill:none; stroke:var(--primary-text-color); stroke-width:1.6; stroke-dasharray:5 4; }
      .hist-line { fill:none; stroke:#E8701E; stroke-width:2.4; stroke-linejoin:round; }
      .hleg { display:flex; flex-wrap:wrap; gap:12px; font-size:12.5px; color:var(--secondary-text-color); }
      .hleg span { display:inline-flex; align-items:center; gap:6px; } .hleg i { width:14px; height:4px; border-radius:2px; display:inline-block; }
      .hleg i.dash { background:repeating-linear-gradient(90deg,var(--primary-text-color) 0 5px,transparent 5px 8px); }
      /* Einrichtung & Einstellungen */
      .setup { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap:20px; }
      .sblock h3, .sec h2 { margin:0 0 4px; font-size:16px; font-weight:600; }
      .sblock .sec { border:none; padding:0; background:none; } .sblock .sec h2 { display:none; }
      .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap:16px; align-items:start; }
      .row { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 0; border-top:1px solid var(--divider-color,#eef0f3); font-size:15px; }
      .row:first-of-type { border-top:none; } .rowr, .rowl { display:flex; align-items:center; gap:4px; }
      .pills, .wrap { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
      .pill { display:inline-flex; align-items:center; gap:8px; min-height:38px; padding:0 14px; border-radius:999px; border:1px solid var(--divider-color,#dadde3);
        background:var(--card-background-color,#fff); font-weight:500; }
      .pill.on { background:var(--primary-text-color); color:var(--card-background-color,#fff); border-color:var(--primary-text-color); }
      .pill.sm { min-height:34px; padding:0 12px; font-size:13.5px; }
      .sw { position:relative; width:50px; height:30px; flex:none; border-radius:999px; border:none; padding:0; background:var(--disabled-text-color,#c9ced6); transition:background .2s; }
      .sw span { position:absolute; top:3px; left:3px; width:24px; height:24px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.3); transition:left .2s; }
      .sw.on { background:#2F9E6E; } .sw.on span { left:23px; }
      .stepper { display:flex; align-items:center; gap:6px; flex:none; } .stepper b { min-width:76px; text-align:center; font-variant-numeric:tabular-nums; }
      .stepper small { font-weight:400; color:var(--secondary-text-color); }
      .round { width:38px; height:38px; border-radius:12px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff); display:grid; place-items:center; }
      select, .form input { font:inherit; padding:8px 10px; border-radius:10px; border:1px solid var(--divider-color,#dadde3); background:var(--card-background-color,#fff);
        color:var(--primary-text-color); max-width:100%; min-width:0; }
      .row select { width:auto; max-width:min(260px, 58%); }
      .form { display:flex; flex-direction:column; gap:12px; padding-top:4px; }
      .form label, .lbl { display:flex; flex-direction:column; gap:4px; font-size:13px; color:var(--secondary-text-color); }
      .form label select, .form label input { width:100%; box-sizing:border-box; color:var(--primary-text-color); font-size:14px; }
      code { font-size:12px; background:var(--secondary-background-color); padding:1px 5px; border-radius:5px; }
      .toast { position:fixed; left:50%; bottom:24px; transform:translate(-50%, 20px); opacity:0; pointer-events:none; background:#1E2228; color:#fff;
        padding:12px 18px; border-radius:12px; font-size:14px; transition:opacity .2s, transform .2s; z-index:5; }
      .toast.show { opacity:1; transform:translate(-50%, 0); }
      @media (prefers-reduced-motion: reduce) { .toast, .sw, .sw span, .tile { transition:none; } }
      @container (max-width: 640px) {
        .top { padding:10px 12px; } main { padding:14px 12px 48px; }
        .title { font-size:20px; } .segnav { order:3; width:100%; } .segnav button { flex:1; }
        .info { order:4; margin-left:0; width:100%; font-size:13px; gap:6px 12px; }
        .tiles { grid-template-columns:1fr; } .tile { min-height:0; }
        .hrow { grid-template-columns:1fr auto; grid-template-areas:"n v" "b b"; gap:6px 10px; padding:8px 4px; }
        .hn { grid-area:n; } .hv { grid-area:v; } .hb { grid-area:b; } .hv b { min-width:0; }
        .big { width:56px; height:56px; } .ring { width:180px; height:180px; } .rn { font-size:42px; }
        .tabs { gap:18px; overflow-x:auto; }
        .time, .t0 { width:84px; padding:8px 4px; }
        .row select { width:100%; } .row { flex-wrap:wrap; }
      }
    </style>`;
  }
}

if (!customElements.get("heating-manager-panel")) customElements.define("heating-manager-panel", HeatingManagerPanel);
console.info(`%c HEIZUNG-PANEL %c ${HM_VERSION} `, "background:#E8701E;color:#fff", "background:#333;color:#fff");
