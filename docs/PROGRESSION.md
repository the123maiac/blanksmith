# Progression systems

Three loops, deliberately different in *kind*. The short loop changes what you
are holding, the medium loop changes what a good decision is, and the long loop
changes how many kinds of run are available to you at all.

---

## 1. Within a room — the virtue economy

The only "inventory" is two sockets and a clock. This is where 90% of decisions
live:

- take the **quick** grain off the thing attacking you (1.35× power, spoils in
  13 s), or the **still** grain out of the wall (26 s, safe, but the wall is gone)
- hold to **overripe** for ×1.6 and pay 6 Form per braid
- **Vent** to dodge and lose everything, or eat the hit and keep the build
- **Set** a grain back into the world to solve a problem instead of spending it
  on damage

No numbers go up here. What changes is *what is available*, and you are the one
who spent it.

---

## 2. Within a run — Marks

One Mark is taken at every region boundary, chosen from **3 offers** (4 with the
*Wider Choice* Ledger node), drawn from a pool of **27**, weighted 6 : 3 : 1.2 by
rarity. Refusing is always an option and is its own kind of run.

The design rule: **a Mark must change what you do, not what your numbers are.**
Roughly a third of them are outright downsides traded for power.

### Souring
| Mark | Effect |
|---|---|
| **Slow Hand** | Virtues sour 30% slower |
| **Grasping** | Sour 40% faster, but every grain is 45% more potent |
| **Ashblood** | Cinders and overripe braids no longer hurt you — the gamble becomes free |
| **Thrift** | Braiding spends 30% less freshness |

### The Draw
| Mark | Effect |
|---|---|
| **Quick Fingers** | Draw 28% faster from everything |
| **Long Reach** | Draw range +45% — rob a room before entering the fight |
| **Twinned Draw** | 30% chance every Draw yields a second grain |
| **Gravecall** | Enemies you drained still drop their virtue on death (rob them twice) |

### Braids
| Mark | Effect |
|---|---|
| **Fluency** | Cooldowns −15% |
| **Purist** | Pure braids +55% |
| **Polyglot** | Every *new* braid this run permanently adds +2% damage to everything |
| **Second Saying** | Every fourth braid fires twice |

### Venting
| Mark | Effect |
|---|---|
| **Bellows** | Vent hits 60% harder |
| **Holdfast** | Vent keeps socket I — dodge without losing the good half |
| **Flinch** | Vent invulnerability doubled (0.42 → 0.84 s) |

### Body
| Mark | Effect |
|---|---|
| **Lightfoot** | +12% speed, 30% less drift |
| **Third Socket** | A third slot; Swap becomes a three-way rotation *(needs Ledger)* |
| **Vesselwork** | +30 Form, restored now |
| **Quietness** | Half noise — the Hush Vault stays asleep far longer |

### Pacts (the interesting ones)
| Mark | Effect |
|---|---|
| **Hollow Pact** | Maximum Form halved; braids deal +60% |
| **Tithe Pact** | One random virtue can never be drawn again this run; all others +25% potency |
| **Standing Debt** | Start every room with both slots full of random quick grains, already half soured |
| **Witness** | Enemies never arrive saturated against you — but arrive 25% more numerous |

### World
| Mark | Effect |
|---|---|
| **Cartomancy** | The map reveals Veins, Vaults and Margins on entry |
| **Reclamation** | Drained props slowly refill; a stripped room becomes strippable again |
| **Ferryman** | Pits no longer hurt; you drift across them |
| **Harvest** | Clear a room undamaged → a free grain |

### Example build identities that emerge

- **Overripe gambler** — Grasping + Ashblood + Bellows. Everything you hold is
  nearly rotten and hits like a truck; Vent is your reload.
- **Librarian** — Polyglot + Third Socket + Witness. Never repeat a braid, refuse
  to be countered, snowball a global damage multiplier. Trivialises The Index.
- **Robber baron** — Long Reach + Quick Fingers + Twinned Draw + Reclamation. You
  never fight the room, you *audit* it from outside and leave with everything.
- **Glass cannon of the Row** — Hollow Pact + Flinch + Holdfast. 50 Form, +60%
  damage, and a dodge that keeps your Form slot.

---

## 3. Across runs — the Ledger

Permanent, bought with **Tithe** (earned ~8/room, ~90+/boss, ×1.6 on a win).
Fixed prices, visible list, no randomness, no purchases with real money.

The rule: **Ledger nodes widen the option space; they do not raise numbers.**
(The two Form nodes are the deliberate exception, and they are small.)

| Node | Cost | Effect |
|---|---|---|
| A Third Socket | 240 | Unlocks the *Third Socket* Mark |
| Pocketed Grain | 120 | Start every descent holding one still grain of your choice |
| Thicker Outline | 150 | +20 starting Form |
| Thicker Still | 320 | +20 more *(needs Thicker Outline)* |
| Wider Choice | 260 | Four Mark offers instead of three |
| Second Thoughts | 200 | One Mark reroll per descent |
| The Emberloom Stair | 180 | Begin a descent at depth 2 |
| The Gnaw Chute | 300 | Begin at depth 3 |
| The Vault Door | 420 | Begin at depth 4 |
| **Nulls' Row** | 500 | Opens the secret region — if you have filled a Vainling |
| The Complete Index | 220 | The Codex lists braids you have never thrown, so you can plan |
| Seeded Descent | 90 | Type a seed word; the same words make the same Vain |
| Cosmetic — Chalkbound | 60 | Appearance only |
| Cosmetic — Inkfall | 60 | Appearance only |
| Cosmetic — Gilt Margin | 140 | Appearance only |

---

## 4. Endgame

### The three endings
Reaching the Assay and felling it presents a choice, not a cutscene:

- **Repay** — push it all back. The world becomes violent and alive; you cease.
  *This is the ending that begins the next Reckoning.*
- **Keep** — become the engine. The assessing continues, with you inside it.
- **Break** — only available if you have been to **Nulls' Row**. Unmake the
  ledger so that nothing was ever owed, including you.

### Reckoning (post-game ladder)
Ten tiers. Each raises enemy HP and damage by 18–22% and adds to the spawn
budget, and is recorded separately in the profile (`bestReckoning`). Reckoning is
chosen at the end screen after any win — it is the "one more, but properly" loop.

### Secrets and achievements

**28 achievements**, most of which are techniques written as goals:

- *Charity* — fill a Vainling
- *In the Margin* — find a hidden room by drawing the Bind out of a wall
- *Nothing Wasted* — clear a whole region without venting once
- *Playing With Cinders* — braid ten times with an overripe grain
- *Never Said Twice* — fell The Index without repeating a single braid **(hidden)**
- *Frugal* — fell a boss holding only still grains
- *Talked Past* — leave a fight room with every enemy still alive
- *Specialist* — five different Pure braids in one descent
- *The Whole Margin* — read fifteen fragments of the Vain
- *Unmade* — break the Assay **(hidden)**

Hidden achievements display as sealed entries, so the Codex shows you *how many*
secrets remain without spoiling them.

**Other secrets:** the Margin in every region; the Vault locks; the Vainling→
Nulls' Row chain; The First Blank; the third ending; and the fact that the
Cinderclerk and The Index both run the player's own braid code — which players
discover by watching a boss use a braid they invented.

---

## 5. Pacing targets

| Beat | Target |
|---|---|
| First Draw | < 15 s from run start |
| First complete braid | < 40 s |
| First "the world lost something" moment | first room (draining a prop is visible) |
| First Mark | ~4 min (end of region 1) |
| Saturation first appears | ~6–8 min, if the player has a favourite |
| First boss | ~4 min |
| Full descent | 18–25 min |
| First Ledger purchase | end of run 1 or 2 |
| Nulls' Row | run 6–10 |
