/**
 * Create Thread Modal (Strict Monochrome Liquid Glass)
 * Supports corridor-filtered halte & bus code dropdowns plus pre-fill from BusLiveSheet.
 */

import { store, escapeHtml } from "../store.js";
import { TJ_HUBS } from "../data/mockTjData.js";

export function renderCreateThreadModal(modalEl, actions) {
  if (!modalEl) return;
  const state = store.getState();

  if (!state.modalOpen) {
    modalEl.classList.add("hidden");
    modalEl.innerHTML = "";
    return;
  }

  modalEl.classList.remove("hidden");
  const prefill = state.modalPrefill || {};
  const selectedCor =
    state.corridors.find((c) => c.code === (prefill.corridorCode || "1")) ||
    state.corridors[0];

  const renderHubOptions = (cor) => {
    const hubStops = cor.stops.filter((s) => s.hubId);
    return hubStops
      .map((s) => {
        const hub = TJ_HUBS[s.hubId];
        return `<option value="${escapeHtml(s.hubId)}" ${
          s.hubId === prefill.hubId ? "selected" : ""
        }>${escapeHtml(hub ? hub.name : s.name)}</option>`;
      })
      .join("");
  };

  const renderBusOptions = (cor) => {
    return (
      `<option value="">— Tanpa Kode Lambung —</option>` +
      (cor.busFleet || [])
        .map(
          (code) =>
            `<option value="${escapeHtml(code)}" ${
              code === prefill.busCode ? "selected" : ""
            }>${escapeHtml(code)}</option>`
        )
        .join("")
    );
  };

  modalEl.innerHTML = `
    <div class="glass-surface w-full md:max-w-md rounded-t-3xl md:rounded-3xl p-5 space-y-3.5 max-h-[90dvh] overflow-y-auto">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h2 class="text-sm font-extrabold text-zinc-950">Tulis Kabar Lapangan TJ</h2>
          <p class="text-[11px] text-zinc-500">100% TransJakarta · Tersinkron ke Peta 3D &amp; Router Detour</p>
        </div>
        <button
          type="button"
          id="modal-close-btn"
          class="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center text-zinc-900"
          aria-label="Tutup modal"
        >
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>

      <form id="modal-thread-form" class="space-y-3">
        <!-- Category Pills -->
        <div class="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-zinc-100">
          ${[
            ["incident", "Kendala"],
            ["critique", "Kritik"],
            ["suggestion", "Saran"],
            ["appreciation", "Kesan"],
          ]
            .map(
              ([id, lbl]) => `
              <button
                type="button"
                data-modal-cat="${id}"
                class="py-1.5 rounded-xl text-[11px] font-bold transition ${
                  (prefill.category || "incident") === id
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }"
              >
                ${lbl}
              </button>
            `
            )
            .join("")}
        </div>
        <input type="hidden" id="modal-category-val" value="${escapeHtml(prefill.category || "incident")}" />

        <div class="grid grid-cols-2 gap-2">
          <label class="block">
            <span class="font-mono text-[9px] text-zinc-500">KORIDOR TJ</span>
            <select
              id="modal-corridor-select"
              class="mt-0.5 w-full rounded-xl bg-white border border-zinc-300 px-2.5 py-2 text-xs font-bold text-zinc-950"
            >
              ${state.corridors
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.code)}" ${
                      c.code === selectedCor.code ? "selected" : ""
                    }>${escapeHtml(c.code)} – ${escapeHtml(c.name)}</option>`
                )
                .join("")}
            </select>
          </label>

          <label class="block">
            <span class="font-mono text-[9px] text-zinc-500">HALTE / SIMPUL</span>
            <select
              id="modal-hub-select"
              class="mt-0.5 w-full rounded-xl bg-white border border-zinc-300 px-2.5 py-2 text-xs font-bold text-zinc-950"
            >
              ${renderHubOptions(selectedCor)}
            </select>
          </label>
        </div>

        <label class="block">
          <span class="font-mono text-[9px] text-zinc-500">KODE LAMBUNG ARMADA (OPSIONAL)</span>
          <select
            id="modal-bus-select"
            class="mt-0.5 w-full rounded-xl bg-white border border-zinc-300 px-2.5 py-2 font-mono text-xs font-bold text-zinc-950"
          >
            ${renderBusOptions(selectedCor)}
          </select>
        </label>

        <label class="block">
          <span class="font-mono text-[9px] text-zinc-500">JUDUL SINGKAT</span>
          <input
            id="modal-title-input"
            type="text"
            required
            value="${escapeHtml(prefill.title || "")}"
            placeholder="Misal: Antrean panjang di peron..."
            class="mt-0.5 w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
          />
        </label>

        <label class="block">
          <span class="font-mono text-[9px] text-zinc-500">DETAIL KONDISI LAPANGAN</span>
          <textarea
            id="modal-body-input"
            rows="3"
            required
            placeholder="Jelaskan kondisi jalur, antrean halte, atau kenyamanan armada..."
            class="mt-0.5 w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
          >${escapeHtml(prefill.body || "")}</textarea>
        </label>

        <button
          type="submit"
          class="w-full py-2.5 rounded-2xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-extrabold transition"
        >
          Publikasikan ke Linimasa TJ Pulse
        </button>
      </form>
    </div>
  `;

  modalEl.addEventListener(
    "click",
    (e) => {
      if (e.target === modalEl) store.setState({ modalOpen: false });
    },
    { once: true }
  );

  modalEl.querySelector("#modal-close-btn")?.addEventListener("click", () => {
    store.setState({ modalOpen: false });
  });

  modalEl.querySelectorAll("[data-modal-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.modalCat;
      modalEl.querySelector("#modal-category-val").value = cat;
      modalEl.querySelectorAll("[data-modal-cat]").forEach((b) => {
        const active = b.dataset.modalCat === cat;
        b.className = `py-1.5 rounded-xl text-[11px] font-bold transition ${
          active ? "bg-zinc-950 text-white" : "text-zinc-600 hover:text-zinc-950"
        }`;
      });
    });
  });

  // Update Halte & Bus dropdowns dynamically when corridor changes
  modalEl.querySelector("#modal-corridor-select")?.addEventListener("change", (e) => {
    const cor = state.corridors.find((c) => c.code === e.target.value);
    if (!cor) return;
    modalEl.querySelector("#modal-hub-select").innerHTML = renderHubOptions(cor);
    modalEl.querySelector("#modal-bus-select").innerHTML = renderBusOptions(cor);
  });

  modalEl.querySelector("#modal-thread-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const category = modalEl.querySelector("#modal-category-val").value;
    const corridorCode = modalEl.querySelector("#modal-corridor-select").value;
    const hubId = modalEl.querySelector("#modal-hub-select").value;
    const busCode = modalEl.querySelector("#modal-bus-select").value;
    const title = modalEl.querySelector("#modal-title-input").value.trim();
    const body = modalEl.querySelector("#modal-body-input").value.trim();
    if (!title || !body) return;

    actions.createThread({ category, corridorCode, hubId, busCode, title, body });
    store.setState({ modalOpen: false, activeTab: "feed" });
  });

  window.lucide?.createIcons?.();
}
