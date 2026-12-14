"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Send, X } from "lucide-react";
import type { NewThreadDraft, ThreadCategory, TjCorridor } from "@/types/tj";
import { FLEET_CODES_BY_CORRIDOR, TJ_CORRIDORS } from "@/data/mockTjData";
import { getFleetCodesForCorridor } from "@/lib/crewStatusStore";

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
  const [corridorCode, setCorridorCode] = useState(initialCorridorCode);
  const [selectedStopId, setSelectedStopId] = useState<string>("");
  const [busCode, setBusCode] = useState(initialBusCode);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const selectedCorridor = useMemo(
    () => corridors.find((c) => c.code === corridorCode) ?? corridors[0],
    [corridors, corridorCode]
  );

  const corridorStops = useMemo(
    () => selectedCorridor?.stops ?? [],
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
    setCorridorCode(initialCorridorCode);
    setBusCode(initialBusCode);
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
      setSelectedStopId(corridorStops[0].id);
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

    onSubmit({
      category,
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
        className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* TIJE Blue Modal Header */}
        <div className="bg-[#0E3C8C] text-white px-5 py-4 flex items-center justify-between">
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

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {/* Category Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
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
                aria-label="Halte pada koridor terpilih"
                value={selectedStopId}
                onChange={(e) => setSelectedStopId(e.target.value)}
                className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="">Umum / Sepanjang Jalur</option>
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
              Detail Kondisi Lapangan
            </label>
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Jelaskan kondisi jalur, antrean halte, atau kenyamanan armada..."
              className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0E3C8C] resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-2xl bg-[#F58220] hover:bg-[#E07112] text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-sm"
          >
            <Send className="w-3.5 h-3.5" />
            Publikasikan ke Sahabat Tije
          </button>
        </form>
      </div>
    </div>
  );
}
