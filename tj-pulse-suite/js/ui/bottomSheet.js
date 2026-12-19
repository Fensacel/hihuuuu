/**
 * Draggable 3-Snap Mobile Portrait Bottom-Sheet (peek: 16dvh, half: 50dvh, full: 88dvh)
 * Transforms automatically into Floating Left Glass Panel on Desktop (>= 768px).
 */

import { store } from "../store.js";

const SNAP_ORDER = ["peek", "half", "full"];

export function initBottomSheet() {
  const sheet = document.getElementById("spatial-sheet");
  const handle = document.getElementById("sheet-drag-handle");
  if (!sheet || !handle) return;

  const applySnap = (snap) => {
    sheet.dataset.snap = snap;
    sheet.style.height = "";
  };

  store.subscribe(["sheetSnap"], (state) => {
    applySnap(state.sheetSnap);
  });

  // Tap drag handle to cycle snap states smoothly
  let dragStartY = 0;
  let dragStartH = 0;
  let dragged = false;

  handle.addEventListener("pointerdown", (e) => {
    if (window.innerWidth >= 768) return;
    handle.setPointerCapture(e.pointerId);
    dragStartY = e.clientY;
    dragStartH = sheet.getBoundingClientRect().height;
    dragged = false;
    sheet.style.transition = "none";
  });

  handle.addEventListener("pointermove", (e) => {
    if (window.innerWidth >= 768 || !handle.hasPointerCapture(e.pointerId)) return;
    const dy = dragStartY - e.clientY;
    if (Math.abs(dy) > 6) dragged = true;
    const vh = window.innerHeight || 844;
    const clampedH = Math.max(vh * 0.14, Math.min(vh * 0.90, dragStartH + dy));
    sheet.style.height = `${Math.round(clampedH)}px`;
  });

  const finishDrag = (e) => {
    if (window.innerWidth >= 768) return;
    if (handle.hasPointerCapture(e.pointerId)) {
      handle.releasePointerCapture(e.pointerId);
    }
    sheet.style.transition = "";

    if (!dragged) {
      const cur = store.getState().sheetSnap;
      const next = SNAP_ORDER[(SNAP_ORDER.indexOf(cur) + 1) % SNAP_ORDER.length];
      store.setState({ sheetSnap: next });
      applySnap(next);
      return;
    }

    const vh = window.innerHeight || 844;
    const ratio = sheet.getBoundingClientRect().height / vh;
    let nextSnap = "half";
    if (ratio < 0.32) nextSnap = "peek";
    else if (ratio > 0.68) nextSnap = "full";
    store.setState({ sheetSnap: nextSnap });
    applySnap(nextSnap);
  };

  handle.addEventListener("pointerup", finishDrag);
  handle.addEventListener("pointercancel", finishDrag);

  handle.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const cur = store.getState().sheetSnap;
      const next = SNAP_ORDER[(SNAP_ORDER.indexOf(cur) + 1) % SNAP_ORDER.length];
      store.setState({ sheetSnap: next });
    }
  });

  applySnap(store.getState().sheetSnap);
}
