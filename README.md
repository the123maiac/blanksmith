# BLANKSMITH — *Tithes of the Vain*

> **You are a person-shaped hole. You own nothing. Every single thing you can do,
> you must first take out of the world — and the world does not get it back.**

A **first-person shooter** about **stealing properties off objects**. Not their
contents — their *properties*. The heat of a fire. The weight of a floor. The
sharpness of a spike. The cohesion holding a wall together. You look at a thing,
drain it, socket what you took, and fire it at something else. Whatever you took,
the place you took it from now has to manage without.

You carry no gun. You have no hands. The two virtues turning in the air in front
of you are the whole armoury, and they rot while you hold them.

![The Glasswake — the crosshair on a Driftmoth, naming the virtue it is carrying](docs/screenshot.png)

---

## 1. Elevator pitch

*Blanksmith* is a 20-minute first-person roguelite in which you have **no
weapons, no spells and no health potions** — only a crosshair that drains things.
Put it on a brazier, a wall, a floor tile or something running at you, hold fire,
and the **virtue** comes out (heat, weight, edge, hush, glim, spring, rot, swift,
bind, void). You can hold two. Slot I decides the *shape* of your attack, slot II
decides what it *does*, giving a hundred distinct guns out of ten nouns and one
trigger. Everything you hold **sours** in seconds — and a nearly soured virtue
hits far harder, right up until it burns you. What you take, the level loses:
drain a wall of its Bind and it falls down in front of you; drain the floor of
its Heft and you skid across it for the rest of the fight. Five procedurally
generated regions each apply a different systemic pressure, an adaptive Director
arms enemies against whatever braid you have fallen in love with, and the engine
at the bottom deletes one virtue *from existence* every time you hurt it.

---

## 2. Run it

**The whole game is in this folder. No install, no dependencies, no build step
required, ~458 KB.**

Double-click version (works offline, straight from disk):

```bash
start blanksmith/dist/blanksmith.html
```

Modular source version (needs a local server, because browsers will not load ES
modules from `file://`):

```bash
node blanksmith/serve.mjs
```

then open <http://localhost:8123>. On Windows, `play.bat` does both at once.
To regenerate the single-file build after editing the source:

```bash
node blanksmith/build.mjs
```

**Controls** — click into the world to take the mouse, `Esc` to give it back.
`WASD` move · mouse look · **hold LMB** Draw · **RMB** Braid · `Q` Swap sockets ·
`Space` Vent (dodge-blast) · **Shift + LMB** Set. Gamepad and touch are
supported; FOV, sensitivity, invert-Y, head bob, edge steering, every key layout,
all assists and seven palettes are in Settings.

**Looking around without pointer lock.** Plenty of places a web game legitimately
runs will not grant pointer lock — embedded panels and iframes without
`allow="pointer-lock"` among them — and "you cannot turn around" is not an
acceptable outcome in any of them. So look has two modes and picks automatically:

- **Pointer captured** (a normal tab, or the file opened directly): ordinary
  infinite mouse-look.
- **Not captured**: moving the mouse still turns you one-to-one while the cursor
  is near the middle of the view, and pushing it *out* toward the edges keeps
  turning you for as long as you hold it there — chevrons around the crosshair
  show which way and how fast. Crucially the two never overlap —
  any movement touching the outer margin contributes no one-to-one delta at all,
  because otherwise pulling the cursor back would unwind exactly the rotation the
  margin had just earned and you could never turn past half a screen width.
  Arrow keys and a gamepad stick both also turn, unconditionally.

  Look deltas are measured against the 960×540 virtual screen rather than in CSS
  pixels, so the same hand movement turns you the same amount whether the game is
  showing at 320px wide in a side panel or full-screen.

**Presentation** — first person by default. The third-person diorama and the
original flat top-down view are both still there as Settings toggles, and flat is
chosen automatically if WebGL is unavailable. Identical simulation in all three.

**iPhone and iPad** — open the same URL in Safari and it becomes a touch game:

- **Left half of the screen** is a *floating* movement stick that appears wherever
  your thumb lands, so you never hunt for a fixed pad by feel.
- **Right half** is drag-to-look, one-to-one, like every mobile shooter.
- **DRAW / BRAID / VENT / SET / SWAP / pause** sit under the right thumb; a touch
  that starts on a button belongs to that button, not to the look drag.
- Add to Home Screen runs it fullscreen with no browser chrome. Safe-area insets
  keep the buttons clear of the notch and the home indicator, pinch-zoom,
  double-tap zoom, the press-and-hold menu and pull-to-refresh are all disabled,
  and `dvh` is used so the URL bar cannot lie about the height.
- Portrait works but the game is 16:9, so it asks you to turn the device.

There is no pointer lock on iOS at all, which is precisely why the unlocked look
scheme above exists — on a phone, touch *is* the input, not a fallback.

**Cutscenes** — 15 in-engine scenes, GTA-style: the camera comes off your head,
runs a rail through the room you are actually standing in, and the Vain talks
over it. Nothing is pre-rendered — a scene is a list of camera shots and a list
of lines played against the same renderer that draws the game, so you can see
your own body standing in your own cutscene. Skippable with any key, replayable
from the **Story** tab of the Codex, which also keeps the script.

They **teach the game, not just the lore**. The opening establishes the Tithe and
then says out loud what you actually do: put the crosshair on anything, hold
fire, the left slot is the shape and the right slot is the effect, they rot so
spend them, and what you take the room does not get back. Every region chapter
ends on the rule that will kill you there — *"YOU WILL OVERHEAT. The only way to
cool down is to drain Ember out of the mill."* Every boss introduction ends on
what that fight actually wants — *"Repeats do almost nothing. KEEP CHANGING
BRAIDS and every new one hits for 160%."*

---

## 3. The documents

| # | Deliverable | File |
|---|---|---|
| 1 | Game title | this page |
| 2 | Elevator pitch | this page |
| 3 | Full game design document | [docs/GDD.md](docs/GDD.md) |
| 4 | Core gameplay loop | [docs/GDD.md § 3](docs/GDD.md) |
| 5 | Story and lore | [docs/LORE.md](docs/LORE.md) |
| 6 | Character descriptions | [docs/LORE.md § 4](docs/LORE.md) |
| 7 | Enemy and boss designs | [docs/BESTIARY.md](docs/BESTIARY.md) |
| 8 | Progression systems | [docs/PROGRESSION.md](docs/PROGRESSION.md) |
| 9 | UI/UX design | [docs/UIUX.md](docs/UIUX.md) |
| 10 | Technical architecture | [docs/TECH.md](docs/TECH.md) |
| 11 | Implementation plan | [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md) |
| 12 | Source structure & file tree | [docs/TECH.md § 2](docs/TECH.md) |
| 13 | Example gameplay walkthrough | [docs/WALKTHROUGH.md](docs/WALKTHROUGH.md) |
| 14 | Future expansion ideas | [docs/ROADMAP.md](docs/ROADMAP.md) |

---

## 4. What is actually implemented

This is a **playable vertical slice of the full design**, not a mock-up. Working
now, in the browser:

- The complete Draw / Set / Braid / Vent verb set, including terrain rewriting
  (walls crumble, floors unweight, hazards neutralise, pits bridge).
- All **10 virtues**, all **100 ordered braids** (34 hand-named, 10 Pure), the
  souring/overripe economy, quick vs still grains.
- **7 regions** with 7 distinct systemic pressures — tide, heat, rot, noise,
  drift, tithe, vain — procedurally generated room graphs with Veins, Vaults,
  secret Margins and boss arenas.
- **13 enemy types** with hand-written behaviours + **7 bosses**, each built
  around a different interrogation of the core mechanic.
- The adaptive **Director** (saturation + pressure) and its on-screen tells.
- **27 Marks**, a **15-node Ledger**, **28 achievements**, three endings,
  ten Reckoning tiers.
- A **first-person renderer and targeting stack written from scratch** — no
  Three.js, no library, no models, no textures. Mouse look that works with or
  without pointer lock, a virtue-coloured lamp the player carries, a
  per-frame crosshair raycast against creature cylinders, prop cylinders, wall
  columns and the ground plane, and a viewmodel made of the two virtues you are
  actually carrying. Every mesh (24 props, 14 creatures, 7 bosses, ten virtue
  glyphs) is generated from primitives at boot; creatures are multi-part and
  animated. Inverted-hull ink outlines, baked contact shadows, a banded sky,
  emissive hazards, soft additive effects. Third-person and flat 2D remain as
  toggles.
- **15 in-engine cutscenes** — an opening, seven region chapters, seven boss
  introductions — with letterbox, chapter cards, spoken lines, skip-anytime and
  a Codex Story tab that keeps the script and replays any scene in engine.
- Procedural adaptive soundtrack (7 themes, 4 dynamic layers) and ~30 synthesised
  SFX — zero audio files.
- Save/resume, seeded runs, settings, and a first-class accessibility layer
  (7 palettes incl. three colourblind sets, shape-coded virtues, game speed,
  souring off, aim assist, hold/toggle inputs, captions, screen-shake and flash
  sliders, four key layouts).

Known scope edges are listed honestly in
[docs/IMPLEMENTATION-PLAN.md § 5](docs/IMPLEMENTATION-PLAN.md).

## 5. Monetisation stance

No pay-to-win, no loot boxes, no gambling, no ads, no telemetry, no account, no
timers. The only thing that could ever be sold is **cosmetic skins for a
character who is, by design, an outline with nothing inside it** — and the ones
in the build are earned with in-game Tithe, not money. See
[docs/GDD.md § 12](docs/GDD.md).

*Original work: world, mechanics, characters, art direction, music and code were
written from scratch for this project.*
"# blanksmith" 
"# blanksmith" 
"# blanksmith" 
"# blanksmith" 
