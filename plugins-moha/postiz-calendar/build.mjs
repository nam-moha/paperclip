import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const plugins = path.resolve(here, "../../packages/plugins");
// Mượn esbuild của plugin có sẵn, vì thư mục này nằm ngoài pnpm workspace.
const esbuild = createRequire(path.join(plugins, "plugin-workspace-diff/package.json"))("esbuild");
const common = { absWorkingDir: here, bundle: true, format: "esm", target: "es2022", logLevel: "info" };

await esbuild.build({
  ...common,
  entryPoints: ["src/manifest.ts", "src/worker.ts"],
  outdir: "dist",
  platform: "node",
  alias: { "@paperclipai/plugin-sdk": path.join(plugins, "sdk/dist/index.js") },
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
});
await esbuild.build({
  ...common,
  entryPoints: { index: "src/ui.tsx" },
  outdir: "dist/ui",
  platform: "browser",
  jsx: "automatic",
  external: ["react", "react-dom", "react/jsx-runtime", "@paperclipai/plugin-sdk/ui"],
});
