import type {
  CorridorStatus,
  FollowUpStatus,
  SocialThread,
  TjCorridor,
} from "@/types/tj";

export const DANGER_KEYWORDS_REGEX =
  /\b(demo|demonstrasi|unjuk\s*rasa|aksi\s*massa|kerusuhan|rusuh|ricuh|bentrok|bentrokan|blokade|gas\s*air\s*mata|anarkis|chaos|tawuran|darurat|danger)\b/i;

export function isDangerText(text: string): boolean {
  return DANGER_KEYWORDS_REGEX.test(text);
}

/**
 * Returns true if the thread is flagged or auto-detected as a DANGER event
 * (Demo / Unjuk Rasa / Kerusuhan / Blokade) regardless of resolved status.
 */
export function isThreadDangerTag(thread: SocialThread): boolean {
  if (thread.category !== "incident") return false;
  if (thread.severity === "danger") return true;
  return isDangerText(`${thread.title} ${thread.content}`);
}

/**
 * Returns true only for currently ACTIVE (unresolved & non-archived) DANGER events.
 */
export function isThreadDanger(thread: SocialThread): boolean {
  if (thread.archived || thread.status === "resolved") return false;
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
    .filter((t) => t.category === "incident" && t.status === "active")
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
  threads: SocialThread[]
): CorridorStatus {
  const hasActiveIncident = threads.some(
    (t) =>
      t.category === "incident" &&
      t.status === "active" &&
      t.corridorCode === corridor.code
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
