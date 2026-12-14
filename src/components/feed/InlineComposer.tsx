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
      <div className="rounded-2xl bg-white border border-slate-200 p-2.5 flex items-center gap-2 shadow-xs">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex-1 flex items-center gap-2.5 text-left px-1.5 py-1 rounded-xl hover:bg-[#F3F6FB] transition"
        >
          <span className="w-7 h-7 rounded-full bg-[#EEF4FF] text-[#0E3C8C] flex items-center justify-center shrink-0">
            <PenLine className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs text-slate-500 font-medium truncate">
            Bagikan info halte, kendala, atau saran Tije...
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenFullModal}
          className="px-3 py-1.5 rounded-xl bg-[#F58220] hover:bg-[#E07112] text-white text-[11px] font-bold transition shrink-0"
        >
          Lapor
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-white border-2 border-[#0E3C8C] p-3 space-y-2.5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                category === cat.id
                  ? "bg-[#0E3C8C] text-white"
                  : "bg-[#F3F6FB] text-slate-600 hover:bg-slate-200"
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
          className="font-mono text-[11px] font-bold px-2 py-1 rounded-lg bg-[#EEF4FF] border border-[#0E3C8C]/20 text-[#0E3C8C]"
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
        className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0E3C8C] resize-none"
      />

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenFullModal}
          className="text-[11px] font-bold text-[#0E3C8C] hover:underline flex items-center gap-1"
        >
          <SlidersHorizontal className="w-3 h-3" />
          Pilih Halte / Bus
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-slate-500 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!content.trim()}
            className="px-3 py-1.5 rounded-xl bg-[#0E3C8C] text-white text-[11px] font-bold flex items-center gap-1 disabled:opacity-40 hover:bg-[#0B2E6E] transition"
          >
            <Send className="w-3 h-3" />
            Kirim
          </button>
        </div>
      </div>
    </form>
  );
}
