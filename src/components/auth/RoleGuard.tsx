"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LogOut, ShieldAlert } from "lucide-react";
import type { UserRole } from "@/types/tj";
import {
  ROLE_DISPLAY_LABEL,
  ROLE_HOME_PATH,
  useAuth,
} from "@/lib/authContext";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

/**
 * Enforces strict role isolation:
 * - Unauthenticated users -> redirected to /login
 * - `user` -> ONLY `/` & `/profile`
 * - `crew` -> ONLY `/crew`
 * - `admin` -> ONLY `/admin`
 */
export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const router = useRouter();
  const { firebaseUser, profile, loading, logout } = useAuth();

  useEffect(() => {
    if (!loading && (!firebaseUser || !profile)) {
      router.replace("/login");
    }
  }, [loading, firebaseUser, profile, router]);

  if (loading || !firebaseUser || !profile) {
    return (
      <main
        suppressHydrationWarning
        className="h-[100dvh] w-full flex flex-col items-center justify-center bg-[#F3F6FB] text-[#0E3C8C] px-6"
      >
        <section
          suppressHydrationWarning
          className="flex flex-col items-center gap-3"
        >
          <TjPulseLogo size={54} />
          <p
            suppressHydrationWarning
            className="text-sm font-extrabold tracking-tight text-[#0E3C8C]"
          >
            Memuat sesi Tije...
          </p>
          <span
            suppressHydrationWarning
            className="block w-32 h-1.5 rounded-full bg-blue-100 overflow-hidden"
          >
            <span
              suppressHydrationWarning
              className="block h-full w-1/2 bg-[#0E3C8C] rounded-full animate-pulse"
            />
          </span>
        </section>
      </main>
    );
  }

  if (!allowedRoles.includes(profile.role)) {
    const targetHome = ROLE_HOME_PATH[profile.role];
    const allowedLabel = allowedRoles
      .map((r) => ROLE_DISPLAY_LABEL[r])
      .join(" / ");

    return (
      <main className="h-[100dvh] w-full flex items-center justify-center bg-[#F3F6FB] px-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-xl p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF3E8] text-[#F58220] flex items-center justify-center">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E8F0FE] text-[#0E3C8C]">
              Akses Terbatas · RBAC Tije
            </span>
            <h1 className="text-lg font-extrabold text-slate-900">
              Halaman Tidak Sesuai Peran Akun
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Anda masuk sebagai{" "}
              <strong className="text-[#0E3C8C]">
                {ROLE_DISPLAY_LABEL[profile.role]}
              </strong>{" "}
              ({profile.email ?? profile.name}). Halaman ini khusus untuk{" "}
              <strong className="text-slate-900">{allowedLabel}</strong>.
            </p>
          </div>

          <div className="space-y-2 pt-2">
            <Link
              href={targetHome}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#0E3C8C] hover:bg-[#0B2E6E] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition shadow-sm"
            >
              <span>Buka Portal {ROLE_DISPLAY_LABEL[profile.role]}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
              className="w-full py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar &amp; Ganti Akun Google</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
