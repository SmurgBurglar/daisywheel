// Builds dist-pc/daisywheel-pc.js: one self-contained script injected into
// Steam's SharedJSContext on Windows (no Decky). React etc. come from Steam
// via the globals set up by src/pcShim.ts.
import typescript from "@rollup/plugin-typescript";
import commonjs from "@rollup/plugin-commonjs";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import replace from "@rollup/plugin-replace";
import externalGlobals from "rollup-plugin-external-globals";

export default {
  input: "src/pc.tsx",
  plugins: [
    typescript({ tsconfig: "./tsconfig.json", outDir: "dist-pc", sourceMap: false }),
    commonjs(),
    nodeResolve({ browser: true }),
    externalGlobals({ react: "SP_REACT", "react/jsx-runtime": "SP_JSX", "react-dom": "SP_REACTDOM", "@decky/ui": "DFL" }),
    replace({ preventAssignment: true, "process.env.NODE_ENV": JSON.stringify("production") }),
  ],
  external: ["react", "react-dom", "react/jsx-runtime", "@decky/ui"],
  output: { file: "dist-pc/daisywheel-pc.js", format: "iife", sourcemap: false },
};
