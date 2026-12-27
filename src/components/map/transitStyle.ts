import type { Map as TransitMap, LayerSpecification } from "maplibre-gl";
import type { Daylight } from "@/lib/mapSimulation";

// Change only the original basemap. Route colours, accessibility halos and
// incident markers keep their own palette in every lighting condition.
export function lightBaseMap(
  map: TransitMap,
  layers: LayerSpecification[],
  phase: Daylight,
  rain: boolean,
) {
  const dark = phase === "malam",
    warm = phase === "senja";
  const restore = phase === "siang" && !rain;
  const ground = dark ? "#142339" : warm ? "#eed1bd" : "#d4dfe6";
  const water = dark ? "#0b3c54" : warm ? "#81abbe" : "#8ab3ca";
  const building = dark ? "#2d4564" : warm ? "#e4ae92" : "#b8c9d5";
  for (const layer of layers) {
    if (!map.getLayer(layer.id)) continue;
    const id = layer.id.toLowerCase();
    const paint = layer.paint as
      | Record<string, Parameters<TransitMap["setPaintProperty"]>[2]>
      | undefined;
    function color(
      property: Parameters<TransitMap["setPaintProperty"]>[1],
      value: string,
    ) {
      map.setPaintProperty(
        layer.id,
        property,
        restore ? paint?.[property] : value,
      );
    }
    if (layer.type === "background") color("background-color", ground);
    if (layer.type === "fill")
      color(
        "fill-color",
        /water|river/.test(id)
          ? water
          : /park|forest|grass/.test(id)
            ? dark
              ? "#153f42"
              : warm
                ? "#adba85"
                : "#9cbdaf"
            : id.includes("building")
              ? building
              : ground,
      );
    if (layer.type === "line" && !layer.paint?.["line-pattern"]) {
      color(
        "line-color",
        /water|river/.test(id)
          ? water
          : /casing|outline|boundary/.test(id)
            ? dark
              ? "#27384f"
              : "#acb4bf"
            : dark
              ? "#47607d"
              : warm
                ? "#fff2d6"
                : "#edf5f8",
      );
    }
    if (layer.type === "symbol" && layer.layout?.["text-field"]) {
      color("text-color", dark ? "#cbdded" : "#42536b");
      color("text-halo-color", ground);
    }
  }
  if (restore) tintBaseMap(map, layers);
  if (map.getLayer("tj-3d-buildings"))
    map.setPaintProperty(
      "tj-3d-buildings",
      "fill-extrusion-color",
      restore
        ? ["interpolate", ["linear"], ["zoom"], 13.5, "#e0e8f1", 17, "#fbfaf7"]
        : building,
    );
}

export function tintBaseMap(map: TransitMap, layers: LayerSpecification[]) {
  for (const layer of layers) {
    const id = layer.id.toLowerCase();
    if (layer.type === "background") {
      map.setPaintProperty(layer.id, "background-color", "#f4f2eb");
    } else if (layer.type === "fill") {
      if (/water|river/.test(id)) {
        map.setPaintProperty(layer.id, "fill-color", "#a9d8ea");
      } else if (/park|forest|wood|grass/.test(id)) {
        map.setPaintProperty(layer.id, "fill-color", "#c1e0c9");
      } else if (/landuse|landcover/.test(id)) {
        map.setPaintProperty(layer.id, "fill-color", [
          "match",
          ["get", "class"],
          [
            "park",
            "forest",
            "wood",
            "grass",
            "garden",
            "recreation_ground",
            "cemetery",
          ],
          "#cbe6ce",
          ["school", "university", "college"],
          "#f2e5c9",
          "hospital",
          "#f5dcdb",
          ["industrial", "commercial"],
          "#e6e9ee",
          "#f2f1eb",
        ]);
      } else if (id.includes("building")) {
        map.setPaintProperty(layer.id, "fill-color", "#e1e4e8");
      }
    }
  }
}

// A line symbol follows GTFS vertex order, even when the map is rotated.
// No font glyph is required for the chevron.
export function addDirectionArrows(map: TransitMap) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 40;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.beginPath();
  ctx.moveTo(14, 8);
  ctx.lineTo(26, 20);
  ctx.lineTo(14, 32);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#183451";
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = "white";
  ctx.lineWidth = 6;
  ctx.stroke();
  map.addImage("tj-chevron", ctx.getImageData(0, 0, 40, 40), { pixelRatio: 2 });
  map.addLayer({
    id: "tj-route-arrows",
    source: "tj-corridor-active",
    type: "symbol",
    minzoom: 11,
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": 105,
      "icon-image": "tj-chevron",
      "icon-rotation-alignment": "map",
      "icon-pitch-alignment": "map",
      "icon-keep-upright": false,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.68, 16, 1.08],
    },
  });
}

export function addStopNames(map: TransitMap, layers: LayerSpecification[]) {
  if (!map.getStyle().glyphs) return;
  const label = layers.find(
    (l) => l.type === "symbol" && Array.isArray(l.layout?.["text-font"]),
  );
  const fonts = label?.type === "symbol" ? label.layout?.["text-font"] : null;
  if (
    !Array.isArray(fonts) ||
    !fonts.every((value) => typeof value === "string")
  )
    return;
  map.addLayer({
    id: "tj-stop-names",
    source: "tj-stops",
    type: "symbol",
    minzoom: 14,
    layout: {
      "text-field": ["get", "name"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 14, 11, 17, 14],
      "text-font": fonts,
      "text-variable-anchor": ["left", "right", "top", "bottom"],
      "text-radial-offset": 1.05,
      "text-max-width": 12,
      "text-padding": 5,
      "symbol-sort-key": ["case", ["get", "terminal"], 0, 1],
    },
    paint: {
      "text-color": "#0d3056",
      "text-halo-color": "#ffffff",
      "text-halo-width": 1.8,
    },
  });
}
