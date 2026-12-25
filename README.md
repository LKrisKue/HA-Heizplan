# Heizung – Heizungs-Management für Home Assistant

Wochenpläne mit zwei Stufen (**Komfort** und **Eco**) pro Raum für Heizkörperthermostate – mit eigenem
Menüpunkt **„Heizung“** in der Seitenleiste:

- **Übersicht** – eine Kachel pro Raum: Ist, Soll, Zustand (Heizt, Hält, Erreicht, Wartet, Fenster offen …),
  Ventil, nächster Wechsel und Hinweise. Antippen öffnet die Raumseite.
- **Raumseite** – Raumtemperatur mit **– / +** (Handwert), **Schnellwahl** Komfort / Eco bis zum
  nächsten Wechsel, Raumwerte und die Reiter **Wochenplan** (7 Balken, Übergänge ziehen, „Mo–Fr gleich“,
  „Sa–So gleich“), **Verlauf** (24 h) und **Einrichtung** (Thermostat, Fenster, Fühler, Temperaturen, Offset).
- **Einstellungen** – nur noch fürs ganze Haus: Anwesenheit, Feiertage, Lüften, Empfänger, Räume.
- **Urlaub** als Schalter oben rechts.

Räume, Empfänger und Optionen werden dort eingerichtet, nicht unter Geräte & Dienste.

## Funktionen

> Bis 1.3 gab es eine dritte Stufe „Nacht“. Ab 1.4 werden Nacht-Zeiten beim Start automatisch zu Eco, die
> Entitäten `number.heating_manager_*_temp_night` entfallen.

- **Wochenplan pro Raum** aus Zeitblöcken (Beginn + Stufe), eigene Temperaturen je Stufe, **Vorheizen**
  (eine wärmere Stufe beginnt X Minuten früher; abgesenkt wird nie vorzeitig).
- **Vorheizen selbst lernen** (je Raum abschaltbar): Jeder ungestörte Wechsel auf Komfort ist eine Messung, wie viele
  Minuten der Raum je Grad braucht. Ab 3 Messungen beginnt das Vorheizen passend zu Raum- und Außentemperatur, höchstens
  2 Stunden früher; bis dahin gilt die feste Zeit. Braucht einen Temperaturfühler im Raum.
- **Feiertage wie Sonntag** (Kalender, z. B. `calendar.feiertage`, oder Binärsensor wie Workday),
  **Schulferien wie Samstag** in Räumen mit dieser Option (Kalender, z. B. `calendar.schulferien`).
- **Alle weg** (gewählte Personen länger als X min nicht zu Hause): höchstens Eco.
- **Urlaub** (bis zum Ausschalten): alle Räume auf die **Urlaubstemperatur** (Einstellungen → Anwesenheit,
  Standard 16 °C).
- **Fensterpause** pro Raum: Fenster X s offen → Thermostat aus, alle Fenster Y s zu → wieder Heizen und
  Planwert neu schreiben. Überlebt einen Neustart.
- **Fenster zu lange offen**: Dauer nach Außentemperatur oder fest, nur bei Kälte.
- **Schimmelschutz**: Statt einer festen Feuchtegrenze wird geschätzt, wie feucht die Luft an kalten Wandstellen ist (aus
  Raumtemperatur, Luftfeuchte, träge gemittelter Außentemperatur und Dämmung: Temperaturfaktor 0,8 / 0,7 / 0,6). Ab 80 %
  gibt es einen Hinweis, nach 6 Stunden am Stück die Warnung **Schimmelgefahr**. Eine Schätzung, keine Messung an der
  Wand. Ohne Außenfühler oder abgeschaltet gilt die feste Grenze.
- **Lüften lohnt sich**: Mit Fühler für die Außenfeuchte kommt der Hinweis nur, wenn die Außenluft mindestens 1 g/m³
  trockener ist. 10 Minuten nach dem Lüften zeigt die Raumseite, was es gebracht hat.
- Hinweise erscheinen als Sensor, in der Oberfläche und als Push an die eingerichteten **Empfänger** (Handy, optional nur
  wenn die Person zu Hause ist; Ruhezeit 22–7 Uhr).
- **Raumwerte**: Ist-Temperatur und Feuchte vom Raumfühler, **Taupunkt**, **Ventilstellung**, Außenwerte,
  **Fernmessung** an/aus und **Offset** (einstellbar, mit Warnung bei Fernmessung + Offset ≠ 0).
- **Handänderung**: Wird die Solltemperatur am Thermostat oder in einer App geändert, hält die Heizung diesen
  Wert – bis zum nächsten Planwechsel (Standard), 1/2/4 Stunden oder bis „Zurück zum Plan“. Anzeige mit Knopf
  „Zurück zum Plan“; endet automatisch, wenn alle weg sind oder Urlaub beginnt.
- **Störungen**: Thermostat oder Raumfühler 10 min ohne Wert, Batterie von Thermostat oder Raumfühler unter
  20 % (einstellbar) – als Sensor, in der Übersicht und als Push an Empfänger mit der Hinweisart „Störungen“.
- **Verlauf**: In der Raumansicht Ist, Soll, Ventilstellung und Fensterpausen der letzten 24 Stunden.
- **Status nach Ventil**: „Heizt“ bzw. „Hält Temperatur“, wenn das Ventil über 5 % offen ist, „Wartet – Ventil zu“,
  wenn der Raum unter Soll liegt, das Thermostat aber (noch) nicht öffnet.
- **Wird nicht warm**: Verlangt der Plan Komfort (oder gilt ein Handwert) und bleibt der Raum eine Stunde lang
  mindestens 0,5 °C darunter, gibt es einen Hinweis mit Einschätzung nach Ventilstellung und – für Empfänger mit
  „Raum wird nicht warm“ – einen Push.
- **Heizzeit heute**: Sensor pro Raum, wie lange das Ventil heute offen war (`…_heating_hours`), und dieselbe Zeit
  nach Öffnung gewichtet (`…_valve_hours`, 1 h bei 10 % = 0,1 h „voll offen“, Attribute `open_hours` und
  `average_opening`). Die Übersicht zeigt das als Balken je Raum. Zum Vergleichen gedacht, keine Energiemessung.
- **7 und 30 Tage**: Heizzeit je Tag und Vergleich mit dem Zeitraum davor, über Gradtage um das Wetter bereinigt.
  Urlaubstage und unvollständig erfasste Tage zählen nicht für den Vergleich. Gesammelt wird ab Version 1.8.
- **Sommerpflege der Ventile** (optional): Mai–September mittwochs 11 Uhr für 3 min ganz öffnen.
- **Respektiert Handeingriffe**: geschrieben wird nur, wenn sich der Planwert ändert; ein ausgeschaltetes
  Thermostat bleibt aus.

## Installation

1. **Einstellungen → Marketplace** → ⋮ → **Eigene Repositories** →
   `https://github.com/LKrisKue/ha-heating-manager` eintragen, Typ **Integration** → herunterladen.
2. Home Assistant **neu starten**.
3. **Einstellungen → Geräte & Dienste → Integration hinzufügen → Heizung**.
4. In der Seitenleiste **Heizung** öffnen → **Einstellungen** → **Räume** → „Raum hinzufügen“. Wählt man das Thermostat, werden
   Fensterkontakte und Raumfühler aus demselben Bereich vorgeschlagen.

## Entitäten

Pro Raum (`<domain>.heating_manager_<kennung>_<schlüssel>`):

| Schlüssel | Typ | Bedeutung |
|---|---|---|
| `stage` | sensor | aktuelle Stufe (Attribute: Grund, Fensterpause, nächste Stufe, Raumwerte, Offset, Fernmessung) |
| `target` | sensor | Solltemperatur laut Plan |
| `next_change` | sensor | nächster Wechsel |
| `plan_active` | switch | Plan für diesen Raum an/aus |
| `preheat_auto` | switch | Vorheizen selbst lernen (Attribute: Messungen, Minuten je Grad, nächster Beginn) |
| `temp_comfort`, `temp_eco` | number | Temperaturen der Stufen |
| `lead` | number | Vorheizen (min), fest bzw. bis genug gelernt ist |
| `window_open_delay`, `window_close_delay` | number | Fensterpause (s) |
| `problem` | binary_sensor | Thermostat oder Raumfühler ohne Wert |
| `window_alert` | binary_sensor | Fenster zu lange offen |
| `ventilate` | binary_sensor | zu feucht, und Lüften hilft |
| `mold_risk` | binary_sensor | seit 6 Stunden zu feucht an kalten Wänden (geschätzt) |

Übergreifend (`heating_manager_global_…`): `vacation` (switch), `holiday_today`, `away` (binary_sensor).

## Dienste

- `heating_manager.set_vacation` (`active`)
- `heating_manager.apply_now` – schreibt die aktuellen Planwerte aller Räume sofort

## Karte

Zusätzlich zum Menüpunkt gibt es die Dashboard-Karte `type: custom:heating-manager-card`:

- ohne `room`: Liste aller Räume mit Ist, Soll und Zustand; Antippen öffnet die Raumseite im Menüpunkt,
- mit `room: Wohnzimmer`: ein Raum mit – / + und Schnellwahl Komfort / Eco.

Optional `title`. Die Farben der Stufen lassen sich im Theme über `--heating-manager-comfort` und
`--heating-manager-eco` ändern.

## Diagnose

Geräte & Dienste → Heizung → ⋮ → **Diagnosedaten herunterladen**.

## Entwicklung

```bash
pip install pytest
python -m pytest -q tests
```

Panel und Karte sind in **Lit + TypeScript** geschrieben. Der Quelltext liegt in `frontend/src`, gebaut wird nach
`custom_components/heating_manager/frontend/` (Node ab 22.18):

```bash
cd frontend
npm ci
npm run check   # Typprüfung, Tests, Bauen
npm run watch   # beim Entwickeln: baut bei jeder Änderung neu
```

Die gebauten Dateien gehören mit ins Repository, weil der Marketplace (HACS) sie unverändert herunterlädt. GitHub
prüft bei jedem Push, ob sie zum Quelltext passen. Die Version steht in `manifest.json` und `const.py`; nach einer
Änderung dort neu bauen.

| Ordner | Inhalt |
|---|---|
| `src/shared` | Datentypen, Formate, Raumzustand, Verbindung zu Home Assistant – für Panel und Karte |
| `src/panel` | Menüpunkt „Heizung“: ein Element je Bereich, gemeinsamer Zustand in `store.ts` |
| `src/card` | Dashboard-Karte und ihr Editor |
