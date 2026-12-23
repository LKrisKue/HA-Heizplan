/* Baut Panel und Karte nach custom_components/heating_manager/frontend/.
 * Die Ergebnisse gehören ins Repository: Der Marketplace (HACS) lädt sie unverändert herunter.
 * Die Version kommt aus manifest.json. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const component = "../custom_components/heating_manager";
const { version } = JSON.parse(readFileSync(here(`${component}/manifest.json`), "utf8"));

const options = {
  absWorkingDir: here("."),
  entryPoints: {
    "heating-manager-card": "src/card/index.ts",
    "heating-manager-panel": "src/panel/index.ts",
  },
  outdir: here(`${component}/frontend`),
  bundle: true,
  format: "esm",
  target: "es2021",
  minify: true,
  charset: "utf8",
  legalComments: "eof",
  define: { __VERSION__: JSON.stringify(version) },
  banner: { js: "/* Automatisch gebaut aus frontend/src – nicht von Hand ändern. */" },
  logLevel: "info",
};

if (process.argv.includes("--watch")) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  await esbuild.build(options);
}
