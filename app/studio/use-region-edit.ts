import { useState, type RefObject } from "react";
import type { Pixels, Point, Size } from "./pixel-data";
import { contains, copyRegion, deleteRegion, place, placeBlock, regionBetween, type PixelBlock, type Region } from "./selection";

import { transformRegion, type Transform } from "./transform";

type OwnedRegion = { owner: string; region: Region };
type Placement = OwnedRegion & { block: PixelBlock; revision: number };
export type RegionDrag = {
  id: number; owner: string; revision: number; start: Point; original?: Region; block?: PixelBlock; paste: boolean;
};

export function useRegionEdit({ owner, size, revision, pixels, visible, gesture, commit }: {
  owner: string; size: Size; revision: number; pixels: Pixels; visible: boolean;
  gesture: RefObject<RegionDrag | null>;
  commit: (pixels: Pixels, size: Size, revision: number) => boolean;
}) {
  const [selected, setSelection] = useState<OwnedRegion | null>(null);
  const [clipboard, setClipboard] = useState<PixelBlock | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [activeDrag, setActiveDrag] = useState<RegionDrag | null>(null);
  const [temporary, setTemporary] = useState<OwnedRegion | null>(null);

  const [previousOwner, setPreviousOwner] = useState(owner);
  if (previousOwner !== owner) {
    setPreviousOwner(owner);
    setSelection(null);
    setPlacement(null);
    setTemporary(null);
    setActiveDrag(null);
  }

  const selection = selected?.owner === owner ? selected.region : undefined;
  const pending = placement?.owner === owner && placement.revision === revision && visible ? placement : undefined;
  const drag = activeDrag?.owner === owner && activeDrag.revision === revision ? activeDrag : null;
  const target = temporary?.owner === owner && drag ? temporary.region : undefined;
  const region = target ?? pending?.region ?? selection;
  const preview = target && drag?.block && !drag.paste && drag.original
    ? placeBlock(pixels, size, drag.block, target, drag.original)
    : pending ? placeBlock(pixels, size, pending.block, target ?? pending.region) : undefined;

  function destination(active: RegionDrag, cell: Point) {
    return active.original ? place(size, active.original, {
      x: active.original.x + cell.x - active.start.x,
      y: active.original.y + cell.y - active.start.y,
    }) : regionBetween(active.start, cell);
  }

  function begin(id: number, cell: Point, move: boolean) {
    if (gesture.current) return false;
    const original = move || pending ? pending?.region ?? selection : undefined;
    if ((move || pending) && (!visible || !original || !contains(original, cell))) return false;
    const nextDrag: RegionDrag = {
      id, owner, revision, start: cell, original,
      block: original ? pending?.block ?? copyRegion(pixels, size, original) : undefined, paste: !!pending,
    };
    gesture.current = nextDrag;
    setActiveDrag(nextDrag);
    setTemporary({ owner, region: original ?? regionBetween(cell, cell) });
    return true;
  }

  function update(id: number, cell: Point) {
    const active = gesture.current;
    if (!active || active.id !== id) return;
    const next = destination(active, cell);
    setTemporary((old) => old?.owner === owner && old.region.x === next.x && old.region.y === next.y &&
      old.region.width === next.width && old.region.height === next.height ? old : { owner, region: next });
  }

  function finish(id: number, cell: Point, confirmed: boolean) {
    const active = gesture.current;
    if (!active || active.id !== id) return;
    gesture.current = null;
    setActiveDrag(null);
    setTemporary(null);
    if (!confirmed || active.owner !== owner || active.revision !== revision) return;
    const next = destination(active, cell);
    if (active.paste && pending) setPlacement({ ...pending, region: next });
    else if (!active.original || (visible && active.block &&
      commit(placeBlock(pixels, size, active.block, next, active.original), size, active.revision))) {
      setSelection({ owner, region: next });
    }
  }

  function copy(cut: boolean) {
    if (!selection || pending || gesture.current || !visible) return;
    setClipboard(copyRegion(pixels, size, selection));
    if (cut) remove();
  }

  function remove() {
    if (selection && visible && !pending && !gesture.current) {
      commit(deleteRegion(pixels, size, selection), size, revision);
    }
  }

  function paste() {
    if (!canPaste || !clipboard || pending || gesture.current) return;
    setPlacement({ owner, revision, block: clipboard, region: place(size, clipboard, selection ?? { x: 0, y: 0 }) });
  }

  function confirmPaste() {
    if (!pending || gesture.current) return;
    if (commit(placeBlock(pixels, size, pending.block, pending.region), size, pending.revision)) {
      setSelection({ owner, region: pending.region });
    }
    setPlacement(null);
  }

  function cancel() {
    if (gesture.current) {
      gesture.current = null;
      setActiveDrag(null);
      setTemporary(null);
      if (pending) setPlacement(null);
      return true;
    }
    if (pending) {
      setPlacement(null);
      return true;
    }
    return false;
  }

  function transform(operation: Transform) {
    if (!visible || pending || gesture.current) return;
    const result = transformRegion(pixels, size, selection ?? { x: 0, y: 0, width: size, height: size }, operation);
    if (!result.ok) return result.reason;
    if (!commit(result.pixels, size, revision)) return "The draft changed. Try the transform again.";
    if (selection) setSelection({ owner, region: result.destination });
    return "Transform applied.";
  }

  function selectAll() {
    if (!visible || pending || gesture.current) return;
    setSelection({ owner, region: { x: 0, y: 0, width: size, height: size } });
  }

  function reset() {
    gesture.current = null;
    setActiveDrag(null);
    setTemporary(null);
    setPlacement(null);
    setSelection(null);
  }

  const canPaste = visible && !!clipboard && clipboard.width <= size && clipboard.height <= size;
  return { region, selection, pending, preview, dragging: !!drag, canPaste, begin, update, finish,
    copy, remove, paste, confirmPaste, cancel, reset, selectAll, transform };
}
