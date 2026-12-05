import { useEffect, useRef, useState } from "react";
import {
  commitContent, commitPixels, makeDocument, openHistory, redoDocument, undoDocument,
  type DocumentHistory,
} from "./document";
import { changesChannel, documentWriter, DraftConflict, localChanges, openStudio, readDocument, saveSelectedSize } from "./document-store";
import { loadDrafts, newDrafts, sizes, type Pixels, type Size } from "./pixel-data";
import { eraseVisiblePixels, updateLayers, type LayerAction } from "./layers";

export type WorldDraft = { mint: string; pixels: Record<Size, Pixels> };

type Drafts = Record<Size, DocumentHistory>;
type StorageState = "preparing" | "saving" | "saved" | "unavailable";

function fromLegacy(legacy: Record<Size, Pixels>, scope = ""): Drafts {
  return Object.fromEntries(sizes.map((size) =>
    [size, openHistory(makeDocument(size, legacy[size], scope))])) as Drafts;
}

export function useStudioDrafts(gesture: { readonly current: unknown }, world?: WorldDraft) {
  const scope = world?.mint ?? "";
  const [seed] = useState(() => world?.pixels);
  const [drafts, setDrafts] = useState(() => fromLegacy(seed ?? newDrafts(), scope));
  const [size, setSize] = useState<Size>(16);
  const [ready, setReady] = useState(false);
  const [storageState, setStorageState] = useState<StorageState>("preparing");
  const [storageNotice, setStorageNotice] = useState("");
  const current = useRef(drafts);
  const writable = useRef(false);
  const mounted = useRef(false);
  const writer = useRef<ReturnType<typeof documentWriter> | null>(null);
  const inFlight = useRef(new Map<Size, number>());
  const failed = useRef(new Set<Size>());

  useEffect(() => {
    let disposed = false;
    mounted.current = true;
    let channel: BroadcastChannel | undefined;

    function refresh(value: unknown) {
      const dimension = value as Size;
      if (!sizes.includes(dimension) || !writable.current || gesture.current ||
          failed.current.has(dimension) || inFlight.current.has(dimension)) return;
      void readDocument(dimension, scope).then((doc) => {
        if (disposed || gesture.current || failed.current.has(dimension) ||
          inFlight.current.has(dimension) || doc.revision <= current.current[dimension].current.revision) return;
        current.current = { ...current.current, [dimension]: openHistory(doc) };
        setDrafts(current.current);
      }).catch(() => {
        if (!disposed) setStorageNotice("Could not refresh the saved draft.");
      });
    }

    function onSaved(value: unknown) {
      if (!scope) refresh(value);
      else if (value && typeof value === "object" && "scope" in value && value.scope === scope && "size" in value) {
        refresh(value.size);
      }
    }
    const onLocal = (event: Event) => onSaved((event as CustomEvent).detail);
    const onFocus = () => sizes.forEach(refresh);
    localChanges.addEventListener("saved", onLocal);
    window.addEventListener("focus", onFocus);
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(changesChannel);
        channel.onmessage = (event) => onSaved(event.data);
      }
    } catch { /* Focus refresh still works without BroadcastChannel. */ }

    void openStudio(scope, seed).then((session) => {
      if (disposed) return;
      current.current = Object.fromEntries(sizes.map((dimension) =>
        [dimension, openHistory(session.documents[dimension])])) as Drafts;
      setDrafts(current.current);
      setSize(session.size);
      writer.current = documentWriter(scope);
      writable.current = true;
      setStorageState("saved");
      setReady(true);
    }).catch(() => {
      if (disposed) return;
      if (!scope) try {
        const legacy = loadDrafts(localStorage);
        current.current = fromLegacy(legacy.drafts);
        setDrafts(current.current);
        setSize(legacy.size);
      } catch { /* Starter art remains available for this session. */ }
      setStorageState("unavailable");
      setStorageNotice("Local storage is unavailable. Export the image to keep your changes.");
      setReady(true);
    });

    return () => {
      disposed = true;
      mounted.current = false;
      channel?.close();
      localChanges.removeEventListener("saved", onLocal);
      window.removeEventListener("focus", onFocus);
    };
  }, [gesture, scope, seed]);

  function changeSize(dimension: Size) {
    setSize(dimension);
    if (!writable.current) return;
    void saveSelectedSize(dimension, scope).catch(() => {
      if (mounted.current) setStorageNotice("Could not save the selected canvas size.");
    });
  }

  function change(dimension: Size, operation: (draft: DocumentHistory) => DocumentHistory, expectedRevision?: number) {
    if (!mounted.current) return false;
    const previous = current.current[dimension];
    if (expectedRevision !== undefined && previous.current.revision !== expectedRevision) return false;
    const next = operation(previous);
    if (next === previous) return true;
    current.current = { ...current.current, [dimension]: next };
    setDrafts(current.current);
    if (!writer.current || failed.current.has(dimension)) return true;

    inFlight.current.set(dimension, (inFlight.current.get(dimension) ?? 0) + 1);
    if (!failed.current.size) setStorageState("saving");

    void writer.current(next.current, previous.current.revision).catch((error: unknown) => {
      failed.current.add(dimension);
      if (!mounted.current) return;
      setStorageState("unavailable");
      setStorageNotice(error instanceof DraftConflict
        ? "Another tab saved this canvas. Your changes are unsaved. Export them before reloading."
        : "Could not save this canvas. Export your changes before reloading.");
    }).finally(() => {
      const count = (inFlight.current.get(dimension) ?? 1) - 1;
      if (count) inFlight.current.set(dimension, count);
      else inFlight.current.delete(dimension);
      if (mounted.current && !failed.current.size && !inFlight.current.size) setStorageState("saved");
    });
    return true;
  }

  return {
    size, ready, storageState, storageNotice,
    draft: drafts[size],
    changeSize,
    commit: (pixels: Pixels, dimension = size, expectedRevision?: number) =>
      change(dimension, (draft) => commitPixels(draft, pixels), expectedRevision),
    eraseVisible: (mask: Pixels | undefined, dimension: Size, expectedRevision: number) =>
      change(dimension, (draft) => {
        const next = eraseVisiblePixels(draft.current, mask);
        return next ? commitContent(draft, next) : draft;
      }, expectedRevision),
    applyLayer: (action: LayerAction) => {
      if (gesture.current) return;
      change(size, (draft) => {
        const next = updateLayers(draft.current, action);
        return next ? commitContent(draft, next) : draft;
      });
    },
    undo: () => { if (!gesture.current) change(size, undoDocument); },
    redo: () => { if (!gesture.current) change(size, redoDocument); },
  };
}
