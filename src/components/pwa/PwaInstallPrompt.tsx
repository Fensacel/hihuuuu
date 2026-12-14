"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface Window {
    __tijeDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

const DISMISS_KEY = "tije_pwa_banner_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function checkIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    Boolean(nav.standalone)
  );
}

function checkIsIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

/**
 * Registers the PWA Service Worker (/sw.js) globally and renders a clean,
 * dismissible "Install Aplikasi tije" prompt on supported Android/Desktop/iOS browsers.
 */
export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);
  const [installedToast, setInstalledToast] = useState(false);

  useEffect(() => {
    // 1. Register Service Worker cleanly
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" ||
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          console.warn("[tije PWA] Service Worker registration skipped:", err);
        });
    }

    const standalone = checkIsStandalone();
    setIsStandalone(standalone);
    setIsIos(checkIsIosSafari());

    // Check recent dismissal
    try {
      const raw = window.localStorage.getItem(DISMISS_KEY);
      const ts = raw ? Number(raw) : 0;
      const recentlyDismissed = ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
      setDismissed(recentlyDismissed);
    } catch {
      setDismissed(false);
    }

    if (window.__tijeDeferredPrompt) {
      setDeferredPrompt(window.__tijeDeferredPrompt);
    }

    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      const promptEv = ev as BeforeInstallPromptEvent;
      window.__tijeDeferredPrompt = promptEv;
      setDeferredPrompt(promptEv);
    };

    const onInstalled = () => {
      window.__tijeDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstalledToast(true);
      setTimeout(() => setInstalledToast(false), 4500);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        window.__tijeDeferredPrompt = null;
        setDeferredPrompt(null);
        setDismissed(true);
      }
    } catch {
      // ignore
    }
  };

  if (installedToast) {
    return (
      <div className="fixed bottom-4 right-4 z-[70] rounded-2xl bg-[#1BAC47] text-white px-4 py-2.5 shadow-xl flex items-center gap-2 text-xs font-extrabold">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Aplikasi tije berhasil dipasang di perangkat Anda!</span>
      </div>
    );
  }

  if (isStandalone || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  return (
    <div className="fixed top-[74px] left-3 right-3 md:top-auto md:left-auto md:bottom-6 md:right-20 md:w-[340px] z-[45]">
      <div className="rounded-2xl bg-[#0E3C8C] text-white p-3 shadow-[0_14px_38px_rgba(14,60,140,0.34)] border border-white/15 flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt="tije app"
          className="w-10 h-10 rounded-xl shrink-0 border border-white/20"
        />

        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold leading-tight">
            Pasang Aplikasi tije
          </div>
          {deferredPrompt ? (
            <p className="text-[10px] text-blue-100 mt-0.5 leading-snug">
              Akses Peta 3D &amp; TJari Rute lebih cepat langsung dari layar utama.
            </p>
          ) : (
            <p className="text-[10px] text-blue-100 mt-0.5 leading-snug flex items-center gap-1 flex-wrap">
              <span>Tap</span>
              <Share className="w-3 h-3 inline text-[#FFD19E]" />
              <span>lalu pilih &ldquo;Tambah ke Layar Utama&rdquo;.</span>
            </p>
          )}
        </div>

        {deferredPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="px-3 py-1.5 rounded-xl bg-[#F58220] hover:bg-[#E07112] text-white text-[11px] font-extrabold inline-flex items-center gap-1 transition shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup ajakan install"
          className="text-blue-200 hover:text-white p-1 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Reusable on-demand PWA Install card for /profile so users can always install
 * the app even if they previously dismissed the banner.
 */
export function PwaInstallCard() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setIsStandalone(checkIsStandalone());
    setIsIos(checkIsIosSafari());
    if (window.__tijeDeferredPrompt) {
      setDeferredPrompt(window.__tijeDeferredPrompt);
    }
    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      const p = ev as BeforeInstallPromptEvent;
      window.__tijeDeferredPrompt = p;
      setDeferredPrompt(p);
    };
    const onInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setStatusMsg("Aplikasi tije sudah terpasang!");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        window.__tijeDeferredPrompt = null;
        setDeferredPrompt(null);
        setStatusMsg("Aplikasi tije sedang dipasang ke perangkat Anda.");
      }
      return;
    }
    if (isIos) {
      setStatusMsg(
        'Di Safari iPhone/iPad: tap ikon Share (kotak panah atas) lalu pilih "Tambah ke Layar Utama".'
      );
      return;
    }
    setStatusMsg(
      'Klik ikon Install (komputer/panah) di sebelah kanan address bar browser atau menu ⋮ → "Install tije".'
    );
  };

  return (
    <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-11 h-11 rounded-2xl bg-[#EEF4FF] text-[#0E3C8C] flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-extrabold tracking-tight text-[#0E3C8C]">
              Aplikasi tije (PWA)
            </h2>
            <span
              className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isStandalone
                  ? "bg-[#E9F9EE] text-[#1BAC47]"
                  : "bg-[#FFF3E6] text-[#F58220]"
              }`}
            >
              {isStandalone ? "Terpasang" : "Siap Diinstall"}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isStandalone
              ? "Anda sedang membuka tije dalam mode aplikasi penuh (Standalone PWA)."
              : "Pasang ke layar utama HP/Desktop agar buka instan, layar penuh, dan cache 211 rute lebih cepat."}
          </p>
          {statusMsg && (
            <p className="text-[11px] font-semibold text-[#0E3C8C] mt-1.5">
              {statusMsg}
            </p>
          )}
        </div>
      </div>

      {!isStandalone && (
        <button
          type="button"
          onClick={() => void handleInstall()}
          className="px-4 py-2 rounded-xl bg-[#0E3C8C] hover:bg-[#0B2E6E] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0"
        >
          <Download className="w-4 h-4 text-[#F58220]" />
          <span>{deferredPrompt ? "Install Sekarang" : "Cara Pasang PWA"}</span>
        </button>
      )}
    </section>
  );
}
