"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Bus,
  KeyRound,
  Radio,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import type { UserRole } from "@/types/tj";
import {
  ADMIN_ACCESS_CODE,
  CREW_ACCESS_CODE,
  ROLE_HOME_PATH,
  useAuth,
} from "@/lib/authContext";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";

const ROLE_CARDS: Array<{
  role: UserRole;
  title: string;
  subtitle: string;
  badge: string;
  requiresCode: boolean;
  hintCode?: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    role: "user",
    title: "Penumpang (Sahabat Tije)",
    subtitle: "Peta 3D, TJari Rute Memutar, Sahabat Tije & Profil Pribadi",
    badge: "Portal User",
    requiresCode: false,
    icon: User,
  },
  {
    role: "crew",
    title: "Petugas Armada (Crew / PLB)",
    subtitle: "Khusus Pramudi & Pramugara: Siarkan BBM, Cas EV, Break, Trouble",
    badge: "Portal Crew",
    requiresCode: true,
    hintCode: CREW_ACCESS_CODE,
    icon: Radio,
  },
  {
    role: "admin",
    title: "Admin Command Center",
    subtitle: "Khusus Moderasi Utas, Arsip Selesai & Manajemen Akun",
    badge: "Portal Admin",
    requiresCode: true,
    hintCode: ADMIN_ACCESS_CODE,
    icon: ShieldCheck,
  },
];

export default function LoginPage() {
  const router = useRouter();
  const {
    firebaseUser,
    profile,
    loading,
    authError,
    signInWithGoogleRole,
    clearAuthError,
  } = useAuth();

  const [selectedRole, setSelectedRole] = useState<UserRole>("user");
  const [accessCode, setAccessCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // If already signed in with Google, redirect automatically to their strict role home
  useEffect(() => {
    if (!loading && firebaseUser && profile) {
      router.replace(ROLE_HOME_PATH[profile.role]);
    }
  }, [loading, firebaseUser, profile, router]);

  const activeRoleMeta =
    ROLE_CARDS.find((r) => r.role === selectedRole) ?? ROLE_CARDS[0];

  const handleGoogleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const signedProfile = await signInWithGoogleRole(selectedRole, accessCode);
    setSubmitting(false);
    if (signedProfile) {
      router.replace(ROLE_HOME_PATH[signedProfile.role]);
    }
  };

  const handleGoogleRedirectLogin = async () => {
    setSubmitting(true);
    await signInWithGoogleRole(selectedRole, accessCode, {
      forceRedirect: true,
    });
    setSubmitting(false);
  };

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-[#0E3C8C] flex flex-col lg:flex-row">
      {/* Left Brand Panel — Inspired by Official "tije" Blue Identity */}
      <section className="relative lg:w-[46%] px-6 py-8 lg:p-12 flex flex-col justify-between text-white overflow-hidden shrink-0">
        {/* Decorative subtle concentric circles */}
        <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-28 -right-16 w-96 h-96 rounded-full bg-[#1954B8]/40" />

        <div className="relative z-10 flex items-center gap-3">
          <TjPulseLogo size={46} className="shadow-lg rounded-2xl" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-extrabold italic tracking-tight">
                tije
              </span>
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15 border border-white/20">
                PULSE 3D
              </span>
            </div>
            <p className="text-[11px] text-blue-100 font-medium">
              TransJakarta · JakLingko Official-Style Portal
            </p>
          </div>
        </div>

        <div className="relative z-10 my-8 lg:my-0 space-y-4 max-w-md">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F58220] text-white text-[11px] font-bold shadow-sm">
            <Sparkles className="w-3.5 h-3.5" />
            <span>211 Rute GTFS Resmi · Cloud Firestore Live</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Perjalanan TransJakarta Lebih{" "}
            <span className="text-[#F58220]">Cepat &amp; Terpantau</span>.
          </h1>
          <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
            Masuk dengan akun Google Anda. Setiap peran memiliki portal terpisah:
            Penumpang untuk peta &amp; TJari Rute, Petugas Armada untuk status
            BBM/Cas EV/Trouble, serta Admin untuk Command Center.
          </p>

          <div className="grid grid-cols-3 gap-2.5 pt-2">
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
              <div className="font-mono text-lg font-extrabold">211</div>
              <div className="text-[11px] text-blue-100">Rute Resmi TJ</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
              <div className="font-mono text-lg font-extrabold">60fps</div>
              <div className="text-[11px] text-blue-100">Peta 3D &amp; 2D</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
              <div className="font-mono text-lg font-extrabold">Rp3.500</div>
              <div className="text-[11px] text-blue-100">Integrasi BRT</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 hidden lg:flex items-center gap-2 text-xs text-blue-200">
          <Bus className="w-4 h-4" />
          <span>100% Ekosistem TransJakarta · Autentikasi Google + RBAC</span>
        </div>
      </section>

      {/* Right White Login Card */}
      <section className="flex-1 bg-[#F3F6FB] rounded-t-[2rem] lg:rounded-t-none lg:rounded-l-[2.5rem] px-5 py-7 sm:p-10 flex items-center justify-center">
        <form
          onSubmit={handleGoogleLogin}
          className="w-full max-w-md bg-white rounded-3xl border border-slate-200/90 shadow-[0_12px_40px_rgba(14,60,140,0.08)] p-6 sm:p-7 space-y-5"
        >
          <div>
            <h2 className="text-xl font-extrabold text-[#0E3C8C] tracking-tight">
              Selamat Datang di <span className="italic">tije</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Pilih portal sesuai peran Anda, lalu lanjutkan dengan akun Google.
            </p>
          </div>

          {/* Role Selector Cards */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pilih Portal Akses
            </div>
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              const active = selectedRole === card.role;
              return (
                <button
                  key={card.role}
                  type="button"
                  onClick={() => {
                    setSelectedRole(card.role);
                    setAccessCode("");
                    clearAuthError();
                  }}
                  className={`w-full text-left rounded-2xl p-3.5 border-2 transition flex items-start gap-3 ${
                    active
                      ? "border-[#0E3C8C] bg-[#EEF4FF]"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      active
                        ? "bg-[#0E3C8C] text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-extrabold ${
                          active ? "text-[#0E3C8C]" : "text-slate-900"
                        }`}
                      >
                        {card.title}
                      </span>
                      <span
                        className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded-full ${
                          active
                            ? "bg-[#F58220] text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {card.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {card.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Access Code Input for Crew / Admin */}
          {activeRoleMeta.requiresCode && (
            <div className="rounded-2xl bg-[#EEF4FF] border border-[#0E3C8C]/20 p-3.5 space-y-2">
              <label
                htmlFor="tije-access-code"
                className="flex items-center gap-1.5 text-[11px] font-bold text-[#0E3C8C]"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  Kode Akses{" "}
                  {selectedRole === "crew" ? "Petugas Armada" : "Admin"}
                </span>
              </label>
              <input
                id="tije-access-code"
                type="password"
                required
                value={accessCode}
                onChange={(e) => {
                  setAccessCode(e.target.value);
                  clearAuthError();
                }}
                placeholder={
                  selectedRole === "crew"
                    ? "Masukkan kode petugas (TJ-CREW-2025)"
                    : "Masukkan kode admin (TJ-ADMIN-2025)"
                }
                className="w-full rounded-xl bg-white border border-slate-300 px-3 py-2 font-mono text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0E3C8C]"
              />
              <p className="text-[10px] text-slate-500 font-mono">
                Demo code: <strong className="text-[#0E3C8C]">{activeRoleMeta.hintCode}</strong>
              </p>
            </div>
          )}

          {/* Error Banner */}
          {authError && (
            <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {/* Official Google Sign-In Button */}
          <button
            type="submit"
            disabled={submitting || loading}
            className="w-full py-3 px-4 rounded-2xl bg-[#0E3C8C] hover:bg-[#0B2E6E] active:scale-[0.99] text-white text-xs font-extrabold flex items-center justify-center gap-2.5 shadow-[0_8px_20px_rgba(14,60,140,0.28)] transition disabled:opacity-50"
          >
            <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
            </span>
            <span>
              {submitting
                ? "Menghubungkan akun Google..."
                : `Masuk dengan Google sebagai ${
                    selectedRole === "user"
                      ? "Penumpang"
                      : selectedRole === "crew"
                        ? "Petugas Crew"
                        : "Admin"
                  }`}
            </span>
          </button>

          {/* Secondary Redirect Mode Button for Mobile / PWA */}
          <button
            type="button"
            disabled={submitting || loading}
            onClick={() => void handleGoogleRedirectLogin()}
            className="w-full py-2 px-4 rounded-xl bg-[#EEF4FF] hover:bg-[#DDE9FF] text-[#0E3C8C] text-[11px] font-bold transition disabled:opacity-50"
          >
            Login lewat Redirect Halaman Penuh (Direkomendasikan untuk HP / PWA)
          </button>

          <p className="text-[11px] text-center text-slate-400 leading-relaxed">
            Akses terisolasi per peran: Akun Penumpang hanya membuka Beranda &amp; Profil, Crew hanya membuka Panel Petugas, dan Admin hanya membuka Command Center.
          </p>
        </form>
      </section>
    </main>
  );
}
