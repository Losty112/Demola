// Copies MapLibre's web worker next to the app (public/vendor/), where the browser can load it.
// The bundler cannot follow MapLibre's computed worker URL, so the map sets this URL explicitly
// (components/maps/BaseMap.tsx). Runs before `dev` and `build`; the copy is not committed.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/vendor", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/vendor/maplibre-gl-worker.mjs");
