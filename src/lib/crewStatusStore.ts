import type {
  BusCrewBroadcast,
  BusMotionStatus,
  BusOperationalStatus,
  SocialThread,
  TjStop,
} from "@/types/tj";
import {
  loadCustomUserThreads,
  saveCustomUserThreads,
} from "@/lib/userProfileStore";
import { prependThreadToStore } from "@/lib/threadStore";

const CREW_BROADCASTS_KEY = "tj_pulse_crew_broadcasts_v1";
export const CREW_BROADCAST_EVENT = "tj-pulse-crew-broadcast-updated";

export interface OperationalStatusMeta {
  status: BusOperationalStatus;
  label: string;
  shortTag: string | null;
  motionStatus: BusMotionStatus;
  defaultNote: string;
  defaultMinutes: number;
}

export const OPERATIONAL_STATUS_META: Record<
  BusOperationalStatus,
  OperationalStatusMeta
> = {
  operating: {
    status: "operating",
    label: "Beroperasi Normal",
    shortTag: null,
    motionStatus: "Melaju stabil",
    defaultNote: "Armada kembali beroperasi normal melayani penumpang.",
    defaultMinutes: 0,
  },
  refueling: {
    status: "refueling",
    label: "Isi BBM / BBG",
    shortTag: "BBM",
    motionStatus: "Isi BBM / BBG",
    defaultNote:
      "Armada sedang mengisi bahan bakar di SPBG/SPBU operasional. Mohon tunggu atau gunakan armada berikutnya.",
    defaultMinutes: 15,
  },
  charging_ev: {
    status: "charging_ev",
    label: "Sedang Ngecas (EV)",
    shortTag: "CAS EV",
    motionStatus: "Sedang ngecas (EV)",
    defaultNote:
      "Armada bus listrik sedang mengisi daya baterai di stasiun pengisian. Estimasi kembali melayani segera.",
    defaultMinutes: 20,
  },
  break: {
    status: "break",
    label: "Istirahat / Break Sebentar",
    shortTag: "BREAK",
    motionStatus: "Istirahat / Break",
    defaultNote:
      "Armada berhenti sementara untuk istirahat pramudi / pergantian shift di terminal.",
    defaultMinutes: 10,
  },
  trouble: {
    status: "trouble",
    label: "Armada Trouble / Gangguan",
    shortTag: "TROUBLE",
    motionStatus: "Armada trouble",
    defaultNote:
      "Armada mengalami kendala teknis sementara dan menunggu unit teknisi/pengganti. Penumpang diarahkan ke armada berikutnya.",
    defaultMinutes: 25,
  },
};

export function loadCrewBroadcasts(): Record<string, BusCrewBroadcast> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CREW_BROADCASTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, BusCrewBroadcast>)
      : {};
  } catch {
    return {};
  }
}

export function saveCrewBroadcasts(
  map: Record<string, BusCrewBroadcast>
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CREW_BROADCASTS_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent(CREW_BROADCAST_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function setBusCrewBroadcast(
  broadcast: BusCrewBroadcast
): Record<string, BusCrewBroadcast> {
  const current = loadCrewBroadcasts();
  if (broadcast.status === "operating") {
    delete current[broadcast.busId];
  } else {
    current[broadcast.busId] = broadcast;
  }
  saveCrewBroadcasts(current);
  return current;
}

export function clearBusCrewBroadcast(
  busId: string
): Record<string, BusCrewBroadcast> {
  const current = loadCrewBroadcasts();
  delete current[busId];
  saveCrewBroadcasts(current);
  return current;
}

export function publishCrewBroadcastThread(
  broadcast: BusCrewBroadcast,
  stop?: TjStop
): SocialThread {
  const meta = OPERATIONAL_STATUS_META[broadcast.status];
  const isTrouble = broadcast.status === "trouble";

  const extraInfo: string[] = [];
  if (broadcast.status === "charging_ev" && broadcast.batteryPercent !== undefined) {
    extraInfo.push(`Baterai ${broadcast.batteryPercent}%`);
  }
  if (broadcast.estimatedMinutes && broadcast.estimatedMinutes > 0) {
    extraInfo.push(`Estimasi ±${broadcast.estimatedMinutes} mnt`);
  }

  const suffix = extraInfo.length > 0 ? ` (${extraInfo.join(" · ")})` : "";
  const thread: SocialThread = {
    id: `thr-crew-${Date.now().toString(36)}`,
    category: isTrouble ? "incident" : "suggestion",
    corridorCode: broadcast.corridorCode,
    hubId: stop?.hubId,
    stopName: stop?.name,
    busCode: broadcast.busCode,
    coordinate: stop?.coordinate,
    authorName: broadcast.crewName,
    authorHandle:
      broadcast.crewRole === "Pramudi" ? "@pramudi_tj" : "@pramugara_tj",
    isOfficialCrew: true,
    crewRole: broadcast.crewRole,
    title: `[${meta.label}] Armada ${broadcast.busCode} Koridor ${broadcast.corridorCode}${suffix}`,
    content: broadcast.note?.trim() || meta.defaultNote,
    minutesAgo: 0,
    echoCount: isTrouble ? 11 : 4,
    upvotesCount: isTrouble ? 10 : 6,
    stillHappeningCount: isTrouble ? 6 : 0,
    clearedCount: 0,
    status: isTrouble ? "active" : undefined,
    followUpStatus: isTrouble ? undefined : "Ditindaklanjuti",
    comments: [],
  };

  const existing = loadCustomUserThreads();
  saveCustomUserThreads([thread, ...existing]);
  prependThreadToStore(thread);
  return thread;
}

export function getFleetCodesForCorridor(
  corridorCode: string,
  fleetMap: Record<string, string[]>,
  fallbackCount = 6
): string[] {
  if (fleetMap[corridorCode]) return fleetMap[corridorCode];
  const clean = corridorCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return Array.from({ length: Math.max(4, fallbackCount) }, (_, i) => {
    return `TJ-${clean}${String(i + 1).padStart(2, "0")}`;
  });
}
