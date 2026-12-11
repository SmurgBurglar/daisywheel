"""Backend for the Daisywheel plugin: remembers the on/off setting."""
import glob
import json
import os
import re
import shutil

import decky


def _path() -> str:
    return os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "settings.json")


def _load() -> dict:
    try:
        with open(_path(), encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


# Steam's controller layout for its keyboard ("Keyboard" action set in controller_base/basicui*.vdf)
# fires B only when it's let go, so holding B can't repeat. Make it fire on press, like every other
# set (the file keeps its size, or Steam replaces it at start). Keeps a .daisywheel-backup copy of each file; redone after Steam updates replace the files.
# Steam reads the change when it next starts.
_B_RELEASE = re.compile(r'("button_b"\s*\{\s*"activators"\s*\{[ \t]*\r?\n)([ \t]*)"release"(\s*\{\s*"bindings"\s*\{\s*"binding"\s*"game_action Keyboard B, Back")')


def _full_press(m: "re.Match") -> str:
    # Steam checks its files' sizes at every start and puts back any that changed, so keep the
    # size: "Full_Press" is 3 characters longer than "release"; drop 3 tabs of indentation instead.
    indent = m.group(2)
    return m.group(1) + (indent[3:] if len(indent) >= 3 else indent) + '"Full_Press"' + m.group(3)


def _repair_steam_b() -> None:
    home = getattr(decky, "DECKY_USER_HOME", "/home/deck")
    for d in (os.path.join(home, ".local/share/Steam/controller_base"), os.path.join(home, ".steam/steam/controller_base")):
        for f in glob.glob(os.path.join(d, "basicui*.vdf")):
            try:
                with open(f, encoding="utf-8", newline="") as fh:
                    text = fh.read()
                if not _B_RELEASE.search(text):
                    continue
                st = os.stat(f)
                shutil.copy2(f, f + ".daisywheel-backup")
                with open(f, "w", encoding="utf-8", newline="") as fh:
                    fh.write(_B_RELEASE.sub(_full_press, text))
                for path in (f, f + ".daisywheel-backup"):
                    try:
                        os.chown(path, st.st_uid, st.st_gid)  # Decky runs as root: keep the files the user's
                    except Exception:
                        pass
                decky.logger.info("Steam's keyboard layout (%s): B now fires on press (restart Steam to use it)", f)
            except Exception as e:
                decky.logger.error("couldn't change Steam's keyboard layout for B (%s): %s", f, e)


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
        _repair_steam_b()

    async def _unload(self):
        decky.logger.info("Daisywheel unloaded")
