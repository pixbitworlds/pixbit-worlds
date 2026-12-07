"use client";

import { useEffect, useState } from "react";
import { SnapshotBadge } from "./galaxy/snapshot-badge";
import { PixelMarket } from "./pixel-market";
import type { PixelSnapshot } from "./pixel-snapshot";
import styles from "./market.module.css";

const interval = 60_000;

function retain<T extends PixelSnapshot[keyof PixelSnapshot]>(current: T, next: T): T {
  if ("world" in next && (!("world" in current) || next.world.fetchedAt >= current.world.fetchedAt)) return next;
  return "world" in current ? { ...current, status: "stale" } : next;
}

export function LivePixelMarket({ initial }: { initial: PixelSnapshot }) {
  const [snapshot, setSnapshot] = useState(initial);

  useEffect(() => {
    const fetched = Object.values(initial).map((feed) => "world" in feed ? Date.parse(feed.world.fetchedAt) : 0);
    // An unavailable SSR response has already attempted upstream access.
    let due = fetched.every(Boolean) ? Math.min(...fetched) + interval : Date.now() + interval;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    let active = true;

    function schedule() {
      clearTimeout(timer);
      if (active && !document.hidden && !request) timer = setTimeout(refresh, Math.max(0, due - Date.now()));
    }

    async function refresh() {
      if (!active || document.hidden || request) return;
      due = Date.now() + interval;
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 12_000);
      try {
        const response = await fetch("/api/pixel-market", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Market snapshot unavailable");
        const next: PixelSnapshot = await response.json();
        if (!next.coins || !next.global) throw new Error("Invalid market snapshot");
        if (active) setSnapshot((previous) => ({
          coins: retain(previous.coins, next.coins),
          global: retain(previous.global, next.global),
        }));
      } catch {
        if (active) setSnapshot((previous) => ({
          coins: retain(previous.coins, { status: "unavailable" }),
          global: retain(previous.global, { status: "unavailable" }),
        }));
      } finally {
        clearTimeout(timeout);
        request = undefined;
        schedule();
      }
    }

    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => {
      active = false;
      clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [initial]);

  const { coins, global } = snapshot;
  if (!("world" in coins)) return <p className={styles.notice}>Market data is temporarily unavailable. Try again later.</p>;
  return <>
    <SnapshotBadge status={coins.status} fetchedAt={coins.world.fetchedAt} />
    {coins.world.coins.length ? <PixelMarket coins={coins.world.coins}
      global={"world" in global ? { ...global.world, status: global.status } : undefined} />
      : <p>No coins in this snapshot.</p>}
  </>;
}
