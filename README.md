# Heizung – Heizungs-Management für Home Assistant

Wochenpläne mit drei Stufen (**Komfort**, **Eco**, **Nacht**) pro Raum für Heizkörperthermostate – mit eigenem
Menüpunkt **„Heizung“** in der Seitenleiste: Übersicht aller Räume, Wochenplan-Editor und alle Einstellungen.
Räume, Empfänger und Optionen werden dort eingerichtet, nicht mehr unter Geräte & Dienste.

> **Status 1.0.0.** Bis 0.3.x hieß die Integration „Heizplan“ (Kennung `heizplan`). Beim Hinzufügen von
> „Heizung“ wird eine bestehende Heizplan-Einrichtung erkannt und komplett übernommen (siehe unten).

## Funktionen

- **Wochenplan pro Raum** aus Zeitblöcken (Beginn + Stufe), eigene Temperaturen je Stufe, **Vorheizen**
  (eine wärmere Stufe beginnt X Minuten früher; abgesenkt wird nie vorzeitig).
- **Feiertage wie Sonntag** (Kalender, z. B. `calendar.feiertage`, oder Binärsensor wie Workday),
  **Schulferien wie Samstag** in Räumen mit dieser Option (Kalender, z. B. `calendar.schulferien`).
- **Alle weg** (gewählte Personen länger als X min nicht zu Hause) und **Urlaub** (bis zum Ausschalten):
  höchstens Eco, Nacht bleibt Nacht.
- **Fensterpause** pro Raum: Fenster X s offen → Thermostat aus, alle Fenster Y s zu → wieder Heizen und
  Planwert neu schreiben. Überlebt einen Neustart.
- **Lüften-Hinweise**: Fenster zu lange offen (Dauer nach Außentemperatur oder fest, nur bei Kälte) und
  Luftfeuchte zu hoch – als Sensor, in der Übersicht und als Push an die eingerichteten **Empfänger**
  (Handy, optional nur wenn die Person zu Hause ist; Ruhezeit 22–7 Uhr).
- **Raumwerte**: Ist-Temperatur und Feuchte vom Raumfühler, **Taupunkt**, **Ventilstellung**, Außenwerte,
  **Fernmessung** an/aus und **Offset** (einstellbar, mit Warnung bei Fernmessung + Offset ≠ 0).
- **Problem-Melder**: Thermostat oder Raumfühler 10 min ohne Wert.
- **Sommerpflege der Ventile** (optional): Mai–September mittwochs 11 Uhr für 3 min ganz öffnen.
- **Respektiert Handeingriffe**: geschrieben wird nur, wenn sich der Planwert ändert; ein ausgeschaltetes
  Thermostat bleibt aus.

## Installation

1. **Einstellungen → Marketplace** → ⋮ → **Eigene Repositories** →
   `https://github.com/LKrisKue/ha-heating-manager` eintragen, Typ **Integration** → herunterladen.
2. Home Assistant **neu starten**.
3. **Einstellungen → Geräte & Dienste → Integration hinzufügen → Heizung**.
4. In der Seitenleiste **Heizung** öffnen → **Einstellungen** → „+ Raum“. Wählt man das Thermostat, werden
   Fensterkontakte und Raumfühler aus demselben Bereich vorgeschlagen.

### Umstieg von Heizplan (bis 0.3.x)

1. Vorher eine Sicherung anlegen.
2. Update im Marketplace, Home Assistant neu starten.
3. **Integration hinzufügen → Heizung** → „Einrichtung von Heizplan übernehmen“.
   Übernommen werden Räume, Wochenpläne, Temperaturen, Vorheizen, Fensterpause, Reihenfolge, Empfänger,
   Einstellungen sowie der Zustand von Urlaub und Fensterpause. Die Entitäten werden an „Heizung“ umgehängt
   und von `heating_schedule_*` zu `heating_manager_*` umbenannt; **Verlauf und Statistik bleiben erhalten**.
   Der alte Heizplan-Eintrag wird danach entfernt.
4. Verweise auf die alten Entity-IDs in eigenen Automationen oder Dashboards anpassen.
5. Den Ordner `custom_components/heizplan` entfernen, falls er noch da ist, und neu starten.

## Entitäten

Pro Raum (`<domain>.heating_manager_<kennung>_<schlüssel>`):

| Schlüssel | Typ | Bedeutung |
|---|---|---|
| `stage` | sensor | aktuelle Stufe (Attribute: Grund, Fensterpause, nächste Stufe, Raumwerte, Offset, Fernmessung) |
| `target` | sensor | Solltemperatur laut Plan |
| `next_change` | sensor | nächster Wechsel |
| `plan_active` | switch | Plan für diesen Raum an/aus |
| `temp_comfort`, `temp_eco`, `temp_night` | number | Temperaturen der Stufen |
| `lead` | number | Vorheizen (min) |
| `window_open_delay`, `window_close_delay` | number | Fensterpause (s) |
| `problem` | binary_sensor | Thermostat oder Raumfühler ohne Wert |
| `window_alert` | binary_sensor | Fenster zu lange offen |
| `ventilate` | binary_sensor | Luftfeuchte zu hoch |

Übergreifend (`heating_manager_global_…`): `vacation` (switch), `holiday_today`, `away` (binary_sensor).

## Dienste

- `heating_manager.set_vacation` (`active`)
- `heating_manager.apply_now` – schreibt die aktuellen Planwerte aller Räume sofort

## Karte

Zusätzlich zum Menüpunkt gibt es die Dashboard-Karte `type: custom:heating-manager-card`
(der alte Name `custom:heizplan-card` funktioniert weiter).

## Diagnose

Geräte & Dienste → Heizung → ⋮ → **Diagnosedaten herunterladen**.

## Entwicklung

```bash
pip install pytest
python -m pytest -q tests
node --check custom_components/heating_manager/frontend/heating-manager-card.js
node --check custom_components/heating_manager/frontend/heating-manager-panel.js
```
