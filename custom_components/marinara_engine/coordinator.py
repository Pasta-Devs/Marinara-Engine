"""DataUpdateCoordinator for Marinara Engine."""

from __future__ import annotations

import json
import logging
from datetime import timedelta

import aiohttp

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady, HomeAssistantError
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import CONF_ADMIN_SECRET, CONF_HOST, CONF_PORT, DOMAIN, SCAN_INTERVAL

_LOGGER = logging.getLogger(__name__)

# Marinara answers with this in place of a saved webhook address, which can carry a secret.
MASKED_WEBHOOK_URL = "••••••••"


def _is_own_tool(tool: dict, webhook_url: str, description: str) -> bool:
    """Whether a tool with one of our names is the one that this integration made.

    A masked address says only that there is one, so the description decides: a tool
    that somebody made themselves has another one. Older servers show the address.
    """
    if tool.get("executionType") != "webhook":
        return False
    if tool.get("webhookUrl") != MASKED_WEBHOOK_URL:
        return tool.get("webhookUrl") == webhook_url
    return tool.get("description") == description


class MarinaraCoordinator(DataUpdateCoordinator[dict]):
    """Polls Marinara Engine for chats and agents."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self._entry = entry
        self.base_url = f"http://{entry.data[CONF_HOST]}:{entry.data[CONF_PORT]}"
        self.tools_issue_id = f"tools_refused_{entry.entry_id}"
        self._session = async_get_clientsession(hass)
        super().__init__(
            hass,
            _LOGGER,
            name=DOMAIN,
            update_interval=timedelta(seconds=SCAN_INTERVAL),
        )

    async def _async_update_data(self) -> dict:
        try:
            timeout = aiohttp.ClientTimeout(total=10)
            async with self._session.get(
                f"{self.base_url}/api/chats", timeout=timeout
            ) as resp:
                resp.raise_for_status()
                chats = await resp.json()

            async with self._session.get(
                f"{self.base_url}/api/agents", timeout=timeout
            ) as resp:
                resp.raise_for_status()
                agents = await resp.json()

            return {"chats": chats, "agents": agents}
        except aiohttp.ClientConnectionError as err:
            raise UpdateFailed(f"Cannot reach Marinara Engine: {err}") from err
        except aiohttp.ClientResponseError as err:
            raise UpdateFailed(f"Marinara Engine returned error {err.status}") from err
        except Exception as err:
            raise UpdateFailed(f"Unexpected error: {err}") from err

    async def async_verify_connection(self) -> None:
        """Raise ConfigEntryNotReady if the server is unreachable."""
        try:
            async with self._session.get(
                f"{self.base_url}/api/chats",
                timeout=aiohttp.ClientTimeout(total=5),
            ) as resp:
                resp.raise_for_status()
        except Exception as err:
            raise ConfigEntryNotReady(
                f"Cannot connect to Marinara Engine at {self.base_url}: {err}"
            ) from err

    async def send_message(self, chat_id: str, content: str, role: str = "user") -> None:
        """POST a message to a chat."""
        async with self._session.post(
            f"{self.base_url}/api/chats/{chat_id}/messages",
            json={"chatId": chat_id, "role": role, "content": content, "characterId": None},
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            resp.raise_for_status()

    async def trigger_generation(
        self, chat_id: str, user_message: str | None = None
    ) -> None:
        """Start AI generation for a chat (fire-and-forget, non-streaming)."""
        async with self._session.post(
            f"{self.base_url}/api/generate",
            json={
                "chatId": chat_id,
                "userMessage": user_message,
                "streaming": False,
                "userStatus": "active",
            },
            timeout=aiohttp.ClientTimeout(total=120),
        ) as resp:
            resp.raise_for_status()

    async def abort_generation(self) -> None:
        """Stop the replies that Marinara is writing, in every chat."""
        async with self._session.post(
            f"{self.base_url}/api/generate/abort",
            json={"all": True},
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            if resp.status == 400:
                # An older server knows no "all" and asks for a chat.
                raise HomeAssistantError(
                    "This Marinara Engine version cannot stop the replies of every chat. "
                    "Update Marinara Engine."
                )
            resp.raise_for_status()

    async def set_agent_enabled(self, agent_id: str, enabled: bool) -> None:
        """Toggle global enabled state for an agent."""
        async with self._session.patch(
            f"{self.base_url}/api/agents/{agent_id}",
            json={"enabled": enabled},
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            resp.raise_for_status()

    async def sync_agent(self, enabled_categories: list[str]) -> str:
        """Create or update the Home Assistant agent in Marinara.

        Returns "created", "updated", or "unchanged".
        """
        from .const import HA_AGENT_PROMPT, tools_for_categories

        tool_names = [t["name"] for t in tools_for_categories(enabled_categories)]

        timeout = aiohttp.ClientTimeout(total=10)

        async with self._session.get(
            f"{self.base_url}/api/agents", timeout=timeout
        ) as resp:
            resp.raise_for_status()
            agents = await resp.json()
        if not isinstance(agents, list):
            agents = []

        existing = next(
            (
                agent
                for agent in agents
                if isinstance(agent, dict) and agent.get("type") == "home_assistant"
            ),
            None,
        )

        if existing is not None:
            settings = existing.get("settings") or {}
            if isinstance(settings, str):
                try:
                    settings = json.loads(settings)
                except (TypeError, ValueError) as err:
                    _LOGGER.warning(
                        "Invalid JSON in Home Assistant agent settings for id=%s: %s",
                        existing.get("id"),
                        err,
                    )
                    settings = {}
            if not isinstance(settings, dict):
                settings = {}
            current_tools = settings.get("enabledTools") or []
            if set(current_tools) == set(tool_names):
                return "unchanged"
            async with self._session.patch(
                f"{self.base_url}/api/agents/{existing['id']}",
                # The server replaces the settings as a whole.
                json={"settings": {**settings, "enabledTools": tool_names}},
                timeout=timeout,
            ) as resp:
                resp.raise_for_status()
            return "updated"

        payload = {
            "type": "home_assistant",
            "name": "Home Assistant",
            "description": (
                "Controls Home Assistant smart home devices — lights, climate, "
                "covers, locks, media players, scenes, and scripts."
            ),
            "phase": "parallel",
            "enabled": True,
            "connectionId": None,
            "promptTemplate": HA_AGENT_PROMPT,
            "settings": {"enabledTools": tool_names},
        }
        async with self._session.post(
            f"{self.base_url}/api/agents", json=payload, timeout=timeout
        ) as resp:
            resp.raise_for_status()

        return "created"

    async def _write_tool(self, method: str, path: str, payload: dict) -> None:
        """Create or change a custom tool.

        Marinara allows that from its own computer, or with the admin secret. The error
        names Marinara's reason and never the request, whose headers hold the secret.
        """
        secret = self._entry.data.get(CONF_ADMIN_SECRET)
        async with self._session.request(
            method,
            f"{self.base_url}/api/custom-tools{path}",
            json=payload,
            headers={"X-Admin-Secret": secret} if secret else None,
            allow_redirects=not secret,  # a redirect would hand the secret to another address
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            if resp.status < 300:
                return
            try:
                reason = str((await resp.json())["error"])
            except Exception:  # not Marinara's own answer, such as a proxy's error page
                reason = f"HTTP {resp.status}"
            if resp.status in (403, 429):
                ir.async_create_issue(
                    self.hass,
                    DOMAIN,
                    self.tools_issue_id,
                    is_fixable=False,
                    severity=ir.IssueSeverity.ERROR,
                    translation_key="tools_refused",
                    translation_placeholders={"reason": reason},
                )
            raise HomeAssistantError(
                f"Marinara Engine did not let Home Assistant change its tools: {reason}"
            )

    async def sync_tools(
        self, webhook_url: str, enabled_categories: list[str]
    ) -> tuple[int, int]:
        """Upsert HA tool definitions into Marinara for the given categories.

        Creates missing tools and updates existing ones so schema changes propagate.
        Also PATCHes enabled=false on previously-synced tools whose category was
        deselected, without deleting them; those disables are counted in `updated`
        too. Returns (created, updated) counts.
        """
        from .const import TOOL_DEFINITIONS, tools_for_categories

        tools = tools_for_categories(enabled_categories)
        selected_names = {tool["name"] for tool in tools}
        managed_descriptions = {
            tool["name"]: tool["description"] for tool in TOOL_DEFINITIONS
        }

        async with self._session.get(
            f"{self.base_url}/api/custom-tools",
            timeout=aiohttp.ClientTimeout(total=10),
        ) as resp:
            resp.raise_for_status()
            existing = await resp.json()
        if not isinstance(existing, list):
            existing = []

        existing_by_name = {
            t["name"]: t
            for t in existing
            if isinstance(t, dict) and isinstance(t.get("name"), str)
        }

        created = 0
        updated = 0
        for tool in tools:
            payload = {
                "name": tool["name"],
                "description": tool["description"],
                "parametersSchema": tool["parametersSchema"],
                "executionType": "webhook",
                "webhookUrl": webhook_url,
                "enabled": True,
            }
            if tool["name"] in existing_by_name:
                tool_id = existing_by_name[tool["name"]]["id"]
                await self._write_tool("PATCH", f"/{tool_id}", payload)
                updated += 1
            else:
                await self._write_tool("POST", "", payload)
                created += 1

        for name, existing_tool in existing_by_name.items():
            if (
                name not in managed_descriptions
                or name in selected_names
                or existing_tool.get("enabled") in (False, "false")
            ):
                continue
            if not _is_own_tool(existing_tool, webhook_url, managed_descriptions[name]):
                _LOGGER.warning(
                    "Marinara Engine: left the tool '%s' on, because it does not look "
                    "like the one that this integration made",
                    name,
                )
                continue
            await self._write_tool(
                "PATCH", f"/{existing_tool['id']}", {"enabled": False}
            )
            updated += 1

        ir.async_delete_issue(self.hass, DOMAIN, self.tools_issue_id)
        return created, updated
