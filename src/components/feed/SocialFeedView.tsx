"use client";

import React, { useMemo, useState } from "react";
import { Archive, Clock, Flame } from "lucide-react";
import type {
  HubId,
  LngLat,
  NewThreadDraft,
  SocialThread,
  ThreadCategory,
  TjCorridor,
} from "@/types/tj";
import { computeHypeScore } from "@/lib/hypeEngine";
import { isThreadCompleted } from "@/lib/threadStore";
import { InlineComposer } from "@/components/feed/InlineComposer";
import { ThreadCard } from "@/components/feed/ThreadCard";

const CATEGORY_FILTERS: Array<{ id: "all" | ThreadCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala & Insiden" },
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
  onOpenDetour: (corridorCode: string, hubId?: HubId) => void;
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
      if (sortMode === "hype") {
        return computeHypeScore(b) - computeHypeScore(a);
      }
      return a.minutesAgo - b.minutesAgo;
    });
  }, [threads, searchQuery, categoryFilter, sortMode, feedScope]);

  return (
    <div className="space-y-3 pb-6">
      {/* Compact Inline Composer */}
      <InlineComposer
        corridors={corridors}
        onSubmitDraft={onSubmitDraft}
        onOpenFullModal={onOpenFullModal}
      />

      {/* Sort Toggle & Active / Archive Switch */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex rounded-full bg-zinc-200/80 p-0.5">
          <button
            type="button"
            onClick={() => setSortMode("hype")}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition ${
              sortMode === "hype"
                ? "bg-zinc-950 text-white shadow-xs"
                : "text-zinc-700 hover:text-zinc-950"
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
                ? "bg-zinc-950 text-white shadow-xs"
                : "text-zinc-700 hover:text-zinc-950"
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
          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 border transition ${
            feedScope === "archive"
              ? "bg-zinc-950 text-white border-zinc-950"
              : "bg-white/90 text-zinc-700 border-zinc-200 hover:bg-white"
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
              className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold transition ${
                active
                  ? "bg-zinc-950 text-white"
                  : "bg-white/85 text-zinc-700 border border-zinc-200 hover:bg-white"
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
          <div className="rounded-2xl bg-white/85 border border-zinc-200 p-6 text-center">
            <p className="text-xs font-semibold text-zinc-900">
              Belum ada kabar lapangan yang cocok
            </p>
            <p className="text-[11px] text-zinc-500 mt-1">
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
