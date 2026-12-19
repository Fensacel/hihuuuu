"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  browserLocalPersistence,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import type { UserProfile, UserRole } from "@/types/tj";
import { getFirebaseAuth, getGoogleProvider } from "@/lib/firebaseClient";
import {
  loadOrCreateUserProfileFromFirestore,
  saveUserProfile,
  subscribeUserProfileRealtime,
} from "@/lib/userProfileStore";

export const CREW_ACCESS_CODE = "TJ-CREW-2025";
export const ADMIN_ACCESS_CODE = "TJ-ADMIN-2025";

const PENDING_ROLE_KEY = "tije_pending_oauth_role_v1";

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  user: "/",
  crew: "/crew",
  admin: "/admin",
};

export const ROLE_DISPLAY_LABEL: Record<UserRole, string> = {
  user: "Penumpang (Sahabat Tije)",
  crew: "Petugas Armada (Crew / PLB)",
  admin: "Admin Command Center",
};

function savePendingRole(role: UserRole): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_ROLE_KEY, role);
    window.localStorage.setItem(PENDING_ROLE_KEY, role);
  } catch {
    // ignore storage errors
  }
}

function consumePendingRole(): UserRole | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw =
      window.sessionStorage.getItem(PENDING_ROLE_KEY) ||
      window.localStorage.getItem(PENDING_ROLE_KEY);
    window.sessionStorage.removeItem(PENDING_ROLE_KEY);
    window.localStorage.removeItem(PENDING_ROLE_KEY);
    if (raw === "user" || raw === "crew" || raw === "admin") {
      return raw;
    }
  } catch {
    // ignore
  }
  return undefined;
}

function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    Boolean(nav.standalone)
  );
}

function isMobileBrowser(): boolean {
  if (typeof window === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(window.navigator.userAgent);
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogleRole: (
    role: UserRole,
    accessCode?: string,
    options?: { forceRedirect?: boolean }
  ) => Promise<UserProfile | null>;
  logout: () => Promise<void>;
  updateProfile: (next: UserProfile) => void;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    let active = true;

    // 1. Ensure persistent local session across mobile redirects & PWA launches
    void setPersistence(auth, browserLocalPersistence).catch(() => {});

    // 2. Complete Google OAuth Redirect flow (mobile / standalone PWA fallback)
    void getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;
        const signedUser = result.user;
        const pendingRole = consumePendingRole();
        const loaded = await loadOrCreateUserProfileFromFirestore({
          uid: signedUser.uid,
          displayName: signedUser.displayName,
          email: signedUser.email,
          photoURL: signedUser.photoURL,
          requestedRole: pendingRole,
        });
        if (!active) return;
        setFirebaseUser(signedUser);
        setProfile(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes("unauthorized-domain")) {
          setAuthError(
            "Domain ini belum terdaftar di Firebase Authorized Domains (Authentication → Settings → Authorized domains)."
          );
        } else if (message.includes("network-request-failed")) {
          setAuthError(
            "Koneksi ke server Google Auth gagal (network-request-failed). Periksa sinyal internet/DNS atau matikan AdBlocker/VPN lalu coba lagi."
          );
        }
      });

    // 3. Subscribe to Firebase Auth state changes + real-time profile document listener
    let unsubProfile: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (!user || user.isAnonymous) {
        setFirebaseUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setFirebaseUser(user);
      const pendingRole = consumePendingRole();
      try {
        const loaded = await loadOrCreateUserProfileFromFirestore({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
          requestedRole: pendingRole,
        });
        if (!active) return;
        setProfile(loaded);
        unsubProfile = subscribeUserProfileRealtime(user.uid, (liveProfile) => {
          if (!active) return;
          setProfile(liveProfile);
        });
      } catch {
        if (!active) return;
        setProfile(null);
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      if (unsubProfile) unsubProfile();
      unsubscribe();
    };
  }, []);

  const signInWithGoogleRole = useCallback(
    async (
      requestedRole: UserRole,
      accessCode?: string,
      options?: { forceRedirect?: boolean }
    ): Promise<UserProfile | null> => {
      setAuthError(null);

      // Verify staff access codes before opening Google OAuth
      const trimmedCode = (accessCode || "").trim().toUpperCase();
      if (requestedRole === "crew" && trimmedCode !== CREW_ACCESS_CODE) {
        setAuthError(
          `Kode Akses Petugas tidak valid. Gunakan kode operasional (${CREW_ACCESS_CODE}).`
        );
        return null;
      }
      if (requestedRole === "admin" && trimmedCode !== ADMIN_ACCESS_CODE) {
        setAuthError(
          `Kode Akses Admin tidak valid. Gunakan kode Command Center (${ADMIN_ACCESS_CODE}).`
        );
        return null;
      }

      const auth = getFirebaseAuth();
      if (!auth) {
        setAuthError("Konfigurasi Firebase belum tersedia.");
        return null;
      }

      const provider = getGoogleProvider();

      // In installed Standalone PWA or explicit redirect mode, use signInWithRedirect
      // because mobile PWAs frequently block cross-window popup communication
      if (options?.forceRedirect || isStandalonePwa()) {
        try {
          setLoading(true);
          savePendingRole(requestedRole);
          await setPersistence(auth, browserLocalPersistence).catch(() => {});
          await signInWithRedirect(auth, provider);
          return null;
        } catch (redirectErr) {
          setLoading(false);
          const msg =
            redirectErr instanceof Error
              ? redirectErr.message
              : "Gagal mengalihkan ke Google Login.";
          setAuthError(`Login Google gagal: ${msg}`);
          return null;
        }
      }

      try {
        setLoading(true);
        await setPersistence(auth, browserLocalPersistence).catch(() => {});
        const result = await signInWithPopup(auth, provider);
        const signedUser = result.user;

        const loaded = await loadOrCreateUserProfileFromFirestore({
          uid: signedUser.uid,
          displayName: signedUser.displayName,
          email: signedUser.email,
          photoURL: signedUser.photoURL,
          requestedRole,
        });

        setFirebaseUser(signedUser);
        setProfile(loaded);
        return loaded;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Gagal masuk dengan Google.";

        // Automatically fall back to Redirect on mobile browsers or blocked popups
        const shouldFallbackToRedirect =
          message.includes("popup-blocked") ||
          message.includes("operation-not-supported-in-this-environment") ||
          (isMobileBrowser() && message.includes("network-request-failed"));

        if (shouldFallbackToRedirect) {
          try {
            savePendingRole(requestedRole);
            await signInWithRedirect(auth, provider);
            return null;
          } catch (fallbackErr) {
            const fbMsg =
              fallbackErr instanceof Error ? fallbackErr.message : message;
            setAuthError(
              `Login Google gagal (${fbMsg}). Pastikan koneksi internet stabil dan tidak membuka dari alamat IP lokal HTTP.`
            );
            return null;
          }
        }

        if (message.includes("popup-closed-by-user")) {
          setAuthError("Popup login Google ditutup sebelum selesai.");
        } else if (message.includes("unauthorized-domain")) {
          setAuthError(
            "Domain ini belum terdaftar di Firebase Console → Authentication → Settings → Authorized domains."
          );
        } else if (message.includes("network-request-failed")) {
          setAuthError(
            "Gagal terhubung ke server Google Auth (network-request-failed). Pastikan sinyal 5G/Wi-Fi stabil atau nonaktifkan AdBlocker/DNS pemblokir lalu coba lagi."
          );
        } else {
          setAuthError(`Login Google gagal: ${message}`);
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await signOut(auth).catch(() => {});
    }
    setFirebaseUser(null);
    setProfile(null);
  }, []);

  const updateProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    saveUserProfile(next);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        authError,
        signInWithGoogleRole,
        logout,
        updateProfile,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
