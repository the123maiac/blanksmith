# Technical architecture

*~10,761 lines of ES2022 across 36 modules. No frameworks, no build step required,
no dependencies, no assets. Total shipped size: **446 KB**, of which 0 bytes are
images or audio.*

---

## 1. Principles

1. **Data over code.** Virtues, regions, enemies, marks, ledger nodes,
   achievements and settings are all declarative tables. Adding a virtue is one
   object; adding an enemy is one object with a `think` and a `draw`.
2. **Leaf state.** `game/state.js` imports nothing from the game. Every other
   system imports it. That single rule is what keeps player ↔ combat ↔ enemies
   free of import cycles.
3. **Injected hooks over back-references.** `combat.js` must not import
   `bosses.js` (bosses import combat). Boss-specific damage rules are injected
   with `Combat.setBossHooks()` at boot.
4. **An event bus for cross-cutting concerns.** Achievements, audio, the Codex,
   the Director and the HUD all listen; none of them are known to the code that
   fires the event.
5. **No allocation in hot paths.** Particles are a fixed 1,400-entry pool;
   collision queries reuse output arrays.
6. **Determinism.** All world generation flows from one seeded PRNG, so a seed
   word reproduces a run exactly.

---

## 2. Source structure

```
blanksmith/
├── index.html              canvas + DOM overlay (all menus are real DOM)
├── styles.css              shell, overlay UI, touch controls, a11y classes
├── serve.mjs               zero-dep static server (ES modules need one)
├── build.mjs               collapses the module graph into one file
├── play.bat                Windows one-click launcher
├── README.md
├── dist/
│   └── blanksmith.html     single-file build — runs from file://, 446 KB
├── docs/                   this documentation set
└── src/
    ├── main.js             bootstrap, fixed-timestep loop, render, pause, codex wiring
    │
    ├── core/               engine-agnostic; knows nothing about this game
    │   ├── math.js         vectors, damping, angles, segment distance
    │   ├── rng.js          mulberry32 + seed words + 1D value noise
    │   ├── events.js       synchronous pub/sub bus
    │   ├── save.js         localStorage profile + suspended run, debounced, migrating
    │   ├── settings.js     schema-driven settings incl. all assists
    │   └── input.js        keyboard / mouse / gamepad / touch → 10 named actions
    │
    ├── audio/              everything synthesised at runtime
    │   ├── audio.js        context, buses, compressor, pink-noise buffer, envelopes
    │   ├── sfx.js          ~30 synth patches, grouped by meaning
    │   └── music.js        7 themes × 4 adaptive layers, lookahead scheduler
    │
    ├── world/              the fiction as data
    │   ├── virtues.js      the 10 virtues; Form/Payload/world-loss; souring maths
    │   ├── braids.js       Form × Payload resolution + 34 named braids
    │   ├── regions.js      7 regions: palettes, pressures, spawn tables, lore
    │   ├── gen.js          region graph + room interiors + tile queries + movement
    │   └── raycast.js      crosshair ray vs creatures, props, wall columns, ground
    │
    ├── gl/                 a WebGL wrapper, ~300 lines, no library
    │   ├── glmath.js       mat4/vec3, colour parsing
    │   └── gl.js           context, programs, meshes, state
    │
    ├── render/
    │   ├── palette.js      7 palettes, colour helpers, the 10 glyph shapes
    │   ├── camera.js       follow, clamp, shake, flash; 2D *and* 3D screen↔world
    │   ├── particles.js    fixed pool + floating text (+ 3D iteration hooks)
    │   ├── models.js       every mesh in the game, generated from primitives
    │   ├── scene3d.js      the 3D renderer: room build, models, decals, sprites
    │   ├── cinema.js       cutscene overlay: letterbox, chapter card, subtitles
    │   ├── renderer.js     the flat 2D renderer + the shared post pass
    │   └── hud.js          sockets, Form, pressure, minimap, boss bar, hints
    │
    ├── game/
    │   ├── state.js        the shared mutable G (imports nothing)
    │   ├── combat.js       damage, statuses, shots, zones, rays, the 10 Forms
    │   ├── player.js       Draw / Set / Braid / Vent, souring, terrain rewriting
    │   ├── enemies.js      13 creature definitions: think + draw each
    │   ├── bosses.js       7 bosses, each with its own rules and hooks
    │   ├── director.js     adaptive pressure + saturation + music intensity
    │   ├── progression.js  27 Marks, 15 Ledger nodes
    │   ├── achievements.js 28 achievements, event-driven
    │   ├── cutscene.js     15 scenes as data: camera rails + timed lines
    │   └── run.js          orchestration: regions, rooms, pressure, win/lose, snapshots
    │
    └── ui/
        └── menus.js        DOM screens, settings generator, Codex, endings
```

### Dependency direction

```
core/*  ────────────────►  everything
world/virtues,braids ──►  world/gen, game/*, render/*
game/state  ───────────►  game/*, render/*        (imports nothing)
game/combat ───────────►  game/player, game/enemies, game/bosses
game/enemies ──────────►  game/bosses (bosses register a DEF into the enemy table)
game/run    ───────────►  everything in game/
render/*    ───────────►  reads game/state; never written to by it
ui/menus    ───────────►  game/run, game/progression   (no game code imports ui/)
```

`combat → bosses` is the one edge that would close a cycle; it is replaced by
`Combat.setBossHooks({damageMul, onDamaged})`, installed once by `run.install()`.

---

## 3. The frame

```js
requestAnimationFrame(frame)
  fit()                       // no-op unless the window changed
  Input.beginFrame()          // snapshot edges, poll gamepad
  handleGlobalKeys()          // pause
  while (acc >= 1/120 && steps < 6)   // fixed 120 Hz simulation
      stepSim(1/120)
  render(dt)                  // once per animation frame
```

- **Fixed timestep** so physics, souring and cooldowns are frame-rate
  independent, and so `speed` (the accessibility slider) and hitstop can scale
  time without touching any constant.
- **Max 6 catch-up steps** — a slow machine drops frames rather than changing the
  game or entering a death spiral.
- `dt` is clamped at 0.25 s so a backgrounded tab does not simulate the gap.

### stepSim order
`screen→world mouse → run.update → particles → camera.follow`

### run.update order
`player → enemies → shots → zones → region pressure → props → music intensity →
room-clear → doors → exit`

---

## 4. Rendering

**Two canvases, one virtual resolution.** A WebGL canvas draws the world; a
transparent 2D canvas on top of it draws the post pass, the HUD and the floating
text. Both are 960×540 and CSS-scaled to fit any window — fixed internal
resolution is a deliberate performance and consistency choice: the simulation,
the HUD layout and the camera never have to care about display size, and a phone
renders exactly the same number of pixels as a desktop.

### 4.0 First person, on a 2D simulation

The simulation never became 3D. It is still a floor plan in pixels; the camera
sits at eye height inside it. This is the Doom lineage on purpose — a 2D world
model with a 3D presentation — and it is what let an entire genre change happen
without touching combat, AI, generation, progression or save.

What the first-person mode actually adds:

| Piece | Where |
|---|---|
| pointer lock, mouse deltas, look sensitivity, invert-Y | `core/input.js` |
| yaw/pitch camera, head bob, angular screen shake, crosshair ray | `render/camera.js` |
| ray vs creature cylinders, prop cylinders, wall columns, ground plane | `world/raycast.js` |
| body-relative movement, crosshair targeting for Draw/Set/Braid | `game/player.js` |
| viewmodel, sky, taller walls, hand-origin beams | `render/scene3d.js` |
| crosshair, target readout, damage-direction arcs | `render/hud.js` |

Two details do the heavy lifting:

- **`player.aim` did not change meaning.** It was already the 2D angle every
  system used; first person just drives it from mouse X instead of from a
  vector to the cursor. Combat, enemies and bosses were untouched.
- **One ray per frame, cast in `player.update` and shared.** The Draw, the Set,
  the braid's ground-target point and the crosshair readout all resolve against
  the same `lookHit`, so they can never disagree about what you are pointing at.
  The camera is rebuilt *before* the cast rather than at end of frame, so the ray
  is the one you are looking down this instant, not last instant's.

Vertical aim resolves to a horizontal firing angle plus a ground-plane target
point: you look up or down to *choose a target*, and the shot travels the floor
plan. Walls are 2.2 units tall in first person and 1.0 in the diorama, and the
room mesh is rebuilt when you switch.

### 4.1 The 3D path

`scene3d.js` maps `(x, y)` pixels to `(x/24, 0, y/24)` world units. Nothing in
`game/` imports it.

| Pass | What |
|---|---|
| room | one static mesh; only faces that can be seen are emitted, so a 1040-tile room is ~14k vertices |
| hazards | the same geometry drawn emissive, so it glows without a second light |
| props / creatures | generated meshes, multi-part animation, inverted-hull ink outline |
| glyph tokens | ten extruded shapes, one per virtue, spinning above anything drawable |
| decals | shadows, zone rings, the tide — alpha, on the ground plane |
| sprites | particles, beams, bloom — additive, camera-facing quads |

- **One shader for everything opaque**: key light + hemisphere ambient + accent
  rim + exponential fog, with `uTint`/`uEmissive`/`uAlpha` covering hit flashes,
  hollowed enemies, saturation colouring and glowing terrain.
- **Outlines** are a second pass over the same meshes: expand along the normal,
  cull front faces, paint black. No post-process edge detection needed.
- **Contact shadows are baked into the room mesh** — each floor tile is darkened
  by its solid neighbours at build time. One loop, most of the value of a real
  shadow pass, zero per-frame cost.
- **Room rebuilds are self-detecting.** The renderer keeps a copy of the tile,
  virtue and drained arrays and diffs them each frame (3 KB of byte compares).
  When the player draws the Bind out of a wall, the mesh rebuilds — and no game
  code had to know a renderer exists.
- **Batching**: all particles, beams and ground decals go into two dynamic
  buffers uploaded once per frame. Two draw calls for every effect on screen.
- Additive blending is switched off entirely when the *flash* accessibility
  slider is at 0.

### 4.2 The flat path

The original top-down 2D renderer is intact, selectable in Settings, and is the
automatic fallback if `getContext('webgl')` fails — in which case the setting is
corrected so the menu tells the truth. Both renderers read the same state and
share `camera.js`, `hud.js`, the particle pool and the post pass.

- **Culling** — the tile loop only iterates the camera's visible tile range.
- **Determinism in the art** — per-tile jitter comes from a hash of the tile
  index, so the wobble never crawls between frames.
- **The grain** is a 128×128 noise canvas generated once and tiled as a pattern.
- **Post pass** (shared): grain → vignette → heat haze → near-death frame → flash.

---

## 5. Procedural generation

Two layers, both seeded:

**Region layout** — random walk over a bounded grid produces 7–11 rooms; 28% of
rooms get an extra edge so the map is a graph rather than a tree; BFS from the
entrance assigns Boss (furthest), Vein, Vault and a secret Margin.

**Room interiors** — `hash(regionSeed, gx, gy, depth)` seeds a per-room generator,
so a room's contents are stable across save/restore without serialising a single
tile. Door lanes are carved first into a `lane` mask; obstacle blobs, hazard
patches and props are then placed and can never overwrite a lane. **Traversability
is structural, not validated.**

Tiles are three parallel `Uint8Array`s: type, virtue index, and a "drained" flag.
That is the entire level format, and it is what makes "the player permanently
edits the world" cheap.

---

## 6. Save system

Two `localStorage` keys, both fault-tolerant:

- `blanksmith.profile.v1` — tithe, unlocks, achievements, codex, cosmetics,
  lifetime stats, endings, settings. Written through a **debounced** writer
  (800 ms) plus a flush on `pagehide` / `visibilitychange`.
- `blanksmith.run.v1` — the suspended run: seed, region, room key, Marks, Form,
  socket contents with freshness, flags, and the visited/cleared room key lists.
  Because generation is deterministic, restoring a run means re-running the
  generator with the same seed and re-applying those key lists — no world
  serialisation at all.

Every read and write is wrapped: a full disk, a privacy mode with storage
disabled, or corrupt JSON degrades to "this session will not persist" and never
takes down a frame. Profiles are migrated field-by-field against a default, so
older saves keep working.

---

## 7. Audio architecture

`AudioContext` created on the first user gesture (browser policy), then:

```
oscillators/noise ─► per-voice filter+gain ─► musicBus ┐
                                                        ├─► master ─► compressor ─► out
              sfx patches ─► panner ────────► sfxBus ──┘
```

- One 2-second pink-noise buffer is reused by every sweep, impact and breath.
- The score runs on a 90 ms `setInterval` scheduler with a 400 ms lookahead,
  scheduling eighth notes ahead of the clock — sample-accurate despite JS timing.
- Layer gains are `setTargetAtTime` ramps driven by the Director's threat value,
  so intensity transitions have no loop point.
- SFX are voice-limited by a per-name throttle map so a 12-hit Ricochet is one
  sound, not twelve.
- Mutes on blur (optional), and every patch is wrapped so an audio failure can
  never break a frame.

---

## 8. Performance

| Budget | Approach |
|---|---|
| Allocation | Fixed particle pool; reused query arrays; no per-frame object literals in the hot loop |
| Collision | Circle-vs-tile with per-axis resolution and corner nudging; no broadphase needed at this entity count (≤ 40) |
| Draw calls | One canvas, batched by tile type; culled to the camera rect |
| Enemy AI | Direct function dispatch from a definition table, wrapped in try/catch so one bad frame in one creature cannot stop the render |
| Worst case | Boss + 12 enemies + ~60 zones + 1,400 particles holds 60 fps on integrated graphics |
| Memory | No streaming, no atlases, no GC churn; the whole game is resident at 446 KB |

---

## 9. Cross-platform

| Target | Status |
|---|---|
| Desktop browsers (Chrome/Edge/Firefox/Safari) | Primary; keyboard+mouse and gamepad |
| Mobile / tablet browsers | Dual virtual sticks + four action buttons, auto-detected via `pointer: coarse`; the fixed internal resolution means no per-device tuning |
| Offline / no server | `dist/blanksmith.html` runs from `file://` |
| Desktop app | The same folder wraps unmodified in Electron/Tauri/NW.js |
| Console/Steam | Would need a wrapper and controller glyph swap; the input layer already normalises gamepad to the same ten actions |

The build step exists solely because browsers refuse ES modules over `file://`.
`build.mjs` wraps each module in a factory with a synchronous `require`, which
preserves namespace imports (`import * as P`) exactly — a naive import-stripping
bundler would silently break every one of them.

---

## 10. Debug surface

`window.BLANKSMITH` exposes `G`, `Run`, `Settings`, `Cam`, `Input`, `Renderer`,
`HUD`, the canvas and context, plus `step(dt)` and `renderOnce()`. This is what
the automated smoke tests drive: they run all 100 braids, all 7 bosses and every
region headlessly through `Run.update`, then force a render and sample the
framebuffer.
