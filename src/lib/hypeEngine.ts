import type {
  CorridorStatus,
  FollowUpStatus,
  LngLat,
  SocialThread,
  TjCorridor,
} from "@/types/tj";

export const DANGER_RADIUS_METERS = 450;

// Draw the planning buffer, not a measurement of the actual affected area.
export function dangerBoundary([lng, lat]: LngLat): LngLat[] {
  const radius = DANGER_RADIUS_METERS / 6371000 * 180 / Math.PI;
  const scale = Math.cos(lat * Math.PI / 180);
  const ring: LngLat[] = Array.from({ length: 48 }, (_, i) => {
    const angle = i * Math.PI / 24;
    return [lng + radius * Math.cos(angle) / scale, lat + radius * Math.sin(angle)];
  });
  return [...ring, ring[0]];
}

export const DANGER_KEYWORDS_REGEX =
  /\b(demo(?!\s+(?:gps|aplikasi))|demonstrasi|unjuk\s*rasa|aksi\s*massa|kerusuhan|rusuh|ricuh|bentrok|bentrokan|blokade|gas\s*air\s*mata|anarkis|chaos|tawuran|darurat|danger|banjir|kebakaran|terbakar|ledakan|longsor|pohon\s+tumbang|kecelakaan|tabrakan|anjlok|gempa|evakuasi|jalan\s+ambles|kabel\s+putus)\b/i;

export function isDangerText(text: string): boolean {
  // Don't turn common denials or all-clear messages into new emergency alerts.
  return text.split(/[.!?,;\n]|\b(?:tapi|namun|tetapi)\b/i).some((part) =>
    DANGER_KEYWORDS_REGEX.test(part) &&
    !/\b(?:tidak ada|tak ada|nggak ada|gak ada|bukan|bebas dari|sudah surut|sudah padam|sudah selesai|telah berakhir|simulasi|latihan)\b/i.test(part)
  );
}

/**
 * Returns true if the thread is flagged or auto-detected as a DANGER event
 * Explicit severity includes moderation decisions. Infer only for legacy reports.
 */
export function isThreadDangerTag(thread: SocialThread): boolean {
  if (thread.category !== "incident") return false;
  if (thread.severity) return thread.severity === "danger";
  return isDangerText(`${thread.title} ${thread.content}`);
}

/**
 * Returns true only for currently ACTIVE (unresolved & non-archived) DANGER events.
 */
export function isThreadDanger(thread: SocialThread): boolean {
  if (thread.archived || thread.status !== "active") return false;
  return isThreadDangerTag(thread);
}

/**
 * Deterministic Hype Score formula (zero Date.now() / Math.random() for SSR safety):
 * ((echoCount * 3) + (stillHappeningCount * 2.5) + (comments.length * 2) + upvotesCount)
 *   / Math.pow((minutesAgo / 60) + 0.5, 1.5)
 */
export function computeHypeScore(thread: SocialThread): number {
  const numerator =
    thread.echoCount * 3 +
    thread.stillHappeningCount * 2.5 +
    thread.comments.length * 2 +
    thread.upvotesCount;
  const denominator = Math.pow(thread.minutesAgo / 60 + 0.5, 1.5);
  return Math.round((numerator / denominator) * 10) / 10;
}

/**
 * Auto-escalates to HYPE · RAMAI when score >= 15 OR echoCount >= 10 within 30 minutes.
 */
export function isThreadHype(thread: SocialThread): boolean {
  if (thread.category === "incident" && thread.status === "resolved") {
    return false;
  }
  const score = computeHypeScore(thread);
  return score >= 15 || (thread.echoCount >= 10 && thread.minutesAgo <= 30);
}

/**
 * Returns active incidents sorted by Hype Score descending for the Obsidian Incident Banner.
 */
export function getEscalatedIncidents(threads: SocialThread[]): SocialThread[] {
  return threads
    .filter((t) => !t.archived && t.category === "incident" && t.status === "active")
    .sort((a, b) => computeHypeScore(b) - computeHypeScore(a));
}

/**
 * Track B lifecycle progression:
 * Menunggu Respons -> Ramai Didukung (auto when upvotesCount >= 25) -> Ditindaklanjuti -> Selesai
 */
export function resolveFollowUpStatus(thread: SocialThread): FollowUpStatus {
  if (
    thread.followUpStatus === "Ditindaklanjuti" ||
    thread.followUpStatus === "Selesai"
  ) {
    return thread.followUpStatus;
  }
  if (thread.upvotesCount >= 25) {
    return "Ramai Didukung";
  }
  return "Menunggu Respons";
}

/**
 * Computes effective corridor operational status reactively from active incident threads.
 * When all active incidents on a corridor are resolved, the corridor recovers automatically.
 */
export function computeCorridorEffectiveStatus(
  corridor: TjCorridor,
  threads: SocialThread[],
): CorridorStatus {
  const hasActiveIncident = threads.some(
    (t) =>
      t.category === "incident" &&
      !t.archived &&
      t.status === "active" &&
      t.corridorCode === corridor.code,
  );
  if (hasActiveIncident) return "disrupted";
  if (corridor.status === "disrupted") return "smooth";
  return corridor.status;
}

export function formatMinutesAgo(minutesAgo: number): string {
  if (minutesAgo < 1) return "Baru saja";
  if (minutesAgo < 60) return `${minutesAgo} mnt lalu`;
  const hours = Math.floor(minutesAgo / 60);
  const rem = minutesAgo % 60;
  return rem > 0 ? `${hours}j ${rem}m lalu` : `${hours} jam lalu`;
}

// Age is derived for rendering. Keep original timestamps across votes and replies.
export function ageThread(thread: SocialThread, now: number): SocialThread {
  const elapsed = (start: number) =>
    Math.max(0, Math.floor((now - start) / 60000));
  const ageComment = (c: SocialThread["comments"][number]): typeof c => ({
    ...c,
    minutesAgo: c.createdAtMs ? elapsed(c.createdAtMs) : c.minutesAgo,
    replies: c.replies?.map(ageComment),
  });
  return {
    ...thread,
    minutesAgo: thread.createdAtMs
      ? elapsed(thread.createdAtMs)
      : thread.minutesAgo,
    comments: thread.comments.map(ageComment),
  };
}

// Reapply only the user's change each time Firestore retries a transaction.
export function mergeThreadEdit(
  latest: SocialThread,
  before: SocialThread,
  after: SocialThread,
) {
  const result = { ...latest };
  for (const key of [
    "echoCount",
    "upvotesCount",
    "clearedCount",
    "stillHappeningCount",
  ] as const) {
    if (after[key] !== before[key])
      result[key] = Math.max(0, latest[key] + after[key] - before[key]);
  }
  const seen = new Set(
    [...latest.comments, ...before.comments].map((c) => c.id),
  );
  result.comments = [
    ...latest.comments,
    ...after.comments.filter((c) => !seen.has(c.id)),
  ];
  if (before.archived !== after.archived) result.archived = after.archived;
  if (before.severity !== after.severity) result.severity = after.severity;
  if (before.followUpStatus !== after.followUpStatus)
    result.followUpStatus = after.followUpStatus;
  if (after.resolvedByAdmin !== before.resolvedByAdmin) {
    result.resolvedByAdmin = after.resolvedByAdmin;
    result.status = after.status;
    if (after.resolvedByAdmin)
      result.clearedCount = Math.max(
        result.clearedCount,
        result.stillHappeningCount + 1,
      );
    else
      result.stillHappeningCount = Math.max(
        result.stillHappeningCount,
        result.clearedCount + 1,
      );
  } else if (
    !latest.resolvedByAdmin &&
    (before.clearedCount !== after.clearedCount ||
      before.stillHappeningCount !== after.stillHappeningCount)
  ) {
    result.status =
      result.clearedCount > result.stillHappeningCount ? "resolved" : "active";
  }
  return result;
}
