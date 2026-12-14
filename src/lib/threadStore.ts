import type { FollowUpStatus, SocialThread } from "@/types/tj";
import { INITIAL_THREADS } from "@/data/mockTjData";
import { loadCustomUserThreads } from "@/lib/userProfileStore";

const THREADS_STATE_KEY = "tj_pulse_threads_state_v1";
export const THREADS_UPDATED_EVENT = "tj-pulse-threads-updated";

export function loadMergedThreads(): SocialThread[] {
  if (typeof window === "undefined") return INITIAL_THREADS;
  try {
    const raw = window.localStorage.getItem(THREADS_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as SocialThread[];
      }
    }
    // Bootstrap from any legacy custom threads + seed threads
    const legacyCustom = loadCustomUserThreads();
    const seen = new Set(legacyCustom.map((t) => t.id));
    const merged = [
      ...legacyCustom,
      ...INITIAL_THREADS.filter((t) => !seen.has(t.id)),
    ];
    return merged;
  } catch {
    return INITIAL_THREADS;
  }
}

export function saveAllThreads(threads: SocialThread[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THREADS_STATE_KEY, JSON.stringify(threads));
    window.dispatchEvent(new CustomEvent(THREADS_UPDATED_EVENT));
  } catch {
    // ignore quota errors
  }
}

export function prependThreadToStore(thread: SocialThread): SocialThread[] {
  const current = loadMergedThreads();
  const next = [thread, ...current.filter((t) => t.id !== thread.id)];
  saveAllThreads(next);
  return next;
}

export function adminSetIncidentResolved(
  threads: SocialThread[],
  threadId: string,
  resolved: boolean
): SocialThread[] {
  return threads.map((t) => {
    if (t.id !== threadId || t.category !== "incident") return t;
    if (resolved) {
      return {
        ...t,
        status: "resolved",
        resolvedByAdmin: true,
        clearedCount: Math.max(t.clearedCount, t.stillHappeningCount + 1),
      };
    }
    return {
      ...t,
      status: "active",
      resolvedByAdmin: false,
      archived: false,
      stillHappeningCount: Math.max(t.stillHappeningCount, t.clearedCount + 1),
    };
  });
}

export function adminSetFollowUpStatus(
  threads: SocialThread[],
  threadId: string,
  followUpStatus: FollowUpStatus
): SocialThread[] {
  return threads.map((t) =>
    t.id === threadId ? { ...t, followUpStatus } : t
  );
}

export function adminSetArchived(
  threads: SocialThread[],
  threadId: string,
  archived: boolean
): SocialThread[] {
  return threads.map((t) => (t.id === threadId ? { ...t, archived } : t));
}

export function adminDeleteThread(
  threads: SocialThread[],
  threadId: string
): SocialThread[] {
  return threads.filter((t) => t.id !== threadId);
}

export function adminAddModeratorReply(
  threads: SocialThread[],
  threadId: string,
  content: string,
  moderatorName = "Moderator Operasional TJ"
): SocialThread[] {
  const trimmed = content.trim();
  if (!trimmed) return threads;
  return threads.map((t) => {
    if (t.id !== threadId) return t;
    return {
      ...t,
      comments: [
        ...t.comments,
        {
          id: `cmt-mod-${Date.now().toString(36)}`,
          authorName: moderatorName,
          authorHandle: "@tjpulse_mod",
          isModerator: true,
          content: trimmed,
          minutesAgo: 0,
          upvotesCount: 1,
        },
      ],
    };
  });
}

export function isThreadCompleted(thread: SocialThread): boolean {
  if (thread.category === "incident") {
    return thread.status === "resolved";
  }
  return thread.followUpStatus === "Selesai";
}
