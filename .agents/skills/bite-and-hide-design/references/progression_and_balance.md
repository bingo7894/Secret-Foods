# Bite & Hide — Progression, Economy & Phase Rulebook

## 1. Night 1–5 Progression Table (Approved Section 8.2)

| Night | Max Customers | Spawn Interval | Patience | Stars (1★ / 2★ / 3★) | New Element |
| :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | 2 | `7.0 s` | `90 s` | `80 / 160 / 240` | Scripted tutorial |
| 2 | 3 | `6.0 s` | `80 s` | `120 / 240 / 340` | Octo-folk, reactive police raids |
| 3 | 3 | `5.5 s` | `75 s` | `140 / 270 / 390` | Date Pair |
| 4 | 4 *(with Pair)* | `5.0 s` | `70 s` | `170 / 320 / 450` | Scheduled police check-in |
| 5 | 4 *(with Pair)* | `4.5 s` | `65 s` | `200 / 360 / 500` | Space Rhino + Soap Trap |

- **4th Diner:** Add a second `TABLE_SEAT` per existing booth (no 4th booth).
- **Night 1 Scripted Tutorial** (suspicion stays `< 100`):
  1. Serve 1 dish from starter meat.
  2. Scripted customer visits Restroom → BONK them.
  3. Start dragging → 2nd scripted diner approaches → hide body in Restroom Stall.
  4. Mop goo puddle & burn evidence item.
  5. Retrieve body and load `Meat Processor`.

## 2. Economy & Suspicion Math

### Pricing
| Item / Species | Base Price | Fast Tip | Evidence Dropped | Goo / Foam |
| :--- | :--- | :--- | :--- | :--- |
| Boar-folk (`Boar Steak`) | `$60` | `+$20` (`>40%` time) else `+$5` | `EVIDENCE_BOAR_CAP` | Purple `#B54CFF` (2 scrubs) |
| Deer-folk (`Venison Burger`) | `$70` | `+$20` (`>40%` time) else `+$5` | `EVIDENCE_DEER_CASE` | Teal `#36E0A8` (2 scrubs) |
| Octo-folk (`Takoyaki`, N2+) | `$85` | Standard | Octo evidence | **2×** neon-orange puddles (4 scrubs) |
| Regular Customer | Matches order | **`+$40`** fast tip | Standard | Disappearance adds **`+25`** susp |
| Cookable Cop (`Wildcard Dish`) | `$90` | `$0` (satisfies any order) | `EVIDENCE_POLICE_RADIO` (`12 s`!) | Blue goo |
| Wrong Dish *(8.1)* | `50%` base | `$0` | — | `+8` suspicion |

### Suspicion (`0..100`, `100` = `BUSTED`)
- Witnessed live BONK: `+18` (`PANIC_WITNESS`)
- Witness spots unhidden `KnockedOutBody`: `+15` (`PANIC_WITNESS`)
- Escaped `PANIC_WITNESS`: `+40` **+ `+15` permanent floor** (capped at `60`)
- Order expired: `+8`
- Incinerator burns normal evidence: `-10` (**NOT** for `EVIDENCE_POLICE_RADIO`)
- Passive drift: `-0.5/s` when clean (baseline currently `-1.8/s`); `+0.4/s × active_evidence` when messy.

## 3. Approved Feature Rules (Phases A–E)

### Phase A — Luring & Stalling
- **Fizzy Chili Soda (`LURE_SODA`):** `3` uses/shift, no cooldown; served free → forces `GOING_RESTROOM`.
- **Wet Floor Sign (`prop_wet_sign`):** Placed at `RESTROOM_DOOR`, blocks other diners for `8–10 s`.
- **Squeaky Diner Radio (`prop_radio`):** Toggle in Dining Room → sends seated Boar-folk to `SMOKING_SPOT`.

### Phase B — Stealth & Evidence Escalation
- **Wake-Up Timer (`25–30 s`):** Radial ring over occupied hide spot (green → yellow → flashing red + frantic jiggle in last `5 s`). At `0 s`, alien bursts out as `PANIC_WITNESS`.
- **Snooze Bonk:** `Space` on shaking hide spot adds `+15 s` (**once** per hidden body).
- **Witness Domino:** `Q`-tossing an item at fleeing `PANIC_WITNESS` stuns them for `2.0 s`.

### Phase C — Species, Social, Police & Rhino
- **Tuning:** Boar solo drag `0.55×`, processor yields `2× RAW_BOAR`. Deer `VISION_RANGE = 4.2 m`, glances L/R at restroom sink.
- **Date Pair (N3+):** Share 1 booth; partner absent `> 20 s` triggers investigation (`2.5 s` `?` scan, `+5` susp if empty).
- **C1 Space Police:** Reactive raid (N2+) on escaped witness or suspicion crossing `70%` (once/shift, max 1 active). Scheduled check-in (N4–5): 1/shift. `5 s` siren → `18 s` patrol (Dining → Restroom → Alley + Kitchen Door peek). Unhidden evidence triggers `3.0 s` radio call (`BUSTED!` if completed); cancel via blind-side BONK.
- **C2 Cookable Officer:** `1` cookable/shift (later raids send **unbonkable helmeted** officer). `12 s` beeping radio (`BUSTED!` if not burnt; no `-10`). Reward: Wildcard Dish (`$90`). Cost: **`+20` permanent floor** (cap `60`) + newspaper headline.
- **C3 Space Rhino & Soap Trap (N5):** `1`/shift. Pan BONK = `*CLANG!*` (`1.0 s` Chef stun, `0` susp, does not flee). Still witnesses & stunned by `Q`. Drops `EVIDENCE_RHINO_HELMET` (`-10` on burn, no goo). Solo drag `0.5×`, team `1.0×`. Soap Trap (Restroom sink, 1 active, Restroom only) KO's Rhino → lime-green foam `#A8F04C` (2 scrubs, 1 w/ Turbo Mop). Processor outputs **`3× RAW_BOAR`**.
- **C4 Rude Customers (N3+):** `25%` spawn chance, max `1`, **never overlaps** Regular/Pair/Rhino/Police. Grumpy brows telegraph.
  - *Spitter:* Spits every `12–15 s` in Dining Room (max `2` splats), slows Chef `0.8×`, `1` scrub, ignored by AI/police/evidence counter.
  - *Shover:* Front-only shove (sneaking behind is safe), once/trip, never while fleeing; `1.0 s` knockdown, drops held item (keeps state), keeps dragged body (stumbles/stops).

### Phase D — Shop & Meta
- **Morning Newspaper** (dark-comedy headline after shift), **Disguised Serving Cart** (`1.0×` hidden push; bump booth = cloth off), **Turbo Mop** (`1` scrub), **Kitchen Floor Hatch** (one-way Restroom chute to processor), **Overclocked Processor** (`1.1 s`, louder noise).

### Phase E — 2P Co-op & Gamepad
- Full 1P/2P gamepad mapping, **Team Drag** (`1.0×` when both Chefs press `E`), **Evidence Toss Pass** (`Q` through Kitchen/Alley doors), **Distraction Play** (turns seated diner cone toward chatting Chef for `5 s`, once/visit).
