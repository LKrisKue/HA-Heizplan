"""Konstanten für Heizplan."""

from __future__ import annotations

DOMAIN = "heizplan"
VERSION = "0.3.1"

STORAGE_VERSION = 1

# Präfix der Entity-IDs, z. B. sensor.heating_schedule_living_room_stage
ENTITY_PREFIX = "heating_schedule"
OLD_ENTITY_PREFIX = "heizplan"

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

DEFAULT_WINDOW_ALERT_MINUTES = 15
DEFAULT_WINDOW_ALERT_BELOW = 10.0
DEFAULT_HUMIDITY_THRESHOLD = 65.0
DEFAULT_HUMIDITY_MINUTES = 10
DEFAULT_QUIET_START = "22:00:00"
DEFAULT_QUIET_END = "07:00:00"
DEFAULT_NOTIFY_URL = "/lovelace/{room}"
HUMIDITY_HYSTERESIS = 2.0  # erst unter Schwelle − 2 % gilt ein neuer Hinweis

# Konfiguration (Raum-Unterelement)
SUBENTRY_ROOM = "room"
SUBENTRY_RECIPIENT = "recipient"
CONF_NOTIFY_ACTION = "notify_action"  # z. B. notify.mobile_app_iphone_kris
CONF_PERSON = "person_entity"
CONF_ONLY_HOME = "only_when_home"
CONF_ALERTS = "alerts"  # ["window", "humidity"]
ALERT_TYPES = ["window", "humidity"]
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
PROBLEM_DELAY_SECONDS = 600  # so lange darf ein Gerät/Fühler ausfallen, bevor gemeldet wird

FRONTEND_URL = "/heizplan_static/heizplan-card.js"
