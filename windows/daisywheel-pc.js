(function () {
    'use strict';

    /**
     * pcShim.ts — on Windows there is no Decky Loader, so provide the globals the
     * shared code expects (Decky normally sets these up):
     *   SP_REACT, SP_REACTDOM, SP_JSX  -> Steam's own React modules
     *   DFL.Focusable, DFL.findSP      -> Steam's Focusable component + Big Picture window
     * All are found in Steam's webpack module cache, the same way Decky finds them.
     * Must be imported first by pc.tsx.
     */
    const w$1 = window;
    // Steam's webpack runtime doesn't expose its module cache (require.c) on every
    // build, so do what Decky does: look through the module *factories*
    // (require.m), and only require the few whose source looks like what we need.
    let diag = "";
    function webpackExports(want) {
        let req;
        w$1.webpackChunksteamui.push([[Symbol("daisywheel-pc")], {}, (r) => { req = r; }]);
        diag = `webpackRequire=${!!req} factories=${req?.m ? Object.keys(req.m).length : 0} cache=${req?.c ? Object.keys(req.c).length : 0}`;
        if (!req?.m)
            return [];
        const out = [];
        for (const id of Object.keys(req.m)) {
            let source = "";
            try {
                source = Function.prototype.toString.call(req.m[id]);
            }
            catch {
                continue;
            }
            if (!want.test(source))
                continue;
            try {
                const ex = req(id);
                if (ex && (typeof ex === "object" || typeof ex === "function"))
                    out.push(ex);
            }
            catch { /* ignore modules that fail to load */ }
        }
        return out;
    }
    const focusableRe = /const\{"?flow-children"?:[a-zA-Z_$]{1,2},"?onActivate"?:[a-zA-Z_$]{1,2},"?onCancel"?:[a-zA-Z_$]{1,2},"?focusClassName"?:[a-zA-Z_$]{1,2},"?focusWithinClassName"?:[a-zA-Z_$]{1,2}/;
    function src(f) {
        try {
            return Function.prototype.toString.call(f);
        }
        catch {
            return "";
        }
    }
    if (!w$1.SP_REACT || !w$1.SP_REACTDOM || !w$1.SP_JSX || !w$1.DFL) {
        let react, reactDom, jsx, focusable;
        const want = /createPortal|useState|\bjsxs\b|focusWithinClassName|__SECRET_INTERNALS|__CLIENT_INTERNALS/;
        for (const ex of webpackExports(want)) {
            if (!react && typeof ex.createElement === "function" && typeof ex.useState === "function" && ex.Component)
                react = ex;
            if (!reactDom && typeof ex.createPortal === "function" && (typeof ex.flushSync === "function" || typeof ex.render === "function"))
                reactDom = ex;
            if (!jsx && typeof ex.jsx === "function" && typeof ex.jsxs === "function" && ex.Fragment)
                jsx = ex;
            if (!focusable && typeof ex === "object") {
                let keys = [];
                try {
                    keys = Object.keys(ex);
                }
                catch { /* ignore */ }
                for (const k of keys) {
                    let v;
                    try {
                        v = ex[k];
                    }
                    catch {
                        continue;
                    }
                    if ((typeof v === "function" && focusableRe.test(src(v))) || (v?.render && focusableRe.test(src(v.render)))) {
                        focusable = v;
                        break;
                    }
                }
            }
            if (react && reactDom && jsx && focusable)
                break;
        }
        if (!react || !reactDom || !jsx || !focusable) {
            throw new Error(`[daisywheel] Steam internals not found: react=${!!react} react-dom=${!!reactDom} jsx=${!!jsx} Focusable=${!!focusable} (${diag}, title=${document.title})`);
        }
        w$1.SP_REACT ?? (w$1.SP_REACT = react);
        w$1.SP_REACTDOM ?? (w$1.SP_REACTDOM = reactDom);
        w$1.SP_JSX ?? (w$1.SP_JSX = jsx);
        const findSP = () => {
            if (document.title === "SP")
                return window;
            const nav = w$1.GamepadNavTree?.m_context?.m_controller || w$1.FocusNavController;
            const ctx = nav?.m_ActiveContext || nav?.m_LastActiveContext;
            const trees = ctx?.m_rgGamepadNavigationTrees ?? [];
            return trees.find((x) => x.m_ID === "GamepadUI_Full_Root" || x.m_ID === "root_1_" || x.m_ID === "GamepadUI_VR_Full_Root")
                ?.Root?.Element?.ownerDocument?.defaultView;
        };
        w$1.DFL ?? (w$1.DFL = { Focusable: focusable, findSP });
    }

    /**
     * css.ts — the original DaisywheelJS stylesheet (daisywheel.min.css, MIT,
     * (c) 2014 Chris Dolphin), copied verbatim, plus the petal layout that the
     * library generated at runtime (port of its SetupFlowerStyles.js).
     */
    const DAISYWHEEL_CSS = "#daisywheel-js {\n  position: fixed;\n  top: 0;\n  right: 0;\n  bottom: 0;\n  left: 0;\n  color: white;\n  z-index: 1000000;\n  opacity: 0;\n  visibility: hidden;\n  font-family: \"Montserrat\", sans-serif;\n  -webkit-transition: opacity 300ms linear;\n  -moz-transition: opacity 300ms linear;\n  -ms-transition: opacity 300ms linear;\n  -o-transition: opacity 300ms linear;\n  transition: opacity 300ms linear;\n  /*  Modal  */\n  /*  Wheel  */\n  /*  Controller Warning  */\n  /*  Input  */\n  /*  Controls UI  */\n  /*  Flower  */\n  /* clearfix rules */\n}\n#daisywheel-js,\n#daisywheel-js * {\n  -webkit-box-sizing: content-box;\n  -moz-box-sizing: content-box;\n  box-sizing: content-box;\n}\n#daisywheel-js #daisywheel-modal-overlay {\n  position: absolute;\n  top: 0;\n  right: 0;\n  bottom: 0;\n  left: 0;\n  background: rgba(29, 48, 62, 0.8);\n}\n#daisywheel-js #daisywheel-modal-overlay:before {\n  position: absolute;\n  top: 0;\n  right: 0;\n  bottom: 0;\n  left: 0;\n  content: ' ';\n  background-color: rgba(0, 0, 0, 0.8);\n  background: -webkit-gradient(linear, left top, left bottom, from(rgba(0, 0, 0, 0.8)), to(transparent));\n  background: -webkit-linear-gradient(top, rgba(0, 0, 0, 0.8), transparent);\n  background: -moz-linear-gradient(top, rgba(0, 0, 0, 0.8), transparent);\n  background: -ms-linear-gradient(top, rgba(0, 0, 0, 0.8), transparent);\n  background: -o-linear-gradient(top, rgba(0, 0, 0, 0.8), transparent);\n}\n#daisywheel-js #daisywheel-modal-container {\n  -webkit-transform: translate(50%);\n  -moz-transform: translate(50%);\n  -ms-transform: translate(50%);\n  -o-transform: translate(50%);\n  transform: translate(50%);\n}\n#daisywheel-js #daisywheel-modal {\n  position: absolute;\n  top: 0;\n  bottom: 0;\n  width: 736px;\n  margin-left: -368px;\n}\n#daisywheel-js #daisywheel {\n  opacity: 0.04;\n  -webkit-transition: opacity 200ms linear;\n  -moz-transition: opacity 200ms linear;\n  -ms-transition: opacity 200ms linear;\n  -o-transition: opacity 200ms linear;\n  transition: opacity 200ms linear;\n}\n#daisywheel-js #daisywheel-controller-warning {\n  position: absolute;\n  width: 100%;\n  margin-top: 63%;\n  z-index: 1;\n  text-align: center;\n  font-size: 52px;\n  text-shadow: 0 0 10px black;\n}\n#daisywheel-js #daisywheel-controller-warning a {\n  color: white;\n}\n#daisywheel-js #daisywheel-input-container {\n  width: 640px;\n  margin: 0 auto;\n  padding-bottom: 30px;\n  padding-top: 35px;\n  -webkit-border-radius: 3px;\n  -moz-border-radius: 3px;\n  border-radius: 3px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n  -webkit-box-sizing: border-box;\n  -moz-box-sizing: border-box;\n  box-sizing: border-box;\n}\n#daisywheel-js #daisywheel-input {\n  display: block;\n  height: 3.4em;\n  width: 360px;\n  margin: 0 auto;\n  padding: 15px;\n  overflow: hidden;\n  resize: none;\n  font-size: 22px;\n  -webkit-border-radius: 3px;\n  -moz-border-radius: 3px;\n  border-radius: 3px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n  -webkit-box-shadow: 0 0 20px 5px rgba(0, 0, 0, 0.5);\n  -moz-box-shadow: 0 0 20px 5px rgba(0, 0, 0, 0.5);\n  box-shadow: 0 0 20px 5px rgba(0, 0, 0, 0.5);\n}\n#daisywheel-js #daisywheel-controls-ui {\n  position: relative;\n  width: 640px;\n  text-align: center;\n  margin: 0 auto;\n  padding-left: 60px;\n  padding-top: 30px;\n  -webkit-border-radius: 3px;\n  -moz-border-radius: 3px;\n  border-radius: 3px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js .control-ui {\n  display: inline-block;\n  padding: 10px 27px;\n  width: 212px;\n  -webkit-box-sizing: border-box;\n  -moz-box-sizing: border-box;\n  box-sizing: border-box;\n}\n#daisywheel-js .control-ui-icon {\n  position: relative;\n  display: block;\n  float: left;\n  width: 40px;\n  height: 40px;\n}\n#daisywheel-js .control-ui-icon:before {\n  position: absolute;\n  top: 0;\n  right: 0;\n  bottom: 0;\n  left: 0;\n  padding: 5px 5px;\n  background: #1d303e;\n  border: 2px solid black;\n  -webkit-box-sizing: border-box;\n  -moz-box-sizing: border-box;\n  box-sizing: border-box;\n}\n#daisywheel-js .control-ui-label {\n  display: block;\n  height: 40px;\n  width: 100px;\n  line-height: 45px;\n  margin-left: 12px;\n  text-overflow: ellipsis;\n  overflow: hidden;\n  float: left;\n  text-align: left;\n  text-shadow: 0 0 5px #000000;\n  font-weight: bold;\n  font-size: 17px;\n}\n#daisywheel-js #daisywheel-left-bumper-ui .control-ui-icon:before {\n  top: 5px;\n  bottom: 2px;\n  content: 'LB';\n  -webkit-border-radius: 15px 2px 2px 2px;\n  -moz-border-radius: 15px 2px 2px 2px;\n  border-radius: 15px 2px 2px 2px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js #daisywheel-right-bumper-ui .control-ui-icon:before {\n  top: 5px;\n  bottom: 2px;\n  content: 'RB';\n  -webkit-border-radius: 15px 2px 2px 2px;\n  -moz-border-radius: 15px 2px 2px 2px;\n  border-radius: 15px 2px 2px 2px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js #daisywheel-left-trigger-ui .control-ui-icon:before {\n  top: 5px;\n  bottom: 2px;\n  content: 'LT';\n  -webkit-border-radius: 2px;\n  -moz-border-radius: 2px;\n  border-radius: 2px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js #daisywheel-right-trigger-ui .control-ui-icon:before {\n  top: 5px;\n  bottom: 2px;\n  content: 'RT';\n  -webkit-border-radius: 2px;\n  -moz-border-radius: 2px;\n  border-radius: 2px;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js #daisywheel-left-analog-ui .control-ui-icon:before {\n  top: 0;\n  bottom: 0;\n  line-height: 21px;\n  content: 'L';\n  -webkit-border-radius: 50%;\n  -moz-border-radius: 50%;\n  border-radius: 50%;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js #daisywheel-flower {\n  position: relative;\n  height: 640px;\n  width: 640px;\n  border: 48px solid #15232d;\n  background: #1d303e;\n  -webkit-border-radius: 50%;\n  -moz-border-radius: 50%;\n  border-radius: 50%;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n  -webkit-box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);\n  -moz-box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);\n  box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);\n}\n#daisywheel-js #daisywheel-flower:before {\n  position: absolute;\n  height: 368px;\n  width: 368px;\n  left: 144px;\n  top: 144px;\n  content: ' ';\n  background-color: #223846;\n  -webkit-border-radius: 50%;\n  -moz-border-radius: 50%;\n  border-radius: 50%;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js .petal-container {\n  position: absolute;\n  height: 160px;\n  width: 160px;\n}\n#daisywheel-js .petal-container.selected {\n  z-index: 1;\n}\n#daisywheel-js .petal-container.selected .petal {\n  background-color: #3A596B;\n  -webkit-transform: scale(1.2);\n  -moz-transform: scale(1.2);\n  -ms-transform: scale(1.2);\n  -o-transform: scale(1.2);\n  transform: scale(1.2);\n}\n#daisywheel-js .petal {\n  background-color: #223846;\n  width: 100%;\n  height: 100%;\n  -webkit-border-radius: 0 50% 50% 50%;\n  -moz-border-radius: 0 50% 50% 50%;\n  border-radius: 0 50% 50% 50%;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n  -webkit-transition: transform 200ms linear;\n  -moz-transition: transform 200ms linear;\n  -ms-transition: transform 200ms linear;\n  -o-transition: transform 200ms linear;\n  transition: transform 200ms linear;\n}\n#daisywheel-js .petal-inner {\n  position: absolute;\n  left: -8px;\n  top: -8px;\n  margin: 16px;\n}\n#daisywheel-js .buttons {\n  height: 144px;\n  width: 144px;\n}\n#daisywheel-js .button {\n  position: absolute;\n  width: 48px;\n  height: 48px;\n  color: white;\n  font-size: 22px;\n  line-height: 48px;\n  font-weight: 500;\n  text-align: center;\n  text-shadow: 0 0 2px #000000;\n  -webkit-border-radius: 50%;\n  -moz-border-radius: 50%;\n  border-radius: 50%;\n  -moz-background-clip: padding;\n  -webkit-background-clip: padding-box;\n  background-clip: padding-box;\n}\n#daisywheel-js .selected .button {\n  -webkit-box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);\n  -moz-box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);\n  box-shadow: 0 0 10px rgba(0, 0, 0, 0.4);\n}\n#daisywheel-js .selected .button.pressed {\n  background: #555;\n}\n#daisywheel-js .button-left {\n  top: 48px;\n  left: 8px;\n}\n#daisywheel-js .selected .button-left {\n  background: #19417F;\n}\n#daisywheel-js .button-top {\n  top: 8px;\n  left: 48px;\n}\n#daisywheel-js .selected .button-top {\n  background: #BD8F1A;\n}\n#daisywheel-js .button-right {\n  top: 48px;\n  left: 88px;\n}\n#daisywheel-js .selected .button-right {\n  background: #A01B10;\n}\n#daisywheel-js .button-bottom {\n  top: 88px;\n  left: 48px;\n}\n#daisywheel-js .selected .button-bottom {\n  background: #5E8D00;\n}\n#daisywheel-js .cf:before,\n#daisywheel-js .cf:after {\n  content: \" \";\n  /* 1 */\n  display: table;\n  /* 2 */\n}\n#daisywheel-js .cf:after {\n  clear: both;\n}\n";
    /** Port of SetupFlowerStyles.js: absolute position + rotation for each petal. */
    function flowerCss(numOfPetals) {
        const radius = 208, petal = 160, w = 640, h = 640;
        const step = (2 * Math.PI) / numOfPetals;
        let angle = 2 * -step; // first petal at the top (north)
        let css = "";
        for (let i = 0; i < numOfPetals; i++) {
            const left = Math.round(w / 2 + radius * Math.cos(angle) - petal / 2);
            const top = Math.round(h / 2 + radius * Math.sin(angle) - petal / 2);
            const rot = (180 * angle) / Math.PI + 135;
            css += `#daisywheel-js .petal-container:nth-of-type(${i + 1}) {top: ${top}px;left: ${left}px;transform: rotate(${rot}deg);} `;
            css += `#daisywheel-js .petal-container:nth-of-type(${i + 1}) .buttons {transform: rotate(${-rot}deg);} `;
            angle += step;
        }
        return css;
    }
    /** Overrides needed inside Steam (the page's own styles leak in otherwise). */
    const STEAM_OVERRIDES = `
#daisywheel-js { font-family: "Montserrat", "Motiva Sans", Arial, sans-serif; }
#daisywheel-js #daisywheel { opacity: 1; }
#daisywheel-js #daisywheel-modal-container { transform: none; }
#daisywheel-js #daisywheel-modal { margin-left: 0; bottom: auto; transform-origin: 0 0; transition: left 250ms ease, top 250ms ease, transform 250ms ease; }
#daisywheel-js #daisywheel { transition: opacity 250ms ease; }
#daisywheel-js #daisywheel-flower-wrap { position: relative; width: 736px; margin: 46px auto 46px; }
#daisywheel-js #daisywheel-shoulders { position: absolute; left: -46px; top: -46px; overflow: visible; pointer-events: none; z-index: 3; }
#daisywheel-js .dw-shoulder { font-size: 22px; font-weight: bold; fill: currentColor; paint-order: stroke; stroke: rgba(0,0,0,0.55); stroke-width: 3px; stroke-linejoin: round; }
#daisywheel-js #daisywheel-words { position: absolute; left: -46px; top: -46px; overflow: visible; pointer-events: none; z-index: 3; }
#daisywheel-js .dw-word { font-size: 19px; font-weight: 600; fill: currentColor; opacity: 0.7; }
#daisywheel-js .dw-word.chosen { opacity: 1; font-weight: 800; font-size: 21px; fill: var(--dw-word-chosen, #ffffff); }
#daisywheel-js .dw-shoulder-chip { font-size: 17px; opacity: 0.75; letter-spacing: 0.08em; }
#daisywheel-js .dw-predict { display: inline-flex; align-items: center; gap: 2px; font-size: 26px; }
#daisywheel-js .dw-predict-typed { opacity: 0.65; }
#daisywheel-js .dw-predict-rest { font-weight: bold; }
#daisywheel-js .dw-predict-key { margin-left: 10px; font-size: 13px; padding: 1px 6px; border: 2px solid currentColor; border-radius: 10px; opacity: 0.8; }
#daisywheel-js #daisywheel-input { color: #222; background: #fff; border: 0; outline: none; font-family: inherit; }
/* Centre circle (stick centred): A space, B exit, X Steam's keyboard, Y emoji */
#daisywheel-js #daisywheel-centre { position: absolute; left: 232px; top: 232px; width: 176px; height: 176px; border-radius: 50%; background-color: #223846; transition: transform 200ms linear; z-index: 2; }
#daisywheel-js #daisywheel-centre.selected { background-color: #3A596B; transform: scale(1.1); }
#daisywheel-js #daisywheel-centre .buttons { position: absolute; left: 16px; top: 16px; width: 144px; height: 144px; }
#daisywheel-js #daisywheel-centre .centre-icon { display: flex; align-items: center; justify-content: center; color: #fff; }
#daisywheel-js #daisywheel-centre .centre-icon svg { width: 26px; height: 26px; }
#daisywheel-js #daisywheel-input-container { padding-top: 8px; padding-bottom: 4px; }
#daisywheel-js #daisywheel-mode-title { height: 34px; line-height: 34px; margin-top: 4px; text-align: center; font-size: 18px; font-weight: bold; text-shadow: 0 0 5px #000; }
#daisywheel-js .petal-icon { position: absolute; left: 40px; top: 40px; width: 64px; height: 64px; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 40px; }
#daisywheel-js .petal-icon svg { width: 56px; height: 56px; fill: currentColor; }
#daisywheel-js .selected .petal-icon { color: #fff; filter: drop-shadow(0 0 6px rgba(0,0,0,0.5)); }
#daisywheel-js.emoji-mode .petal-container .button { font-size: 24px; }
`;

    /**
     * stickMessages.ts — reads stick/d-pad directions by LISTENING to Steam's
     * controller messages (SteamClient.Input.RegisterForControllerInputMessages),
     * the same messages Steam's own menu navigation listens to.
     *
     * This only subscribes; it never changes the controller's mode. (The previous
     * version used Steam's controller "state feed", which puts the controller in
     * its calibration/test mode and blocked all input. That is gone.)
     *
     * Message callback (from sp.js): (controllerIndex, action, pressed, x, y)
     * Action ids (EControllerActionOrigin-style enum in sp.js):
     *   DPAD_UP 4, DPAD_RIGHT 5, DPAD_DOWN 6, DPAD_LEFT 7,
     *   LEFTSTICK_UP 20, LEFTSTICK_DOWN 21, LEFTSTICK_LEFT 22, LEFTSTICK_RIGHT 23
     * Separate up/right/... messages with explicit press AND release, so holding a
     * diagonal reports two directions at once.
     */
    const ACTION_TO_DIR = {
        4: "up", 5: "right", 6: "down", 7: "left",
        20: "up", 21: "down", 22: "left", 23: "right",
    };
    function isAvailable() {
        return typeof window.SteamClient?.Input?.RegisterForControllerInputMessages === "function";
    }
    function subscribeDirections(onChange, onDpad) {
        // The left stick picks petals; the d-pad is reported separately (arrow keys).
        const stick = new Set();
        const handler = (idx, action, pressed, x, y) => {
            const dir = ACTION_TO_DIR[action];
            if (!dir)
                return;
            if (action < 20) {
                onDpad?.(dir, !!pressed);
                return;
            }
            const had = stick.has(dir);
            if (pressed)
                stick.add(dir);
            else
                stick.delete(dir);
            if (had !== !!pressed)
                onChange(new Set(stick));
        };
        let reg = null;
        try {
            reg = window.SteamClient.Input.RegisterForControllerInputMessages(handler);
        }
        catch (e) {
            console.error("[daisywheel] RegisterForControllerInputMessages failed", e);
        }
        return () => { try {
            reg?.unregister?.();
        }
        catch { /* ignore */ } };
    }
    /** Raw action ids of buttons the wheel cares about (same enum as above). */
    const RAW = { A: 0, B: 1, X: 2, Y: 3, LB: 30, RB: 31 };
    /**
     * Subscribe to raw button press/release messages. Used to stop key repeat
     * reliably when a held button is released. Returns an unsubscribe function.
     */
    function subscribeButtons(onButton) {
        let reg = null;
        try {
            reg = window.SteamClient.Input.RegisterForControllerInputMessages((_idx, action, pressed) => { if (action < 4 || action === 8 || action === 30 || action === 31)
                onButton(action, !!pressed); });
        }
        catch { /* ignore */ }
        return () => { try {
            reg?.unregister?.();
        }
        catch { /* ignore */ } };
    }
    /**
     * Right stick (and right trackpad) direction, from Steam's analog controller
     * messages: GAMEPAD_ANALOG_SCROLL (47) and GAMEPAD_ANALOG_RIGHT_KEYBOARD_CURSOR
     * (49), which Steam sends while its keyboard is up. Reports a direction in
     * degrees (0 = up, clockwise), or null once the stick is let go (no movement
     * for a moment). Only listens; Steam's keyboard turns these messages on itself.
     */
    function subscribeRightStick(onDir) {
        let reg = null;
        let timer;
        let last = null;
        // Steam's own 8-way chat wheel turns analog messages on while it's open (and off after).
        try {
            window.SteamClient?.Input?.EnableControllerAnalogInputMessages?.(true);
        }
        catch { /* ignore */ }
        let logged = 0;
        const emit = (d) => { if (d !== last) {
            last = d;
            onDir(d);
        } };
        try {
            reg = window.SteamClient.Input.RegisterForControllerAnalogInputMessages((...args) => {
                // Steam calls this either with (index, action, pressed, x, y) or with an array of messages.
                const msgs = Array.isArray(args[0]) ? args[0] : [{ action: args[1], x: args[3], y: args[4] }];
                for (const m of msgs) {
                    const action = m.action ?? m.eAction ?? m.nA;
                    const x = Number(m.x ?? m.nX ?? 0), y = Number(m.y ?? m.nY ?? 0);
                    if (logged < 20) {
                        logged++;
                        analogLog?.(`analog message: ${JSON.stringify(args).slice(0, 200)}`);
                    }
                    if (action !== 47 && action !== 49)
                        continue;
                    if (Math.hypot(x, y) < 0.0001) {
                        emit(null);
                        continue;
                    }
                    const deg = ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360; // y up = 0 degrees
                    emit(Math.round(deg));
                    clearTimeout(timer);
                    timer = setTimeout(() => emit(null), 220);
                }
            });
        }
        catch (e) {
            console.debug("[daisywheel] analog messages unavailable", e);
        }
        return () => {
            clearTimeout(timer);
            try {
                reg?.unregister?.();
            }
            catch { /* ignore */ }
            try {
                window.SteamClient?.Input?.EnableControllerAnalogInputMessages?.(false);
            }
            catch { /* ignore */ }
        };
    }
    /** Where to note the first analog messages seen (helps find out how Steam reports the right stick). */
    let analogLog = null;

    /**
     * settings.ts — appearance settings shared by the Deck plugin and the PC build.
     * Deck: saved by the plugin backend (main.py). PC: read from
     * daisywheel-settings.json by inject.ps1 and sent in whenever the file changes.
     */

    const FONTS = [
        { key: "steam", label: "Steam (Motiva Sans)", css: '"Motiva Sans", "Montserrat", Arial, sans-serif' },
        { key: "arial", label: "Arial", css: 'Arial, "Liberation Sans", sans-serif' },
        { key: "verdana", label: "Verdana", css: 'Verdana, "DejaVu Sans", sans-serif' },
        { key: "tahoma", label: "Tahoma", css: 'Tahoma, "DejaVu Sans", sans-serif' },
        { key: "trebuchet", label: "Trebuchet", css: '"Trebuchet MS", "DejaVu Sans", sans-serif' },
        { key: "georgia", label: "Georgia (serif)", css: 'Georgia, "DejaVu Serif", serif' },
        { key: "courier", label: "Courier (monospace)", css: '"Courier New", "DejaVu Sans Mono", monospace' },
        { key: "comic", label: "Comic Sans", css: '"Comic Sans MS", "Comic Neue", cursive' },
        { key: "impact", label: "Impact", css: 'Impact, "Anton", sans-serif' },
    ];
    const WORD_SIZE_MIN = 12, WORD_SIZE_MAX = 40;
    /** The font settings in effect for a game (its own, else the general ones). */
    function fontFor(s, appid) {
        const g = appid ? s.perGame[appid] : undefined;
        return { wordSize: g?.wordSize ?? s.wordSize, font: g?.font ?? s.font };
    }
    function fontCss(key) { return (FONTS.find((f) => f.key === key) ?? FONTS[0]).css; }
    const clampSize = (n, d) => (typeof n === "number" && isFinite(n) ? Math.max(WORD_SIZE_MIN, Math.min(WORD_SIZE_MAX, Math.round(n))) : d);
    const fontKey = (f, d) => (FONTS.some((x) => x.key === f) ? f : d);
    const DEFAULT_LOOK = { size: 100, posX: 0, posY: 0, opacity: 100 };
    const DEFAULTS = {
        profile: "match", colours: {},
        active: { ...DEFAULT_LOOK },
        idleEnabled: true, idleAfter: 3,
        idle: { size: 60, posX: 0, posY: 100, opacity: 40 },
        showHints: true,
        desktopFloat: true,
        showPreview: true,
        wordSize: 19,
        font: "steam",
        perGame: {},
    };
    /** Accepts current and older settings (older ones had size/posX/... at the top level). */
    function normalise(s) {
        const src = s && typeof s === "object" ? s : {};
        const legacy = {};
        for (const k of ["size", "posX", "posY", "opacity"])
            if (typeof src[k] === "number")
                legacy[k] = src[k];
        return {
            ...DEFAULTS,
            profile: src.profile ?? DEFAULTS.profile,
            colours: { ...(src.colours ?? {}) },
            active: { ...DEFAULTS.active, ...legacy, ...(src.active ?? {}) },
            idleEnabled: typeof src.idleEnabled === "boolean" ? src.idleEnabled : DEFAULTS.idleEnabled,
            idleAfter: typeof src.idleAfter === "number" ? src.idleAfter : DEFAULTS.idleAfter,
            idle: { ...DEFAULTS.idle, ...(src.idle ?? {}) },
            showHints: typeof src.showHints === "boolean" ? src.showHints : DEFAULTS.showHints,
            desktopFloat: typeof src.desktopFloat === "boolean" ? src.desktopFloat : DEFAULTS.desktopFloat,
            showPreview: typeof src.showPreview === "boolean" ? src.showPreview : DEFAULTS.showPreview,
            wordSize: clampSize(src.wordSize, DEFAULTS.wordSize),
            font: fontKey(src.font, DEFAULTS.font),
            perGame: Object.fromEntries(Object.entries(src.perGame && typeof src.perGame === "object" ? src.perGame : {}).map(([id, g]) => [
                String(id),
                {
                    ...(typeof g?.name === "string" ? { name: g.name } : {}),
                    ...(g?.wordSize !== undefined ? { wordSize: clampSize(g.wordSize, DEFAULTS.wordSize) } : {}),
                    ...(g?.font !== undefined ? { font: fontKey(g.font, DEFAULTS.font) } : {}),
                },
            ])),
        };
    }
    let current = normalise(null);
    const listeners$1 = new Set();
    function getSettings() { return current; }
    /** Replace settings (e.g. loaded from disk) without saving them again. */
    function loadSettings(s) {
        current = normalise(s);
        listeners$1.forEach((l) => l(current));
    }
    function useSettings() {
        const [s, set] = SP_REACT.useState(current);
        SP_REACT.useEffect(() => { listeners$1.add(set); set(current); return () => { listeners$1.delete(set); }; }, []);
        return s;
    }

    function currentGame(windowInstance) {
        const w = window;
        try {
            const app = w.SteamUIStore?.MainRunningApp ?? w.Router?.MainRunningApp;
            if (app?.appid)
                return { appid: String(app.appid), name: String(app.display_name ?? app.appid) };
        }
        catch { /* ignore */ }
        try {
            // The in-game overlay window knows which game it belongs to.
            const id = windowInstance?.params?.browserInfo?.m_unAppID ?? windowInstance?.BrowserInfo?.m_unAppID;
            if (id) {
                const ov = w.appStore?.GetAppOverviewByAppID?.(Number(id));
                return { appid: String(id), name: String(ov?.display_name ?? id) };
            }
        }
        catch { /* ignore */ }
        return null;
    }

    /**
     * diag.ts — describes what is drawn behind/around the wheel, to track down
     * boxes, borders and dimming that come from Steam rather than the wheel.
     */

    function docs() {
        const out = new Set([document]);
        try {
            const sp = DFL.findSP();
            if (sp?.document)
                out.add(sp.document);
        }
        catch { /* ignore */ }
        try {
            window.g_PopupManager?.m_mapPopups?.forEach?.((p) => { const d = p?.m_popup?.document; if (d)
                out.add(d); });
        }
        catch { /* ignore */ }
        return [...out];
    }
    function describe(el) {
        const w = el.ownerDocument.defaultView;
        const cs = w.getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const cls = typeof el.className === "string" ? el.className : "";
        return {
            el: `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${cls ? "." + cls.trim().split(/\s+/).slice(0, 4).join(".") : ""}`,
            rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
            bg: cs.backgroundColor + (cs.backgroundImage !== "none" ? " " + cs.backgroundImage.slice(0, 80) : ""),
            border: cs.borderTopWidth !== "0px" ? `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}` : "",
            shadow: cs.boxShadow !== "none" ? cs.boxShadow.slice(0, 80) : "",
            outline: cs.outlineStyle !== "none" ? `${cs.outlineWidth} ${cs.outlineStyle} ${cs.outlineColor}` : "",
            backdrop: cs.backdropFilter && cs.backdropFilter !== "none" ? cs.backdropFilter : "",
            filter: cs.filter !== "none" ? cs.filter : "",
            opacity: cs.opacity !== "1" ? cs.opacity : "",
        };
    }
    /** Snapshot of every document showing the wheel: ancestors of its anchor and the layers under it. */
    function wheelDiag() {
        const result = [];
        for (const d of docs()) {
            const wheel = d.getElementById("daisywheel-flower");
            if (!wheel)
                continue;
            const w = d.defaultView;
            const entry = {
                title: d.title,
                window: [w.innerWidth, w.innerHeight], outer: [w.outerWidth, w.outerHeight], screen: [w.screenX, w.screenY],
                dpr: w.devicePixelRatio,
            };
            const anchor = d.querySelector("[data-daisywheel-anchor]");
            entry.ancestors = [];
            for (let el = anchor; el && entry.ancestors.length < 25; el = el.parentElement)
                entry.ancestors.push(describe(el));
            const r = wheel.getBoundingClientRect();
            const pts = [
                ["centre", r.left + r.width / 2, r.top + r.height / 2],
                ["outside-left", r.left - 30, r.top + r.height / 2],
                ["outside-top", r.left + r.width / 2, r.top - 60],
                ["corner", r.left + 4, r.top + 4],
                ["window-top-right", w.innerWidth - 12, 12],
                ["window-left-edge", 3, w.innerHeight / 2],
            ];
            entry.layers = {};
            for (const [name, x, y] of pts) {
                try {
                    entry.layers[name] = d.elementsFromPoint(x, y).slice(0, 14).map(describe);
                }
                catch (e) {
                    entry.layers[name] = String(e);
                }
            }
            // Anything else visible in this window that isn't the wheel (boxes, borders, close buttons).
            entry.visible = [];
            const root = d.getElementById("daisywheel-js");
            for (const el of Array.from(d.body.querySelectorAll("*"))) {
                if (entry.visible.length >= 40)
                    break;
                if (root?.contains(el))
                    continue;
                const rr = el.getBoundingClientRect();
                if (rr.width < 1 || rr.height < 1)
                    continue;
                const x = describe(el);
                const txt = el.children.length === 0 ? (el.textContent || "").trim().slice(0, 20) : "";
                const isSvg = el.tagName.toLowerCase() === "svg";
                if ((x.bg !== "rgba(0, 0, 0, 0)") || x.border || x.shadow || x.outline || x.backdrop || txt || isSvg)
                    entry.visible.push({ ...x, txt, svg: isSvg });
            }
            result.push(entry);
        }
        if (!result.length)
            return "wheel not open";
        return { game: currentGame(), windows: result };
    }

    /**
     * floatWindow.ts — outside Big Picture, Steam + X shows its keyboard in a small
     * separate window that Windows draws with a tinted box, border and ×, which a
     * page can't remove. Instead we open our own see-through, always-on-top,
     * unfocusable window (the same kind Steam uses for its notifications) and draw
     * the wheel there, and move Steam's keyboard window off the screen. Steam's
     * keyboard window stays open (it still owns the text field and the controller
     * input); it just isn't visible.
     */
    // Steam popup creation flags (EPopupCreationFlags in Steam's own code).
    const F = {
        NoTaskbarIcon: 8, Composited: 256, NotFocusable: 512, AlwaysOnTop: 8192,
        NoWindowShadow: 16384, IgnoreSavedSize: 131072, NoRoundedCorners: 262144,
        TransparentParentWindow: 4194304, ForceBrowserVisible: 16777216,
    };
    const FLAGS = F.NoTaskbarIcon | F.Composited | F.NotFocusable | F.AlwaysOnTop | F.NoWindowShadow
        | F.IgnoreSavedSize | F.NoRoundedCorners | F.TransparentParentWindow | F.ForceBrowserVisible;
    /** Opens the see-through window (or returns null if Steam/CEF won't). */
    function openFloat(owner, r) {
        try {
            const url = `about:blank?createflags=${FLAGS}`;
            const feats = `width=${r.width},height=${r.height},left=${r.left},top=${r.top},resizeable,status=0,toolbar=0,menubar=0,location=0`;
            const w = owner.open(url, "DaisywheelFloat", feats);
            if (!w)
                return null;
            const d = w.document;
            d.open();
            d.write('<!DOCTYPE html><html style="background:transparent"><head><title>Daisywheel</title></head><body style="margin:0;background:transparent;overflow:hidden"></body></html>');
            d.close();
            return w;
        }
        catch (e) {
            console.debug("[daisywheel] couldn't open the floating window", e);
            return null;
        }
    }
    function moveWindow(win, r) {
        const sw = win?.SteamClient?.Window;
        try {
            if (sw?.ResizeTo && sw?.MoveTo) {
                sw.ResizeTo(r.width, r.height, true);
                sw.MoveTo(r.left, r.top, true);
                return;
            }
        }
        catch { /* fall through */ }
        try {
            win.resizeTo(r.width, r.height);
            win.moveTo(r.left, r.top);
        }
        catch { /* ignore */ }
    }
    /** Moves Steam's keyboard window off every screen. */
    function hideOffscreen(win) {
        try {
            win?.SteamClient?.Window?.MoveTo?.(-32000, -32000, true);
        }
        catch { /* ignore */ }
    }

    const CLASSIC = {
        ring: "#15232d", flower: "#1d303e", inner: "#223846", petal: "#223846", selected: "#3a596b",
        centre: "#223846", centreSel: "#3a596b", text: "#ffffff", pressed: "#555555", chip: "#1d303e",
        x: "#19417f", y: "#bd8f1a", b: "#a01b10", a: "#5e8d00",
    };
    function parse(c) {
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (m) {
            const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
            return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
        }
        const h = c.match(/^#([0-9a-f]{6})$/i);
        if (h) {
            const n = parseInt(h[1], 16);
            return [n >> 16, (n >> 8) & 255, n & 255, 1];
        }
        return null;
    }
    const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
    function mix(a, b, t) {
        const x = parse(a), y = parse(b);
        if (!x || !y)
            return a;
        return hex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t, 1]);
    }
    const solid = (c) => { const p = c ? parse(c) : null; return p && p[3] > 0.05 ? hex(p) : null; };
    /** A CSS colour blended over `under` (for semi-transparent colours), as hex. */
    function over(c, under) {
        const x = parse(c), u = parse(under);
        if (!x || x[3] < 0.05)
            return null;
        if (!u || x[3] >= 0.99)
            return hex(x);
        const t = x[3];
        return hex([u[0] + (x[0] - u[0]) * t, u[1] + (x[1] - u[1]) * t, u[2] + (x[2] - u[2]) * t, 1]);
    }
    function cssVar(doc, name) {
        try {
            return doc.defaultView.getComputedStyle(doc.documentElement).getPropertyValue(name).trim() || null;
        }
        catch {
            return null;
        }
    }
    /** Background colour actually showing at a point of the page (walks up to the first solid one). */
    function backgroundAt(doc, x, y) {
        const win = doc.defaultView;
        let el = doc.elementFromPoint(x, y);
        for (; el; el = el.parentElement) {
            if (el.id === "daisywheel-js" || el.closest?.("#daisywheel-js"))
                continue;
            const c = parse(win.getComputedStyle(el).backgroundColor);
            if (c && c[3] > 0.5)
                return hex(c);
        }
        return null;
    }
    /**
     * Colours of the Steam UI as it is currently themed (including CSS Loader
     * themes), read from the main Steam window: the page background and text
     * colour actually showing, plus Steam's gamepad-UI colour variables where
     * they exist. Keyboard skins are deliberately not used.
     */
    function measureSteamTheme(fallbackDoc) {
        let doc = null;
        try {
            doc = window.DFL?.findSP?.()?.document;
        }
        catch { /* ignore */ }
        doc = doc ?? fallbackDoc;
        if (!doc?.defaultView)
            return null;
        const win = doc.defaultView;
        const out = {};
        // Page background: sample a few points away from the centre (where the wheel is).
        const w = win.innerWidth, h = win.innerHeight;
        const samples = [[0.06, 0.5], [0.94, 0.5], [0.5, 0.95], [0.06, 0.95]]
            .map(([fx, fy]) => { try {
            return backgroundAt(doc, w * fx, h * fy);
        }
        catch {
            return null;
        } })
            .filter((c) => !!c);
        let bg = samples[0] ?? null;
        if (!bg) {
            try {
                bg = solid(win.getComputedStyle(doc.body).backgroundColor);
            }
            catch { /* ignore */ }
        }
        const varBg = cssVar(doc, "--gpBackground-DarkMedium");
        if (bg) {
            const petal = (varBg && over(varBg, bg)) || mix(bg, "#ffffff", 0.08);
            const sel = mix(petal, "#ffffff", 0.2);
            Object.assign(out, {
                ring: mix(bg, "#000000", 0.35), flower: bg, chip: bg,
                petal, inner: petal, centre: petal, selected: sel, centreSel: sel, pressed: mix(sel, "#000000", 0.35),
            });
        }
        try {
            const t = solid(win.getComputedStyle(doc.body).color);
            if (t)
                out.text = t;
        }
        catch { /* ignore */ }
        // Steam's controller-button colours, if the UI defines them.
        const blue = cssVar(doc, "--gpColor-Blue"), yellow = cssVar(doc, "--gpColor-Yellow");
        const red = cssVar(doc, "--gpColor-Red"), green = cssVar(doc, "--gpColor-Green");
        if (blue && solid(blue))
            out.x = solid(blue);
        if (yellow && solid(yellow))
            out.y = solid(yellow);
        if (red && solid(red))
            out.b = solid(red);
        if (green && solid(green))
            out.a = solid(green);
        return Object.keys(out).length ? out : null;
    }
    function paletteFor(s, measured) {
        if (s.profile === "classic")
            return CLASSIC;
        const base = { ...CLASSIC, ...(measured ?? {}) };
        if (s.profile === "custom") {
            const c = s.colours;
            const out = { ...base, ...Object.fromEntries(Object.entries(c).filter(([, v]) => !!v)) };
            if (c.petal) {
                out.inner = c.petal;
                out.centre = c.petal;
            }
            if (c.selected) {
                out.centreSel = c.selected;
                out.pressed = mix(c.selected, "#000000", 0.35);
            }
            if (c.flower)
                out.chip = c.flower;
            return out;
        }
        return base;
    }
    /** CSS that applies a palette (loaded after the original stylesheet). */
    function paletteCss(p) {
        return `
#daisywheel-js { color: ${p.text}; --dw-word-chosen: ${p.y}; }
#daisywheel-js #daisywheel-modal-overlay { background: transparent; }
#daisywheel-js #daisywheel-modal-overlay:before { display: none; }
#daisywheel-js #daisywheel-flower { border-color: ${p.ring}; background: ${p.flower}; }
#daisywheel-js #daisywheel-flower:before { background-color: ${p.inner}; }
#daisywheel-js .petal { background-color: ${p.petal}; }
#daisywheel-js .petal-container.selected .petal { background-color: ${p.selected}; }
#daisywheel-js #daisywheel-centre { background-color: ${p.centre}; }
#daisywheel-js #daisywheel-centre.selected { background-color: ${p.centreSel}; }
#daisywheel-js .button, #daisywheel-js .petal-icon, #daisywheel-js #daisywheel-centre .centre-icon { color: ${p.text}; }
#daisywheel-js .selected .button-left { background: ${p.x}; }
#daisywheel-js .selected .button-top { background: ${p.y}; }
#daisywheel-js .selected .button-right { background: ${p.b}; }
#daisywheel-js .selected .button-bottom { background: ${p.a}; }
#daisywheel-js .selected .button.pressed { background: ${p.pressed}; }
#daisywheel-js .control-ui-icon:before { background: ${p.chip}; color: ${p.text}; }
`;
    }

    /**
     * words.ts — the 10,000 most common English words, most common first, used
     * for word prediction. From the "most-common-words-by-language" npm package
     * (MIT), whose English list is first20hours/google-10000-english (word
     * frequencies from Google's web n-gram data). Check its terms before
     * redistributing the plugin.
     */
    const WORDS = 'the of and to a in for is on that by this with i you it not or be are from at as your all have new more an was we will home can us about if page my has search free but our one other do no information time they site he up may what which their news out use any there see only so his when contact here business who web also now help get pm view online first am been would how were me services some these click its like service than find price date back top people had list name just over state year day into email two health world re next used go work last most products music buy data make them should product system post her city add policy number such please available copyright support message after best software then jan good video well where info rights public books high school through each links she review years order very privacy book items company read group sex need many user said de does set under general research university january mail full map reviews program life know games way days management part could great united hotel real item international center ebay must store travel comments made development report off member details line terms before hotels did send right type because local those using results office education national car design take posted internet address community within states area want phone dvd shipping reserved subject between forum family long based code show even black check special prices website index being women much sign file link open today technology south case project same pages uk version section own found sports house related security both county american photo game members power while care network down computer systems three total place end following download him without per access think north resources current posts big media law control water history pictures size art personal since including guide shop directory board location change white text small rating rate government children during usa return students shopping account times sites level digital profile previous form events love old john main call hours image department title description non insurance another why shall property class cd still money quality every listing content country private little visit save tools low reply customer december compare movies include college value article york man card jobs provide food source author different press learn sale around print course job canada process teen room stock training too credit point join science men categories advanced west sales look english left team estate box conditions select windows photos gay thread week category note live large gallery table register however june october november market library really action start series model features air industry plan human provided tv yes required second hot accessories cost movie forums march la september better say questions july yahoo going medical test friend come dec server pc study application cart staff articles san feedback again play looking issues april never users complete street topic comment financial things working against standard tax person below mobile less got blog party payment equipment login student let programs offers legal above recent park stores side act problem red give memory performance social august quote language story sell options experience rates create key body young america important field few east paper single ii age activities club example girls additional password latest something road gift question changes night ca hard texas oct pay four poker status browse issue range building seller court february always result audio light write war nov offer blue groups al easy given files event release analysis request fax china making picture needs possible might professional yet month major star areas future space committee hand sun cards problems london washington meeting rss become interest id child keep enter california porn share similar garden schools million added reference companies listed baby learning energy run delivery net popular term film stories put computers journal reports co try welcome central images president notice god original head radio until cell color self council away includes track australia discussion archive once others entertainment agreement format least society months log safety friends sure faq trade edition cars messages marketing tell further updated association able having provides david fun already green studies close common drive specific several gold feb living sep collection called short arts lot ask display limited powered solutions means director daily beach past natural whether due et electronics five upon period planning database says official weather mar land average done technical window france pro region island record direct microsoft conference environment records st district calendar costs style url front statement update parts aug ever downloads early miles sound resource present applications either ago document word works material bill apr written talk federal hosting rules final adult tickets thing centre requirements via cheap nude kids finance true minutes else mark third rock gifts europe reading topics bad individual tips plus auto cover usually edit together videos percent fast function fact unit getting global tech meet far economic en player projects lyrics often subscribe submit germany amount watch included feel though bank risk thanks everything deals various words linux jul production commercial james weight town heart advertising received choose treatment newsletter archives points knowledge magazine error camera jun girl currently construction toys registered clear golf receive domain methods chapter makes protection policies loan wide beauty manager india position taken sort listings models michael known half cases step engineering florida simple quick none wireless license paul friday lake whole annual published later basic sony shows corporate google church method purchase customers active response practice hardware figure materials fire holiday chat enough designed along among death writing speed html countries loss face brand discount higher effects created remember standards oil bit yellow political increase advertise kingdom base near environmental thought stuff french storage oh japan doing loans shoes entry stay nature orders availability africa summary turn mean growth notes agency king monday european activity copy although drug pics western income force cash employment overall bay river commission ad package contents seen players engine port album regional stop supplies started administration bar institute views plans double dog build screen exchange types soon sponsored lines electronic continue across benefits needed season apply someone held ny anything printer condition effective believe organization effect asked eur mind sunday selection casino pdf lost tour menu volume cross anyone mortgage hope silver corporation wish inside solution mature role rather weeks addition came supply nothing certain usr executive running lower necessary union jewelry according dc clothing mon com particular fine names robert homepage hour gas skills six bush islands advice career military rental decision leave british teens pre huge sat woman facilities zip bid kind sellers middle move cable opportunities taking values division coming tuesday object lesbian appropriate machine logo length actually nice score statistics client ok returns capital follow sample investment sent shown saturday christmas england culture band flash ms lead george choice went starting registration fri thursday courses consumer hi airport foreign artist outside furniture levels channel letter mode phones ideas wednesday structure fund summer allow degree contract button releases wed homes super male matter custom virginia almost took located multiple asian distribution editor inn industrial cause potential song cnet ltd los hp focus late fall featured idea rooms female responsible inc communications win associated thomas primary cancer numbers reason tool browser spring foundation answer voice eg friendly schedule documents communication purpose feature bed comes police everyone independent ip approach cameras brown physical operating hill maps medicine deal hold ratings chicago forms glass happy tue smith wanted developed thank safe unique survey prior telephone sport ready feed animal sources mexico population pa regular secure navigation operations therefore ass simply evidence station christian round paypal favorite understand option master valley recently probably thu rentals sea built publications blood cut worldwide improve connection publisher hall larger anti networks earth parents nokia impact transfer introduction kitchen strong tel carolina wedding properties hospital ground overview ship accommodation owners disease tx excellent paid italy perfect hair opportunity kit classic basis command cities william express anal award distance tree peter assessment ensure thus wall ie involved el extra especially interface pussy partners budget rated guides success maximum ma operation existing quite selected boy amazon patients restaurants beautiful warning wine locations horse vote forward flowers stars significant lists technologies owner retail animals useful directly manufacturer ways est son providing rule mac housing takes iii gmt bring catalog searches max trying mother authority considered told xml traffic programme joined input strategy feet agent valid bin modern senior ireland sexy teaching door grand testing trial charge units instead canadian cool normal wrote enterprise ships entire educational md leading metal positive fl fitness chinese opinion mb asia football abstract uses output funds mr greater likely develop employees artists alternative processing responsibility resolution java guest seems publication pass relations trust van contains session multi photography republic fees components vacation century academic assistance completed skin graphics indian prev ads mary il expected ring grade dating pacific mountain organizations pop filter mailing vehicle longer consider int northern behind panel floor german buying match proposed default require iraq boys outdoor deep morning otherwise allows rest protein plant reported hit transportation mm pool mini politics partner disclaimer authors boards faculty parties fish membership mission eye string sense modified pack released stage internal goods recommended born unless richard detailed japanese race approved background target except character usb maintenance ability maybe functions ed moving brands places php pretty trademarks phentermine spain southern yourself etc winter rape battery youth pressure submitted boston incest debt keywords medium television interested core break purposes throughout sets dance wood msn itself defined papers playing awards fee studio reader virtual device established answers rent las remote dark programming external apple le regarding instructions min offered theory enjoy remove aid surface minimum visual host variety teachers isbn martin manual block subjects agents increased repair fair civil steel understanding songs fixed wrong beginning hands associates finally az updates desktop classes paris ohio gets sector capacity requires jersey un fat fully father electric saw instruments quotes officer driver businesses dead respect unknown specified restaurant mike trip pst worth mi procedures poor teacher xxx eyes relationship workers farm fucking georgia peace traditional campus tom showing creative coast benefit progress funding devices lord grant sub agree fiction hear sometimes watches careers beyond goes families led museum themselves fan transport interesting blogs wife evaluation accepted former implementation ten hits zone complex th cat galleries references die presented jack flat flow agencies literature respective parent spanish michigan columbia setting dr scale stand economy highest helpful monthly critical frame musical definition secretary angeles networking path australian employee chief gives kb bottom magazines packages detail francisco laws changed pet heard begin individuals colorado royal clean switch russian largest african guy titles relevant guidelines justice connect bible dev cup basket applied weekly vol installation described demand pp suite vegas na square chris attention advance skip diet army auction gear lee os difference allowed correct charles nation selling lots piece sheet firm seven older illinois regulations elements species jump cells module resort facility random pricing dvds certificate minister motion looks fashion directions visitors documentation monitor trading forest calls whose coverage couple giving chance vision ball ending clients actions listen discuss accept automotive naked goal successful sold wind communities clinical situation sciences markets lowest highly publishing appear emergency developing lives currency leather determine milf temperature palm announcements patient actual historical stone bob commerce ringtones perhaps persons difficult scientific satellite fit tests village accounts amateur ex met pain xbox particularly factors coffee www settings cum buyer cultural steve easily oral ford poster edge functional root au fi closed holidays ice pink zealand balance monitoring graduate replies shot nc architecture initial label thinking scott llc sec recommend canon hardcore league waste minute bus provider optional dictionary cold accounting manufacturing sections chair fishing effort phase fields bag fantasy po letters motor va professor context install shirt apparel generally continued foot mass crime count breast techniques ibm rd johnson sc quickly dollars websites religion claim driving permission surgery patch heat wild measures generation kansas miss chemical doctor task reduce brought himself nor component enable exercise bug santa mid guarantee leader diamond israel se processes soft servers alone meetings seconds jones arizona keyword interests flight congress fuel username walk fuck produced italian paperback classifieds wait supported pocket saint rose freedom argument competition creating jim drugs joint premium providers fresh characters attorney upgrade di factor growing thousands km stream apartments pick hearing eastern auctions therapy entries dates generated signed upper administrative serious prime samsung limit began louis steps errors shops bondage del efforts informed ga ac thoughts creek ft worked quantity urban practices sorted reporting essential myself tours platform load affiliate labor immediately admin nursing defense machines designated tags heavy covered recovery joe guys integrated configuration cock merchant comprehensive expert universal protect drop solid cds presentation languages became orange compliance vehicles prevent theme rich im campaign marine improvement vs guitar finding pennsylvania examples ipod saying spirit ar claims porno challenge motorola acceptance strategies mo seem affairs touch intended towards sa goals hire election suggest branch charges serve affiliates reasons magic mount smart talking gave ones latin multimedia xp tits avoid certified manage corner rank computing oregon element birth virus abuse interactive requests separate quarter procedure leadership tables define racing religious facts breakfast kong column plants faith chain developer identify avenue missing died approximately domestic sitemap recommendations moved houston reach comparison mental viewed moment extended sequence inch attack sorry centers opening damage lab reserve recipes cvs gamma plastic produce snow placed truth counter failure follows eu weekend dollar camp ontario automatically des minnesota films bridge native fill williams movement printing baseball owned approval draft chart played contacts cc jesus readers clubs lcd wa jackson equal adventure matching offering shirts profit leaders posters institutions assistant variable ave dj advertisement expect parking headlines yesterday compared determined wholesale workshop russia gone codes kinds extension seattle statements golden completely teams fort cm wi lighting senate forces funny brother gene turned portable tried electrical applicable disc returned pattern ct hentai boat named theatre laser earlier manufacturers sponsor classical icon warranty dedicated indiana direction harry basketball objects ends delete evening assembly nuclear taxes mouse signal criminal issued brain sexual wisconsin powerful dream obtained false da cast flower felt personnel passed supplied identified falls pic soul aids opinions promote stated stats hawaii professionals appears carry flag decided nj covers hr em advantage hello designs maintain tourism priority newsletters adults clips savings iv graphic atom payments rw estimated binding brief ended winning eight anonymous iron straight script served wants miscellaneous prepared void dining alert integration atlanta dakota tag interview mix framework disk installed queen vhs credits clearly fix handle sweet desk criteria pubmed dave massachusetts diego hong vice associate ne truck behavior enlarge ray frequently revenue measure changing votes du duty looked discussions bear gain festival laboratory ocean flights experts signs lack depth iowa whatever logged laptop vintage train exactly dry explore maryland spa concept nearly eligible checkout reality forgot handling origin knew gaming feeds billion destination scotland faster intelligence dallas bought con ups nations route followed specifications broken tripadvisor frank alaska zoom blow battle residential anime speak decisions industries protocol query clip partnership editorial nt expression es equity provisions speech wire principles suggestions rural shared sounds replacement tape strategic judge spam economics acid bytes cent forced compatible fight apartment height null zero speaker filed gb netherlands obtain bc consulting recreation offices designer remain managed pr failed marriage roll korea banks fr participants secret bath aa kelly leads negative austin favorites toronto theater springs missouri andrew var perform healthy translation estimates font assets injury mt joseph ministry drivers lawyer figures married protected proposal sharing philadelphia portal waiting birthday beta fail gratis banking officials brian toward won slightly assist conduct contained lingerie shemale legislation calling parameters jazz serving bags profiles miami comics matters houses doc postal relationships tennessee wear controls breaking combined ultimate wales representative frequency introduced minor finish departments residents noted displayed mom reduced physics rare spent performed extreme samples davis daniel bars reviewed row oz forecast removed helps singles administrator cycle amounts contain accuracy dual rise usd sleep mg bird pharmacy brazil creation static scene hunter addresses lady crystal famous writer chairman violence fans oklahoma speakers drink academy dynamic gender eat permanent agriculture dell cleaning constitutes portfolio practical delivered collectibles infrastructure exclusive seat concerns colour vendor originally intel utilities philosophy regulation officers reduction aim bids referred supports nutrition recording regions junior toll les cape ann rings meaning tip secondary wonderful mine ladies henry ticket announced guess agreed prevention whom ski soccer math import posting presence instant mentioned automatic healthcare viewing maintained ch increasing majority connected christ dan dogs sd directors aspects austria ahead moon participation scheme utility preview fly manner matrix containing combination devel amendment despite strength guaranteed turkey libraries proper distributed degrees singapore enterprises delta fear seeking inches phoenix rs convention shares principal daughter standing voyeur comfort colors wars cisco ordering kept alpha appeal cruise bonus certification previously hey bookmark buildings specials beat disney household batteries adobe smoking bbc becomes drives arms alabama tea improved trees avg achieve positions dress subscription dealer contemporary sky utah nearby rom carried happen exposure panasonic hide permalink signature gambling refer miller provision outdoors clothes caused luxury babes frames viagra certainly indeed newspaper toy circuit layer printed slow removal easier src liability trademark hip printers faqs nine adding kentucky mostly eric spot taylor trackback prints spend factory interior revised grow americans optical promotion relative amazing clock dot hiv identity suites conversion feeling hidden reasonable victoria serial relief revision broadband influence ratio pda importance rain onto dsl planet webmaster copies recipe zum permit seeing proof dna diff tennis bass prescription bedroom empty instance hole pets ride licensed orlando specifically tim bureau maine sql represent conservation pair ideal specs recorded don pieces finished parks dinner lawyers sydney stress cream ss runs trends yeah discover sexo ap patterns boxes louisiana hills javascript fourth nm advisor mn marketplace nd evil aware wilson shape evolution irish certificates objectives stations suggested gps op remains acc greatest firms concerned euro operator structures generic encyclopedia usage cap ink charts continuing mixed census interracial peak tn competitive exist wheel transit dick suppliers salt compact poetry lights tracking angel bell keeping preparation attempt receiving matches accordance width noise engines forget array discussed accurate stephen elizabeth climate reservations pin playstation alcohol greek instruction managing annotation sister raw differences walking explain smaller newest establish gnu happened expressed jeff extent sharp lesbians ben lane paragraph kill mathematics aol compensation ce export managers aircraft modules sweden conflict conducted versions employer occur percentage knows mississippi describe concern backup requested citizens connecticut heritage personals immediate holding trouble spread coach kevin agricultural expand supporting audience assigned jordan collections ages participate plug specialist cook affect virgin experienced investigation raised hat institution directed dealers searching sporting helping perl affected lib bike totally plate expenses indicate blonde ab proceedings favourite transmission anderson utc characteristics der lose organic seek experiences albums cheats extremely verzeichnis contracts guests hosted diseases concerning developers equivalent chemistry tony neighborhood nevada kits thailand variables agenda anyway continues tracks advisory cam curriculum logic template prince circle soil grants anywhere psychology responses atlantic wet circumstances edward investor identification ram leaving wildlife appliances matt elementary cooking speaking sponsors fox unlimited respond sizes plain exit entered iran arm keys launch wave checking costa belgium printable holy acts guidance mesh trail enforcement symbol crafts highway buddy hardcover observed dean setup poll booking glossary fiscal celebrity styles denver unix filled bond channels ericsson appendix notify blues chocolate pub portion scope hampshire supplier cables cotton bluetooth controlled requirement authorities biology dental killed border ancient debate representatives starts pregnancy causes arkansas biography leisure attractions learned transactions notebook explorer historic attached opened tm husband disabled authorized crazy upcoming britain concert retirement scores financing efficiency sp comedy adopted efficient weblog linear commitment specialty bears jean hop carrier edited constant visa mouth jewish meter linked portland interviews concepts nh gun reflect pure deliver wonder hell lessons fruit begins qualified reform lens alerts treated discovery draw mysql classified relating assume confidence alliance fm confirm warm neither lewis howard offline leaves engineer lifestyle consistent replace clearance connections inventory converter suck organisation babe checks reached becoming blowjob safari objective indicated sugar crew legs sam stick securities allen pdt relation enabled genre slide montana volunteer tested rear democratic enhance switzerland exact bound parameter adapter processor node formal dimensions contribute lock hockey storm micro colleges laptops mile showed challenges editors mens threads bowl supreme brothers recognition presents ref tank submission dolls estimate encourage navy kid regulatory inspection consumers cancel limits territory transaction manchester weapons paint delay pilot outlet contributions continuous db czech resulting cambridge initiative novel pan execution disability increases ultra winner idaho contractor ph episode examination potter dish plays bulletin ia pt indicates modify oxford adam truly epinions painting committed extensive affordable universe candidate databases patent slot psp outstanding ha eating perspective planned watching lodge messenger mirror tournament consideration ds discounts sterling sessions kernel boobs stocks buyers journals gray catalogue ea jennifer antonio charged broad taiwan und chosen demo greece lg swiss sarah clark labour hate terminal publishers nights behalf caribbean liquid rice nebraska loop salary reservation foods gourmet guard properly orleans saving nfl remaining empire resume twenty newly raise prepare avatar gary depending illegal expansion vary hundreds rome arab lincoln helped premier tomorrow purchased milk decide consent drama visiting performing downtown keyboard contest collected nw bands boot suitable ff absolutely millions lunch dildo audit push chamber guinea findings muscle featuring iso implement clicking scheduled polls typical tower yours sum misc calculator significantly chicken temporary attend shower alan sending jason tonight dear sufficient holdem shell province catholic oak vat awareness vancouver governor beer seemed contribution measurement swimming spyware formula constitution packaging solar jose catch jane pakistan ps reliable consultation northwest sir doubt earn finder unable periods classroom tasks democracy attacks kim wallpaper merchandise const resistance doors symptoms resorts biggest memorial visitor twin forth insert baltimore gateway ky dont alumni drawing candidates charlotte ordered biological fighting transition happens preferences spy romance instrument bruce split themes powers heaven br bits pregnant twice classification focused egypt physician hollywood bargain wikipedia cellular norway vermont asking blocks normally lo spiritual hunting diabetes suit ml shift chip res sit bodies photographs cutting wow simon writers marks flexible loved favourites mapping numerous relatively birds satisfaction represents char indexed pittsburgh superior preferred saved paying cartoon shots intellectual moore granted choices carbon spending comfortable magnetic interaction listening effectively registry crisis outlook massive denmark employed bright treat header cs poverty formed piano echo que grid sheets patrick experimental puerto revolution consolidation displays plasma allowing earnings voip mystery landscape dependent mechanical journey delaware bidding consultants risks banner applicant charter fig barbara cooperation counties acquisition ports implemented sf directories recognized dreams blogger notification kg licensing stands teach occurred textbooks rapid pull hairy diversity cleveland ut reverse deposit seminar investments latina nasa wheels sexcam specify accessibility dutch sensitive templates formats tab depends boots holds router concrete si editing poland folder womens css completion upload pulse universities technique contractors milfhunter voting courts notices subscriptions calculate mc detroit alexander broadcast converted metro toshiba anniversary improvements strip specification pearl accident nick accessible accessory resident plot qty possibly airline typically representation regard pump exists arrangements smooth conferences uniprotkb beastiality strike consumption birmingham flashing lp narrow afternoon threat surveys sitting putting consultant controller ownership committees penis legislative researchers vietnam trailer anne castle gardens missed malaysia unsubscribe antique labels willing bio molecular upskirt acting heads stored exam logos residence attorneys milfs antiques density hundred ryan operators strange sustainable philippines statistical beds breasts mention innovation pcs employers grey parallel honda amended operate bills bold bathroom stable opera definitions von doctors lesson cinema asset ag scan elections drinking blowjobs reaction blank enhanced entitled severe generate stainless newspapers hospitals vi deluxe humor aged monitors exception lived duration bulk successfully indonesia pursuant sci fabric edt visits primarily tight domains capabilities pmid contrast recommendation flying recruitment sin berlin cute organized ba para siemens adoption improving cr expensive meant capture pounds buffalo organisations plane pg explained seed programmes desire expertise mechanism camping ee jewellery meets welfare peer caught eventually marked driven measured medline bottle agreements considering innovative marshall massage rubber conclusion closing tampa thousand meat legend grace susan ing ks adams python monster alex bang villa bone columns disorders bugs collaboration hamilton detection ftp cookies inner formation tutorial med engineers entity cruises gate holder proposals moderator sw tutorials settlement portugal lawrence roman duties valuable erotic tone collectables ethics forever dragon busy captain fantastic imagine brings heating leg neck hd wing governments purchasing scripts abc stereo appointed taste dealing commit tiny operational rail airlines liberal livecam jay trips gap sides tube turns corresponding descriptions cache belt jacket determination animation oracle er matthew lease productions aviation hobbies proud excess disaster console commands jr telecommunications instructor giant achieved injuries shipped bestiality seats approaches biz alarm voltage anthony nintendo usual loading stamps appeared franklin angle rob vinyl highlights mining designers melbourne ongoing worst imaging betting scientists liberty wyoming blackjack argentina era convert possibility analyst commissioner dangerous garage exciting reliability thongs gcc unfortunately respectively volunteers attachment ringtone finland morgan derived pleasure honor asp oriented eagle desktops pants columbus nurse prayer appointment workshops hurricane quiet luck postage producer represented mortgages dial responsibilities cheese comic carefully jet productivity investors crown par underground diagnosis maker crack principle picks vacations gang semester calculated cumshot fetish applies casinos appearance smoke apache filters incorporated nv craft cake notebooks apart fellow blind lounge mad algorithm semi coins andy gross strongly cafe valentine hilton ken proteins horror su exp familiar capable douglas debian till involving pen investing christopher admission epson shoe elected carrying victory sand madison terrorism joy editions cpu mainly ethnic ran parliament actor finds seal situations fifth allocated citizen vertical corrections structural municipal describes prize sr occurs jon absolute disabilities consists anytime substance prohibited addressed lies pipe soldiers nr guardian lecture simulation layout initiatives ill concentration classics lbs lay interpretation horses lol dirty deck wayne donate taught bankruptcy mp worker optimization alive temple substances prove discovered wings breaks genetic restrictions participating waters promise thin exhibition prefer ridge cabinet modem harris mph bringing sick dose evaluate tiffany tropical collect bet composition toyota streets nationwide vector definitely shaved turning buffer purple existence commentary larry limousines developments def immigration destinations lets mutual pipeline necessarily syntax li attribute prison skill chairs nl everyday apparently surrounding mountains moves popularity inquiry ethernet checked exhibit throw trend sierra visible cats desert postposted ya oldest rhode nba busty coordinator obviously mercury steven handbook greg navigate worse summit victims epa spaces fundamental burning escape coupons somewhat receiver substantial tr progressive cialis bb boats glance scottish championship arcade richmond sacramento impossible ron russell tells obvious fiber depression graph covering platinum judgment bedrooms talks filing foster modeling passing awarded testimonials trials tissue nz memorabilia clinton masters bonds cartridge alberta explanation folk org commons cincinnati subsection fraud electricity permitted spectrum arrival okay pottery emphasis roger aspect workplace awesome mexican confirmed counts priced wallpapers hist crash lift desired inter closer assumes heights shadow riding infection firefox lisa expense grove eligibility venture clinic korean healing princess mall entering packet spray studios involvement dad buttons placement observations vbulletin funded thompson winners extend roads subsequent pat dublin rolling fell motorcycle yard disclosure establishment memories nelson te arrived creates faces tourist cocks av mayor murder sean adequate senator yield presentations grades cartoons pour digest reg lodging tion dust hence wiki entirely replaced radar rescue undergraduate losses combat reducing stopped occupation lakes butt donations associations citysearch closely radiation diary seriously kings shooting kent adds nsw ear flags pci baker launched elsewhere pollution conservative guestbook shock effectiveness walls abroad ebony tie ward drawn arthur ian visited roof walker demonstrate atmosphere suggests kiss beast ra operated experiment targets overseas purchases dodge counsel federation pizza invited yards assignment chemicals gordon mod farmers rc queries bmw rush ukraine absence nearest cluster vendors mpeg whereas yoga serves woods surprise lamp rico partial shoppers phil everybody couples nashville ranking jokes cst http ceo simpson twiki sublime counseling palace acceptable satisfied glad wins measurements verify globe trusted copper milwaukee rack medication warehouse shareware ec rep dicke kerry receipt supposed ordinary nobody ghost violation configure stability mit applying southwest boss pride institutional expectations independence knowing reporter metabolism keith champion cloudy linda ross personally chile anna plenty solo sentence throat ignore maria uniform excellence wealth tall rm somewhere vacuum dancing attributes recognize brass writes plaza pdas outcomes survival quest publish sri screening toe thumbnail trans jonathan whenever nova lifetime api pioneer booty forgotten acrobat plates acres venue athletic thermal essays behaviour vital telling fairly coastal config cf charity intelligent edinburgh vt excel modes obligation campbell wake stupid harbor hungary traveler urw segment realize regardless lan enemy puzzle rising aluminum wells wishlist opens insight sms shit restricted republican secrets lucky latter merchants thick trailers repeat syndrome philips attendance penalty drum glasses enables nec iraqi builder vista jessica chips terry flood foto ease arguments amsterdam orgy arena adventures pupils stewart announcement tabs outcome xx appreciate expanded casual grown polish lovely extras gm centres jerry clause smile lands ri troops indoor bulgaria armed broker charger regularly believed pine cooling tend gulf rt rick trucks cp mechanisms divorce laura shopper tokyo partly nikon customize tradition candy pills tiger donald folks sensor exposed telecom hunt angels deputy indicators sealed thai emissions physicians loaded fred complaint scenes experiments balls afghanistan dd boost spanking scholarship governance mill founded supplements chronic icons tranny moral den catering aud finger keeps pound locate camcorder pl trained burn implementing roses labs ourselves bread tobacco wooden motors tough roberts incident gonna dynamics lie crm rf conversation decrease cumshots chest pension billy revenues emerging worship bukkake capability ak fe craig herself producing churches precision damages reserves contributed solve shorts reproduction minority td diverse amp ingredients sb ah johnny sole franchise recorder complaints facing sm nancy promotions tones passion rehabilitation maintaining sight laid clay defence patches weak refund usc towns environments trembl divided blvd reception amd wise emails cyprus wv odds correctly insider seminars consequences makers hearts geography appearing integrity worry ns discrimination eve carter legacy marc pleased danger vitamin widely processed phrase genuine raising implications functionality paradise hybrid reads roles intermediate emotional sons leaf pad glory platforms ja bigger billing diesel versus combine overnight geographic exceed bs rod saudi fault cuba hrs preliminary districts introduce silk promotional kate chevrolet babies bi karen compiled romantic revealed specialists generator albert examine jimmy graham suspension bristol margaret compaq sad correction wolf slowly authentication communicate rugby supplement showtimes cal portions infant promoting sectors samuel fluid grounds fits kick regards meal ta hurt machinery bandwidth unlike equation baskets probability pot dimension wright img barry proven schedules admissions cached warren slip studied reviewer involves quarterly rpm profits devil grass comply marie florist illustrated cherry continental alternate deutsch achievement limitations kenya webcam cuts funeral nutten earrings enjoyed automated chapters pee charlie quebec nipples passenger convenient dennis mars francis tvs sized manga noticed socket silent literary egg mhz signals caps orientation pill theft childhood swing symbols lat meta humans analog facial choosing talent dated flexibility seeker wisdom shoot boundary mint packard offset payday philip elite gi spin holders believes swedish poems deadline jurisdiction robot displaying witness collins equipped stages encouraged sur winds powder broadway acquired assess wash cartridges stones entrance gnome roots declaration losing attempts gadgets noble glasgow automation impacts rev gospel advantages shore loves induced ll knight preparing loose aims recipient linking extensions appeals cl earned illness islamic athletics southeast ieee ho alternatives pending parker determining lebanon corp personalized kennedy gt sh conditioning teenage soap ae triple cooper nyc vincent jam secured unusual answered partnerships destruction slots increasingly migration disorder routine toolbar basically rocks conventional titans applicants wearing axis sought genes mounted habitat firewall median guns scanner herein occupational animated horny judicial rio hs adjustment hero integer treatments bachelor attitude camcorders engaged falling basics montreal carpet rv struct lenses binary genetics attended difficulty punk collective coalition pi dropped enrollment duke walter ai pace besides wage producers ot collector arc hosts interfaces advertisers moments atlas strings dawn representing observation feels torture carl deleted coat mitchell mrs rica restoration convenience returning ralph opposition container yr defendant warner confirmation app embedded inkjet supervisor wizard corps actors liver peripherals liable brochure morris bestsellers petition eminem recall antenna picked assumed departure minneapolis belief killing bikini memphis shoulder decor lookup texts harvard brokers roy ion diameter ottawa doll ic podcast tit seasons peru interactions refine bidder singer evans herald literacy fails aging nike intervention pissing fed plugin attraction diving invite modification alice latinas suppose customized reed involve moderate terror younger thirty mice opposite understood rapidly dealtime ban temp intro mercedes zus assurance fisting clerk happening vast mills outline amendments tramadol holland receives jeans metropolitan compilation verification fonts ent odd wrap refers mood favor veterans quiz mx sigma gr attractive xhtml occasion recordings jefferson victim demands sleeping careful ext beam gardening obligations arrive orchestra sunset tracked moreover minimal polyphonic lottery tops framed aside outsourcing licence adjustable allocation michelle essay discipline amy ts demonstrated dialogue identifying alphabetical camps declared dispatched aaron handheld trace disposal shut florists packs ge installing switches romania voluntary ncaa thou consult phd greatly blogging mask cycling midnight ng commonly pe photographer inform turkish coal cry messaging pentium quantum murray intent tt zoo largely pleasant announce constructed additions requiring spoke aka arrow engagement sampling rough weird tee refinance lion inspired holes weddings blade suddenly oxygen cookie meals canyon goto meters merely calendars arrangement conclusions passes bibliography pointer compatibility stretch durham furthermore permits cooperative muslim xl neil sleeve netscape cleaner cricket beef feeding stroke township rankings measuring cad hats robin robinson jacksonville strap headquarters sharon crowd tcp transfers surf olympic transformation remained attachments dv dir entities customs administrators personality rainbow hook roulette decline gloves israeli medicare cord skiing cloud facilitate subscriber valve val hewlett explains proceed flickr feelings knife jamaica priorities shelf bookstore timing liked parenting adopt denied fotos incredible britney freeware fucked donation outer crop deaths rivers commonwealth pharmaceutical manhattan tales katrina workforce islam nodes tu fy thumbs seeds cited lite ghz hub targeted organizational skype realized twelve founder decade gamecube rr dispute portuguese tired titten adverse everywhere excerpt eng steam discharge ef drinks ace voices acute halloween climbing stood sing tons perfume carol honest albany hazardous restore stack methodology somebody sue ep housewares reputation resistant democrats recycling hang gbp curve creator amber qualifications museums coding slideshow tracker variation passage transferred trunk hiking lb damn pierre jelsoft headset photograph oakland colombia waves camel distributor lamps underlying hood wrestling suicide archived photoshop jp chi bt arabia gathering projection juice chase mathematical logical sauce fame extract specialized diagnostic panama indianapolis af payable corporations courtesy criticism automobile confidential rfc statutory accommodations athens northeast downloaded judges sl seo retired isp remarks detected decades paintings walked arising nissan bracelet ins eggs juvenile injection yorkshire populations protective afraid acoustic railway cassette initially indicator pointed hb jpg causing mistake norton locked eliminate tc fusion mineral sunglasses ruby steering beads fortune preference canvas threshold parish claimed screens cemetery planner croatia flows stadium venezuela exploration mins fewer sequences coupon nurses ssl stem proxy gangbang astronomy lanka opt edwards drew contests flu translate announces mlb costume tagged berkeley voted killer bikes gates adjusted rap tune bishop pulled corn gp shaped compression seasonal establishing farmer counters puts constitutional grew perfectly tin slave instantly cultures norfolk coaching examined trek encoding litigation submissions oem heroes painted lycos ir zdnet broadcasting horizontal artwork cosmetic resulted portrait terrorist informational ethical carriers ecommerce mobility floral builders ties struggle schemes suffering neutral fisher rat spears prospective dildos bedding ultimately joining heading equally artificial bearing spectacular coordination connector brad combo seniors worlds guilty affiliated activation naturally haven tablet jury dos tail subscribers charm lawn violent mitsubishi underwear basin soup potentially ranch constraints crossing inclusive dimensional cottage drunk considerable crimes resolved mozilla byte toner nose latex branches anymore oclc delhi holdings alien locator selecting processors pantyhose plc broke nepal zimbabwe difficulties juan complexity msg constantly browsing resolve barcelona presidential documentary cod territories melissa moscow thesis thru jews nylon palestinian discs rocky bargains frequent trim nigeria ceiling pixels ensuring hispanic cv cb legislature hospitality gen anybody procurement diamonds espn fleet untitled bunch totals marriott singing theoretical afford exercises starring referral nhl surveillance optimal quit distinct protocols lung highlight substitute inclusion hopefully brilliant turner sucking cents reuters ti fc gel todd spoken omega evaluated stayed civic assignments fw manuals doug sees termination watched saver thereof grill households gs redeem rogers grain aaa authentic regime wanna wishes bull montgomery architectural louisville depend differ macintosh movements ranging monica repairs breath amenities virtually cole mart candle hanging colored authorization tale verified lynn formerly projector bp situated comparative std seeks herbal loving strictly routing docs stanley psychological surprised retailer vitamins elegant gains renewal vid genealogy opposed deemed scoring expenditure panties brooklyn liverpool sisters critics connectivity spots oo algorithms hacker madrid similarly margin coin bbw solely fake salon collaborative norman fda excluding turbo headed voters cure madonna commander arch ni murphy thinks thats suggestion hdtv soldier phillips asin aimed justin bomb harm interval mirrors spotlight tricks reset brush investigate thy expansys panels repeated assault connecting spare logistics deer kodak tongue bowling tri danish pal monkey proportion filename skirt florence invest honey um analyses drawings significance scenario ye fs lovers atomic approx symposium arabic gauge essentials junction protecting nn faced mat rachel solving transmitted weekends screenshots produces oven ted intensive chains kingston sixth engage deviant noon switching quoted adapters correspondence farms imports supervision cheat bronze expenditures sandy separation testimony suspect celebrities macro sender mandatory boundaries crucial syndication gym celebration kde adjacent filtering tuition spouse exotic viewer signup threats luxembourg puzzles reaching vb damaged cams receptor piss laugh joel surgical destroy citation pitch autos yo premises perry proved offensive imperial dozen benjamin deployment teeth cloth studying colleagues stamp lotus salmon olympus separated proc cargo tan directive fx salem mate dl starter upgrades likes butter pepper weapon luggage burden chef tapes zones races isle stylish slim maple luke grocery offshore governing retailers depot kenneth comp alt pie blend harrison ls julie occasionally cbs attending emission pete spec finest realty janet bow penn recruiting apparent instructional phpbb autumn traveling probe midi permissions biotechnology toilet ranked jackets routes packed excited outreach helen mounting recover tied lopez balanced prescribed catherine timely talked upskirts debug delayed chuck reproduced hon dale explicit calculation villas ebook consolidated boob exclude peeing occasions brooks equations newton oils sept exceptional anxiety bingo whilst spatial respondents unto lt ceramic prompt precious minds annually considerations scanners atm xanax eq pays cox fingers sunny ebooks delivers je queensland necklace musicians leeds composite unavailable cedar arranged lang theaters advocacy raleigh stud fold essentially designing threaded uv qualify fingering blair hopes assessments cms mason diagram burns pumps slut ejaculation footwear sg vic beijing peoples victor mario pos attach licenses utils removing advised brunswick spider phys ranges pairs sensitivity trails preservation hudson isolated calgary interim assisted divine streaming approve chose compound intensity technological syndicate abortion dialog venues blast wellness calcium newport antivirus addressing pole discounted indians shield harvest membrane prague previews bangladesh constitute locally concluded pickup desperate mothers nascar iceland demonstration governmental manufactured candles graduation mega bend sailing variations moms sacred addiction morocco chrome tommy springfield refused brake exterior greeting ecology oliver congo glen botswana nav delays synthesis olive undefined unemployment cyber verizon scored enhancement newcastle clone dicks velocity lambda relay composed tears performances oasis baseline cab angry fa societies silicon brazilian identical petroleum compete ist norwegian lover belong honolulu beatles lips escort retention exchanges pond rolls thomson barnes soundtrack wondering malta daddy lc ferry rabbit profession seating dam cnn separately physiology lil collecting das exports omaha tire participant scholarships recreational dominican chad electron loads friendship heather passport motel unions treasury warrant sys solaris frozen occupied josh royalty scales rally observer sunshine strain drag ceremony somehow arrested expanding provincial investigations icq ripe yamaha rely medications hebrew gained rochester dying laundry stuck solomon placing stops homework adjust assessed advertiser enabling encryption filling downloadable sophisticated imposed silence scsi focuses soviet possession cu laboratories treaty vocal trainer organ stronger volumes advances vegetables lemon toxic dns thumbnails darkness pty ws nuts nail bizrate vienna implied span stanford sox stockings joke respondent packing statute rejected satisfy destroyed shelter chapel gamespot manufacture layers wordpress guided vulnerability accountability celebrate accredited appliance compressed bahamas powell mixture zoophilia bench univ tub rider scheduling radius perspectives mortality logging hampton christians borders therapeutic pads butts inns bobby impressive sheep accordingly architect railroad lectures challenging wines nursery harder cups ash microwave cheapest accidents travesti relocation stuart contributors salvador ali salad np monroe tender violations foam temperatures paste clouds competitions discretion tft tanzania preserve jvc poem vibrator unsigned staying cosmetics easter theories repository praise jeremy venice jo concentrations vibrators estonia christianity veteran streams landing signing executed katie negotiations realistic dt cgi showcase integral asks relax namibia generating christina congressional synopsis hardly prairie reunion composer bean sword absent photographic sells ecuador hoping accessed spirits modifications coral pixel float colin bias imported paths bubble por acquire contrary millennium tribune vessel acids focusing viruses cheaper admitted dairy admit mem fancy equality samoa gc achieving tap stickers fisheries exceptions reactions leasing lauren beliefs ci macromedia companion squad analyze ashley scroll relate divisions swim wages additionally suffer forests fellowship nano invalid concerts martial males victorian retain colours execute tunnel genres cambodia patents copyrights yn chaos lithuania mastercard wheat chronicles obtaining beaver updating distribute readings decorative kijiji confused compiler enlargement eagles bases vii accused bee campaigns unity loud conjunction bride rats defines airports instances indigenous begun cfr brunette packets anchor socks validation parade corruption stat trigger incentives cholesterol gathered essex slovenia notified differential beaches folders dramatic surfaces terrible routers cruz pendant dresses baptist scientist starsmerchant hiring clocks arthritis bios females wallace nevertheless reflects taxation fever pmc cuisine surely practitioners transcript myspace theorem inflation thee nb ruth pray stylus compounds pope drums contracting topless arnold structured reasonably jeep chicks bare hung cattle mba radical graduates rover recommends controlling treasure reload distributors flame levitra tanks assuming monetary elderly pit arlington mono particles floating extraordinary tile indicating bolivia spell hottest stevens coordinate kuwait exclusively emily alleged limitation widescreen compile squirting webster struck rx illustration plymouth warnings construct apps inquiries bridal annex mag gsm inspiration tribal curious affecting freight rebate meetup eclipse sudan ddr downloading rec shuttle aggregate stunning cycles affects forecasts detect sluts actively ciao ampland knee prep pb complicated chem fastest butler shopzilla injured decorating payroll cookbook expressions ton courier uploaded shakespeare hints collapse americas connectors twinks unlikely oe gif pros conflicts techno beverage tribute wired elvis immune latvia travelers forestry barriers cant jd rarely gpl infected offerings martha genesis barrier argue incorrect trains metals bicycle furnishings letting arise guatemala celtic thereby irc jamie particle perception minerals advise humidity bottles boxing wy dm bangkok renaissance pathology sara bra ordinance hughes photographers bitch infections jeffrey chess operates brisbane configured survive oscar festivals menus joan possibilities duck reveal canal amino phi contributing herbs clinics mls cow manitoba analytical missions watson lying costumes strict dive saddam circulation drill offense threesome bryan cet protest handjob assumption jerusalem hobby tries transexuales invention nickname fiji technician inline executives enquiries washing audi staffing cognitive exploring trick enquiry closure raid ppc timber volt intense div playlist registrar showers supporters ruling steady dirt statutes withdrawal myers drops predicted wider saskatchewan jc cancellation plugins enrolled sensors screw ministers publicly hourly blame geneva freebsd veterinary acer prostores reseller dist handed suffered intake informal relevance incentive butterfly tucson mechanics heavily swingers fifty headers mistakes numerical ons geek uncle defining xnxx counting reflection sink accompanied assure invitation devoted princeton jacob sodium randy spirituality hormone meanwhile proprietary timothy childrens brick grip naval thumbzilla medieval porcelain avi bridges pichunter captured watt thehun decent casting dayton translated shortly cameron columnists pins carlos reno donna andreas warrior diploma cabin innocent bdsm scanning ide consensus polo valium copying rpg delivering cordless patricia horn eddie uganda fired journalism pd prot trivia adidas perth frog grammar intention syria disagree klein harvey tires logs undertaken tgp hazard retro leo livesex statewide semiconductor gregory episodes boolean circular anger diy mainland illustrations suits chances interact snap happiness arg substantially bizarre glenn ur auckland olympics fruits identifier geo worldsex ribbon calculations doe jpeg conducting startup suzuki trinidad ati kissing wal handy swap exempt crops reduces accomplished calculators geometry impression abs slovakia flip guild correlation gorgeous capitol sim dishes rna barbados chrysler nervous refuse extends fragrance mcdonald replica plumbing brussels tribe neighbors trades superb buzz transparent nuke rid trinity charleston handled legends boom calm champions floors selections projectors inappropriate exhaust comparing shanghai speaks burton vocational davidson copied scotia farming gibson pharmacies fork troy ln roller introducing batch organize appreciated alter nicole latino ghana edges uc mixing handles skilled fitted albuquerque harmony distinguished asthma projected assumptions shareholders twins developmental rip zope regulated triangle amend anticipated oriental reward windsor zambia completing gmbh buf ld hydrogen webshots sprint comparable chick advocate sims confusion copyrighted tray inputs warranties genome escorts documented thong medal paperbacks coaches vessels harbour walks sucks sol keyboards sage knives eco vulnerable arrange artistic bat honors booth indie reflected unified bones breed detector ignored polar fallen precise sussex respiratory notifications msgid transexual mainstream invoice evaluating lip subcommittee sap gather suse maternity backed alfred colonial mf carey motels forming embassy cave journalists danny rebecca slight proceeds indirect amongst wool foundations msgstr arrest volleyball mw adipex horizon nu deeply toolbox ict marina liabilities prizes bosnia browsers decreased patio dp tolerance surfing creativity lloyd describing optics pursue lightning overcome eyed ou quotations grab inspector attract brighton beans bookmarks ellis disable snake succeed leonard lending oops reminder nipple xi searched behavioral riverside bathrooms plains sku ht raymond insights abilities initiated sullivan za midwest karaoke trap lonely fool ve nonprofit lancaster suspended hereby observe julia containers attitudes karl berry collar simultaneously racial integrate bermuda amanda sociology mobiles screenshot exhibitions kelkoo confident retrieved exhibits officially consortium dies terrace bacteria pts replied seafood novels rh rrp recipients playboy ought delicious traditions fg jail safely finite kidney periodically fixes sends durable mazda allied throws moisture hungarian roster referring symantec spencer wichita nasdaq uruguay ooo hz transform timer tablets tuning gotten educators tyler futures vegetable verse highs humanities independently wanting custody scratch launches ipaq alignment masturbating henderson bk britannica comm ellen competitors nhs rocket aye bullet towers racks lace nasty visibility latitude consciousness ste tumor ugly deposits beverly mistress encounter trustees watts duncan reprints hart bernard resolutions ment accessing forty tubes attempted col midlands priest floyd ronald analysts queue dx sk trance locale nicholas biol yu bundle hammer invasion witnesses runner rows administered notion sq skins mailed oc fujitsu spelling arctic exams rewards beneath strengthen defend aj frederick medicaid treo infrared seventh gods une welsh belly aggressive tex advertisements quarters stolen cia sublimedirectory soonest haiti disturbed determines sculpture poly ears dod wp fist naturals neo motivation lenders pharmacology fitting fixtures bloggers mere agrees passengers quantities petersburg consistently powerpoint cons surplus elder sonic obituaries cheers dig taxi punishment appreciation subsequently om belarus nat zoning gravity providence thumb restriction incorporate backgrounds treasurer guitars essence flooring lightweight ethiopia tp mighty athletes humanity transcription jm holmes complications scholars dpi scripting gis remembered galaxy chester snapshot caring loc worn synthetic shaw vp segments testament expo dominant twist specifics itunes stomach partially buried cn newbie minimize darwin ranks wilderness debut generations tournaments bradley deny anatomy bali judy sponsorship headphones fraction trio proceeding cube defects volkswagen uncertainty breakdown milton marker reconstruction subsidiary strengths clarity rugs sandra adelaide encouraging furnished monaco settled folding emirates terrorists airfare comparisons beneficial distributions vaccine belize crap fate viewpicture promised volvo penny robust bookings threatened minolta republicans discusses gui porter gras jungle ver rn responded rim abstracts zen ivory alpine dis prediction pharmaceuticals andale fabulous remix alias thesaurus individually battlefield literally newer kay ecological spice oval implies cg soma ser cooler appraisal consisting maritime periodic submitting overhead ascii prospect shipment breeding citations geographical donor mozambique tension href benz trash shapes wifi tier fwd earl manor envelope diane homeland disclaimers championships excluded andrea breeds rapids disco sheffield bailey aus endif finishing emotions wellington incoming prospects lexmark cleaners bulgarian hwy eternal cashiers guam cite aboriginal remarkable rotation nam preventing productive boulevard eugene ix gdp pig metric compliant minus penalties bennett imagination hotmail refurbished joshua armenia varied grande closest activated actress mess conferencing assign armstrong politicians trackbacks lit accommodate tigers aurora una slides milan premiere lender villages shade chorus christine rhythm digit argued dietary symphony clarke sudden accepting precipitation marilyn lions findlaw ada pools tb lyric claire isolation speeds sustained matched approximate rope carroll rational programmer fighters chambers dump greetings inherited warming incomplete vocals chronicle fountain chubby grave legitimate biographies burner yrs foo investigator gba plaintiff finnish gentle bm prisoners deeper muslims hose mediterranean nightlife footage howto worthy reveals architects saints entrepreneur carries sig freelance duo excessive devon screensaver helena saves regarded valuation unexpected cigarette fog characteristic marion lobby egyptian tunisia metallica outlined consequently headline treating punch appointments str gotta cowboy narrative bahrain enormous karma consist betty queens academics pubs quantitative shemales lucas screensavers subdivision tribes vip defeat clicks distinction honduras naughty hazards insured harper livestock mardi exemption tenant sustainability cabinets tattoo shake algebra shadows holly formatting silly nutritional yea mercy hartford freely marcus sunrise wrapping mild fur nicaragua weblogs timeline tar belongs rj readily affiliation soc fence nudist infinite diana ensures relatives lindsay clan legally shame satisfactory revolutionary bracelets sync civilian telephony mesa fatal remedy realtors breathing briefly thickness adjustments graphical genius discussing aerospace fighter meaningful flesh retreat adapted barely wherever estates rug democrat borough maintains failing shortcuts ka retained voyeurweb pamela andrews marble extending jesse specifies hull logitech surrey briefing belkin dem accreditation wav blackberry highland meditation modular microphone macedonia combining brandon instrumental giants organizing shed balloon moderators winston memo ham solved tide kazakhstan hawaiian standings partition invisible gratuit consoles funk fbi qatar magnet translations porsche cayman jaguar reel sheer commodity posing wang kilometers rp bind thanksgiving rand hopkins urgent guarantees infants gothic cylinder witch buck indication eh congratulations tba cohen sie usgs puppy kathy acre graphs surround cigarettes revenge expires enemies lows controllers aqua chen emma consultancy finances accepts enjoying conventions eva patrol smell pest hc italiano coordinates rca fp carnival roughly sticker promises responding reef physically divide stakeholders hydrocodone gst consecutive cornell satin bon deserve attempting mailto promo jj representations chan worried tunes garbage competing combines mas beth bradford len phrases kai peninsula chelsea boring reynolds dom jill accurately speeches reaches schema considers sofa catalogs ministries vacancies quizzes parliamentary obj prefix lucia savannah barrel typing nerve dans planets deficit boulder pointing renew coupled viii myanmar metadata harold circuits floppy texture handbags jar ev somerset incurred acknowledge thoroughly antigua nottingham thunder tent caution identifies questionnaire qualification locks modelling namely miniature dept hack dare euros interstate pirates aerial hawk consequence rebel systematic perceived origins hired makeup textile lamb madagascar nathan tobago presenting cos troubleshooting uzbekistan indexes pac rl erp centuries gl magnitude ui richardson hindu dh fragrances vocabulary licking earthquake vpn fundraising fcc markers weights albania geological assessing lasting wicked eds introduces kills roommate webcams pushed webmasters ro df computational acdbentity participated junk handhelds wax lucy answering hans impressed slope reggae failures poet conspiracy surname theology nails evident whats rides rehab epic saturn organizer nut allergy sake twisted combinations preceding merit enzyme cumulative zshops planes edmonton tackle disks condo pokemon amplifier ambien arbitrary prominent retrieve lexington vernon sans worldcat titanium irs fairy builds contacted shaft lean bye cdt recorders occasional leslie casio deutsche ana postings innovations kitty postcards dude drain monte fires algeria blessed luis reviewing cardiff cornwall favors potato panic explicitly sticks leone transsexual ez citizenship excuse reforms basement onion strand pf sandwich uw lawsuit alto informative girlfriend bloomberg cheque hierarchy influenced banners reject eau abandoned bd circles italic beats merry mil scuba gore complement cult dash passive mauritius valued cage checklist bangbus requesting courage verde lauderdale scenarios gazette hitachi divx extraction batman elevation hearings coleman hugh lap utilization beverages calibration jake eval efficiently anaheim ping textbook dried entertaining prerequisite luther frontier settle stopping refugees knights hypothesis palmer medicines flux derby sao peaceful altered pontiac regression doctrine scenic trainers muze enhancements renewable intersection passwords sewing consistency collectors conclude recognised munich oman celebs gmc propose hh azerbaijan lighter rage adsl uh prix astrology advisors pavilion tactics trusts occurring supplemental travelling talented annie pillow induction derek precisely shorter harley spreading provinces relying finals paraguay steal parcel refined fd bo fifteen widespread incidence fears predict boutique acrylic rolled tuner avon incidents peterson rays asn shannon toddler enhancing flavor alike walt homeless horrible hungry metallic acne blocked interference warriors palestine listprice libs undo cadillac atmospheric malawi wm pk sagem knowledgestorm dana halo ppm curtis parental referenced strikes lesser publicity marathon ant proposition gays pressing gasoline apt dressed scout belfast exec dealt niagara inf eos warcraft charms catalyst trader bucks allowance vcr denial uri designation thrown prepaid raises gem duplicate electro criterion badge wrist civilization analyzed vietnamese heath tremendous ballot lexus varying remedies validity trustee maui handjobs weighted angola squirt performs plastics realm corrected jenny helmet salaries postcard elephant yemen encountered tsunami scholar nickel internationally surrounded psi buses expedia geology pct wb creatures coating commented wallet cleared smilies vids accomplish boating drainage shakira corners broader vegetarian rouge yeast yale newfoundland sn qld pas clearing investigated dk ambassador coated intend stephanie contacting vegetation doom findarticles louise kenny specially owen routines hitting yukon beings bite issn aquatic reliance habits striking myth infectious podcasts singh gig gilbert sas ferrari continuity brook fu outputs phenomenon ensemble insulin assured biblical weed conscious accent mysimon eleven wives ambient utilize mileage oecd prostate adaptor auburn unlock hyundai pledge vampire angela relates nitrogen xerox dice merger softball referrals quad dock differently firewire mods nextel framing organised musician blocking rwanda sorts integrating vsnet limiting dispatch revisions papua restored hint armor riders chargers remark dozens varies msie reasoning wn liz rendered picking charitable guards annotated ccd sv convinced openings buys burlington replacing researcher watershed councils occupations acknowledged nudity kruger pockets granny pork zu equilibrium viral inquire pipes characterized laden aruba cottages realtor merge privilege edgar develops qualifying chassis dubai estimation barn pushing llp fleece pediatric boc fare dg asus pierce allan dressing techrepublic sperm vg bald filme craps fuji frost leon institutes mold dame fo sally yacht tracy prefers drilling brochures herb tmp alot ate breach whale traveller appropriations suspected tomatoes benchmark beginners instructors highlighted bedford stationery idle mustang unauthorized clusters antibody competent momentum fin wiring io pastor mud calvin uni shark contributor demonstrates phases grateful emerald gradually laughing grows cliff desirable tract ul ballet ol journalist abraham js bumper afterwards webpage religions garlic hostels shine senegal explosion pn banned wendy briefs signatures diffs cove mumbai ozone disciplines casa mu daughters conversations radios tariff nvidia opponent pasta simplified muscles serum wrapped swift motherboard runtime inbox focal bibliographic vagina eden distant incl champagne ala decimal hq deviation superintendent propecia dip nbc samba hostel housewives employ mongolia penguin magical influences inspections irrigation miracle manually reprint reid wt hydraulic centered robertson flex yearly penetration wound belle rosa conviction hash omissions writings hamburg lazy mv mpg retrieval qualities cindy lolita fathers carb charging cas marvel lined cio dow prototype importantly rb petite apparatus upc terrain dui pens explaining yen strips gossip rangers nomination empirical mh rotary worm dependence discrete beginner boxed lid sexuality polyester cubic deaf commitments suggesting sapphire kinase skirts mats remainder crawford labeled privileges televisions specializing marking commodities pvc serbia sheriff griffin declined guyana spies blah mime neighbor motorcycles elect highways thinkpad concentrate intimate reproductive preston deadly cunt feof bunny chevy molecules rounds longest refrigerator tions intervals sentences dentists usda exclusion workstation holocaust keen flyer peas dosage receivers urls customise disposition variance navigator investigators cameroon baking marijuana adaptive computed needle baths enb gg cathedral brakes og nirvana ko fairfield owns til invision sticky destiny generous madness emacs climb blowing fascinating landscapes heated lafayette jackie wto computation hay cardiovascular ww sparc cardiac salvation dover adrian predictions accompanying vatican brutal learners gd selective arbitration configuring token editorials zinc sacrifice seekers guru isa removable convergence yields gibraltar levy suited numeric anthropology skating kinda aberdeen emperor grad malpractice dylan bras belts blacks educated rebates reporters burke proudly pix necessity rendering mic inserted pulling basename kyle obesity curves suburban touring clara vertex bw hepatitis nationally tomato andorra waterproof expired mj travels flush waiver pale specialties hayes humanitarian invitations functioning delight survivor garcia cingular economies alexandria bacterial moses counted undertake declare continuously johns valves gaps impaired achievements donors tear jewel teddy lf convertible ata teaches ventures nil bufing stranger tragedy julian nest pam dryer painful velvet tribunal ruled nato pensions prayers funky secretariat nowhere cop paragraphs gale joins adolescent nominations wesley dim lately cancelled scary mattress mpegs brunei likewise banana introductory slovak cakes stan reservoir occurrence idol bloody mixer remind wc worcester sbjct demographic charming mai tooth disciplinary annoying respected stays disclose affair drove washer upset restrict springer beside mines portraits rebound logan mentor interpreted evaluations fought baghdad elimination metres hypothetical immigrants complimentary helicopter pencil freeze hk performer abu titled commissions sphere powerseller moss ratios concord graduated endorsed ty surprising walnut lance ladder italia unnecessary dramatically liberia sherman cork maximize cj hansen senators workout mali yugoslavia bleeding characterization colon likelihood lanes purse fundamentals contamination mtv endangered compromise masturbation optimize stating dome caroline leu expiration namespace align peripheral bless engaging negotiation crest opponents triumph nominated confidentiality electoral changelog welding orgasm deferred alternatively heel alloy condos plots polished yang gently greensboro tulsa locking casey controversial draws fridge blanket bloom qc simpsons lou elliott recovered fraser justify upgrading blades pgp loops surge frontpage trauma aw tahoe advert possess demanding defensive sip flashers subaru forbidden tf vanilla programmers pj monitored installations deutschland picnic souls arrivals spank cw practitioner motivated wr dumb smithsonian hollow vault securely examining fioricet groove revelation rg pursuit delegation wires bl dictionaries mails backing greenhouse sleeps vc blake transparency dee travis wx endless figured orbit currencies niger bacon survivors positioning heater colony cannon circus promoted forbes mae moldova mel descending paxil spine trout enclosed feat temporarily ntsc cooked thriller transmit apnic fatty gerald pressed frequencies scanned reflections hunger mariah sic municipality usps joyce detective surgeon cement experiencing fireplace endorsement bg planners disputes textiles missile intranet closes seq psychiatry persistent deborah conf marco assists summaries glow gabriel auditor wma aquarium violin prophet cir bracket looksmart isaac oxide oaks magnificent erik colleague naples promptly modems adaptation hu harmful paintball prozac sexually enclosure acm dividend newark kw paso glucose phantom norm playback supervisors westminster turtle ips distances absorption treasures dsc warned neural ware fossil mia hometown badly transcripts apollo wan disappointed persian continually communist collectible handmade greene entrepreneurs robots grenada creations jade scoop acquisitions foul keno gtk earning mailman sanyo nested biodiversity excitement somalia movers verbal blink presently seas carlo workflow mysterious novelty bryant tiles voyuer librarian subsidiaries switched stockholm tamil garmin ru pose fuzzy indonesian grams therapist richards mrna budgets toolkit promising relaxation goat render carmen ira sen thereafter hardwood erotica temporal sail forge commissioners dense dts brave forwarding qt awful nightmare airplane reductions southampton istanbul impose organisms sega telescope viewers asbestos portsmouth cdna meyer enters pod savage advancement wu harassment willow resumes bolt gage throwing existed whore generators lu wagon barbie dat favour soa knock urge smtp generates potatoes thorough replication inexpensive kurt receptors peers roland optimum neon interventions quilt huntington creature ours mounts syracuse internship lone refresh aluminium snowboard beastality webcast michel evanescence subtle coordinated notre shipments maldives stripes firmware antarctica cope shepherd lm canberra cradle chancellor mambo lime kirk flour controversy legendary bool sympathy choir avoiding beautifully blond expects cho jumping fabrics antibodies polymer hygiene wit poultry virtue burst examinations surgeons bouquet immunology promotes mandate wiley departmental bbs spas ind corpus johnston terminology gentleman fibre reproduce convicted shades jets indices roommates adware qui intl threatening spokesman zoloft activists frankfurt prisoner daisy halifax encourages ultram cursor assembled earliest donated stuffed restructuring insects terminals crude morrison maiden simulations cz sufficiently examines viking myrtle bored cleanup yarn knit conditional mug crossword bother budapest conceptual knitting attacked hl bhutan liechtenstein mating compute redhead arrives translator automobiles tractor allah continent ob unwrap fares longitude resist challenged telecharger hoped pike safer insertion instrumentation ids hugo wagner constraint groundwater touched strengthening cologne gzip wishing ranger smallest insulation newman marsh ricky ctrl scared theta infringement bent laos subjective monsters asylum lightbox robbie stake cocktail outlets swaziland varieties arbor mediawiki configurations poison';

    /**
     * predict.ts — simple word completion: the most likely word starting with what
     * you've typed so far. Words you finish yourself are remembered and
     * preferred (kept on this device only).
     */
    const DICT = WORDS.split(" ");
    const LEARNED_KEY = "daisywheel.learnedWords";
    const MAX_LEARNED = 3000;
    let learned = null;
    function loadLearned() {
        if (learned)
            return learned;
        try {
            learned = JSON.parse(localStorage.getItem(LEARNED_KEY) || "{}");
        }
        catch {
            learned = {};
        }
        return learned;
    }
    /** Remember a word the user typed or accepted. */
    function learnWord(word) {
        const w = word.toLowerCase();
        if (!/^[a-z][a-z']+$/.test(w))
            return;
        const l = loadLearned();
        l[w] = (l[w] ?? 0) + 1;
        const keys = Object.keys(l);
        if (keys.length > MAX_LEARNED) {
            keys.sort((a, b) => l[a] - l[b]).slice(0, keys.length - MAX_LEARNED).forEach((k) => delete l[k]);
        }
        try {
            localStorage.setItem(LEARNED_KEY, JSON.stringify(l));
        }
        catch { /* ignore */ }
    }
    /** Match the case of what was typed: "Hel" -> "Hello", "HEL" -> "HELLO". */
    function applyCase(prefix, word) {
        if (prefix.length > 1 && prefix === prefix.toUpperCase() && /[A-Z]/.test(prefix))
            return word.toUpperCase();
        if (/^[A-Z]/.test(prefix))
            return word.charAt(0).toUpperCase() + word.slice(1);
        return word;
    }
    /** Up to `n` likely completions of `prefix`, most likely first. */
    function predictTop(prefix, n) {
        const p = prefix.toLowerCase();
        if (!p || !/^[a-z']+$/.test(p))
            return [];
        const l = loadLearned();
        const out = [];
        const seen = new Set();
        const add = (w) => { if (!seen.has(w) && out.length < n) {
            seen.add(w);
            out.push(w);
        } };
        // Your words used twice or more, most used first.
        Object.keys(l).filter((w) => w.length > p.length && w.startsWith(p) && l[w] > 1).sort((a, b) => l[b] - l[a]).forEach(add);
        for (const w of DICT) {
            if (out.length >= n)
                break;
            if (w.length > p.length && w.startsWith(p))
                add(w);
        }
        Object.keys(l).filter((w) => w.length > p.length && w.startsWith(p)).forEach(add);
        return out.map((w) => applyCase(prefix, w));
    }
    // ---- next-word prediction (before any letter of the next word is typed)
    const BIGRAM_KEY = "daisywheel.nextWords";
    let bigrams = null;
    function loadBigrams() {
        if (bigrams)
            return bigrams;
        try {
            bigrams = JSON.parse(localStorage.getItem(BIGRAM_KEY) || "{}");
        }
        catch {
            bigrams = {};
        }
        return bigrams;
    }
    /** Remember that `next` followed `prev` ("" = start of a sentence). */
    function learnNext(prev, next) {
        const p = prev.toLowerCase(), n = next.toLowerCase();
        if (!/^[a-z']*$/.test(p) || !/^[a-z][a-z']*$/.test(n))
            return;
        const b = loadBigrams();
        const row = (b[p] ?? (b[p] = {}));
        row[n] = (row[n] ?? 0) + 1;
        const keys = Object.keys(b);
        if (keys.length > 4000)
            delete b[keys[0]]; // keep it bounded
        try {
            localStorage.setItem(BIGRAM_KEY, JSON.stringify(b));
        }
        catch { /* ignore */ }
    }
    // Used until it has learned what you type: common sentence starts / common next words.
    const START_WORDS = ["I", "the", "you", "it", "what", "this", "we", "is", "can", "how", "hi", "thanks"];
    const NEXT_WORDS = ["the", "to", "and", "a", "is", "you", "of", "it", "in", "for", "that", "I"];
    /** Up to `n` likely next words after `prev`; capitalised at the start of a sentence. */
    function predictNext(prev, sentenceStart, n) {
        const row = loadBigrams()[sentenceStart ? "" : prev.toLowerCase()] ?? {};
        const out = [];
        const seen = new Set();
        const add = (w) => { const k = w.toLowerCase(); if (!seen.has(k) && out.length < n) {
            seen.add(k);
            out.push(w);
        } };
        Object.keys(row).sort((a, b) => row[b] - row[a]).forEach((w) => add(w === "i" ? "I" : w));
        (sentenceStart ? START_WORDS : NEXT_WORDS).forEach(add);
        return out.map((w) => (sentenceStart ? w.charAt(0).toUpperCase() + w.slice(1) : w));
    }

    const CATEGORY_DEFS = [
        { name: "People", first: "\u{1F600}", icon: "Emoji", fallback: "\u{1F600}" },
        { name: "Activity", first: "\u{1F486}", icon: "Activities", fallback: "\u{1F486}" },
        { name: "Animals", first: "\u{1F435}", icon: "Nature", fallback: "\u{1F435}" },
        { name: "Food", first: "\u{1F347}", icon: "Food", fallback: "\u{1F347}" },
        { name: "Travel", first: "\u{1F30D}", icon: "Travel", fallback: "\u{1F30D}" },
        { name: "Objects", first: "\u{1F453}", icon: "Objects", fallback: "\u{1F453}" },
        { name: "Symbols", first: "\u{1F48B}", icon: "Symbols", fallback: "\u{1F48B}" },
        { name: "Flags", first: "\u{1F3C1}", icon: "Flags", fallback: "\u{1F3C1}" },
    ];
    let store = null;
    let icons = null;
    let categories = null;
    let searched = false;
    function search() {
        if (searched)
            return;
        searched = true;
        let req;
        try {
            window.webpackChunksteamui.push([[Symbol("daisywheel-emoji")], {}, (r) => { req = r; }]);
        }
        catch {
            return;
        }
        if (!req?.m)
            return;
        for (const id of Object.keys(req.m)) {
            if (store && icons)
                break;
            let src = "";
            try {
                src = Function.prototype.toString.call(req.m[id]);
            }
            catch {
                continue;
            }
            const wantStore = !store && src.includes('"emoji_storage"');
            const wantIcons = !icons && src.includes("ABXYButton:()=>") && src.includes("Flags:()=>");
            if (!wantStore && !wantIcons)
                continue;
            let ex;
            try {
                ex = req(id);
            }
            catch {
                continue;
            }
            if (!ex)
                continue;
            if (wantIcons && typeof ex.Flags === "function" && typeof ex.Emoji === "function")
                icons = ex;
            if (wantStore) {
                for (const k of Object.keys(ex)) {
                    let v;
                    try {
                        v = ex[k];
                    }
                    catch {
                        continue;
                    }
                    if (v && Array.isArray(v.FullEmojiList) && typeof v.GetRecentEmoji === "function") {
                        store = v;
                        break;
                    }
                }
            }
        }
        console.log("[daisywheel] emoji store:", !!store, "icons:", !!icons);
    }
    function emojiAvailable() { search(); return !!store; }
    function getCategories() {
        search();
        if (categories)
            return categories;
        const list = store?.FullEmojiList ?? [];
        const starts = CATEGORY_DEFS.map((d) => list.findIndex((e) => e.key === d.first));
        categories = CATEGORY_DEFS.map((d, i) => {
            const start = Math.max(0, starts[i]);
            const next = starts.slice(i + 1).find((s) => s > start);
            return { name: d.name, fallback: d.fallback, icon: icons?.[d.icon] ?? null, start, end: next ?? list.length };
        });
        return categories;
    }
    /** One of Steam's monochrome icon components by name (e.g. "Emoji", "Close"), or null. */
    function steamIcon(name) { search(); return icons?.[name] ?? null; }
    /** The text for emoji #index, with the skin tone the user picked in Steam's keyboard. */
    function emojiText(index) {
        const e = store?.FullEmojiList?.[index];
        if (!e)
            return "";
        let key = e.key;
        if (e.nNumTints === 1) {
            let tint = -1;
            try {
                tint = store.GetEmojiTint(index);
            }
            catch { /* ignore */ }
            if (tint >= 1 && tint <= 5) {
                const mod = String.fromCodePoint(0x1f3fa + tint); // 1F3FB light .. 1F3FF dark
                const first = String.fromCodePoint(key.codePointAt(0));
                key = first + mod + key.slice(first.length).replace(/^️/, "");
            }
        }
        return key;
    }
    function categoryIndices(c) {
        const out = [];
        for (let i = c.start; i < c.end; i++)
            out.push(i);
        return out;
    }
    function recentIndices() {
        search();
        try {
            return [...(store?.GetRecentEmoji?.() ?? [])].filter((n) => typeof n === "number");
        }
        catch {
            return [];
        }
    }
    const COUNTS_KEY = "daisywheel.emojiCounts";
    function loadCounts() {
        try {
            return JSON.parse(localStorage.getItem(COUNTS_KEY) || "{}");
        }
        catch {
            return {};
        }
    }
    function mostUsedIndices() {
        const c = loadCounts();
        return Object.keys(c).map(Number).filter((n) => !isNaN(n)).sort((a, b) => c[b] - c[a]);
    }
    /** Record a use: Steam's recents (shared with Steam's keyboard) and our own counts. */
    function noteUsed(index) {
        try {
            store?.AddRecentEmoji?.(index);
        }
        catch { /* ignore */ }
        const c = loadCounts();
        c[index] = (c[index] ?? 0) + 1;
        try {
            localStorage.setItem(COUNTS_KEY, JSON.stringify(c));
        }
        catch { /* ignore */ }
    }

    // Steam's GamepadButton values (same as @decky/ui's GamepadButton enum).
    const B = {
        OK: 1, CANCEL: 2, SECONDARY: 3, OPTIONS: 4,
        BUMPER_LEFT: 5, BUMPER_RIGHT: 6, TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8,
        DIR_UP: 9, DIR_DOWN: 10, DIR_LEFT: 11, DIR_RIGHT: 12,
        SELECT: 13, START: 14};
    const NUM_PETALS = 8;
    const SYMBOL_SETS = [
        "abcdefghijklmnopqrstuvwxyz?!;\\&-".split(""),
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ+.@#$%".split(""),
        "0123456789*,_=\"'()[]{}:~^<>|".split(""),
    ];
    // Petal button order is left, top, right, bottom = X, Y, B, A.
    const FACE_TO_SLOT = { [B.SECONDARY]: 0, [B.OPTIONS]: 1, [B.CANCEL]: 2, [B.OK]: 3 };
    /** Monochrome icons in the style of Steam's own (white, currentColor). */
    const svg = (d) => (SP_JSX.jsx("svg", { viewBox: "0 0 36 36", fill: "none", stroke: "currentColor", strokeWidth: 3.2, strokeLinecap: "round", strokeLinejoin: "round", children: SP_JSX.jsx("path", { d: d }) }));
    const ICON_ENTER = svg("M28 8v11a3 3 0 0 1-3 3H9m6-7-7 7 7 7");
    const ICON_SPACE = svg("M6 15v7h24v-7");
    const ICON_CLOSE = svg("M10 10l16 16M26 10 10 26");
    const ICON_BACK = svg("M15 10 7 18l8 8M8 18h21");
    const ICON_CYCLE = svg("M27 14a10 10 0 0 0-17.5-4M9 22a10 10 0 0 0 17.5 4M9.5 4v6h6M26.5 32v-6h-6");
    /** Steam's icon if this Steam has it, else our drawn one. */
    function iconOr(name, fallback) {
        const C = steamIcon(name);
        return C ? SP_REACT.createElement(C, {}) : fallback;
    }
    function centreMain() {
        return [["left", ICON_ENTER], ["top", iconOr("Emoji", svg("M18 31a13 13 0 1 0 0-26 13 13 0 0 0 0 26zM12 21s2 4 6 4 6-4 6-4M13 14h.01M23 14h.01"))], ["right", iconOr("Close", ICON_CLOSE)], ["bottom", ICON_SPACE]];
    }
    function centreEmoji() {
        return [["left", ICON_ENTER], ["top", ICON_CYCLE], ["right", iconOr("Keyboard", ICON_BACK)], ["bottom", ICON_SPACE]];
    }
    const CONTROLS_MAIN = { lb: "Backspace", rb: "Space", lt: "Numbers", rt: "Caps" };
    const CONTROLS_WORDS = { lb: "Backspace", rb: "Pick word", lt: "Numbers", rt: "Caps" };
    const CONTROLS_EMOJI = { lb: "Backspace", rb: "Space", lt: "Prev page", rt: "Next page" };
    // Geometry of the labels: they follow the outer ring of the flower.
    // The ring (48px by default) grows and shrinks with the word size.
    const BASE_RING = 48;
    const BASE_WORD = 19;
    const flowerD = (ring) => 640 + 2 * ring; // flower incl. its outer ring
    function ringFor(wordSize) { return Math.max(30, Math.round((BASE_RING * wordSize) / BASE_WORD)); }
    const ARC_MARGIN = 46; // room above/below the ring for the labels
    const ARC_SPAN = 34; // degrees each label's arc covers
    const ARC_CENTRE = 38; // degrees from straight up/down to each label's middle
    /** SVG arc path around (c,c), from angle a1 to a2 (degrees clockwise from 12 o'clock). */
    function arcPath(c, r, a1, a2) {
        const pt = (a) => {
            const rad = ((a - 90) * Math.PI) / 180;
            return `${(c + r * Math.cos(rad)).toFixed(1)} ${(c + r * Math.sin(rad)).toFixed(1)}`;
        };
        const sweep = a2 > a1 ? 1 : 0; // 1 = clockwise
        return `M ${pt(a1)} A ${r} ${r} 0 0 ${sweep} ${pt(a2)}`;
    }
    /**
     * Suggested words written along the flower's outer ring, one per petal
     * direction (0 = top, clockwise). Bottom ones run the other way so they read upright.
     */
    function RingWords({ words, chosen, ring, fontSize }) {
        const D = flowerD(ring);
        const size = D + 2 * ARC_MARGIN, c = size / 2;
        const r = D / 2 - ring / 2; // middle of the ring
        const half = 360 / NUM_PETALS / 2 - 3;
        return (SP_JSX.jsxs("svg", { id: "daisywheel-words", width: size, height: size, viewBox: `0 0 ${size} ${size}`, children: [SP_JSX.jsx("defs", { children: words.map((_, i) => {
                        const a = i * (360 / NUM_PETALS);
                        const flip = a > 90 && a < 270;
                        return SP_JSX.jsx("path", { id: `dw-word-${i}`, d: flip ? arcPath(c, r, a + half, a - half) : arcPath(c, r, a - half, a + half) }, i);
                    }) }), words.map((w, i) => (SP_JSX.jsx("text", { className: "dw-word" + (i === chosen ? " chosen" : ""), dominantBaseline: "central", style: { fontSize: i === chosen ? fontSize + 2 : fontSize }, children: SP_JSX.jsx("textPath", { href: `#dw-word-${i}`, startOffset: "50%", textAnchor: "middle", children: w }) }, i)))] }));
    }
    /** LB/RB above the ring and LT/RT below it, written along the ring. */
    function ShoulderLabels({ controls, ring }) {
        const D = flowerD(ring);
        const size = D + 2 * ARC_MARGIN, c = size / 2;
        const rTop = D / 2 + 12; // baseline just outside the ring (text grows outwards)
        const rBottom = D / 2 + 34; // baseline further out (text grows inwards, towards the ring)
        const h = ARC_SPAN / 2;
        // Top arcs run clockwise (left to right over the top); bottom arcs run
        // anticlockwise (left to right under the bottom) so the text stays upright.
        const arcs = [
            ["lb", "LB", arcPath(c, rTop, -ARC_CENTRE - h, -ARC_CENTRE + h)],
            ["rb", "RB", arcPath(c, rTop, ARC_CENTRE - h, ARC_CENTRE + h)],
            ["lt", "LT", arcPath(c, rBottom, 180 + ARC_CENTRE + h, 180 + ARC_CENTRE - h)],
            ["rt", "RT", arcPath(c, rBottom, 180 - ARC_CENTRE + h, 180 - ARC_CENTRE - h)],
        ];
        return (SP_JSX.jsxs("svg", { id: "daisywheel-shoulders", width: size, height: size, viewBox: `0 0 ${size} ${size}`, children: [SP_JSX.jsx("defs", { children: arcs.map(([id, , d]) => SP_JSX.jsx("path", { id: `dw-arc-${id}`, d: d }, id)) }), arcs.map(([id, chip]) => (SP_JSX.jsx("text", { className: "dw-shoulder", children: SP_JSX.jsxs("textPath", { href: `#dw-arc-${id}`, startOffset: "50%", textAnchor: "middle", children: [SP_JSX.jsx("tspan", { className: "dw-shoulder-chip", children: chip }), SP_JSX.jsx("tspan", { dx: "10", children: controls[id] })] }) }, id)))] }));
    }
    const PAGE = NUM_PETALS * 4; // emoji per flower
    const STYLE_ID = "daisywheel-style";
    function ensureStyles(doc) {
        if (doc.getElementById(STYLE_ID))
            return;
        const style = doc.createElement("style");
        style.id = STYLE_ID;
        style.textContent = DAISYWHEEL_CSS + "\n" + flowerCss(NUM_PETALS) + "\n" + STEAM_OVERRIDES;
        doc.head.appendChild(style);
    }
    /** Held directions -> petal 1..8 (1 = north, clockwise), or 0 for none. */
    function petalFromDirs(dirs) {
        const x = (dirs.has(B.DIR_RIGHT) ? 1 : 0) - (dirs.has(B.DIR_LEFT) ? 1 : 0);
        const y = (dirs.has(B.DIR_DOWN) ? 1 : 0) - (dirs.has(B.DIR_UP) ? 1 : 0);
        if (x === 0 && y === 0)
            return 0;
        const deg = (Math.atan2(x, -y) * 180) / Math.PI; // 0 = north, clockwise
        return (Math.round(((deg + 360) % 360) / (360 / NUM_PETALS)) % NUM_PETALS) + 1;
    }
    /** Held directions from controller messages -> petal 1..8, or 0. */
    function petalFromHeld(held) {
        const x = (held.has("right") ? 1 : 0) - (held.has("left") ? 1 : 0);
        const y = (held.has("down") ? 1 : 0) - (held.has("up") ? 1 : 0);
        if (x === 0 && y === 0)
            return 0;
        const deg = (Math.atan2(x, -y) * 180) / Math.PI;
        return (Math.round(((deg + 360) % 360) / (360 / NUM_PETALS)) % NUM_PETALS) + 1;
    }
    // Unscaled size of the whole wheel (title + flower + control labels), for a given ring width.
    const wheelW = (ring) => flowerD(ring);
    const wheelH = (ring) => 880 + 2 * (ring - BASE_RING);
    /** Size and place the wheel in a window: fit, then apply the Size and Position settings. */
    function layoutFor(w, h, st, standalone, ring) {
        const WHEEL_W = wheelW(ring), WHEEL_H = wheelH(ring);
        const fit = Math.min(w / WHEEL_W, h / WHEEL_H);
        // In the separate keyboard window the window itself is sized and moved instead.
        const s = standalone ? fit : fit * Math.max(0.2, Math.min(1, st.size / 100));
        const freeX = w - WHEEL_W * s, freeY = h - WHEEL_H * s;
        const px = standalone ? 0 : st.posX, py = standalone ? 0 : st.posY;
        return { s, left: (freeX / 2) * (1 + px / 100), top: (freeY / 2) * (1 + py / 100) };
    }
    /**
     * Outside Big Picture, Steam + X opens a separate small "standalone keyboard"
     * window, sized and placed for Steam's keyboard (a wide strip at the bottom).
     * Resize it to fit the wheel and centre it near the bottom of the screen.
     * Steam does the same for its own keyboard with SteamClient.Window.ResizeTo/MoveTo.
     */
    function standaloneRect(win, st, ring) {
        const WHEEL_W = wheelW(ring), WHEEL_H = wheelH(ring);
        const scr = win.screen;
        const availW = scr.availWidth, availH = scr.availHeight;
        const left = scr.availLeft ?? 0, top = scr.availTop ?? 0;
        const size = Math.max(0.2, Math.min(1, st.size / 100));
        const s = Math.min((availH * 0.9) / WHEEL_H, (availW * 0.9) / WHEEL_W) * size;
        const w = Math.ceil(WHEEL_W * s), h = Math.ceil(WHEEL_H * s);
        return {
            width: w, height: h,
            left: Math.round(left + ((availW - w) / 2) * (1 + st.posX / 100)),
            top: Math.round(top + ((availH - h) / 2) * (1 + st.posY / 100)),
        };
    }
    function fitStandaloneWindow(win, st, ring) {
        if (!win)
            return;
        try {
            moveWindow(win, standaloneRect(win, st, ring));
        }
        catch (e) {
            console.debug("[daisywheel] resizing the keyboard window failed", e);
        }
    }
    /** Emoji indices shown in the current emoji view (empty for the category picker). */
    function emojiList(st) {
        if (st.view === "category") {
            const c = getCategories()[st.cat];
            return c ? categoryIndices(c) : [];
        }
        if (st.view === "most")
            return mostUsedIndices();
        if (st.view === "recent")
            return recentIndices();
        return [];
    }
    function WheelSurface({ manager, windowInstance }) {
        const [emoji, setEmoji] = SP_REACT.useState(null);
        const [centrePressed, setCentrePressed] = SP_REACT.useState(null);
        const anchor = SP_REACT.useRef(null);
        const [doc, setDoc] = SP_REACT.useState(null);
        const [dirs, setDirs] = SP_REACT.useState(new Set());
        const [setIndex, setSetIndex] = SP_REACT.useState(0);
        const [pressed, setPressed] = SP_REACT.useState(null); // "petal-slot"
        const [win, setWin] = SP_REACT.useState({ w: 1280, h: 800 });
        const settings = useSettings();
        // Font settings: this game's own, if it has any, else the general ones.
        const game = SP_REACT.useMemo(() => currentGame(windowInstance), [windowInstance]);
        const fontPrefs = fontFor(settings, game?.appid ?? null);
        const ring = ringFor(fontPrefs.wordSize);
        const ringRef = SP_REACT.useRef(ring);
        ringRef.current = ring;
        const [word, setWord] = SP_REACT.useState(""); // the word being typed, for prediction
        const [prevWord, setPrevWord] = SP_REACT.useState(""); // the last finished word, for next-word prediction
        const [sentenceStart, setSentenceStart] = SP_REACT.useState(true);
        const [rbHeld, setRbHeld] = SP_REACT.useState(false); // RB held: left stick picks a word
        const rbHeldRef = SP_REACT.useRef(false);
        const acceptRef = SP_REACT.useRef(() => false);
        const releaseRbRef = SP_REACT.useRef(() => { });
        const [rsDeg, setRsDeg] = SP_REACT.useState(null); // right stick direction, for picking a word
        SP_REACT.useEffect(() => subscribeRightStick(setRsDeg), []);
        const activityRef = SP_REACT.useRef(() => { });
        const [measured, setMeasured] = SP_REACT.useState(null);
        const standaloneRef = SP_REACT.useRef(false);
        const triggers = SP_REACT.useRef({ lt: false, rt: false });
        SP_REACT.useEffect(() => {
            const d = anchor.current?.ownerDocument ?? null;
            if (!d)
                return;
            ensureStyles(d);
            setDoc(d);
            const w = d.defaultView;
            let drawsElsewhere = false; // true when the wheel is in the floating window
            const resize = () => { if (!drawsElsewhere)
                setWin({ w: w.innerWidth, h: w.innerHeight }); };
            resize();
            w.addEventListener("resize", resize);
            // Colours of Steam's keyboard as currently themed (skins / CSS Loader themes).
            try {
                setMeasured(measureSteamTheme(d));
            }
            catch { /* ignore */ }
            // Separate keyboard window (Steam + X outside Big Picture): make it fit the wheel.
            // Steam sizes that window to its keyboard when it appears, so do it again shortly after.
            const timers = [];
            let standalone = false;
            try {
                standalone = !!windowInstance?.IsStandaloneKeyboardWindow?.();
            }
            catch { /* ignore */ }
            standaloneRef.current = standalone;
            let float = null;
            let stopFloat = () => { };
            if (standalone && settings.desktopFloat) {
                // Draw in our own see-through window and move Steam's boxed one off screen.
                float = openFloat(w, standaloneRect(w, settings.active, ringRef.current));
                if (float) {
                    drawsElsewhere = true;
                    const fd = float.document;
                    ensureStyles(fd);
                    try {
                        fd.documentElement.style.colorScheme = "dark";
                    }
                    catch { /* ignore */ }
                    setDoc(fd);
                    const fw = float;
                    const fresize = () => setWin({ w: fw.innerWidth, h: fw.innerHeight });
                    fresize();
                    fw.addEventListener("resize", fresize);
                    // Steam re-places its keyboard window when it appears and when it changes size.
                    const hide = () => hideOffscreen(w);
                    [0, 150, 500, 1500].forEach((ms) => timers.push(window.setTimeout(hide, ms)));
                    w.addEventListener("resize", hide);
                    stopFloat = () => {
                        fw.removeEventListener("resize", fresize);
                        w.removeEventListener("resize", hide);
                        try {
                            fw.close();
                        }
                        catch { /* ignore */ }
                    };
                }
            }
            if (standalone && !float)
                [0, 150, 500].forEach((ms) => timers.push(window.setTimeout(() => fitStandaloneWindow(w, settings.active, ringRef.current), ms)));
            return () => { w.removeEventListener("resize", resize); timers.forEach((t) => window.clearTimeout(t)); stopFloat(); };
        }, []);
        // Steam's keyboard area (its box, border and blur) still sits behind the wheel:
        // make it see-through while the wheel is shown, and put it back afterwards.
        SP_REACT.useEffect(() => {
            anchor.current?.setAttribute("data-daisywheel-anchor", "1");
            const start = anchor.current?.parentElement;
            if (!start)
                return;
            const chain = [];
            for (let el = start; el && el.tagName !== "BODY" && chain.length < 14; el = el.parentElement)
                chain.push(el);
            // Only up to the outermost element that belongs to Steam's keyboard.
            let top = -1;
            chain.forEach((el, i) => { if (/virtual ?keyboard|VirtualKeyboard|Keyboard/i.test(`${el.id} ${typeof el.className === "string" ? el.className : ""}`))
                top = i; });
            const targets = top >= 0 ? chain.slice(0, top + 1) : chain.slice(0, 3);
            const saved = targets.map((el) => el.getAttribute("style"));
            for (const el of targets) {
                for (const [k, v] of [["background", "transparent"], ["border-color", "transparent"], ["box-shadow", "none"], ["backdrop-filter", "none"], ["-webkit-backdrop-filter", "none"], ["filter", "none"]]) {
                    el.style.setProperty(k, v, "important");
                }
            }
            return () => targets.forEach((el, i) => { if (saved[i] === null)
                el.removeAttribute("style");
            else
                el.setAttribute("style", saved[i]); });
        }, [doc]);
        // Apply colour settings to the wheel's document.
        const palette = SP_REACT.useMemo(() => paletteFor(settings, measured), [settings, measured]);
        SP_REACT.useEffect(() => {
            if (!doc)
                return;
            let el = doc.getElementById("daisywheel-theme");
            if (!el) {
                el = doc.createElement("style");
                el.id = "daisywheel-theme";
                doc.head.appendChild(el);
            }
            el.textContent = paletteCss(palette);
        }, [doc, palette]);
        // ---- in use / idle: after `idleAfter` seconds without input, switch to the idle look.
        const [idle, setIdle] = SP_REACT.useState(false);
        const idleTimer = SP_REACT.useRef(undefined);
        const activity = () => {
            setIdle(false);
            window.clearTimeout(idleTimer.current);
            const st = settingsRef.current;
            if (st.idleEnabled)
                idleTimer.current = window.setTimeout(() => setIdle(true), Math.max(1, st.idleAfter) * 1000);
        };
        const settingsRef = SP_REACT.useRef(settings);
        settingsRef.current = settings;
        SP_REACT.useEffect(() => { activity(); return () => window.clearTimeout(idleTimer.current); }, [settings.idleEnabled, settings.idleAfter]);
        activityRef.current = activity;
        const look = settings.idleEnabled && idle ? settings.idle : settings.active;
        // The separate keyboard window is sized for the "in use" look.
        const a = settings.active;
        SP_REACT.useEffect(() => {
            if (doc && standaloneRef.current)
                fitStandaloneWindow(doc.defaultView, a, ring);
        }, [doc, a.size, a.posX, a.posY, ring]);
        // In that window, an idle look shrinks/fades the wheel inside the window instead.
        const layout = standaloneRef.current && look !== a
            ? layoutFor(win.w, win.h, { ...look, posX: look.posX, posY: look.posY, size: Math.min(100, (look.size / Math.max(1, a.size)) * 100) }, false, ring)
            : layoutFor(win.w, win.h, look, standaloneRef.current, ring);
        // Directions come from Steam's controller messages (press + release for each
        // direction, so diagonals work). If those aren't available, fall back to
        // menu-navigation events, which only report presses: the last direction is
        // kept until no direction event has arrived for a moment.
        const useMsgs = SP_REACT.useRef(isAvailable()).current;
        const [heldDirs, setHeldDirs] = SP_REACT.useState(new Set());
        // D-pad = arrow keys (with repeat while held); left stick = petals.
        const dpadRef = SP_REACT.useRef(() => { });
        SP_REACT.useEffect(() => (useMsgs ? subscribeDirections((h) => { setHeldDirs(new Set(h)); activityRef.current(); }, (dir, down) => dpadRef.current(dir, down)) : undefined), []);
        const navTimer = SP_REACT.useRef(undefined);
        const petal = SP_REACT.useMemo(() => (useMsgs ? petalFromHeld(heldDirs) : petalFromDirs(dirs)), [heldDirs, dirs]);
        const symbols = SYMBOL_SETS[setIndex];
        // ---- what the flower shows
        const list = SP_REACT.useMemo(() => (emoji ? emojiList(emoji) : []), [emoji]);
        const pages = Math.max(1, Math.ceil(list.length / PAGE));
        const cats = SP_REACT.useMemo(() => getCategories(), []);
        const petals = SP_REACT.useMemo(() => {
            if (!emoji)
                return Array.from({ length: NUM_PETALS }, (_, i) => ({ items: symbols.slice(i * 4, i * 4 + 4) }));
            if (emoji.view === "picker") {
                return cats.slice(0, NUM_PETALS).map((c) => ({ icon: c.icon ? SP_REACT.createElement(c.icon, {}) : c.fallback }));
            }
            const start = emoji.page * PAGE;
            return Array.from({ length: NUM_PETALS }, (_, i) => ({
                items: [0, 1, 2, 3].map((j) => { const idx = list[start + i * 4 + j]; return idx === undefined ? "" : emojiText(idx); }),
            }));
        }, [emoji, symbols, list, cats]);
        const title = SP_REACT.useMemo(() => {
            if (!emoji)
                return "";
            if (!emojiAvailable())
                return "Emoji aren't available in this Steam version";
            const pg = pages > 1 ? `  ${emoji.page + 1}/${pages}` : "";
            if (emoji.view === "picker")
                return "Emoji · Categories";
            if (emoji.view === "category")
                return `Emoji · ${cats[emoji.cat]?.name ?? ""}${pg}`;
            if (emoji.view === "most")
                return list.length ? `Emoji · Most used${pg}` : "Emoji · Most used (none yet)";
            return list.length ? `Emoji · Recently used${pg}` : "Emoji · Recently used (none yet)";
        }, [emoji, pages, list, cats]);
        const send = (key) => {
            try {
                manager?.HandleVirtualKeyDown?.(key);
            }
            catch (e) {
                console.error("[daisywheel] HandleVirtualKeyDown failed", e);
            }
        };
        // ---- word prediction: track the word being typed (state is declared above).
        /** A word was finished (by a space, punctuation, Enter, or picking a suggestion). */
        const finishWord = (w, endsSentence) => {
            if (w) {
                if (w.length > 1)
                    learnWord(w);
                learnNext(sentenceStart ? "" : prevWord, w);
                setPrevWord(w);
            }
            setSentenceStart(endsSentence || (!w && sentenceStart));
            setWord("");
        };
        const typeText = (t) => {
            send(t);
            if (/^[A-Za-z0-9']$/.test(t))
                setWord((w) => (w + t).slice(-40));
            else
                finishWord(word, t === "Enter" || /^[.!?]$/.test(t));
        };
        const backspace = () => { send("Backspace"); setWord((w) => w.slice(0, -1)); };
        // Up to 8 suggestions, one per petal direction (most likely at the top, then clockwise).
        const suggestions = SP_REACT.useMemo(() => (emoji ? [] : word ? predictTop(word, NUM_PETALS) : predictNext(prevWord, sentenceStart, NUM_PETALS)), [word, emoji, prevWord, sentenceStart]);
        // Which word is picked: right stick if Steam reports it; otherwise the left
        // stick while RB is held; otherwise the top (most likely) one.
        const rsSlot = rsDeg === null ? null : Math.round(rsDeg / (360 / NUM_PETALS)) % NUM_PETALS;
        const pointSlot = rsSlot ?? (rbHeld && petal ? petal - 1 : null);
        const chosen = suggestions.length ? (pointSlot !== null && pointSlot < suggestions.length ? pointSlot : 0) : -1;
        /** RB: take the word the right stick points at (or the top one); with no suggestions, a space. */
        const acceptSuggestion = () => {
            const w = suggestions[chosen];
            if (!w)
                return false;
            send((word ? w.slice(word.length) : w) + " ");
            finishWord(w, false);
            return true;
        };
        acceptRef.current = acceptSuggestion;
        const releaseRb = () => {
            if (!rbHeldRef.current)
                return;
            rbHeldRef.current = false;
            setRbHeld(false);
            acceptRef.current();
        };
        releaseRbRef.current = releaseRb;
        // ---- key repeat: holding a typing button repeats it, like a keyboard key.
        const REPEAT_DELAY = 450, REPEAT_EVERY = 70, REPEAT_MAX_MS = 20000;
        const repeat = SP_REACT.useRef(null);
        const stopRepeat = (btn) => {
            const r = repeat.current;
            if (!r || (btn !== undefined && r.btn !== btn))
                return;
            window.clearTimeout(r.delay);
            window.clearInterval(r.every);
            repeat.current = null;
        };
        const startRepeat = (btn, action) => {
            stopRepeat();
            const r = { btn, started: Date.now() };
            r.delay = window.setTimeout(() => {
                r.every = window.setInterval(() => {
                    if (Date.now() - r.started > REPEAT_MAX_MS) {
                        stopRepeat();
                        return;
                    } // safety net
                    action();
                }, REPEAT_EVERY);
            }, REPEAT_DELAY);
            repeat.current = r;
        };
        const DPAD_KEY = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
        const DPAD_ID = { up: 101, down: 102, left: 103, right: 104 };
        dpadRef.current = (dir, down) => {
            activity();
            if (down) {
                doAndRepeat(DPAD_ID[dir], () => { send(DPAD_KEY[dir]); setWord(""); setPrevWord(""); setSentenceStart(false); });
            }
            else
                stopRepeat(DPAD_ID[dir]);
        };
        /** Do it now, and keep doing it while the button is held. */
        const doAndRepeat = (btn, action) => { action(); startRepeat(btn, action); };
        // Releases come from Steam's raw controller messages as well as menu events,
        // so a repeat never gets stuck.
        const NAV_TO_RAW = { [B.OK]: RAW.A, [B.CANCEL]: RAW.B, [B.SECONDARY]: RAW.X, [B.OPTIONS]: RAW.Y, [B.BUMPER_LEFT]: RAW.LB, [B.BUMPER_RIGHT]: RAW.RB };
        SP_REACT.useEffect(() => {
            const off = subscribeButtons((action, isDown) => {
                if (action === RAW.RB && !isDown)
                    releaseRbRef.current();
                const r = repeat.current;
                if (r && !isDown && NAV_TO_RAW[r.btn] === action)
                    stopRepeat();
            });
            return () => { off(); stopRepeat(); };
        }, []);
        const updateSet = () => {
            const t = triggers.current;
            setSetIndex(t.lt ? 2 : t.rt ? 1 : 0);
        };
        const turnPage = (delta) => {
            setEmoji((st) => (st && st.view !== "picker" ? { ...st, page: (st.page + delta + pages) % pages } : st));
        };
        const nextMode = (st) => {
            if (st.view === "picker" || st.view === "category")
                return { view: "most", cat: st.cat, page: 0 };
            if (st.view === "most")
                return { view: "recent", cat: st.cat, page: 0 };
            return { view: "picker", cat: st.cat, page: 0 };
        };
        const onDown = (evt) => {
            const btn = evt?.detail?.button;
            activity();
            if (evt?.detail?.is_repeat && (btn in FACE_TO_SLOT || btn === B.BUMPER_LEFT || btn === B.BUMPER_RIGHT)) {
                // Steam's own repeats: we do our own, so just swallow these.
                evt.stopPropagation?.();
                evt.preventDefault?.();
                return;
            }
            if (repeat.current && repeat.current.btn !== btn)
                stopRepeat(); // a new button stops the old repeat
            if (btn in FACE_TO_SLOT && !petal) {
                // Centre circle (stick centred): A space, B exit/back, X Enter, Y emoji/mode.
                if (btn === B.OK) {
                    doAndRepeat(btn, () => typeText(" "));
                    setCentrePressed("bottom");
                }
                else if (btn === B.CANCEL) {
                    if (emoji)
                        setEmoji(null); // back to the letters
                    else {
                        try {
                            manager?.SetVirtualKeyboardHidden?.();
                        }
                        catch { /* ignore */ }
                    }
                    setCentrePressed("right");
                }
                else if (btn === B.SECONDARY) {
                    typeText("Enter");
                    setCentrePressed("left");
                }
                else if (btn === B.OPTIONS) {
                    setEmoji((st) => (st ? nextMode(st) : { view: "picker", cat: 0, page: 0 }));
                    setCentrePressed("top");
                }
            }
            else if (btn in FACE_TO_SLOT) {
                const slot = FACE_TO_SLOT[btn];
                if (!emoji) {
                    const sym = symbols[(petal - 1) * 4 + slot];
                    if (sym) {
                        doAndRepeat(btn, () => typeText(sym));
                        setPressed(`${petal}-${slot}`);
                    }
                }
                else if (emoji.view === "picker") {
                    if (petal - 1 < cats.length)
                        setEmoji({ view: "category", cat: petal - 1, page: 0 });
                }
                else {
                    const idx = list[emoji.page * PAGE + (petal - 1) * 4 + slot];
                    if (idx !== undefined) {
                        const text = emojiText(idx);
                        doAndRepeat(btn, () => typeText(text));
                        noteUsed(idx);
                        setPressed(`${petal}-${slot}`);
                    }
                }
            }
            else if (btn >= B.DIR_UP && btn <= B.DIR_RIGHT) {
                if (!useMsgs) {
                    setDirs(new Set([btn]));
                    window.clearTimeout(navTimer.current);
                    navTimer.current = window.setTimeout(() => setDirs(new Set()), 700);
                }
            }
            else if (btn === B.BUMPER_LEFT) {
                doAndRepeat(btn, backspace);
            }
            else if (btn === B.BUMPER_RIGHT) {
                // With suggestions: hold RB (optionally point the left stick at a word), release to type it.
                if (suggestions.length) {
                    rbHeldRef.current = true;
                    setRbHeld(true);
                }
                else
                    doAndRepeat(btn, () => typeText(" "));
            }
            else if (btn === B.TRIGGER_LEFT) {
                if (emoji)
                    turnPage(-1);
                else {
                    triggers.current.lt = true;
                    updateSet();
                }
            }
            else if (btn === B.TRIGGER_RIGHT) {
                if (emoji)
                    turnPage(1);
                else {
                    triggers.current.rt = true;
                    updateSet();
                }
            }
            else if (btn === B.START) {
                typeText("Enter");
            }
            else if (btn === B.SELECT) {
                try {
                    manager?.SetVirtualKeyboardHidden?.();
                }
                catch { /* ignore */ }
            }
            else {
                return; // let Steam handle everything else (Steam button, QAM, ...)
            }
            evt.stopPropagation?.();
            evt.preventDefault?.();
        };
        const onUp = (evt) => {
            const btn = evt?.detail?.button;
            activity();
            stopRepeat(btn);
            if (btn in FACE_TO_SLOT) {
                setPressed(null);
                setCentrePressed(null);
            }
            else if (btn === B.BUMPER_RIGHT)
                releaseRb();
            else if (btn === B.BUMPER_LEFT) ;
            else if (btn >= B.DIR_UP && btn <= B.DIR_RIGHT) {
                if (!useMsgs)
                    setDirs((d) => { const n = new Set(d); n.delete(btn); return n; });
            }
            else if (btn === B.TRIGGER_LEFT) {
                triggers.current.lt = false;
                updateSet();
            }
            else if (btn === B.TRIGGER_RIGHT) {
                triggers.current.rt = false;
                updateSet();
            }
            else
                return;
            evt.stopPropagation?.();
        };
        // B is a typing button here, so stop Steam treating it as "back".
        const swallow = (evt) => { evt?.stopPropagation?.(); evt?.preventDefault?.(); return true; };
        // Steam's own radial menu blocks navigation by returning true from these.
        const stay = () => true;
        const view = (SP_JSX.jsx(WheelView, { ring: ring, wordSize: fontPrefs.wordSize, fontFamily: fontCss(fontPrefs.font), petal: rbHeld && rsSlot === null ? -1 : petal, petals: petals, pressed: pressed, layout: layout, opacity: look.opacity, centre: emoji ? centreEmoji() : centreMain(), centrePressed: centrePressed, controls: emoji ? CONTROLS_EMOJI : suggestions.length ? CONTROLS_WORDS : CONTROLS_MAIN, showHints: settings.showHints, words: suggestions, chosenWord: chosen, title: title, emojiMode: !!emoji }));
        return (SP_JSX.jsx(DFL.Focusable, { ref: anchor, ...{ focusable: true }, autoFocus: true, noFocusRing: true, onButtonDown: onDown, onButtonUp: onUp, onCancelButton: swallow, onCancel: swallow, onOKButton: swallow, onSecondaryButton: swallow, onOptionsButton: swallow, ...{ onMoveUp: stay, onMoveDown: stay, onMoveLeft: stay, onMoveRight: stay }, style: { width: 1, height: 1, opacity: 0, outline: "none" }, children: doc ? SP_REACTDOM.createPortal(view, doc.body) : null }));
    }
    /** The original DaisywheelJS markup (View/Modal/Wheel/Input/Flower/Petal/Button/Controls) plus the centre circle. */
    function WheelView({ ring = BASE_RING, wordSize = BASE_WORD, fontFamily, petal, petals, pressed, layout, opacity = 100, centre = centreMain(), centrePressed = null, controls = CONTROLS_MAIN, showHints = true, words = [], chosenWord = -1, title = "", emojiMode = false }) {
        return (SP_JSX.jsx("div", { id: "daisywheel-js", className: emojiMode ? "emoji-mode" : "", style: { visibility: "visible", opacity: 1, ...(fontFamily ? { fontFamily } : {}) }, children: SP_JSX.jsx("div", { id: "daisywheel-modal-overlay", children: SP_JSX.jsx("div", { id: "daisywheel-modal-container", children: SP_JSX.jsx("div", { id: "daisywheel-modal", style: { left: layout.left, top: layout.top, width: wheelW(ring), transform: `scale(${layout.s})` }, children: SP_JSX.jsxs("div", { id: "daisywheel", style: { opacity: Math.max(0.1, Math.min(1, opacity / 100)) }, children: [SP_JSX.jsx("div", { id: "daisywheel-input-container", children: SP_JSX.jsx("div", { id: "daisywheel-mode-title", children: title || "\u00a0" }) }), SP_JSX.jsxs("div", { id: "daisywheel-flower-wrap", style: { width: flowerD(ring) }, children: [showHints ? SP_JSX.jsx(ShoulderLabels, { controls: controls, ring: ring }) : null, words.length ? SP_JSX.jsx(RingWords, { words: words, chosen: chosenWord, ring: ring, fontSize: wordSize }) : null, SP_JSX.jsxs("div", { id: "daisywheel-flower", style: { borderWidth: ring }, children: [petals.map((content, i) => (SP_JSX.jsx("div", { className: "petal-container " + (petal === i + 1 ? "selected" : ""), children: SP_JSX.jsx("div", { className: "petal ", children: SP_JSX.jsx("div", { className: "petal-inner", children: SP_JSX.jsx("div", { className: "buttons", children: "icon" in content ? (SP_JSX.jsx("div", { className: "petal-icon", children: content.icon })) : (["left", "top", "right", "bottom"].map((pos, j) => {
                                                                    const s = content.items[j] ?? "";
                                                                    const isPressed = !!s && pressed === `${i + 1}-${j}`;
                                                                    return (SP_JSX.jsx("div", { className: `button button-${pos} ${isPressed ? "pressed" : ""}`, style: { opacity: s ? 1 : 0.5 }, children: s }, pos));
                                                                })) }) }) }) }, i))), SP_JSX.jsx("div", { id: "daisywheel-centre", className: petal === 0 ? "selected" : "", children: SP_JSX.jsx("div", { className: "buttons", children: centre.map(([pos, icon]) => (SP_JSX.jsx("div", { className: `button button-${pos} centre-icon ${centrePressed === pos ? "pressed" : ""}`, children: icon }, pos))) }) })] })] })] }) }) }) }) }));
    }

    /** Error reporting: keeps the last error for the panel and writes it to the plugin log. */

    let sink = () => { };
    const lastErrors = [];
    function report(where, e) {
        const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e);
        console.error(`[daisywheel] ${where}:`, e);
        lastErrors.push(`${where}: ${msg.split("\n")[0]}`);
        if (lastErrors.length > 5)
            lastErrors.shift();
        try {
            Promise.resolve(sink(where, msg)).catch(() => { });
        }
        catch { /* ignore */ }
    }
    /** Catches render errors in its children; shows `fallback` instead. */
    class Boundary extends SP_REACT.Component {
        constructor() {
            super(...arguments);
            this.state = { failed: false };
        }
        static getDerivedStateFromError() {
            return { failed: true };
        }
        componentDidCatch(e) {
            report(this.props.where, e);
        }
        render() {
            if (this.state.failed)
                return this.props.fallback ? this.props.fallback() : null;
            return this.props.children ?? null;
        }
    }

    /**
     * steamHooks.ts — swaps the drawing of Steam's on-screen keyboard for the daisywheel.
     *
     * How Steam's keyboard works (from the Deck's sp.js / virtualkeyboard.js):
     *   - Each Steam window has a VirtualKeyboardManager that decides WHEN the
     *     keyboard is shown, which text field it types into, switches the
     *     controller to the keyboard action set, and sends text to the focused
     *     app (HandleVirtualKeyDown -> SteamClient.Input.ControllerKeyboardSendText).
     *   - A React class component (module "VirtualKeyboard" in virtualkeyboard.js)
     *     only DRAWS the keys and turns controller buttons into key presses.
     *
     * We leave the manager alone (so Steam + X, focus, games, dismissing etc. all
     * keep working) and replace only that component's render() with the wheel.
     * Turning the plugin off restores the original render().
     *
     * Finding the component: it isn't exported directly, so we catch it the first
     * time Steam creates an element of it (by wrapping Steam's jsx() function),
     * with a fallback that finds a mounted keyboard through React's fiber tree.
     */

    let keyboardClass = null;
    let origRender = null;
    let origDidMount = null;
    let origDidUpdate = null;
    let enabled = true;
    const liveInstances = new Set();
    const cleanups = [];
    const listeners = new Set();
    const hookStatus = {
        found: false,
        foundBy: "",
        jsxModulesPatched: 0,
        error: "",
    };
    function notify() {
        listeners.forEach((l) => { try {
            l();
        }
        catch { /* ignore */ } });
    }
    function isKeyboardClass(t) {
        const p = t?.prototype;
        return !!p && typeof p.render === "function"
            && typeof p.OnGamepadButtonDown === "function"
            && typeof p.StartControllerInputWatchdogTimer === "function";
    }
    function refreshInstances() {
        liveInstances.forEach((inst) => { try {
            inst.forceUpdate();
        }
        catch { /* ignore */ } });
    }
    function patchKeyboardClass(cls, how) {
        if (keyboardClass)
            return;
        keyboardClass = cls;
        const proto = cls.prototype;
        origRender = proto.render;
        origDidMount = proto.componentDidMount;
        origDidUpdate = proto.componentDidUpdate;
        const origWillUnmount = proto.componentWillUnmount;
        proto.render = function () {
            liveInstances.add(this);
            // X in the centre circle switches this keyboard to Steam's own until it closes.
            if (!enabled || this.__daisyNative)
                return origRender.call(this);
            const inst = this;
            // If the wheel ever fails to draw, show Steam's own keyboard instead of nothing.
            return SP_REACT.createElement(Boundary, { where: "wheel", fallback: () => origRender.call(this) }, SP_REACT.createElement(WheelSurface, {
                manager: this.props.VirtualKeyboardManager,
                windowInstance: this.props.windowInstance,
                onUseNative: () => {
                    inst.__daisyNative = true;
                    // Steam's keyboard sets itself up when it mounts; it was mounted as the
                    // wheel, so run its clean-up and set-up again now that it really renders.
                    inst.forceUpdate(() => {
                        try {
                            origWillUnmount?.call(inst);
                        }
                        catch { /* ignore */ }
                        try {
                            origDidMount?.call(inst);
                        }
                        catch (e) {
                            console.debug("[daisywheel] native didMount:", e);
                        }
                    });
                },
            }));
        };
        // The original lifecycle methods expect the original DOM (refs). They also
        // switch the controller to Steam's keyboard action set, which we want, so
        // keep running them but don't let a missing ref break the keyboard.
        proto.componentDidMount = function (...a) {
            liveInstances.add(this);
            try {
                return origDidMount?.apply(this, a);
            }
            catch (e) {
                if (enabled)
                    console.debug("[daisywheel] didMount (ignored):", e);
                else
                    throw e;
            }
        };
        proto.componentDidUpdate = function (...a) {
            try {
                return origDidUpdate?.apply(this, a);
            }
            catch (e) {
                if (enabled)
                    console.debug("[daisywheel] didUpdate (ignored):", e);
                else
                    throw e;
            }
        };
        proto.componentWillUnmount = function (...a) {
            liveInstances.delete(this);
            try {
                return origWillUnmount?.apply(this, a);
            }
            catch (e) {
                console.debug("[daisywheel] willUnmount (ignored):", e);
            }
        };
        cleanups.push(() => {
            proto.render = origRender;
            proto.componentDidMount = origDidMount;
            proto.componentDidUpdate = origDidUpdate;
            proto.componentWillUnmount = origWillUnmount;
            refreshInstances();
            keyboardClass = null;
        });
        hookStatus.found = true;
        hookStatus.foundBy = how;
        console.log("[daisywheel] keyboard component patched via", how);
        refreshInstances();
        notify();
    }
    // --- method 1: wrap Steam's jsx() until the keyboard class goes through it
    function getWebpackRequire() {
        let req;
        const chunks = window.webpackChunksteamui;
        if (!chunks)
            return null;
        chunks.push([[Symbol("daisywheel")], {}, (r) => { req = r; }]);
        return req;
    }
    function patchJsxRuntimes() {
        const req = getWebpackRequire();
        const targets = new Set();
        const sp = window.SP_JSX;
        if (sp && typeof sp.jsx === "function")
            targets.add(sp);
        const isRuntime = (ex) => ex && typeof ex.jsx === "function" && typeof ex.jsxs === "function" && ex.Fragment;
        if (req?.c) {
            // Already-loaded modules only: never run a module Steam hasn't loaded itself.
            for (const id of Object.keys(req.c)) {
                try {
                    const ex = req.c[id]?.exports;
                    if (isRuntime(ex))
                        targets.add(ex);
                }
                catch { /* ignore */ }
            }
        }
        else if (req?.m) {
            // No module cache on this Steam build (Windows): load only the module that
            // DEFINES the jsx runtime (it assigns .jsxs = ...), not the thousands that use it.
            for (const id of Object.keys(req.m)) {
                let source = "";
                try {
                    source = Function.prototype.toString.call(req.m[id]);
                }
                catch {
                    continue;
                }
                if (source.length > 20000 || !/\.jsxs\s*=/.test(source) || !/Fragment/.test(source))
                    continue;
                try {
                    const ex = req(id);
                    if (isRuntime(ex))
                        targets.add(ex);
                }
                catch { /* ignore */ }
            }
        }
        for (const mod of targets) {
            for (const fnName of ["jsx", "jsxs"]) {
                const orig = mod[fnName];
                if (typeof orig !== "function" || orig.__daisyWrapped)
                    continue;
                const wrapped = function (type, ...rest) {
                    if (!keyboardClass && typeof type === "function" && isKeyboardClass(type)) {
                        try {
                            patchKeyboardClass(type, "jsx");
                        }
                        catch (e) {
                            hookStatus.error = String(e);
                        }
                    }
                    return orig.call(this, type, ...rest);
                };
                wrapped.__daisyWrapped = true;
                try {
                    mod[fnName] = wrapped;
                    hookStatus.jsxModulesPatched++;
                    cleanups.push(() => { try {
                        if (mod[fnName] === wrapped)
                            mod[fnName] = orig;
                    }
                    catch { /* ignore */ } });
                }
                catch { /* read-only export; skip */ }
            }
        }
    }
    // --- method 2: find an already-mounted keyboard through React's fiber tree.
    // After a reboot Steam may mount its keyboard before the plugin loads and then
    // only hide/show it, so method 1 never sees it being created. The element with
    // id "virtual keyboard" is a wrapper ABOVE the keyboard component, so search
    // down from it (and, failing that, the whole React tree of the document).
    function fiberOf(el) {
        if (!el)
            return null;
        const key = Object.keys(el).find((k) => k.startsWith("__reactFiber") || k.startsWith("__reactContainer"));
        return key ? el[key] : null;
    }
    function searchFiber(root, limit) {
        const stack = [root];
        let n = 0;
        while (stack.length && n++ < limit) {
            const f = stack.pop();
            if (!f)
                continue;
            if (typeof f.type === "function" && isKeyboardClass(f.type))
                return f;
            if (f.sibling)
                stack.push(f.sibling);
            if (f.child)
                stack.push(f.child);
        }
        return null;
    }
    function findInDocument(doc) {
        // Cheap: only look when Steam's keyboard wrapper is actually on the page.
        const kb = doc.getElementById("virtual keyboard");
        if (!kb)
            return false;
        const hit = searchFiber(fiberOf(kb), 3000);
        if (!hit)
            return false;
        if (hit.stateNode)
            liveInstances.add(hit.stateNode);
        patchKeyboardClass(hit.type, "fiber");
        return true;
    }
    function startFiberFallback() {
        const scan = () => {
            if (keyboardClass)
                return;
            const docs = new Set([document]);
            try {
                const sp = DFL.findSP();
                if (sp?.document)
                    docs.add(sp.document);
            }
            catch { /* ignore */ }
            try {
                const popups = window.g_PopupManager?.m_mapPopups;
                popups?.forEach?.((p) => { const d = p?.m_popup?.document; if (d)
                    docs.add(d); });
            }
            catch { /* ignore */ }
            for (const d of docs) {
                try {
                    if (findInDocument(d))
                        return;
                }
                catch (e) {
                    hookStatus.error = "fiber: " + String(e);
                }
            }
        };
        const id = setInterval(scan, 500);
        cleanups.push(() => clearInterval(id));
        scan();
    }
    function installHooks() {
        try {
            patchJsxRuntimes();
        }
        catch (e) {
            hookStatus.error = "jsx: " + String(e);
        }
        startFiberFallback();
        notify();
    }
    function uninstallHooks() {
        while (cleanups.length) {
            try {
                cleanups.pop()();
            }
            catch { /* ignore */ }
        }
        hookStatus.found = false;
        notify();
    }
    function setWheelEnabled(on) {
        enabled = on;
        refreshInstances();
        notify();
    }

    /**
     * pc.tsx — Windows Steam Big Picture entry. Injected into Steam's
     * SharedJSContext over the CEF debugger by inject.ps1. Same wheel and hook as
     * the Deck plugin, without Decky.
     *
     * Control from the injector (or the CEF console):
     *   window.__daisywheelPC.setEnabled(false|true)   // Steam's keyboard / wheel
     *   window.__daisywheelPC.uninstall()              // remove completely
     */
    const w = window;
    const KEY = "daisywheel.enabled";
    if (w.__daisywheelPC) {
        try {
            w.__daisywheelPC.uninstall();
        }
        catch { /* ignore */ }
    }
    installHooks();
    let on = true;
    try {
        on = localStorage.getItem(KEY) !== "false";
    }
    catch { /* ignore */ }
    setWheelEnabled(on);
    if (w.__daisywheelPCSettings)
        loadSettings(w.__daisywheelPCSettings);
    w.__daisywheelPC = {
        version: "0.10.0-pc",
        /** What is drawn behind the wheel (only while it is open). */
        diag() { return wheelDiag(); },
        /** The running game (its app id is the key for per-game fonts in the settings file). */
        game() { return currentGame(); },
        setEnabled(v) {
            setWheelEnabled(v);
            try {
                localStorage.setItem(KEY, String(v));
            }
            catch { /* ignore */ }
            return v;
        },
        /** Settings from daisywheel-settings.json (sent by inject.ps1). */
        applySettings(s) {
            loadSettings(s);
            return getSettings();
        },
        status() {
            return { ...hookStatus, enabled: on, errors: [...lastErrors] };
        },
        uninstall() {
            uninstallHooks();
            delete w.__daisywheelPC;
        },
    };
    console.log("[daisywheel] PC build injected");

})();
