/**
 * Threads-Style Deterministic Hype Engine & Dual-Track Lifecycle Helper
 */

export function computeHypeScore(thread) {
  const echoCount = thread.echoCount || 0;
  const stillCount = thread.stillHappeningCount || 0;
  const commentsCount = thread.comments ? thread.comments.length : 0;
  const upvotesCount = thread.upvotesCount || 0;
  const minutesAgo = Math.max(1, thread.minutesAgo || 1);

  const numerator =
    echoCount * 3 + stillCount * 2.5 + commentsCount * 2 + upvotesCount;
  const denominator = Math.pow(minutesAgo / 60 + 0.5, 1.5);
  return Math.round((numerator / denominator) * 10) / 10;
}

export function isThreadHype(thread) {
  if (thread.category === "incident" && thread.status === "resolved") return false;
  const score = computeHypeScore(thread);
  return score >= 15 || ((thread.echoCount || 0) >= 10 && (thread.minutesAgo || 99) <= 30);
}

export function getActiveIncidents(threads) {
  return threads.filter(
    (t) => t.category === "incident" && t.status === "active"
  );
}

export function getEscalatedIncident(threads) {
  const activeHype = getActiveIncidents(threads)
    .filter((t) => isThreadHype(t))
    .sort((a, b) => computeHypeScore(b) - computeHypeScore(a));
  return activeHype[0] || null;
}

export function getCorridorOperationalStatus(corridor, threads) {
  const hasActiveIncident = threads.some(
    (t) =>
      t.category === "incident" &&
      t.status === "active" &&
      t.corridorCode === corridor.code
  );
  if (hasActiveIncident) return "Ada Kendala";
  return corridor.baseStatus || "Lancar";
}

export function sortThreads(threads, mode = "hype") {
  const list = [...threads];
  if (mode === "latest") {
    return list.sort((a, b) => a.minutesAgo - b.minutesAgo);
  }
  return list.sort((a, b) => {
    const aResolved = a.category === "incident" && a.status === "resolved" ? 1 : 0;
    const bResolved = b.category === "incident" && b.status === "resolved" ? 1 : 0;
    if (aResolved !== bResolved) return aResolved - bResolved;
    return computeHypeScore(b) - computeHypeScore(a);
  });
}

export function computeFollowUpStatus(thread) {
  if (thread.category === "incident") return null;
  if (thread.followUpStatus === "Ditindaklanjuti" || thread.followUpStatus === "Selesai") {
    return thread.followUpStatus;
  }
  if ((thread.upvotesCount || 0) >= 25) return "Ramai Didukung";
  return thread.followUpStatus || "Menunggu Respons";
}
