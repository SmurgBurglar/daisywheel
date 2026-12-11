# Daisywheel

A daisywheel on-screen keyboard that replaces Steam's controller keyboard
(Steam + X), for the Steam Deck (Decky plugin) and Windows Steam Big Picture.

- Left stick picks one of 8 petals; X/Y/B/A types that petal's 4 characters.
- Stick centred: A Space, B close, X Enter, Y emoji.
- LB Backspace, LT numbers, RT caps, RB picks a suggested word (8 around the ring).
- D-pad moves the text cursor.
- Look (size, position, transparency, colours, word size, font) with separate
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
