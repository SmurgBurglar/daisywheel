# Daisywheel (Decky plugin, rewrite)

Replaces Steam's on-screen keyboard on the Steam Deck with the classic Big
Picture **daisywheel**. It uses the original DaisywheelJS look (same stylesheet
and layout) but runs on Steam's own controller events and typing path.

## How it works

Steam's keyboard has two parts (found in the Deck's `sp.js` and `virtualkeyboard.js`):

- **The keyboard manager** decides when the keyboard opens (Steam + X, or
  selecting a text field), which field it types into, and sends each
  character to the focused app via `SteamClient.Input.ControllerKeyboardSendText`.
- **The keyboard component** only draws the keys and turns button presses into key presses.

This plugin leaves the manager alone and swaps only the component's drawing
for the daisywheel. So Steam + X, closing, and typing into the focused field
keep working as they do with Steam's keyboard. Turning the plugin off restores
Steam's keyboard immediately.

## Controls

| Input | Action |
|---|---|
| Left stick | Pick a petal (8 directions) |
| D-pad | Arrow keys: moves the text cursor (hold to repeat) |
| RB | Up to 8 suggested words appear around the ring (the next word, or the rest of the one you are typing). Tap RB for the top one; hold RB and point the left stick (or the right stick) at another, then let go to type it |
| X / Y / B / A | Type the left / top / right / bottom symbol on that petal |
| LB | Backspace |
| RB | Space |
| Hold LT | Numbers & symbols |
| Hold RT | Capitals |
| Menu (☰) | Enter |
| View (⧉) | Close the keyboard |

## Install

`dist/index.js` is already built.

```powershell
scp daisywheel-decky.zip deck@192.168.1.6:~/
ssh -t deck@192.168.1.6 "cd ~ && unzip -o daisywheel-decky.zip && sudo rm -rf ~/homebrew/plugins/daisywheel && sudo cp -r daisywheel ~/homebrew/plugins/ && sudo systemctl restart plugin_loader"
```

Then press Steam + X (or select a text field such as the Library search).
The plugin's panel in Quick Access → Decky shows whether it has hooked the keyboard.

## Known limits of this first version

- The keyboard component is found the first time Steam draws it. If Steam
  already drew its keyboard before the plugin loaded, the plugin finds it
  within half a second instead, and you may see Steam's keyboard once.
- Directions come from listening to Steam's controller messages (the same
  ones its menus use); nothing changes the controller's mode. Diagonals work
  if Steam reports two stick directions at once. The panel's "Stick input"
  line shows whether those messages are available.
- Do NOT use Steam's internal controller "state feed" (useControllerAxesFeed):
  it puts the controller into calibration mode and blocks all input (v0.1.4).
- B types a symbol, so it doesn't close the keyboard. Use View (⧉) to close.

## Rebuild

```bash
npm install
npm run build
```

Credits: DaisywheelJS © 2014 Chris Dolphin (MIT); the stylesheet in
`src/wheel/css.ts` is copied from it unchanged.
