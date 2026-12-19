import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
} from "firebase/firestore";
import type { SocialThread, UserProfile, UserRole } from "@/types/tj";
import {
  getFirebaseAuth,
  getFirebaseDb,
  stripUndefined,
} from "@/lib/firebaseClient";

const PROFILE_KEY_PREFIX = "tj_pulse_profile_uid_v2_";
const USER_THREADS_KEY = "tj_pulse_user_threads_v1";
const PROFILES_COLLECTION = "profiles";

export const DEFAULT_USER_PROFILE: UserProfile = {
  role: "user",
  name: "Sahabat Tije",
  handle: "@sahabat_tije",
  roleTitle: "Komuter Harian TransJakarta",
  primaryCorridor: "1",
  joinedLabel: "Anggota Tije",
  liveGpsSessions: 0,
  verificationsCount: 0,
};

export const DEFAULT_USER_OWNED_THREAD_IDS: string[] = [];

function getStorageKey(uid?: string): string {
  return `${PROFILE_KEY_PREFIX}${uid || "guest"}`;
}

export function deriveHandleFromUser(
  name?: string | null,
  email?: string | null
): string {
  const base =
    email?.split("@")[0] ||
    name?.toLowerCase().replace(/[^a-z0-9]+/g, "_") ||
    "sahabat_tije";
  return `@${base.replace(/[^a-z0-9_]/gi, "").slice(0, 22).toLowerCase()}`;
}

export function loadUserProfile(uid?: string): UserProfile {
  if (typeof window === "undefined") return DEFAULT_USER_PROFILE;
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return DEFAULT_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return {
      ...DEFAULT_USER_PROFILE,
      ...parsed,
    };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export async function syncUserProfileToFirestore(
  profile: UserProfile
): Promise<void> {
  const db = getFirebaseDb();
  const auth = getFirebaseAuth();
  const uid = profile.uid || auth?.currentUser?.uid;
  if (!db || !uid) return;
  try {
    await setDoc(
      doc(db, PROFILES_COLLECTION, uid),
      stripUndefined({
        ...profile,
        uid,
        updatedAtMs: Date.now(),
      }),
      { merge: true }
    );
  } catch (err) {
    console.warn("[TJ Pulse Firestore] syncUserProfile failed:", err);
  }
}

export async function loadOrCreateUserProfileFromFirestore(params: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  requestedRole?: UserRole;
}): Promise<UserProfile> {
  const { uid, displayName, email, photoURL, requestedRole } = params;
  const db = getFirebaseDb();
  const nowDate = new Date();
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const joinedLabel = `Bergabung ${monthNames[nowDate.getMonth()]} ${nowDate.getFullYear()}`;

  const fallbackRoleTitle = (role: UserRole) =>
    role === "admin"
      ? "Admin Command Center TransJakarta"
      : role === "crew"
        ? "Petugas Armada (Pramudi / PLB)"
        : "Komuter Harian TransJakarta";

  const baseProfile: UserProfile = {
    uid,
    email: email || undefined,
    photoURL: photoURL || undefined,
    role: requestedRole ?? "user",
    name: displayName?.trim() || "Sahabat Tije",
    handle: deriveHandleFromUser(displayName, email),
    roleTitle: fallbackRoleTitle(requestedRole ?? "user"),
    primaryCorridor: "1",
    joinedLabel,
    liveGpsSessions: 0,
    verificationsCount: 0,
  };

  if (!db) {
    saveUserProfile(baseProfile);
    return baseProfile;
  }

  try {
    const ref = doc(db, PROFILES_COLLECTION, uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as Partial<UserProfile>;
      const resolvedRole: UserRole =
        requestedRole ?? existing.role ?? "user";
      const merged: UserProfile = {
        ...baseProfile,
        ...existing,
        uid,
        email: email || existing.email,
        photoURL: photoURL || existing.photoURL,
        role: resolvedRole,
        roleTitle:
          requestedRole && requestedRole !== existing.role
            ? fallbackRoleTitle(resolvedRole)
            : existing.roleTitle || fallbackRoleTitle(resolvedRole),
      };
      if (typeof window !== "undefined") {
        window.localStorage.setItem(getStorageKey(uid), JSON.stringify(merged));
      }
      if (requestedRole && requestedRole !== existing.role) {
        await setDoc(
          ref,
          stripUndefined({ ...merged, updatedAtMs: Date.now() }),
          { merge: true }
        );
      }
      return merged;
    }

    await setDoc(
      ref,
      stripUndefined({
        ...baseProfile,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      }),
      { merge: true }
    );
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        getStorageKey(uid),
        JSON.stringify(baseProfile)
      );
    }
    return baseProfile;
  } catch (err) {
    console.warn("[TJ Pulse Firestore] loadOrCreateUserProfile failed:", err);
    saveUserProfile(baseProfile);
    return baseProfile;
  }
}

export async function listAllProfilesFromFirestore(): Promise<UserProfile[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, PROFILES_COLLECTION));
    return snap.docs.map((d) => ({
      ...DEFAULT_USER_PROFILE,
      ...(d.data() as Partial<UserProfile>),
      uid: d.id,
    }));
  } catch (err) {
    console.warn("[TJ Pulse Firestore] listAllProfiles failed:", err);
    return [];
  }
}

/**
 * Real-time listener for a single user's profile (`profiles/{uid}`).
 * Syncs role changes by Admin and profile/notification edits across all devices instantly.
 */
export function subscribeUserProfileRealtime(
  uid: string,
  onUpdate: (profile: UserProfile) => void
): () => void {
  const db = getFirebaseDb();
  if (!db || !uid) return () => {};
  return onSnapshot(
    doc(db, PROFILES_COLLECTION, uid),
    (snap) => {
      if (!snap.exists()) return;
      const merged: UserProfile = {
        ...DEFAULT_USER_PROFILE,
        ...(snap.data() as Partial<UserProfile>),
        uid: snap.id,
      };
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(getStorageKey(uid), JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      onUpdate(merged);
    },
    (err) => {
      console.warn("[TJ Pulse Firestore] profile listener warning:", err);
    }
  );
}

/**
 * Real-time listener for all registered profiles (Admin Command Center).
 */
export function subscribeAllProfilesRealtime(
  onUpdate: (profiles: UserProfile[]) => void,
  onError?: () => void
): () => void {
  const db = getFirebaseDb();
  if (!db) {
    onError?.();
    return () => {};
  }
  return onSnapshot(
    collection(db, PROFILES_COLLECTION),
    (snap) => {
      const list: UserProfile[] = snap.docs.map((d) => ({
        ...DEFAULT_USER_PROFILE,
        ...(d.data() as Partial<UserProfile>),
        uid: d.id,
      }));
      onUpdate(list);
    },
    (err) => {
      console.warn("[TJ Pulse Firestore] all profiles listener warning:", err);
      onError?.();
    }
  );
}

export async function adminUpdateUserRoleInFirestore(
  targetUid: string,
  role: UserRole
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db) return false;
  try {
    const roleTitle =
      role === "admin"
        ? "Admin Command Center TransJakarta"
        : role === "crew"
          ? "Petugas Armada (Pramudi / PLB)"
          : "Komuter Harian TransJakarta";
    await setDoc(
      doc(db, PROFILES_COLLECTION, targetUid),
      { role, roleTitle, updatedAtMs: Date.now() },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn("[TJ Pulse Firestore] adminUpdateUserRole failed:", err);
    return false;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getStorageKey(profile.uid),
      JSON.stringify(profile)
    );
  } catch {
    // ignore storage quota errors
  }
  void syncUserProfileToFirestore(profile);
}

export function incrementUserStat(
  field: "liveGpsSessions" | "verificationsCount",
  currentProfile?: UserProfile
): UserProfile {
  const auth = getFirebaseAuth();
  const uid = currentProfile?.uid || auth?.currentUser?.uid;
  const current = currentProfile ?? loadUserProfile(uid);
  const updated: UserProfile = {
    ...current,
    [field]: (current[field] ?? 0) + 1,
  };
  saveUserProfile(updated);
  return updated;
}

export function loadCustomUserThreads(): SocialThread[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(USER_THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SocialThread[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomUserThreads(threads: SocialThread[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(USER_THREADS_KEY, JSON.stringify(threads));
  } catch {
    // ignore
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TJ";
  return parts
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
