"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowBigUp,
  Check,
  CheckCircle2,
  GitBranch,
  MapPin,
  MessageCircle,
  PackageSearch,
  Repeat2,
  Send,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import type { HubId, LngLat, SocialThread } from "@/types/tj";
import {
  computeHypeScore,
  formatMinutesAgo,
  isThreadDanger,
  isThreadDangerTag,
  isThreadHype,
  resolveFollowUpStatus,
} from "@/lib/hypeEngine";

interface ThreadCardProps {
  thread: SocialThread;
  onEcho: (threadId: string) => void;
  onUpvote: (threadId: string) => void;
  onVoteStillHappening: (threadId: string) => void;
  onVoteCleared: (threadId: string) => void;
  onAddComment: (threadId: string, content: string) => void;
  onViewOnMap: (coord: LngLat, corridorCode: string) => void;
  onOpenDetour: (
    corridorCode: string,
    hubId?: HubId,
    coordinate?: LngLat
  ) => void;
}

function CategoryBadge({ thread }: { thread: SocialThread }) {
  if (thread.category === "incident") {
    if (thread.status === "resolved") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#10B981]/30 text-[10px] font-bold">
          <CheckCircle2 className="w-3 h-3" />
          Sudah Lancar
        </span>
      );
    }
    if (isThreadDangerTag(thread)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold shadow-xs">
          <AlertTriangle className="w-3 h-3 text-[#DC2626] fill-[#FACC15]" />
          DANGER · Demo / Kerusuhan
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F58220] text-white text-[10px] font-bold">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
        </span>
        Ada Kendala
      </span>
    );
  }
  if (thread.category === "lost_found") {
    const isFound = thread.lostFoundType === "found";
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
          isFound
            ? "bg-[#ECFDF5] text-[#047857] border-[#10B981]/30"
            : "bg-[#FFF7ED] text-[#C2410C] border-[#F58220]/35"
        }`}
      >
        <PackageSearch className="w-3 h-3" />
        {isFound ? "Lost & Found · Ditemukan" : "Lost & Found · Hilang"}
      </span>
    );
  }
  if (thread.category === "critique") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] border border-red-200 text-[10px] font-bold">
        Kritik
      </span>
    );
  }
  if (thread.category === "suggestion") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#0E3C8C] border border-[#0E3C8C]/20 text-[10px] font-bold">
        Saran
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#10B981]/30 text-[10px] font-bold">
      Kesan
    </span>
  );
}

export function ThreadCard({
  thread,
  onEcho,
  onUpvote,
  onVoteStillHappening,
  onVoteCleared,
  onAddComment,
  onViewOnMap,
  onOpenDetour,
}: ThreadCardProps) {
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sharedCopied, setSharedCopied] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const handleShareThread = async () => {
    const statusTag =
      thread.category === "incident"
        ? thread.status === "resolved"
          ? "[SUDAH LANCAR]"
          : isThreadHype(thread)
            ? "[HYPE · KENDALA]"
            : "[KENDALA]"
        : `[${thread.category.toUpperCase()}]`;
    const stopPart = thread.stopName ? ` · ${thread.stopName}` : "";
    const shareUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/?tab=feed&corridor=${encodeURIComponent(thread.corridorCode)}`
        : "";
    const shareText = `${statusTag} TransJakarta K${thread.corridorCode}${stopPart}\n${thread.title}\n${thread.content}\n\nPantau Peta 3D & Rute Memutar Tije: ${shareUrl}`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Tije · Koridor ${thread.corridorCode}${stopPart}`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall through to clipboard
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareText);
        setSharedCopied(true);
        setTimeout(() => setSharedCopied(false), 2400);
      } catch {
        // ignore
      }
    }
  };

  const hype = isThreadHype(thread);
  const dangerActive = isThreadDanger(thread);
  const hypeScore = computeHypeScore(thread);
  const followUpStatus =
    thread.category !== "incident" ? resolveFollowUpStatus(thread) : null;

  const initials = thread.authorName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed) return;
    onAddComment(thread.id, trimmed);
    setReplyText("");
    setShowReplyBox(false);
  };

  return (
    <article
      className={`rounded-2xl p-3.5 shadow-xs border ${
        dangerActive
          ? "bg-[#FFF8F8] border-red-300 ring-1 ring-red-200/70"
          : "bg-white border-slate-200/90"
      }`}
    >
      <div className="flex gap-2.5">
        {/* Left Column: Avatar + Thread Spine */}
        <div className="flex flex-col items-center shrink-0">
          {thread.authorPhotoURL ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thread.authorPhotoURL}
              alt={thread.authorName}
              className="w-8 h-8 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#0E3C8C] text-white font-mono text-[11px] font-bold flex items-center justify-center">
              {initials}
            </div>
          )}
          {(thread.comments.length > 0 || showReplyBox) && (
            <div className="w-0.5 flex-1 bg-slate-200 mt-2 rounded-full" />
          )}
        </div>

        {/* Right Column */}
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-extrabold text-slate-900 truncate">
                {thread.authorName}
              </span>
              {thread.isOfficialCrew && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#0E3C8C] text-white font-mono text-[9px] font-bold">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  RESMI · {(thread.crewRole ?? "PETUGAS").toUpperCase()}
                </span>
              )}
              <span className="text-[11px] text-slate-400 truncate">
                {thread.authorHandle}
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                · {formatMinutesAgo(thread.minutesAgo)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#0E3C8C] text-white">
                K{thread.corridorCode}
              </span>
              {thread.stopName && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[#F3F6FB] text-slate-700 border border-slate-200">
                  {thread.stopName}
                </span>
              )}
              {thread.busCode && (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#EEF4FF] text-[#0E3C8C] border border-[#0E3C8C]/20">
                  {thread.busCode}
                </span>
              )}
              <CategoryBadge thread={thread} />
              {hype && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0E3C8C] text-white font-mono text-[9px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#F58220] animate-ping" />
                  HYPE · {hypeScore}
                </span>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-extrabold text-slate-900 leading-snug">
              {thread.title}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mt-1">
              {thread.content}
            </p>
          </div>

          {/* Attached Photo (Lost & Found / Field Evidence) with Click-to-Zoom Lightbox */}
          {thread.imageUrl && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Perbesar foto lampiran"
              className="block w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 hover:opacity-95 transition cursor-zoom-in"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thread.imageUrl}
                alt={thread.title}
                loading="lazy"
                className="w-full max-h-60 object-cover"
              />
            </button>
          )}

          {lightboxOpen &&
            thread.imageUrl &&
            typeof document !== "undefined" &&
            createPortal(
              <div
                onClick={() => setLightboxOpen(false)}
                role="dialog"
                aria-modal="true"
                aria-label="Pratinjau foto"
                className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Tutup foto"
                  className="fixed top-4 right-4 h-10 w-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition"
                >
                  <X className="w-5 h-5" />
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={thread.imageUrl}
                  alt={thread.title}
                  onClick={(e) => e.stopPropagation()}
                  className="max-w-full max-h-[88dvh] rounded-2xl object-contain shadow-2xl"
                />
              </div>,
              document.body
            )}

          {/* Track A: Incident Verification Voting + Detour Shortcut */}
          {thread.category === "incident" && (
            <div className="rounded-xl bg-[#F3F6FB] border border-slate-200 p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                <span>Verifikasi Lapangan Sahabat Tije</span>
                <span className="font-mono text-[#0E3C8C]">
                  {thread.status === "resolved" ? "SELESAI" : "AKTIF"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onVoteStillHappening(thread.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                    thread.userVotedStill
                      ? "bg-[#F58220] text-white border-[#F58220]"
                      : "bg-white text-slate-800 border-slate-200 hover:border-[#F58220]"
                  }`}
                >
                  Masih Terjadi ({thread.stillHappeningCount})
                </button>
                <button
                  type="button"
                  onClick={() => onVoteCleared(thread.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                    thread.userVotedCleared
                      ? "bg-[#1BAC47] text-white border-[#1BAC47]"
                      : "bg-white text-slate-800 border-slate-200 hover:border-[#1BAC47]"
                  }`}
                >
                  Sudah Lancar ({thread.clearedCount})
                </button>
              </div>

              {thread.status === "active" && (
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDetour(
                        thread.corridorCode,
                        thread.hubId,
                        thread.coordinate
                      )
                    }
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-white text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                      dangerActive
                        ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                        : "bg-[#0E3C8C] hover:bg-[#0B2E6E]"
                    }`}
                  >
                    {dangerActive ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] fill-[#FACC15]" />
                    ) : (
                      <GitBranch className="w-3.5 h-3.5" />
                    )}
                    {dangerActive
                      ? "Hindari Area DANGER · Rute Memutar"
                      : "TJari Rute Memutar"}
                  </button>
                  {thread.coordinate && (
                    <button
                      type="button"
                      onClick={() =>
                        onViewOnMap(thread.coordinate!, thread.corridorCode)
                      }
                      aria-label="Lihat titik insiden di peta"
                      className="py-1.5 px-2.5 rounded-lg bg-white border border-slate-200 text-[#0E3C8C] text-[11px] font-bold flex items-center gap-1 hover:bg-[#EEF4FF] transition"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Peta
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Track B: Follow-Up Status (includes Lost & Found) */}
          {followUpStatus && (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-[#F3F6FB] border border-slate-200 text-[11px]">
              <span className="text-slate-500 font-semibold">
                {thread.category === "lost_found"
                  ? "Status Lost & Found"
                  : "Status Tindak Lanjut"}
              </span>
              <span
                className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                  followUpStatus === "Ramai Didukung" ||
                  followUpStatus === "Ditindaklanjuti"
                    ? "bg-[#0E3C8C] text-white"
                    : followUpStatus === "Selesai"
                      ? "bg-[#ECFDF5] text-[#047857]"
                      : "bg-white text-slate-700 border border-slate-200"
                }`}
              >
                {thread.category === "lost_found" && followUpStatus === "Selesai"
                  ? "Sudah Kembali / Selesai"
                  : followUpStatus}
              </span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onEcho(thread.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                thread.userEchoed
                  ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
                  : "bg-white text-slate-600 border-slate-200 hover:border-[#0E3C8C]/40"
              }`}
            >
              <Repeat2 className="w-3.5 h-3.5" />
              <span>Echo</span>
              <span className="font-mono">{thread.echoCount}</span>
            </button>

            <button
              type="button"
              onClick={() => onUpvote(thread.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                thread.userUpvoted
                  ? "bg-[#F58220] text-white border-[#F58220]"
                  : "bg-white text-slate-600 border-slate-200 hover:border-[#F58220]/40"
              }`}
            >
              <ArrowBigUp className="w-3.5 h-3.5" />
              <span className="font-mono">{thread.upvotesCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowReplyBox((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white text-slate-600 border border-slate-200 hover:border-[#0E3C8C]/40 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Balas</span>
              <span className="font-mono">{thread.comments.length}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareThread()}
              title="Bagikan kabar ke WhatsApp / X / Salin teks"
              className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                sharedCopied
                  ? "bg-[#1BAC47] text-white border-[#1BAC47]"
                  : "bg-[#EEF4FF] text-[#0E3C8C] border-[#0E3C8C]/20 hover:bg-[#0E3C8C] hover:text-white"
              }`}
            >
              {sharedCopied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Disalin</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Bagikan</span>
                </>
              )}
            </button>
          </div>

          {/* Inline Reply Form */}
          {showReplyBox && (
            <form
              onSubmit={handleReplySubmit}
              className="flex items-center gap-1.5 pt-1"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Tulis balasan lapangan..."
                className="flex-1 rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                aria-label="Kirim balasan"
                className="h-8 w-8 rounded-xl bg-[#0E3C8C] text-white flex items-center justify-center disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {/* Nested Replies */}
          {thread.comments.length > 0 && (
            <div className="pt-2 space-y-2.5">
              {thread.comments.map((cmt) => (
                <div
                  key={cmt.id}
                  className="pl-3 border-l-2 border-slate-200 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-slate-900">
                      {cmt.authorName}
                    </span>
                    {cmt.isModerator && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#0E3C8C] text-white text-[9px] font-bold">
                        <ShieldCheck className="w-2.5 h-2.5" />
                        Moderator
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-400">
                      {formatMinutesAgo(cmt.minutesAgo)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {cmt.content}
                  </p>

                  {cmt.replies && cmt.replies.length > 0 && (
                    <div className="pt-1.5 space-y-2">
                      {cmt.replies.map((rep) => (
                        <div
                          key={rep.id}
                          className="pl-3 border-l-2 border-[#0E3C8C]/30 space-y-1"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-slate-900">
                              {rep.authorName}
                            </span>
                            {rep.isModerator && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#0E3C8C] text-white text-[9px] font-bold">
                                <ShieldCheck className="w-2.5 h-2.5" />
                                Moderator
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-slate-400">
                              {formatMinutesAgo(rep.minutesAgo)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {rep.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
