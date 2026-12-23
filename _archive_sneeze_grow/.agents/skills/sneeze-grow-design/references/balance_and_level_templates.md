# Sneeze & Grow — Balance Tables, Level Blueprints & Templates

## 1. 10-Day Pacing, Grid Size & Quota Scaling

### Player-Count Quota Multipliers
| Players | Quota Multiplier | Setup Timer Adjustment | Extra Support |
| :---: | :---: | :---: | :--- |
| **1P (Solo)** | `1.00×` | `+20s` | Auto Scarecrow (1 tile), free tool swap during Setup |
| **2P** | `1.75×` | `+0s` | Standard |
| **3P** | `2.40×` | `+0s` | Standard |
| **4P** | `3.00×` | `+0s` | Standard |

> **Rule:** Never alter projectile flight duration or plant anticipation delay (`0.15–0.25s`) between 1P and 4P.

### 10-Day Progression Table (Baseline = 1P)
| Day | Stage Archetype | Grid | Base Quota (1P) | Setup (Base / Solo) | New Mechanics / Saboteurs / Boss Modifier |
| :---: | :--- | :---: | :---: | :---: | :--- |
| **1** | Onboarding | `5×5` | `100` | `60s / 80s` | Clean table; teach Bell + Chili → Corn → Shroom → Basket |
| **2** | Combo Expansion | `5×5` | `160` | `55s / 75s` | Clean table; encourage Shy Cloud + multi-ball rescue |
| **3** | Friction I | `5×5` | `240` | `50s / 70s` | Introduce `Sleepy Cat` (blocks 1 tile until chased/blown) |
| **4** | Friction II | `5×5` | `340` | `50s / 70s` | Add `Thief Beetle` + `Sunbeam` (`Heat`) & `Hole` (`#`) tiles |
| **5** | **Mini-Boss** | `5×5` | `450` | `55s / 75s` | **Wind Gust:** all projectile arcs drift **`+1` tile right (`+X`)** |
| **6** | Expansion | `6×6` | `600` | `55s / 75s` | Larger table; Alpha plants shine (Bongo, Berry, Chomp, Pollen) |
| **7** | Split Table I | `6×5` | `780` | `55s / 75s` | **1-tile Chasm** splitting left/right islands |
| **8** | Split Table II | `6×6` | `1,000` | `50s / 70s` | Split chasm + `Sunbeam` tiles + `Sleepy Cat` & `Thief Beetle` |
| **9** | Pre-Boss Gauntlet | `6×6` | `1,300` | `50s / 70s` | Dual saboteur pressure + strategic `Hole` hazards |
| **10** | **Final Boss** | `6×6` | `1,700` | `60s / 80s` | **Giant Cat (`2×2` target zone)** + **Moving Basket (`M`)** along edge rail |

---

## 2. Stage Blueprint Specification

### Tile Legend (ASCII Grid)
| Code | Meaning | Gameplay Behavior |
| :---: | :--- | :--- |
| `.` | Normal Soil Tile | Buildable `1.0 × 1.0 m` grid cell |
| `#` | Hole / Chasm | Unbuildable gap; produce drops out unless jumped/caught |
| `S` | Sunbeam Tile | Auto-applies `Heat` stimulus at start of Active Wave / periodically |
| `W` | Damp / Stream Tile | Auto-applies `Water` or carries produce forward `1` tile |
| `B` | Delivery Basket | Goal tile — scores incoming produce |
| `M` | Moving Basket Rail | Rail cell where `B` slides laterally during Active Wave (Boss Day 10) |
| `G` | Trigger Bell Spot | Fixed Wave Start Bell pedestal (usually outside playable grid edge) |
| `F` | Faucet Refill Station | Corner station refilling `Spark Can` charges (outside grid edge) |
| `X` | Boss Landing Zone | Telegraphed `2×2` tile footprint (e.g., `Giant Cat` Day 10) |

### Example Blueprints

#### Day 1 — Clean Onboarding (`5×5`)
```text
. . . . .
. . . . .
. . . . B
. . . . .
. . . . .
```
*Intent:* Maximum freedom, clear left-to-right read toward `B`, zero hazards.

#### Day 4 — Sunbeam & Hole (`5×5`)
```text
. . S . .
. . # . .
. . . . B
. . # . .
. . S . .
```
*Intent:* Splits flow into upper/lower lanes around `#` with free `S` (`Heat`) triggers rewarding both lanes.

#### Day 5 — Mini-Boss: Wind Gust (`5×5`)
```text
. . . . .
. . . . B
. . . . .
. . . . B
. . . . .
```
*Global Modifier:* `wind_drift = (1, 0)` (every airborne arc shifts `+1` tile right). Dual baskets keep rescue fair while teaching `Leaf Blower` counter-play and offset aiming.

#### Day 7 — Split Table (`6×5`, 1-Tile Chasm)
```text
. . # . . .
. . # . . .
. . # . . B
. . # . . .
. . # . . .
```
*Intent:* Strictly `1` tile chasm (`col 2`). Crossable via `Bouncy Shroom` (2-tile jump), `Fizzy` (`+1`), `Pollen Puff` (3-tile bridge), or player toss/paddle. Note `2` vs `3` split allows multiple valid left-side engine setups.

#### Day 10 — Final Boss: Giant Cat + Moving Basket (`6×6`)
```text
M M M M M M
. . . . . .
. . X X . .
. . X X . .
. . . . . .
. . . . . .
```
*Intent:* `B` slides smoothly back and forth across top rail `M`. `Giant Cat` telegraphs and lands on `X` (`2×2` center block), encouraging outer-ring loops and team rescues.

### Minimal JSON Stage Schema (For Godot `GridManager` Import)
```json
{
  "day": 7,
  "name": "Split Greenhouse",
  "grid_size": [6, 5],
  "quota_base": 780,
  "setup_seconds": 55,
  "tiles": [
    "..#...",
    "..#...",
    "..#..B",
    "..#...",
    "..#..."
  ],
  "saboteurs": [
    { "type": "sleepy_cat", "count": 1, "start_delay": 6.0 }
  ],
  "global_modifier": {
    "type": "none",
    "wind_drift": [0, 0],
    "moving_basket": false
  }
}
```

---

## 3. Plant & Relic Balance Templates

### Plant Design Card Template
| Field | Value / Example |
| :--- | :--- |
| **ID / Name** | `plant_example` — Thai & English Name |
| **Tier / Phase** | `Prototype (Set 1)` / `Alpha (Set 2)` / `Future` |
| **Archetype** | Trigger / Processor / Weather / Producer / Relay / Multiplier / Delay-Risk / Loop-Bridge |
| **Cost / Base Value** | Shop cost (coins) / Produce base value (if producer) |
| **Input Stimulus** | `Heat` / `Water` / `Sound` / `Impact` / `Wind` |
| **Output Stimulus / Effect** | Exact stimulus, count, range/direction, or multiplier |
| **Max Charges** | Default `3` (triggers `Exhausted` state) |
| **Produce Tag Interaction** | E.g., applies `Roasted`; second `Heat` turns `Burnt` |
| **2+ Synergies** | List at least 2 strong combos with existing plants |
| **Risk / Failure Mode** | What goes wrong if placed carelessly? |
| **Active Wave Hook** | How players interact with it mid-wave (paddle / blower / Spark Can / Tape Gun / tap) |
| **Solo Check** | Works without a second human player? |

### Relic Design Card Template
| Field | Value / Example |
| :--- | :--- |
| **Name** | Thai / English Name |
| **Archetype** | `Co-op Interaction` / `Element-Tag Synergy` / `Risk-Reward Economy` |
| **Trigger Condition** | Exact event (e.g., passed between 2 distinct players) |
| **Effect** | Quantitative modifier (e.g., `×3` value, `+1` charge, `×2` zone power) |
| **Co-op Chaos Factor** | Why it sparks fun teamwork or hilarious mishaps |

---

## 4. Playtest Red Flags & Tuning Matrix

| Symptom Observed | Likely Root Cause | Concrete Fix |
| :--- | :--- | :--- |
| Players stand around watching Active Wave | Table automation already scores `100%+` safely, or not enough airborne multi-ball | Lower base Quota coverage from layout to `70–85%`; raise `ChainMultiplier` reward on `Hand-Tossed`; add more split/multi-ball plants |
| Setup Phase feels pointless | Randomness or saboteurs undo careful routing | Ensure saboteurs **telegraph** `2–3s` before acting; keep trajectories 100% deterministic (`ProjectileArc`) |
| Wave runs way too long / stalls | Loops keep waking plants or projectiles bounce slowly | Enforce `max_charges = 3` strictly; cap max wave duration softly or speed up `Fizzy` arc duration slightly |
| 4 players constantly bump / block | Outer walkway too narrow or basket placement blocks corners | Widen perimeter walkway to `2.0 m`; put `B` and `G` on opposite or wide sides |
| Players avoid `Heat` combos entirely | `Burnt` penalty (`0` value) feels too harsh or unpredictable | Keep `Burnt` free `Heat` spark useful for re-lighting; make `Juicy` reliably shield against burning |
| Solo feels impossible past Day 5 | Too many simultaneous rescue vectors | Allow Auto Scarecrow to upgrade/move freely during Setup; reduce Day 5+ saboteur spawn rate by `1` for `1P` |
| Shop feels boring / weak progression | Quota payout barely buys 1 cheap item | Tune Day 1–4 payouts so winning buys `1–2` plants OR `1` plant + `1` upgrade/Relic |
