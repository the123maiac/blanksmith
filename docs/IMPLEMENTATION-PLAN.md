# Implementation plan

This is a two-part document: **what was built** (phases 0–8, complete and
playable in this folder) and **what a production schedule after this point looks
like** (phases 9–14).

---

## Part I — built

### Phase 0 · Skeleton
`index.html`, `styles.css`, fixed-timestep loop, canvas fit, seeded RNG, event
bus, save layer, schema-driven settings, unified input (keyboard / mouse /
gamepad / touch → 10 named actions).
**Exit test:** blank canvas, stable 60 fps, settings persist across reload.

### Phase 1 · The mechanic, alone
The 10 virtues as data; the Form × Payload resolver; sockets as a shift register;
Draw / Braid / Vent / Swap. One test room, no enemies, no art.
**Exit test:** you can take a virtue out of a prop and throw a named braid with
it. *This is the phase that decides whether the game exists* — if the core is not
fun with placeholder art and no enemies, nothing downstream saves it.

### Phase 2 · The world losing things
Tile format (type / virtue / drained as three `Uint8Array`s), terrain rewriting:
Bind out of a wall → the wall crumbles; Heft out of a floor → the floor drifts;
the virtue out of a hazard → it neutralises. The **Set** verb: bridging pits,
anchoring drift, rotting walls, laying traps, Vault locks.
**Exit test:** a room can be structurally altered by play, and the alteration
persists.

### Phase 3 · Generation
Region graph via random walk + loop edges + BFS role assignment; room interiors
with protected door lanes; Veins, Vaults and secret Margins; deterministic
per-room hashing.
**Exit test:** 200 generated regions, zero unreachable doors, zero soft-locks.

### Phase 4 · Combat
Damage, statuses (burn, bleed, stun, root, mark, melt, silence), shots, zones,
tethers, rays, the ten Form implementations, the ten Payload implementations,
enemy shot/zone helpers.
**Exit test:** all 100 braids fire, hit, and apply their payload without error.
*(This is an automated test in the shipped build — see TECH.md §10.)*

### Phase 5 · Creatures
13 enemies, each with a hand-written `think` and `draw`; the hollow/drained state;
elite variants; group creatures; the Vainling's "cannot be killed, only paid".
**Exit test:** every creature is beatable *and* robbable, and neither is strictly
better.

### Phase 6 · Regions and pressures
Seven regions, seven systemic pressures (tide, heat, rot, noise, drift, tithe,
vain), each with its own palette, spawn table, prop set and lore.
**Exit test:** the same enemy plays differently in two different regions.

### Phase 7 · Bosses and the Director
Seven bosses with individual rule hooks (`damageMulFor`, `onDamaged`, parts as
real entities); adaptive pressure and saturation with full on-screen tells.
**Exit test:** a player who spams one braid is answered, visibly, and can answer
back by changing braid.

### Phase 8 · Shell, progression, audio, accessibility
27 Marks, 15 Ledger nodes, 28 achievements, three endings, Reckoning tiers;
DOM menus, Codex, pause, settings UI; procedural score and SFX; seven palettes,
glyph coding, assists; save/resume; the single-file build.
**Exit test:** a full run start→ending→Ledger purchase→next run, with progress
surviving a browser restart.

### Phase 8b · The third dimension
A from-scratch WebGL renderer behind the same simulation: `gl/` (matrices,
programs, meshes), `render/models.js` (every mesh generated from primitives at
boot), `render/scene3d.js` (room build, animated multi-part creatures, ink
outlines, decals, batched sprites), and a `camera.js` that now speaks both
projections so `screenToWorld` still hands the game plain 2D pixels.
**Exit test:** every region and boss renders with no GL errors, aiming still
lands where the mouse is, and turning the setting off returns the original flat
game byte-for-byte.

### Phase 8c · First person
Pointer-lock look, body-relative movement, a crosshair raycast (`world/raycast.js`)
against creature cylinders, prop cylinders, wall columns and the ground plane, a
viewmodel built from the player's own two virtues, a banded sky, taller walls,
soft additive sprites, crosshair target readout and damage-direction arcs.

`player.aim` kept its meaning — it was always the 2D angle the simulation used —
so combat, enemies, bosses, generation, progression and save were not touched.
**Exit test:** Draw, Set, Braid and Vent all resolve against the crosshair; every
region and boss renders; switching to third person or flat mid-run is seamless.

### Phase 8d · Look without pointer lock, and first-person tuning
Shipped as first person, then fixed against how it actually behaves in an
embedded panel:

- **Pointer lock is not always available.** `document.featurePolicy` reports it
  blocked in iframes without `allow="pointer-lock"`, and the request fails
  silently. Look now detects the capability and falls back to a dead-zone /
  edge-steering scheme, with the one-to-one delta suppressed for any movement
  touching the margin so recentring cannot unwind the turn.
- **Draw range.** Six tiles was fine overhead and useless down a 40-tile room.
  Reach roughly doubled to ~13 tiles, with draw *time* scaling up to ~2.5× with
  distance so the "close is fast and dangerous, far is safe and slow" trade the
  whole economy rests on survives the longer leash.
- **Projectiles are born at the camera**, so player shots now fade in over the
  first metre instead of filling the lens on the frame they spawn.
- **Eye level is mostly unlit vertical faces**, so first person gets a higher
  ambient floor plus a lamp carried by the player — coloured by whichever virtues
  are in their slots, which is the fiction and the readability fix at once.
- The viewmodel was scaled down and pushed out to arm's length; it was eating a
  third of the screen.

**Exit test:** in a context with pointer lock *denied*, a mouse-only player can
turn a full circle, aim precisely, and draw a virtue out of a wall across a room.

### Phase 8e · Story presentation, and look that works anywhere
- **In-engine cutscenes** (`game/cutscene.js` + `render/cinema.js`). A scene is
  data: a list of camera shots in room-relative tiles and a list of timed lines.
  `camera.js` gained a cinematic override in which `isFPS()` reports false, so
  the crosshair, viewmodel and player-body switch happen automatically and
  nothing else in the renderer needed to learn what a cutscene is. Shots authored
  relative to the room work in any procedurally generated layout; boss shots
  resolve their look target from the live entity. The simulation freezes, so
  nothing can kill you during a speech.
- 15 scenes: an opening explaining the Tithe, a chapter card and establishing
  shot per region, and an introduction per boss. Once per profile, skippable with
  any key, replayable from a new Codex **Story** tab that also keeps the script.
- **The cursor is hidden** over the game surface in first person and returns over
  menus — with or without pointer lock, an OS arrow drifting across an FPS is a
  second, wrong reticle.
- Steering feedback moved from the (now invisible) pointer to chevrons around the
  crosshair, the dead zone shrank from 0.45 to 0.34, the rate ramps in with a
  smoothstep rather than switching on at a hard boundary, and the look and
  edge-turn defaults went up — the whole "easier to look around" pass.

**Exit test:** every region and boss plays its scene, any key skips it, the
camera always returns to first person, and the Story tab lists what has been
recovered.

### Phase 8f · iOS, and cutscenes that teach
- **Touch rebuilt for a first-person game.** The old layout was two fixed sticks
  from the top-down build. Now: left half is a floating movement stick that
  appears under the thumb, right half is one-to-one drag-to-look, and six action
  buttons take priority for any touch that starts on them. Touches are tracked by
  identifier, so moving, looking and firing at once all work.
- **iPhone/iPad shell.** Home-screen web-app meta, `viewport-fit=cover` plus
  `env(safe-area-inset-*)` on the button cluster, `100dvh`, and suppression of
  pinch zoom, double-tap zoom, the callout menu and pull-to-refresh — with menu
  scroll panes explicitly exempt so they still scroll.
- **Cutscenes now explain the game.** The opening states the mechanic in plain
  language after establishing the fiction; every region chapter ends on its
  systemic pressure; every boss introduction ends on its counter-play.
- **Mouse trapping** is re-requested on click, on pointerdown and on window
  focus, so a dropped lock is taken back rather than leaving the player hunting
  for the prompt. `M` toggles fullscreen.

**Exit test:** at an iPhone-landscape viewport, drag-look turns, the floating
stick moves, the fire button fires, all six buttons stay on screen and clear of
the HUD, and the opening reaches its "this is the whole game" line.

---

## Part II — a production schedule from here

Assumes a small team (1 designer/programmer, 1 artist, 1 audio, part-time QA).
The codebase is deliberately shaped so most of this is *content*, not
architecture.

### Phase 9 · Content pass (4 weeks)
- Bring named braids from 34 → 60; every Pure braid gets bespoke VFX.
- +6 enemies (two per late region), +2 elite behaviours.
- Second boss per region, chosen at random, so a region is not a memorised fight.
- Margin lore from 21 fragments → ~60; one long-form found document per region.

### Phase 10 · Feel and juice (3 weeks)
- Hitstop curves per Form; per-virtue impact VFX; screen-space distortion for
  Rift and Veil (behind the flash slider).
- Camera punch on Vent, per-boss music stingers, phase-change score modulation.
- A dedicated "drained" sound and animation per prop archetype.

### Phase 11 · Tuning (3 weeks, overlapping)
- Instrument: braid usage histogram, per-room damage, death causes, Mark pick
  rates, time-to-first-draw, Director heat curves. Local-only telemetry that the
  player can export as a file — no servers, no accounts.
- Target: no Mark below 4% or above 14% pick rate; no braid above 12% of total
  usage across the population; median run 20 ± 4 min.
- Balance passes on souring rates, quick/still ratio and Reckoning scaling.

### Phase 12 · Platform (3 weeks)
- Tauri wrapper for Windows/macOS/Linux (the game is already the whole payload).
- Controller glyph sets; Steam Deck verification pass; cloud-save adapter behind
  the existing `save.js` interface.
- Mobile: layout pass for notches and 20:9, haptics on Draw completion and
  souring, and a one-thumb layout option.

### Phase 13 · Accessibility audit (2 weeks)
- External audit against WCAG 2.2 AA for all DOM UI and against the AbleGamers
  APX patterns for gameplay.
- Add: full key rebinding UI, subtitle size/background options, a "no souring, no
  pressure" Story mode, and an input-latency readout.
- Verify every achievement is obtainable with all assists enabled.

### Phase 14 · Launch and after (ongoing)
- Daily Seed (one shared seed word per day, local leaderboard only).
- Ledger extension: a second column of nodes unlocked by ending *Break*.
- Community braid-naming: unnamed braids can be named by players locally; export
  a name file.

---

## Part III — testing strategy

| Layer | Method |
|---|---|
| Generation | Headless loop: generate N regions, assert door reachability, assert every room has ≥1 drawable virtue source |
| Combat | Fire all 100 braids into a live room, assert no exceptions and non-zero damage application |
| Bosses | Drive each boss for 15 simulated seconds with rotating braids, assert no exceptions and that the intended vulnerability window opens |
| Flow | Scripted run: start → fight room → boss → mark → next region → Assay → ending → profile written |
| Rendering | Force a frame outside rAF, sample the framebuffer, assert non-trivial pixel variety |
| Save | Write, reload, restore, assert socket freshness and Mark list survive |

All six of these were run against this build (see the smoke-test surface in
[TECH.md §10](TECH.md)).

---

## Part IV · Risks tracked during build

| Risk | Status |
|---|---|
| Terrain editing creating unreachable rooms | **Closed** — door lanes are carved first and are never built over |
| Bosses stuck on terrain | **Closed** — bosses ignore tile collision and clamp to the arena |
| Import cycles as systems grew | **Closed** — leaf state module + injected boss hooks |
| Namespace imports broken by bundling | **Closed** — the bundler wraps modules in factories rather than stripping imports; it also warns on the two source patterns it cannot see |
| Particles leaking between rooms | **Closed** — pool cleared on room entry |
| Unkillable enemies blocking doors | **Closed** — Vainlings are flagged `optional` and never gate a room |

---

## Part V · Honest scope edges in this build

Stated plainly, because a plan that claims everything is done is not a plan:

- **Second bosses per region** are designed but not implemented — each region has
  exactly one boss, so a region's finale is memorable but not variable.
- **Named braids** are 34 of 100; the other 66 are systemically named and
  resolved, and play correctly, but have no authored flavour text.
- **The Reckoning ladder** scales HP, damage and spawn budget; the per-tier
  *modifiers* (e.g. "Reckoning 4: props start drained") are designed but not
  implemented.
- **Nulls' Row** is fully generated and has its own enemies and boss, but is
  shorter than the main regions (4–5 rooms) and has no unique props.
- **Music** is four layers per theme; per-boss leitmotifs are specified in the
  GDD but the current score varies by *region*, not by boss.
- **Telemetry, cloud save and the desktop wrapper** are phase 12 and are not in
  this build.
- **3D rendering** has no dynamic shadow pass — contact shadows are baked into
  the room mesh at build time and creatures get blob shadows. Real shadow maps
  are a phase-10 item, not a missing feature at this fidelity.
- **The third-person camera is fixed-angle** (tilt and distance are adjustable in
  Settings, rotation is not). Free rotation would break the fixed HUD anchoring
  and the "read the room at a glance" pillar; it is deliberately out of scope.
- **There is no verticality.** The simulation is a 2D floor plan and always was:
  no jumping, no stairs, no shooting over a wall, no height on projectiles. This
  is the Doom lineage on purpose — a floor plan with a first-person presentation —
  and it is why the entire game logic survived two renderer rewrites untouched.
  Genuine 3D movement would be a different game, not a patch to this one.
- **Edge steering is a compromise, not a preference.** Where pointer lock is
  available the game uses it and the margin never activates. The fallback is
  good enough to finish a run with; it is not as good as a captured pointer.
- **There is no verticality.** The simulation is a floor plan: no jumping, no
  stairs, no shooting over a wall, no enemies above or below you. Looking up and
  down chooses a *target*; the shot then travels the floor plan. This is the Doom
  model and it is a deliberate constraint, not a partial implementation — but it
  does mean "an FPS with real 3D level geometry" would be a rebuild of `gen.js`
  and every movement and AI query, not a renderer change.
- **Enemy attacks are not dodgeable in the vertical axis** for the same reason;
  they are dodged laterally, exactly as they were top-down.
