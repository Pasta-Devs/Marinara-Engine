"""Config flow for Marinara Engine."""

from __future__ import annotations

import logging
from collections.abc import Mapping

import aiohttp
import voluptuous as vol

from homeassistant.components.webhook import async_generate_id
from homeassistant.config_entries import ConfigEntry, ConfigFlow, OptionsFlow
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult

from homeassistant.helpers.selector import (
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from .const import (
    CONF_ADMIN_SECRET,
    CONF_ENABLED_CATEGORIES,
    CONF_HOST,
    CONF_PORT,
    CONF_PRIMARY_CHAT_ID,
    CONF_WEBHOOK_ID,
    DEFAULT_ENABLED_CATEGORIES,
    DEFAULT_HOST,
    DEFAULT_PORT,
    DOMAIN,
    TOOL_CATEGORIES,
)

_LOGGER = logging.getLogger(__name__)

_SECRET_SELECTOR = TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))
# Stands for the saved admin secret in the options form, so that the secret itself never
# goes back to a browser.
_SECRET_NOT_CHANGED = "__**secret_not_changed**__"

_STEP_USER_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_HOST, default=DEFAULT_HOST): str,
        vol.Required(CONF_PORT, default=DEFAULT_PORT): vol.Coerce(int),
        vol.Optional(CONF_ADMIN_SECRET): _SECRET_SELECTOR,
    }
)


def _with_admin_secret(data: Mapping, secret: str) -> dict:
    """Return the entry's data with this admin secret, or without one when it is empty."""
    kept = {key: value for key, value in data.items() if key != CONF_ADMIN_SECRET}
    return {**kept, CONF_ADMIN_SECRET: secret} if secret else kept


def _chat_options_from_payload(chats: list[object]) -> dict[str, str]:
    """Build safe chat selector options from Marinara's /api/chats payload."""
    options: dict[str, str] = {}
    for chat in chats:
        if not isinstance(chat, Mapping):
            _LOGGER.debug("Skipping malformed Marinara chat entry: %s", chat)
            continue
        chat_id = chat.get("id")
        name = chat.get("name")
        if chat_id is None or not name:
            _LOGGER.debug("Skipping incomplete Marinara chat entry: %s", chat)
            continue
        key = str(chat_id)
        if key in options:
            _LOGGER.debug("Skipping duplicate Marinara chat id: %s", key)
            continue
        options[key] = str(name)
    return options


async def _test_connection(host: str, port: int) -> str | None:
    """Return None on success or an error key string on failure."""
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"http://{host}:{port}/api/chats",
                timeout=aiohttp.ClientTimeout(total=5),
            ) as resp:
                if resp.status == 200:
                    return None
                return "cannot_connect"
    except aiohttp.ClientConnectionError:
        return "cannot_connect"
    except Exception:
        return "unknown"


class MarinaraConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Marinara Engine."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}

        if user_input is not None:
            host = user_input[CONF_HOST].strip()
            port = user_input[CONF_PORT]

            error = await _test_connection(host, port)
            if error:
                errors["base"] = error
            else:
                await self.async_set_unique_id(f"{host}:{port}")
                self._abort_if_unique_id_configured()

                return self.async_create_entry(
                    title=f"Marinara Engine ({host}:{port})",
                    data=_with_admin_secret(
                        {
                            CONF_HOST: host,
                            CONF_PORT: port,
                            CONF_WEBHOOK_ID: async_generate_id(),
                        },
                        user_input.get(CONF_ADMIN_SECRET, "").strip(),
                    ),
                )

        return self.async_show_form(
            step_id="user",
            data_schema=_STEP_USER_SCHEMA,
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return MarinaraOptionsFlow(config_entry)


class MarinaraOptionsFlow(OptionsFlow):
    """Options flow: the services' primary chat, the tool categories and the admin secret."""

    def __init__(self, config_entry: ConfigEntry) -> None:
        self._config_entry = config_entry
        self._chats: list[object] = []

    async def async_step_init(
        self, user_input: dict | None = None
    ) -> FlowResult:
        if user_input is not None:
            options = dict(user_input)
            # The secret stays with the connection's data. An emptied field removes it.
            secret = options.pop(CONF_ADMIN_SECRET, "").strip()
            if secret != _SECRET_NOT_CHANGED:
                self.hass.config_entries.async_update_entry(
                    self._config_entry,
                    data=_with_admin_secret(self._config_entry.data, secret),
                )
            return self.async_create_entry(title="", data=options)

        host = self._config_entry.data[CONF_HOST]
        port = self._config_entry.data[CONF_PORT]
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(
                    f"http://{host}:{port}/api/chats",
                    timeout=aiohttp.ClientTimeout(total=5),
                ) as resp:
                    self._chats = await resp.json() if resp.status == 200 else []
        except Exception:
            self._chats = []

        chat_options = _chat_options_from_payload(self._chats)
        current_chat = self._config_entry.options.get(CONF_PRIMARY_CHAT_ID)
        current_cats = self._config_entry.options.get(
            CONF_ENABLED_CATEGORIES, DEFAULT_ENABLED_CATEGORIES
        )

        schema = vol.Schema(
            {
                # Suggested, not a default: with a default of no chat, or of a deleted one,
                # the whole form would be refused.
                vol.Optional(
                    CONF_PRIMARY_CHAT_ID, description={"suggested_value": current_chat}
                ): vol.In(chat_options)
                if chat_options
                else str,
                vol.Optional(
                    CONF_ENABLED_CATEGORIES, default=current_cats
                ): SelectSelector(
                    SelectSelectorConfig(
                        options=[
                            SelectOptionDict(value=k, label=v)
                            for k, v in TOOL_CATEGORIES.items()
                        ],
                        multiple=True,
                        mode=SelectSelectorMode.LIST,
                    )
                ),
                vol.Optional(
                    CONF_ADMIN_SECRET,
                    description={
                        "suggested_value": _SECRET_NOT_CHANGED
                        if self._config_entry.data.get(CONF_ADMIN_SECRET)
                        else None
                    },
                ): _SECRET_SELECTOR,
            }
        )

        return self.async_show_form(step_id="init", data_schema=schema)
