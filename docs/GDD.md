# BLANKSMITH — Game Design Document

*Version 1.2 · first-person roguelite shooter · browser / desktop /
mobile-capable · single player · ~20 minutes per run*

---

## 1. Overview

| | |
|---|---|
| **Title** | BLANKSMITH — *Tithes of the Vain* |
| **Genre** | First-person shooter with a systemic "property theft" core, run-based |
| **View** | First person (WebGL, no library), 960×540 virtual resolution; mouse look with pointer lock where the host allows it and a delta-plus-edge-steering scheme where it does not; a third-person diorama and a flat top-down renderer ship alongside as toggles, flat also being the no-WebGL fallback |
| **Session** | 18–25 min per full descent; 45–90 s per room |
| **Platform** | HTML5 canvas: any modern browser, desktop or mobile; keyboard+mouse, gamepad, touch |
| **Audience** | Players of skill-forward roguelites who are tired of "pick a gun, shoot the gun" |
| **Hook** | You have no abilities of your own. You take them out of the world, and the world stays broken |

### 1.1 Design pillars

1. **The world is your inventory.** Everything you can do was somewhere else a
   moment ago. Every acquisition is also a subtraction from the level.
2. **Two sockets, a hundred sentences.** Depth comes from combination and
   ordering, not from a button count. One attack button; a hundred outcomes.
3. **Nothing keeps.** Held virtues sour on a timer. The game is about *flow*,
   not hoarding — and the most powerful moment to use something is the moment
   before it turns on you.
4. **Legibility over mystery.** Every system tells you what it is doing:
   saturation is painted on the enemy, pressure is a labelled meter, a drained
   tile is visibly struck through. The game is hard because the decisions are
   hard, not because information is hidden.
5. **No two rooms are the same room twice.** Procedural layout plus a world that
   is permanently edited by your own play.

---

## 2. The core mechanic

### 2.1 The claim

The central verb is **taking a property off an object and wearing it**, with the
donor object permanently losing that property.

In first person this collapses into one gesture that no other shooter has: the
crosshair is not a gun sight, it is a **drain**. The same reticle you kill with is
the one you load with, pointed at the same world. There is no ammo pickup, no
weapon crate, no reload — there is a room, and everything in it is spendable
exactly once.

Games have long let you *absorb abilities from enemies* (copy powers), *swap
between two states* (polarity), or *carry objects around* (physics puzzles). This
is a different axis:

- The donor is not consumed — it **persists in a diminished state** and stays
  part of the level. A fire you took the Ember from is still a fire-shaped
  object; it is simply a cold, dark, useless one, forever.
- The donor pool is **the terrain itself**, not a special pickup class. Walls,
  floors, hazards, props and enemies are all valid.
- What you take is **not a weapon** — it is one half of a grammar. Two taken
  properties compose into an action.
- Taking is therefore simultaneously: arming yourself, disarming a hazard,
  rewriting the geometry, and impoverishing your own future options in this room.

That four-way overload of a single input is the design. Every draw is offence,
defence, level-editing and resource management at once.

### 2.2 The four verbs

| Verb | Input | What it does |
|---|---|---|
| **Draw** | hold LMB / RT | Put the crosshair on a tile, prop or living enemy and siphon its virtue out. Takes 0.34 s (prop), 0.46 s (terrain), 0.82 s (enemy). Movement is slowed to 55% while drawing. |
| **Braid** | RMB / RB | Spend what you hold. Socket I = Form (delivery shape), socket II = Payload (effect). |
| **Set** | Shift + LMB / LT | Push socket II *back into* the world: bridge a pit with Bind, anchor drifting floor with Heft, fill a Vainling, rot a wall away, lay a trap, or unlock a Vault. |
| **Vent** | Space / A | Dodge with i-frames. If you are holding anything, it blows out of you as a blast **and your sockets empty**. A free dodge costs you your build. |

Plus **Swap** (`Q`) which trades socket I and II — turning *Lance of Burn* into
*Flare of Rend* without touching a menu.

### 2.3 The shift register

New grains enter **socket I**; what was in I slides to II; what was in II is
gone. One rule, three consequences:

- The **order you acquire things in** is a tactical decision, not an inventory
  screen.
- Every draw is a commitment — you cannot top up without displacing.
- `Q` becomes a genuine combat verb, not UI.

---

## 3. Core gameplay loop

```
        ┌──────────────────────── RUN (18–25 min) ────────────────────────┐
        │                                                                 │
        │   ┌──────────────── REGION (5–7 rooms + boss) ──────────────┐   │
        │   │                                                          │  │
        │   │   ┌──────────── ROOM (45–90 s) ───────────┐              │  │
        │   │   │                                        │             │  │
        │   │   │   READ  what is in here that still     │             │  │
        │   │   │         has a virtue? what is the      │             │  │
        │   │   │         Director arming them with?     │             │  │
        │   │   │     ↓                                  │             │  │
        │   │   │   DRAW  take two things — spending      │            │  │
        │   │   │         the room's future to arm now    │            │  │
        │   │   │     ↓                                  │             │  │
        │   │   │   BRAID spend them before they sour;    │            │  │
        │   │   │         gamble on overripe or don't     │            │  │
        │   │   │     ↓                                  │             │  │
        │   │   │   VENT  or re-draw; the room is now     │            │  │
        │   │   │         permanently poorer              │            │  │
        │   │   └────────────────┬───────────────────────┘             │  │
        │   │                    │ doors open when cleared             │  │
        │   │        Vein / Vault / Margin / next fight                │  │
        │   └────────────────────┬─────────────────────────────────────┘  │
        │                        │ boss felled → take a MARK              │
        └────────────────────────┼────────────────────────────────────────┘
                                 │ reach the Assay → choose an ending
                          TITHE → LEDGER (permanent unlocks) → next Reckoning
```

**The 8-second loop** is the real one: *see a virtue → decide whether it is worth
more in your socket than in the world → take it → spend it before it spoils.*

---

## 4. The ten virtues

Every virtue plays three roles. This is why ten nouns is enough content for the
whole game.

| Virtue | Glyph | Form (socket I) | Payload (socket II) | What the world loses |
|---|---|---|---|---|
| **Ember** | triangle | **Flare** — ring bursts from you | **Burn** — damage over time | Fires go out; warm floors turn to cold slag |
| **Heft** | square | **Slam** — falling mass + shockwave | **Stagger** — knockback + interrupt | Things drift; floors stop holding you down |
| **Edge** | chevron | **Lance** — piercing line | **Rend** — heavy hit + bleed | Blades dull; spikes soften; glass becomes pebbles |
| **Hush** | crescent | **Veil** — still field around you | **Silence** — no abilities, loses you | Alarms die; listening doors stop listening |
| **Glim** | star | **Ray** — held sweeping beam | **Mark** — +33% damage taken, seen through walls | Lamps go out; hidden things stop being visible |
| **Spring** | arc | **Ricochet** — bounding shot | **Carom** — flung into the nearest other body | Bounce leaves the world; the living stop leaping |
| **Rot** | hexagon | **Bloom** — spreading ground patch | **Melt** — stacking damage amplification | Decay stops; bridges hold longer |
| **Swift** | double-slash | **Dashcut** — you cross, cutting | **Quicken** — stacking haste on hit | Currents still; fleeing things cannot flee |
| **Bind** | knot | **Snare** — tether and haul in | **Root** — pinned; pinned takes +35% from Slam/Lance | Walls sag into passable dust; floors give way |
| **Void** | ring | **Rift** — pull, then implode | **Siphon** — steals a virtue from the target, heals you | Nothing. Void is what a drained thing leaks |

### 4.1 Braids

`Form × Payload` = **100 ordered braids**, all legal, all systemically resolved.
On top of that sit **34 hand-named braids** (e.g. `Edge → Swift` = *Hairsbreadth*,
`Bind → Ember` = *Fuse*, `Void → Heft` = *Collapse*) and the **10 Pure braids**
(same virtue twice) which are the specialist's payoff — *Verdict*, *Pyre*,
*The Long Argument*, *Perpetuity*, *Unmaking*…

Naming only 34 is deliberate: the named ones are discoveries to trade with other
players; the other 66 still work and still feel authored because Form and Payload
are each individually expressive.

### 4.2 Souring — the clock on everything

| State | Freshness | Effect |
|---|---|---|
| Fresh | 1.00 → 0.25 | Power scales 1.15× → 0.93× |
| **Overripe** | < 0.25 | **×1.6 power**, but braiding costs **6 Form** and vents a hazard |
| Soured (Cinder) | 0 | Power ×0.35 and it burns you 2 HP / 0.5 s until vented or displaced |

- **Still** grains (from terrain and props) last ~26 s.
- **Quick** grains (from living enemies) last ~13 s but are **1.35× stronger**.

So: *rob the room and be patient*, or *rob the thing currently biting you and be
fast*. That is the primary risk/reward axis, and it is present in literally every
acquisition.

### 4.3 Worked example of "multiple ways to solve"

A locked side-route behind a wall, with a fire-spitting Kettleback guarding it:

1. **Draw the Bind out of the wall** → it crumbles; walk through.
2. **Set Rot into the wall** → it rots away; costs a grain you were holding.
3. **Draw the Ember out of the Kettleback first** → it can no longer spit, and
   you now hold a quick Ember to blow the wall open with a *Slagfall*.
4. Ignore the wall; **Set Bind into the pit** on the other side of the room and
   walk the long way round.
5. Let the Kettleback die *with* its Ember and use the explosion it leaves.

All five are supported by the same three verbs and no special-cased content.

---

## 5. World design

Seven places; five on the ordinary route down. Each owns a **systemic pressure**
that changes what a good decision is — not a reskin, a rule.

| Region | Pressure | The rule it adds |
|---|---|---|
| **The Chalk Shallows** | *Tide* | A vain tide rises and falls on a 22 s cycle. Under it, held virtues sour ~4× faster and you take chip damage. Hold nothing long; fight high. |
| **Emberloom** | *Heat* | You continuously overheat near burning tiles. The only cooling is **drawing Ember out of the world** — which progressively turns the mill cold and dark. |
| **The Gnaw** | *Rot* | Sporewrights seed the floor; seeds mature into hazard and **seed again**. The arena degrades while you fight in it. |
| **The Hush Vault** | *Noise* | Enemies are dormant. Braiding is loud (34), Venting is louder (55), footfalls whisper (3). Cross the wake threshold and the whole floor comes for you. A build that fights quietly is a real build. |
| **The Glasswake** | *Drift* | Most floor has had its Heft sold: you slide. **Set Heft into the floor** to anchor a patch. Sirocco re-aims the wind every 15 s. |
| **The Assay** *(final)* | *Tithe* | Each phase **deletes a virtue from existence** — removed from your sockets, from props, from the draw table — for the rest of the fight. It takes the one you were using. |
| **Nulls' Row** *(secret)* | *Vain* | Nothing here has any virtue at all. Souring is doubled. You fight with exactly what you carried in. |

### 5.1 Room graph

Per region: a random walk over a small grid produces 7–11 rooms, plus 28%
extra edges so the map is a graph (loops, not a tree). Then:

- furthest room from the entrance → **Boss**
- one branch tip → **Vein** (virtue-dense, enemy-free: a deliberate "arm up" room)
- one fight room → **Vault** (a lock that opens only if you **Set** the region's
  chosen virtue into it — the puzzle room)
- one wall, somewhere, is secretly a **Margin**: it looks like wall, it carries
  Bind, and drawing that Bind out opens a hidden room with lore and loot.

Interiors carve door lanes first and are never built over, so a room is always
traversable however the obstacle blobs land.

### 5.2 Environmental storytelling

Lore is never delivered by a talking NPC. It arrives as:
- **Margin fragments** — the hidden rooms carry the region's written record.
- **The world's own state** — a room where every prop is already drained tells
  you someone got here first.
- **Vain hatching** — every tile you have stripped is drawn struck-through, so a
  late-run room is visibly a ledger of your own greed.
- **Boss codex entries**, unlocked only by meeting them.

---

## 6. Combat and the Director

### 6.1 Enemy design principle

Every creature is a *question about the Draw*, and every creature **carries a
virtue you can steal**. Killing it drops that virtue as a quick grain; drawing it
out first leaves a **hollowed** version — 30% weaker, 25% faster, panicking, and
worth nothing more. Rob it or kill it: you rarely get both.

Full designs in [BESTIARY.md](BESTIARY.md). Summary of the questions:

- **Kettleback** — will you take its Ember before it explodes, or leave the
  explosion in it as a weapon you can position?
- **Vainling** — cannot be damaged at all. Only *Setting* a virtue into it works.
  It is a price, not a fight, and it never blocks a door.
- **Cinderclerk** — replays *your own last braid* back at you. Having a favourite
  is punished by name.
- **Gnawl** — eats the props you were saving.
- **Hushbeetle** — invisible while you are quiet; the moment you are loud, so is it.
- **Marginalia** — writes new walls into the arena mid-fight (and they carry
  Bind, so you can draw them straight back out).
- **Pane Hound** — reflects straight-line Forms, teaching you to curve.

### 6.2 The Director (adaptive AI)

Two honest systems, both visible:

**Pressure.** Tracks damage taken, clear time and near-deaths over recent rooms
into a single `heat` value (0.15–1.0). It moves the **spawn budget only** —
never enemy stats. Fast, clean clears get you more to fight; a mauling gets you
fewer.

**Saturation.** Keeps a histogram of the **Payload** virtues you actually use.
When one exceeds 55% of your braids, new enemies begin arriving **saturated** in
it: they take 65% less from that virtue, and they wear its colour as a dashed
ring plus its glyph. The HUD prints *"the Vain is learning your ROT"*.

This is the anti-degeneracy system and the skill ceiling in one. The counter-play
is not "more damage", it is *change your sentence* — and because breadth is
already rewarded (Polyglot, The Index, achievements), players who learned the
matrix simply pivot. The `Witness` Mark opts out entirely, at the cost of 25%
more enemies.

### 6.3 Encounter variety

- 13 enemy types × elite variants × saturation variants
- Group creatures (Chalk Choir arrives as a linked trio and heals itself unless
  silenced — a puzzle rather than a health bar)
- Region pressure changes how the *same* enemy plays (a Stilt in the Glasswake
  charges across drifting floor; in the Shallows it charges while the tide eats
  your sockets)
- Procedural arenas mean no memorised encounter geometry

### 6.4 Bosses

Seven, each an argument about the core mechanic rather than a damage sponge:

| Boss | Region | The argument |
|---|---|---|
| **The Long Wader** | Chalk Shallows | You cannot reach the body. Its three legs are real creatures — kill them, *or take the Heft out of them*, which is faster and arms you. |
| **Warp & Weft** | Emberloom | Two shuttles sharing one burning thread; 60% damage reduction until an **edge-shaped Form** (Lance/Ray/Dashcut) physically crosses and cuts the thread. |
| **The Gnawmother** | The Gnaw | Eats the arena floor into pits, then hands back a virtue *you* have been favouring. The room shrinks as the fight grows. |
| **The Index** | Hush Vault | Records every braid it survives and is **92% immune to anything it has already recorded**; new braids do 1.6×. It is a boss you beat with vocabulary. |
| **Sirocco** | Glasswake | Redirects the drift every 3.4 s. Standing still is the mechanic; Setting Heft into the floor is the counter. |
| **The Assay** | The Assay | Three phases, each **tithing away** a virtue permanently — starting with the one in your hand. |
| **The First Blank** | Nulls' Row *(secret)* | Copies your live socket contents every 1.4 s and fights you with your own build. |

---

## 7. Progression

Full detail in [PROGRESSION.md](PROGRESSION.md). Three tiers:

1. **Within a room** — the virtues available and what you have left.
2. **Within a run — Marks.** One taken at each region boundary from 3–4 offers
   (27 in the pool). Explicitly playstyle-changing rather than numeric:
   *Ashblood* (cinders can no longer hurt you), *Holdfast* (Vent keeps socket I),
   *Hollow Pact* (half Form, +60% braid damage), *Tithe Pact* (lose one virtue
   forever, all others +25%), *Third Socket*, *Witness*, *Ferryman*…
3. **Across runs — the Ledger.** 15 permanent nodes bought with Tithe. These
   widen options, never raise numbers: start deeper, start holding a grain of
   your choice, four Mark offers instead of three, a reroll, seeded runs, the
   full braid codex, the door to Nulls' Row, and three cosmetics.

**Endgame:** three endings (Repay / Keep / Break — Break requires Nulls' Row),
then **ten Reckoning tiers** that raise enemy scaling and spawn budget, tracked
separately in the profile.

**Secrets:** Margins in every region, the Vault locks, the Vainling economy,
Nulls' Row, The First Blank, the hidden endings, and 28 achievements — most of
which are technique instructions in disguise (*"Fell a boss holding only still
grains"*, *"Fell The Index without repeating a single braid"*).

---

## 8. Difficulty, assists and accessibility

Accessibility is a design layer, not a menu tab. In particular:

- **Colour is never load-bearing.** Every virtue owns a distinct *glyph*, drawn
  on the grain, the socket, the tile, the prop, the pickup and the saturated
  enemy. Seven palettes ship, including protanopia/deuteranopia/tritanopia sets
  and a monochrome-plus-glyphs mode.
- **Souring** can be slowed 35% or disabled outright — this changes the pace, not
  the depth, and locks nothing out.
- **Game speed** 50–100% scales the entire simulation.
- **Extra Form** +50% / +100%.
- **Aim assist** 0–100% widens the Draw cone and biases toward valid sources.
- **Hold vs toggle** for Draw; Shift-hold vs toggle for Set.
- **Screen shake** and **flashes/bloom** are independent 0–1 sliders; 0 flash
  gives a photosensitivity-safe presentation and disables additive blending.
- **Audio captions** print important sounds as text (a boss winding up, a virtue
  souring, "cinder — vent!").
- **Four keyboard layouts** including a one-handed left layout; gamepad; touch.
- **No achievement, ending or unlock is gated behind any assist being off.**

---

## 9. Audio design

Everything is synthesised at runtime — the soundtrack ships as **zero bytes** of
audio data.

**Score.** Seven themes, one per region, each defined by root, mode, tempo and
timbre: *Tideline* (D dorian, 62 bpm), *Warp and Weft* (E phrygian, 104),
*The Chewing Song* (A harmonic minor, 86), *The Index Hums* (C whole-tone, 50),
*Unweighted* (G pentatonic, 92), *Ledgerfall* (F chromatic, 118), *Nothing Sings*
(40 bpm, almost silence).

Each theme is played by **four layers** whose gains follow gameplay:
`drone` (always) · `pulse` (enters with threat) · `motif` (loudest when the room
is calm *or* a boss is present) · `percussion` (real danger only). Because it is
generated, intensity changes are seamless — there is no loop point to wait for.

**SFX.** ~30 patches grouped by *meaning*: "I took a virtue" and "I lost one"
deliberately share no timbre, register or envelope. Draw-take pitch encodes
*which* virtue arrived (a ten-note scale). Each of the ten Forms has its own
attack voice, so you can identify your own braid with your eyes shut.

---

## 10. Art direction

**Inked world, seen from inside it.** The game renders first person: eye height
0.92 units on a floor plan of 1-unit tiles, walls extruded to 2.2, a banded sky
whose horizon is exactly the colour the fog fades distant geometry into, and the
paper grain and vignette of the original 2D pass still laid over the whole thing.

**The viewmodel is the fiction.** A Blank has no hands and carries no weapon, so
there is no gun on screen — only the two virtues you are currently holding,
turning in the air where hands would be, slot I left and slot II right, swaying
against your own footfalls. When one goes overripe it strobes in the corner of
your eye. It is the weapon model, the ammo counter and the theme, all at once,
and it cost one function.

The same renderer draws the **third-person diorama** on request — a shallow tray
of world seen from a fixed three-quarter angle, lit like a model on a table. Flat-shaded low-poly
volumes, one warm key light from the upper left, a cool sky term, the region's
own darkness bouncing up from below, a rim in the region's accent colour, and
distance fog that swallows the room's far edge. Over the top of all of it sits
the original 2D pass: paper grain, vignette, and every word of UI. It is a
ledger's world, built out of blocks, photographed under a desk lamp.

**Nothing is authored outside the code.** Every mesh — 24 props, 14 creatures,
7 bosses, the player, the ten virtue glyphs — is generated at boot from
primitives (boxes, tubes, low-poly ellipsoids, extruded plates) by
`render/models.js`. That is why 3D cost the project ~80 KB and zero asset files.

Creatures are **multi-part and animated**: the Kettleback's lid lifts before it
spits, the Gnawl's jaws chew independently, the Driftmoth's wings beat, the
Hushbeetle's carapace snaps open the instant the Vault hears you, the Stilt's
legs stride. Silhouette animation is what sells a shape at this size.

The art rules exist to serve legibility, and all of them survived the move to 3D:
- walls are extruded blocks with a bright lit top, and every floor tile beside
  one is darkened by a baked contact shadow, so height reads instantly
- a tile that still holds a virtue is tinted toward that virtue **and** carries a
  slowly spinning, shape-coded token above it
- a drained tile is darkened and struck through, like a cancelled ledger line
- hazards are raised, emissive plates — they never share a colour *or a height*
  with a floor you can stand on
- player effects are solid; enemy effects carry a dashed white ring
- the player is drawn as an actual hole — a matte-black volume with a chalk ring
  at the shoulder — with the virtues they are borrowing orbiting where organs
  would be
- everything that moves gets an inverted-hull ink outline

**A flat renderer ships alongside it.** The original top-down 2D presentation is
a settings toggle and the automatic fallback when WebGL is unavailable. Both draw
the same simulation; neither is a different game.

---

## 11. Tuning reference

| Quantity | Value |
|---|---|
| Player Form | 100 (+20/+20 Ledger, ×1.5/×2 assist) |
| Move speed | 205 px/s (×0.55 while drawing, ×0.7 while beaming) |
| Base braid damage | 17 × power × modifiers |
| Braid cooldowns | 0.42 s (Lance) → 1.1 s (Rift) |
| Draw times | 0.34 / 0.46 / 0.82 s (prop / terrain / enemy) |
| Vent i-frames | 0.42 s (0.84 with *Flinch*) |
| Sour rate | 1/26 per s (still), 1/13 (quick) |
| Overripe | < 0.25 freshness: ×1.6 power, 6 Form per braid |
| Enemy HP scaling | ×(1 + 0.22 × depth) × (1 + 0.18 × Reckoning) |
| Spawn budget | (3 + 0.8 × depth) × (0.75 + 0.55 × director heat) |
| Saturation trigger | favourite payload > 55% of braids |
| Tile / room / view | 24 px · 40×26 tiles (960×624) · 960×540 |
| Simulation | fixed 120 Hz, max 6 steps per frame |

---

## 12. Monetisation

**Position: the game is sold once, or given away. Nothing in it is for sale.**

- No pay-to-win: nothing purchasable touches damage, health, drop rates, spawn
  rates, souring, or the Ledger.
- No gambling: no loot boxes, no crates, no randomised purchases, no currency
  bought with money. The only currency, Tithe, is earned by playing and spent on
  a visible, fixed-price, non-random list.
- No ads, no telemetry, no account, no online requirement, no energy timers,
  no FOMO events.
- The only permissible commercial content is **cosmetic**: alternative outlines
  for a character who is definitionally empty (*Chalkbound*, *Inkfall*,
  *Gilt Margin*), palette variants, and the shipped colourblind palettes are
  **never** cosmetic — they are accessibility and always free.
- In this build all three cosmetics are unlockable with in-game Tithe.

---

## 13. Risks and mitigations

| Risk | Mitigation |
|---|---|
| 100 braids is too much to learn | Only 2 inputs; the HUD names the current braid and describes it in a sentence, live, before you fire |
| Players strip a room and are left unarmed | Enemies always carry virtues; every region seeds terrain virtues; the *Reclamation* Mark refills props; Vein rooms exist as guaranteed re-arming |
| "The world learns" reads as rubber-banding | Saturation only affects new spawns, is drawn on the enemy, is announced in the HUD, and can be opted out of with a Mark |
| Souring feels like a punishment timer | Overripe makes the clock a *weapon*; assists can slow or remove it entirely |
| Terrain editing lets players break rooms | Door lanes are carved first and never built over; bosses ignore terrain collision; pits maim rather than kill |
