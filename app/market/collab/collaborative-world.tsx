"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { side } from "./board";
import { collaborationClient, collaborationConfigured, useBoard } from "./use-board";
import { palette } from "../../studio/pixel-data";
import styles from "./collab.module.css";

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

type Turnstile = {
  render(node: HTMLElement, options: {
    sitekey: string; callback: (token: string) => void;
    "expired-callback": () => void; "error-callback": () => void;
  }): string;
  remove(id: string): void;
};
type TurnstileWindow = Window & { turnstile?: Turnstile };

export function CollaborativeWorld({ mint }: { mint: string }) {
  const [open, setOpen] = useState(false);
  if (!collaborationConfigured) return null;
  return (
    <section className={styles.section} aria-label="Collaborative canvas">
      <h2>Collaborative Canvas</h2>
      <p>Place pixels with other guests on a shared 32 × 32 board. Your Studio draft stays on this device.</p>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Close shared canvas" : "Open shared canvas"}
      </button>
      {open && <Board key={mint} mint={mint} />}
    </section>
  );
}

function Board({ mint }: { mint: string }) {
  const { board, status, refresh } = useBoard(mint);
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [color, setColor] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [challenge, setChallenge] = useState(false);
  const [scriptReady, setScriptReady] = useState(false);
  const captcha = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const running = useRef(false);
  const pending = useRef<{ x: number; y: number; color: number; id: string } | null>(null);

  useEffect(() => {
    if (!cooldown) return;
    const timeout = window.setTimeout(() => setCooldown(0), cooldown);
    return () => window.clearTimeout(timeout);
  }, [cooldown]);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.fillStyle = "#202129";
    context.fillRect(0, 0, side, side);
    for (const pixel of board?.pixels ?? []) {
      context.fillStyle = palette[pixel.color][1];
      context.fillRect(pixel.x, pixel.y, 1, 1);
    }
  }, [board]);

  useEffect(() => {
    if (!challenge || !scriptReady || !siteKey || !captcha.current) return;
    const widget = (window as TurnstileWindow).turnstile;
    if (!widget) return;
    let mounted = true;
    const id = widget.render(captcha.current, {
      sitekey: siteKey,
      callback: (token) => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        void collaborationClient().auth.signInAnonymously({ options: { captchaToken: token } })
          .then(({ error }) => {
            if (mounted) setNotice(error ? "Guest sign-in failed. Try verification again." : "Guest verified. Place your selected pixel.");
          }).catch(() => {
            if (mounted) setNotice("Guest sign-in unavailable. Try again later.");
          }).finally(() => {
            running.current = false;
            if (mounted) {
              setBusy(false);
              setChallenge(false);
            }
          });
      },
      "expired-callback": () => setNotice("Verification expired. Complete the challenge again."),
      "error-callback": () => setNotice("Verification unavailable. Retry or reopen the board."),
    });
    return () => {
      mounted = false;
      widget.remove(id);
    };
  }, [challenge, scriptReady]);

  async function place() {
    if (running.current || status !== "live" || !board?.writesEnabled || !siteKey || cooldown) return;
    running.current = true;
    setBusy(true);
    try {
      const api = collaborationClient();
      const { data, error } = await api.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        setChallenge(true);
        setNotice("Verify as a guest to place pixels.");
        return;
      }
      if (!data.session.user.is_anonymous) {
        setNotice("A guest session is required to place pixels.");
        return;
      }
      const previous = pending.current;
      const request = previous && previous.x === x && previous.y === y && previous.color === color
        ? previous : { x, y, color, id: crypto.randomUUID() };
      pending.current = request;
      const result = await api.rpc("collab_place", {
        p_mint: mint, p_x: x, p_y: y, p_color: color, p_request_id: request.id,
      }).abortSignal(AbortSignal.timeout(8000));
      if (result.error || !result.data) throw Error("Placement was not confirmed");
      pending.current = null;
      const { status: outcome, waitMs } = result.data;
      if (outcome === "placed" || outcome === "cooldown") {
        setCooldown(Number.isFinite(waitMs) ? waitMs : 0);
        setNotice(outcome === "placed" ? "Pixel placed." : "Cooldown active. Try again shortly.");
      } else setNotice("This board is read-only.");
      refresh.current();
    } catch {
      setNotice("Placement could not be confirmed. Resyncing the board.");
      refresh.current();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const selected = board?.pixels.find((pixel) => pixel.x === x && pixel.y === y);
  const explanation = status === "syncing" ? "Synchronizing shared pixels…"
    : status === "offline" ? "Connection interrupted. Waiting to reconnect."
    : status === "unavailable" ? "Shared board unavailable for this token."
    : board?.writesEnabled && siteKey ? "Shared canvas is live."
    : "Shared canvas is read-only.";
  const clamp = (value: number) => Math.min(side - 1, Math.max(0, value));
  return (
    <div className={styles.board}>
      <p role="status">{explanation}</p>
      <div className={styles.stage}>
        <canvas ref={canvas} width={side} height={side} tabIndex={0} aria-label="Shared pixels. Use arrow keys or tap to select a cell."
          onPointerUp={(event) => {
            if (event.button !== 0) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            setX(clamp(Math.floor(side * (event.clientX - bounds.left) / bounds.width)));
            setY(clamp(Math.floor(side * (event.clientY - bounds.top) / bounds.height)));
          }}
          onKeyDown={(event) => {
            const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
            const delta = arrows[event.key as keyof typeof arrows];
            if (!Array.isArray(delta)) return;
            event.preventDefault();
            setX(clamp(x + delta[0]));
            setY(clamp(y + delta[1]));
          }} />
        <span aria-hidden="true" data-shared-grid className={styles.grid} />
        <span aria-hidden="true" className={styles.cursor} style={{ left: `${x / side * 100}%`, top: `${y / side * 100}%` }} />
      </div>
      <p aria-live="polite">Column {x + 1}, row {y + 1} · {selected ? palette[selected.color][0] : "Empty"}</p>
      <div className={styles.actions}>
        <label>Pixel color <select value={color} onChange={(event) => setColor(Number(event.target.value))}>
          {palette.map(([name], index) => <option key={name} value={index}>{name}</option>)}
        </select></label>
        <button type="button" onClick={() => void place()}
          disabled={busy || challenge || Boolean(cooldown) || status !== "live" || !board?.writesEnabled || !siteKey}>Place pixel</button>
        {challenge && <button type="button" disabled={busy} onClick={() => setChallenge(false)}>Cancel verification</button>}
      </div>
      {notice && <p role="status">{notice}</p>}
      {challenge && <>
        <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setScriptReady(true)}
          onError={() => setNotice("Could not load guest verification.")} />
        <div ref={captcha} className={styles.captcha} />
      </>}
    </div>
  );
}
