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

  // Keep stop selection valid & scoped to the currently chosen corridor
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

  // Keep busCode selection valid & scoped to the currently chosen corridor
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/50 backdrop-blur-sm p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Buat Kabar Lapangan TransJakarta"
      onClick={onClose}
    >
      <div
        className="glass-surface w-full max-w-md rounded-3xl p-4 sm:p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-zinc-950 tracking-tight">
              Tulis Kabar Lapangan TJ
            </h2>
            <p className="text-[11px] text-zinc-500">
              100% Ekosistem TransJakarta · Tersinkron ke Peta 3D &amp; Router
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="h-8 w-8 rounded-xl bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center text-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Category Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                  category === c.id
                    ? "bg-zinc-950 text-white"
                    : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Corridor & Route-Scoped Stop */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                Koridor TJ
              </label>
              <select
                aria-label="Koridor TJ"
                value={corridorCode}
                onChange={(e) => setCorridorCode(e.target.value)}
                className="w-full rounded-xl bg-white border border-zinc-300 px-2.5 py-2 text-xs font-mono font-bold text-zinc-950"
              >
                {corridors.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                Halte ({corridorStops.length} Rute {corridorCode})
              </label>
              <select
                aria-label="Halte pada koridor terpilih"
                value={selectedStopId}
                onChange={(e) => setSelectedStopId(e.target.value)}
                className="w-full rounded-xl bg-white border border-zinc-300 px-2.5 py-2 text-xs font-semibold text-zinc-950"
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
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                Kode Lambung
              </label>
              <select
                aria-label="Kode lambung armada"
                value={busCode}
                onChange={(e) => setBusCode(e.target.value)}
                className="w-full rounded-xl bg-white border border-zinc-300 px-2 py-2 font-mono text-xs font-bold text-zinc-950"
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
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                Judul Singkat
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Misal: Antrean panjang di peron..."
                className="w-full rounded-xl bg-white border border-zinc-300 px-2.5 py-2 text-xs text-zinc-950 placeholder:text-zinc-400"
              />
            </div>
          </div>

          {/* Content */}
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
              Detail Kondisi Lapangan
            </label>
            <textarea
              rows={3}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Jelaskan kondisi jalur, antrean halte, atau kenyamanan armada..."
              className="w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 resize-none"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-2xl bg-zinc-950 text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 active:scale-[0.99] transition"
          >
            <Send className="w-3.5 h-3.5" />
            Publikasikan ke Linimasa TJ Pulse
          </button>
        </form>
      </div>
    </div>
  );
}
