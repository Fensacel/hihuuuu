import { doc, getDoc, setDoc } from "firebase/firestore";
import type { SocialThread, UserProfile } from "@/types/tj";
import {
  ensureAnonymousAuth,
  getFirebaseDb,
  stripUndefined,
} from "@/lib/firebaseClient";

const PROFILE_KEY = "tj_pulse_user_profile_v1";
const USER_THREADS_KEY = "tj_pulse_user_threads_v1";
const PROFILES_COLLECTION = "profiles";

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: "Penumpang TJ",
  handle: "@komuter_tj",
  roleTitle: "Komuter Harian Poros Sudirman – Thamrin",
  primaryCorridor: "1",
  joinedLabel: "Bergabung Jan 2025",
  liveGpsSessions: 12,
  verificationsCount: 19,
};

/**
 * Deterministic initial threads authored by the default commuter so /profile
 * immediately demonstrates rich history on first visit (zero SSR mismatch).
 */
export const DEFAULT_USER_OWNED_THREAD_IDS: string[] = [
  "thr-k1-dukuh-atas",
  "thr-k13-csw-suggestion",
];

export function loadUserProfile(): UserProfile {
  if (typeof window === "undefined") return DEFAULT_USER_PROFILE;
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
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

async function syncUserProfileToFirestore(profile: UserProfile): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;
  try {
    const user = await ensureAnonymousAuth();
    if (!user) return;
    await setDoc(
      doc(db, PROFILES_COLLECTION, user.uid),
      stripUndefined({
        ...profile,
        updatedAtMs: Date.now(),
      }),
      { merge: true }
    );
  } catch (err) {
    console.warn("[TJ Pulse Firestore] syncUserProfile failed:", err);
  }
}

export async function hydrateUserProfileFromFirestore(): Promise<UserProfile> {
  const local = loadUserProfile();
  const db = getFirebaseDb();
  if (!db) return local;
  try {
    const user = await ensureAnonymousAuth();
    if (!user) return local;
    const snap = await getDoc(doc(db, PROFILES_COLLECTION, user.uid));
    if (snap.exists()) {
      const cloud = {
        ...DEFAULT_USER_PROFILE,
        ...(snap.data() as Partial<UserProfile>),
      };
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PROFILE_KEY, JSON.stringify(cloud));
      }
      return cloud;
    }
    // Seed profile document to Firestore for this anonymous UID
    await setDoc(
      doc(db, PROFILES_COLLECTION, user.uid),
      stripUndefined({ ...local, updatedAtMs: Date.now() }),
      { merge: true }
    );
    return local;
  } catch {
    return local;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
  void syncUserProfileToFirestore(profile);
}

export function incrementUserStat(
  field: "liveGpsSessions" | "verificationsCount"
): UserProfile {
  const current = loadUserProfile();
  const updated: UserProfile = {
    ...current,
    [field]: current[field] + 1,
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
