"""Backend for the Daisywheel plugin: remembers the on/off setting."""
import json
import os

import decky


def _path() -> str:
    return os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "settings.json")


def _load() -> dict:
    try:
        with open(_path(), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


class Plugin:
    async def get_enabled(self) -> bool:
        return bool(_load().get("enabled", True))

    async def set_enabled(self, enabled: bool) -> bool:
        data = _load()
        data["enabled"] = bool(enabled)
        os.makedirs(os.path.dirname(_path()), exist_ok=True)
        with open(_path(), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        return data["enabled"]

    async def get_settings(self) -> dict:
        return _load().get("appearance", {})

    async def set_settings(self, settings: dict) -> bool:
        data = _load()
        data["appearance"] = settings
        os.makedirs(os.path.dirname(_path()), exist_ok=True)
        with open(_path(), "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)
        return True

    async def log_error(self, where: str, message: str) -> bool:
        decky.logger.error("[frontend] %s: %s", where, message)
        return True

    async def _main(self):
        decky.logger.info("Daisywheel loaded")

    async def _unload(self):
        decky.logger.info("Daisywheel unloaded")
