# Future expansion ideas

Ordered by how much they extend the *core* mechanic rather than by how much
content they add. The test for any idea below: **does it create a new reason to
think about what you take, or is it just more stuff?**

---

## Tier 1 — extends the core

### 1. Debt
Braid without holding anything and you may **borrow** a virtue on credit. It
works immediately at full power, but the Vain records it: after 60 seconds a
**Collector** spawns and follows you between rooms until you pay it back by
Setting that virtue into it. Unpaid debts compound. This makes "I have nothing
and I need something now" a decision rather than a failure state, and gives the
Tithe fiction a mechanic that is *about* the Tithe.

### 2. Impressions
A virtue drawn from a *specific kind of thing* carries a faint memory of it.
Ember drawn from a Kettleback flares in five directions; Ember drawn from a
brazier burns longer; Ember drawn from a Warpling's thread moves. Same virtue,
same braid, different texture — 10 virtues × ~8 source archetypes without
touching the matrix.

### 3. Giving
The inverse verb. Set a virtue into a *hollowed* enemy and it becomes briefly
yours: a Kettleback you gave Ember back to fights for you until the grain sours.
Recruitment as a use of the resource you were going to spend on damage anyway.

### 4. The Second Ledger
A post-*Break* meta layer. Because you unmade the ledger, virtues in a
Break-run are **unowed**: they never sour, but they also cannot be held — every
draw must be spent within four seconds. An entire alternate economy from
inverting one rule.

---

## Tier 2 — content that uses the systems already built

### 5. Two bosses per region
Designed, not built. Each region picks one of two on entry, so the finale is not
memorised. The second sketches:

- **Shallows: The Kettle Choir** — a hundred Kettlebacks fused into a tide organ;
  drawing Ember from any part of it makes the rest of it louder.
- **Emberloom: The Shift** — a fight against the mill's *schedule*: waves of
  Cinderclerks with a clock you can slow by taking Swift out of the machinery.
- **Gnaw: The Second Stomach** — you are swallowed; the arena is inside something
  and its walls carry Rot you can draw to make an exit.
- **Vault: The Errata** — a Marginalia swarm that rewrites the arena into a maze
  faster than you can un-write it.
- **Glasswake: The Pane Choir** — a wall of mirrors; every straight-line Form
  comes back, so the whole fight is Ricochet, Bloom and Rift.

### 6. Region 6: The Weighing Floor
Between Glasswake and the Assay. Pressure: **assessment** — the room continuously
values what you are holding and spawns enemies *proportional to the value of your
current build*. Play poor and it is easy; play rich and it is a war. A region
that mechanically argues with your own greed.

### 7. Region 7: The Long Wet
The harbour before it was drained, reached only through a Margin in the
Shallows. Pressure: **abundance** — everything has a virtue, all of them are
still, and the sheer choice is the difficulty. A nostalgia region that plays as a
puzzle box.

### 8. Reckoning modifiers
The ladder currently scales numbers. Give each tier a rule instead:
R2 props start drained · R3 enemies draw *from you* · R4 doors close behind you ·
R5 the Director starts pre-saturated · R7 one virtue is tithed at the start ·
R10 nothing sours, and nothing can be drawn twice from the same room.

---

## Tier 3 — modes

### 9. Daily Seed
One seed word a day, shared by everyone, one attempt, local scoreboard with an
exportable file. No servers, no accounts — a text string is the entire
infrastructure.

### 10. The Long Argument (endless)
Regions cycle with escalating pressure combinations (tide *and* drift; noise *and*
heat). Score is **distinct braids thrown**, not depth — which makes the leaderboard
a vocabulary contest, exactly matching what the game already teaches.

### 11. Assay Mode (puzzle)
Hand-built rooms with a fixed set of virtues and one exit. No combat. "You have
one Bind and one Heft. Cross this." The mechanic is strong enough to carry a
puzzle game and this would be the demo that proves it.

### 12. Co-descent (two players)
Two Blanks, four sockets, one world to strip. The interesting part is not
co-operation, it is **competition for a shared finite resource** — the friend who
drew the wall you were about to draw. Local first (one keyboard + one gamepad),
because the design does not need netcode to be interesting.

---

## Tier 4 — platform and community

- **Tauri desktop build** and Steam Deck verification (the payload is already the
  whole game).
- **Braid naming**: players name the 65 unnamed braids locally and export a name
  file; curated names ship in later patches, credited.
- **Seed sharing** with a run summary card (seed, ending, Marks, tithe) rendered
  from the existing end-screen data.
- **Mod surface**: the virtue, region, enemy, mark and achievement tables are all
  plain data objects on `window.BLANKSMITH`. A documented JSON overlay format
  would make custom virtues a weekend project for a player, and the Form ×
  Payload matrix means one new virtue adds *twenty* new braids.
- **Local-only telemetry** the player can export, so tuning never requires
  collecting anything from anyone.

---

## Deliberately rejected

Kept here because the reasons are load-bearing:

- **A weapon slot.** Anything you can use without having taken it from the world
  eats the entire premise.
- **Healing items.** Health is meant to be recovered by *using the Void payload
  on a living thing*, i.e. by stealing. A potion would be a stolen good with no
  victim.
- **Permanent stat upgrades in the Ledger.** Two small Form nodes are the
  compromise already; more would turn a game about decisions into a game about
  grinding.
- **Ability cooldowns as the pacing tool.** Souring is the clock. Two clocks
  compete and the weaker one wins by being simpler.
- **A talking companion.** The Vain has nobody left in it. That is the point.
