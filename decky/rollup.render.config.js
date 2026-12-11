// Builds render/render.js: the page that draws the README pictures (src/readmeRender.tsx), with React
// bundled in. Run render-readme.sh to build it and take the screenshots into ../docs/images.
import typescript from "@rollup/plugin-typescript";
import commonjs from "@rollup/plugin-commonjs";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import replace from "@rollup/plugin-replace";
import externalGlobals from "rollup-plugin-external-globals";
export default {
  input: "src/readmeRender.tsx",
  plugins: [
    typescript({ tsconfig: "./tsconfig.json", outDir: "render", sourceMap: false }),
    nodeResolve({ browser: true }),
    commonjs(),
    replace({ preventAssignment: true, "process.env.NODE_ENV": JSON.stringify("production") }),
    externalGlobals({ "@decky/ui": "DFL" }),
  ],
  external: ["@decky/ui"],
  output: { file: "render/render.js", format: "iife" },
  onwarn: (w, warn) => { if (w.code !== "MODULE_LEVEL_DIRECTIVE" && w.code !== "THIS_IS_UNDEFINED") warn(w); },
};
