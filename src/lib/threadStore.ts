import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  query,
  limit,
  orderBy,
  where,
} from "firebase/firestore";
import type { FollowUpStatus, SocialThread } from "@/types/tj";
import { INITIAL_THREADS } from "@/data/mockTjData";
import { ageThread, mergeThreadEdit } from "@/lib/hypeEngine";
import { loadCustomUserThreads } from "@/lib/userProfileStore";
import {
  ensureAnonymousAuth,
  getFirebaseDb,
  stripUndefined,
} from "@/lib/firebaseClient";

const demoIds = new Set(INITIAL_THREADS.map((t) => t.id));
const THREADS_STATE_KEY = "tj_pulse_threads_state_v2";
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

export function loadMergedThreads(): SocialThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(THREADS_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as SocialThread[];
      }
    }
    const legacyCustom = loadCustomUserThreads();
    return legacyCustom;
  } catch {
    return [];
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
  thread: SocialThread,
  before?: SocialThread,
): Promise<SocialThread | null> {
  const db = getFirebaseDb();
  if (!db) {
    saveLocalVoteFlag(thread);
    return thread;
  }
  const ref = doc(db, THREADS_COLLECTION, thread.id);
  const now = Date.now();
  try {
    await ensureAnonymousAuth();
    saveLocalVoteFlag(thread);
    const saved = await runTransaction(db, async (tx) => {
      const current = await tx.get(ref);
      if (before && !current.exists()) throw new Error("Utas tidak tersedia");
      if (!before && current.exists())
        throw new Error("ID utas sudah digunakan");
      const latest = current.data() as SocialThread;
      const result = before
        ? mergeThreadEdit(latest, before, thread)
        : { ...thread };
      result.createdAtMs ??=
        (result.updatedAtMs ?? now) - result.minutesAgo * 60000;
      result.updatedAtMs = now;
      delete result.userEchoed;
      delete result.userUpvoted;
      delete result.userVotedStill;
      delete result.userVotedCleared;
      tx.set(ref, stripUndefined(result));
      return result;
    });
    return saved;
  } catch (err) {
    if (before) saveLocalVoteFlag(before);
    console.warn("[TJ Pulse Firestore] syncThreadToFirestore failed:", err);
    return null;
  }
}

export async function deleteThreadFromFirestore(
  threadId: string,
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

// The feed listens to a bounded window plus all active incidents, so
// expanding or shrinking the feed must never silently change routing.
export function subscribeThreadsRealtime(
  onThreads: (threads: SocialThread[]) => void,
  options: {
    count?: number;
    more?: (hasMore: boolean) => void;
    onFreshness?: (fresh: boolean) => void;
    author?: string;
  } = {},
): () => void {
  const db = getFirebaseDb();
  if (!db) return () => {};
  const col = collection(db, THREADS_COLLECTION);
  const count = options.count ?? 50;
  const recent = options.author
    ? query(col, where("authorUid", "==", options.author))
    : query(col, orderBy("updatedAtMs", "desc"), limit(count + 1));
  const queries = options.author
    ? [recent]
    : [recent, query(col, where("status", "==", "active"))];
  const pages = new Map<number, SocialThread[]>();
  const fresh = new Set<number>();
  const unsubscribers = queries.map((q, i) =>
    onSnapshot(
      q,
      { includeMetadataChanges: Boolean(options.onFreshness) },
      (snapshot) => {
        if (snapshot.metadata.fromCache) fresh.delete(i);
        else fresh.add(i);
        options.onFreshness?.(fresh.size === queries.length);
        const docs = snapshot.docs.map((d) => d.data() as SocialThread);
        if (i === 0 && !options.author) {
          options.more?.(docs.length > count);
          docs.splice(count);
        }
        pages.set(i, docs);
        if (pages.size !== queries.length) return;
        const merged = new Map<string, SocialThread>();
        for (const page of pages.values())
          for (const t of page) {
            if ((merged.get(t.id)?.updatedAtMs ?? -1) <= (t.updatedAtMs ?? 0))
              merged.set(t.id, t);
          }
        const flags = loadLocalVoteFlags();
        const now = Date.now();
        const threads = [...merged.values()]
          .filter((t) => !demoIds.has(t.id))
          .map((t) =>
            ageThread(
              {
                ...t,
                createdAtMs:
                  t.createdAtMs ??
                  (t.updatedAtMs ?? now) - t.minutesAgo * 60000,
                userEchoed: flags[t.id]?.userEchoed ?? false,
                userUpvoted: flags[t.id]?.userUpvoted ?? false,
                userVotedStill: flags[t.id]?.userVotedStill ?? false,
                userVotedCleared: flags[t.id]?.userVotedCleared ?? false,
              },
              now,
            ),
          )
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        if (!options.author) saveAllThreads(threads);
        onThreads(threads);
      },
      (err) => {
        fresh.delete(i);
        options.onFreshness?.(false);
        console.warn("[TJ Pulse] Listener utas gagal", err);
      },
    ),
  );
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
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
  resolved: boolean,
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
            t.clearedCount + 1,
          ),
        };
    return updatedItem;
  });
  if (updatedItem)
    void syncThreadToFirestore(
      updatedItem,
      threads.find((t) => t.id === threadId),
    );
  return next;
}

export function adminSetIncidentSeverity(
  threads: SocialThread[],
  threadId: string,
  severity: "normal" | "danger",
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId || t.category !== "incident") return t;
    updatedItem = { ...t, severity };
    return updatedItem;
  });
  if (updatedItem)
    void syncThreadToFirestore(
      updatedItem,
      threads.find((t) => t.id === threadId),
    );
  return next;
}

export function adminSetFollowUpStatus(
  threads: SocialThread[],
  threadId: string,
  followUpStatus: FollowUpStatus,
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId) return t;
    updatedItem = { ...t, followUpStatus };
    return updatedItem;
  });
  if (updatedItem)
    void syncThreadToFirestore(
      updatedItem,
      threads.find((t) => t.id === threadId),
    );
  return next;
}

export function adminSetArchived(
  threads: SocialThread[],
  threadId: string,
  archived: boolean,
): SocialThread[] {
  let updatedItem: SocialThread | null = null;
  const next = threads.map((t) => {
    if (t.id !== threadId) return t;
    updatedItem = { ...t, archived };
    return updatedItem;
  });
  if (updatedItem)
    void syncThreadToFirestore(
      updatedItem,
      threads.find((t) => t.id === threadId),
    );
  return next;
}

export function adminDeleteThread(
  threads: SocialThread[],
  threadId: string,
): SocialThread[] {
  void deleteThreadFromFirestore(threadId);
  return threads.filter((t) => t.id !== threadId);
}

export function adminAddModeratorReply(
  threads: SocialThread[],
  threadId: string,
  content: string,
  moderatorName = "Moderator Operasional TJ",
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
          createdAtMs: Date.now(),
          minutesAgo: 0,
          upvotesCount: 1,
        },
      ],
    };
    return updatedItem;
  });
  if (updatedItem)
    void syncThreadToFirestore(
      updatedItem,
      threads.find((t) => t.id === threadId),
    );
  return next;
}

export function isThreadCompleted(thread: SocialThread): boolean {
  if (thread.category === "incident") {
    return thread.status === "resolved";
  }
  return thread.followUpStatus === "Selesai";
}
