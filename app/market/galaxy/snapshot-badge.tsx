"use client";

import { useEffect, useState } from "react";
import type { SnapshotStatus } from "../feed";
import styles from "../market.module.css";

export function snapshotLabel(status: SnapshotStatus, fetchedAt: string, now?: number) {
  if (status === "stale" || (now !== undefined && now - Date.parse(fetchedAt) >= 60_000)) return "Stale snapshot";
  return status === "cached" ? "Cached snapshot" : "Live snapshot";
}

export function SnapshotBadge({ status, fetchedAt }: { status: SnapshotStatus; fetchedAt: string }) {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const timer = window.setInterval(tick, 5_000);
    document.addEventListener("visibilitychange", tick);
    tick();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const text = snapshotLabel(status, fetchedAt, now);
  return <p className={styles.timestamp} data-stale={text === "Stale snapshot"}>
    <strong>{text}</strong> <span>· Retrieved <time dateTime={fetchedAt}>{fetchedAt.slice(0, 16).replace("T", " ")} UTC</time></span>
  </p>;
}
