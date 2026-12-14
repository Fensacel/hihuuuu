import type { SocialThread, UserProfile } from "@/types/tj";

const PROFILE_KEY = "tj_pulse_user_profile_v1";
const USER_THREADS_KEY = "tj_pulse_user_threads_v1";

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

export function saveUserProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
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
