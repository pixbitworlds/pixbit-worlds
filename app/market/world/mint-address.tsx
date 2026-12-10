"use client";

import { useEffect, useRef, useState } from "react";
import styles from "../market.module.css";

export function MintAddress({ mint, label = "Solana mint" }: { mint: string; label?: string }) {
  const [note, setNote] = useState("");
  const timer = useRef<number | null>(null);
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);
  return (
    <p className={styles.mintLine}>
      {label} <code>{mint}</code>
      <button type="button" onClick={() => {
        const show = (text: string) => {
          if (timer.current !== null) window.clearTimeout(timer.current);
          setNote(text);
          timer.current = window.setTimeout(() => {
            timer.current = null;
            setNote("");
          }, 2000);
        };
        if (!navigator.clipboard?.writeText) { show("Copy unavailable"); return; }
        void navigator.clipboard.writeText(mint).then(() => show("Copied"), () => show("Copy unavailable"));
      }}>Copy address</button>
      {note && <span role="status">{note}</span>}
    </p>
  );
}
