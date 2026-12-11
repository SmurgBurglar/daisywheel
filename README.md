# Daisywheel

A daisywheel on-screen keyboard that replaces Steam's controller keyboard
(Steam + X), for the Steam Deck (Decky plugin) and Windows Steam Big Picture.

- Left stick picks one of 8 petals; X/Y/B/A types that petal's 4 characters.
- Stick centred: A Space, B close, X Enter, Y emoji.
- LB Backspace, LT numbers, RT caps. Up to 16 suggested words in two rows around
  the ring: point the stick to highlight; tap RB for the inner-row word, hold RB (half a
  second) for the outer-row word. Hold RB and press LB to delete a whole word.
- Emoji: Y (stick centred) cycles Categories > Most used > Recently used > Skin tone.
  On Skin tone, point at a tone and press any face button.
- Typed emoji show in colour in Steam's own text fields: the plugin adds Steam's colour
  emoji font (Twemoji) to Steam's UI font, for emoji characters only.
- Arrow keys: hold both triggers and leave the stick centred; the face buttons are ← ↑ → ↓
  (on the Deck the d-pad reaches Steam as the left stick, so it picks petals).
- View (⧉, Select) opens on-screen settings: up/down picks Size, Horizontal
  position, Vertical position or Transparency, left/right changes it (a tap moves
  one point, holding speeds up), LT/RT pick the "in use" or "idle" look, A resets it. Y switches to a menu of the other
  settings (idle on/off and delay, colours, button labels, monochrome or outlined face buttons, censor suggestions, text size, font).
  The wheel shows the buttons of the controller in use: A B X Y (Xbox, Steam Deck), ✕ ○ □ △ with
  PlayStation colours, or Nintendo's A B X Y (following Steam's "Nintendo button layout" setting),
  with L1/R1/L2/R2 or L/R/ZL/ZR for the shoulder buttons.
- Word ring: the most likely words, two rows, none straight left or right (where the shoulder labels are).
  While you type a word that isn't in the dictionary, corrections come first. With the cursor inside a word
  (in Steam's own text fields, which can be read), the ring shows corrections for that word; picking one replaces it.
- Text size sets the words on the ring; Letter size sets the letters (and emoji) on the petals.
- Reset to defaults (More settings): hold A on it for 5 seconds; letting go or moving away cancels.
  Every setting goes back to its default; the Recent and Favourite colours are kept.
- Letter order (More settings): each petal's letters go a on top, b left, c right, d bottom. To change it,
  choose Letter order, press A, then press the four face buttons in the order you want the letters (Select cancels).
- Hold both triggers for real keyboard keys (sent through Steam Input, so they work in games too):
  F1-F12, Esc, Insert, Home, Page Up, Delete, End, Page Down, Menu (sent as Shift + F10), Tab, Ctrl, Shift, Alt and Win, Cut, Copy, Paste,
  Clips (Windows' clipboard history, Win + V), Undo and Redo. With the stick centred, the face buttons
  are the arrow keys (each button moves the way it sits on the controller). Ctrl, Shift, Alt and Win
  stay held down after you press them (ringed in blue, and named above the wheel) until the next other key,
  so you can let go of the triggers and type e.g. Ctrl, then C for Ctrl + C. Pressing one again lets it go,
  and they are let go when the keyboard closes or hides.
  X opens a colour page: each part of the wheel with a swatch of its colour. The top row switches the list
  between your CSS Loader themes' colours and basic colours (red, orange, yellow, green, blue...); on a part,
  left/right steps through that list ("default" first) and A opens the colour selector. The wheel shows the
  colour under the cursor as you move. A uses it, B cancels, X adds it to (or removes it from) Favourites, and
  Y switches page:
  - Grid: 84 colours, the d-pad moves.
  - Ring: left/right turns the hue, up/down sets light, LT/RT set strength.
  - Code: a hex code; point the stick at a petal (0-9, A-F) and press its button to type a digit,
    LB/RB move between digits.
  Recent (the last 12 colours used) and Favourites (up to 12) are saved, and are reached by pressing
  up from the top of the Grid, from full light on the Ring, or with LT on the Code page (there the stick
  moves along them; down from Favourites or LT goes back and loads the colour into the code).
  Select or B closes it.
- Look (size, position, transparency, colours, text size, font) with separate
  "in use" and "idle" looks; fonts can be set per game.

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
