"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Archive, Clock, Flame } from "lucide-react";
import type {
  HubId,
  LngLat,
  NewThreadDraft,
  SocialThread,
  ThreadCategory,
  TjCorridor,
} from "@/types/tj";
import { computeHypeScore, isThreadDanger } from "@/lib/hypeEngine";
import { isThreadCompleted } from "@/lib/threadStore";
import { InlineComposer } from "@/components/feed/InlineComposer";
import { ThreadCard } from "@/components/feed/ThreadCard";

const CATEGORY_FILTERS: Array<{ id: "all" | ThreadCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala" },
  { id: "lost_found", label: "Lost & Found" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

interface SocialFeedViewProps {
  corridors?: TjCorridor[];
  threads: SocialThread[];
  searchQuery: string;
  initialCategoryFilter?: "all" | ThreadCategory;
  onSubmitDraft: (draft: NewThreadDraft) => void;
  onOpenFullModal: () => void;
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

export function SocialFeedView({
  corridors,
  threads,
  searchQuery,
  initialCategoryFilter = "all",
  onSubmitDraft,
  onOpenFullModal,
  onEcho,
  onUpvote,
  onVoteStillHappening,
  onVoteCleared,
  onAddComment,
  onViewOnMap,
  onOpenDetour,
}: SocialFeedViewProps) {
  const [sortMode, setSortMode] = useState<"hype" | "latest">("hype");
  const [feedScope, setFeedScope] = useState<"active" | "archive">("active");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ThreadCategory>(
    initialCategoryFilter
  );

  const archiveCount = useMemo(
    () => threads.filter((t) => t.archived || isThreadCompleted(t)).length,
    [threads]
  );

  const visibleThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = threads.filter((t) => {
      if (feedScope === "active") {
        if (t.archived) return false;
      } else {
        if (!t.archived && !isThreadCompleted(t)) return false;
      }
      if (categoryFilter !== "all" && t.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.content.toLowerCase().includes(q) ||
        t.corridorCode.toLowerCase().includes(q) ||
        (t.stopName?.toLowerCase().includes(q) ?? false) ||
        (t.busCode?.toLowerCase().includes(q) ?? false)
      );
    });

    return [...filtered].sort((a, b) => {
      // Always prioritize active DANGER (demo / kerusuhan) alerts at the top of active feed
      if (feedScope === "active") {
        const aDanger = isThreadDanger(a) ? 1 : 0;
        const bDanger = isThreadDanger(b) ? 1 : 0;
        if (aDanger !== bDanger) return bDanger - aDanger;
      }
      if (sortMode === "hype") {
        return computeHypeScore(b) - computeHypeScore(a);
      }
      return a.minutesAgo - b.minutesAgo;
    });
  }, [threads, searchQuery, categoryFilter, sortMode, feedScope]);

  const activeDangerThreads = useMemo(
    () => threads.filter((t) => isThreadDanger(t)),
    [threads]
  );

  return (
    <div className="space-y-3 pb-6">
      <div className="flex items-center justify-between px-0.5">
        <div>
          <h2 className="text-sm font-extrabold text-[#0E3C8C]">
            Sahabat Tije · Kabar Lapangan
          </h2>
          <p className="text-[11px] text-slate-500">
            Laporan real-time penumpang &amp; info resmi armada TransJakarta
          </p>
        </div>
      </div>

      {activeDangerThreads.length > 0 && (
        <div className="rounded-2xl bg-[#FEF2F2] border-2 border-[#DC2626] p-3 space-y-2 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#B91C1C]">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] fill-[#FACC15] shrink-0" />
              <span>
                PERINGATAN DANGER AKTIF ({activeDangerThreads.length})
              </span>
            </span>
            <span className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#DC2626] text-white">
              DEMO / KERUSUHAN
            </span>
          </div>
          <p className="text-[11px] text-red-800 leading-snug">
            Koridor{" "}
            <strong className="font-mono">
              {Array.from(
                new Set(activeDangerThreads.map((t) => `K${t.corridorCode}`))
              ).join(", ")}
            </strong>{" "}
            dilaporkan mengalami aksi massa/kerusuhan. Gunakan TJari Rute untuk memutar menjauhi area terdampak.
          </p>
        </div>
      )}

      <InlineComposer
        corridors={corridors}
        onSubmitDraft={onSubmitDraft}
        onOpenFullModal={onOpenFullModal}
      />

      {/* Sort Toggle & Active / Archive Switch */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-full bg-[#EEF4FF] p-0.5 border border-[#0E3C8C]/15">
          <button
            type="button"
            onClick={() => setSortMode("hype")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
              sortMode === "hype"
                ? "bg-[#0E3C8C] text-white shadow-xs"
                : "text-[#0E3C8C] hover:bg-white/60"
            }`}
          >
            <Flame className="w-3 h-3" />
            Sedang Hype
          </button>
          <button
            type="button"
            onClick={() => setSortMode("latest")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
              sortMode === "latest"
                ? "bg-[#0E3C8C] text-white shadow-xs"
                : "text-[#0E3C8C] hover:bg-white/60"
            }`}
          >
            <Clock className="w-3 h-3" />
            Terbaru
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            setFeedScope((s) => (s === "active" ? "archive" : "active"))
          }
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 border transition ${
            feedScope === "archive"
              ? "bg-[#F58220] text-white border-[#F58220]"
              : "bg-white text-slate-600 border-slate-200 hover:border-[#0E3C8C]/40"
          }`}
        >
          <Archive className="w-3 h-3" />
          <span>
            {feedScope === "archive"
              ? "Tampilkan Aktif"
              : `Arsip Selesai (${archiveCount})`}
          </span>
        </button>
      </div>

      {/* Category Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {CATEGORY_FILTERS.map((f) => {
          const active = categoryFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategoryFilter(f.id)}
              className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                active
                  ? "bg-[#0E3C8C] text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-[#0E3C8C]/40"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Thread List */}
      <div className="space-y-2.5">
        {visibleThreads.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center">
            <p className="text-xs font-bold text-slate-900">
              Belum ada kabar lapangan yang cocok
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Ubah filter kategori atau tulis laporan baru di atas.
            </p>
          </div>
        ) : (
          visibleThreads.map((thread) => (
            <ThreadCard
              key={thread.id}
              thread={thread}
              onEcho={onEcho}
              onUpvote={onUpvote}
              onVoteStillHappening={onVoteStillHappening}
              onVoteCleared={onVoteCleared}
              onAddComment={onAddComment}
              onViewOnMap={onViewOnMap}
              onOpenDetour={onOpenDetour}
            />
          ))
        )}
      </div>
    </div>
  );
}
