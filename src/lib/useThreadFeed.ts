"use client";

import { useEffect, useState } from "react";
import type { SocialThread } from "@/types/tj";
import { ageThread } from "@/lib/hypeEngine";
import { isFirebaseConfigured } from "@/lib/firebaseClient";
import {
  loadMergedThreads,
  subscribeThreadsRealtime,
  THREADS_UPDATED_EVENT,
} from "@/lib/threadStore";

export function useThreadFeed(author?: string) {
  const [threads, setThreads] = useState<SocialThread[]>([]);
  const [count, setCount] = useState(50);
  const [more, setMore] = useState(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (author === "") return;
    setFresh(false);
    const local = () => setThreads(loadMergedThreads());
    const online = isFirebaseConfigured();
    if (!online) {
      local();
      window.addEventListener("storage", local);
      window.addEventListener(THREADS_UPDATED_EVENT, local);
    }
    const unsubscribe = subscribeThreadsRealtime(setThreads, {
      count,
      more: setMore,
      onFreshness: author ? undefined : setFresh,
      author,
    });
    const timer = setInterval(() => {
      const now = Date.now();
      setThreads((prev) => prev.map((t) => ageThread(t, now)));
    }, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", local);
      window.removeEventListener(THREADS_UPDATED_EVENT, local);
      unsubscribe();
    };
  }, [count, author]);
  return { threads, setThreads, more, fresh, loadMore: () => setCount((n) => n + 50) };
}
