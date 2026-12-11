// Draws the wheel for the README pictures (docs/images). Build and shoot with decky/render-readme.sh.
import { createRoot } from "react-dom/client";
import { ringFor, RENDER_PARTS as R, WheelView } from "./wheel/Wheel";
import { CONFIG_CSS, ConfigPanel, menuItems, newConfig } from "./wheel/Config";
import { DAISYWHEEL_CSS, flowerCss, STEAM_OVERRIDES } from "./wheel/css";
import { paletteCss, paletteFor } from "./wheel/theme";
import { DEFAULTS, normalise } from "./settings";

const settings = normalise({ ...DEFAULTS });
const st = document.createElement("style");
st.textContent = DAISYWHEEL_CSS + flowerCss(8) + STEAM_OVERRIDES + CONFIG_CSS +
  "#daisywheel-js .petal-container.selected .petal { transform: scale(1.1); }" + paletteCss(paletteFor(settings, null, "xbox"), settings.outlineButtons);
document.head.appendChild(st);

const scene = location.hash.slice(1) || "letters";
const ring = ringFor(settings.wordSize);
const W = innerWidth, H = innerHeight;
const fullW = 640 + 2 * ring, fullH = 880 + 2 * (ring - 48);
const s = Math.min(W / fullW, H / fullH) * 0.98;
const layout = { s, left: (W - fullW * s) / 2, top: (H - fullH * s) / 2 };
const petalsOf = (keys: string[]) => Array.from({ length: R.NUM_PETALS }, (_, i) => ({ items: keys.slice(i * 4, i * 4 + 4) }));
const letters = (set: number) => petalsOf(R.orderKeys(R.SYMBOL_SETS[set], settings.keyOrder));
const EMOJI = "😀😃😄😁😆😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😗😚😙😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨".match(/\p{Extended_Pictographic}/gu)!;

const common = { footer: true, ring, wordSize: settings.wordSize, letterSize: settings.letterSize, pressed: null, layout, opacity: 100, showHints: true };
const scenes: Record<string, JSX.Element> = {
  letters: <WheelView {...common} petal={1} petals={letters(0)} controls={R.CONTROLS_WORDS}
    words={R.onRing(["the", "this", "they", "there", "then", "that", "them", "these", "their", "think", "though", "through"])} chosenWord={0} centre={R.centreMain()} />,
  corrections: <WheelView {...common} petal={0} petals={letters(0)} controls={R.CONTROLS_WORDS}
    words={R.onRing(["world", "would", "word", "wold", "wrote", "wrong"])} chosenWord={0} centre={R.centreMain()} />,
  function: <WheelView {...common} petal={7} petals={petalsOf(R.orderKeys(R.SYMBOL_SETS[3], settings.keyOrder))}
    controls={{ lb: "Backspace", rb: "Space", lt: "Function", rt: "Function" }} title="Ctrl held" latched={["Ctrl"]} centre={R.centreArrows()} />,
  emoji: <WheelView {...common} petal={2} petals={petalsOf(EMOJI)} emojiMode controls={R.CONTROLS_EMOJI} title="Smileys" centre={R.centreEmoji()} />,
  settings: <WheelView {...common} petal={0} petals={letters(0)} controls={R.CONTROLS_CONFIG}
    overlay={<ConfigPanel state={{ ...newConfig(), page: "menu", item: 3 }} settings={settings} items={menuItems(settings, null)} side="left" scale={H / 800} />} />,
};
createRoot(document.getElementById("root")!).render(scenes[scene] ?? <p>no scene {scene}</p>);
