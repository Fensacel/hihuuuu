import type { LngLat, TjCorridor, TjStop } from "@/types/tj";

export type PlannerMode = "TJ" | "TJ + KRL" | "KRL";
type Pattern = { ids: string[]; minutes: number[]; indices: number[] };
interface RailNetwork {
  stations: Record<string, { name: string; coordinate: number[] }>;
  lines: {
    code: string;
    color: string;
    name: string;
    branch: string;
    track: number[][];
    outbound: Pattern;
    inbound: Pattern;
  }[];
}

// Only for the planner. Rail patterns must never spawn simulated TJ buses.
export function railCorridors(data: RailNetwork): TjCorridor[] {
  return data.lines.map((line) => {
    const via = line.code === "C" ? line.branch : "";
    const code = "KRL " + line.code + (line.branch ? " · " + line.branch : "");
    function sequence({ ids, minutes, indices }: Pattern): TjStop[] {
      const end = data.stations[ids.at(-1)!].name;
      const split = ids.findIndex((id) => data.stations[id].name === via);
      return ids.map((key, i) => {
        const station = data.stations[key];
        const [x, y] = station.coordinate;
        return {
          id: "KRL:" + key,
          name: station.name + (key === "JIS" ? " (JIS)" : key === "SUDB" ? " (BNI City)" : ""),
          coordinate: [x, y],
          shapeIndex: indices[i],
          minutesToNext: minutes[i],
          headsign: end + (i < split ? " via " + via : ""),
          connectedCorridors: [],
          isBrtIntegrated: false,
        };
      });
    }
    const stops = sequence(line.outbound);
    const inboundStops = sequence(line.inbound);
    return {
      code, name: line.name, via,
      origin: stops[0].name,
      destination: stops.at(-1)!.name,
      serviceType: "KRL",
      color: line.color, textColor: "#FFFFFF",
      status: "smooth", activeFleetCount: 0, headwayMinutes: 0,
      operatingHours: "Cek jadwal di C-Access",
      isDualTrackGeometry: false,
      stops, inboundStops,
      outboundCoordinates: line.track as LngLat[],
      inboundCoordinates: [...line.track].reverse() as LngLat[],
    };
  });
}
