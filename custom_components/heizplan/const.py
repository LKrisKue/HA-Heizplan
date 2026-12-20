"""Konstanten für Heizplan."""

from __future__ import annotations

DOMAIN = "heizplan"
VERSION = "0.1.1"

STORAGE_VERSION = 1

# Konfiguration (Haupteintrag / Optionen)
CONF_HOLIDAY_ENTITY = "holiday_entity"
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

DEFAULT_LEAD = 30  # Minuten Vorheizen

TICK_SECONDS = 15
HOLIDAY_REFRESH_SECONDS = 3600

FRONTEND_URL = "/heizplan_static/heizplan-card.js"
