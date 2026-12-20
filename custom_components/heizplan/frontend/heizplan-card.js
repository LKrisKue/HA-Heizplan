/* Heizplan-Karte – Wochenplan mit Stufen (Komfort / Eco / Nacht).
 * Läuft ohne Build-Schritt. Daten kommen über die WebSocket-Schnittstelle der Integration.
 *
 * Konfiguration (alles optional):
 *   type: custom:heizplan-card
 *   title: Heizplan
 *   room: Schlafzimmer      # Name oder ID; ohne Angabe: alle Räume mit Auswahl
 */
const HP_VERSION = "0.1.1";
const DAY_LABEL = { mon: "Mo", tue: "Di", wed: "Mi", thu: "Do", fri: "Fr", sat: "Sa", sun: "So" };
const STAGE_LABEL = { comfort: "Komfort", eco: "Eco", night: "Nacht" };
const STAGE_COLOR = {
  comfort: "var(--heizplan-comfort, #ff9800)",
  eco: "var(--heizplan-eco, #4caf50)",
  night: "var(--heizplan-night, #3f51b5)",
};
const REASON_LABEL = { plan: "nach Plan", vacation: "Urlaubsmodus", away: "alle weg" };

const toMin = (s) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmtTemp = (t) => (t === null || t === undefined ? "–" : `${Number(t).toLocaleString("de-DE", { maximumFractionDigits: 1 })} °C`);

class HeizplanCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null;
    this._roomId = null;
    this._editDay = null;
    this._draft = null;
    this._copyTo = new Set();
    this._error = "";
    this._busy = false;
    this._timer = null;
  }

  setConfig(config) {
    this._config = config || {};
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._load();
  }

  connectedCallback() {
    this._timer = setInterval(() => {
      if (!this._draft) this._load();
    }, 20000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
  }

  getCardSize() {
    return 8;
  }

  static getStubConfig() {
    return { title: "Heizplan" };
  }

  async _load() {
    if (!this._hass) return;
    try {
      this._data = await this._hass.callWS({ type: "heizplan/get" });
      this._error = "";
    } catch (e) {
      this._error = e && e.message ? e.message : "Heizplan nicht erreichbar";
    }
    if (!this._draft) this._render();
  }

  async _call(msg) {
    this._busy = true;
    try {
      this._data = await this._hass.callWS(msg);
      this._error = "";
      return true;
    } catch (e) {
      this._error = e && e.message ? e.message : "Fehler";
      return false;
    } finally {
      this._busy = false;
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

  _bar(blocks) {
    const segs = blocks
      .map((b, i) => {
        const start = toMin(b.start);
        const end = i + 1 < blocks.length ? toMin(blocks[i + 1].start) : 1440;
        return `<div class="seg" style="left:${(start / 1440) * 100}%;width:${((end - start) / 1440) * 100}%;background:${STAGE_COLOR[b.stage]}"
          title="${b.start}–${end === 1440 ? "24:00" : String(Math.floor(end / 60)).padStart(2, "0") + ":" + String(end % 60).padStart(2, "0")} ${STAGE_LABEL[b.stage]}"></div>`;
      })
      .join("");
    return `<div class="bar">${segs}</div>`;
  }

  _render() {
    const root = this.shadowRoot;
    const title = (this._config && this._config.title) || "Heizplan";
    if (!this._data) {
      root.innerHTML = `${this._style()}<ha-card header="${esc(title)}"><div class="pad">${esc(this._error || "Lade …")}</div></ha-card>`;
      return;
    }
    const d = this._data;
    const rooms = this._rooms();
    const room = this._current();
    if (room) this._roomId = room.id;

    const chips = [];
    if (d.holiday_today) chips.push(`<span class="chip">Feiertag – Sonntagsplan</span>`);
    if (d.away) chips.push(`<span class="chip">Alle weg</span>`);
    const v = d.vacation;
    const vac = `<div class="row vac">
      <label class="sw"><input type="checkbox" id="vac" ${v.active ? "checked" : ""}> Urlaubsmodus</label>
      <span class="grow"></span>
      <label>bis <input type="date" id="vacuntil" value="${v.until || ""}"></label>
    </div>`;

    let body = "";
    if (!room) {
      body = `<div class="pad">Noch kein Raum angelegt. Unter Einstellungen → Geräte & Dienste → Heizplan „Raum hinzufügen“.</div>`;
    } else {
      const tabs =
        rooms.length > 1
          ? `<div class="tabs">${rooms
              .map((r) => `<button class="tab ${r.id === room.id ? "on" : ""}" data-room="${r.id}">${esc(r.name)}</button>`)
              .join("")}</div>`
          : "";
      const status = `<div class="status">
        <div class="big">${fmtTemp(room.target)}</div>
        <div>
          <div><span class="dot" style="background:${STAGE_COLOR[room.stage] || "#999"}"></span><b>${STAGE_LABEL[room.stage] || "–"}</b>
            <span class="muted">· ${REASON_LABEL[room.reason] || ""}</span></div>
          ${this._reading(room)}
          <div class="muted">${room.paused ? "Fenster offen – Heizung pausiert" : room.available ? "" : "Thermostat nicht erreichbar"}
          ${room.next_change ? `Nächster Wechsel: ${this._fmtNext(room.next_change)} → ${STAGE_LABEL[room.next_stage] || ""}` : ""}</div>
        </div>
        <span class="grow"></span>
        <label class="sw"><input type="checkbox" id="active" ${room.active ? "checked" : ""}> Plan aktiv</label>
      </div>`;
      const temps = `<div class="row temps">
        ${["comfort", "eco", "night"]
          .map(
            (s) => `<label><span class="dot" style="background:${STAGE_COLOR[s]}"></span>${STAGE_LABEL[s]}
              <input type="number" step="0.5" min="5" max="30" data-temp="${s}" value="${room.temps[s]}"> °C</label>`
          )
          .join("")}
        <label>Vorheizen <input type="number" step="5" min="0" max="180" id="lead" value="${room.lead}"> min</label>
      </div>`;
      const week = d.days
        .map((day) => {
          const blocks = room.program[day];
          return `<div class="day ${this._editDay === day ? "sel" : ""}" data-day="${day}">
            <span class="dl">${DAY_LABEL[day]}</span>${this._bar(blocks)}</div>`;
        })
        .join("");
      const scale = `<div class="day scale"><span class="dl"></span><div class="bar ticks">${[0, 6, 12, 18, 24]
        .map((h) => `<span style="left:${(h / 24) * 100}%">${h}</span>`)
        .join("")}</div></div>`;
      const legend = `<div class="legend">${["comfort", "eco", "night"]
        .map((s) => `<span><span class="dot" style="background:${STAGE_COLOR[s]}"></span>${STAGE_LABEL[s]}</span>`)
        .join("")}<span class="muted">Feiertage gelten wie Sonntag · Tag antippen zum Bearbeiten</span></div>`;
      body = `${tabs}${status}${temps}<div class="week">${week}${scale}</div>${legend}${this._editor(room)}`;
    }

    root.innerHTML = `${this._style()}<ha-card>
      <div class="head"><div class="title">${esc(title)}</div><span class="grow"></span>${chips.join("")}</div>
      ${body}${vac}
      ${this._error ? `<div class="err">${esc(this._error)}</div>` : ""}
    </ha-card>`;
    this._bind();
  }

  _reading(room) {
    const parts = [];
    if (room.current_temperature !== null && room.current_temperature !== undefined) parts.push(`Raum ${fmtTemp(room.current_temperature)}`);
    if (room.current_humidity !== null && room.current_humidity !== undefined)
      parts.push(`${Number(room.current_humidity).toLocaleString("de-DE", { maximumFractionDigits: 0 })} % Feuchte`);
    return parts.length ? `<div class="muted">${parts.join(" · ")}</div>` : "";
  }

  _fmtNext(iso) {
    const t = new Date(iso);
    const now = new Date();
    const sameDay = t.toDateString() === now.toDateString();
    const time = t.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    return sameDay ? time : `${t.toLocaleDateString("de-DE", { weekday: "short" })} ${time}`;
  }

  _editor(room) {
    if (!this._editDay || !this._draft) return "";
    const day = this._editDay;
    const blocks = this._draft;
    const rows = blocks
      .map(
        (b, i) => `<div class="brow" data-i="${i}">
        <input type="time" data-f="start" value="${b.start}" ${i === 0 ? "disabled" : ""}>
        <select data-f="stage">${["comfort", "eco", "night"]
          .map((s) => `<option value="${s}" ${b.stage === s ? "selected" : ""}>${STAGE_LABEL[s]} (${fmtTemp(room.temps[s])})</option>`)
          .join("")}</select>
        <button class="ic" data-act="del" ${i === 0 ? "disabled" : ""} title="Block löschen">✕</button>
      </div>`
      )
      .join("");
    const copies = this._data.days
      .filter((x) => x !== day)
      .map((x) => `<label class="cp"><input type="checkbox" data-copy="${x}" ${this._copyTo.has(x) ? "checked" : ""}>${DAY_LABEL[x]}</label>`)
      .join("");
    return `<div class="editor">
      <div class="etitle">${DAY_LABEL[day]} bearbeiten</div>
      ${rows}
      <div class="row"><button data-act="add">+ Block</button><span class="grow"></span>
        <span class="muted">Auch übernehmen für:</span>${copies}</div>
      <div class="row end"><button data-act="cancel">Abbrechen</button><button class="primary" data-act="save">Speichern</button></div>
    </div>`;
  }

  _bind() {
    const $ = (sel) => this.shadowRoot.querySelector(sel);
    const $$ = (sel) => this.shadowRoot.querySelectorAll(sel);
    const room = this._current();

    $$(".tab").forEach((b) =>
      b.addEventListener("click", () => {
        this._roomId = b.dataset.room;
        this._editDay = null;
        this._draft = null;
        this._render();
      })
    );
    $$(".day[data-day]").forEach((el) =>
      el.addEventListener("click", () => {
        if (!room) return;
        this._editDay = el.dataset.day;
        this._draft = JSON.parse(JSON.stringify(room.program[this._editDay]));
        this._copyTo = new Set();
        this._render();
      })
    );
    const vac = $("#vac");
    if (vac)
      vac.addEventListener("change", async () => {
        const until = $("#vacuntil").value || null;
        await this._call({ type: "heizplan/set_vacation", active: vac.checked, until: vac.checked ? until : null });
        this._render();
      });
    const vu = $("#vacuntil");
    if (vu)
      vu.addEventListener("change", async () => {
        await this._call({ type: "heizplan/set_vacation", active: true, until: vu.value || null });
        this._render();
      });
    const act = $("#active");
    if (act)
      act.addEventListener("change", async () => {
        await this._call({ type: "heizplan/set_room", room_id: room.id, active: act.checked });
        this._render();
      });
    $$("input[data-temp]").forEach((inp) =>
      inp.addEventListener("change", async () => {
        const val = parseFloat(inp.value);
        if (isNaN(val)) return;
        await this._call({ type: "heizplan/set_room", room_id: room.id, temps: { [inp.dataset.temp]: val } });
        this._render();
      })
    );
    const lead = $("#lead");
    if (lead)
      lead.addEventListener("change", async () => {
        const val = parseInt(lead.value, 10);
        if (isNaN(val)) return;
        await this._call({ type: "heizplan/set_room", room_id: room.id, lead: val });
        this._render();
      });

    // Editor
    $$(".brow").forEach((row) => {
      const i = Number(row.dataset.i);
      row.querySelectorAll("[data-f]").forEach((f) =>
        f.addEventListener("change", () => {
          this._draft[i][f.dataset.f] = f.value;
        })
      );
      const del = row.querySelector('[data-act="del"]');
      if (del)
        del.addEventListener("click", () => {
          this._draft.splice(i, 1);
          this._render();
        });
    });
    $$("input[data-copy]").forEach((c) =>
      c.addEventListener("change", () => (c.checked ? this._copyTo.add(c.dataset.copy) : this._copyTo.delete(c.dataset.copy)))
    );
    const add = $('[data-act="add"]');
    if (add)
      add.addEventListener("click", () => {
        const last = this._draft[this._draft.length - 1];
        const lm = toMin(last.start);
        const next = Math.min(lm + 60, 1439);
        const hh = String(Math.floor(next / 60)).padStart(2, "0");
        const mm = String(next % 60).padStart(2, "0");
        this._draft.push({ start: `${hh}:${mm}`, stage: last.stage === "comfort" ? "eco" : "comfort" });
        this._render();
      });
    const cancel = $('[data-act="cancel"]');
    if (cancel)
      cancel.addEventListener("click", () => {
        this._editDay = null;
        this._draft = null;
        this._render();
      });
    const save = $('[data-act="save"]');
    if (save)
      save.addEventListener("click", async () => {
        const blocks = this._draft.slice().sort((a, b) => toMin(a.start) - toMin(b.start));
        const program = JSON.parse(JSON.stringify(room.program));
        program[this._editDay] = blocks;
        for (const d of this._copyTo) program[d] = JSON.parse(JSON.stringify(blocks));
        const ok = await this._call({ type: "heizplan/set_program", room_id: room.id, program });
        if (ok) {
          this._editDay = null;
          this._draft = null;
        }
        this._render();
      });
  }

  _style() {
    return `<style>
      :host { display:block; }
      .pad { padding:16px; }
      .head { display:flex; align-items:center; gap:8px; padding:12px 16px 0; }
      .title { font-size:1.2em; font-weight:500; }
      .grow { flex:1; }
      .chip { background:var(--secondary-background-color); border-radius:12px; padding:2px 10px; font-size:.8em; }
      .tabs { display:flex; flex-wrap:wrap; gap:6px; padding:12px 16px 0; }
      .tab { border:1px solid var(--divider-color); background:transparent; color:var(--primary-text-color);
             border-radius:16px; padding:4px 12px; cursor:pointer; font:inherit; }
      .tab.on { background:var(--primary-color); color:var(--text-primary-color,#fff); border-color:var(--primary-color); }
      .status { display:flex; align-items:center; gap:14px; padding:14px 16px 4px; }
      .big { font-size:2em; font-weight:300; min-width:4.2em; }
      .muted { color:var(--secondary-text-color); font-size:.85em; }
      .dot { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:6px; }
      .row { display:flex; align-items:center; gap:12px; padding:6px 16px; flex-wrap:wrap; }
      .row.end { justify-content:flex-end; }
      .temps input[type=number], .vac input[type=date] { width:5em; font:inherit; background:var(--card-background-color);
        color:var(--primary-text-color); border:1px solid var(--divider-color); border-radius:6px; padding:3px 6px; }
      .vac input[type=date] { width:auto; }
      .week { padding:8px 16px; }
      .day { display:flex; align-items:center; gap:8px; margin:4px 0; cursor:pointer; border-radius:8px; padding:2px 4px; }
      .day.sel { background:var(--secondary-background-color); }
      .day.scale { cursor:default; margin:0; }
      .dl { width:1.8em; font-size:.9em; color:var(--secondary-text-color); }
      .bar { position:relative; flex:1; height:22px; border-radius:6px; overflow:hidden; background:var(--divider-color); }
      .bar.ticks { height:14px; background:none; overflow:visible; }
      .bar.ticks span { position:absolute; transform:translateX(-50%); font-size:.7em; color:var(--secondary-text-color); }
      .seg { position:absolute; top:0; bottom:0; }
      .legend { display:flex; flex-wrap:wrap; gap:14px; padding:2px 16px 8px; font-size:.85em; align-items:center; }
      .editor { margin:8px 16px; padding:10px; border:1px solid var(--divider-color); border-radius:10px; }
      .etitle { font-weight:500; margin-bottom:6px; }
      .brow { display:flex; gap:8px; align-items:center; margin:4px 0; }
      .brow input, .brow select { font:inherit; background:var(--card-background-color); color:var(--primary-text-color);
        border:1px solid var(--divider-color); border-radius:6px; padding:4px 6px; }
      .brow select { flex:1; }
      button { font:inherit; cursor:pointer; border-radius:8px; border:1px solid var(--divider-color);
        background:var(--card-background-color); color:var(--primary-text-color); padding:5px 12px; }
      button.primary { background:var(--primary-color); color:var(--text-primary-color,#fff); border-color:var(--primary-color); }
      button.ic { padding:3px 8px; }
      button[disabled] { opacity:.4; cursor:default; }
      .cp { display:flex; align-items:center; gap:2px; font-size:.9em; }
      .sw { display:flex; align-items:center; gap:6px; cursor:pointer; }
      .err { color:var(--error-color,#db4437); padding:6px 16px 12px; }
      .vac { border-top:1px solid var(--divider-color); margin-top:4px; }
    </style>`;
  }
}

customElements.define("heizplan-card", HeizplanCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "heizplan-card",
  name: "Heizplan",
  description: "Wochenplan mit Komfort-, Eco- und Nachtstufe pro Raum",
});
console.info(`%c HEIZPLAN-CARD %c ${HP_VERSION} `, "background:#ff9800;color:#000", "background:#333;color:#fff");
