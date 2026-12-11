# Daisywheel

Entirely made with LLM's

A recreation of the original Steam big picture mode keyboard that Valve left behind for the newer BPM interface with a focus on efficiency and customization with an informative UI.

A daisywheel on-screen keyboard that replaces Steam's controller keyboard
(Steam + X) , for the Steam Deck (Decky plugin), Linux and Windows.

<p align="center">
  <img src="docs/images/letters.png" width="45%" alt="The wheel: eight petals of four letters around a centre circle, with suggested words around the ring and button labels on the outer ring">
  <img src="docs/images/function.png" width="45%" alt="The function layer: F-keys, navigation keys, Ctrl, Shift, Alt and Win, cut, copy and paste icons, and arrow keys in the centre">
</p>
<p align="center">
  <img src="docs/images/corrections.png" width="30%" alt="Corrections for a misspelt word shown on the word ring">
  <img src="docs/images/emoji.png" width="30%" alt="The emoji wheel">
</p>
<p align="center">
  <img src="docs/images/settings.png" width="80%" alt="The More settings panel beside the wheel">
</p>

Pictures drawn from the plugin's own code with the default settings (`decky/render-readme.sh`).

- Left stick picks one of 8 petals; X/Y/B/A types that petal's 4 characters.
- Emoji: Y (stick centred) cycles Categories > Most used > Recently used > Skin tone.
  On Skin tone, point at a tone and press any face button.
- Typed emoji show in colour in Steam's own text fields: the plugin adds Steam's colour
  emoji font (Twemoji) to Steam's UI font, for emoji characters only.
- The wheel shows the buttons of the controller in use: A B X Y (Xbox, Steam Deck), ✕ ○ □ △ with
  PlayStation colours, or Nintendo's A B X Y (following Steam's "Nintendo button layout" setting),
  with L1/R1/L2/R2 or L/R/ZL/ZR for the shoulder buttons.
- Word ring: the most likely words, two rows, none straight left or right (where the shoulder labels are).
  While you type a word that isn't in the dictionary, corrections come first. With the cursor inside a word
  (in Steam's own text fields, which can be read), the ring shows corrections for that word; picking one replaces it.
- Hold both triggers for real keyboard keys (sent through Steam Input, so they work in games too):
  F1-F12, Esc, Insert, Home, Page Up, Delete, End, Page Down, Menu (sent as Shift + F10), Tab, Ctrl, Shift, Alt and Win, Cut, Copy, Paste,

| Folder | What it is |
|---|---|
| `decky/` | Source (TypeScript/React). Builds the Decky plugin and the Windows bundle. |
| `windows/` | Windows: injector, watcher and autostart scripts, settings file, built bundle. |
| `deck-remote/` | Dev helper: copy the plugin to a Deck over SSH and read its log. |

## Build

```
cd decky
npm install
npm run build                       # Decky plugin -> dist/index.js
npx rollup -c rollup.pc.config.js   # Windows bundle -> dist-pc/daisywheel-pc.js (copy to windows/)
```

Install on a Deck: zip `plugin.json package.json main.py README.md dist/index.js`
inside a `daisywheel/` folder and install it with Decky (developer mode), or use `deck-remote/`.

Windows: see `windows/README.md`.

## Credits

- Word list: top 10,000 English words from first20hours/google-10000-english
  (via the MIT-licensed npm package `most-common-words-by-language`).
- Wheel look based on DaisywheelJS (from the original daisywheel-steam-replacement project).

## Defaults

A fresh install starts with: wheel at 60% size and 60% opacity at the bottom of the screen; after
5 seconds idle it shrinks to 40% size and 40% opacity; Text size and Letter size 24; swear-word
filter off; button labels on; Steam's font; colours from your Steam theme (Custom, with no colours
changed); emoji skin tone: the fifth one. Reset to defaults (More settings) returns to these.
