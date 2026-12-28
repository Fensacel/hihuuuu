"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  ImagePlus,
  Loader2,
  PackageSearch,
  PenLine,
  Send,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type {
  IncidentSeverity,
  LostFoundType,
  NewThreadDraft,
  ThreadCategory,
  TjCorridor,
} from "@/types/tj";
import { allStops } from "@/lib/transitGraph";
import { TJ_CORRIDORS } from "@/data/mockTjData";
import { isDangerText } from "@/lib/hypeEngine";
import { compressImageFileForThread } from "@/lib/imageUpload";

interface InlineComposerProps {
  corridors?: TjCorridor[];
  onSubmitDraft: (draft: NewThreadDraft) => void;
  onOpenFullModal: () => void;
}

const CATEGORIES: Array<{ id: ThreadCategory; label: string }> = [
  { id: "incident", label: "Kendala" },
  { id: "lost_found", label: "Lost & Found" },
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
  const [override, setSeverity] = useState<IncidentSeverity>();
  const [lostFoundType, setLostFoundType] = useState<LostFoundType>("lost");
  const [corridorCode, setCorridorCode] = useState("1");
  const [stopId, setStopId] = useState("");
  const corridor = corridors.find((c) => c.code === corridorCode);
  const stops = corridor ? allStops(corridor) : [];
  const [content, setContent] = useState("");
  const severity = override ?? (isDangerText(content) ? "danger" : "normal");
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const res = await compressImageFileForThread(file);
      setImageUrl(res.dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Gagal memuat foto.");
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    const title =
      trimmed.length > 64 ? `${trimmed.slice(0, 61).trim()}...` : trimmed;
    const resolvedSeverity: IncidentSeverity | undefined =
      category === "incident"
        ? severity
        : undefined;
    const chosen =
      category === "incident" ? stops.find((s) => s.id === stopId) : undefined;
    onSubmitDraft({
      category,
      severity: resolvedSeverity,
      lostFoundType: category === "lost_found" ? lostFoundType : undefined,
      imageUrl,
      corridorCode,
      hubId: chosen?.hubId,
      stopName: chosen?.name,
      coordinate: chosen?.coordinate,
      title,
      content: trimmed,
    });
    setContent("");
    setStopId("");
    setSeverity(undefined);
    setImageUrl(undefined);
    setPhotoError(null);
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
          onChange={(e) => {
            setCorridorCode(e.target.value);
            setStopId("");
          }}
          className="font-mono text-[11px] font-bold px-2 py-1 rounded-lg bg-[#EEF4FF] border border-[#0E3C8C]/20 text-[#0E3C8C]"
        >
          {corridors.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code}
            </option>
          ))}
        </select>
      </div>

      {category === "incident" && (
        <select
          aria-label="Lokasi kendala"
          value={stopId}
          onChange={(e) => setStopId(e.target.value)}
          required
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
        >
          <option value="">Pilih halte terdekat dengan kendala</option>
          {stops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}

      {category === "incident" && (
        <button
          type="button"
          aria-pressed={severity === "danger"}
          onClick={() =>
            setSeverity(severity === "danger" ? "normal" : "danger")
          }
          className={`w-full rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold border flex items-center justify-between gap-2 transition ${
            severity === "danger"
              ? "bg-[#FEF2F2] border-[#DC2626] text-[#B91C1C]"
              : "bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-red-300"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-white fill-[#DC2626]" />
            <span>Tandai DANGER · Kejadian berbahaya</span>
          </span>
          <span className="font-mono text-[10px]">
            {severity === "danger" ? (override ? "AKTIF" : "OTOMATIS") : "OFF"}
          </span>
        </button>
      )}

      {category === "lost_found" && (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setLostFoundType("lost")}
            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold border inline-flex items-center justify-center gap-1 transition ${
              lostFoundType === "lost"
                ? "bg-[#FFF7ED] border-[#F58220] text-[#C2410C]"
                : "bg-[#F8FAFC] border-slate-200 text-slate-600"
            }`}
          >
            <PackageSearch className="w-3.5 h-3.5" />
            <span>Barang Hilang</span>
          </button>
          <button
            type="button"
            onClick={() => setLostFoundType("found")}
            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold border inline-flex items-center justify-center gap-1 transition ${
              lostFoundType === "found"
                ? "bg-[#ECFDF5] border-[#1BAC47] text-[#047857]"
                : "bg-[#F8FAFC] border-slate-200 text-slate-600"
            }`}
          >
            <PackageSearch className="w-3.5 h-3.5" />
            <span>Barang Ditemukan</span>
          </button>
        </div>
      )}

      <textarea
        rows={2}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder={
          category === "lost_found"
            ? "Jelaskan barang hilang/temuan, lokasi halte/bus, dan jam kejadian..."
            : "Laporkan kondisi halte, kepadatan lajur BRT, atau kode lambung bus..."
        }
        className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0E3C8C] resize-none"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handlePhotoChange(e)}
        className="hidden"
      />

      {imageUrl && (
        <div className="relative rounded-xl overflow-hidden border border-slate-200">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Lampiran foto"
            className="w-full max-h-36 object-cover"
          />
          <button
            type="button"
            onClick={() => setImageUrl(undefined)}
            aria-label="Hapus foto"
            className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {photoError && (
        <p className="text-[10px] font-semibold text-red-600">{photoError}</p>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={uploadingPhoto}
            onClick={() => fileInputRef.current?.click()}
            className="text-[11px] font-bold text-[#0E3C8C] hover:underline flex items-center gap-1 disabled:opacity-50"
          >
            {uploadingPhoto ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5 text-[#F58220]" />
            )}
            <span>{imageUrl ? "Ganti Foto" : "Foto"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenFullModal}
            className="text-[11px] font-bold text-[#0E3C8C] hover:underline flex items-center gap-1"
          >
            <SlidersHorizontal className="w-3 h-3" />
            Halte / Bus
          </button>
        </div>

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
