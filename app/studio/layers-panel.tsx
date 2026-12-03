import { useState } from "react";
import type { StudioDocument } from "./document";
import { layerLimit, type LayerAction } from "./layers";

export function LayersPanel({ doc, disabled, apply }: {
  doc: StudioDocument; disabled: boolean; apply: (action: LayerAction) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState("");
  const active = doc.layers.find((layer) => layer.id === doc.activeLayerId)!;
  const change = (type: "delete" | "visibility" | "move", direction: -1 | 1 = 1) => {
    apply(type === "move" ? { type, id: active.id, direction } : { type, id: active.id });
  };

  return (
    <section className="layer-panel" aria-label="Layers">
      <div className="layer-heading"><h3>Layers</h3><span>{doc.layers.length}/{layerLimit}</span></div>
      <div className="layer-list" aria-label="Layer order, top to bottom">
        {[...doc.layers].reverse().map((layer) => (
          <button type="button" key={layer.id} disabled={disabled}
            aria-label={`Select layer ${layer.name}`} aria-pressed={layer.id === active.id}
            onClick={() => { setRenaming(null); apply({ type: "select", id: layer.id }); }}>
            <span>{layer.name}</span>{!layer.visible && <small>Hidden</small>}
          </button>
        ))}
      </div>
      <div className="layer-actions">
        <button type="button" disabled={disabled || doc.layers.length >= layerLimit}
          onClick={() => { setRenaming(null); apply({ type: "add", id: crypto.randomUUID() }); }}>Add Layer</button>
        <button type="button" disabled={disabled} onClick={() => { setName(active.name); setRenaming(active.id); }}>Rename</button>
        <button type="button" disabled={disabled} onClick={() => change("visibility")}>{active.visible ? "Hide Layer" : "Show Layer"}</button>
        <button type="button" disabled={disabled || doc.layers.length < 2} onClick={() => { setRenaming(null); change("delete"); }}>Delete Layer</button>
        <button type="button" disabled={disabled || active.order === doc.layers.length - 1} onClick={() => change("move", 1)}>Move Up</button>
        <button type="button" disabled={disabled || active.order === 0} onClick={() => change("move", -1)}>Move Down</button>
      </div>
      {renaming === active.id && <form className="layer-rename" onSubmit={(event) => {
        event.preventDefault();
        apply({ type: "rename", id: active.id, name });
        setRenaming(null);
      }}>
        <input aria-label="Layer name" maxLength={48} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={disabled || !name.trim()}>Save</button>
        <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
      </form>}
    </section>
  );
}
