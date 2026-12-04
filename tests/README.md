# Studio regression tests on Windows

Run both terminals from the project root with Node.js and npm available on PATH. The commands below use Microsoft Edge and a separate loopback port for the production test server.

In the first PowerShell terminal, build and start the server:

```powershell
npm.cmd run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm.cmd run start -- --hostname 127.0.0.1 --port 3107
```

Once the server is ready, run the suite in the second PowerShell terminal:

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:3107'
$env:PLAYWRIGHT_CHANNEL = 'msedge'
npm.cmd run test:regression
```

Stop the server with Ctrl+C in the first terminal when the suite finishes. Setting `PLAYWRIGHT_BASE_URL` lets that terminal manage the server lifecycle. In the managed Windows environment, Playwright's automatic server shutdown calls `taskkill /T /F`, which returned an access-denied error when tested on a temporary child process. The external server workflow completed with a normal test exit.

## Studio Pro V0.3.5

The Studio Pro editor supports 16, 32, 64 and 128 pixel canvases, up to 12 layers, a live composite preview, mirror drawing, shapes, selection, move, an internal clipboard and lossless flips/rotations. The homepage editor opens the same local drafts with its simpler toolset. Both support drawing and PNG download without an account.

### Keyboard shortcuts

Focus the canvas or another control inside Studio Pro. Text fields, editable text and native select controls retain their own keyboard behavior.

| Action | Shortcut |
| --- | --- |
| Pencil, Eraser, Fill | B, E, G |
| Line, Rectangle, Circle | L, R, C |
| Selection, Move, Pan | M, V, H |
| Undo, Redo | Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y |
| Copy, Cut, Paste | Ctrl/Cmd+C, Ctrl/Cmd+X, Ctrl/Cmd+V |
| Select all, Deselect | Ctrl/Cmd+A, Ctrl/Cmd+D |
| Delete selection, Cancel | Delete, Escape |
| Zoom in/out, brush size | +/−, [/] |
| Canvas cursor, draw or confirm | Arrow keys, Space or Enter |

Studio-specific shortcuts are scoped to the editor. Locked or unavailable actions leave browser defaults available. Escape cancels the current edit first, then closes the shortcut help and returns focus to its summary. Touch controls provide alternatives to keyboard shortcuts.

### Draft protection

Drafts are stored per canvas size in IndexedDB on the current browser and origin. Migration preserves legacy V1/V2 backups. Revision checks prevent a stale tab from overwriting a newer saved draft. A failed or conflicting write displays an unsaved message. Export the current image before reloading if storage is unavailable. The 40-entry Undo/Redo session history resets on reload. PNG export contains the visible committed composite; unconfirmed shape, move and paste previews remain temporary.

### Performance and QA

The composition benchmark runs deterministic opaque, mixed-alpha and translucent 12-layer fixtures at all four sizes in Edge. It uses 30 warm-up calls and 31 timed batches. Record median and p95 per call for composition and composition plus painting. JS heap samples describe the test page at the sampling point and can vary with garbage collection. The separate Playwright layer test also measures the 128×128 translucent composite and the heap delta while adding layers.

The controlled V0.3.5 comparison at 128×128 and 12 layers measured the following milliseconds per call.

| Fixture | Composition median/p95 before → after | Composition + Canvas 2D paint median/p95 before → after |
| --- | --- | --- |
| Opaque | 0.400/0.533 → 0.067/0.150 | 0.433/0.533 → 0.117/0.200 |
| Mixed | 0.433/0.500 → 0.317/0.367 | 0.483/0.550 → 0.367/0.433 |
| Translucent | 1.750/1.933 → 1.600/1.783 | 1.750/1.850 → 1.650/1.733 |

The fast path copies a fully opaque top pixel directly. Other pixels retain the existing source-over compositing calculation. The benchmark measures the composition and Canvas 2D path in isolation from React, pointer input and IndexedDB.

### Verification limits

The full regression suite ran in Microsoft Edge and Google Chrome. Playwright's bundled Chromium, Firefox and WebKit were unavailable and were not tested. Mobile and tablet checks used Edge touch emulation. Physical phone and tablet testing remains open. The benchmark did not include a long-running memory-leak soak or separate performance timings for each tool.

Open `Keyboard shortcuts` to verify focus and Escape. On a physical phone and tablet, draw and cancel a stroke, pan a zoomed canvas, select/move/paste/rotate with touch, check portrait and landscape, then reload and download a PNG.

### V0.3.5 changelog

- Added scoped Studio Pro shortcuts, Select All, a shortcut guide and contextual tooltips.
- Added touch panning, larger mobile targets and cancellation of interrupted Pro strokes.
- Made draft save state available as live text and added an opaque-pixel composition fast path.
- Added regression coverage for keyboard focus, cancellation, touch pan, rapid save and unavailable IndexedDB.
