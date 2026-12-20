"""Config-Flow: Hauptkonfiguration, Optionen und Räume als Unterelemente."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentryFlow,
    OptionsFlow,
    SubentryFlowResult,
)
from homeassistant.core import callback
from homeassistant.helpers import selector
from homeassistant.util import slugify

from .const import (
    CONF_AWAY_DELAY,
    CONF_CLIMATE,
    CONF_CLOSE_DELAY,
    CONF_HOLIDAY_ENTITY,
    CONF_HUMIDITY_MINUTES,
    CONF_HUMIDITY_THRESHOLD,
    CONF_NOTIFY_SCRIPT,
    CONF_NOTIFY_URL,
    CONF_OUTDOOR_SENSOR,
    CONF_QUIET_END,
    CONF_QUIET_START,
    CONF_WINDOW_ALERT_BELOW,
    CONF_WINDOW_ALERT_MINUTES,
    CONF_NAME,
    CONF_OFFSET_ENTITY,
    CONF_OPEN_DELAY,
    CONF_PRESENCE,
    CONF_SCHOOL_ENTITY,
    CONF_SCHOOL_WEEKEND,
    CONF_HUMIDITY_SENSOR,
    CONF_SLUG,
    CONF_TEMP_SENSOR,
    CONF_WINDOWS,
    DEFAULT_AWAY_DELAY,
    DEFAULT_CLOSE_DELAY,
    DEFAULT_HUMIDITY_MINUTES,
    DEFAULT_HUMIDITY_THRESHOLD,
    DEFAULT_NOTIFY_URL,
    DEFAULT_OPEN_DELAY,
    DEFAULT_QUIET_END,
    DEFAULT_QUIET_START,
    DEFAULT_WINDOW_ALERT_BELOW,
    DEFAULT_WINDOW_ALERT_MINUTES,
    DOMAIN,
    SUBENTRY_ROOM,
)


def _main_schema() -> vol.Schema:
    return vol.Schema(
        {
            vol.Optional(CONF_HOLIDAY_ENTITY): selector.EntitySelector(
                selector.EntitySelectorConfig(domain=["calendar", "binary_sensor"])
            ),
            vol.Optional(CONF_SCHOOL_ENTITY): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="calendar")
            ),
            vol.Optional(CONF_PRESENCE): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="person", multiple=True)
            ),
            vol.Required(CONF_AWAY_DELAY, default=DEFAULT_AWAY_DELAY): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=0, max=240, step=5, unit_of_measurement="min", mode="box"
                )
            ),
            vol.Required(CONF_OPEN_DELAY, default=DEFAULT_OPEN_DELAY): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=0, max=900, step=5, unit_of_measurement="s", mode="box"
                )
            ),
            vol.Required(CONF_CLOSE_DELAY, default=DEFAULT_CLOSE_DELAY): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=0, max=900, step=5, unit_of_measurement="s", mode="box"
                )
            ),
            # Lüften-Hinweise
            vol.Optional(CONF_NOTIFY_SCRIPT): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="script")
            ),
            vol.Optional(CONF_OUTDOOR_SENSOR): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor", device_class="temperature")
            ),
            vol.Required(
                CONF_WINDOW_ALERT_MINUTES, default=DEFAULT_WINDOW_ALERT_MINUTES
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=180, step=1, unit_of_measurement="min", mode="box")
            ),
            vol.Required(
                CONF_WINDOW_ALERT_BELOW, default=DEFAULT_WINDOW_ALERT_BELOW
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=-20, max=30, step=0.5, unit_of_measurement="°C", mode="box")
            ),
            vol.Required(
                CONF_HUMIDITY_THRESHOLD, default=DEFAULT_HUMIDITY_THRESHOLD
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=40, max=95, step=1, unit_of_measurement="%", mode="box")
            ),
            vol.Required(
                CONF_HUMIDITY_MINUTES, default=DEFAULT_HUMIDITY_MINUTES
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=120, step=1, unit_of_measurement="min", mode="box")
            ),
            vol.Required(CONF_QUIET_START, default=DEFAULT_QUIET_START): selector.TimeSelector(),
            vol.Required(CONF_QUIET_END, default=DEFAULT_QUIET_END): selector.TimeSelector(),
            vol.Required(CONF_NOTIFY_URL, default=DEFAULT_NOTIFY_URL): selector.TextSelector(),
        }
    )


class HeizplanConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if user_input is not None:
            return self.async_create_entry(title="Heizplan", data=user_input)
        return self.async_show_form(step_id="user", data_schema=_main_schema())

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return HeizplanOptionsFlow()

    @classmethod
    @callback
    def async_get_supported_subentry_types(
        cls, config_entry: ConfigEntry
    ) -> dict[str, type[ConfigSubentryFlow]]:
        return {SUBENTRY_ROOM: RoomSubentryFlow}


class HeizplanOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        current = dict(self.config_entry.options or self.config_entry.data)
        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(_main_schema(), current),
        )


def _room_schema() -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_NAME): selector.TextSelector(),
            vol.Optional(CONF_SLUG): selector.TextSelector(),
            vol.Required(CONF_CLIMATE): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="climate")
            ),
            vol.Optional(CONF_WINDOWS): selector.EntitySelector(
                selector.EntitySelectorConfig(
                    domain="binary_sensor", device_class=["window", "door", "opening"], multiple=True
                )
            ),
            vol.Optional(CONF_TEMP_SENSOR): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor", device_class="temperature")
            ),
            vol.Optional(CONF_HUMIDITY_SENSOR): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor", device_class="humidity")
            ),
            vol.Optional(CONF_SCHOOL_WEEKEND, default=False): selector.BooleanSelector(),
            vol.Optional(CONF_OFFSET_ENTITY): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="number")
            ),
        }
    )


class RoomSubentryFlow(ConfigSubentryFlow):
    """Einen Raum anlegen oder ändern."""

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            user_input = {**user_input, CONF_NAME: user_input[CONF_NAME].strip()}
            slug = slugify(user_input.get(CONF_SLUG) or user_input[CONF_NAME])
            if not slug:
                errors[CONF_SLUG] = "invalid_slug"
            elif any(
                s.data.get(CONF_SLUG) == slug for s in self._get_entry().subentries.values()
            ):
                errors[CONF_SLUG] = "slug_exists"
            else:
                data = {**user_input, CONF_SLUG: slug}
                return self.async_create_entry(title=user_input[CONF_NAME], data=data)
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(_room_schema(), user_input or {}),
            errors=errors,
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        subentry = self._get_reconfigure_subentry()
        if user_input is not None:
            user_input = {**user_input, CONF_NAME: user_input[CONF_NAME].strip()}
            slug = subentry.data.get(CONF_SLUG) or slugify(user_input[CONF_NAME])
            return self.async_update_and_abort(
                self._get_entry(),
                subentry,
                title=user_input[CONF_NAME],
                data={**user_input, CONF_SLUG: slug},
            )
        schema = _room_schema()
        # Die Kennung (Entity-ID-Teil) bleibt nach dem Anlegen fest
        schema = vol.Schema({k: v for k, v in schema.schema.items() if k != CONF_SLUG})
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(schema, dict(subentry.data)),
        )
