"use client";
import { useEffect, useRef } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_LAND, cameraFor, type MapView } from "@/lib/closure/geo";
import { SHORTBREAD_LIGHT } from "@/lib/closure/mapStyle";

/**
 * Light street map (OpenStreetMap Shortbread vector tiles, drawn by MapLibre) filling its parent.
 * It is only a backdrop: not interactive, and kept on the same camera as the SVG drawn over it,
 * so a marker placed with projectView() sits on the right street at every width.
 */
export function BaseMap({ view }: { view: MapView }) {
  const el = useRef<HTMLDivElement>(null);
  const { W, H, cx, cy, k } = view;

  useEffect(() => {
    const box = el.current;
    if (!box) return;
    let cancelled = false;
    let cleanup = () => {};
    import("maplibre-gl").then((ml) => {
      if (cancelled) return;
      ml.setWorkerUrl("/vendor/maplibre-gl-worker.mjs");
      const v = { W, H, cx, cy, k };
      const map = new ml.Map({
        container: box, style: SHORTBREAD_LIGHT, interactive: false, attributionControl: false,
        fadeDuration: 0, renderWorldCopies: false, ...cameraFor(v, box.clientWidth || W),
      });
      // Tiles that cannot be reached leave the plain land colour; the markers on top still work.
      map.on("error", () => {});
      const ro = new ResizeObserver(() => { map.resize(); map.jumpTo(cameraFor(v, box.clientWidth || W)); });
      ro.observe(box);
      cleanup = () => { ro.disconnect(); map.remove(); };
    }).catch(() => { /* no WebGL or the script failed: the land colour stays */ });
    return () => { cancelled = true; cleanup(); };
  }, [W, H, cx, cy, k]);

  // MapLibre makes its container position: relative, so the container sits inside an absolute wrapper
  return (
    <div aria-hidden="true" className="absolute inset-0" style={{ background: MAP_LAND }}>
      <div ref={el} className="h-full w-full" />
    </div>
  );
}
