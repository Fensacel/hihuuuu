"use client";

import { allStops } from "@/lib/transitGraph";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  ImagePlus,
  Loader2,
  PackageSearch,
  Send,
  X,
} from "lucide-react";
import type {
  IncidentSeverity,
  LostFoundType,
  NewThreadDraft,
  ThreadCategory,
  TjCorridor,
} from "@/types/tj";
import { FLEET_CODES_BY_CORRIDOR, TJ_CORRIDORS } from "@/data/mockTjData";
import { getFleetCodesForCorridor } from "@/lib/crewStatusStore";
import { isDangerText } from "@/lib/hypeEngine";
import { compressImageFileForThread } from "@/lib/imageUpload";

interface CreateThreadModalProps {
  open: boolean;
  corridors?: TjCorridor[];
  initialCorridorCode?: string;
  initialBusCode?: string;
  initialCategory?: ThreadCategory;
  onClose: () => void;
  onSubmit: (draft: NewThreadDraft) => void;
}

const CATEGORIES: Array<{ id: ThreadCategory; label: string }> = [
  { id: "incident", label: "Kendala & Insiden" },
  { id: "lost_found", label: "Lost & Found" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

export function CreateThreadModal({
  open,
  corridors = TJ_CORRIDORS,
  initialCorridorCode = "1",
  initialBusCode = "",
  initialCategory = "incident",
  onClose,
  onSubmit,
}: CreateThreadModalProps) {
  const [category, setCategory] = useState<ThreadCategory>(initialCategory);
  const [severity, setSeverity] = useState<IncidentSeverity>("normal");
  const [lostFoundType, setLostFoundType] = useState<LostFoundType>("lost");
  const [corridorCode, setCorridorCode] = useState(initialCorridorCode);
  const [selectedStopId, setSelectedStopId] = useState<string>("");
  const [busCode, setBusCode] = useState(initialBusCode);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [imageSizeKb, setImageSizeKb] = useState<number | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedCorridor = useMemo(
    () => corridors.find((c) => c.code === corridorCode) ?? corridors[0],
    [corridors, corridorCode]
  );

  const corridorStops = useMemo(
    () => selectedCorridor ? allStops(selectedCorridor) : [],
    [selectedCorridor]
  );

  const fleetCodes = useMemo(
    () =>
      getFleetCodesForCorridor(
        corridorCode,
        FLEET_CODES_BY_CORRIDOR,
        selectedCorridor?.activeFleetCount ?? 6
      ),
    [corridorCode, selectedCorridor]
  );

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    setSeverity("normal");
    setLostFoundType("lost");
    setCorridorCode(initialCorridorCode);
    setSelectedStopId("");
    setBusCode(initialBusCode);
    setImageUrl(undefined);
    setImageSizeKb(null);
    setPhotoError(null);
    if (initialBusCode && initialCategory === "incident") {
      setTitle(
        `Armada ${initialBusCode} tertahan di Koridor ${initialCorridorCode}`
      );
    } else {
      setTitle("");
    }
    setContent("");
  }, [open, initialCategory, initialCorridorCode, initialBusCode]);

  useEffect(() => {
    if (!open) return;
    if (corridorStops.length === 0) {
      setSelectedStopId("");
      return;
    }
    const stillValid = corridorStops.some((s) => s.id === selectedStopId);
    if (!stillValid) {
      setSelectedStopId("");
    }
  }, [open, corridorStops, selectedStopId]);

  useEffect(() => {
    if (!open) return;
    if (busCode && !fleetCodes.includes(busCode)) {
      setBusCode("");
    }
  }, [open, fleetCodes, busCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelectPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFileForThread(file);
      setImageUrl(compressed.dataUrl);
      setImageSizeKb(compressed.sizeKb);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "Gagal memproses foto."
      );
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContent = content.trim();
    const trimmedTitle =
      title.trim() ||
      (trimmedContent.length > 60
        ? `${trimmedContent.slice(0, 57)}...`
        : trimmedContent);
    if (!trimmedContent) return;

    const chosenStop = corridorStops.find((s) => s.id === selectedStopId);
    const resolvedSeverity: IncidentSeverity | undefined =
      category === "incident"
        ? severity === "danger" || isDangerText(`${trimmedTitle} ${trimmedContent}`)
          ? "danger"
          : "normal"
        : undefined;

    onSubmit({
      category,
      severity: resolvedSeverity,
      lostFoundType: category === "lost_found" ? lostFoundType : undefined,
      imageUrl,
      corridorCode,
      hubId: chosenStop?.hubId,
      stopName: chosenStop?.name,
      coordinate: chosenStop?.coordinate,
      busCode: busCode || undefined,
      title: trimmedTitle,
      content: trimmedContent,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0E3C8C]/40 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Buat Kabar Lapangan TransJakarta"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* TIJE Blue Modal Header */}
        <div className="bg-[#0E3C8C] text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-extrabold tracking-tight">
              Tulis Kabar Sahabat Tije
            </h2>
            <p className="text-[11px] text-blue-200">
              Tersinkron real-time ke Peta 3D &amp; TJari Rute
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="h-8 w-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 space-y-3.5 overflow-y-auto"
        >
          {/* Category Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCategory(c.id);
                  if (c.id !== "incident") setSeverity("normal");
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                  category === c.id
                    ? "bg-[#0E3C8C] text-white"
                    : "bg-[#F3F6FB] text-slate-600 hover:bg-slate-200"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Incident Severity Selector: Normal vs DANGER (Demo / Kerusuhan) */}
          {category === "incident" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSeverity("normal")}
                className={`rounded-2xl px-3 py-2 text-left border-2 transition ${
                  severity === "normal"
                    ? "border-[#0E3C8C] bg-[#EEF4FF] text-[#0E3C8C]"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                <div className="text-[11px] font-extrabold">Kendala Umum</div>
                <div className="text-[10px] opacity-80">
                  Macet, antrean, bus mogok
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSeverity("danger");
                  if (!title.trim()) {
                    setTitle("DANGER: Aksi Demo / Kerusuhan di Jalur TJ");
                  }
                }}
                className={`rounded-2xl px-3 py-2 text-left border-2 transition flex items-start gap-2 ${
                  severity === "danger"
                    ? "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]"
                    : "border-red-200 bg-white text-red-700 hover:border-red-400"
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-[#DC2626] fill-[#FACC15] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-extrabold">
                    DANGER · Demo / Rusuh
                  </div>
                  <div className="text-[10px] text-red-600/80">
                    Pin segitiga bahaya di peta
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* Lost & Found Subtype Selector */}
          {category === "lost_found" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLostFoundType("lost")}
                className={`rounded-2xl px-3 py-2 text-left border-2 transition flex items-start gap-2 ${
                  lostFoundType === "lost"
                    ? "border-[#F58220] bg-[#FFF7ED] text-[#C2410C]"
                    : "border-slate-200 bg-white text-slate-600 hover:border-orange-300"
                }`}
              >
                <PackageSearch className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-extrabold">Barang Hilang</div>
                  <div className="text-[10px] opacity-80">
                    Tertinggal di bus / halte
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLostFoundType("found")}
                className={`rounded-2xl px-3 py-2 text-left border-2 transition flex items-start gap-2 ${
                  lostFoundType === "found"
                    ? "border-[#1BAC47] bg-[#ECFDF5] text-[#047857]"
                    : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300"
                }`}
              >
                <Camera className="w-4 h-4 text-[#1BAC47] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-extrabold">
                    Barang Ditemukan
                  </div>
                  <div className="text-[10px] opacity-80">
                    Foto &amp; info titik temu
                  </div>
                </div>
              </button>
            </div>
          )}

          {/* Corridor & Route-Scoped Stop */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Koridor TJ
              </label>
              <select
                aria-label="Koridor TJ"
                value={corridorCode}
                onChange={(e) => setCorridorCode(e.target.value)}
                className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-2 text-xs font-mono font-bold text-slate-900"
              >
                {corridors.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Halte ({corridorStops.length} Rute {corridorCode})
              </label>
              <select
                required={category === "incident"}
                aria-label="Halte pada koridor terpilih"
                value={selectedStopId}
                onChange={(e) => setSelectedStopId(e.target.value)}
                className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="">{category==="incident" ? "Pilih halte terdekat" : "Umum / Sepanjang Jalur"}</option>
                {corridorStops.map((stop, idx) => (
                  <option key={stop.id} value={stop.id}>
                    #{idx + 1} · {stop.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Route-Scoped Bus Code Dropdown & Title */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Kode Lambung
              </label>
              <select
                aria-label="Kode lambung armada"
                value={busCode}
                onChange={(e) => setBusCode(e.target.value)}
                className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2 py-2 font-mono text-xs font-bold text-[#0E3C8C]"
              >
                <option value="">Umum</option>
                {fleetCodes.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Judul Singkat
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Misal: Antrean panjang di peron..."
                className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Content */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {category === "lost_found"
                ? "Ciri-Ciri Barang, Jam Kejadian & Info Kontak"
                : "Detail Kondisi Lapangan"}
            </label>
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={
                category === "lost_found"
                  ? lostFoundType === "lost"
                    ? "Misal: Tertinggal tumbler hitam di kursi belakang TJ-0412 sekitar jam 08.15 WIB arah Kota..."
                    : "Misal: Ditemukan kartu e-money / dompet di peron Halte CSW, sudah dititipkan ke petugas halte..."
                  : "Jelaskan kondisi jalur, antrean halte, atau kenyamanan armada..."
              }
              className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0E3C8C] resize-none"
            />
          </div>

          {/* Photo Attachment Uploader (for Lost & Found and ALL threads) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Foto Lampiran{" "}
                {category === "lost_found"
                  ? "(Sangat disarankan)"
                  : "(Opsional)"}
              </label>
              {imageSizeKb !== null && (
                <span className="font-mono text-[10px] text-[#0E3C8C] font-bold">
                  Terkompresi · {imageSizeKb} KB
                </span>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleSelectPhoto(e)}
              className="hidden"
            />

            {imageUrl ? (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="Preview foto lampiran"
                  className="w-full max-h-48 object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl(undefined);
                    setImageSizeKb(null);
                  }}
                  aria-label="Hapus foto"
                  className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#0E3C8C] bg-[#F8FAFD] hover:bg-[#EEF4FF] px-3 py-3 text-xs font-bold text-[#0E3C8C] flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {uploadingPhoto ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengompresi foto...</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="w-4 h-4 text-[#F58220]" />
                    <span>Pilih / Ambil Foto Barang atau Kondisi Lapangan</span>
                  </>
                )}
              </button>
            )}

            {photoError && (
              <p className="text-[11px] font-semibold text-red-600">
                {photoError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={uploadingPhoto}
            className="w-full py-2.5 px-4 rounded-2xl bg-[#F58220] hover:bg-[#E07112] text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-sm disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Publikasikan ke Sahabat Tije
          </button>
        </form>
      </div>
    </div>
  );
}
