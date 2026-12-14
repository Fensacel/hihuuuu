"use client";

import React, { useState } from "react";
import { PenLine, Send, SlidersHorizontal } from "lucide-react";
import type { NewThreadDraft, ThreadCategory, TjCorridor } from "@/types/tj";
import { TJ_CORRIDORS } from "@/data/mockTjData";

interface InlineComposerProps {
  corridors?: TjCorridor[];
  onSubmitDraft: (draft: NewThreadDraft) => void;
  onOpenFullModal: () => void;
}

const CATEGORIES: Array<{ id: ThreadCategory; label: string }> = [
  { id: "incident", label: "Kendala" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

export function InlineComposer({
  corridors = TJ_CORRIDORS,
  onSubmitDraft,
  onOpenFullModal,
}: InlineComposerProps) {
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState<ThreadCategory>("incident");
  const [corridorCode, setCorridorCode] = useState("1");
  const [content, setContent] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    const title =
      trimmed.length > 64 ? `${trimmed.slice(0, 61).trim()}...` : trimmed;
    onSubmitDraft({
      category,
      corridorCode,
      title,
      content: trimmed,
    });
    setContent("");
    setExpanded(false);
  };

  if (!expanded) {
    return (
      <div className="rounded-2xl bg-white/95 border border-zinc-200 p-2.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex-1 flex items-center gap-2.5 text-left px-1.5 py-1 rounded-xl hover:bg-zinc-50 transition"
        >
          <span className="w-7 h-7 rounded-full bg-zinc-950 text-white flex items-center justify-center shrink-0">
            <PenLine className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs text-zinc-500 font-medium truncate">
            Tulis kabar lapangan, kendala, atau saran TJ...
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenFullModal}
          title="Form laporan lengkap"
          className="px-2.5 py-1.5 rounded-xl bg-zinc-950 text-white text-[11px] font-bold hover:bg-zinc-800 transition shrink-0"
        >
          Lapor
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-white/95 border border-zinc-900 p-3 space-y-2.5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                category === cat.id
                  ? "bg-zinc-950 text-white"
                  : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Pilih koridor"
          value={corridorCode}
          onChange={(e) => setCorridorCode(e.target.value)}
          className="font-mono text-[11px] font-bold px-2 py-1 rounded-lg bg-zinc-100 border border-zinc-300 text-zinc-950"
        >
          {corridors.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}
            </option>
          ))}
        </select>
      </div>

      <textarea
        rows={2}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Laporkan kondisi halte, kepadatan lajur BRT, atau kode lambung bus..."
        className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 resize-none"
      />

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenFullModal}
          className="text-[11px] font-semibold text-zinc-600 hover:text-zinc-950 flex items-center gap-1"
        >
          <SlidersHorizontal className="w-3 h-3" />
          Detail Halte / Bus
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!content.trim()}
            className="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-40 hover:bg-zinc-800 transition"
          >
            <Send className="w-3 h-3" />
            Kirim
          </button>
        </div>
      </div>
    </form>
  );
}
