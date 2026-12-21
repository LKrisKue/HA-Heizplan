/* Heizung – Panel in der Seitenleiste.
 * Übersicht, Räume mit Wochenplan, Einstellungen (Räume, Empfänger, Optionen).
 * Läuft ohne Build-Schritt; Daten über die WebSocket-Schnittstelle der Integration.
 */
const HM_VERSION = "1.2.1";
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_SHORT = { mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So" };
const DAY_LONG = { mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag", fri: "Freitag", sat: "Samstag", sun: "Sonntag" };
const STAGES = ["comfort", "eco", "night"];
const STAGE_LABEL = { comfort: "Komfort", eco: "Eco", night: "Nacht" };
const STAGE_COLOR = { comfort: "#F29A2E", eco: "#3BA776", night: "#5C6BC0" };
const STAGE_ICON = { comfort: "mdi:sofa", eco: "mdi:leaf", night: "mdi:weather-night" };
const STATUS = {
  heat: { color: "#E8701E", label: "Heizt" },
  hold: { color: "#D9A21B", label: "Hält Temperatur" },
  ok: { color: "#1FA37F", label: "Temperatur erreicht" },
  wait: { color: "#6E7BB8", label: "Wartet – Ventil zu" },
  slow: { color: "#C2410C", label: "Wird nicht warm" },
  air: { color: "#3D7BEA", label: "Pausiert – Fenster offen" },
  off: { color: "#8A929D", label: "Plan aus" },
  warn: { color: "#D93F3F", label: "Störung" },
};
const PROBLEM_LABEL = { thermostat: "Thermostat nicht erreichbar", temperature_sensor: "Raumfühler liefert keinen Wert", battery: "Batterie schwach" };
const MANUAL_HOLD = [
  { entity_id: "next", name: "bis Planwechsel" },
  { entity_id: "60", name: "1 Stunde" },
  { entity_id: "120", name: "2 Stunden" },
  { entity_id: "240", name: "4 Stunden" },
  { entity_id: "keep", name: "bis Zurückstellen" },
];
const HIST_TTL = 5 * 60 * 1000;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const has = (v) => v !== null && v !== undefined && v !== "";
const num = (v, d = 1) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: d === 0 ? 0 : 1, maximumFractionDigits: d });
const toMin = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const tint = (c, p = 14) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color, #fff))`;
const fmtDur = (sec) => (sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} min` : `${sec / 60} min`);

class HeatingManagerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null;
    this._cfg = null;
    this._hist = {};
    this._view = "overview";
    this._roomId = null;
    this._day = null;
    this._draft = null;
    this._copyDays = new Set();
    this._copyRooms = new Set();
    this._stab = "general";
    this._form = null; // Raum- oder Empfängerformular
    this._recEdit = null;
    this._error = "";
    this._busy = false;
    this._pending = false;
    this._root();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._connect();
    if (this._menu) {
      this._menu.hass = hass;
    }
  }

  set narrow(v) {
    this._narrow = v;
    if (this._menu) this._menu.narrow = v;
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
    this._data = data;
    if (!this._roomId || !data.rooms.some((r) => r.id === this._roomId)) this._roomId = data.rooms[0] ? data.rooms[0].id : null;
    const f = this.shadowRoot.activeElement;
    if (this._draft || (f && /INPUT|SELECT/.test(f.tagName))) {
      this._pending = true;
      return;
    }
    this._render();
  }

  async _ws(msg, { cfg = false } = {}) {
    this._busy = true;
    try {
      const res = await this._hass.callWS(msg);
      this._error = "";
      if (cfg && res) this._cfg = { ...this._cfg, ...res };
      else if (res && res.rooms && res.days) this._data = res;
      return res || true;
    } catch (e) {
      this._error = (e && e.message) || "Fehler";
      return null;
    } finally {
      this._busy = false;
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

  // ------------------------------------------------------------------ Grundgerüst

  _root() {
    this.shadowRoot.innerHTML = `${this._style()}
      <div class="app">
        <header class="top">
          <span class="menu"></span>
          <div class="brand"><span class="logo"><ha-icon icon="mdi:radiator"></ha-icon></span>
            <div><div class="title">Heizung</div><div class="hsub" id="summary"></div></div></div>
          <nav class="segnav" id="nav" aria-label="Bereiche"></nav>
          <div class="outside" id="outside"></div>
        </header>
        <main id="main"></main>
      </div>`;
    const holder = this.shadowRoot.querySelector(".menu");
    if (customElements.get("ha-menu-button")) {
      this._menu = document.createElement("ha-menu-button");
      holder.appendChild(this._menu);
    }
    this.shadowRoot.addEventListener("click", (e) => this._onClick(e));
    this.shadowRoot.addEventListener("change", (e) => this._onChange(e));
    this.shadowRoot.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("section[data-act]")) {
        e.preventDefault();
        this._onClick(e);
      }
    });
  }

  _render() {
    this._pending = false;
    const $ = (id) => this.shadowRoot.getElementById(id);
    const d = this._data;
    const tabs = [["overview", "Übersicht"], ["room", "Räume"]];
    if (this._admin) tabs.push(["settings", "Einstellungen"]);
    $("nav").innerHTML = tabs
      .map(([v, l]) => `<button data-act="view:${v}" class="${this._view === v ? "on" : ""}" aria-current="${this._view === v ? "page" : "false"}">${l}</button>`)
      .join("");
    if (!d) {
      $("summary").textContent = "";
      $("outside").innerHTML = "";
      this._setMain(`<div class="empty">${esc(this._error || "Lade …")}</div>`);
      return;
    }
    const rooms = d.rooms;
    const heating = rooms.filter((r) => (has(r.heating) ? r.heating : this._kind(r) === "heat")).length;
    const open = rooms.filter((r) => r.paused).length;
    $("summary").textContent = `${rooms.length} ${rooms.length === 1 ? "Raum" : "Räume"} · ${heating} heizen${open ? ` · ${open} Fenster offen` : ""}`;
    const o = d.outdoor || {};
    $("outside").innerHTML = has(o.temperature)
      ? `<div class="big">${num(o.temperature)}°</div><div class="hsub">außen${has(o.humidity) ? ` · ${num(o.humidity, 0)} %` : ""}</div>`
      : "";
    let body = "";
    if (!rooms.length && this._view !== "settings") body = this._noRooms();
    else if (this._view === "overview") body = this._overview();
    else if (this._view === "room") body = this._roomView();
    else body = this._settings();
    this._setMain(`${this._error ? `<div class="err"><ha-icon icon="mdi:alert-circle-outline"></ha-icon>${esc(this._error)}</div>` : ""}${body}`);
  }

  // Das Element, das die Seite scrollt (in Home Assistant liegt es außerhalb des Panels).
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

  // Inhalt tauschen, ohne dass die Seite nach oben springt: Scrollposition, Höhe und Fokus bleiben,
  // solange dieselbe Ansicht offen ist. Kurzzeitige Platzhalter (z. B. während die Integration nach
  // dem Speichern neu lädt) halten die alte Höhe, bis der Inhalt wieder da ist.
  _setMain(html) {
    const main = this.shadowRoot.getElementById("main");
    const key = `${this._view}|${this._stab}|${this._roomId}`;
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
      ${this._admin ? `<button class="btn primary" data-act="view:settings" data-tab="add">Ersten Raum hinzufügen</button>` : ""}
    </div>`;
  }

  // ------------------------------------------------------------------ Hilfen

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
    // Die Eve-Thermostate melden nie „heizt“ – maßgeblich ist das Ventil
    if (has(r.valve)) {
      if (r.valve > 5) return below ? "heat" : "hold";
      return below ? "wait" : "ok";
    }
    return below ? "heat" : "ok";
  }

  _gauge(r, size = 220) {
    const tgt = this._target(r);
    const v = has(r.current_temperature) ? r.current_temperature : tgt;
    const k = STATUS[this._kind(r)];
    const clamp = Math.min(26, Math.max(14, has(v) ? v : 14));
    const ang = ((135 + ((clamp - 14) / 12) * 270) * Math.PI) / 180;
    const x = 110 + 88 * Math.cos(ang);
    const y = 110 + 88 * Math.sin(ang);
    const large = ((clamp - 14) / 12) * 270 > 180 ? 1 : 0;
    const ist = has(r.current_temperature) ? num(r.current_temperature) : "–";
    return `<div class="gauge" style="width:${size}px;height:${size * 0.86}px">
      <svg viewBox="0 0 220 190" role="img" aria-label="${esc(r.name)}: ${ist} Grad, Ziel ${has(tgt) ? num(tgt) : "–"} Grad">
        <path d="M 47.8 172.2 A 88 88 0 1 1 172.2 172.2" fill="none" stroke="var(--divider-color,#e5e5e5)" stroke-width="16" stroke-linecap="round"/>
        ${has(v) ? `<path d="M 47.8 172.2 A 88 88 0 ${large} 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${k.color}" stroke-width="16" stroke-linecap="round"/>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="var(--card-background-color,#fff)" stroke="${k.color}" stroke-width="4"/>` : ""}
        <text x="40" y="188" class="tick" text-anchor="middle">14°</text><text x="180" y="188" class="tick" text-anchor="middle">26°</text>
      </svg>
      <div class="gval"><div class="gnum">${ist}<span>°C</span></div>
        <div class="gsub">${r.manual ? `Manuell <b>${num(tgt)} °C</b>` : `Ziel <b>${has(tgt) ? num(tgt) : "–"} °C</b> · ${STAGE_LABEL[r.stage] || "–"}`}</div></div>
    </div>`;
  }

  _badge(r) {
    const kind = this._kind(r);
    const k = STATUS[kind];
    const label =
      kind === "warn"
        ? (r.problems || []).map((p) => (p === "battery" && has(r.battery) ? `Batterie ${num(r.battery, 0)} %` : PROBLEM_LABEL[p] || p)).join(", ") || k.label
        : k.label;
    return `<span class="badge" style="background:${tint(k.color)};color:${k.color}">${esc(label)}</span>`;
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

  _stats(r) {
    const o = (this._data && this._data.outdoor) || {};
    const humC = !has(r.current_humidity) ? "" : r.current_humidity >= 65 ? "var(--error-color,#d93f3f)" : r.current_humidity >= 60 ? "#C88A00" : "";
    const cell = (l, v, style = "") => `<div class="stat"><div class="sl">${l}</div><div class="sv" style="${style}">${v}</div></div>`;
    const rm = r.remote_measurement;
    return `<div class="stats">
      ${cell("Feuchte", has(r.current_humidity) ? `${num(r.current_humidity, 0)} %` : "–", humC ? `color:${humC}` : "")}
      ${cell("Taupunkt", has(r.dew_point) ? `${num(r.dew_point)}°` : "–")}
      ${cell("Ventil", has(r.valve) ? `${num(r.valve, 0)} %` : "–")}
      ${has(r.heating_hours_today) ? cell("Heute geheizt", `${num(r.heating_hours_today)} h`) : cell("Außen", has(o.temperature) ? `${num(o.temperature)}°` : "–")}
      ${cell("Fernmessung", rm === null || rm === undefined ? "–" : rm ? "an" : "aus", rm ? "color:#1FA37F" : "")}
      ${cell("Offset", has(r.offset) ? `${r.offset > 0 ? "+" : ""}${num(r.offset)} K` : "–", rm && Number(r.offset) !== 0 ? "color:var(--error-color,#d93f3f)" : "")}
    </div>`;
  }

  _underheat(r) {
    if (!r.underheat) return "";
    const mins = this._openMin(r.underheat_since);
    const dur = mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min` : `${mins} min`;
    return `<div class="slow"><div class="at">Wird seit ${dur} nicht warm – ${num(r.current_temperature)} statt ${num(this._target(r))} °C</div>
      <div class="as">${esc(r.underheat_hint || "")}</div></div>`;
  }

  _manual(r) {
    const m = r.manual;
    if (!m) return "";
    const until = m.until ? `bis ${this._fmtNext(m.until)}` : m.mode === "keep" ? "bis du zurückstellst" : "bis zum nächsten Planwechsel";
    return `<div class="manual"><div><div class="at">Von Hand auf ${num(m.target)} °C gestellt</div>
        <div class="as">${esc(until)} · Plan wäre ${has(r.target) ? `${num(r.target)} °C` : "–"}</div></div>
      <button class="btn sm" data-act="manual-reset:${r.id}">Zurück zum Plan</button></div>`;
  }

  _airing(r) {
    if (!r.paused && !r.window_alert) return "";
    const min = this._openMin(r.window_open_since);
    const rec = r.airing_minutes;
    const pct = rec ? Math.min(100, (min / rec) * 100) : 100;
    const over = rec && min >= rec;
    return `<div class="airing ${over ? "over" : ""}">
        <div class="at">${over ? `Lüftet seit ${min} min – bitte schließen` : `Lüftet seit ${min} min`}</div>
        <div class="as">${rec ? `bei ${num(((this._data.outdoor || {}).temperature) ?? 0)} °C draußen reichen ${rec} min` : "Heizung pausiert, solange ein Fenster offen ist"}</div>
        <div class="bar"><span style="width:${pct}%"></span></div>
      </div>`;
  }

  // ------------------------------------------------------------------ Übersicht

  _overview() {
    const d = this._data;
    const rooms = d.rooms;
    const chips = [];
    const heat = rooms.filter((r) => this._kind(r) === "heat").length;
    const hold = rooms.filter((r) => this._kind(r) === "hold").length;
    const wait = rooms.filter((r) => this._kind(r) === "wait").length;
    chips.push(this._chip(`${heat} heizen${hold ? ` · ${hold} halten` : ""}${wait ? ` · ${wait} warten` : ""}`, STATUS.heat.color));
    const slow = rooms.filter((r) => r.underheat).length;
    if (slow) chips.push(this._chip(`${slow} ${slow > 1 ? "werden" : "wird"} nicht warm`, STATUS.slow.color));
    const open = rooms.filter((r) => r.paused).length;
    if (open) chips.push(this._chip(`${open} Fenster offen`, STATUS.air.color));
    const prob = rooms.filter((r) => r.problem).length;
    chips.push(prob ? this._chip(`${prob} Störung${prob > 1 ? "en" : ""}`, STATUS.warn.color) : this._chip("Keine Störungen", STATUS.ok.color));
    const home = (d.presence || []).filter((p) => p.home).map((p) => p.name);
    if ((d.presence || []).length) chips.push(this._chip(home.length ? `${home.join(", ")} zu Hause` : "Niemand zu Hause", home.length ? STATUS.ok.color : "#8A929D"));
    if (d.vacation && d.vacation.active) chips.push(this._chip("Urlaub", "#E8701E"));
    if (d.holiday_today) chips.push(this._chip("Feiertag · Sonntagsplan", "#5C6BC0"));
    else if (d.holiday_next) chips.push(this._chip(`Feiertag ${new Date(d.holiday_next).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}`, "#8A929D"));
    if (d.school_today) chips.push(this._chip("Schulferien", "#5C6BC0"));

    const cards = rooms
      .map(
        (r) => `<section class="card rc ${this._admin ? "click" : ""}" ${this._admin ? `data-act="room-cfg:${r.id}" role="button" tabindex="0" aria-label="${esc(r.name)}: Raumeinstellungen öffnen"` : ""}>
          <div class="rh"><h3>${esc(r.name)}</h3>${this._badge(r)}</div>
          ${this._gauge(r)}
          ${this._underheat(r)}
          ${this._manual(r)}
          ${this._airing(r)}
          ${r.humidity_alert ? `<div class="airing"><div class="at">Luftfeuchte hoch – bitte lüften</div></div>` : ""}
          ${this._stats(r)}
          <div class="rf"><span>${r.next_change ? `ab ${this._fmtNext(r.next_change)} ${STAGE_LABEL[r.next_stage] || ""}` : ""}</span>
            <span class="rl">${this._admin ? `<button class="link" data-act="room-cfg:${r.id}">Einstellungen</button>` : ""}<button class="link" data-act="room:${r.id}">Wochenplan ›</button></span></div>
        </section>`
      )
      .join("");
    return `<div class="chips">${chips.join("")}</div>
      <div class="cards">${cards}</div>`;
  }

  _chip(text, color) {
    return `<span class="chip" style="background:${tint(color)};color:${color}">${esc(text)}</span>`;
  }

  // ------------------------------------------------------------------ Raum

  _pills(act, activeId, extra = "") {
    return `<div class="pills">${this._data.rooms
      .map(
        (r) => `<button class="pill ${r.id === activeId ? "on" : ""}" data-act="${act}:${r.id}">
          <span class="dot" style="background:${STATUS[this._kind(r)].color}"></span>${esc(r.name)}
          ${has(r.current_temperature) ? `<span class="pt">${num(r.current_temperature)}°</span>` : ""}
          ${r.problem ? `<ha-icon class="pw" icon="mdi:alert"></ha-icon>` : ""}</button>`
      )
      .join("")}${extra}</div>`;
  }

  _roomView() {
    const r = this._data.rooms.find((x) => x.id === this._roomId) || this._data.rooms[0];
    const today = DAYS[(new Date().getDay() + 6) % 7];
    const day = this._day || today;
    const nowPct = ((new Date().getHours() * 60 + new Date().getMinutes()) / 1440) * 100;
    const week = DAYS.map((dd) => {
      const blocks = this._draft && dd === day ? this._draft : r.program[dd];
      const segs = blocks
        .map((b, i) => {
          const a = toMin(b.start);
          const e = i + 1 < blocks.length ? toMin(blocks[i + 1].start) : 1440;
          return `<span class="seg" style="left:${a / 14.4}%;width:${(e - a) / 14.4}%;background:${STAGE_COLOR[b.stage]}" title="${b.start}–${e === 1440 ? "24:00" : fromMin(e)} ${STAGE_LABEL[b.stage]}"></span>`;
        })
        .join("");
      return `<button class="day ${dd === day ? "sel" : ""} ${dd === today ? "today" : ""}" data-act="day:${dd}" aria-label="${DAY_LONG[dd]} bearbeiten">
        <span class="dl">${DAY_SHORT[dd]}</span><span class="dbar">${segs}${dd === today ? `<span class="now" style="left:${nowPct}%"></span>` : ""}</span></button>`;
    }).join("");
    return `${this._pills("room", r.id)}
      <div class="split">
        <section class="card side">
          <div class="rh"><h2>${esc(r.name)}</h2>${this._badge(r)}</div>
          ${this._gauge(r)}
          ${this._underheat(r)}
          ${this._manual(r)}
          ${this._airing(r)}
          <div class="row"><span>Plan aktiv</span>${this._switch("plan-toggle", r.active, "Plan aktiv")}</div>
          <div class="muted small">${r.next_change ? `Nächster Wechsel ${this._fmtNext(r.next_change)} → ${STAGE_LABEL[r.next_stage] || ""}` : ""}</div>
          ${this._stats(r)}
        </section>
        <section class="card main">
          <div class="rh"><h2>Wochenplan</h2><span class="muted small">Tag antippen zum Bearbeiten · Feiertage wie Sonntag${r.school_weekend ? " · Ferien wie Samstag" : ""}</span></div>
          <div class="week">${week}
            <div class="scale"><span></span><span class="ticks"><i style="left:0">0</i><i style="left:25%">6</i><i style="left:50%">12</i><i style="left:75%">18</i><i style="left:100%">24</i></span></div>
          </div>
          <div class="legend">${STAGES.map((s) => `<span><span class="dot" style="background:${STAGE_COLOR[s]}"></span>${STAGE_LABEL[s]} ${num(r.temps[s])} °C</span>`).join("")}</div>
          ${this._editor(r, day)}
        </section>
      </div>
      ${this._history(r)}`;
  }

  _editor(r, day) {
    if (!this._admin) return "";
    const blocks = this._draft || r.program[day];
    const rows = blocks
      .map(
        (b, i) => `<div class="brow">
          ${i === 0 ? `<span class="t0">00:00</span>` : `<input type="time" class="time" data-field="blk-time:${i}" value="${b.start}" aria-label="Beginn">`}
          <span class="sgroup">${STAGES.map(
            (s) => `<button class="sbtn ${b.stage === s ? "on" : ""}" style="--c:${STAGE_COLOR[s]}" data-act="stage:${i}:${s}"><ha-icon icon="${STAGE_ICON[s]}"></ha-icon><span>${STAGE_LABEL[s]}</span></button>`
          ).join("")}</span>
          ${i === 0 ? `<span class="ib"></span>` : `<button class="icon" data-act="blk-del:${i}" aria-label="Block löschen"><ha-icon icon="mdi:delete-outline"></ha-icon></button>`}
        </div>`
      )
      .join("");
    const copies = DAYS.filter((x) => x !== day)
      .map((x) => `<button class="pill sm ${this._copyDays.has(x) ? "on" : ""}" data-act="copyday:${x}">${DAY_SHORT[x]}</button>`)
      .join("");
    return `<div class="editor">
      <div class="et">${DAY_LONG[day]} bearbeiten${this._draft ? ` <span class="muted small">· nicht gespeichert</span>` : ""}</div>
      ${rows}
      <button class="add" data-act="blk-add"><ha-icon icon="mdi:plus"></ha-icon>Zeitblock hinzufügen</button>
      <div class="copy"><span class="muted small">Auch für:</span>${copies}
        <button class="pill sm ghost" data-act="quick:work">Mo–Fr</button><button class="pill sm ghost" data-act="quick:weekend">Sa–So</button><button class="pill sm ghost" data-act="quick:all">alle</button></div>
      <div class="actions"><button class="btn" data-act="draft-cancel" ${this._draft || this._copyDays.size ? "" : "disabled"}>Verwerfen</button>
        <button class="btn primary" data-act="draft-save" ${this._draft || this._copyDays.size ? "" : "disabled"}>Speichern</button></div>
    </div>`;
  }

  // ------------------------------------------------------------------ Einstellungen

  _settings() {
    if (!this._admin) return `<div class="card empty">Einstellungen sind nur für Administratoren.</div>`;
    if (!this._cfg) {
      this._loadCfg();
      return `<div class="empty">Lade Einstellungen …</div>`;
    }
    const tabs = [`<button class="pill ${this._stab === "general" ? "on" : ""}" data-act="stab:general">Allgemein</button>`]
      .concat(
        this._cfg.rooms.map((r) => `<button class="pill ${this._stab === r.id ? "on" : ""}" data-act="stab:${r.id}">${esc(r.title)}</button>`)
      )
      .concat([`<button class="pill ${this._stab === "add" ? "on" : ""}" data-act="stab:add"><ha-icon icon="mdi:plus" class="pi"></ha-icon>Raum</button>`])
      .join("");
    let body;
    if (this._stab === "general") body = this._general();
    else if (this._stab === "add") body = this._roomForm(null);
    else body = this._roomSettings(this._stab);
    return `<div class="pills">${tabs}</div>${body}`;
  }

  _opt(k) {
    return this._cfg.options[k];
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

  _general() {
    const c = this._cfg.candidates;
    const o = this._cfg.options;
    const pres = new Set(o.presence_entities || []);
    const persons = c.person
      .map((p) => {
        const here = this._hass.states[p.entity_id] && this._hass.states[p.entity_id].state === "home";
        return `<button class="pill sm ${pres.has(p.entity_id) ? "on" : ""}" data-act="person:${p.entity_id}">${esc(p.name)}${pres.has(p.entity_id) ? ` · ${here ? "da" : "weg"}` : ""}</button>`;
      })
      .join("");
    const vac = this._data.vacation && this._data.vacation.active;
    const rec = this._cfg.recipients
      .map((r) => {
        if (this._recEdit === r.id) return this._recipientForm(r);
        const d = r.data;
        const action = c.notify.find((n) => n.entity_id === d.notify_action);
        return `<div class="row"><div><b>${esc(r.title)}</b><div class="muted small">${esc(action ? action.name : d.notify_action)}${d.person_entity && d.only_when_home !== false ? " · nur wenn zu Hause" : ""}</div></div>
          <span class="rowr"><span class="muted small">${(d.alerts || []).map((a) => ({ window: "Fenster", humidity: "Feuchte", problem: "Störungen", underheat: "Nicht warm" }[a] || a)).join(" · ")}</span>
          <button class="icon" data-act="rec-edit:${r.id}" aria-label="${esc(r.title)} bearbeiten"><ha-icon icon="mdi:pencil"></ha-icon></button></span></div>`;
      })
      .join("");
    const order = this._data.rooms
      .map(
        (r, i, a) => `<div class="row"><span><span class="dot" style="background:${STATUS[this._kind(r)].color}"></span> ${esc(r.name)}</span>
          <span><button class="icon" data-act="order:${r.id}:-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(r.name)} nach oben"><ha-icon icon="mdi:arrow-up"></ha-icon></button>
          <button class="icon" data-act="order:${r.id}:1" ${i === a.length - 1 ? "disabled" : ""} aria-label="${esc(r.name)} nach unten"><ha-icon icon="mdi:arrow-down"></ha-icon></button></span></div>`
      )
      .join("");
    const auto = o.airing_auto !== false;
    return `<div class="grid">
      <section class="card sec" style="--t:#7C5CD6">
        <h2><span class="si"><ha-icon icon="mdi:home-account"></ha-icon></span>Anwesenheit &amp; Urlaub</h2>
        <div class="row"><div><div>Wer wohnt hier?</div><div class="muted small">Sind alle weg, wird auf Eco abgesenkt</div></div><span class="wrap">${persons || '<span class="muted small">Keine Personen</span>'}</span></div>
        ${this._stepper("opt:away_delay", Number(o.away_delay || 0), "min", "Absenken nach", "damit kurze Wege nichts auslösen")}
        <div class="row"><div><div>Urlaub</div><div class="muted small">alle Räume höchstens Eco, bis zum Ausschalten</div></div>${this._switch("vac-toggle", vac, "Urlaub")}</div>
      </section>
      <section class="card sec" style="--t:#E8701E">
        <h2><span class="si"><ha-icon icon="mdi:calendar-star"></ha-icon></span>Plan, Feiertage &amp; Ferien</h2>
        <div class="row"><div><div>Feiertage</div><div class="muted small">gelten wie Sonntag</div></div>${this._select("opt:holiday_entity", c.holiday, o.holiday_entity)}</div>
        <div class="row"><div><div>Schulferien</div><div class="muted small">Mo–Fr Samstagsplan in Räumen mit dieser Option</div></div>${this._select("opt:school_holiday_entity", c.calendar, o.school_holiday_entity)}</div>
        <div class="row"><div><div>Handänderung gilt</div><div class="muted small">am Thermostat oder in der App</div></div>${this._select("opt:manual_hold", MANUAL_HOLD, o.manual_hold || "next", { allowEmpty: false })}</div>
        <div class="row"><div><div>Sommerpflege Ventile</div><div class="muted small">Mai–Sept. mittwochs 11 Uhr 3 min ganz öffnen</div></div>${this._switch("opt-toggle:valve_exercise", !!o.valve_exercise, "Sommerpflege Ventile")}</div>
      </section>
      <section class="card sec" style="--t:#3D7BEA">
        <h2><span class="si"><ha-icon icon="mdi:weather-windy"></ha-icon></span>Lüften &amp; Hinweise</h2>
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
      <section class="card sec" style="--t:#1FA37F">
        <h2><span class="si"><ha-icon icon="mdi:cellphone-message"></ha-icon></span>Empfänger</h2>
        ${rec || '<div class="muted small row">Noch keine Empfänger – Hinweise erscheinen dann nur hier und als Sensoren.</div>'}
        ${this._recEdit === "new" ? this._recipientForm(null) : `<button class="add" data-act="rec-edit:new"><ha-icon icon="mdi:plus"></ha-icon>Empfänger hinzufügen</button>`}
        ${this._stepper("opt:battery_low", Number(o.battery_low || 20), "%", "Störung bei Batterie unter", "Thermostat und Raumfühler")}
        <div class="row"><div><div>Zusätzlich Skript</div><div class="muted small">bekommt title, message, tag, url</div></div>${this._select("opt:notify_script", c.script, o.notify_script)}</div>
      </section>
      <section class="card sec" style="--t:#8A929D">
        <h2><span class="si"><ha-icon icon="mdi:sort"></ha-icon></span>Reihenfolge der Räume</h2>
        ${order}
      </section>
    </div>`;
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

  _roomSettings(id) {
    const live = this._data.rooms.find((r) => r.id === id);
    const cfgRoom = this._cfg.rooms.find((r) => r.id === id);
    if (!cfgRoom) return `<div class="card empty">Raum nicht gefunden.</div>`;
    const steps = live
      ? `${STAGES.map((s) => this._stepper(`temp:${s}`, num(live.temps[s]), "°C", STAGE_LABEL[s])).join("")}
         ${this._stepper("lead", live.lead, "min", "Vorheizen", "wärmere Stufe so viel früher")}
         ${live.has_windows ? `${this._stepper("wopen", fmtDur(live.window_open_delay), "", "Fenster offen bis Pause")}${this._stepper("wclose", fmtDur(live.window_close_delay), "", "Fenster zu bis Weiterheizen")}` : ""}
         ${live.offset_entity ? this._stepper("offset", `${live.offset > 0 ? "+" : ""}${has(live.offset) ? num(live.offset) : "–"}`, "K", "Offset", live.remote_measurement ? (Number(live.offset) !== 0 ? "<b style='color:var(--error-color,#d93f3f)'>Bei Fernmessung verfälscht ein Offset ≠ 0 die Regelung</b>" : "Fernmessung ist an – Offset sollte 0 bleiben") : "korrigiert die Messung am Thermostat") : ""}`
      : `<div class="muted small">Wird nach dem Speichern geladen …</div>`;
    const others = this._data.rooms.filter((r) => r.id !== id);
    const copy = others.length
      ? `<div class="sub">Wochenplan übernehmen für</div><div class="wrap">${others
          .map((r) => `<button class="pill sm ${this._copyRooms.has(r.id) ? "on" : ""}" data-act="copyroom:${r.id}">${esc(r.name)}</button>`)
          .join("")}<button class="btn sm" data-act="copyrooms" ${this._copyRooms.size ? "" : "disabled"}>Übernehmen</button></div>`
      : "";
    return `<div class="grid">${this._roomForm(cfgRoom)}
      <section class="card sec" style="--t:#E8701E"><h2><span class="si"><ha-icon icon="mdi:thermometer"></ha-icon></span>Temperaturen &amp; Steuerung</h2>${steps}${copy}</section></div>`;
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
    return `<section class="card sec" style="--t:#3D7BEA">
      <h2><span class="si"><ha-icon icon="mdi:${cfgRoom ? "devices" : "plus"}"></ha-icon></span>${cfgRoom ? `${esc(cfgRoom.title)} · Geräte` : "Raum hinzufügen"}</h2>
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
        <div class="actions">${cfgRoom ? `<button class="btn danger" data-act="room-del">Raum entfernen</button><span class="grow"></span>` : ""}
          <button class="btn primary" data-act="room-save" ${this._form.dirty || !cfgRoom ? "" : "disabled"}>${cfgRoom ? "Änderungen speichern" : "Raum anlegen"}</button></div>
        ${cfgRoom ? `<div class="muted small">Beim Speichern lädt die Heizung kurz neu.</div>` : ""}
      </div>
    </section>`;
  }

  // ------------------------------------------------------------------ Bedienung

  _room() {
    return this._data.rooms.find((r) => r.id === this._roomId);
  }

  async _onClick(e) {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const [act, a, b] = el.dataset.act.split(":");
    const d = this._data;
    switch (act) {
      case "view":
        this._view = a;
        if (el.dataset.tab) this._stab = el.dataset.tab;
        if (a === "settings") this._loadCfg();
        this._draft = null;
        this._form = null;
        return this._render();
      case "room":
        this._view = "room";
        this._roomId = a;
        this._draft = null;
        this._day = null;
        this._copyDays.clear();
        return this._render();
      case "day":
        this._day = a;
        this._draft = null;
        this._copyDays.clear();
        return this._render();
      case "plan-toggle": {
        const r = this._room();
        return this._ws({ type: "heating_manager/set_room", room_id: r.id, active: !r.active });
      }
      case "stage":
      case "blk-del":
      case "blk-add": {
        const r = this._room();
        const day = this._day || DAYS[(new Date().getDay() + 6) % 7];
        this._draft = this._draft || JSON.parse(JSON.stringify(r.program[day]));
        if (act === "stage") this._draft[+a].stage = b;
        if (act === "blk-del") this._draft.splice(+a, 1);
        if (act === "blk-add") {
          const last = this._draft[this._draft.length - 1];
          this._draft.push({ start: fromMin(Math.min(toMin(last.start) + 60, 1439)), stage: last.stage === "comfort" ? "eco" : "comfort" });
        }
        return this._render();
      }
      case "copyday":
        this._copyDays.has(a) ? this._copyDays.delete(a) : this._copyDays.add(a);
        return this._render();
      case "quick": {
        const day = this._day || DAYS[(new Date().getDay() + 6) % 7];
        const set = { work: DAYS.slice(0, 5), weekend: ["sat", "sun"], all: DAYS }[a];
        set.filter((x) => x !== day).forEach((x) => this._copyDays.add(x));
        return this._render();
      }
      case "draft-cancel":
        this._draft = null;
        this._copyDays.clear();
        return this._render();
      case "draft-save": {
        const r = this._room();
        const day = this._day || DAYS[(new Date().getDay() + 6) % 7];
        const blocks = (this._draft || r.program[day]).slice().sort((x, y) => toMin(x.start) - toMin(y.start));
        const program = JSON.parse(JSON.stringify(r.program));
        program[day] = blocks;
        this._copyDays.forEach((x) => (program[x] = JSON.parse(JSON.stringify(blocks))));
        const draft = this._draft;
        this._draft = null;
        const ok = await this._ws({ type: "heating_manager/set_program", room_id: r.id, program });
        if (ok) this._copyDays.clear();
        else this._draft = draft;
        return this._render();
      }
      case "manual-reset":
        return this._ws({ type: "heating_manager/reset_manual", room_id: a });
      case "hist-reload":
        this._hist = {};
        return this._render();
      case "room-cfg":
        this._view = "settings";
        this._stab = a;
        this._draft = null;
        this._form = null;
        this._recEdit = null;
        this._copyRooms.clear();
        this._loadCfg();
        return this._render();
      case "stab":
        this._stab = a;
        this._form = null;
        this._recEdit = null;
        this._copyRooms.clear();
        return this._render();
      case "vac-toggle":
        return this._ws({ type: "heating_manager/set_vacation", active: !(d.vacation && d.vacation.active) });
      case "person": {
        const set = new Set(this._cfg.options.presence_entities || []);
        set.has(a) ? set.delete(a) : set.add(a);
        return this._ws({ type: "heating_manager/options_set", options: { presence_entities: [...set] } }, { cfg: true });
      }
      case "opt-toggle": {
        const cur = a === "airing_auto" ? this._cfg.options[a] !== false : !!this._cfg.options[a];
        return this._ws({ type: "heating_manager/options_set", options: { [a]: !cur } }, { cfg: true });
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
      case "copyroom":
        this._copyRooms.has(a) ? this._copyRooms.delete(a) : this._copyRooms.add(a);
        return this._render();
      case "copyrooms": {
        const src = d.rooms.find((r) => r.id === this._stab);
        const names = d.rooms.filter((r) => this._copyRooms.has(r.id)).map((r) => r.name).join(", ");
        if (!confirm(`Wochenplan von ${src.name} für ${names} übernehmen? Deren bisherige Pläne werden ersetzt.`)) return;
        const ok = await this._ws({ type: "heating_manager/copy_program", source_room_id: src.id, target_room_ids: [...this._copyRooms] });
        if (ok) this._copyRooms.clear();
        return this._render();
      }
      case "rec-edit":
        this._recEdit = a;
        this._form = null;
        return this._render();
      case "form-cancel":
        this._recEdit = null;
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
        const res = await this._ws({ type: "heating_manager/subentry_save", subentry_type: "recipient", ...(this._form.id !== "new" ? { subentry_id: this._form.id } : {}), data: this._form.data }, { cfg: true });
        if (res) {
          this._recEdit = null;
          this._form = null;
          this._render();
        }
        return;
      }
      case "rec-del": {
        if (!confirm("Diesen Empfänger entfernen?")) return;
        const res = await this._ws({ type: "heating_manager/subentry_delete", subentry_id: a }, { cfg: true });
        if (res) {
          this._recEdit = null;
          this._form = null;
          this._render();
        }
        return;
      }
      case "room-save": {
        const isNew = this._form.id === "new";
        const res = await this._ws({ type: "heating_manager/subentry_save", subentry_type: "room", ...(isNew ? {} : { subentry_id: this._form.id }), data: this._form.data }, { cfg: true });
        if (res) {
          this._stab = res.subentry_id || this._stab;
          this._form = null;
          this._render();
        }
        return;
      }
      case "room-del": {
        const name = this._form.data.name;
        if (!confirm(`Raum „${name}“ entfernen? Wochenplan und Einstellungen dieses Raums gehen verloren. Das Thermostat behält seinen letzten Wert.`)) return;
        const res = await this._ws({ type: "heating_manager/subentry_delete", subentry_id: this._form.id }, { cfg: true });
        if (res) {
          this._stab = "general";
          this._form = null;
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
        humidity_threshold: [1, 40, 95], humidity_minutes: [1, 1, 120],
      }[key];
      const v = Math.min(cfg[2], Math.max(cfg[1], Number(o[key] || 0) + cfg[0] * dir));
      return this._ws({ type: "heating_manager/options_set", options: { [key]: v } }, { cfg: true });
    }
    const r = this._data.rooms.find((x) => x.id === this._stab);
    if (!r) return;
    if (kind === "temp") {
      const v = Math.min(30, Math.max(5, r.temps[key] + 0.5 * dir));
      return this._ws({ type: "heating_manager/set_room", room_id: r.id, temps: { [key]: v } });
    }
    if (kind === "lead") return this._ws({ type: "heating_manager/set_room", room_id: r.id, lead: Math.min(180, Math.max(0, r.lead + 5 * dir)) });
    if (kind === "wopen") {
      const st = r.window_open_delay + dir <= 60 ? 15 : 30;
      return this._ws({ type: "heating_manager/set_room", room_id: r.id, window_open_delay: Math.min(900, Math.max(0, r.window_open_delay + st * dir)) });
    }
    if (kind === "wclose") return this._ws({ type: "heating_manager/set_room", room_id: r.id, window_close_delay: Math.min(600, Math.max(0, r.window_close_delay + 5 * dir)) });
    if (kind === "offset") {
      const [mn, mx, st] = r.offset_limits || [-5, 5, 0.5];
      const v = Math.round(Math.min(mx, Math.max(mn, (Number(r.offset) || 0) + st * dir)) * 100) / 100;
      return this._ws({ type: "heating_manager/set_offset", room_id: r.id, value: v });
    }
  }

  _onChange(e) {
    const el = e.target.closest("[data-field]");
    if (!el) return;
    const [kind, key] = el.dataset.field.split(":");
    const value = el.value;
    if (kind === "opt") {
      return this._ws({ type: "heating_manager/options_set", options: { [key]: key.startsWith("quiet") ? `${value}:00` : value } }, { cfg: true });
    }
    if (kind === "blk-time") {
      const r = this._room();
      const day = this._day || DAYS[(new Date().getDay() + 6) % 7];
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
      return `<section class="card hist"><div class="rh"><h2>Verlauf · 24 Stunden</h2></div><div class="muted small hl">Lade Verlauf …</div></section>`;
    }
    if (h.error) {
      return `<section class="card hist"><div class="rh"><h2>Verlauf · 24 Stunden</h2><button class="link" data-act="hist-reload">Neu laden</button></div><div class="muted small hl">${esc(h.error)}</div></section>`;
    }
    if (Date.now() - h.at > HIST_TTL) this._loadHist(r);
    const { ist, soll, off, valve } = this._histSeries(r, h);
    // Breite in echten Pixeln, damit die Schrift auf Handy und Desktop gleich groß ist
    const W = Math.max(300, Math.min(1600, ((this.shadowRoot.getElementById("main") || {}).clientWidth || 900) - 42));
    const H = W < 500 ? 190 : 230, L = 34, R = W - (r.valve_entity ? 38 : 8), T = 10, B = H - 24;
    const t0 = h.start, t1 = h.end;
    const X = (t) => L + ((Math.max(t0, Math.min(t1, t)) - t0) / (t1 - t0)) * (R - L);
    const vals = ist.concat(soll).map((p) => p.v).filter((v) => v !== null);
    if (!vals.length) {
      return `<section class="card hist"><div class="rh"><h2>Verlauf · 24 Stunden</h2></div><div class="muted small hl">Keine Werte aufgezeichnet.</div></section>`;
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
    return `<section class="card hist">
      <div class="rh"><h2>Verlauf · 24 Stunden</h2>
        <span class="hleg"><span><i style="background:#E8701E"></i>Ist</span><span><i class="dash"></i>Soll</span>${r.valve_entity ? `<span><i style="background:${tint("#3D7BEA", 45)}"></i>Ventil</span>` : ""}${shade ? `<span><i style="background:var(--divider-color,#e5e5e5)"></i>Fensterpause</span>` : ""}</span></div>
      <svg viewBox="0 0 ${W} ${H}" class="hsvg" role="img" aria-label="Verlauf ${esc(r.name)}: Ist ${lastIst ? num(lastIst.v) : "–"} Grad">
        ${shade}${grid.join("")}${ticks.join("")}
        ${varea ? `<path d="${varea}" class="hvalve"/>` : ""}
        <path d="${path(soll, Y, true)}" class="hsoll"/>
        <path d="${path(ist, Y, false)}" class="hist-line"/>
        ${r.valve_entity ? `<text x="${R + 4}" y="${T + 4}" class="hy">100 %</text><text x="${R + 4}" y="${B + 3}" class="hy">0 %</text>` : ""}
      </svg>
    </section>`;
  }

  // ------------------------------------------------------------------ Aussehen

  _style() {
    return `<style>
      :host { display:block; min-height:100vh; background:var(--primary-background-color,#f6f7f9); color:var(--primary-text-color,#1b1f24);
        font-family:var(--paper-font-body1_-_font-family, var(--ha-font-family-body, Roboto, system-ui, sans-serif)); container-type:inline-size; }
      ha-icon { --mdc-icon-size:18px; }
      button { font:inherit; cursor:pointer; color:inherit; }
      button[disabled] { opacity:.4; cursor:default; }
      button:focus-visible, select:focus-visible, input:focus-visible { outline:2px solid var(--primary-color,#03a9f4); outline-offset:2px; }
      .muted { color:var(--secondary-text-color); } .small { font-size:12.5px; } .grow { flex:1; }
      .top { display:flex; flex-wrap:wrap; align-items:center; gap:14px; padding:12px 24px; background:var(--card-background-color,#fff); border-bottom:1px solid var(--divider-color,#e6e8ec); position:sticky; top:0; z-index:2; }
      .menu:empty { display:none; }
      .brand { display:flex; align-items:center; gap:12px; flex:1 1 220px; }
      .logo { width:40px; height:40px; border-radius:12px; display:grid; place-items:center; background:${tint("#E8701E", 16)}; color:#E8701E; --mdc-icon-size:22px; }
      .title { font-size:20px; font-weight:600; } .hsub { font-size:13px; color:var(--secondary-text-color); }
      .segnav { display:flex; gap:4px; padding:4px; border-radius:12px; background:var(--secondary-background-color,#eef0f3); }
      .segnav button { min-height:40px; padding:0 16px; border:none; border-radius:9px; background:transparent; color:var(--secondary-text-color); font-weight:600; }
      .segnav button.on { background:var(--card-background-color,#fff); color:var(--primary-text-color); box-shadow:0 1px 3px rgba(0,0,0,.15); }
      .outside { text-align:right; min-width:80px; } .outside .big { font-size:26px; font-weight:300; line-height:1.1; }
      main { max-width:1280px; margin:0 auto; padding:20px 24px 48px; box-sizing:border-box; }
      .empty { padding:48px 16px; text-align:center; color:var(--secondary-text-color); }
      .err { display:flex; gap:8px; align-items:center; padding:12px 16px; border-radius:12px; margin-bottom:16px; background:${tint("#D93F3F", 14)}; color:var(--error-color,#d93f3f); }
      .card { background:var(--card-background-color,#fff); border:1px solid var(--divider-color,#e6e8ec); border-radius:20px; padding:20px; box-sizing:border-box; }
      .chips { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px; }
      .chip { padding:6px 12px; border-radius:999px; font-size:13px; font-weight:600; }
      .dot { display:inline-block; width:10px; height:10px; border-radius:50%; flex:none; }
      .h2 { font-size:17px; font-weight:600; margin:0 0 12px; }
      .cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:16px; }
      .rh { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; }
      .rh h2, .rh h3 { margin:0; font-size:17px; font-weight:600; } .rh h2 { font-size:19px; }
      .badge { padding:6px 12px; border-radius:999px; font-size:12.5px; font-weight:600; }
      .gauge { position:relative; margin:8px auto 0; max-width:100%; }
      .gauge svg { width:100%; height:100%; display:block; } .tick { font-size:10px; fill:var(--secondary-text-color); }
      .gval { position:absolute; left:0; right:0; top:34%; text-align:center; }
      .gnum { font-size:44px; font-weight:300; line-height:1; } .gnum span { font-size:16px; vertical-align:top; margin-left:2px; }
      .gsub { font-size:13px; color:var(--secondary-text-color); margin-top:6px; } .gsub b { color:var(--primary-text-color); }
      .slow { margin-top:8px; padding:12px 14px; border-radius:14px; background:${tint("#C2410C", 12)}; color:#B23A0A; }
      .manual { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-top:8px; padding:12px 14px; border-radius:14px; background:${tint("#7C5CD6", 14)}; color:#6A4BC4; }
      .manual .btn { min-height:36px; }
      .hist { margin-top:16px; } .hl { padding:24px 0; }
      .hsvg { width:100%; height:auto; display:block; margin-top:8px; overflow:visible; }
      .hy { font-size:11px; }
      .hg { stroke:var(--divider-color,#e5e5e5); stroke-width:1; } .hy { font-size:10.5px; fill:var(--secondary-text-color); }
      .hoff { fill:var(--divider-color,#e5e5e5); opacity:.55; }
      .hvalve { fill:color-mix(in srgb, #3D7BEA 22%, transparent); stroke:none; }
      .hsoll { fill:none; stroke:#5C6BC0; stroke-width:2; stroke-dasharray:5 4; }
      .hist-line { fill:none; stroke:#E8701E; stroke-width:2.4; stroke-linejoin:round; }
      .hleg { display:flex; flex-wrap:wrap; gap:12px; font-size:12.5px; color:var(--secondary-text-color); }
      .hleg span { display:inline-flex; align-items:center; gap:6px; } .hleg i { width:14px; height:4px; border-radius:2px; display:inline-block; }
      .hleg i.dash { background:repeating-linear-gradient(90deg,#5C6BC0 0 5px,transparent 5px 8px); }
      .airing { margin-top:8px; padding:12px 14px; border-radius:14px; background:${tint("#3D7BEA", 14)}; color:#2D6BDA; }
      .airing.over { background:${tint("#E8701E", 16)}; color:#C25A12; }
      .at { font-size:14px; font-weight:600; } .as { font-size:12px; margin-top:2px; }
      .bar { height:6px; border-radius:3px; margin-top:8px; overflow:hidden; background:color-mix(in srgb, currentColor 18%, transparent); }
      .bar span { display:block; height:6px; background:currentColor; }
      .stats { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:8px; margin-top:14px; }
      .stat { background:var(--secondary-background-color,#f4f5f7); border-radius:12px; padding:10px 6px; text-align:center; }
      .sl { font-size:10px; letter-spacing:.03em; overflow-wrap:anywhere; text-transform:uppercase; color:var(--secondary-text-color); }
      .sv { font-size:16px; font-weight:600; margin-top:2px; }
      .rc.click { cursor:pointer; transition:border-color .15s, box-shadow .15s; }
      .rc.click:hover { border-color:var(--primary-color,#03a9f4); box-shadow:0 2px 10px rgba(0,0,0,.06); }
      .rc.click:focus-visible { outline:2px solid var(--primary-color,#03a9f4); outline-offset:2px; }
      .rl { display:flex; gap:16px; }
      .rf { display:flex; justify-content:space-between; align-items:center; margin-top:10px; font-size:13px; color:var(--secondary-text-color); }
      .link { border:none; background:none; color:var(--primary-color); font-weight:600; min-height:44px; padding:0; }
      .pills, .wrap { display:flex; flex-wrap:wrap; gap:8px; align-items:center; } .pills { margin-bottom:16px; }
      .pill { display:inline-flex; align-items:center; gap:8px; min-height:40px; padding:0 14px; border-radius:999px; border:1px solid var(--divider-color,#dde1e6);
        background:var(--card-background-color,#fff); font-weight:600; }
      .pill.on { background:var(--primary-text-color); color:var(--card-background-color,#fff); border-color:var(--primary-text-color); }
      .pill.sm { min-height:34px; padding:0 12px; font-weight:500; font-size:13.5px; } .pill.ghost { border-style:dashed; color:var(--secondary-text-color); }
      .pt { opacity:.7; font-weight:400; } .pw { color:var(--error-color,#d93f3f); --mdc-icon-size:16px; } .pi { --mdc-icon-size:16px; margin-right:-4px; }
      .split { display:flex; flex-wrap:wrap; gap:16px; align-items:flex-start; }
      .split .side { flex:1 1 300px; } .split .main { flex:999 1 520px; min-width:0; }
      .row { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:10px 0; border-top:1px solid var(--divider-color,#eef0f3); }
      .row:first-of-type { border-top:none; } .rowr { display:flex; align-items:center; gap:6px; }
      .week { display:flex; flex-direction:column; gap:4px; margin-top:12px; }
      .day { display:flex; align-items:center; gap:10px; min-height:38px; padding:3px 8px; margin:0 -8px; border:none; border-radius:10px; background:transparent; text-align:left; }
      .day:hover { background:var(--secondary-background-color); } .day.sel { background:color-mix(in srgb, var(--primary-color) 13%, transparent); }
      .dl { width:26px; font-size:13px; color:var(--secondary-text-color); } .day.today .dl { color:var(--primary-color); font-weight:700; }
      .dbar { position:relative; flex:1; height:26px; border-radius:7px; overflow:hidden; background:var(--divider-color,#eceef1); }
      .seg { position:absolute; top:0; bottom:0; } .now { position:absolute; top:0; bottom:0; width:2px; background:var(--primary-text-color); }
      .scale { display:flex; gap:10px; } .scale > span:first-child { width:26px; } .ticks { position:relative; flex:1; height:14px; }
      .ticks i { position:absolute; transform:translateX(-50%); font-style:normal; font-size:11px; color:var(--secondary-text-color); }
      .ticks i:first-child { transform:none; } .ticks i:last-child { transform:translateX(-100%); }
      .legend { display:flex; flex-wrap:wrap; gap:16px; margin-top:10px; font-size:13px; } .legend span { display:inline-flex; align-items:center; gap:6px; }
      .editor { margin-top:16px; padding:16px; border-radius:16px; background:var(--secondary-background-color,#f6f7f9); }
      .et { font-weight:600; margin-bottom:8px; }
      .brow { display:flex; align-items:center; gap:8px; margin:6px 0; }
      .time, .t0 { width:104px; flex:none; box-sizing:border-box; padding:9px 8px; border-radius:10px; border:1px solid var(--divider-color,#dde1e6);
        background:var(--card-background-color,#fff); color:var(--primary-text-color); font:inherit; }
      .t0 { display:inline-block; text-align:center; color:var(--secondary-text-color); }
      .sgroup { display:flex; gap:4px; flex:1; min-width:0; }
      .sbtn { flex:1; display:flex; align-items:center; justify-content:center; gap:4px; min-height:42px; padding:0 4px; border-radius:10px; border:1px solid var(--divider-color,#dde1e6);
        background:var(--card-background-color,#fff); font-size:13.5px; min-width:0; }
      .sbtn ha-icon { color:var(--c); --mdc-icon-size:16px; } .sbtn.on { background:var(--c); border-color:var(--c); color:#fff; font-weight:600; } .sbtn.on ha-icon { color:#fff; }
      .ib { width:40px; flex:none; }
      .icon { display:inline-grid; place-items:center; width:40px; height:40px; flex:none; border-radius:50%; border:none; background:transparent; }
      .icon:hover { background:var(--secondary-background-color); }
      .add { display:flex; align-items:center; justify-content:center; gap:6px; width:100%; min-height:44px; margin:8px 0; border-radius:12px;
        border:1px dashed var(--divider-color,#c9ced6); background:transparent; color:var(--primary-color); font-weight:600; }
      .copy { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:6px; }
      .actions { display:flex; gap:8px; justify-content:flex-end; align-items:center; margin-top:12px; flex-wrap:wrap; }
      .btn { min-height:44px; padding:0 18px; border-radius:12px; border:1px solid var(--divider-color,#dde1e6); background:var(--card-background-color,#fff); font-weight:600; }
      .btn.sm { min-height:34px; padding:0 12px; } .btn.primary { background:var(--primary-text-color); color:var(--card-background-color,#fff); border-color:var(--primary-text-color); }
      .btn.danger { color:var(--error-color,#d93f3f); border-color:${tint("#D93F3F", 45)}; }
      .sw { position:relative; width:52px; height:30px; flex:none; border-radius:999px; border:none; padding:0; background:var(--disabled-text-color,#c9ced6); transition:background .2s; }
      .sw span { position:absolute; top:3px; left:3px; width:24px; height:24px; border-radius:50%; background:#fff; box-shadow:0 1px 2px rgba(0,0,0,.3); transition:left .2s; }
      .sw.on { background:#1FA37F; } .sw.on span { left:25px; }
      .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap:16px; align-items:start; }
      .sec { background:${"color-mix(in srgb, var(--t) 5%, var(--card-background-color,#fff))"}; border-color:color-mix(in srgb, var(--t) 22%, var(--divider-color,#e6e8ec)); }
      .sec h2 { display:flex; align-items:center; gap:10px; margin:0 0 8px; font-size:17px; font-weight:600; }
      .si { width:36px; height:36px; border-radius:10px; display:grid; place-items:center; background:color-mix(in srgb, var(--t) 16%, transparent); color:var(--t); }
      .stepper { display:flex; align-items:center; gap:4px; flex:none; } .stepper b { min-width:82px; text-align:center; font-variant-numeric:tabular-nums; }
      .stepper small { font-weight:400; color:var(--secondary-text-color); }
      .round { width:36px; height:36px; border-radius:50%; border:none; background:color-mix(in srgb, var(--t, #8a929d) 14%, transparent); display:grid; place-items:center; }
      select, .form input { font:inherit; padding:9px 10px; border-radius:10px; border:1px solid var(--divider-color,#dde1e6); background:var(--card-background-color,#fff);
        color:var(--primary-text-color); max-width:100%; min-width:0; }
      .row select { width:min(260px, 52%); }
      .form { display:flex; flex-direction:column; gap:12px; padding-top:4px; }
      .form label, .lbl { display:flex; flex-direction:column; gap:4px; font-size:13px; color:var(--secondary-text-color); }
      .form label select, .form label input { width:100%; box-sizing:border-box; color:var(--primary-text-color); font-size:14px; }
      .sub { font-size:12px; text-transform:uppercase; letter-spacing:.05em; color:var(--secondary-text-color); margin:14px 0 6px; }
      code { font-size:12px; background:var(--secondary-background-color); padding:1px 5px; border-radius:5px; }
      @container (max-width: 600px) {
        .top { padding:10px 12px; } main { padding:14px 12px 40px; }
        .segnav { order:3; width:100%; } .segnav button { flex:1; padding:0 8px; }
        .sbtn ha-icon { display:none; } .sbtn { font-size:12.5px; }
        .time, .t0 { width:88px; padding:9px 4px; }
        .row select { width:100%; } .row { flex-wrap:wrap; }
      }
    </style>`;
  }
}

if (!customElements.get("heating-manager-panel")) customElements.define("heating-manager-panel", HeatingManagerPanel);
console.info(`%c HEIZUNG-PANEL %c ${HM_VERSION} `, "background:#E8701E;color:#fff", "background:#333;color:#fff");
