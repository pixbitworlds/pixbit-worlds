"use client";

import { useEffect, useRef, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { mergePixels, type Pixel, type Snapshot } from "./board";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
let client: SupabaseClient | undefined;

export const collaborationConfigured = Boolean(url && key?.startsWith("sb_publishable_"));

export function collaborationClient() {
  if (!collaborationConfigured) throw new Error("Collaborative service unavailable");
  return client ??= createClient(url!, key!);
}

export function useBoard(mint: string) {
  const [board, setBoard] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<"syncing" | "live" | "offline" | "unavailable">("syncing");
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    const api = collaborationClient();
    let active = true;
    let subscribed = false;
    let connectionVersion = 0;
    let syncing = false;
    let resyncRequested = false;
    let overflow = false;
    let snapshot: Snapshot | null = null;
    let events: Pixel[] = [];

    async function sync() {
      if (!active || !subscribed) return;
      if (syncing) {
        resyncRequested = true;
        return;
      }
      syncing = true;
      const version = connectionVersion;
      setStatus("syncing");
      try {
        const { data, error } = await api.rpc("collab_snapshot", { p_mint: mint }).abortSignal(AbortSignal.timeout(8000));
        if (!active || !subscribed || version !== connectionVersion) return;
        if (error || !data) {
          setBoard(null);
          setStatus("unavailable");
          events = [];
          overflow = false;
          return;
        }
        const next = overflow ? undefined : mergePixels(data as Snapshot, events);
        events = [];
        overflow = false;
        if (!next) {
          resyncRequested = true;
          return;
        }
        snapshot = next;
        setBoard(next);
        if (!resyncRequested) setStatus("live");
      } catch {
        if (active && version === connectionVersion) setStatus("offline");
      } finally {
        syncing = false;
        if (subscribed && resyncRequested) {
          resyncRequested = false;
          void sync();
        }
      }
    }

    refresh.current = () => { void sync(); };
    function onPixel(pixel: Pixel) {
      if (!active || !subscribed) return;
      if (!syncing && snapshot) {
        const next = mergePixels(snapshot, [pixel]);
        if (next) {
          snapshot = next;
          setBoard(next);
          return;
        }
      }
      if (events.length < 2048) events.push(pixel);
      else overflow = true;
      if (!syncing) void sync();
    }

    const channel = api.channel(`pixel-world:${mint}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "collab_pixels", filter: `mint=eq.${mint}` },
        ({ new: pixel }) => onPixel(pixel as Pixel))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "collab_pixels", filter: `mint=eq.${mint}` },
        ({ new: pixel }) => onPixel(pixel as Pixel))
      .subscribe((state) => {
        if (!active) return;
        connectionVersion++;
        subscribed = state === "SUBSCRIBED";
        if (subscribed) void sync();
        else {
          snapshot = null;
          events = [];
          overflow = false;
          setStatus("offline");
        }
      });

    const resume = () => { if (document.visibilityState === "visible") void sync(); };
    const onOffline = () => setStatus("offline");
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", onOffline);
    const verify = window.setInterval(resume, 30_000);
    return () => {
      active = false;
      refresh.current = () => {};
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(verify);
      void api.removeChannel(channel);
    };
  }, [mint]);

  return { board, status, refresh };
}
