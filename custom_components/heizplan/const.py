"""Konstanten für Heizplan."""

from __future__ import annotations

DOMAIN = "heizplan"
VERSION = "0.2.5"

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

# Konfiguration (Raum-Unterelement)
SUBENTRY_ROOM = "room"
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
