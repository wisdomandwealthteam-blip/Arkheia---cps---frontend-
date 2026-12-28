# Wisdom & Forever: Ridge Builder — `studio-v2`

A clean, modular rebuild of the Ridge Builder set in a sunlit Pacific Northwest cliffside valley: a waterfall feeding a winding creek, a timber cabin with a single **Lights On/Off** switch, golden snap-preview builds, a tactile bottom action bar, a freeform build palette, live companion reactions, and a calm, readable HUD for Wisdom, Forever, Cat, and Owl. The valley now has its own modular atmosphere layer — golden-hour sunbeams, soft valley mist, layered mossy cliff ridges, shimmering water, and swaying yellow wildflowers — plus a real drop-in asset manifest and iPad touch/full-screen polish.

`studio-v2/` is an isolated Vite + Three.js project. It does not import from the legacy root app, does not touch the legacy 719 KB `public/studio/index.html` monolith, and does not modify `render.yaml`. The previous state of the repository is preserved by the `archive-v1` tag.

## Run it

Requires Node 20.19+ (or 22.12+) for Vite 8.

```bash
cd studio-v2
npm install
npm run dev       # http://localhost:5174
npm run build     # static bundle in studio-v2/dist
npm run preview   # http://localhost:4174
```

`vite.config.js` uses `base: './'`, so `dist/` can be hosted at any static sub-path. Deploying it is a separate static site; the root `render.yaml` is intentionally left as-is.

## What you can do

- **Look around:** drag with one finger (or the mouse) to orbit; use a two-finger drag or pinch on tablet to orbit/zoom without accidentally placing a piece. Scroll or pinch to zoom. Tap the golden glow or press **Place** to snap the next piece into place.
- **Tactile bottom action bar** — icon + short label, all targets at least 48px:
  - **Place** — drops the glowing golden preview piece with a soft settle bounce, a subtle dust puff, and a gentle wooden/stone snap sound.
  - **Rotate** — turns the preview or selected piece smoothly in 45° steps.
  - **Lift / Lower** — raises or lowers the preview or selected piece in gentle 0.25 m steps to shape steps and ridges.
  - **Undo / Remove** — instantly reverses the last placement; when a placed piece is selected, the same button reads **Remove** and clears that piece.
  - **Lights On / Off** — a dedicated glowing switch for the cabin windows and every placed lantern. State persists between visits.
- **Build together (13 guided pieces total):**
  - **Steps** — 5 warm stone landings climbing from the creek meadow to the cabin porch.
  - **Bridge** — 4 timber modules spanning the creek.
  - **Lanterns** — 4 trail lanterns that glow whenever **Lights** are on.
- **Free build palette (minimal drawer):** open the **Free** tab to choose **Stone Steps**, **Timber Bridge**, **Pine Tree**, **Wildflowers**, **Moss Boulder**, or **Garden Lantern**. In free mode, tap the ridge to move the golden glow (or use the current glow), rotate/lift/lower it, then press **Place**. After each placement the glow steps aside so the new piece is revealed and a row can be laid with repeated Place presses. Garden lanterns join the Lights On/Off glow set.
- **Auto-save:** her layout — guided progress, freeform pieces, preview rotation, mode, and glow position — is saved automatically to `localStorage` under `ridge-builder-layout-v1` and restored on reload. Lights use `ridge-builder-lights-v2`; sensory settings use `ridge-builder-sensory-v2`.
- **Live companion reactions:** every **Place** makes Forever dash briefly toward the new piece and pop a short line (“We made a new trail!”, “That looks awesome!”, “Ooh, it fits right in!”, “I love building with you!”). Tapping the Cat or Owl triggers a gentle head-turn and blink plus a short visual clue bubble about what to try next. Placed pieces can also be tapped to select them for Rotate / Lift / Lower / Remove.
- **Dialogue:** Wisdom leads, Forever invites (“Come on! Let's build something!”), Cat and Owl drop clues. Every line has a visible caption; **Next** advances and **Done** completes the line. There is no timer and no fail state.
- **Calm Mode:** softens motion, light, sound, and dust in one switch; **Controls** also holds Sound On/Off, Volume, Voice On/Off (speech synthesis with captions always visible), and Lighting mood (**Golden Hour**, **Soft Overcast**, **Cozy Dusk**). Switching moods smoothly blends sky, fog, sunlight, clouds, water, mist, sunbeams, and cabin/lantern glow over 1.8 seconds; with `prefers-reduced-motion` the change snaps immediately.
- **Atmosphere and environment:** golden-hour sunbeams, low drifting valley mist, layered mossy cliff ridges, gentle creek/waterfall shimmer, and yellow wildflowers that sway across the path. Ambient creek duck and frog meshes keep the water lively. Every atmospheric element is procedural until an optional GLB/HDR is dropped in.
- **Instant Reset:** the dock-header Reset button clears the whole ridge with no confirmation dialog or penalty.
- **iPad & tablet polish:** `index.html` uses `viewport-fit=cover` plus web-app meta tags, and `src/ui.css` uses `100dvh` with safe-area insets so the bottom tactile bar stays clear of the iPad home indicator. Buttons use `touch-action: manipulation` for reliable single taps; two-finger gestures are reserved for orbit/zoom. Web Audio is unlocked on the first tap/keypress even when Sound starts off, so iPad Safari can play ambience and snaps when Sound is switched on.

## Module map

Future edits are designed to stay in one file.

| File | Responsibility |
| --- | --- |
| `index.html` | HUD markup: top Calm/Controls, bottom action bar, 4 blueprint tabs, header Reset, freeform palette drawer, reaction bubble, fallback. |
| `src/main.js` | Boot, dialogue queue, builder/HUD event wiring, canvas tap priority (Cat/Owl clue → ghost place → select piece → move free glow), multi-touch tap guard, single `requestAnimationFrame` loop. |
| `src/scene.js` | Three.js renderer, terrain heightfield, waterfall/creek meshes, forest, cabin shell and light rig, bloom, resize, picking, and the scene API. Delegates sky, atmosphere, moods, water animation, and environment asset swaps to `src/environment.js`; kept intentionally lean. |
| `src/environment.js` | Modular atmosphere: procedural sky dome, golden-hour sunbeam cards, soft valley mist/depth fog, layered mossy cliff ridges, instanced swaying yellow wildflowers, shimmering water points, procedural duck/frog fallbacks, and optional `valley_cliffs.glb` / `ridge_cabin.glb` / `pnw-sky.hdr` loading. Owns the `golden-hour` / `soft-overcast` / `cozy-dusk` palettes and smooth (or reduced-motion snap) transitions. |
| `src/characters.js` | Procedural Wisdom, Forever, Cat, and Owl; state machines (`idle`, `follow`, `speak`, `clue`, `celebrate`), blink/head-turn, Cat/Owl tap picking, Forever dash-to-piece reactions, optional GLB swap. |
| `src/builder.js` | Guided + freeform placement, golden ghost preview, rotate/lift/lower, selection, instant undo/remove/reset, settle bounce, dust hook, pooled lantern lights, auto-save/restore. |
| `src/pieces.js` | Shared materials, piece definitions, procedural models for all guided/freeform pieces, hit volumes, glow/ghost helpers, optional GLB templates. |
| `src/hud-actions.js` | Action bar and tab/palette state sync, drawer open/close/navigation, contextual clue bubble selection, Forever reaction lines, bubble positioning above speakers. |
| `src/layout-store.js` | Safe `localStorage` load/save/clear for the saved layout. |
| `src/fx.js` | Small pooled dust-puff sprite system for placements (reduced in Calm Mode, skipped with reduced motion). |
| `src/dialogue.json` | Single source of truth for every speaker, line, caption, dialogue sequence, Forever place reactions, and Cat/Owl clues by context. |
| `src/sensory.js` | Persisted Sound, Volume, Voice, Calm Mode, lighting mood (`golden-hour` / `soft-overcast` / `cozy-dusk`, with legacy `sunlit` / `golden` / `dusk` migration), first-tap Web Audio unlock, ambience/chimes/placement snaps, speech synthesis, `prefers-reduced-motion`. |
| `src/assets.js` | Manifest-driven `ASSET_SLOTS` plus non-throwing optional GLB/HDR loaders that try each slot's canonical path, then its legacy alias. |
| `src/ui.css` | `100dvh` full-bleed viewport with safe-area insets, `touch-action: manipulation` buttons, calm corner controls, tactile action bar, palette drawer, reaction bubble, ≥48px touch targets, responsive layout, reduced-motion rules. |
| `assets/manifest.json` | Single source of truth for drop-in 3D asset slots (paths, optional flags, fallbacks, legacy aliases). |
| `public/assets/**` | Drop-in asset slots (currently placeholders only; the app runs fully procedural). |

## Design rules

- **Zero timers:** no `setTimeout` or `setInterval`. Motion is driven by `requestAnimationFrame` elapsed time, Web Audio parameter automation, and CSS transitions.
- **Zero fail states:** nothing can be lost, broken, or timed out. Undo and Reset are instant.
- **Spectrum-safe:** no flashing, strobing, or rapid flicker. Animation is slow and low-contrast; bloom is subtle; Calm Mode and `prefers-reduced-motion` reduce motion further and make the golden preview marker static.
- **Readable and reachable:** captions always visible, dialogue is `aria-live`, controls have text labels, focus styles are visible, and all interactive targets are at least 48px tall. A skip link jumps to the build dock. If WebGL is unavailable, a calm fallback card appears while the HUD and dialogue keep working.
- **Graceful assets:** every asset slot is optional. Missing or invalid files are ignored and the procedural scene remains.
- **Light pooling:** placed lanterns share a fixed pool of four point lights (repositioned to the nearest/first lantern records) instead of adding one light per piece, so repeated placement does not trigger shader recompiles; every lantern still carries an emissive glow and dims with Lights Off.
- **Local-first:** the layout saves on every change and restores safely; corrupted or unavailable storage is ignored without interrupting play.

## Asset-drop checklist

Drop files into `studio-v2/public/` using the **exact** paths below. They are served at `/assets/...` and picked up on reload with no code changes. File names are case-sensitive. `assets/manifest.json` is the single source of truth for every slot, and `src/assets.js` resolves each slot from it. All slots are optional: a missing or invalid file returns `null` and the procedural fallback stays visible, so the valley keeps running smoothly on tablet/iPad browsers. `studio-v2/public/assets/**/.gitkeep` keeps the empty folders in Git.

The required drop-in slots are `wisdom.glb`, `forever.glb`, `cat.glb`, `owl.glb`, `duck.glb`, `frog.glb`, `valley_cliffs.glb`, `timber_bridge.glb`, and `ridge_cabin.glb`. The manifest also keeps the existing optional build/HDR slots (`cliffside-step.glb`, `lantern-post.glb`, `pnw-sky.hdr`). Canonical filenames use underscores where noted; the previous hyphenated filenames remain supported as `legacyPath` aliases in the manifest.

### Characters — rigged `.glb`

- [ ] `public/assets/models/characters/wisdom.glb` — older sister, warm richer skin tone, green jacket, rust backpack, leading/building.
- [ ] `public/assets/models/characters/forever.glb` — little sister, warm richer skin tone, curly hair, yellow jacket, invites and follows.
- [ ] `public/assets/models/characters/cat.glb` — orange tabby clue animal.
- [ ] `public/assets/models/characters/owl.glb` — barred brown/cream owl clue animal on the perch.
- [ ] `public/assets/models/characters/duck.glb` — optional ambient creek duck (procedural duck fallback lives in `src/environment.js`).
- [ ] `public/assets/models/characters/frog.glb` — optional ambient creek-bank frog (procedural frog fallback lives in `src/environment.js`).

### Build pieces — `.glb`

- [ ] `public/assets/models/build/cliffside-step.glb` — one stone landing, cloned for all 5 step slots.
- [ ] `public/assets/models/build/timber_bridge.glb` — one 1.4 m bridge module, cloned for all 4 bridge slots. Legacy alias: `timber-bridge-piece.glb` is tried automatically if the canonical file is absent.
- [ ] `public/assets/models/build/lantern-post.glb` — one lantern post, cloned for all 4 lantern slots.

### Environment — HDR + `.glb`

- [ ] `public/assets/env/pnw-sky.hdr` — equirectangular PNW sky for PBR reflections.
- [ ] `public/assets/models/environment/valley_cliffs.glb` — far ridge, cloud banks, and layered mossy cliff ridges (replaces the procedural backdrop and procedural cliff ridges). Legacy alias: `ridge-backdrop.glb`.
- [ ] `public/assets/models/environment/ridge_cabin.glb` — cabin shell (replaces the procedural shell, keeps the light rig). Legacy alias: `cabin.glb`.

### Character GLB contract

- **Format:** binary `.glb`, Y-up, real-world meters, **+Z forward**, feet at or near local origin, embedded materials/textures.
- **Auto-fit:** the loader scales each model to its target height, centers it in X/Z, and puts its feet at `y = 0`. Clean origins still help animations and head turns look right.
- **Target heights:** Wisdom **2.35 m**, Forever **1.72 m**, Cat **0.84 m**, Owl **0.95 m**, Duck **0.52 m**, Frog **0.32 m**.
- **Animation:** export clips **in place** (no root translation) and loopable. Clip names are matched by regex, in this order:

| State | Clip name patterns | Fallback |
| --- | --- | --- |
| `idle` | `idle`, `breath`, `stand` | first clip in file |
| `follow` | `walk`, `run`, `follow`, `move` | `idle` |
| `speak` | `talk`, `speak`, `wave`, `greet` | `idle` |
| `clue` | `clue`, `point`, `signal`, `notice`, `alert` | `speak` |
| `celebrate` | `celebrat`, `cheer`, `jump`, `happy`, `dance`, `victory` | `speak` |

- **Logic stays in code:** the GLB replaces only the visual. State transitions, blink timing, head turns, path following, and clue triggers remain in `src/characters.js`.
- **Performance:** aim for ≤ 25k triangles per character, one armature, and a single skinned mesh where practical.

### Build piece GLB contract

Build `.glb` files are loaded as templates and cloned for both the placed piece and its golden ghost preview. Unlike characters, **they are used at authored scale** (no automatic resizing), so follow these dimensions and pivots. The freeform palette reuses the step and bridge slots for **Stone Steps** and **Timber Bridge**; **Pine Tree**, **Wildflowers**, **Moss Boulder**, and **Garden Lantern** are currently procedural-only pieces with no GLB slot required.

| Slot | Size and pivot contract |
| --- | --- |
| `cliffside-step.glb` | Origin at the **center of the slab's top surface** (`y = 0` is the walking surface), local **+Z uphill**. Nominal slab **2.18 m wide (X) × 1.38 m deep (Z) × 0.28 m thick**, with supporting stones below down to about `y = -0.9`. Used by guided **Steps** and freeform **Stone Steps**. Five guided pieces are placed at ~0.5 m vertical rises, so a skirt/support below the slab avoids floating edges. |
| `timber_bridge.glb` | Origin at **deck center**, deck top at `y = 0`. Module spans **1.4 m along X**, width **2.12 m along Z**, rail top near **y = 1.04**, stone pier down to about `y = -1.06`. Used by guided **Bridge** and freeform **Timber Bridge**. Four guided modules tile end-to-end at a 1.4 m pitch; keep rails inside `Z ±1.05` so neighbors meet cleanly. Legacy alias: `timber-bridge-piece.glb`. |
| `lantern-post.glb` | Origin at **ground level, base center** (`y = 0`), overall height about **2.35 m**, with the hanging light near **x = +0.28, y = 1.8**. Name emissive materials `glow`, `glass`, `lantern`, `flame`, or `lamp` (any material with noticeable emissive color also qualifies). Those materials dim with **Lights Off**. Placed lanterns share the scene's pooled warm point lights (no per-piece light is added); the pool follows the lantern glow positions and dims with Lights Off. |

The golden ghost preview automatically replaces materials with translucent gold, adds edge lines, and ignores shadows. Placed pieces automatically cast and receive shadows.

### Environment contract

**`pnw-sky.hdr`**

- Equirectangular Radiance `.hdr`, 2:1 aspect, 1K–4K recommended.
- Used as `scene.environment` for PBR reflections and image-based lighting; it does **not** replace the gradient sky dome. Reflection strength follows the active lighting mood.
- A clear sunlit sky with soft clouds and no visible ground works best.

**`valley_cliffs.glb`**

- Authored in **world coordinates**, Y-up, real-world meters; placed at the scene origin with no auto-scale.
- Replaces the procedural far peaks, cloud banks, and layered mossy cliff ridges when present. Place distant ridgelines around `z = -55 … -100`, spanning roughly `x = -50 … +45`, with bases near `y = 0 … 5` and crests around `y = 15 … 24` so they sit behind the valley without hiding the waterfall or sky.
- Static geometry, no collision. Keep it low-draw-call (merged meshes, one or two materials); clouds can be baked into the model. Legacy alias: `ridge-backdrop.glb`.

**`ridge_cabin.glb`**

- Added inside the existing cabin group at world anchor `(10.4, 6.45, -8.3)` with a `0.17 rad` Y rotation. Author in local Y-up meters: **base at `y = 0`**, **front porch facing +Z**, footprint about **7.0 m wide × 5.2 m deep**, roof ridge about **5.2 m**.
- Replaces only the procedural shell. The existing glow point lights stay active and are re-parented beside your model, so place windows near the original openings (front wall around `z ≈ +2`, side windows near `x ≈ ±2.3`) or adjust their positions in `buildCabin()` in `src/scene.js`.
- Materials matching `/glow|window|lantern|lamp/i` by material or node name — or any material with a noticeable emissive color — become the **Lights On/Off** glow set. Base emissive intensity is preserved as the “On” value; “Off” drops it to `0.025`. If one material covers several windows, they dim together, so give glass its own material when windows should be controlled separately.
- Legacy alias: `cabin.glb`.

### PBR environment pack notes

If you commission or assemble a fuller PBR pack, embed textures inside the `.glb` files (PNG/JPEG via `GLTFLoader`; KTX2 would require extra loader wiring in `src/assets.js`). Keep base color in sRGB and normal/roughness/metalness/AO maps linear. A coherent pack would include cedar bark, moss, wet stone, river cobble, timber planks, and weathered cabin shakes, plus a matching PNW HDR. Keep the palette sunlit and low-saturation so the golden preview, warm windows, and HUD stay dominant. Check every drop-in with `npm run build` and a quick look at **Golden Hour**, **Soft Overcast**, and **Cozy Dusk** moods, with Lights On and Off.

## Optional: Unreal Engine 5 / Pixel Streaming for PS5-tier cliffs

`studio-v2` deliberately stays a lightweight, static WebGL app that runs anywhere. If the next visual target is native-console-quality cliffs, foliage, water, and lighting, the practical path is a hybrid:

1. **Build the hero environment in Unreal Engine 5** using Lumen for global illumination, Nanite landscape/cliff meshes, Niagara waterfalls and mist, volumetric fog, and a cinematic PNW lighting setup. Keep the same landmarks and world anchors (waterfall left, pool and creek center, cabin on the right plateau, steps climbing to the porch, bridge across the creek, four lantern sites).
2. **Stream it with Pixel Streaming 2** (UE 5.3+). Run a packaged UE build on GPU workers behind the Pixel Streaming signaling server, with WebRTC/TURN for varied networks. Budget one GPU session per concurrent player and plan autoscaling/cost accordingly.
3. **Keep the HUD in HTML.** Layer the existing `index.html` / `src/ui.css` HUD over the streamed `<video>` element so captions, dialogue, Calm Mode, Volume, Voice, mood, and 48px touch targets remain accessible DOM controls. Forward pointer/touch events to the stream and mirror UI state (Lights, mood, placed pieces, dialogue triggers) to UE via its Pixel Streaming message channel or a small WebSocket bridge.
4. **Preserve the fallback.** Keep `studio-v2` as the default/static experience and automatically fall back to it if the stream cannot connect, so there is still no fail state. The build logic in `src/builder.js` and dialogue in `src/dialogue.json` can be reused as the source of truth for what the streamed scene should show.

This path adds GPU infrastructure and is not part of the static `studio-v2/` bundle; it is documented here as the upgrade route once the WebGL valley has served its purpose as the fast, accessible baseline.

## Verification notes

- `npm run build` passes; Vite reports only its standard chunk-size advisory for Three.js.
- Headless Chromium interaction checks cover initial load, the full 13-piece guided build, preview Rotate/Lift, freeform palette open/close (button, Escape, outside click), all 6 freeform pieces, placed-piece selection with Rotate/Lift/Lower/Remove, Undo, Lights On/Off, localStorage reload persistence, Reset, and Forever reaction bubbles (62/62 checks).
- Accessibility and responsive checks cover desktop 1440×900 plus mobile 390×844 (and 360/375/414 width spot checks), no horizontal overflow, ≥48px targets everywhere, bubble clamped inside the viewport above the HUD, reduced-motion behavior, Cat/Owl clue taps, and the WebGL fallback keeping calm controls/dialogue usable (30/30 checks).
- Environment, manifest, and iPad checks cover all 9 required manifest slots and legacy aliases, missing-GLB null fallbacks, new mood labels/persistence/legacy mood migration, reduced-motion mood snapping, `100dvh`/`viewport-fit=cover`/safe-area/touch-action rules, iPad landscape layout with no overflow, real two-finger touch gestures not placing pieces, single-tap Place, and first-tap audio unlock while Sound is off (53/53 checks).
- `studio-v2/src` contains zero `setTimeout` / `setInterval` calls; all motion is `requestAnimationFrame`, CSS transforms, or Web Audio automation.
- `render.yaml` and `public/studio/index.html` remain byte-for-byte unchanged from `archive-v1`.
