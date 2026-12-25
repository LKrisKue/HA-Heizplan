"""Konstanten der Heizung."""

from __future__ import annotations

DOMAIN = "heating_manager"
VERSION = "1.8.0"

STORAGE_VERSION = 1

# Präfix der Entity-IDs, z. B. sensor.heating_manager_living_room_stage
ENTITY_PREFIX = "heating_manager"

# Konfiguration (Haupteintrag / Optionen)
CONF_HOLIDAY_ENTITY = "holiday_entity"
CONF_SCHOOL_ENTITY = "school_holiday_entity"
CONF_PRESENCE = "presence_entities"
CONF_AWAY_DELAY = "away_delay"  # Minuten
CONF_OPEN_DELAY = "window_open_delay"  # Sekunden
CONF_CLOSE_DELAY = "window_close_delay"  # Sekunden

DEFAULT_AWAY_DELAY = 30
DEFAULT_OPEN_DELAY = 120
DEFAULT_CLOSE_DELAY = 30

# Lüften-Hinweise (ersetzen die Automationen „Lüften: …“)
CONF_NOTIFY_SCRIPT = "notify_script"
CONF_OUTDOOR_SENSOR = "outdoor_temperature_entity"
CONF_WINDOW_ALERT_MINUTES = "window_alert_minutes"
CONF_WINDOW_ALERT_BELOW = "window_alert_below"
CONF_HUMIDITY_THRESHOLD = "humidity_threshold"
CONF_HUMIDITY_MINUTES = "humidity_minutes"
CONF_QUIET_START = "quiet_start"
CONF_QUIET_END = "quiet_end"
CONF_NOTIFY_URL = "notify_url"
CONF_OUTDOOR_HUMIDITY = "outdoor_humidity_entity"
CONF_AIRING_AUTO = "airing_auto"  # Lüftdauer nach Außentemperatur statt fester Minuten
CONF_VALVE_EXERCISE = "valve_exercise"  # Sommerpflege der Ventile
CONF_MANUAL_HOLD = "manual_hold"  # wie lange ein Handwert gilt: next | keep | Minuten
CONF_BATTERY_LOW = "battery_low"  # % – darunter Störung „Batterie schwach“
CONF_VACATION_TEMP = "vacation_temp"  # °C – gilt im Urlaub in allen Räumen

DEFAULT_WINDOW_ALERT_MINUTES = 15
DEFAULT_WINDOW_ALERT_BELOW = 10.0
DEFAULT_HUMIDITY_THRESHOLD = 65.0
DEFAULT_HUMIDITY_MINUTES = 10
DEFAULT_QUIET_START = "22:00:00"
DEFAULT_QUIET_END = "07:00:00"
DEFAULT_NOTIFY_URL = "/lovelace/{room}"
DEFAULT_AIRING_AUTO = True
DEFAULT_VALVE_EXERCISE = False
DEFAULT_MANUAL_HOLD = "next"
MANUAL_HOLD_CHOICES = ["next", "60", "120", "240", "keep"]
DEFAULT_BATTERY_LOW = 20
DEFAULT_VACATION_TEMP = 16.0
CONF_HUMIDITY_AUTO = "humidity_auto"  # Feuchtegrenze nach Wandtemperatur statt fest
CONF_WALL = "wall_insulation"  # good | normal | old
DEFAULT_HUMIDITY_AUTO = True
DEFAULT_WALL = "normal"
WALL_CHOICES = ["good", "normal", "old"]
MOLD_HOURS = 6  # so lange zu feucht an der Wand → Schimmelgefahr
HUMIDITY_PUSH_HOURS = 3  # frühestens dann erneut ans Lüften erinnern (Grenze nach Wandtemperatur)
AIRING_SETTLE_SECONDS = 600  # nach dem Schließen warten, bis der Fühler den neuen Wert zeigt
AIRING_MIN_SECONDS = 120  # kürzer offen war kein Lüften
OUTDOOR_SMOOTH_HOURS = 12  # Wände folgen der Außentemperatur träge
MANUAL_GRACE_SECONDS = 120  # so lange nach dem Schreiben gilt eine Abweichung noch nicht als Handwert
VALVE_EXERCISE_MONTHS = (5, 6, 7, 8, 9)  # nur außerhalb der Heizzeit
VALVE_EXERCISE_WEEKDAY = 2  # Mittwoch
VALVE_EXERCISE_START = (11, 0)
VALVE_EXERCISE_MINUTES = 3
VALVE_EXERCISE_TEMP = 30.0
HUMIDITY_HYSTERESIS = 2.0  # erst unter Schwelle − 2 % gilt ein neuer Hinweis

# Konfiguration (Raum-Unterelement)
SUBENTRY_ROOM = "room"
SUBENTRY_RECIPIENT = "recipient"
CONF_NOTIFY_ACTION = "notify_action"  # z. B. notify.mobile_app_iphone_kris
CONF_PERSON = "person_entity"
CONF_ONLY_HOME = "only_when_home"
CONF_ALERTS = "alerts"  # ["window", "humidity", "problem", "underheat"]
ALERT_TYPES = ["window", "humidity", "problem", "underheat"]
CONF_NAME = "name"
CONF_SLUG = "slug"
CONF_CLIMATE = "climate_entity"
CONF_WINDOWS = "window_entities"
CONF_TEMP_SENSOR = "temperature_entity"
CONF_HUMIDITY_SENSOR = "humidity_entity"
CONF_OFFSET_ENTITY = "offset_entity"
CONF_SCHOOL_WEEKEND = "school_holidays_weekend"

DEFAULT_LEAD = 30  # Minuten Vorheizen

TICK_SECONDS = 15
HOLIDAY_REFRESH_SECONDS = 3600
VALVE_OPEN_PERCENT = 5  # darüber gilt „heizt“
UNDERHEAT_GAP = 0.5  # K unter Soll …
UNDERHEAT_MINUTES = 60  # … so lange, dann „wird nicht warm“
UNDERHEAT_CLEAR_GAP = 0.2
HEAT_GAP_MAX_SECONDS = 300  # längere Lücken zwischen zwei Auswertungen zählen nicht als Heizzeit
PROBLEM_DELAY_SECONDS = 600  # so lange darf ein Gerät/Fühler ausfallen, bevor gemeldet wird

STATIC_URL = "/heating_manager_static"
FRONTEND_URL = f"{STATIC_URL}/heating-manager-card.js"
PANEL_URL = f"{STATIC_URL}/heating-manager-panel.js"
PANEL_PATH = "heizung"  # /heizung in der Seitenleiste
