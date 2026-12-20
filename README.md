# Heizplan für Home Assistant

Wochenpläne mit drei Stufen (**Komfort**, **Eco**, **Nacht**) pro Raum für Heizkörperthermostate.
Feiertage gelten wie Sonntag. Enthalten sind außerdem Absenkung bei Abwesenheit, ein Urlaubsmodus,
die Fensterpause und eine Wochenkarte zum Bearbeiten direkt im Dashboard.

> **Status: 0.3.1, bisher nur mit Unit-Tests geprüft, noch nicht gegen ein echtes Home Assistant
> gelaufen.** Zuerst einen Raum anbinden, beobachten, dann die anderen.

## Funktionen

- **Pro Raum** ein Wochenplan aus Blöcken (Beginn + Stufe) und eigene Temperaturen für Komfort, Eco und Nacht.
- **Feiertage wie Sonntag**: Quelle ist ein Kalender mit ganztägigen Feiertagen (z. B. `calendar.feiertage`)
  oder ein Binärsensor (z. B. Workday; dann gilt nur „heute“).
- **Vorheizen** pro Raum: Beginnt in X Minuten eine wärmere Stufe, wird sie schon jetzt gesetzt.
  Absenken passiert nie vorzeitig.
- **Alle weg**: Sind alle gewählten Personen länger als die eingestellte Zeit nicht zu Hause, gilt höchstens Eco
  (Nacht bleibt Nacht).
- **Urlaubsmodus**: alle Räume höchstens Eco, bleibt an, bis er ausgeschaltet wird.
- **Fensterpause** pro Raum einstellbar (Karte → Einstellungen → Fensterpause oder
  `number.heating_schedule_<kennung>_window_open_delay` / `…_window_close_delay`): Ein Fenster ist die eingestellte Zeit
  offen (Standard 2 min) und der Raum steht auf „Heizen“ → Thermostat aus. Alle Fenster die eingestellte Zeit zu
  (Standard 30 s) → wieder „Heizen“, danach gilt sofort wieder der Plan. Die Werte in den Heizplan-Optionen sind nur
  der Standard für neue Räume. Anders als der bisherige Blueprint **überlebt die Pause einen Neustart**.
- **Schulferien** (optional): Mit einem Ferienkalender (z. B. `calendar.schulferien`) gilt in Räumen mit der
  Option „In den Schulferien Wochenendplan“ an Ferientagen Mo–Fr der Samstagsplan. Feiertage gehen vor.
- **Raumfühler, Offset, Fernmessung**: Ist-Temperatur und Feuchte vom Raumfühler, der Temperatur-Offset des Thermostats
  (in der Karte einstellbar) und ob die Fernmessung an ist, werden angezeigt. Offset und Fernmessung werden am Gerät
  des Thermostats automatisch gefunden. Ist die Fernmessung an und der Offset nicht 0, warnt die Karte.
- **Problem-Melder** pro Raum: `binary_sensor.heating_schedule_<kennung>_problem` geht an, wenn das Thermostat oder der
  Raumfühler 10 Minuten keinen Wert liefert. Gut als Auslöser für eine Benachrichtigung.
- **Lüften-Hinweise** pro Raum (in den Heizplan-Optionen einstellbar):
  - *Fenster zu lange offen*: ein Fenster ist 15 min offen und draußen ist es unter 10 °C
    (Außenfühler optional) → `binary_sensor.heating_schedule_<kennung>_window_alert`.
  - *Lüften*: Luftfeuchte des Raumfühlers 10 min über 65 % → `binary_sensor.heating_schedule_<kennung>_ventilate`.
    Ein neuer Hinweis kommt erst, wenn die Feuchte zwischendurch unter 63 % war.
  - **Empfänger** legst du unter Heizplan mit „Empfänger hinzufügen“ an: Benachrichtigungs-Aktion des Handys
    (z. B. `notify.mobile_app_iphone_kris`), optional die Person mit „nur wenn zu Hause“ und welche Hinweise
    (Fenster, Luftfeuchte). Pro Ereignis gibt es eine Nachricht mit Tag (ersetzt die vorige) und Link auf die
    Raumansicht (`/lovelace/{room}`). Alternativ oder zusätzlich ein Skript (bekommt `title`, `message`, `tag`, `url`).
  - In der Ruhezeit (Standard 22–7 Uhr) wird nichts gesendet; ist der Hinweis am Ende der Ruhezeit noch aktiv, kommt er dann.
- **Nach Fensterpause und Geräteausfall** wird der Planwert einmal neu geschrieben.
- **Respektiert Handeingriffe**: Die Solltemperatur wird nur geschrieben, wenn sich der Planwert ändert.
  Wer am Thermostat dreht, behält die Einstellung bis zum nächsten Planwechsel.
  Steht ein Thermostat auf „Aus“, wird nichts darauf geschrieben.

## Installation

1. In Home Assistant: **Einstellungen → Marketplace** → ⋮ → **Eigene Repositories** →
   `https://github.com/LKrisKue/HA-Heizplan` eintragen, Typ **Integration** → herunterladen.
2. Home Assistant **neu starten**.

Alternativ den Ordner `custom_components/heizplan` nach `/config/custom_components/` kopieren und neu starten.

## Einrichtung

1. **Einstellungen → Geräte & Dienste → Integration hinzufügen → Heizplan**.
   Feiertags-Kalender und Personen sind optional, Verzögerungen haben Standardwerte.
2. Auf dem Eintrag **Raum hinzufügen**: Name, Kennung (englisch, bestimmt die Entity-IDs, z. B. `bedroom`),
   Thermostat (`climate.*`) und optional Fensterkontakte. Pro Raum ein Eintrag.
   Optional außerdem ein Temperatur- und ein Feuchtefühler (z. B. der Raumthermostat): Sie werden nur
   angezeigt (Karte, Attribute von `stage`), an der Regelung ändern sie nichts. Nachträglich über „Raum ändern“.
3. Karte ins Dashboard: in der Kartenauswahl „Heizplan“ (wird mit der Integration automatisch geladen,
   keine Ressource nötig). Im visuellen Editor: Titel, Raum (leer = alle mit Reitern),
   „Einstellungen anzeigen“, „Urlaubsmodus anzeigen“. In YAML: `title`, `room`, `show_settings`, `show_vacation`.

Startplan pro Raum: Mo–Fr Nacht, 05:30 Komfort, 08:00 Eco, 16:00 Komfort, 22:00 Nacht; Sa/So 07:00–22:30 Komfort.
Startwerte: Komfort 21 °C, Eco 19 °C, Nacht 17 °C, Vorheizen 30 min.

## Vorrang der Regeln

1. Fensterpause: Thermostat aus, kein Planwert wird geschrieben.
2. Urlaubsmodus: höchstens Eco.
3. Alle weg: höchstens Eco.
4. Sonst der Plan (mit Vorheizen).

## Wichtig bei Umstieg von der Fenster-Blueprint-Automation

Die Fensterpause ist in Heizplan enthalten. **Die bisherigen Automationen „Heizung: Fenster offen – …“
für die Räume, die Heizplan steuert, müssen ausgeschaltet werden.** Sonst schalten zwei Stellen
gleichzeitig. Die Fenstererkennung in der Eve-App bleibt aus. Der Temperatur-Offset der Thermostate bleibt 0.

## Entitäten

Pro Raum (Entity-ID-Muster `<domain>.heating_schedule_<kennung>_<schlüssel>`):

| Schlüssel | Typ | Bedeutung |
|---|---|---|
| `stage` | sensor | aktuelle Stufe (Attribute: Grund, Fensterpause, nächste Stufe, Raumtemperatur und -feuchte) |
| `target` | sensor | Solltemperatur laut Plan |
| `next_change` | sensor | Zeitpunkt des nächsten Wechsels |
| `problem` | binary_sensor | Thermostat oder Raumfühler seit 10 min ohne Wert |
| `window_alert` | binary_sensor | Fenster zu lange offen (bei Kälte) |
| `ventilate` | binary_sensor | Luftfeuchte zu hoch – lüften |
| `plan_active` | switch | Plan für diesen Raum an/aus (aus = es wird nichts geschrieben) |
| `temp_comfort`, `temp_eco`, `temp_night` | number | Temperaturen der Stufen |
| `lead` | number | Vorheizen in Minuten |
| `window_open_delay`, `window_close_delay` | number | Fensterpause: Sekunden offen bis Pause / zu bis Weiterheizen |

Übergreifend (`heating_schedule_global_…`): `vacation` (switch), `holiday_today` und `away` (binary_sensor).

Bis Version 0.2.1 hießen die IDs `heizplan_…`. Beim ersten Start von 0.2.2 werden sie automatisch umbenannt
(Verlauf bleibt erhalten); selbst vergebene IDs bleiben unberührt.

Die Pläne selbst (Zeitblöcke) werden in der Karte bearbeitet und liegen im Home-Assistant-Speicher, sind also Teil von Backups.

## Icon

Das Icon liegt in `custom_components/heizplan/brand/` (ab Home Assistant 2026.3 wird es von dort angezeigt,
nach der Installation auch im Marketplace). Die Entitäten haben eigene Symbole, die Stufe wechselt je nach
Komfort/Eco/Nacht (`icons.json`).

## Diagnose

Unter Geräte & Dienste → Heizplan → ⋮ → **Diagnosedaten herunterladen**: Pläne, Kalendertage, letzte
Schreibvorgänge, Fensterpausen und Problemzustand aller Räume.

## Dienste

- `heizplan.set_vacation` (`active`)
- `heizplan.apply_now` – schreibt die aktuellen Planwerte aller Räume sofort

## Bekannte Grenzen

- Nur Thermostate mit **einer** Solltemperatur (kein Bereich Min/Max).
- Bei einem Binärsensor als Feiertagsquelle ist nur „heute“ bekannt; Vorheizen über Mitternacht
  in einen Feiertag hinein funktioniert nur mit einem Kalender.
- Die Karte bearbeitet immer einen Tag (mit „Auch für“ auf weitere Tage kopierbar); Blöcke mit gleicher Stufe hintereinander werden zusammengefasst.
- Der Wochenplan lässt sich in den Karten-Einstellungen auf andere Räume übernehmen.
- Die Reihenfolge der Räume wird in den Karten-Einstellungen festgelegt (↑/↓) und gilt für alle Heizplan-Karten.
- Kalender (Feiertage, Ferien) werden 9 Tage im Voraus gelesen.
- Bearbeiten ist nur Administratoren erlaubt.

## Entwicklung

```bash
pip install pytest
python -m pytest -q tests
node --check custom_components/heizplan/frontend/heizplan-card.js
```

Die Tests decken die Planlogik und den Koordinator (mit Attrappen für Home Assistant) ab,
nicht den Config-Flow und nicht die Entitäten gegen ein echtes Home Assistant.
