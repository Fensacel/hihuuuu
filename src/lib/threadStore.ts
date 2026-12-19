import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from "firebase/firestore";
import type { FollowUpStatus, SocialThread } from "@/types/tj";
import { INITIAL_THREADS } from "@/data/mockTjData";
import { loadCustomUserThreads } from "@/lib/userProfileStore";
import {
  ensureAnonymousAuth,
  getFirebaseDb,
  stripUndefined,
} from "@/lib/firebaseClient";

const THREADS_STATE_KEY = "tj_pulse_threads_state_v1";
const LOCAL_VOTE_FLAGS_KEY = "tj_pulse_local_vote_flags_v1";
export const THREADS_UPDATED_EVENT = "tj-pulse-threads-updated";
const THREADS_COLLECTION = "threads";

interface LocalVoteFlags {
  userEchoed?: boolean;
  userUpvoted?: boolean;
  userVotedStill?: boolean;
  userVotedCleared?: boolean;
}

function loadLocalVoteFlags(): Record<string, LocalVoteFlags> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_VOTE_FLAGS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalVoteFlags>) : {};
  } catch {
    return {};
  }
}

function saveLocalVoteFlag(thread: SocialThread): void {
  if (typeof window === "undefined") return;
  try {
    const map = loadLocalVoteFlags();
    map[thread.id] = {
      userEchoed: Boolean(thread.userEchoed),
      userUpvoted: Boolean(thread.userUpvoted),
      userVotedStill: Boolean(thread.userVotedStill),
      userVotedCleared: Boolean(thread.userVotedCleared),
    };
    window.localStorage.setItem(LOCAL_VOTE_FLAGS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

let hasAttemptedCloudSeed = false;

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
    const legacyCustom = loadCustomUserThreads();
    const seen = new Set(legacyCustom.map((t) => t.id));
    return [
      ...legacyCustom,
      ...INITIAL_THREADS.filter((t) => !seen.has(t.id)),
    ];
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

export async function syncThreadToFirestore(
  thread: SocialThread
): Promise<void> {
  saveLocalVoteFlag(thread);
  const db = getFirebaseDb();
  if (!db) return;
  try {
    await ensureAnonymousAuth();
    // Keep per-user button highlight flags local so User A's clicks don't highlight User B's UI
    const {
      userEchoed: _ue,
      userUpvoted: _uu,
      userVotedStill: _uvs,
      userVotedCleared: _uvc,
      ...sharedThread
    } = thread;
    void _ue;
    void _uu;
    void _uvs;
    void _uvc;
    const payload = stripUndefined({
      ...sharedThread,
      updatedAtMs: Date.now(),
    });
    await setDoc(doc(db, THREADS_COLLECTION, thread.id), payload, {
      merge: true,
    });
  } catch (err) {
    console.warn("[TJ Pulse Firestore] syncThreadToFirestore failed:", err);
  }
}

export async function deleteThreadFromFirestore(
  threadId: string
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  try {
    await ensureAnonymousAuth();
    await deleteDoc(doc(db, THREADS_COLLECTION, threadId));
  } catch (err) {
    console.warn("[TJ Pulse Firestore] deleteThreadFromFirestore failed:", err);
  }
}

/**
 * Real-time Cloud Firestore listener for `threads` collection.
 * Automatically seeds INITIAL_THREADS on first connection if the collection is empty.
 */
export function subscribeThreadsRealtime(
  onThreads: (threads: SocialThread[]) => void
): () => void {
  const db = getFirebaseDb();
  if (!db) return () => {};

  const colRef = collection(db, THREADS_COLLECTION);
  const unsubscribe = onSnapshot(
    colRef,
    (snapshot) => {
      if (snapshot.empty) {
        if (!hasAttemptedCloudSeed) {
          hasAttemptedCloudSeed = true;
          const seedList = loadMergedThreads();
          void (async () => {
            await ensureAnonymousAuth();
            await Promise.all(
              seedList.map((t) =>
                setDoc(
                  doc(db, THREADS_COLLECTION, t.id),
                  stripUndefined({ ...t, updatedAtMs: Date.now() }),
                  { merge: true }
                ).catch(() => {})
              )
            );
          })();
        }
        return;
      }

      const localFlags = loadLocalVoteFlags();
      const cloudThreads: SocialThread[] = snapshot.docs.map((d) => {
        const data = d.data() as SocialThread;
        const flags = localFlags[data.id];
        return {
          ...data,
          userEchoed: flags?.userEchoed ?? false,
          userUpvoted: flags?.userUpvoted ?? false,
          userVotedStill: flags?.userVotedStill ?? false,
          userVotedCleared: flags?.userVotedCleared ?? false,
        };
      });
      cloudThreads.sort((a, b) => a.minutesAgo - b.minutesAgo);
      saveAllThreads(cloudThreads);
      onThreads(cloudThreads);
    },
    (err) => {
      console.warn("[TJ Pulse Firestore] threads listener warning:", err);
    }
  );

  return unsubscribe;
}

export function prependThreadToStore(thread: SocialThread): SocialThread[] {
  const current = loadMergedThreads();
  const next = [thread, ...current.filter((t) => t.id !== thread.id)];
  saveAllThreads(next);
  void syncThreadToFirestore(thread);
  return next;
}

export function adminSetIncidentResolved(
  threads: SocialThread[],
  threadId: string,
  resolved: boolean
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId || t.category !== "incident") return t;
    updatedItem = resolved
      ? {
          ...t,
          status: "resolved",
          resolvedByAdmin: true,
          clearedCount: Math.max(t.clearedCount, t.stillHappeningCount + 1),
        }
      : {
          ...t,
          status: "active",
          resolvedByAdmin: false,
          archived: false,
          stillHappeningCount: Math.max(
            t.stillHappeningCount,
            t.clearedCount + 1
          ),
        };
    return updatedItem;
  });
  if (updatedItem) void syncThreadToFirestore(updatedItem);
  return next;
}

export function adminSetIncidentSeverity(
  threads: SocialThread[],
  threadId: string,
  severity: "normal" | "danger"
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId || t.category !== "incident") return t;
    updatedItem = { ...t, severity };
    return updatedItem;
  });
  if (updatedItem) void syncThreadToFirestore(updatedItem);
  return next;
}

export function adminSetFollowUpStatus(
  threads: SocialThread[],
  threadId: string,
  followUpStatus: FollowUpStatus
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId) return t;
    updatedItem = { ...t, followUpStatus };
    return updatedItem;
  });
  if (updatedItem) void syncThreadToFirestore(updatedItem);
  return next;
}

export function adminSetArchived(
  threads: SocialThread[],
  threadId: string,
  archived: boolean
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId) return t;
    updatedItem = { ...t, archived };
    return updatedItem;
  });
  if (updatedItem) void syncThreadToFirestore(updatedItem);
  return next;
}

export function adminDeleteThread(
  threads: SocialThread[],
  threadId: string
): SocialThread[] {
  void deleteThreadFromFirestore(threadId);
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
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId) return t;
    updatedItem = {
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
    return updatedItem;
  });
  if (updatedItem) void syncThreadToFirestore(updatedItem);
  return next;
}

export function isThreadCompleted(thread: SocialThread): boolean {
  if (thread.category === "incident") {
    return thread.status === "resolved";
  }
  return thread.followUpStatus === "Selesai";
}
