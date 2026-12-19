import {
  arrayUnion,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type {
  AppNotification,
  HubId,
  LngLat,
  NotificationPreferences,
  NotificationType,
} from "@/types/tj";
import { getFirebaseAuth, getFirebaseDb } from "@/lib/firebaseClient";

const STORAGE_KEY = "tj_pulse_notifications_v1";
const READ_STORAGE_KEY = "tj_pulse_notif_read_v1";
export const NOTIFICATIONS_UPDATED_EVENT = "tj-pulse-notifications-updated";
const NOTIFICATIONS_COLLECTION = "notifications";

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  browserPushEnabled: false,
  watchedCorridors: ["1", "6A", "6B", "9", "13", "B25"],
  hypeAlerts: true,
  threadInteractions: true,
  crewAndAdminUpdates: true,
};

export function resolveNotificationPrefs(
  prefs?: NotificationPreferences | null,
  primaryCorridor?: string
): NotificationPreferences {
  if (!prefs) {
    const base = [...DEFAULT_NOTIFICATION_PREFS.watchedCorridors];
    if (primaryCorridor && !base.includes(primaryCorridor)) {
      base.unshift(primaryCorridor);
    }
    return {
      ...DEFAULT_NOTIFICATION_PREFS,
      watchedCorridors: base,
    };
  }
  return {
    enabled: prefs.enabled ?? true,
    browserPushEnabled: prefs.browserPushEnabled ?? false,
    watchedCorridors:
      Array.isArray(prefs.watchedCorridors) && prefs.watchedCorridors.length > 0
        ? prefs.watchedCorridors
        : DEFAULT_NOTIFICATION_PREFS.watchedCorridors,
    hypeAlerts: prefs.hypeAlerts ?? true,
    threadInteractions: prefs.threadInteractions ?? true,
    crewAndAdminUpdates: prefs.crewAndAdminUpdates ?? true,
  };
}

/**
 * Seed 2 helpful initial notifications so first-time users immediately see
 * how the TIJE Notification Center works.
 */
function buildInitialNotifications(): AppNotification[] {
  const now = Date.now();
  return [
    {
      id: "notif-seed-k1-hype",
      targetUid: "ALL",
      type: "hype_incident",
      corridorCode: "1",
      title: "HYPE · Kendala di Koridor 1 (Dukuh Atas)",
      body: "18 penumpang melaporkan antrean panjang & bus mogok di ruas Dukuh Atas – Bundaran HI. Tap untuk rute memutar via K6A.",
      threadId: "thr-k1-dukuh-atas",
      hubId: "HUB_DUKUH_ATAS",
      coordinate: [106.8225, -6.2008],
      actorName: "Sahabat Tije",
      actorUid: "system-seed",
      createdAtMs: now - 6 * 60 * 1000,
      readBy: [],
    },
    {
      id: "notif-seed-k9-pancoran",
      targetUid: "ALL",
      type: "hype_incident",
      corridorCode: "9",
      title: "Kepadatan Jalur Koridor 9 (Pancoran)",
      body: "9 penumpang mengonfirmasi antrean padat arah Semanggi. Pantau armada 3D atau gunakan rute alternatif.",
      threadId: "thr-k9-pancoran",
      hubId: "HUB_PANCORAN",
      coordinate: [106.8428, -6.2435],
      actorName: "Sahabat Tije",
      actorUid: "system-seed",
      createdAtMs: now - 14 * 60 * 1000,
      readBy: [],
    },
  ];
}

function loadLocalNotifications(): AppNotification[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialNotifications();
    const parsed = JSON.parse(raw) as AppNotification[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : buildInitialNotifications();
  } catch {
    return buildInitialNotifications();
  }
}

function saveLocalNotifications(items: AppNotification[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 80)));
    window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // ignore quota errors
  }
}

function getLocalReadIds(uid: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(`${READ_STORAGE_KEY}_${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function addLocalReadIds(uid: string, ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const set = getLocalReadIds(uid);
    for (const id of ids) set.add(id);
    window.localStorage.setItem(
      `${READ_STORAGE_KEY}_${uid}`,
      JSON.stringify(Array.from(set).slice(-200))
    );
    window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // ignore
  }
}

export function isNotificationReadByUser(
  notif: AppNotification,
  uid: string
): boolean {
  if (notif.readBy?.includes(uid)) return true;
  return getLocalReadIds(uid).has(notif.id);
}

export function matchesUserNotificationPrefs(
  notif: AppNotification,
  uid: string,
  prefs: NotificationPreferences
): boolean {
  if (!prefs.enabled) return false;
  // Don't notify user about their own actions (except explicit test notifications)
  if (notif.actorUid === uid && !notif.id.startsWith("notif-test-")) {
    return false;
  }

  // Personal notifications targeted directly to this user
  if (notif.targetUid === uid) {
    if (
      (notif.type === "thread_echo" || notif.type === "thread_reply") &&
      !prefs.threadInteractions
    ) {
      return false;
    }
    if (
      (notif.type === "admin_followup" || notif.type === "crew_alert") &&
      !prefs.crewAndAdminUpdates
    ) {
      return false;
    }
    return true;
  }

  // Broadcast notifications ("ALL") — DANGER alerts always surface when notifications are enabled
  if (notif.targetUid === "ALL") {
    if (notif.type === "danger_alert") {
      return prefs.hypeAlerts;
    }
    const watchesCorridor =
      prefs.watchedCorridors.length === 0 ||
      prefs.watchedCorridors.includes(notif.corridorCode);
    if (!watchesCorridor) return false;
    if (
      (notif.type === "hype_incident" ||
        notif.type === "incident_resolved" ||
        notif.type === "lost_found_alert") &&
      !prefs.hypeAlerts
    ) {
      return false;
    }
    if (notif.type === "crew_alert" && !prefs.crewAndAdminUpdates) {
      return false;
    }
    return true;
  }

  return false;
}

/**
 * Triggers native Browser / OS Web Notification if permission is granted.
 */
export function showBrowserOsNotification(
  title: string,
  body: string,
  tag?: string
): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (window.Notification.permission !== "granted") {
    return false;
  }
  try {
    const n = new window.Notification(title, {
      body,
      tag: tag ?? `tije-${Date.now()}`,
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (window.Notification.permission === "granted") return "granted";
  try {
    return await window.Notification.requestPermission();
  } catch {
    return "denied";
  }
}

export function getBrowserNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission;
}

export interface CreateNotificationInput {
  targetUid: string; // user UID or "ALL"
  type: NotificationType;
  corridorCode: string;
  title: string;
  body: string;
  threadId?: string;
  hubId?: HubId;
  coordinate?: LngLat;
  actorName?: string;
  forceTestId?: boolean;
}

/**
 * Creates a real-time notification in Cloud Firestore (and local mirror),
 * immediately pushing to all subscribed clients!
 */
export async function dispatchAppNotification(
  input: CreateNotificationInput
): Promise<AppNotification | null> {
  const auth = getFirebaseAuth();
  const actorUid = auth?.currentUser?.uid ?? "local-user";

  // Never spam self unless it's an explicit test notification
  if (!input.forceTestId && input.targetUid === actorUid) {
    return null;
  }

  const now = Date.now();
  const id = input.forceTestId
    ? `notif-test-${now.toString(36)}`
    : `notif-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const payload: AppNotification = {
    id,
    targetUid: input.targetUid,
    type: input.type,
    corridorCode: input.corridorCode || "1",
    title: input.title.slice(0, 155),
    body: input.body.slice(0, 480),
    actorName: input.actorName?.slice(0, 75),
    actorUid,
    createdAtMs: now,
    readBy: [],
    ...(input.threadId ? { threadId: input.threadId } : {}),
    ...(input.hubId ? { hubId: input.hubId } : {}),
    ...(input.coordinate ? { coordinate: input.coordinate } : {}),
  };

  // 1. Mirror locally right away for instant cross-tab / same-tab reactivity
  const existing = loadLocalNotifications();
  saveLocalNotifications([payload, ...existing.filter((n) => n.id !== id)]);

  // 2. Write to Cloud Firestore so other logged-in users receive it in real time
  const db = getFirebaseDb();
  if (db && auth?.currentUser && !auth.currentUser.isAnonymous) {
    try {
      const cleanDoc: Record<string, unknown> = {
        id: payload.id,
        targetUid: payload.targetUid,
        type: payload.type,
        corridorCode: payload.corridorCode,
        title: payload.title,
        body: payload.body,
        actorUid: payload.actorUid,
        createdAtMs: payload.createdAtMs,
        readBy: [],
      };
      if (payload.actorName) cleanDoc.actorName = payload.actorName;
      if (payload.threadId) cleanDoc.threadId = payload.threadId;
      if (payload.hubId) cleanDoc.hubId = payload.hubId;
      if (payload.coordinate) cleanDoc.coordinate = payload.coordinate;

      await setDoc(doc(db, NOTIFICATIONS_COLLECTION, payload.id), cleanDoc);
    } catch (err) {
      console.warn("[TJ Notifications] Firestore write skipped:", err);
    }
  }

  return payload;
}

export async function markNotificationAsRead(
  notificationId: string,
  uid: string
): Promise<void> {
  addLocalReadIds(uid, [notificationId]);

  const local = loadLocalNotifications().map((n) =>
    n.id === notificationId && !n.readBy.includes(uid)
      ? { ...n, readBy: [...n.readBy, uid] }
      : n
  );
  saveLocalNotifications(local);

  if (notificationId.startsWith("notif-seed-")) return;

  const db = getFirebaseDb();
  const auth = getFirebaseAuth();
  if (!db || !auth?.currentUser || auth.currentUser.isAnonymous) return;

  try {
    await updateDoc(doc(db, NOTIFICATIONS_COLLECTION, notificationId), {
      readBy: arrayUnion(uid),
    });
  } catch {
    // ignore if doc is local-only
  }
}

export async function markAllNotificationsAsRead(
  notifications: AppNotification[],
  uid: string
): Promise<void> {
  const unreadIds = notifications
    .filter((n) => !isNotificationReadByUser(n, uid))
    .map((n) => n.id);
  if (unreadIds.length === 0) return;

  addLocalReadIds(uid, unreadIds);
  const local = loadLocalNotifications().map((n) =>
    unreadIds.includes(n.id) && !n.readBy.includes(uid)
      ? { ...n, readBy: [...n.readBy, uid] }
      : n
  );
  saveLocalNotifications(local);

  const db = getFirebaseDb();
  const auth = getFirebaseAuth();
  if (!db || !auth?.currentUser || auth.currentUser.isAnonymous) return;

  await Promise.all(
    unreadIds
      .filter((id) => !id.startsWith("notif-seed-"))
      .map((id) =>
        updateDoc(doc(db, NOTIFICATIONS_COLLECTION, id), {
          readBy: arrayUnion(uid),
        }).catch(() => undefined)
      )
  );
}

/**
 * Subscribes to real-time personal + broadcast corridor notifications from Firestore
 * (plus localStorage fallback), merging and sorting newest-first.
 */
export function subscribeNotificationsRealtime(
  uid: string,
  onUpdate: (items: AppNotification[]) => void
): () => void {
  const cloudMap = new Map<string, AppNotification>();
  let localItems = loadLocalNotifications();

  const emitMerged = () => {
    const merged = new Map<string, AppNotification>();
    for (const item of localItems) merged.set(item.id, item);
    for (const [id, item] of cloudMap.entries()) merged.set(id, item);
    const list = Array.from(merged.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
    onUpdate(list.slice(0, 60));
  };

  emitMerged();

  const handleLocalChange = () => {
    localItems = loadLocalNotifications();
    emitMerged();
  };
  if (typeof window !== "undefined") {
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleLocalChange);
    window.addEventListener("storage", handleLocalChange);
  }

  const unsubs: Array<() => void> = [];
  const db = getFirebaseDb();
  const auth = getFirebaseAuth();

  if (db && auth?.currentUser && !auth.currentUser.isAnonymous) {
    // 1. Broadcast corridor alerts (targetUid == "ALL")
    try {
      const qBroadcast = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where("targetUid", "==", "ALL"),
        orderBy("createdAtMs", "desc"),
        limit(30)
      );
      unsubs.push(
        onSnapshot(
          qBroadcast,
          (snap) => {
            snap.forEach((d) => {
              const data = d.data() as AppNotification;
              if (data?.id) cloudMap.set(data.id, data);
            });
            emitMerged();
          },
          () => {
            // Fallback query without composite index if Firestore index is still building
            const qSimple = query(
              collection(db, NOTIFICATIONS_COLLECTION),
              where("targetUid", "==", "ALL"),
              limit(30)
            );
            unsubs.push(
              onSnapshot(
                qSimple,
                (snap) => {
                  snap.forEach((d) => {
                    const data = d.data() as AppNotification;
                    if (data?.id) cloudMap.set(data.id, data);
                  });
                  emitMerged();
                },
                () => undefined
              )
            );
          }
        )
      );
    } catch {
      // ignore
    }

    // 2. Personal notifications (targetUid == uid) — uses deployed composite index
    try {
      const qPersonal = query(
        collection(db, NOTIFICATIONS_COLLECTION),
        where("targetUid", "==", uid),
        orderBy("createdAtMs", "desc"),
        limit(30)
      );
      unsubs.push(
        onSnapshot(
          qPersonal,
          (snap) => {
            snap.forEach((d) => {
              const data = d.data() as AppNotification;
              if (data?.id) cloudMap.set(data.id, data);
            });
            emitMerged();
          },
          () => {
            const qFallback = query(
              collection(db, NOTIFICATIONS_COLLECTION),
              where("targetUid", "==", uid),
              limit(30)
            );
            unsubs.push(
              onSnapshot(
                qFallback,
                (snap) => {
                  snap.forEach((d) => {
                    const data = d.data() as AppNotification;
                    if (data?.id) cloudMap.set(data.id, data);
                  });
                  emitMerged();
                },
                () => undefined
              )
            );
          }
        )
      );
    } catch {
      // ignore
    }
  }

  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleLocalChange);
      window.removeEventListener("storage", handleLocalChange);
    }
    for (const u of unsubs) u();
  };
}

export function formatNotificationAge(createdAtMs: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - createdAtMs) / 60000));
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hari lalu`;
}
