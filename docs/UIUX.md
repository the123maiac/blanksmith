# UI / UX design

---

## 1. The governing rule

The HUD answers exactly five questions, in the order a player asks them
mid-fight. Anything that does not answer one of those is peripheral and is
drawn dim.

| # | Question | Where |
|---|---|---|
| 0 | What am I pointing at, and can I take it? | **Crosshair**, centre — it opens, colours and names the virtue |
| 1 | What am I holding, and is it about to go off? | **Viewmodel** in front of you, plus the sockets bottom centre |
| 2 | What happens if I press Braid *right now*? | **Braid name + one-line description**, above the sockets |
| 3 | How dead am I? | **Form bar**, bottom left, plus damage-direction arcs |
| 4 | What is this region doing to me? | **Pressure meter**, top left, labelled |

### 1.1 The crosshair is the interface

In first person the crosshair does the job the aim cone did top-down, and does
it better because it is unambiguous:

- **closed** — nothing takeable in range
- **open, tinted** — a virtue is there; the reticle takes the virtue's colour,
  prints its glyph, its name, and what is holding it (*HEFT / Wader Leg*)
- **ringed** — a Draw is in progress; the ring fills as it drains
- **special cases are spelled out** rather than left as a failed input:
  *VAINLING — nothing to take / Shift + fire to put something in*, and
  *hollow — already taken* for a creature you have already robbed

All centre-screen text is stroked in near-black before it is filled, because it
is drawn on top of whatever you are aiming at.

**Damage direction.** Being hit from behind is a first-person-only problem, so
each hit paints a short arc around the crosshair at the attacker's bearing
relative to your facing, fading over a second.

Everything else — minimap, region title, boss bar, enemy counter — is
peripheral vision furniture.

---

## 2. Screen layout

```
┌────────────────────────────────────────────────────────────────────────┐
│ The Chalk Shallows                    ▁▁▁▁ Boss Name ▁▁▁▁      ┌────┐  │
│ a tideflat of bones that were never…      ▓▓▓▓▓▓▓▓▓░░░░░       │map │  │
│ TIDE ▓▓▓▓▓▓▓░░░░░░░  get high            cut the thread…       └────┘  │
│                                                                        │
│                                                                        │
│                          [ the room, camera-followed ]                 │
│                                                                        │
│                                                                        │
│                    the Vain is learning your ROT                       │
│                                                                        │
│                          Lance of Burn                                 │
│           A thin line that pierces everything on it. Sets the…         │
│                       I·FORM        II·PAYLOAD                         │
│ FORM 78/100             ┌────┐      ┌────┐                             │
│ ▓▓▓▓▓▓▓▓▓▓▓░░░░         │  ⌃ │      │  △ │                  3 left    │
│                         │QUICK│      │STILL│                            │
│                         └▓▓▓░┘      └▓▓▓▓▓┘                            │
└────────────────────────────────────────────────────────────────────────┘
```

### 2.1 Sockets

The single most-read element. Each socket shows:

- the virtue's **glyph** (shape-coded, not just coloured), large
- a **freshness bar** draining left-to-right along the bottom edge
- **QUICK / STILL** — the source, because it changes both power and clock
- **CINDER** in ember-orange when soured
- a **pulse and white-strobe** when overripe, i.e. when the gamble is live
- the labels `I · FORM` and `II · PAYLOAD` above them — the grammar is never
  something you have to remember

Empty sockets are dashed circles, not blank space, so "you have nothing" reads as
a state rather than as a rendering failure.

**The panel fades to 34% opacity when the player character is behind it.** Rooms
are taller than the viewport, so this happens often; hiding the character is
never acceptable, and moving the HUD would break muscle memory.

### 2.2 Live braid readout

The braid name and a plain-English sentence describing what it does are printed
above the sockets and update the instant either socket changes. Named braids
print in gold; systemic ones in chalk. This is the entire tutorial for a
hundred-entry matrix: you never memorise it, you read it.

### 2.3 Pressure meter

Labelled with the region's pressure (`TIDE`, `HEAT`, `NOISE`, `DRIFT`, `ROT`,
`TITHED`, `VAIN`), coloured with that region's accent, and annotated with a short
imperative when it matters — *"get high"*, *"draw Ember out of something"*,
*"asleep" / "awake"*, or the list of virtues the Assay has deleted.

### 2.4 Director transparency

When saturation is active the HUD prints **"the Vain is learning your ROT"** in
that virtue's colour, and every affected enemy wears a dashed ring in the same
colour plus its glyph. The adaptive system is never a hidden hand.

### 2.5 Boss framing

Name, single bar, and **phase pips** cut into the bar so you can see the next
phase coming. Boss-specific coaching prints under the bar exactly while it is
actionable — *"out of reach — take the Heft out of its legs"*, *"cut the thread
with an edge (Lance · Ray · Dashcut)"*.

### 2.6 Minimap

Room-grid, top right. Visited rooms are bright, cleared rooms dim, current room
outlined. Special rooms are colour+position coded: Boss magenta, Vein gold, Vault
violet, Margin green. Unvisited-but-adjacent rooms show as faint outlines, so the
map is a decision tool rather than a record.

---

## 3. In-world signage

The canvas carries as much UI as the HUD does:

### Touch (iPhone and iPad)

There is no pointer lock on iOS, so on a phone touch is not a fallback — it is
the input. The layout is the mobile-shooter standard, adopted because it is
standard and therefore already in the player's hands:

| Region | Role |
|---|---|
| Left half | A **floating** movement stick that materialises wherever the thumb lands. Fixed pads have to be found by feel; a floating one never does. |
| Right half | Drag to look, one-to-one, scaled into the virtual screen so a swipe turns you the same amount on a 6" phone and a 13" iPad. |
| Buttons | DRAW, BRAID, VENT, SET, SWAP, pause — arranged as an arc into the bottom-right corner where the thumb rests, and **owning any touch that starts on them** so firing never steals the camera. |

Everything is tracked per touch identifier, so moving, looking and firing
simultaneously is three fingers and works. Button hit targets stay above 44 pt at
every tested size, safe-area insets keep them off the notch and the home
indicator, and the touch layer stands down entirely while a menu is open so a tap
on "Resume" is never eaten by the look zone.

### Looking around is a first-class design problem

A browser game cannot assume pointer lock. Embedded panels and iframes without
`allow="pointer-lock"` refuse it, and a first-person game that silently cannot
turn is broken rather than degraded. So the game detects the capability and
presents two schemes:

| Pointer captured | Not captured |
|---|---|
| Ordinary infinite mouse-look. | A central **dead zone** in which the mouse aims one-to-one, which is what precision needs. Outside it the cursor stops being a position and becomes a **rate** — hold it out there and you keep turning, with chevrons around the crosshair showing direction and speed. |

The OS pointer is hidden over the game surface in first person either way, and
returns over menus. With or without capture, an arrow drifting across an FPS is
a second, wrong reticle — and once it is invisible, the steering feedback has to
live at the crosshair rather than at the pointer, which is where the player is
looking anyway.

The two must never overlap, and this is the subtle part: any movement that
*touches* the outer margin contributes no one-to-one delta at all. Without that
rule, pulling the cursor back from the margin unwinds precisely the rotation the
margin just earned, and the player can never turn further than half a screen
width — which is exactly the bug this scheme was built to fix. The cursor is
drawn as a small ring with a direction tick when it is steering, so the mechanic
is visible rather than mysterious, and both arrow keys and a gamepad stick turn
unconditionally as a third path.

In 3D these become physical objects in the scene: a virtue glyph is a small
extruded shape slowly turning above the thing that holds it, a saturation ring is
painted on the floor around the enemy, and a hazard is a raised, glowing plate
you can see is not a floor. The camera is fixed-angle (tilt and distance are
adjustable, rotation is not) so that every one of these signals sits in the same
place on screen every time — the same reason the HUD does not move.

| Signal | Meaning |
|---|---|
| Glyph on a tile / prop / pickup | it still holds that virtue — you can take it |
| Struck-through hatching on a tile | drained; there is nothing here any more |
| Prop drawn in grey with a diagonal strike | drained |
| Dashed ring + glyph on an enemy | saturated against that virtue |
| Gold aura | elite |
| Small glyph floating over an enemy | the virtue it is carrying |
| Dashed expanding circle | an enemy attack (player attacks are solid) |
| Dashed circle around a lock | Vault; the glyph inside names the required virtue |
| Concentric white rings | the way down, after a boss |

Player-owned and enemy-owned area effects are distinguished by **line style**
(solid vs dashed white overlay), not only colour — a requirement for the
monochrome palette to remain playable.

---

## 4. Menus

All out-of-game UI is **real DOM**, not canvas-drawn: focusable buttons,
selectable text, native scrolling and keyboard navigation, which means screen
readers work with zero extra effort and the browser's own zoom does something
sensible.

- **Title** — Continue Descent (disabled when there is no suspended run), New
  Descent, The Ledger, Codex, Settings, How to Play, plus a one-line lifetime
  stat readout.
- **How to Play** — the full control table plus the three rules that are not
  obvious (virtues sour, what you take the world loses, everything is watching).
- **Settings** — generated from a schema, so new options never need UI work.
  Grouped Display / Comfort & Accessibility / Audio / Controls, with a hint line
  under every option that has a consequence.
- **The Ledger** — card grid; owned nodes dimmed, locked nodes dashed with their
  prerequisite named.
- **Codex** — tabbed: Virtues (all three roles of each), Braids (discovered ones,
  with a throw count; sealed placeholders otherwise), Creatures, Bosses, The
  Vain, Marks of Note. Undiscovered entries render as `— — —` so the *shape* of
  what you are missing is visible.
- **Pause ("Held")** — seed, depth, exactly what is in your sockets and how fresh,
  every Mark you have taken with its full text, and run stats.
- **Marks** — three or four cards; refusing is a card too.
- **End** — the ending prose, then "the account": seed, depth, time, virtues
  drawn, braids thrown, things unmade, props stripped, Marks taken, Tithe earned.

Toasts (top centre, 4.4 s) carry lore fragments and world events; a separate
caption line at the bottom carries **audio captions** when enabled.

---

## 5. Onboarding

No tutorial level, no forced prompts, no popup that stops the game.

1. Room one has **no enemies** and several props with glowing virtue glyphs. The
   only interesting verb is Draw.
2. The empty-socket HUD literally instructs: *"empty — hold Draw on something
   that still has a virtue"*.
3. The instant one socket fills, the readout says *Raw Lance — half a braid. It
   works, barely.* — which teaches that two is better than one without a line of
   tutorial text.
4. The first drained prop turns grey and gets struck through in front of you:
   the "the world lost that" lesson lands visually, not verbally.
5. Souring teaches itself: the first grain you hold too long strobes, then
   burns you for 2. The How to Play screen is there for players who want the
   rules stated.

---

## 6. Accessibility as UX

| Need | Provision |
|---|---|
| Colour vision | 7 palettes (3 dichromat-safe, 1 monochrome); **every virtue is shape-coded** everywhere it appears, not just in the HUD |
| Photosensitivity | Flash slider to 0 disables additive blending, bloom and screen flashes entirely |
| Motion sensitivity | Independent screen-shake slider; `prefers-reduced-motion` respected in CSS |
| Motor | Hold-vs-toggle Draw; Shift-hold-vs-toggle Set; look sensitivity 0.2–3×; invert-Y; aim assist 0–100% (third person / flat); game speed 50–100%; four key layouts including one-handed; full gamepad; touch |
| Motion sickness | FOV 60–100°; head bob down to zero; screen shake is angular and independently disabled; or drop to the third-person or flat view, which are the same game |
| Reaction time / difficulty | Game speed, Extra Form (+50/+100%), souring slowed or off — **none of which lock any achievement, ending or unlock** |
| Hearing | Audio captions for gameplay-critical sounds; nothing is audio-only |
| Reading | Three interface sizes; serif body text at generous line height; no timed text |
| Cognitive | Pause anywhere; the Codex is fully readable mid-run; the pause screen restates your entire build in words |
