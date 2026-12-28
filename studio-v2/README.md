# Wisdom & Forever: Ridge Builder — `studio-v2`

A clean, modular rebuild of the Ridge Builder set in a sunlit Pacific Northwest cliffside valley: a waterfall feeding a winding creek, a timber cabin with a single **Lights On/Off** switch, golden snap-preview builds, and a calm, readable HUD for Wisdom, Forever, Cat, and Owl.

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

- **Look around:** drag to orbit, scroll or pinch to zoom. Tap the golden glow (or press **Add**) to snap the next piece into place.
- **Build together (13 pieces total):**
  - **Steps** — 5 warm stone landings climbing from the creek meadow to the cabin porch.
  - **Bridge** — 4 timber modules spanning the creek.
  - **Lanterns** — 4 trail lanterns that glow whenever **Lights** are on.
- **Dialogue:** Wisdom leads, Forever invites (“Come on! Let's build something!”), Cat and Owl drop clues. Every line has a visible caption; **Next** advances and **Done** completes the line. There is no timer and no fail state.
- **Lights:** one toggle for cabin windows and every placed lantern.
- **Calm Mode:** softens motion, light, and sound in one switch.
- **Controls panel:** Sound On/Off, Volume, Voice On/Off (speech synthesis with captions always visible), and Lighting mood (**Sunlit**, **Golden**, **Dusk**).
- **Instant Undo / Reset:** every placed piece can be removed immediately, or the whole ridge cleared, with no confirmation dialog or penalty.

## Module map

Future edits are designed to stay in one file.

| File | Responsibility |
| --- | --- |
| `index.html` | HUD markup, accessible labels, calm controls panel, WebGL fallback. |
| `src/main.js` | Boot, UI wiring, dialogue queue, canvas picking, single `requestAnimationFrame` loop. |
| `src/scene.js` | Three.js renderer, terrain heightfield, sky, waterfall, creek, forest, cabin, lighting moods, bloom, cabin lights, asset hooks. |
| `src/characters.js` | Procedural Wisdom, Forever, Cat, and Owl; state machines (`idle`, `follow`, `speak`, `clue`, `celebrate`) plus blink and head-turn micro-behaviors; optional GLB swap. |
| `src/builder.js` | Snap-together blueprints, anchors, golden ghost preview, placement, instant undo/reset, optional GLB piece templates. |
| `src/dialogue.json` | Single source of truth for every speaker, line, caption, and dialogue sequence. |
| `src/sensory.js` | Persisted Sound, Volume, Voice, Calm Mode, lighting mood, Web Audio ambience/chimes, speech synthesis, `prefers-reduced-motion`. |
| `src/assets.js` | `ASSET_SLOTS` list and non-throwing optional GLB/HDR loaders. |
| `src/ui.css` | Full-bleed viewport, calm corner controls, ≥48px touch targets, responsive layout, reduced-motion rules. |
| `public/assets/**` | Drop-in asset slots (currently placeholders only; the app runs fully procedural). |

## Design rules

- **Zero timers:** no `setTimeout` or `setInterval`. Motion is driven by `requestAnimationFrame` elapsed time, Web Audio parameter automation, and CSS transitions.
- **Zero fail states:** nothing can be lost, broken, or timed out. Undo and Reset are instant.
- **Spectrum-safe:** no flashing, strobing, or rapid flicker. Animation is slow and low-contrast; bloom is subtle; Calm Mode and `prefers-reduced-motion` reduce motion further and make the golden preview marker static.
- **Readable and reachable:** captions always visible, dialogue is `aria-live`, controls have text labels, focus styles are visible, and all interactive targets are at least 48px tall. A skip link jumps to the build dock. If WebGL is unavailable, a calm fallback card appears while the HUD and dialogue keep working.
- **Graceful assets:** every asset slot is optional. Missing or invalid files are ignored and the procedural scene remains.

## Asset-drop checklist

Drop files into `studio-v2/public/` using the **exact** paths below. They are served at `/assets/...` and picked up on reload with no code changes. File names are case-sensitive. All slots are optional, and `studio-v2/public/assets/**/.gitkeep` keeps the empty folders in Git.

### Characters — rigged `.glb`

- [ ] `public/assets/models/characters/wisdom.glb` — older sister, warm richer skin tone, green jacket, rust backpack, leading/building.
- [ ] `public/assets/models/characters/forever.glb` — little sister, warm richer skin tone, curly hair, yellow jacket, invites and follows.
- [ ] `public/assets/models/characters/cat.glb` — orange tabby clue animal.
- [ ] `public/assets/models/characters/owl.glb` — barred brown/cream owl clue animal on the perch.

### Build pieces — `.glb`

- [ ] `public/assets/models/build/cliffside-step.glb` — one stone landing, cloned for all 5 step slots.
- [ ] `public/assets/models/build/timber-bridge-piece.glb` — one 1.4 m bridge module, cloned for all 4 bridge slots.
- [ ] `public/assets/models/build/lantern-post.glb` — one lantern post, cloned for all 4 lantern slots.

### Environment — HDR + `.glb`

- [ ] `public/assets/env/pnw-sky.hdr` — equirectangular PNW sky for PBR reflections.
- [ ] `public/assets/models/environment/ridge-backdrop.glb` — far ridge, clouds, and light rays (replaces procedural backdrop).
- [ ] `public/assets/models/environment/cabin.glb` — cabin shell (replaces procedural shell, keeps the light rig).

### Character GLB contract

- **Format:** binary `.glb`, Y-up, real-world meters, **+Z forward**, feet at or near local origin, embedded materials/textures.
- **Auto-fit:** the loader scales each model to its target height, centers it in X/Z, and puts its feet at `y = 0`. Clean origins still help animations and head turns look right.
- **Target heights:** Wisdom **2.35 m**, Forever **1.72 m**, Cat **0.84 m**, Owl **0.95 m**.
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

Build `.glb` files are loaded as templates and cloned for both the placed piece and its golden ghost preview. Unlike characters, **they are used at authored scale** (no automatic resizing), so follow these dimensions and pivots:

| Slot | Size and pivot contract |
| --- | --- |
| `cliffside-step.glb` | Origin at the **center of the slab's top surface** (`y = 0` is the walking surface), local **+Z uphill**. Nominal slab **2.18 m wide (X) × 1.38 m deep (Z) × 0.28 m thick**, with supporting stones below down to about `y = -0.9`. Five pieces are placed at ~0.5 m vertical rises, so a skirt/support below the slab avoids floating edges. |
| `timber-bridge-piece.glb` | Origin at **deck center**, deck top at `y = 0`. Module spans **1.4 m along X**, width **2.12 m along Z**, rail top near **y = 1.04**, stone pier down to about `y = -1.06`. Four modules tile end-to-end at a 1.4 m pitch; keep rails inside `Z ±1.05` so neighbors meet cleanly. |
| `lantern-post.glb` | Origin at **ground level, base center** (`y = 0`), overall height about **2.35 m**, with the hanging light near **x = +0.28, y = 1.8**. Name emissive materials `glow`, `glass`, `lantern`, `flame`, or `lamp` (any material with noticeable emissive color also qualifies). Those materials dim with **Lights Off**. A point light is added at `(0.15, 1.85, 0)` with an 8.5 m reach. |

The golden ghost preview automatically replaces materials with translucent gold, adds edge lines, and ignores shadows. Placed pieces automatically cast and receive shadows.

### Environment contract

**`pnw-sky.hdr`**

- Equirectangular Radiance `.hdr`, 2:1 aspect, 1K–4K recommended.
- Used as `scene.environment` for PBR reflections and image-based lighting; it does **not** replace the gradient sky dome. Reflection strength follows the active lighting mood.
- A clear sunlit sky with soft clouds and no visible ground works best.

**`ridge-backdrop.glb`**

- Authored in **world coordinates**, Y-up, real-world meters; placed at the scene origin with no auto-scale.
- Replaces the procedural far peaks, cloud banks, and sun-ray cards when present. Place distant ridgelines around `z = -55 … -100`, spanning roughly `x = -50 … +45`, with bases near `y = 0 … 5` and crests around `y = 15 … 24` so they sit behind the valley without hiding the waterfall or sky.
- Static geometry, no collision. Keep it low-draw-call (merged meshes, one or two materials); clouds can be baked into the model.

**`cabin.glb`**

- Added inside the existing cabin group at world anchor `(10.4, 6.45, -8.3)` with a `0.17 rad` Y rotation. Author in local Y-up meters: **base at `y = 0`**, **front porch facing +Z**, footprint about **7.0 m wide × 5.2 m deep**, roof ridge about **5.2 m**.
- Replaces only the procedural shell. The existing glow point lights stay active and are re-parented beside your model, so place windows near the original openings (front wall around `z ≈ +2`, side windows near `x ≈ ±2.3`) or adjust their positions in `buildCabin()` in `src/scene.js`.
- Materials matching `/glow|window|lantern|lamp/i` by material or node name — or any material with a noticeable emissive color — become the **Lights On/Off** glow set. Base emissive intensity is preserved as the “On” value; “Off” drops it to `0.025`. If one material covers several windows, they dim together, so give glass its own material when windows should be controlled separately.

### PBR environment pack notes

If you commission or assemble a fuller PBR pack, embed textures inside the `.glb` files (PNG/JPEG via `GLTFLoader`; KTX2 would require extra loader wiring in `src/assets.js`). Keep base color in sRGB and normal/roughness/metalness/AO maps linear. A coherent pack would include cedar bark, moss, wet stone, river cobble, timber planks, and weathered cabin shakes, plus a matching PNW HDR. Keep the palette sunlit and low-saturation so the golden preview, warm windows, and HUD stay dominant. Check every drop-in with `npm run build` and a quick look at **Sunlit**, **Golden**, and **Dusk** moods, with Lights On and Off.

## Optional: Unreal Engine 5 / Pixel Streaming for PS5-tier cliffs

`studio-v2` deliberately stays a lightweight, static WebGL app that runs anywhere. If the next visual target is native-console-quality cliffs, foliage, water, and lighting, the practical path is a hybrid:

1. **Build the hero environment in Unreal Engine 5** using Lumen for global illumination, Nanite landscape/cliff meshes, Niagara waterfalls and mist, volumetric fog, and a cinematic PNW lighting setup. Keep the same landmarks and world anchors (waterfall left, pool and creek center, cabin on the right plateau, steps climbing to the porch, bridge across the creek, four lantern sites).
2. **Stream it with Pixel Streaming 2** (UE 5.3+). Run a packaged UE build on GPU workers behind the Pixel Streaming signaling server, with WebRTC/TURN for varied networks. Budget one GPU session per concurrent player and plan autoscaling/cost accordingly.
3. **Keep the HUD in HTML.** Layer the existing `index.html` / `src/ui.css` HUD over the streamed `<video>` element so captions, dialogue, Calm Mode, Volume, Voice, mood, and 48px touch targets remain accessible DOM controls. Forward pointer/touch events to the stream and mirror UI state (Lights, mood, placed pieces, dialogue triggers) to UE via its Pixel Streaming message channel or a small WebSocket bridge.
4. **Preserve the fallback.** Keep `studio-v2` as the default/static experience and automatically fall back to it if the stream cannot connect, so there is still no fail state. The build logic in `src/builder.js` and dialogue in `src/dialogue.json` can be reused as the source of truth for what the streamed scene should show.

This path adds GPU infrastructure and is not part of the static `studio-v2/` bundle; it is documented here as the upgrade route once the WebGL valley has served its purpose as the fast, accessible baseline.

## Verification notes

- `npm run build` passes; Vite reports only its standard chunk-size advisory for Three.js.
- Headless Chromium checks cover initial load, the full 13-piece build, Undo, Reset, Lights, Calm Mode, Sound/Voice/Volume/mood controls, a 390×844 mobile viewport with no horizontal overflow, zero console errors, and ≥48px targets.
- `render.yaml` and `public/studio/index.html` remain byte-for-byte unchanged from `archive-v1`.
