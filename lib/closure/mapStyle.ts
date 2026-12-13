import type { StyleSpecification } from "maplibre-gl";
import { MAP_ATTRIBUTION, MAP_GLYPHS, MAP_LAND, SHORTBREAD_TILES } from "./geo";

/**
 * A light, quiet basemap for OpenStreetMap's Shortbread vector tiles: land, water, parks, buildings,
 * streets and district names. Kept pale on purpose so the hospital markers on top stay the focus.
 * Layer and field names follow the Shortbread schema (https://shortbread-tiles.org/schema/).
 */
const SRC = "shortbread";
const GREEN = ["forest", "wood", "park", "grass", "meadow", "village_green", "recreation_ground", "garden", "allotments", "cemetery", "grave_yard", "heath", "scrub", "golf_course", "playground", "farmland", "orchard", "vineyard"];
const MAJOR = ["motorway", "trunk", "primary"];
const MID = ["secondary", "tertiary"];
const MINOR = ["unclassified", "residential", "living_street", "pedestrian", "service"];

const width = (base: number) => ["interpolate", ["exponential", 1.5], ["zoom"], 9, base * 0.4, 12, base, 15, base * 3] as unknown as number;

export const SHORTBREAD_LIGHT: StyleSpecification = {
  version: 8,
  name: "Shortbread light",
  glyphs: MAP_GLYPHS,
  sources: {
    [SRC]: { type: "vector", tiles: [SHORTBREAD_TILES], minzoom: 0, maxzoom: 14, attribution: MAP_ATTRIBUTION },
  },
  layers: [
    { id: "background", type: "background", paint: { "background-color": MAP_LAND } },
    { id: "ocean", type: "fill", source: SRC, "source-layer": "ocean", paint: { "fill-color": "#c6dcf0" } },
    { id: "land-green", type: "fill", source: SRC, "source-layer": "land", filter: ["in", ["get", "kind"], ["literal", GREEN]], paint: { "fill-color": "#dcebd3", "fill-opacity": 0.85 } },
    { id: "land-built", type: "fill", source: SRC, "source-layer": "land", filter: ["in", ["get", "kind"], ["literal", ["residential", "commercial", "retail", "industrial", "railway", "brownfield"]]], paint: { "fill-color": "#ebe8e2" } },
    { id: "sites-hospital", type: "fill", source: SRC, "source-layer": "sites", filter: ["==", ["get", "kind"], "hospital"], paint: { "fill-color": "#f6dfe0" } },
    { id: "water", type: "fill", source: SRC, "source-layer": "water_polygons", paint: { "fill-color": "#c6dcf0" } },
    { id: "water-lines", type: "line", source: SRC, "source-layer": "water_lines", filter: ["in", ["get", "kind"], ["literal", ["river", "canal"]]], paint: { "line-color": "#c6dcf0", "line-width": width(2) } },
    { id: "buildings", type: "fill", source: SRC, "source-layer": "buildings", minzoom: 13, paint: { "fill-color": "#e1ddd6", "fill-outline-color": "#d3cec5" } },
    { id: "rail", type: "line", source: SRC, "source-layer": "streets", filter: ["in", ["get", "kind"], ["literal", ["rail", "light_rail", "tram"]]], paint: { "line-color": "#c9c6c0", "line-width": width(0.8) } },
    { id: "streets-minor", type: "line", source: SRC, "source-layer": "streets", minzoom: 12, filter: ["in", ["get", "kind"], ["literal", MINOR]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": width(1) } },
    { id: "streets-mid-case", type: "line", source: SRC, "source-layer": "streets", filter: ["in", ["get", "kind"], ["literal", MID]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ddd8cf", "line-width": width(2.6) } },
    { id: "streets-mid", type: "line", source: SRC, "source-layer": "streets", filter: ["in", ["get", "kind"], ["literal", MID]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": width(1.8) } },
    { id: "streets-major-case", type: "line", source: SRC, "source-layer": "streets", filter: ["in", ["get", "kind"], ["literal", MAJOR]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#e6c98f", "line-width": width(3.4) } },
    { id: "streets-major", type: "line", source: SRC, "source-layer": "streets", filter: ["in", ["get", "kind"], ["literal", MAJOR]], layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#fbe6b8", "line-width": width(2.4) } },
    {
      id: "place-labels", type: "symbol", source: SRC, "source-layer": "place_labels",
      filter: ["in", ["get", "kind"], ["literal", ["capital", "state_capital", "city", "town", "suburb", "quarter", "neighbourhood"]]],
      layout: { "text-field": ["get", "name"], "text-font": ["noto_sans_regular"], "text-size": 11, "text-max-width": 8 },
      paint: { "text-color": "#8a8f98", "text-halo-color": "rgba(255,255,255,0.85)", "text-halo-width": 1.4 },
    },
  ],
};
