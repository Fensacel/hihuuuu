/**
 * Threads-Style Social Feed, Hype Engine Escalation Banner,
 * Inline Composer, Thread Spine Nested Replies & Dual-Track Lifecycle.
 */

import { store, escapeHtml } from "../store.js";
import { TJ_HUBS } from "../data/mockTjData.js";
import {
  computeFollowUpStatus,
  computeHypeScore,
  getEscalatedIncident,
  isThreadHype,
  sortThreads,
} from "../engines/hypeEngine.js";
import { recomputeActiveItinerary } from "./detourPlanner.js";

const CATEGORY_TABS = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala & Insiden" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

const CATEGORY_LABELS = {
  incident: "Kendala",
  critique: "Kritik",
  suggestion: "Saran",
  appreciation: "Kesan",
};

/**
 * Renders the Collapsible Obsidian Incident Banner for escalated HYPE >= 15 active incidents.
 */
export function renderIncidentBanner(slotEl, actions) {
  if (!slotEl) return;
  const state = store.getState();
  const escalated = getEscalatedIncident(state.threads);
  if (!escalated) {
    slotEl.innerHTML = "";
    return;
  }

  const hub = TJ_HUBS[escalated.hubId];
  const score = computeHypeScore(escalated);
  const expanded = state.bannerExpanded;

  slotEl.innerHTML = `
    <div class="glass-obsidian rounded-2xl px-3 py-2 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="relative flex h-2 w-2 shrink-0">
            <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80"></span>
            <span class="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
          </span>
          <span class="font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-white text-zinc-950 shrink-0">
            HYPE · K${escapeHtml(escalated.corridorCode)}
          </span>
          <span class="text-[11px] font-bold truncate">
            ${escapeHtml(hub ? hub.shortName : escalated.corridorCode)}: ${escapeHtml(escalated.title)}
          </span>
        </div>

        <button
          type="button"
          data-banner-toggle="1"
          class="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
          aria-label="Buka detail banner insiden"
        >
          <i data-lucide="${expanded ? "chevron-up" : "chevron-down"}" class="w-3.5 h-3.5"></i>
        </button>
      </div>

      ${
        expanded
          ? `<div class="pt-1.5 border-t border-white/15 space-y-2">
               <p class="text-[11px] text-zinc-300 leading-snug">${escapeHtml(escalated.body)}</p>
               <div class="font-mono text-[9px] text-zinc-400">
                 Hype Score ${score} · ${escalated.echoCount} Echo · ${escalated.stillHappeningCount} Masih Terjadi
               </div>
             </div>`
          : ""
      }

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          data-banner-map="${escapeHtml(escalated.hubId)}"
          class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold inline-flex items-center gap-1"
        >
          <i data-lucide="map-pin" class="w-3 h-3"></i>
          <span>Lihat Peta</span>
        </button>
        <button
          type="button"
          data-banner-detour="${escapeHtml(escalated.corridorCode)}"
          class="px-2.5 py-1 rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 text-[10px] font-extrabold inline-flex items-center gap-1"
        >
          <i data-lucide="git-branch" class="w-3 h-3"></i>
          <span>Rute Memutar</span>
        </button>
      </div>
    </div>
  `;

  slotEl.querySelector("[data-banner-toggle]")?.addEventListener("click", () => {
    store.setState({ bannerExpanded: !store.getState().bannerExpanded });
  });

  slotEl.querySelector("[data-banner-map]")?.addEventListener("click", (e) => {
    const hubId = e.currentTarget.dataset.bannerMap;
    actions.focusHub(hubId);
  });

  slotEl.querySelector("[data-banner-detour]")?.addEventListener("click", () => {
    actions.openDetourPlanner("HUB_BLOK_M", "HUB_BALAI_KOTA");
  });

  window.lucide?.createIcons?.();
}

let inlineComposerExpanded = false;
let replyingToThreadId = null;

export function renderSocialFeed(container, actions) {
  const state = store.getState();
  const q = state.searchQuery.trim().toLowerCase();

  let list = sortThreads(state.threads, state.feedSort);
  if (state.feedCategory !== "all") {
    list = list.filter((t) => t.category === state.feedCategory);
  }
  if (q) {
    list = list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q) ||
        t.corridorCode.toLowerCase().includes(q) ||
        (t.busCode || "").toLowerCase().includes(q)
    );
  }

  container.innerHTML = `
    <div class="space-y-3">
      <!-- Sort Toggle & Category Filter Pills -->
      <div class="flex items-center justify-between gap-2">
        <div class="inline-flex rounded-xl bg-zinc-200/75 p-0.5">
          <button
            type="button"
            data-feed-sort="hype"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              state.feedSort === "hype"
                ? "bg-zinc-950 text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }"
          >
            Sedang Hype
          </button>
          <button
            type="button"
            data-feed-sort="latest"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
              state.feedSort === "latest"
                ? "bg-zinc-950 text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }"
          >
            Terbaru
          </button>
        </div>

        <span class="font-mono text-[10px] text-zinc-500">${list.length} utas</span>
      </div>

      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        ${CATEGORY_TABS.map((cat) => {
          const active = state.feedCategory === cat.id;
          return `
            <button
              type="button"
              data-feed-cat="${escapeHtml(cat.id)}"
              class="px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition ${
                active
                  ? "bg-zinc-950 text-white"
                  : "bg-white/85 text-zinc-700 border border-zinc-200 hover:border-zinc-400"
              }"
            >
              ${escapeHtml(cat.label)}
            </button>
          `;
        }).join("")}
      </div>

      <!-- Compact Inline Composer (1-line expanding on click) -->
      <div class="rounded-2xl bg-white/95 border border-zinc-200 p-3">
        ${
          !inlineComposerExpanded
            ? `<button
                 type="button"
                 id="inline-composer-trigger"
                 class="w-full text-left flex items-center justify-between gap-2 text-xs text-zinc-500"
               >
                 <span>Bagikan kondisi halte, antrean, atau armada TJ...</span>
                 <span class="px-2.5 py-1 rounded-full bg-zinc-950 text-white text-[10px] font-bold shrink-0">Tulis</span>
               </button>`
            : `<form id="inline-composer-form" class="space-y-2">
                 <div class="grid grid-cols-2 gap-1.5">
                   <select id="inline-cat" class="rounded-xl bg-zinc-100 border border-zinc-200 px-2 py-1.5 text-[11px] font-bold">
                     <option value="incident">Kendala &amp; Insiden</option>
                     <option value="critique">Kritik</option>
                     <option value="suggestion">Saran</option>
                     <option value="appreciation">Kesan</option>
                   </select>
                   <select id="inline-corridor" class="rounded-xl bg-zinc-100 border border-zinc-200 px-2 py-1.5 text-[11px] font-mono font-bold">
                     ${state.corridors
                       .map((c) => `<option value="${escapeHtml(c.code)}">Koridor ${escapeHtml(c.code)}</option>`)
                       .join("")}
                   </select>
                 </div>
                 <input
                   id="inline-title"
                   type="text"
                   required
                   placeholder="Judul singkat kabar lapangan..."
                   class="w-full rounded-xl bg-zinc-100 border border-zinc-200 px-3 py-1.5 text-xs focus:outline-none focus:border-zinc-950"
                 />
                 <textarea
                   id="inline-body"
                   rows="2"
                   required
                   placeholder="Tulis detail kondisi halte atau bus..."
                   class="w-full rounded-xl bg-zinc-100 border border-zinc-200 px-3 py-1.5 text-xs focus:outline-none focus:border-zinc-950"
                 ></textarea>
                 <div class="flex items-center justify-end gap-1.5">
                   <button type="button" id="inline-cancel" class="px-3 py-1.5 rounded-xl text-[11px] font-bold text-zinc-500">Batal</button>
                   <button type="submit" class="px-3.5 py-1.5 rounded-xl bg-zinc-950 text-white text-[11px] font-bold">Kirim Utas</button>
                 </div>
               </form>`
        }
      </div>

      <!-- Threads List -->
      <div class="space-y-2.5">
        ${list.map((thr) => renderThreadCardHtml(thr)).join("")}
      </div>
    </div>
  `;

  // Wire sorting & filters
  container.querySelectorAll("[data-feed-sort]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.setState({ feedSort: btn.dataset.feedSort });
    });
  });

  container.querySelectorAll("[data-feed-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.setState({ feedCategory: btn.dataset.feedCat });
    });
  });

  // Inline composer events
  container.querySelector("#inline-composer-trigger")?.addEventListener("click", () => {
    inlineComposerExpanded = true;
    renderSocialFeed(container, actions);
  });

  container.querySelector("#inline-cancel")?.addEventListener("click", () => {
    inlineComposerExpanded = false;
    renderSocialFeed(container, actions);
  });

  container.querySelector("#inline-composer-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const category = container.querySelector("#inline-cat").value;
    const corridorCode = container.querySelector("#inline-corridor").value;
    const title = container.querySelector("#inline-title").value.trim();
    const body = container.querySelector("#inline-body").value.trim();
    if (!title || !body) return;

    const cor = store.getState().corridors.find((c) => c.code === corridorCode);
    const firstHub = cor?.stops.find((s) => s.hubId)?.hubId || "HUB_DUKUH_ATAS";

    actions.createThread({
      category,
      corridorCode,
      hubId: firstHub,
      busCode: "",
      title,
      body,
    });
    inlineComposerExpanded = false;
  });

  // Wire ThreadCard actions: Echo, Upvote, Dual-Track Incident Voting, Detour, Reply
  container.querySelectorAll("[data-echo-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.echoId;
      mutateThread(id, (t) => {
        const nextEcho = !t.userEchoed;
        return {
          ...t,
          userEchoed: nextEcho,
          echoCount: Math.max(0, t.echoCount + (nextEcho ? 1 : -1)),
        };
      });
    });
  });

  container.querySelectorAll("[data-upvote-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.upvoteId;
      mutateThread(id, (t) => {
        const nextUp = !t.userUpvoted;
        const nextCount = Math.max(0, t.upvotesCount + (nextUp ? 1 : -1));
        return {
          ...t,
          userUpvoted: nextUp,
          upvotesCount: nextCount,
          followUpStatus: computeFollowUpStatus({ ...t, upvotesCount: nextCount }),
        };
      });
    });
  });

  container.querySelectorAll("[data-vote-still]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.voteStill;
      mutateThread(id, (t) => {
        const still = t.stillHappeningCount + 1;
        const resolved = t.clearedCount > still;
        return {
          ...t,
          stillHappeningCount: still,
          status: resolved ? "resolved" : "active",
          userVote: "still",
        };
      });
      recomputeActiveItinerary();
    });
  });

  container.querySelectorAll("[data-vote-cleared]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.voteCleared;
      mutateThread(id, (t) => {
        const cleared = t.clearedCount + 1;
        const resolved = cleared > t.stillHappeningCount;
        return {
          ...t,
          clearedCount: cleared,
          status: resolved ? "resolved" : "active",
          userVote: "cleared",
        };
      });
      recomputeActiveItinerary();
    });
  });

  container.querySelectorAll("[data-thread-detour]").forEach((btn) => {
    btn.addEventListener("click", () => {
      actions.openDetourPlanner("HUB_BLOK_M", "HUB_BALAI_KOTA");
    });
  });

  container.querySelectorAll("[data-reply-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.replyToggle;
      replyingToThreadId = replyingToThreadId === id ? null : id;
      renderSocialFeed(container, actions);
    });
  });

  container.querySelectorAll("[data-reply-form]").forEach((form) => {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const id = form.dataset.replyForm;
      const input = form.querySelector("input");
      const text = input?.value.trim();
      if (!text) return;
      mutateThread(id, (t) => ({
        ...t,
        comments: [
          ...t.comments,
          {
            id: `cm-${Date.now()}`,
            author: "Sahabat TJ",
            handle: "@sahabattj",
            role: null,
            minutesAgo: 1,
            text,
          },
        ],
      }));
      replyingToThreadId = null;
    });
  });

  window.lucide?.createIcons?.();
}

function mutateThread(threadId, updater) {
  store.setState((s) => ({
    threads: s.threads.map((t) => (t.id === threadId ? updater(t) : t)),
  }));
}

function renderThreadCardHtml(thr) {
  const hype = isThreadHype(thr);
  const score = computeHypeScore(thr);
  const hub = TJ_HUBS[thr.hubId];
  const isIncident = thr.category === "incident";
  const isResolved = isIncident && thr.status === "resolved";
  const followUp = computeFollowUpStatus(thr);

  const catBadgeClass =
    thr.category === "incident" || thr.category === "critique"
      ? "bg-zinc-950 text-white"
      : thr.category === "suggestion"
        ? "bg-zinc-200 text-zinc-900 border border-zinc-400"
        : "bg-white text-zinc-800 border border-zinc-300";

  return `
    <article class="rounded-2xl bg-white/95 border border-zinc-200 p-3.5 space-y-2.5 ${
      isResolved ? "opacity-75" : ""
    }">
      <!-- Header Row -->
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-8 h-8 rounded-full bg-zinc-950 text-white font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
            ${escapeHtml(thr.author.slice(0, 1).toUpperCase())}
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs font-extrabold text-zinc-950 truncate">${escapeHtml(thr.author)}</span>
              <span class="font-mono text-[10px] text-zinc-400">${thr.minutesAgo}m lalu</span>
            </div>
            <div class="flex items-center gap-1 flex-wrap mt-0.5">
              <span class="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-950 text-white">K${escapeHtml(thr.corridorCode)}</span>
              ${hub ? `<span class="font-mono text-[9px] text-zinc-500">${escapeHtml(hub.shortName)}</span>` : ""}
              ${thr.busCode ? `<span class="font-mono text-[9px] px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-300 text-zinc-800">${escapeHtml(thr.busCode)}</span>` : ""}
            </div>
          </div>
        </div>

        <div class="flex flex-col items-end gap-1 shrink-0">
          ${
            hype
              ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-950 text-white font-mono text-[9px] font-extrabold">
                   <span class="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
                   HYPE · RAMAI
                 </span>`
              : `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${catBadgeClass}">
                   ${escapeHtml(CATEGORY_LABELS[thr.category] || thr.category)}
                 </span>`
          }
          <span class="font-mono text-[9px] text-zinc-400">Skor ${score}</span>
        </div>
      </div>

      <!-- Content -->
      <div class="space-y-1">
        <h3 class="text-xs font-extrabold text-zinc-950 leading-snug">${escapeHtml(thr.title)}</h3>
        <p class="text-[11px] text-zinc-600 leading-relaxed">${escapeHtml(thr.body)}</p>
      </div>

      <!-- Dual-Track Lifecycle Controls -->
      ${
        isIncident
          ? `<div class="rounded-xl bg-zinc-100/90 border border-zinc-200 p-2.5 space-y-2">
               <div class="flex items-center justify-between gap-2 text-[10px] font-mono">
                 <span class="font-bold text-zinc-900">
                   ${isResolved ? "● STATUS: SUDAH LANCAR (RESOLVED)" : "● STATUS: KENDALA AKTIF"}
                 </span>
                 ${
                   !isResolved
                     ? `<button type="button" data-thread-detour="${escapeHtml(thr.id)}" class="underline font-extrabold text-zinc-950">Cari Rute Memutar →</button>`
                     : ""
                 }
               </div>
               <div class="grid grid-cols-2 gap-1.5">
                 <button
                   type="button"
                   data-vote-still="${escapeHtml(thr.id)}"
                   class="py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
                     thr.userVote === "still"
                       ? "bg-zinc-950 text-white border-zinc-950"
                       : "bg-white hover:bg-zinc-50 text-zinc-900 border-zinc-300"
                   }"
                 >
                   Masih Terjadi (${thr.stillHappeningCount})
                 </button>
                 <button
                   type="button"
                   data-vote-cleared="${escapeHtml(thr.id)}"
                   class="py-1.5 px-2 rounded-lg text-[10px] font-bold border transition ${
                     isResolved
                       ? "bg-zinc-950 text-white border-zinc-950"
                       : "bg-white hover:bg-zinc-50 text-zinc-900 border-zinc-300"
                   }"
                 >
                   Sudah Lancar (${thr.clearedCount})
                 </button>
               </div>
             </div>`
          : `<div class="flex items-center justify-between text-[10px] font-mono">
               <span class="px-2 py-0.5 rounded-full bg-zinc-100 border border-zinc-300 text-zinc-800 font-bold">
                 Progres: ${escapeHtml(followUp)}
               </span>
             </div>`
      }

      <!-- Action Bar: Echo, Upvote, Reply -->
      <div class="flex items-center gap-3 pt-1 border-t border-zinc-100 text-[11px] font-mono">
        <button
          type="button"
          data-echo-id="${escapeHtml(thr.id)}"
          class="inline-flex items-center gap-1 font-bold transition ${
            thr.userEchoed ? "text-zinc-950 underline" : "text-zinc-500 hover:text-zinc-950"
          }"
        >
          <i data-lucide="repeat-2" class="w-3.5 h-3.5"></i>
          <span>Echo (${thr.echoCount})</span>
        </button>

        <button
          type="button"
          data-upvote-id="${escapeHtml(thr.id)}"
          class="inline-flex items-center gap-1 font-bold transition ${
            thr.userUpvoted ? "text-zinc-950 underline" : "text-zinc-500 hover:text-zinc-950"
          }"
        >
          <i data-lucide="arrow-big-up" class="w-3.5 h-3.5"></i>
          <span>Dukung (${thr.upvotesCount})</span>
        </button>

        <button
          type="button"
          data-reply-toggle="${escapeHtml(thr.id)}"
          class="inline-flex items-center gap-1 font-bold text-zinc-500 hover:text-zinc-950 ml-auto"
        >
          <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
          <span>Balas (${thr.comments.length})</span>
        </button>
      </div>

      <!-- Nested Comments with Threads Vertical Spine -->
      ${
        thr.comments.length > 0
          ? `<div class="pl-3.5 ml-3.5 border-l-2 border-zinc-200 space-y-2 pt-1">
               ${thr.comments
                 .map(
                   (cm) => `
                   <div class="text-[11px] space-y-0.5">
                     <div class="flex items-center gap-1.5">
                       <span class="font-bold text-zinc-950">${escapeHtml(cm.author)}</span>
                       ${
                         cm.role
                           ? `<span class="font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-zinc-950 text-white">${escapeHtml(cm.role)}</span>`
                           : ""
                       }
                       <span class="font-mono text-[9px] text-zinc-400">${cm.minutesAgo}m</span>
                     </div>
                     <p class="text-zinc-600 leading-snug">${escapeHtml(cm.text)}</p>
                   </div>
                 `
                 )
                 .join("")}
             </div>`
          : ""
      }

      ${
        replyingToThreadId === thr.id
          ? `<form data-reply-form="${escapeHtml(thr.id)}" class="flex items-center gap-1.5 pt-1">
               <input
                 type="text"
                 required
                 placeholder="Tulis balasan singkat..."
                 class="flex-1 rounded-xl bg-zinc-100 border border-zinc-200 px-3 py-1.5 text-xs focus:outline-none focus:border-zinc-950"
               />
               <button type="submit" class="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-[11px] font-bold">Kirim</button>
             </form>`
          : ""
      }
    </article>
  `;
}
