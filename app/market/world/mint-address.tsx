"use client";

import { useState } from "react";
import styles from "../market.module.css";

export function MintAddress({ mint }: { mint: string }) {
  const [note, setNote] = useState("");
  return (
    <p className={styles.mintLine}>
      Solana mint <code>{mint}</code>
      <button type="button" onClick={() => {
        const show = (text: string) => {
          setNote(text);
          window.setTimeout(() => setNote(""), 2000);
        };
        if (!navigator.clipboard?.writeText) { show("Copy unavailable"); return; }
        void navigator.clipboard.writeText(mint).then(() => show("Copied"), () => show("Copy unavailable"));
      }}>Copy address</button>
      {note && <span role="status">{note}</span>}
    </p>
  );
}
