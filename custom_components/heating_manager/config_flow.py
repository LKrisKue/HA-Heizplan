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
    OLD_DOMAIN,
    SUBENTRY_RECIPIENT,
    SUBENTRY_ROOM,
    ALERT_TYPES,
    CONF_ALERTS,
    CONF_NOTIFY_ACTION,
    CONF_ONLY_HOME,
    CONF_PERSON,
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


class HeatingConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Einrichtung. Gibt es noch eine Heizplan-Einrichtung, wird die Übernahme angeboten.

        Alles Weitere (Räume, Empfänger, Einstellungen) passiert im Menüpunkt „Heizung“.
        """
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if self.hass.config_entries.async_entries(OLD_DOMAIN):
            return await self.async_step_migrate()
        if user_input is not None:
            return self.async_create_entry(title="Heizung", data={})
        return self.async_show_form(step_id="user", data_schema=vol.Schema({}))

    async def async_step_migrate(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        old = self.hass.config_entries.async_entries(OLD_DOMAIN)[0]
        if user_input is not None:
            if not user_input.get("take_over", True):
                return self.async_create_entry(title="Heizung", data={})
            conf = dict(old.options or old.data)
            conf["migrate_from"] = old.entry_id
            subentries = [
                {
                    "data": dict(sub.data),
                    "subentry_type": sub.subentry_type,
                    "title": sub.title,
                    "unique_id": sub_id,  # Zuordnung beim Übernehmen des Speichers
                }
                for sub_id, sub in old.subentries.items()
            ]
            return self.async_create_entry(title="Heizung", data=conf, subentries=subentries)
        rooms = [s.title for s in old.subentries.values() if s.subentry_type == SUBENTRY_ROOM]
        recipients = [s.title for s in old.subentries.values() if s.subentry_type == SUBENTRY_RECIPIENT]
        return self.async_show_form(
            step_id="migrate",
            data_schema=vol.Schema({vol.Required("take_over", default=True): selector.BooleanSelector()}),
            description_placeholders={
                "rooms": ", ".join(rooms) or "–",
                "recipients": ", ".join(recipients) or "–",
            },
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return HeatingOptionsFlow()

    @classmethod
    @callback
    def async_get_supported_subentry_types(
        cls, config_entry: ConfigEntry
    ) -> dict[str, type[ConfigSubentryFlow]]:
        return {SUBENTRY_ROOM: RoomSubentryFlow, SUBENTRY_RECIPIENT: RecipientSubentryFlow}


class HeatingOptionsFlow(OptionsFlow):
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
                s.subentry_type == SUBENTRY_ROOM and s.data.get(CONF_SLUG) == slug
                for s in self._get_entry().subentries.values()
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



def _notify_actions(hass) -> list[str]:
    """Verfügbare Benachrichtigungs-Aktionen, Handys (mobile_app_…) zuerst."""
    services = sorted(hass.services.async_services().get("notify", {}))
    services = [s for s in services if s not in ("notify", "send_message", "persistent_notification")]
    services.sort(key=lambda s: (not s.startswith("mobile_app_"), s))
    return [f"notify.{s}" for s in services]


def _recipient_schema(hass, current: dict[str, Any] | None = None) -> vol.Schema:
    actions = _notify_actions(hass)
    cur = (current or {}).get(CONF_NOTIFY_ACTION)
    if cur and cur not in actions:
        actions.insert(0, cur)  # z. B. Handy gerade nicht registriert
    return vol.Schema(
        {
            vol.Required(CONF_NOTIFY_ACTION): selector.SelectSelector(
                selector.SelectSelectorConfig(options=actions, mode="dropdown", custom_value=True)
            ),
            vol.Optional(CONF_PERSON): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="person")
            ),
            vol.Optional(CONF_ONLY_HOME, default=True): selector.BooleanSelector(),
            vol.Required(CONF_ALERTS, default=list(ALERT_TYPES)): selector.SelectSelector(
                selector.SelectSelectorConfig(
                    options=list(ALERT_TYPES), multiple=True, mode="list", translation_key="alerts"
                )
            ),
        }
    )


def _recipient_title(hass, data: dict[str, Any]) -> str:
    person = data.get(CONF_PERSON)
    if person:
        state = hass.states.get(person)
        if state is not None and state.name:
            return str(state.name)
    action = str(data.get(CONF_NOTIFY_ACTION, ""))
    return action.removeprefix("notify.").removeprefix("mobile_app_").replace("_", " ").title()


class RecipientSubentryFlow(ConfigSubentryFlow):
    """Wer bekommt die Lüften-Hinweise."""

    def _validate(self, user_input: dict[str, Any]) -> dict[str, str]:
        action = str(user_input.get(CONF_NOTIFY_ACTION, ""))
        if not action.startswith("notify.") or not self.hass.services.has_service(
            "notify", action.split(".", 1)[1]
        ):
            return {CONF_NOTIFY_ACTION: "unknown_action"}
        if not user_input.get(CONF_ALERTS):
            return {CONF_ALERTS: "no_alerts"}
        return {}

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = self._validate(user_input)
            if not errors:
                return self.async_create_entry(
                    title=_recipient_title(self.hass, user_input), data=user_input
                )
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(
                _recipient_schema(self.hass), user_input or {}
            ),
            errors=errors,
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        subentry = self._get_reconfigure_subentry()
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = self._validate(user_input)
            if not errors:
                return self.async_update_and_abort(
                    self._get_entry(),
                    subentry,
                    title=_recipient_title(self.hass, user_input),
                    data=user_input,
                )
        current = user_input or dict(subentry.data)
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(
                _recipient_schema(self.hass, dict(subentry.data)), current
            ),
            errors=errors,
        )
