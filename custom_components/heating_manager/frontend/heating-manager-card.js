/* Heizung-Karte – Wochenplan mit Stufen (Komfort / Eco / Nacht).
 * Läuft ohne Build-Schritt. Daten kommen über die WebSocket-Schnittstelle der Integration
 * (Abo: heating_manager/subscribe, Änderungen erscheinen sofort).
 *
 * Konfiguration (alles optional, auch über den visuellen Editor):
 *   type: custom:heating-manager-card
 *   title: Heizung
 *   room: Wohnzimmer        # Name oder ID; ohne Angabe: alle Räume mit Auswahl
 *   show_settings: true     # Bereich „Einstellungen“ anzeigen
 *   show_vacation: true     # Schalter „Urlaubsmodus“ anzeigen
 */
const HP_VERSION = "1.0.0";
const DAYS_ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABEL = { mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So" };
const DAY_LONG = { mon: "Montag", tue: "Dienstag", wed: "Mittwoch", thu: "Donnerstag", fri: "Freitag", sat: "Samstag", sun: "Sonntag" };
const STAGES = ["comfort", "eco", "night"];
const STAGE_LABEL = { comfort: "Komfort", eco: "Eco", night: "Nacht" };
const STAGE_ICON = { comfort: "mdi:sofa", eco: "mdi:leaf", night: "mdi:weather-night" };
const STAGE_COLOR = {
  comfort: "var(--heating-manager-comfort, #f4a020)",
  eco: "var(--heating-manager-eco, #43a047)",
  night: "var(--heating-manager-night, #5c6bc0)",
};
const REASON_LABEL = { plan: "nach Plan", vacation: "Urlaubsmodus", away: "alle weg" };
const PROBLEM_LABEL = { thermostat: "Thermostat nicht erreichbar", temperature_sensor: "Raumfühler liefert keinen Wert" };

const toMin = (s) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = (v, d = 1) => Number(v).toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: d });
const fmtTemp = (t) => (t === null || t === undefined ? "–" : `${num(t)} °C`);
const has = (v) => v !== null && v !== undefined;
const fmtDur = (sec) => {
  sec = Number(sec) || 0;
  if (sec < 60) return { v: String(sec), u: "s" };
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return { v: r ? `${m}:${String(r).padStart(2, "0")}` : String(m), u: "min" };
};

class HeatingCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null;
    this._roomId = null;
    this._editDay = null;
    this._draft = null;
    this._copyTo = new Set();
    this._copyRooms = new Set();
    this._settingsOpen = false;
    this._error = "";
    this._unsub = null;
    this._poll = null;
    this._pendingRender = false;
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
    if (this._hass && !this._unsub && !this._poll) this._connect();
  }

  disconnectedCallback() {
    this._disconnect();
  }

  getCardSize() {
    return 9;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  static getStubConfig() {
    return { title: "Heizung" };
  }

  static getConfigElement() {
    return document.createElement("heating-manager-card-editor");
  }

  // ------------------------------------------------------------ Daten

  async _connect() {
    if (!this._hass) return;
    try {
      this._unsub = await this._hass.connection.subscribeMessage((data) => this._receive(data), {
        type: "heating_manager/subscribe",
      });
    } catch (e) {
      // Ältere Integration ohne Abo: alle 20 s abfragen
      this._load();
      this._poll = setInterval(() => this._load(), 20000);
    }
  }

  _disconnect() {
    if (this._unsub) {
      Promise.resolve(this._unsub).then((u) => typeof u === "function" && u()).catch(() => {});
      this._unsub = null;
    }
    if (this._poll) {
      clearInterval(this._poll);
      this._poll = null;
    }
  }

  async _load() {
    try {
      this._receive(await this._hass.callWS({ type: "heating_manager/get" }));
    } catch (e) {
      this._error = (e && e.message) || "Heizung nicht erreichbar";
      this._render();
    }
  }

  _receive(data) {
    this._data = data;
    this._error = "";
    // Während der Bearbeitung nicht neu zeichnen (Eingaben bleiben erhalten)
    const focused = this.shadowRoot.activeElement;
    if (this._draft || (focused && focused.tagName === "INPUT")) {
      this._pendingRender = true;
      return;
    }
    this._render();
  }

  async _call(msg) {
    try {
      this._data = await this._hass.callWS(msg);
      this._error = "";
      return true;
    } catch (e) {
      this._error = (e && e.message) || "Fehler";
      return false;
    } finally {
      this._render();
    }
  }

  _rooms() {
    const rooms = (this._data && this._data.rooms) || [];
    const want = this._config && this._config.room;
    if (!want) return rooms;
    return rooms.filter((r) => r.id === want || r.name.toLowerCase() === String(want).toLowerCase());
  }

  _current() {
    const rooms = this._rooms();
    return rooms.find((r) => r.id === this._roomId) || rooms[0] || null;
  }

  // ------------------------------------------------------------ Darstellung

  _render() {
    this._pendingRender = false;
    const root = this.shadowRoot;
    const title = (this._config && this._config.title) || "Heizung";
    if (!this._data) {
      root.innerHTML = `${this._style()}<ha-card><div class="head"><div class="title">${esc(title)}</div></div>
        <div class="empty">${esc(this._error || "Lade …")}</div></ha-card>`;
      return;
    }
    const d = this._data;
    const rooms = this._rooms();
    const room = this._current();
    if (room) this._roomId = room.id;

    const chips = [];
    if (d.holiday_today) chips.push(`<span class="chip"><ha-icon icon="mdi:party-popper"></ha-icon>Feiertag · Sonntagsplan</span>`);
    if (d.school_today) chips.push(`<span class="chip"><ha-icon icon="mdi:school-outline"></ha-icon>Schulferien</span>`);
    if (d.away) chips.push(`<span class="chip"><ha-icon icon="mdi:home-export-outline"></ha-icon>Alle weg</span>`);
    if (d.vacation.active) chips.push(`<span class="chip warn"><ha-icon icon="mdi:palm-tree"></ha-icon>Urlaub</span>`);

    let body;
    if (!room) {
      body = `<div class="empty">Noch kein Raum angelegt.<br><span class="muted">Seitenleiste → Heizung → Einstellungen → „+ Raum“</span></div>`;
    } else {
      body = [
        rooms.length > 1 ? this._tabs(rooms, room) : "",
        this._hero(room),
        this._infoRow(room),
        this._week(room),
        this._editor(room),
        this._settings(room, rooms),
      ].join("");
    }

    root.innerHTML = `${this._style()}<ha-card>
      <div class="head"><div class="title">${esc(title)}</div><div class="chips">${chips.join("")}</div></div>
      ${body}
      ${this._vacation(d.vacation)}
      ${this._error ? `<div class="err"><ha-icon icon="mdi:alert-circle-outline"></ha-icon>${esc(this._error)}</div>` : ""}
    </ha-card>`;
    this._bind(room, rooms);
  }

  _tabs(rooms, room) {
    return `<div class="tabs" role="tablist">${rooms
      .map(
        (r) => `<button class="tab ${r.id === room.id ? "on" : ""}" data-room="${r.id}" role="tab" aria-selected="${r.id === room.id}">
          <span class="dot" style="background:${STAGE_COLOR[r.stage] || "var(--disabled-text-color)"}"></span>${esc(r.name)}
          ${has(r.current_temperature) ? `<span class="tt">${num(r.current_temperature)}°</span>` : ""}
          ${r.window_alert ? `<ha-icon class="tabwarn" icon="mdi:window-open-variant"></ha-icon>` : ""}
          ${r.humidity_alert ? `<ha-icon class="tabwarn" icon="mdi:weather-windy"></ha-icon>` : ""}
          ${r.problem ? `<ha-icon class="tabwarn" icon="mdi:alert"></ha-icon>` : ""}</button>`
      )
      .join("")}</div>`;
  }

  _hero(room) {
    let status = REASON_LABEL[room.reason] || "";
    let statusCls = "";
    if (room.heating === true) status = `${status ? status + " · " : ""}Ventil ${Math.round(room.valve)} % offen`;
    else if (room.heating === false && typeof room.current_temperature === "number" && room.current_temperature < (room.manual ? room.manual.target : room.target) - 0.3)
      status = `${status ? status + " · " : ""}Ventil zu – Thermostat wartet`;
    if (!room.active) {
      status = "Plan pausiert – es wird nichts geschrieben";
      statusCls = "muted";
    } else if (room.paused) {
      status = "Fenster offen – Heizung pausiert";
      statusCls = "warn";
    } else if (!room.available) {
      status = "Thermostat nicht erreichbar";
      statusCls = "warn";
    } else if (room.underheat) {
      status = `Wird nicht warm – ${room.underheat_hint || ""}`;
      statusCls = "warn";
    }
    const next = room.next_change
      ? `<div class="next"><ha-icon icon="mdi:clock-outline"></ha-icon>ab ${this._fmtNext(room.next_change)} ${STAGE_LABEL[room.next_stage] || ""}</div>`
      : "";
    const ist = has(room.current_temperature)
      ? `<div class="big">${num(room.current_temperature)}<span class="unit">°C</span></div><div class="caption">im Raum</div>`
      : `<div class="big dim">–</div><div class="caption">kein Raumfühler</div>`;
    return `<div class="hero">
      <div class="ist">${ist}</div>
      <div class="soll">
        <div class="stage" style="--c:${STAGE_COLOR[room.stage] || "var(--disabled-text-color)"}">
          <ha-icon icon="${STAGE_ICON[room.stage] || "mdi:thermostat"}"></ha-icon>
          <span>${room.manual ? "Manuell" : STAGE_LABEL[room.stage] || "–"}</span><b>${fmtTemp(room.manual ? room.manual.target : room.target)}</b>
        </div>
        <div class="status ${statusCls}">${esc(status)}</div>
        ${room.manual ? `<button class="btn small" data-act="manual-reset">Zurück zum Plan (${fmtTemp(room.target)})</button>` : next}
      </div>
      <label class="toggle" title="Plan für diesen Raum an/aus">
        <input type="checkbox" id="active" ${room.active ? "checked" : ""}><span class="track"><span class="knob"></span></span>
        <span class="tlabel">Plan</span>
      </label>
    </div>`;
  }

  _infoRow(room) {
    const items = [];
    if (has(room.current_humidity)) items.push(`<span class="info"><ha-icon icon="mdi:water-percent"></ha-icon>${num(room.current_humidity, 0)} %</span>`);
    if (room.remote_measurement !== null && room.remote_measurement !== undefined) {
      items.push(
        `<span class="info ${room.remote_measurement ? "" : "off"}"><ha-icon icon="mdi:access-point${room.remote_measurement ? "" : "-off"}"></ha-icon>Fernmessung ${room.remote_measurement ? "an" : "aus"}</span>`
      );
    }
    if (has(room.offset)) {
      const bad = room.remote_measurement && Number(room.offset) !== 0;
      items.push(`<span class="info ${bad ? "warn" : ""}"><ha-icon icon="mdi:plus-minus-variant"></ha-icon>Offset ${room.offset > 0 ? "+" : ""}${num(room.offset)} K</span>`);
    }
    if (room.window_alert) items.push(`<span class="info warn"><ha-icon icon="mdi:window-open-variant"></ha-icon>Fenster ${this._since(room.window_open_since)} offen – bitte schließen</span>`);
    if (room.humidity_alert) items.push(`<span class="info warn"><ha-icon icon="mdi:weather-windy"></ha-icon>Luftfeuchte hoch – bitte lüften</span>`);
    if (room.school_weekend) items.push(`<span class="info"><ha-icon icon="mdi:school-outline"></ha-icon>Ferien = Wochenende</span>`);
    if (room.problem) {
      const txt = (room.problems || []).map((p) => PROBLEM_LABEL[p] || p).join(", ");
      items.push(`<span class="info warn"><ha-icon icon="mdi:alert"></ha-icon>${esc(txt)}</span>`);
    }
    return items.length ? `<div class="inforow">${items.join("")}</div>` : "";
  }

  _since(iso) {
    if (!iso) return "";
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return min < 60 ? `seit ${min} min` : `seit ${Math.floor(min / 60)} h ${min % 60} min`;
  }

  _todayKey() {
    const d = this._data;
    const js = new Date().getDay(); // 0 = So
    const key = DAYS_ORDER[(js + 6) % 7];
    if (d.holiday_today) return "sun";
    if (d.school_today && this._current() && this._current().school_weekend && js >= 1 && js <= 5) return "sat";
    return key;
  }

  _week(room) {
    const realToday = DAYS_ORDER[(new Date().getDay() + 6) % 7];
    const usedPlan = this._todayKey();
    const now = new Date();
    const nowPct = ((now.getHours() * 60 + now.getMinutes()) / 1440) * 100;
    const rows = DAYS_ORDER.map((day) => {
      const isToday = day === realToday;
      const blocks = isToday ? room.program[usedPlan] : room.program[day];
      const note = isToday && usedPlan !== day ? `<span class="note">${DAY_LABEL[usedPlan]}-Plan</span>` : "";
      return `<button class="day ${isToday ? "today" : ""} ${this._editDay === day ? "sel" : ""}" data-day="${day}" aria-label="${DAY_LONG[day]} bearbeiten">
          <span class="dl">${DAY_LABEL[day]}</span>
          <span class="bar">${this._segments(blocks)}${isToday ? `<span class="now" style="left:${nowPct}%"></span>` : ""}</span>
          ${note}
        </button>`;
    }).join("");
    const scale = `<div class="scale"><span class="dl"></span><span class="ticks">${[0, 6, 12, 18, 24]
      .map((h) => `<span style="left:${(h / 24) * 100}%">${h}</span>`)
      .join("")}</span></div>`;
    const legend = `<div class="legend">${STAGES.map(
      (s) => `<span><span class="dot" style="background:${STAGE_COLOR[s]}"></span>${STAGE_LABEL[s]} ${fmtTemp(room.temps[s])}</span>`
    ).join("")}</div>`;
    return `<div class="section"><div class="stitle">Wochenplan <span class="muted">· Tag antippen zum Bearbeiten</span></div>
      <div class="week">${rows}${scale}</div>${legend}</div>`;
  }

  _segments(blocks) {
    return blocks
      .map((b, i) => {
        const start = toMin(b.start);
        const end = i + 1 < blocks.length ? toMin(blocks[i + 1].start) : 1440;
        return `<span class="seg" style="left:${(start / 1440) * 100}%;width:${((end - start) / 1440) * 100}%;background:${STAGE_COLOR[b.stage]}"
          title="${b.start}–${end === 1440 ? "24:00" : fromMin(end)} ${STAGE_LABEL[b.stage]}"></span>`;
      })
      .join("");
  }

  _editor(room) {
    if (!this._editDay || !this._draft) return "";
    const day = this._editDay;
    const rows = this._draft
      .map((b, i) => {
        const seg = STAGES.map(
          (s) => `<button class="sbtn ${b.stage === s ? "on" : ""}" style="--c:${STAGE_COLOR[s]}" data-i="${i}" data-stage="${s}">
            <ha-icon icon="${STAGE_ICON[s]}"></ha-icon><span>${STAGE_LABEL[s]}</span></button>`
        ).join("");
        return `<div class="brow">
          ${i === 0 ? `<span class="t0">00:00</span>` : `<input type="time" data-i="${i}" value="${b.start}" aria-label="Beginn">`}
          <div class="seggroup">${seg}</div>
          ${i === 0 ? `<span class="delph"></span>` : `<button class="icon" data-del="${i}" aria-label="Block löschen"><ha-icon icon="mdi:delete-outline"></ha-icon></button>`}
        </div>`;
      })
      .join("");
    const others = DAYS_ORDER.filter((x) => x !== day);
    const copies = others
      .map((x) => `<button class="pill ${this._copyTo.has(x) ? "on" : ""}" data-copy="${x}">${DAY_LABEL[x]}</button>`)
      .join("");
    return `<div class="editor">
      <div class="etitle"><ha-icon icon="mdi:pencil"></ha-icon>${DAY_LONG[day]} bearbeiten</div>
      ${rows}
      <button class="add" data-act="add"><ha-icon icon="mdi:plus"></ha-icon>Zeitblock hinzufügen</button>
      <div class="copy"><span class="muted">Auch für:</span>${copies}
        <button class="pill ghost" data-quick="work">Mo–Fr</button><button class="pill ghost" data-quick="weekend">Sa–So</button><button class="pill ghost" data-quick="all">alle</button></div>
      <div class="actions"><button class="btn" data-act="cancel">Abbrechen</button><button class="btn primary" data-act="save">Speichern</button></div>
    </div>`;
  }

  _stepper(id, value, unit, label, icon, color) {
    return `<div class="setrow">
      <span class="slabel">${icon ? `<ha-icon icon="${icon}" style="color:${color || "inherit"}"></ha-icon>` : ""}${label}</span>
      <div class="stepper">
        <button class="icon" data-step="${id}" data-dir="-1" aria-label="${label} verringern"><ha-icon icon="mdi:minus"></ha-icon></button>
        <span class="sval">${value}${unit ? ` <small>${unit}</small>` : ""}</span>
        <button class="icon" data-step="${id}" data-dir="1" aria-label="${label} erhöhen"><ha-icon icon="mdi:plus"></ha-icon></button>
      </div>
    </div>`;
  }

  _settings(room, rooms) {
    if (this._config.show_settings === false) return "";
    const open = this._settingsOpen;
    let inner = "";
    if (open) {
      const temps = STAGES.map((s) => this._stepper(`temp:${s}`, num(room.temps[s]), "°C", STAGE_LABEL[s], STAGE_ICON[s], STAGE_COLOR[s])).join("");
      const lead = this._stepper("lead", room.lead, "min", "Vorheizen", "mdi:timer-sand");
      let offset = "";
      if (room.offset_entity) {
        const bad = room.remote_measurement && Number(room.offset) !== 0;
        offset = `${this._stepper("offset", has(room.offset) ? (room.offset > 0 ? "+" : "") + num(room.offset) : "–", "K", "Offset", "mdi:plus-minus-variant")}
          <div class="hint ${bad ? "warn" : ""}">${
            bad
              ? "Achtung: Bei aktiver Fernmessung regelt das Thermostat mit Raumwert + Offset. Ein Offset ≠ 0 verfälscht die Regelung."
              : room.remote_measurement
              ? "Fernmessung ist an – Offset sollte 0 bleiben."
              : "Korrigiert die Messung am Thermostat."
          }</div>`;
      }
      let windowPause;
      if (room.has_windows) {
        const o = fmtDur(room.window_open_delay);
        const c = fmtDur(room.window_close_delay);
        windowPause = `${this._stepper("wopen", o.v, o.u, "Offen bis Pause", "mdi:window-open-variant")}
          ${this._stepper("wclose", c.v, c.u, "Zu bis Weiterheizen", "mdi:window-closed-variant")}
          <div class="hint">Ein Fenster muss so lange offen sein, bevor das Thermostat ausgeht. Danach müssen alle Fenster so lange zu sein, bis wieder geheizt wird.</div>`;
      } else {
        windowPause = `<div class="hint">Keine Fensterkontakte zugeordnet. Unter Heizung → Einstellungen beim Raum hinzufügen.</div>`;
      }
      const otherRooms = rooms.filter((r) => r.id !== room.id);
      const copy = otherRooms.length
        ? `<div class="sub">Wochenplan von ${esc(room.name)} übernehmen für</div>
           <div class="copy">${otherRooms
             .map((r) => `<button class="pill ${this._copyRooms.has(r.id) ? "on" : ""}" data-copyroom="${r.id}">${esc(r.name)}</button>`)
             .join("")}
           <button class="btn small" data-act="copyrooms" ${this._copyRooms.size ? "" : "disabled"}>Übernehmen</button></div>`
        : "";
      const allRooms = (this._data && this._data.rooms) || [];
      const order =
        allRooms.length > 1 && !(this._config && this._config.room)
          ? `<div class="sub">Reihenfolge der Räume</div>
             <div class="order">${allRooms
               .map(
                 (r, i) => `<div class="orow ${r.id === room.id ? "cur" : ""}">
                   <span class="dot" style="background:${STAGE_COLOR[r.stage] || "var(--disabled-text-color)"}"></span>
                   <span class="oname">${esc(r.name)}</span>
                   <button class="icon" data-move="${r.id}" data-dir="-1" ${i === 0 ? "disabled" : ""} aria-label="${esc(r.name)} nach oben"><ha-icon icon="mdi:arrow-up"></ha-icon></button>
                   <button class="icon" data-move="${r.id}" data-dir="1" ${i === allRooms.length - 1 ? "disabled" : ""} aria-label="${esc(r.name)} nach unten"><ha-icon icon="mdi:arrow-down"></ha-icon></button>
                 </div>`
               )
               .join("")}</div>`
          : "";
      inner = `<div class="settings">
        <div class="sub">Temperaturen</div>${temps}
        <div class="sub">Fensterpause</div>${windowPause}
        <div class="sub">Steuerung</div>${lead}${offset}
        ${copy}
        ${order}
      </div>`;
    }
    return `<button class="expander" data-act="settings" aria-expanded="${open}">
        <ha-icon icon="mdi:tune-variant"></ha-icon><span>Einstellungen</span><ha-icon class="chev" icon="mdi:chevron-${open ? "up" : "down"}"></ha-icon>
      </button>${inner}`;
  }

  _vacation(v) {
    if (this._config.show_vacation === false) return "";
    return `<div class="vac">
      <label class="toggle"><input type="checkbox" id="vac" ${v.active ? "checked" : ""}><span class="track"><span class="knob"></span></span>
        <span class="tlabel"><ha-icon icon="mdi:palm-tree"></ha-icon>Urlaubsmodus</span></label>
      <span class="muted vhint">${v.active ? "aktiv bis zum Ausschalten · alle Räume höchstens Eco" : "alle Räume höchstens Eco"}</span>
    </div>`;
  }

  _fmtNext(iso) {
    const t = new Date(iso);
    const now = new Date();
    const time = t.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (t.toDateString() === now.toDateString()) return time;
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    if (t.toDateString() === tomorrow.toDateString()) return `morgen ${time}`;
    return `${t.toLocaleDateString("de-DE", { weekday: "short" })} ${time}`;
  }

  // ------------------------------------------------------------ Bedienung

  _bind(room, rooms) {
    const $ = (sel) => this.shadowRoot.querySelector(sel);
    const $$ = (sel) => this.shadowRoot.querySelectorAll(sel);
    const on = (el, ev, fn) => el && el.addEventListener(ev, fn);

    $$(".tab").forEach((b) =>
      on(b, "click", () => {
        this._roomId = b.dataset.room;
        this._editDay = null;
        this._draft = null;
        this._copyRooms = new Set();
        this._render();
      })
    );
    $$(".day[data-day]").forEach((el) =>
      on(el, "click", () => {
        if (!room) return;
        this._editDay = el.dataset.day;
        this._draft = JSON.parse(JSON.stringify(room.program[this._editDay]));
        this._copyTo = new Set();
        this._render();
      })
    );
    on($("#active"), "change", (e) => this._call({ type: "heating_manager/set_room", room_id: room.id, active: e.target.checked }));
    on($("#vac"), "change", (e) => this._call({ type: "heating_manager/set_vacation", active: e.target.checked }));
    on($('[data-act="manual-reset"]'), "click", () => this._call({ type: "heating_manager/reset_manual", room_id: room.id }));
    on($('[data-act="settings"]'), "click", () => {
      this._settingsOpen = !this._settingsOpen;
      this._render();
    });

    // Einstellungen
    $$("[data-step]").forEach((b) =>
      on(b, "click", () => {
        const dir = Number(b.dataset.dir);
        const [kind, stage] = b.dataset.step.split(":");
        if (kind === "temp") {
          const v = Math.min(30, Math.max(5, room.temps[stage] + 0.5 * dir));
          this._call({ type: "heating_manager/set_room", room_id: room.id, temps: { [stage]: v } });
        } else if (kind === "lead") {
          const v = Math.min(180, Math.max(0, room.lead + 5 * dir));
          this._call({ type: "heating_manager/set_room", room_id: room.id, lead: v });
        } else if (kind === "wopen") {
          const cur = room.window_open_delay;
          const st = cur + dir <= 60 ? 15 : 30; // bis 1 min in 15-s-Schritten, darüber 30 s
          const v = Math.min(900, Math.max(0, cur + st * dir));
          this._call({ type: "heating_manager/set_room", room_id: room.id, window_open_delay: v });
        } else if (kind === "wclose") {
          const v = Math.min(600, Math.max(0, room.window_close_delay + 5 * dir));
          this._call({ type: "heating_manager/set_room", room_id: room.id, window_close_delay: v });
        } else if (kind === "offset") {
          const [mn, mx, st] = room.offset_limits || [-5, 5, 0.5];
          const cur = has(room.offset) ? Number(room.offset) : 0;
          const v = Math.round(Math.min(mx, Math.max(mn, cur + st * dir)) * 100) / 100;
          this._call({ type: "heating_manager/set_offset", room_id: room.id, value: v });
        }
      })
    );
    $$("[data-move]").forEach((b) =>
      on(b, "click", () => {
        const ids = ((this._data && this._data.rooms) || []).map((r) => r.id);
        const i = ids.indexOf(b.dataset.move);
        const j = i + Number(b.dataset.dir);
        if (i < 0 || j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        this._call({ type: "heating_manager/set_order", order: ids });
      })
    );
    $$("[data-copyroom]").forEach((b) =>
      on(b, "click", () => {
        const id = b.dataset.copyroom;
        this._copyRooms.has(id) ? this._copyRooms.delete(id) : this._copyRooms.add(id);
        this._render();
      })
    );
    on($('[data-act="copyrooms"]'), "click", async () => {
      const names = rooms.filter((r) => this._copyRooms.has(r.id)).map((r) => r.name).join(", ");
      if (!confirm(`Wochenplan von ${room.name} für ${names} übernehmen? Deren bisherige Pläne werden ersetzt.`)) return;
      const ok = await this._call({ type: "heating_manager/copy_program", source_room_id: room.id, target_room_ids: [...this._copyRooms] });
      if (ok) {
        this._copyRooms = new Set();
        this._render();
      }
    });

    // Editor
    $$(".brow input[type=time]").forEach((inp) =>
      on(inp, "change", () => {
        this._draft[Number(inp.dataset.i)].start = inp.value;
      })
    );
    $$(".sbtn").forEach((b) =>
      on(b, "click", () => {
        this._draft[Number(b.dataset.i)].stage = b.dataset.stage;
        this._render();
      })
    );
    $$("[data-del]").forEach((b) =>
      on(b, "click", () => {
        this._draft.splice(Number(b.dataset.del), 1);
        this._render();
      })
    );
    $$("[data-copy]").forEach((b) =>
      on(b, "click", () => {
        const x = b.dataset.copy;
        this._copyTo.has(x) ? this._copyTo.delete(x) : this._copyTo.add(x);
        this._render();
      })
    );
    $$("[data-quick]").forEach((b) =>
      on(b, "click", () => {
        const set = { work: ["mon", "tue", "wed", "thu", "fri"], weekend: ["sat", "sun"], all: DAYS_ORDER }[b.dataset.quick];
        set.filter((x) => x !== this._editDay).forEach((x) => this._copyTo.add(x));
        this._render();
      })
    );
    on($('[data-act="add"]'), "click", () => {
      const last = this._draft[this._draft.length - 1];
      const next = Math.min(toMin(last.start) + 60, 1439);
      this._draft.push({ start: fromMin(next), stage: last.stage === "comfort" ? "eco" : "comfort" });
      this._render();
    });
    on($('[data-act="cancel"]'), "click", () => {
      this._editDay = null;
      this._draft = null;
      this._render();
    });
    on($('[data-act="save"]'), "click", async () => {
      const blocks = this._draft.slice().sort((a, b) => toMin(a.start) - toMin(b.start));
      const program = JSON.parse(JSON.stringify(room.program));
      program[this._editDay] = blocks;
      for (const d of this._copyTo) program[d] = JSON.parse(JSON.stringify(blocks));
      const draft = this._draft;
      this._draft = null; // damit _call neu zeichnet
      const ok = await this._call({ type: "heating_manager/set_program", room_id: room.id, program });
      if (ok) {
        this._editDay = null;
      } else {
        this._draft = draft;
      }
      this._render();
    });
    if (this._pendingRender && !this._draft) this._render();
  }

  _style() {
    return `<style>
      :host { display:block; --hp-radius: 12px; --hp-gap: 12px; container-type:inline-size; }
      ha-card { overflow:hidden; }
      ha-icon { --mdc-icon-size: 18px; }
      .muted { color:var(--secondary-text-color); }
      .head { display:flex; align-items:center; flex-wrap:wrap; gap:8px; padding:16px 16px 4px; }
      .title { font-size:1.25em; font-weight:500; flex:1; }
      .chips { display:flex; gap:6px; flex-wrap:wrap; }
      .chip { display:inline-flex; align-items:center; gap:4px; background:var(--secondary-background-color); border-radius:999px; padding:4px 10px; font-size:.8em; }
      .chip ha-icon { --mdc-icon-size:16px; }
      .chip.warn { background:color-mix(in srgb, var(--warning-color, #ffa600) 20%, transparent); }
      .empty { padding:24px 16px; text-align:center; line-height:1.6; }

      .tabs { display:flex; flex-wrap:wrap; gap:6px; padding:8px 16px 0; }
      .tab { display:inline-flex; align-items:center; gap:6px; min-height:34px; border:1px solid var(--divider-color);
             background:transparent; color:var(--primary-text-color); border-radius:999px; padding:0 12px; cursor:pointer; font:inherit; font-size:.92em; }
      .tab .tt { color:var(--secondary-text-color); font-size:.88em; }
      .tab.on .tt { color:inherit; opacity:.85; }
      .tab.on { background:var(--primary-color); color:var(--text-primary-color,#fff); border-color:var(--primary-color); }
      .tab .tabwarn { color:var(--warning-color,#ffa600); --mdc-icon-size:16px; }
      .tab.on .tabwarn { color:inherit; }
      .dot { display:inline-block; width:10px; height:10px; border-radius:50%; flex:none; }

      .hero { display:grid; grid-template-columns:auto 1fr auto; gap:16px; align-items:center; padding:16px; }
      .ist { text-align:center; min-width:96px; }
      .big { font-size:2.6em; font-weight:300; line-height:1; }
      .big.dim { color:var(--disabled-text-color); }
      .unit { font-size:.45em; margin-left:2px; vertical-align:top; }
      .caption { font-size:.8em; color:var(--secondary-text-color); margin-top:4px; }
      .soll { display:flex; flex-direction:column; gap:4px; min-width:0; }
      .stage { display:inline-flex; align-items:center; gap:6px; align-self:flex-start; padding:6px 12px; border-radius:999px;
               background:color-mix(in srgb, var(--c) 18%, transparent); color:var(--primary-text-color); }
      .stage ha-icon { color:var(--c); }
      .stage b { font-weight:600; margin-left:4px; }
      .status { font-size:.9em; color:var(--secondary-text-color); }
      .status.warn { color:var(--warning-color,#ffa600); font-weight:500; }
      .next { display:flex; align-items:center; gap:4px; font-size:.85em; color:var(--secondary-text-color); }
      .next ha-icon { --mdc-icon-size:16px; }

      .toggle { display:inline-flex; align-items:center; gap:8px; cursor:pointer; user-select:none; }
      .toggle input { position:absolute; opacity:0; width:0; height:0; }
      .track { position:relative; width:40px; height:22px; border-radius:999px; background:var(--disabled-text-color); transition:background .2s; flex:none; }
      .knob { position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff; transition:left .2s; box-shadow:0 1px 2px rgba(0,0,0,.3); }
      .toggle input:checked + .track { background:var(--primary-color); }
      .toggle input:checked + .track .knob { left:21px; }
      .toggle input:focus-visible + .track { outline:2px solid var(--primary-color); outline-offset:2px; }
      .tlabel { display:inline-flex; align-items:center; gap:4px; font-size:.9em; }
      .hero .toggle { flex-direction:column; gap:4px; }

      .inforow { display:flex; flex-wrap:wrap; gap:6px; padding:0 16px 8px; }
      .info { display:inline-flex; align-items:center; gap:4px; font-size:.82em; padding:4px 10px; border-radius:8px; background:var(--secondary-background-color); }
      .info ha-icon { --mdc-icon-size:16px; color:var(--secondary-text-color); }
      .info.off { color:var(--secondary-text-color); }
      .info.warn { background:color-mix(in srgb, var(--warning-color,#ffa600) 20%, transparent); }
      .info.warn ha-icon { color:var(--warning-color,#ffa600); }

      .section { padding:8px 16px; }
      .stitle { font-weight:500; margin-bottom:6px; font-size:.95em; }
      .stitle .muted { font-weight:400; font-size:.9em; }
      .week { display:flex; flex-direction:column; gap:4px; }
      .day { display:flex; align-items:center; gap:10px; min-height:34px; padding:3px 6px; margin:0 -6px; border:none; border-radius:8px;
             background:transparent; color:var(--primary-text-color); cursor:pointer; font:inherit; text-align:left; }
      .day:hover { background:var(--secondary-background-color); }
      .day.sel { background:color-mix(in srgb, var(--primary-color) 14%, transparent); }
      .day.today .dl { color:var(--primary-color); font-weight:600; }
      .dl { width:24px; font-size:.9em; color:var(--secondary-text-color); flex:none; }
      .bar { position:relative; flex:1; height:24px; border-radius:6px; overflow:hidden; background:var(--divider-color); }
      .seg { position:absolute; top:0; bottom:0; }
      .now { position:absolute; top:-2px; bottom:-2px; width:2px; background:var(--primary-text-color); box-shadow:0 0 0 1px var(--card-background-color); }
      .note { font-size:.72em; color:var(--secondary-text-color); flex:none; }
      .scale { display:flex; gap:10px; }
      .ticks { position:relative; flex:1; height:14px; }
      .ticks span { position:absolute; transform:translateX(-50%); font-size:.7em; color:var(--secondary-text-color); }
      .ticks span:first-child { transform:none; } .ticks span:last-child { transform:translateX(-100%); }
      .legend { display:flex; flex-wrap:wrap; gap:14px; margin-top:6px; font-size:.82em; color:var(--secondary-text-color); }
      .legend span { display:inline-flex; align-items:center; gap:6px; }

      .editor { margin:4px 16px 12px; padding:12px; border-radius:var(--hp-radius); background:var(--secondary-background-color); }
      .etitle { display:flex; align-items:center; gap:6px; font-weight:500; margin-bottom:10px; }
      .brow { display:flex; align-items:center; gap:8px; margin:6px 0; }
      .brow input[type=time], .t0 { width:104px; flex:none; font:inherit; padding:8px; border-radius:8px; border:1px solid var(--divider-color);
             background:var(--card-background-color); color:var(--primary-text-color); box-sizing:border-box; }
      .t0 { display:inline-block; color:var(--secondary-text-color); text-align:center; }
      .seggroup { display:flex; flex:1; gap:4px; min-width:0; }
      .sbtn { flex:1; display:flex; align-items:center; justify-content:center; gap:4px; min-height:38px; padding:0 6px; border-radius:8px;
              border:1px solid var(--divider-color); background:var(--card-background-color); color:var(--primary-text-color); cursor:pointer; font:inherit; font-size:.85em; min-width:0; }
      .sbtn ha-icon { color:var(--c); --mdc-icon-size:16px; }
      .sbtn.on { background:var(--c); border-color:var(--c); color:#fff; }
      .sbtn.on ha-icon { color:#fff; }
      .delph { width:38px; flex:none; }
      .add { display:flex; align-items:center; gap:6px; margin:8px 0; padding:8px 12px; border-radius:8px; border:1px dashed var(--divider-color);
             background:transparent; color:var(--primary-color); cursor:pointer; font:inherit; width:100%; justify-content:center; }
      .copy { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:8px; }
      .pill { min-height:32px; min-width:38px; padding:0 10px; border-radius:999px; border:1px solid var(--divider-color);
              background:var(--card-background-color); color:var(--primary-text-color); cursor:pointer; font:inherit; font-size:.85em; }
      .pill.on { background:var(--primary-color); color:var(--text-primary-color,#fff); border-color:var(--primary-color); }
      .pill.ghost { border-style:dashed; color:var(--secondary-text-color); }
      .actions { display:flex; justify-content:flex-end; gap:8px; margin-top:12px; }
      .btn { min-height:38px; padding:0 18px; border-radius:8px; border:1px solid var(--divider-color); background:var(--card-background-color);
             color:var(--primary-text-color); cursor:pointer; font:inherit; font-weight:500; }
      .btn.primary { background:var(--primary-color); border-color:var(--primary-color); color:var(--text-primary-color,#fff); }
      .btn.small { min-height:32px; padding:0 12px; }
      .btn[disabled] { opacity:.45; cursor:default; }
      .icon { display:inline-flex; align-items:center; justify-content:center; width:38px; height:38px; flex:none; border-radius:50%;
              border:none; background:transparent; color:var(--primary-text-color); cursor:pointer; }
      .icon:hover { background:var(--secondary-background-color); }

      .expander { display:flex; align-items:center; gap:8px; width:100%; padding:12px 16px; border:none; border-top:1px solid var(--divider-color);
                  background:transparent; color:var(--primary-text-color); cursor:pointer; font:inherit; text-align:left; }
      .expander span { flex:1; font-weight:500; }
      .settings { padding:0 16px 12px; }
      .sub { font-size:.8em; text-transform:uppercase; letter-spacing:.04em; color:var(--secondary-text-color); margin:12px 0 4px; }
      .setrow { display:flex; align-items:center; justify-content:space-between; min-height:44px; }
      .slabel { display:inline-flex; align-items:center; gap:8px; }
      .stepper { display:flex; align-items:center; gap:2px; }
      .stepper .icon { background:var(--secondary-background-color); width:34px; height:34px; }
      .sval { min-width:72px; text-align:center; font-weight:500; font-variant-numeric:tabular-nums; }
      .sval small { font-weight:400; color:var(--secondary-text-color); }
      .order { display:flex; flex-direction:column; gap:2px; }
      .orow { display:flex; align-items:center; gap:8px; min-height:40px; padding:0 4px 0 8px; border-radius:8px; }
      .orow.cur { background:var(--secondary-background-color); }
      .oname { flex:1; }
      .orow .icon { width:34px; height:34px; }
      .icon[disabled] { opacity:.3; cursor:default; }
      .hint { font-size:.8em; color:var(--secondary-text-color); margin:-2px 0 6px; }
      .hint.warn { color:var(--warning-color,#ffa600); }

      .vac { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; padding:12px 16px; border-top:1px solid var(--divider-color); }
      .vhint { font-size:.82em; }
      .err { display:flex; align-items:center; gap:6px; color:var(--error-color,#db4437); padding:0 16px 12px; font-size:.9em; }

      @container (max-width: 440px) {
        .hero { grid-template-columns:1fr auto; gap:10px; }
        .ist { grid-column:1 / -1; text-align:left; display:flex; align-items:baseline; gap:8px; min-width:0; }
        .sbtn ha-icon { display:none; }
        .sbtn { font-size:.8em; padding:0 2px; }
        .brow { gap:6px; }
        .brow input[type=time], .t0 { width:92px; padding:8px 4px; }
        .delph, .brow .icon { width:32px; }
      }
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

  _schema() {
    return [
      { name: "title", selector: { text: {} } },
      {
        name: "room",
        selector: {
          select: {
            mode: "dropdown",
            options: [{ value: "", label: "Alle Räume (mit Auswahl)" }, ...(this._rooms || [])],
          },
        },
      },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_settings", selector: { boolean: {} } },
          { name: "show_vacation", selector: { boolean: {} } },
        ],
      },
    ];
  }

  _render() {
    if (!this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) =>
        ({
          title: "Titel",
          room: "Raum",
          show_settings: "Einstellungen anzeigen",
          show_vacation: "Urlaubsmodus anzeigen",
        }[s.name] || s.name);
      this._form.computeHelper = (s) =>
        ({ room: "Ohne Auswahl zeigt die Karte alle Räume mit Reitern." }[s.name] || "");
      this._form.addEventListener("value-changed", (ev) => {
        const cfg = { ...this._config, ...ev.detail.value };
        if (!cfg.room) delete cfg.room;
        if (!cfg.title) delete cfg.title;
        if (cfg.show_settings !== false) delete cfg.show_settings;
        if (cfg.show_vacation !== false) delete cfg.show_vacation;
        this._config = cfg;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: cfg }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema();
    this._form.data = {
      show_settings: true,
      show_vacation: true,
      room: "",
      ...this._config,
    };
  }
}

if (!customElements.get("heating-manager-card")) customElements.define("heating-manager-card", HeatingCard);
if (!customElements.get("heating-manager-card-editor")) customElements.define("heating-manager-card-editor", HeatingCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "heating-manager-card")) {
  window.customCards.push({
    type: "heating-manager-card",
    name: "Heizung",
    description: "Wochenplan mit Komfort-, Eco- und Nachtstufe pro Raum (alles Weitere im Menüpunkt Heizung)",
    preview: true,
  });
}
console.info(`%c HEATING-MANAGER-CARD %c ${HP_VERSION} `, "background:#f4a020;color:#000", "background:#333;color:#fff");
