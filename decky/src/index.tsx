/**
 * Daisywheel — replaces the look and controls of Steam's on-screen keyboard
 * (Steam + X, or selecting a text field) with the classic Big Picture daisywheel.
 */
import { ButtonItem, DropdownItem, Field, PanelSection, PanelSectionRow, SliderField, ToggleField } from "@decky/ui";
import { callable, definePlugin } from "@decky/api";
import { useEffect, useRef, useState } from "react";
import { FaKeyboard } from "react-icons/fa";
import { isAvailable as stickMsgsAvailable } from "./stickMessages";
import { lastErrors, setErrorSink } from "./errors";
import { ColourKey, DEFAULTS, FONTS, GameFont, LETTER_SIZE_MAX, LETTER_SIZE_MIN, Look, loadSettings, Profile, setSettingsSaver, Settings, updateSettings, useSettings, WORD_SIZE_MAX, WORD_SIZE_MIN } from "./settings";
import { currentGame } from "./currentGame";
import { setAnalogLog } from "./stickMessages";
import { setDiagSink } from "./diag";
import { WheelPreview } from "./wheel/Wheel";
import { installEmojiFont, removeEmojiFont } from "./wheel/emoji";
import { findSP } from "@decky/ui";
import { hookStatus, installHooks, isWheelEnabled, onHookStatus, setWheelEnabled, uninstallHooks } from "./steamHooks";

const getEnabled = callable<[], boolean>("get_enabled");
const saveEnabled = callable<[enabled: boolean], boolean>("set_enabled");
const logToFile = callable<[where: string, message: string], boolean>("log_error");
setErrorSink(logToFile);
setAnalogLog((line) => { logToFile("analog", line).catch(() => {}); });
setDiagSink((json) => { logToFile("diag", json).catch(() => {}); });
const getAppearance = callable<[], Partial<Settings>>("get_settings");
const saveAppearance = callable<[settings: Settings], boolean>("set_settings");
let saveTimer: ReturnType<typeof setTimeout> | undefined;
setSettingsSaver((s) => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveAppearance(s).catch(() => {}); }, 600); });

const PROFILES: { data: Profile; label: string }[] = [
  { data: "match", label: "Steam Home" },
  { data: "classic", label: "Classic" },
  { data: "custom", label: "Custom" },
];
const SWATCHES: [string, string][] = [
  ["", "Default (from your Steam theme)"],
  ["#ffffff", "White"], ["#c7d5e0", "Steam light grey"], ["#8b929a", "Grey"], ["#3d4450", "Dark grey"],
  ["#23262e", "Charcoal"], ["#0e1014", "Black"], ["#15232d", "Midnight"], ["#1d303e", "Deep blue"],
  ["#3a596b", "Slate"], ["#1a9fff", "Steam blue"], ["#19417f", "Navy"], ["#2a8c8c", "Teal"],
  ["#5e8d00", "Green"], ["#59bf40", "Lime"], ["#bd8f1a", "Yellow"], ["#e5b143", "Gold"],
  ["#d4692a", "Orange"], ["#a01b10", "Red"], ["#d0487a", "Pink"], ["#7b4bb7", "Purple"],
];
const COLOUR_FIELDS: [ColourKey, string][] = [
  ["ring", "Outer ring"], ["flower", "Flower"], ["petal", "Petals & centre"], ["selected", "Selected petal"],
  ["text", "Letters & icons"], ["x", "X button"], ["y", "Y button"], ["b", "B button"], ["a", "A button"],
];

function LookSection({ title, look, onChange }: { title: string; look: Look; onChange: (p: Partial<Look>) => void }) {
  return (
    <PanelSection title={title}>
      <PanelSectionRow>
        <SliderField label="Size" value={look.size} min={20} max={100} step={5} showValue onChange={(v: number) => onChange({ size: v })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <SliderField label="Horizontal position" description="Left … centre … right" value={look.posX} min={-100} max={100} step={10} showValue onChange={(v: number) => onChange({ posX: v })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <SliderField label="Vertical position" description="Top … centre … bottom" value={look.posY} min={-100} max={100} step={10} showValue onChange={(v: number) => onChange({ posY: v })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <SliderField label="Transparency" value={100 - look.opacity} min={0} max={90} step={5} showValue onChange={(v: number) => onChange({ opacity: 100 - v })} />
      </PanelSectionRow>
    </PanelSection>
  );
}

const FONT_OPTIONS = FONTS.map((f) => ({ data: f.key, label: f.label }));

/** Word size and font, in general and (while a game is running) for that game. */
function FontSection() {
  const st = useSettings();
  const game = currentGame();
  const own: GameFont | undefined = game ? st.perGame[game.appid] : undefined;
  const setGame = (g: GameFont | undefined) => {
    if (!game) return;
    const perGame = { ...st.perGame };
    if (g) perGame[game.appid] = { ...g, name: game.name }; else delete perGame[game.appid];
    updateSettings({ perGame });
  };
  const others = Object.entries(st.perGame).filter(([id]) => id !== game?.appid);
  return (
    <PanelSection title="Words & font">
      <PanelSectionRow>
        <SliderField label="Text size" description="The suggested words; the outer ring grows with them" value={st.wordSize} min={WORD_SIZE_MIN} max={WORD_SIZE_MAX} step={1} showValue onChange={(v: number) => updateSettings({ wordSize: v })} />
        <SliderField label="Letter size" description="The letters on the petals" value={st.letterSize} min={LETTER_SIZE_MIN} max={LETTER_SIZE_MAX} step={1} showValue onChange={(v: number) => updateSettings({ letterSize: v })} />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem label="Font" rgOptions={FONT_OPTIONS} selectedOption={st.font} onChange={(o: any) => updateSettings({ font: o.data })} />
      </PanelSectionRow>
      {game ? (
        <>
          <PanelSectionRow>
            <ToggleField
              label={`Own font settings for ${game.name}`}
              description="Used whenever this game is running"
              checked={!!own}
              onChange={(on) => setGame(on ? { wordSize: st.wordSize, font: st.font } : undefined)}
            />
          </PanelSectionRow>
          {own ? (
            <>
              <PanelSectionRow>
                <SliderField label={`Text size in ${game.name}`} value={own.wordSize ?? st.wordSize} min={WORD_SIZE_MIN} max={WORD_SIZE_MAX} step={1} showValue onChange={(v: number) => setGame({ ...own, wordSize: v })} />
              </PanelSectionRow>
              <PanelSectionRow>
                <DropdownItem label={`Font in ${game.name}`} rgOptions={FONT_OPTIONS} selectedOption={own.font ?? st.font} onChange={(o: any) => setGame({ ...own, font: o.data })} />
              </PanelSectionRow>
            </>
          ) : null}
        </>
      ) : (
        <PanelSectionRow><Field label="Per-game fonts" description="Start a game, then open this menu to give it its own word size and font." focusable /></PanelSectionRow>
      )}
      {others.length ? (
        <PanelSectionRow>
          <Field label="Other games with their own fonts" description={others.map(([id, g]) => g.name ?? id).join(", ")} focusable />
        </PanelSectionRow>
      ) : null}
    </PanelSection>
  );
}

/** Shows the wheel on screen while this menu is open; the idle look for a few seconds after it changes. */
function LivePreview() {
  const st = useSettings();
  const [which, setWhich] = useState<"active" | "idle">("active");
  const first = useRef(true);
  const idleKey = JSON.stringify([st.idle, st.idleEnabled]);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!st.idleEnabled) { setWhich("active"); return; }
    setWhich("idle");
    const t = setTimeout(() => setWhich("active"), 3000);
    return () => clearTimeout(t);
  }, [idleKey]);
  return st.showPreview ? <WheelPreview which={which} /> : null;
}

function AppearancePanel() {
  const st = useSettings();
  return (
    <>
      <PanelSection title="Look">
        <PanelSectionRow>
          <DropdownItem label="Colours" rgOptions={PROFILES} selectedOption={st.profile} onChange={(o: any) => updateSettings({ profile: o.data })} />
        </PanelSectionRow>
        {st.profile === "custom" ? COLOUR_FIELDS.map(([key, label]) => (
          <PanelSectionRow key={key}>
            <DropdownItem
              label={label}
              rgOptions={SWATCHES.map(([data, l]) => ({ data, label: l }))}
              selectedOption={st.colours[key] ?? ""}
              onChange={(o: any) => updateSettings({ colours: { [key]: o.data || undefined } as any })}
            />
          </PanelSectionRow>
        )) : null}
      </PanelSection>
      <PanelSection>
        <PanelSectionRow>
          <ToggleField label="Show the wheel while this menu is open" description="A preview, so you can see your changes" checked={st.showPreview} onChange={(v) => updateSettings({ showPreview: v })} />
        </PanelSectionRow>
        <PanelSectionRow>
          <ToggleField label="Show button labels" description="LB/RB/LT/RT labels and ⧉ Options in an outer ring" checked={st.showHints} onChange={(v) => updateSettings({ showHints: v })} />
          <ToggleField label="Monochrome face buttons" description="Grey face buttons instead of the controller's colours" checked={st.monoButtons} onChange={(v) => updateSettings({ monoButtons: v })} />
          <ToggleField label="Outlined face buttons" description="Face buttons as circular outlines instead of filled circles" checked={st.outlineButtons} onChange={(v) => updateSettings({ outlineButtons: v })} />
          <ToggleField label="Censor suggestions" description="Never suggest swear words, slurs or explicit words (you can still type them)" checked={st.censor} onChange={(v) => updateSettings({ censor: v })} />
        </PanelSectionRow>
      </PanelSection>
      <FontSection />
      <LookSection title="When in use" look={st.active} onChange={(p) => updateSettings({ active: { ...st.active, ...p } })} />
      <PanelSection title="When idle">
        <PanelSectionRow>
          <ToggleField label="Different look when idle" description="Shrink, move or fade the wheel when you stop typing" checked={st.idleEnabled} onChange={(v) => updateSettings({ idleEnabled: v })} />
        </PanelSectionRow>
        {st.idleEnabled ? (
          <PanelSectionRow>
            <SliderField label="Go idle after (seconds)" value={st.idleAfter} min={1} max={30} step={1} showValue onChange={(v: number) => updateSettings({ idleAfter: v })} />
          </PanelSectionRow>
        ) : null}
      </PanelSection>
      {st.idleEnabled ? <LookSection title="Idle look" look={st.idle} onChange={(p) => updateSettings({ idle: { ...st.idle, ...p } })} /> : null}
      <PanelSection>
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => updateSettings({ ...DEFAULTS })}>Reset all appearance settings</ButtonItem>
        </PanelSectionRow>
      </PanelSection>
    </>
  );
}

function Panel() {
  const [enabled, setEnabled] = useState(isWheelEnabled());
  const [, setTick] = useState(0);
  useEffect(() => onHookStatus(() => setTick((n) => n + 1)), []);

  const status = hookStatus.found
    ? `Ready (found via ${hookStatus.foundBy})`
    : "Waiting: open Steam's keyboard once (Steam + X)";

  return (
    <>
    <PanelSection title="Daisywheel">
      <PanelSectionRow>
        <ToggleField
          label="Use the daisywheel"
          description="Off brings back Steam's normal keyboard."
          checked={enabled}
          onChange={(on) => {
            setEnabled(on);
            setWheelEnabled(on);
            saveEnabled(on).catch(() => {});
          }}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label="Status" description={status} focusable />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label="Stick input" description={stickMsgsAvailable() ? "Controller messages (8 directions)" : "Fallback: menu navigation (4 directions)"} focusable />
      </PanelSectionRow>
      {lastErrors.length ? (
        <PanelSectionRow><Field label="Last errors" description={lastErrors.join(" | ")} focusable /></PanelSectionRow>
      ) : null}
      {hookStatus.error ? (
        <PanelSectionRow><Field label="Error" description={hookStatus.error} focusable /></PanelSectionRow>
      ) : null}
      <PanelSectionRow>
        <div style={{ fontSize: 12, lineHeight: 1.45 }}>
          Left stick: pick a petal · Hold LT, top-left petal: arrow keys<br />
          X / Y / B / A: type that symbol (stick centred: Enter / emoji / close / space)<br />
          LB: backspace · RB: space or suggested word<br />
          Hold LT: numbers · Hold RT: capitals<br />
          Menu (☰): close · View (⧉): on-screen settings
        </div>
      </PanelSectionRow>
    </PanelSection>
    <AppearancePanel />
    <LivePreview />
    </>
  );
}

export default definePlugin(() => {
  installHooks();
  try { installEmojiFont(findSP()?.document); } catch { /* ignore */ }
  getEnabled().then((on) => setWheelEnabled(on !== false)).catch(() => {});
  getAppearance().then((s) => loadSettings(s)).catch(() => {});
  return {
    name: "Daisywheel",
    titleView: <div>Daisywheel</div>,
    content: <Panel />,
    icon: <FaKeyboard />,
    onDismount() {
      uninstallHooks();
      try { removeEmojiFont(findSP()?.document); } catch { /* ignore */ }
    },
  };
});
