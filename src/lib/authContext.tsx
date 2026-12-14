"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import type { UserProfile, UserRole } from "@/types/tj";
import { getFirebaseAuth, getGoogleProvider } from "@/lib/firebaseClient";
import {
  loadOrCreateUserProfileFromFirestore,
  saveUserProfile,
} from "@/lib/userProfileStore";

export const CREW_ACCESS_CODE = "TJ-CREW-2025";
export const ADMIN_ACCESS_CODE = "TJ-ADMIN-2025";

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

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogleRole: (
    role: UserRole,
    accessCode?: string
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

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user || user.isAnonymous) {
        setFirebaseUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setFirebaseUser(user);
      try {
        const loaded = await loadOrCreateUserProfileFromFirestore({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
        });
        setProfile(loaded);
      } catch {
        setProfile(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogleRole = useCallback(
    async (
      requestedRole: UserRole,
      accessCode?: string
    ): Promise<UserProfile | null> => {
      setAuthError(null);

      // Verify staff access codes before opening Google popup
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

      try {
        setLoading(true);
        const provider = getGoogleProvider();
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
        if (message.includes("popup-closed-by-user")) {
          setAuthError("Popup login Google ditutup sebelum selesai.");
        } else if (message.includes("unauthorized-domain")) {
          setAuthError(
            "Domain ini belum terdaftar di Firebase Authorized Domains."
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
