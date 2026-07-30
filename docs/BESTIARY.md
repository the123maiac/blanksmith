# Bestiary — enemy and boss design

Design rule for every creature in this game:

> **It must ask a question about the Draw, and it must carry an answer.**

Every enemy holds a virtue. **Kill it** and it drops that virtue as a *quick*
grain (strong, spoils fast). **Draw it out first** and you get the grain
immediately — but what is left is a **hollow**: 30% weaker, 25% faster, panicked,
and worth nothing more when it dies. You rarely get both. That single trade is
the combat economy.

---

## 1. Enemies

### Stilt · *Chalk Shallows* · Heft
A wading bird on brittle chalk legs. Orbits at 150 px, then telegraphs for
0.55 s and charges in a dead straight line at 460 px/s.
**The question:** it is the game's introduction to drawing from something that is
moving toward you. **The answer:** take its Heft and the legs cannot hold the
rest of it up — and you are now holding the Slam Form.

### Kettleback · *Chalk Shallows, Emberloom* · Ember · heavy
A squat shelled thing that boils. Advances slowly, spits a five-shot fan of
embers every 2.6 s. **If it dies still full, it detonates** in a 78 px ring.
**The question:** the explosion is a resource. Do you take its Ember (defusing
it, arming yourself) or leave it loaded and *position* it near something else?

### Chalk Choir · *Chalk Shallows, Gnaw, Hush* · Hush · arrives as 3
Three linked heads that sing. Every 2.2 s each head heals its siblings by 7 and
fires. **A silenced head stops healing.**
**The question:** a health bar you cannot out-damage, only out-*think*. Silence
the group (any Hush payload), or kill them close enough together that the heals
cannot keep up.

### Warpling · *Emberloom, Gnaw* · Swift
A loom shuttle still running its errand. Sprints in straight lines at 250 px/s,
re-aiming every 1.2 s, **laying a burning thread behind it** that lingers 2.2 s.
**The question:** the arena fills with its trail. Kill it early or fight in the
scribble it leaves.

### Cinderclerk · *Emberloom, Hush, Assay* · Glim
A hunched figure with a ledger. Every 2.8 s it **audits**: it fires *your own
last braid* back at you at 55% power, through the same code path you use.
**The question:** do you have a favourite? It will teach it to the room. Silence
stops the audit entirely.

### Gnawl · *The Gnaw* · Rot
A mouth that grew legs. **It prefers scenery to people** — it seeks out props and
eats them, healing 16 and permanently removing that prop from the room.
**The question:** the thing you were saving to draw from is a timer now.

### Sporewright · *The Gnaw* · Bind
Keeps its distance and **plants**. Seeds mature into hazard tiles after 3.2 s and
then seed again.
**The question:** a Sporewright fights you three rooms from now. Ignoring it is a
real choice with a real, compounding cost.

### Hushbeetle · *Hush Vault, Glasswake* · Hush
Punctuation with legs. While the Vault is quiet it is **8% opaque and inert**.
Cross the noise threshold and it wakes, becomes visible, and lunges at 380 px/s.
**The question:** inverted stealth — you are not hiding from it, you are choosing
whether to introduce yourselves.

### Marginalia · *Hush Vault, Assay* · Bind
Annotations that outlived their book. Every 2.4 s they **write a five-tile wall**
between themselves and you, mid-fight.
**The question:** the arena is being edited by someone else. Their walls carry
Bind, so you can draw them straight back out — which is the game teaching you
that its own terrain rules apply to the enemy too.

### Driftmoth · *Glasswake* · Heft
Carries stolen weight in its abdomen and drops it nowhere in particular. Circles
you, and **converts floor tiles to drift** as it passes.
**The question:** the ground under the fight is being taken away while you fight.

### Pane Hound · *Glasswake, Assay* · Edge
Glass that learned to run. Pounces at 430 px/s. **Reflects straight-line Forms.**
**The question:** Lance and Ray are the two most reliable Forms in the game. This
is the creature that says *not here*.

### Vainling · *everywhere* · **no virtue** · optional
A hole with intent. **9999 HP, immune to all damage.** It drifts toward you and
its presence sours everything in your sockets at 0.22/s within 110 px.
**The question:** the only thing that works is **Setting** a virtue *into* it —
paying it. Filling one kills it, pays out a rich still grain, and is a
prerequisite for the secret region.
It never blocks a door: it is a price, not a fight.

### Hollowman · *Nulls' Row* · no virtue
Someone from the Row who agreed to the Tithe and kept the shape of agreeing.
**Mirrors your own movement, delayed by ~0.3 s**, and closes.
**The question:** in a region with nothing to draw, the enemy is your own
footwork.

### Wader Leg · *boss part* · Heft
Not a creature — a load-bearing limb, planted, that stomps where you are *going*
rather than where you are. Drawable, killable, and the reason the Long Wader
fight works at all.

---

## 2. Bosses

Each boss is an argument about the core mechanic. None of them is a bigger
version of anything.

### The Long Wader — *that which is still waiting for the fish*
**Chalk Shallows · 620 HP · 2 phases**

The body is above the weather; only three legs are in the arena with you. While
two or more legs are standing, the body takes **85% reduced damage**. A leg stops
counting when it dies **or when you draw its Heft out** — which is faster,
cheaper, and hands you the Slam Form.

Legs telegraph and slam at your *predicted* position (0.45 s lead). Drop to one
leg and the whole body comes down for 6.5 s: a huge, thrashing, fully vulnerable
window, after which it grows new legs. Phase 2 (50%) spawns a Chalk Choir.

*The lesson: your ability to disarm is more important than your ability to
damage.*

### Warp & Weft — *the pair that share one thread*
**Emberloom · 720 HP · 2 phases**

Two shuttles orbiting a shared centre, joined by a burning thread that sweeps the
arena and hurts to touch. While the thread is intact they take **60% reduced
damage**. Cutting it requires an **edge-shaped Form** — Lance, Ray or Dashcut —
to physically cross the line segment between them. Cut, they take **135%** for
5 seconds. Phase 2 doubles their orbital speed and adds Warplings.

*The lesson: geometry is a weapon. Some braids are shaped for a job.*

### The Gnawmother — *she who is still finishing the last age*
**The Gnaw · 900 HP · 2 phases**

Slow, relentless, and **she eats the floor** — every 0.5 s a 3×3 patch of arena
becomes pit. Every 4.6 s she vomits a fan of rot-shells that leave lingering
pools, **and hands back a virtue you have been favouring this run** as a live
pickup, because she has been eating what you dropped.

The arena is a shrinking island by the end. Phase 2 (45%) adds Gnawls.

*The lesson: the room is a resource and it is being spent.*

### The Index — *the book that reads back*
**Hush Vault · 780 HP · 2 phases**

Keeps its distance. Every 1.5–2.4 s it recites a braid from its record — using
your own braid code, against you.

**It is 92% immune to any braid it has already written down, and takes 160% from
one it has not.** Every hit teaches it that braid forever. The fight is a
literal vocabulary test: the boss displays its count ("*14 braids recorded*") and
names each one as it learns it.

Circling pages orbit as physical hazards; phase 2 adds Marginalia.

*The lesson: this is the game's thesis stated as a boss. Breadth is power.*

### Sirocco, the Unweighted
**Glasswake · 860 HP · 2 phases**

A wind-thing made of nested unstable rings. It does not chase; it **re-aims the
arena's drift** every 3.4 s and fires panes that shatter into six-way shard
bursts. Drift strength rises from 70 to 110 in phase 2.

The counter is terrain: **Set Heft into the floor** to anchor a 3×3 patch and
fight from it, or accept that every braid is fired while sliding.

*The lesson: the Set verb is not a puzzle-only tool.*

### The Assay — *what a thing is worth, and then less*
**The Assay · 1400 HP · 3 phases**

A balance of impossible size. Three attack patterns: the **stamp** (a 1.1 s
telegraphed 96 px judgement at your position), **ledger beams** (3–6 slow
piercing lines from the centre), and summons.

At every phase change it **tithes a virtue**: chosen from what you are *currently
holding*, it is removed from your sockets, from every prop in the room, and from
the draw table **for the rest of the fight**. By phase 3 you are down to seven
virtues and it has taken your three favourites.

*The lesson: the whole game has been about the world losing things. This is the
world doing it to you.*

### The First Blank — *the one who signed*
**Nulls' Row · 1100 HP · 2 phases · secret**

Fast, small, exactly your size. Every 1.4 s it **copies your live socket
contents** and fires the resulting braid at you. In a region where nothing can be
drawn, you are fighting your own build with your own resources and no restock.

Phase 2 summons Hollowmen. Beating it yields the thing that breaks the ledger —
the *Break* ending.

*The lesson: the final exam is whether your build is actually good, or whether
the world was carrying you.*

---

## 3. Elite and saturated variants

Any enemy may spawn as:

- **Elite** — 2.4× HP, 1.25× size, 8% slower, gold aura, drops a 1.5× potency
  grain. Chance scales with depth and Director heat, capped at 22%.
- **Saturated** — 65% resistant to one specific virtue, wearing that virtue's
  colour as a dashed ring and its glyph beside it. Assigned by the Director based
  on the Payload you overuse; announced in the HUD before it matters.

Both are legible on sight. Neither is hidden information.
