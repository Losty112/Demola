/** Web-Mercator ("slippy map") tile maths for the map background. Pure functions, tested in tests/closure.test.ts. */

export const tileX = (lon: number, z: number) => Math.floor(((lon + 180) / 360) * 2 ** z);
export const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
/** Longitude of the left edge of tile column x. */
export const tileLon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
/** Latitude of the top edge of tile row y. */
export const tileLat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

export interface Tile { x: number; y: number; z: number; north: number; south: number; west: number; east: number }

/** Zoom level whose tiles are about `target` pixels wide when one degree of longitude is `pxPerDegLon` pixels. */
export const zoomFor = (pxPerDegLon: number, target = 300) =>
  Math.max(8, Math.min(16, Math.round(Math.log2((360 * pxPerDegLon) / target))));

/** All tiles needed to cover a lat/lon box, with their edges. */
export function tilesCovering(box: { north: number; south: number; west: number; east: number }, z: number): Tile[] {
  const x0 = tileX(box.west, z), x1 = tileX(box.east, z);
  const y0 = tileY(box.north, z), y1 = tileY(box.south, z);
  const out: Tile[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    out.push({ x, y, z, west: tileLon(x, z), east: tileLon(x + 1, z), north: tileLat(y, z), south: tileLat(y + 1, z) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Web-Mercator view: places markers in SVG units exactly where the MapLibre basemap draws the same place.

/** Longitude / latitude to Web-Mercator world coordinates (0..1, y grows southwards). */
export const mercX = (lon: number) => (lon + 180) / 360;
export const mercY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
export const lonOfMercX = (x: number) => x * 360 - 180;
export const latOfMercY = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** A map frame W×H (SVG units) centred on (cx, cy) in world coordinates, k SVG units per world width. */
export interface MapView { W: number; H: number; cx: number; cy: number; k: number }

/** Fits the points (plus a margin in degrees) into a W×H frame with `pad` units of padding. */
export function fitView(points: { lat: number; lon: number }[], W: number, H: number, pad: number, margin = { lat: 0.012, lon: 0.03 }): MapView {
  const lats = points.map((p) => p.lat), lons = points.map((p) => p.lon);
  const x0 = mercX(Math.min(...lons) - margin.lon), x1 = mercX(Math.max(...lons) + margin.lon);
  const y0 = mercY(Math.max(...lats) + margin.lat), y1 = mercY(Math.min(...lats) - margin.lat);
  const k = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (y1 - y0));
  return { W, H, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, k };
}

/** Position of a place in the frame, in SVG units. */
export const projectView = (v: MapView, lat: number, lon: number): [number, number] =>
  [v.W / 2 + (mercX(lon) - v.cx) * v.k, v.H / 2 + (mercY(lat) - v.cy) * v.k];

/** MapLibre camera for the frame drawn `widthPx` CSS pixels wide (MapLibre's world is 512 px at zoom 0). */
export const cameraFor = (v: MapView, widthPx: number) => ({
  center: [lonOfMercX(v.cx), latOfMercY(v.cy)] as [number, number],
  zoom: Math.log2((v.k * widthPx) / v.W / 512),
});

// ---------------------------------------------------------------------------------------------------
// Basemap: OpenStreetMap's "Shortbread" vector tiles, drawn light by MapLibre (components/maps/BaseMap.tsx).

/** Vector tiles in the Shortbread schema, served by the OpenStreetMap Foundation (zoom 0–14). */
export const SHORTBREAD_TILES = "https://vector.openstreetmap.org/shortbread_v1/{z}/{x}/{y}.mvt";
/** Fonts for the few place names on the map (Shortbread tiles carry no fonts). */
export const MAP_GLYPHS = "https://tiles.versatiles.org/assets/glyphs/{fontstack}/{range}.pbf";
export const MAP_ATTRIBUTION = "© OpenStreetMap contributors";
/** Land colour, also shown while tiles load or if they cannot be reached. */
export const MAP_LAND = "#f3f1ec";
