"use client";

import React, { useState } from "react";
import {
  ArrowBigUp,
  CheckCircle2,
  GitBranch,
  MapPin,
  MessageCircle,
  Repeat2,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { HubId, LngLat, SocialThread } from "@/types/tj";
import {
  computeHypeScore,
  formatMinutesAgo,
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
  onOpenDetour: (corridorCode: string, hubId?: HubId) => void;
}

function CategoryBadge({ thread }: { thread: SocialThread }) {
  if (thread.category === "incident") {
    if (thread.status === "resolved") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-zinc-800 border border-zinc-300 text-[10px] font-semibold">
          <CheckCircle2 className="w-3 h-3" />
          Sudah Lancar
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-semibold">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
        </span>
        Ada Kendala
      </span>
    );
  }
  if (thread.category === "critique") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-semibold">
        Kritik
      </span>
    );
  }
  if (thread.category === "suggestion") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-900 border border-zinc-400 text-[10px] font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-zinc-800" />
        Saran
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white text-zinc-800 border border-zinc-300 text-[10px] font-semibold">
      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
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

  const hype = isThreadHype(thread);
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
    <article className="rounded-2xl bg-white/95 border border-zinc-200/95 p-3.5 shadow-xs">
      <div className="flex gap-2.5">
        {/* Left Column: Avatar + Threads Spine */}
        <div className="flex flex-col items-center shrink-0">
          <div className="w-8 h-8 rounded-full bg-zinc-950 text-white font-mono text-[11px] font-bold flex items-center justify-center">
            {initials}
          </div>
          {(thread.comments.length > 0 || showReplyBox) && (
            <div className="w-0.5 flex-1 bg-zinc-200 mt-2 rounded-full" />
          )}
        </div>

        {/* Right Column: Main Thread Content */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Author & Metadata */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-zinc-950 truncate">
                  {thread.authorName}
                </span>
                {thread.isOfficialCrew && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950 text-white font-mono text-[9px] font-bold">
                    <ShieldCheck className="w-2.5 h-2.5" />
                    RESMI · {(thread.crewRole ?? "PETUGAS").toUpperCase()}
                  </span>
                )}
                <span className="text-[11px] text-zinc-400 truncate">
                  {thread.authorHandle}
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  · {formatMinutesAgo(thread.minutesAgo)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-950 text-white">
                  K{thread.corridorCode}
                </span>
                {thread.stopName && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 border border-zinc-200">
                    {thread.stopName}
                  </span>
                )}
                {thread.busCode && (
                  <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-800 border border-zinc-200">
                    {thread.busCode}
                  </span>
                )}
                <CategoryBadge thread={thread} />
                {hype && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-950 text-white font-mono text-[9px] font-bold">
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                    </span>
                    HYPE · RAMAI ({hypeScore})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Title & Body */}
          <div>
            <h3 className="text-xs font-bold text-zinc-950 leading-snug">
              {thread.title}
            </h3>
            <p className="text-xs text-zinc-700 leading-relaxed mt-1">
              {thread.content}
            </p>
          </div>

          {/* Track A: Incident Verification Voting + Detour Shortcut */}
          {thread.category === "incident" && (
            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-500">
                <span>Verifikasi Lapangan Penumpang</span>
                <span className="font-mono">
                  {thread.status === "resolved" ? "RESOLVED" : "AKTIF"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onVoteStillHappening(thread.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                    thread.userVotedStill
                      ? "bg-zinc-950 text-white border-zinc-950"
                      : "bg-white text-zinc-900 border-zinc-300 hover:bg-zinc-100"
                  }`}
                >
                  Masih Terjadi ({thread.stillHappeningCount})
                </button>
                <button
                  type="button"
                  onClick={() => onVoteCleared(thread.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                    thread.userVotedCleared
                      ? "bg-zinc-950 text-white border-zinc-950"
                      : "bg-white text-zinc-900 border-zinc-300 hover:bg-zinc-100"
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
                      onOpenDetour(thread.corridorCode, thread.hubId)
                    }
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-zinc-950 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-zinc-800 transition"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    Cari Rute Memutar / Transit
                  </button>
                  {thread.coordinate && (
                    <button
                      type="button"
                      onClick={() =>
                        onViewOnMap(thread.coordinate!, thread.corridorCode)
                      }
                      aria-label="Lihat titik insiden di peta"
                      className="py-1.5 px-2.5 rounded-lg bg-white border border-zinc-300 text-zinc-900 text-[11px] font-semibold flex items-center gap-1 hover:bg-zinc-100 transition"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Peta
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Track B: Follow-Up Lifecycle Badge */}
          {followUpStatus && (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-zinc-50 border border-zinc-200 text-[11px]">
              <span className="text-zinc-500 font-medium">
                Status Tindak Lanjut
              </span>
              <span
                className={`font-semibold px-2 py-0.5 rounded-full text-[10px] ${
                  followUpStatus === "Ramai Didukung" ||
                  followUpStatus === "Ditindaklanjuti"
                    ? "bg-zinc-950 text-white"
                    : "bg-zinc-200 text-zinc-900"
                }`}
              >
                {followUpStatus}
              </span>
            </div>
          )}

          {/* Action Bar: Echo, Upvote, Reply */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onEcho(thread.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                thread.userEchoed
                  ? "bg-zinc-950 text-white border-zinc-950"
                  : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
              }`}
            >
              <Repeat2 className="w-3.5 h-3.5" />
              <span>Echo</span>
              <span className="font-mono">{thread.echoCount}</span>
            </button>

            <button
              type="button"
              onClick={() => onUpvote(thread.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                thread.userUpvoted
                  ? "bg-zinc-950 text-white border-zinc-950"
                  : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100"
              }`}
            >
              <ArrowBigUp className="w-3.5 h-3.5" />
              <span className="font-mono">{thread.upvotesCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowReplyBox((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Balas</span>
              <span className="font-mono">{thread.comments.length}</span>
            </button>
          </div>

          {/* Inline Reply Form */}
          {showReplyBox && (
            <form onSubmit={handleReplySubmit} className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Tulis balasan lapangan..."
                className="flex-1 rounded-xl bg-zinc-50 border border-zinc-300 px-2.5 py-1.5 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
              <button
                type="submit"
                disabled={!replyText.trim()}
                aria-label="Kirim balasan"
                className="h-8 w-8 rounded-xl bg-zinc-950 text-white flex items-center justify-center disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          {/* Nested 2-Level Replies with Thread Spine */}
          {thread.comments.length > 0 && (
            <div className="pt-2 space-y-2.5">
              {thread.comments.map((cmt) => (
                <div
                  key={cmt.id}
                  className="pl-3 border-l-2 border-zinc-200 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-zinc-950">
                      {cmt.authorName}
                    </span>
                    {cmt.isModerator && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950 text-white text-[9px] font-bold">
                        <ShieldCheck className="w-2.5 h-2.5" />
                        Moderator
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-zinc-400">
                      {formatMinutesAgo(cmt.minutesAgo)}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-700 leading-relaxed">
                    {cmt.content}
                  </p>

                  {/* Level-2 Nested Replies */}
                  {cmt.replies && cmt.replies.length > 0 && (
                    <div className="pt-1.5 space-y-2">
                      {cmt.replies.map((rep) => (
                        <div
                          key={rep.id}
                          className="pl-3 border-l-2 border-zinc-300 space-y-1"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-bold text-zinc-950">
                              {rep.authorName}
                            </span>
                            {rep.isModerator && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-950 text-white text-[9px] font-bold">
                                <ShieldCheck className="w-2.5 h-2.5" />
                                Moderator
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-zinc-400">
                              {formatMinutesAgo(rep.minutesAgo)}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-700 leading-relaxed">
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
