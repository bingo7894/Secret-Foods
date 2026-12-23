# Bite & Hide — Game Design Document (Team17 Dark-Comedy Stealth Alien Diner)

## 1. High Concept
* **Genre:** 3D Dark-Comedy Stealth Cooking / Co-op Time Management
* **Players:** 1P Solo & 2P Local Co-op (P1 handles the kitchen/service while P2 stalks the Restroom & Smoking Alley!)
* **Art Direction:** Bright, chunky, adorable **Team17 Toy-Diorama** aesthetic (*Overcooked!* warmth & charm) contrasted with slapstick cartoon comedy (metallic frying-pan *BONK!*, dizzy yellow stars, glowing purple/teal alien goo puddles — zero gore!).

## 2. Alien Customers & Menus
* **Boar-Folk (มนุษย์หมูป่า):** Teal space-trucker jumpsuit, tusks, snout, orange visor cap.
  * *Order:* **Boar Steak** (`$60 + Tip`) — `RAW_BOAR` → `Chop Board` → `Grill` → `Serve`
* **Deer-Folk (มนุษย์กวาง):** Retro-red diner jacket, branching golden antlers, cute button nose.
  * *Order:* **Venison Burger** (`$70 + Tip`) — `RAW_DEER` → `Chop Board` → `Grill` → `Serve`

## 3. Multi-Room Cutaway Diner Layout
1. **Dining Room:** Mint & cream checkerboard, 3 retro red-vinyl booths, front door entrance.
2. **Restroom (North-West):** Sky-blue tiles, **Restroom Stall (body hiding spot!)**, toilet, sink & mirror — walled off from customer sightlines!
3. **Kitchen (North-Center):** Terracotta checkerboard, `Starter Crate`, **`Meat Processor`** (`2.2s` cartoon grinder turning knocked-out aliens into raw meat!), `Chop Board`, `Grill 1 & 2`, **`Incinerator`** (destroys evidence & burnt dishes), plus a **sneaky back door straight to the Smoking Alley**!
4. **Smoking Alley (East Exterior):** Dark cobblestone alley behind a brick wall, glowing neon `"SMOKE BREAK"` sign, **Alley Dumpster (body hiding spot!)** & streetlamp — completely hidden from Dining Room diners!

## 4. Core Gameplay Loop (Cook → Stalk → BONK! → Hide / Drag → Process → Clean Up → Serve)
1. **Wait for Secluded Moment:** Seated customers periodically get up and walk alone into the **Restroom** or **Smoking Alley**.
2. **Check Vision Cones:** Real raycast vision cones are blocked by walls (Physics Layer 2 `VisionWall`). Strike only when nobody else is looking!
3. **Pan BONK (`Space` / `Right Shift`):** Knocks the alien out cold in a puff of cartoon smoke & orbiting golden dizzy stars (zero gore!), leaving:
   * **Knocked-Out Alien Body** (`KO BOAR` / `KO DEER`) — counts as active **Evidence** until hidden or processed!
   * **Evidence Item** (`EVIDENCE_BOAR_CAP` / `EVIDENCE_DEER_CASE`) — carry to the **Incinerator** (`E`)!
   * **Alien Goo Puddle** (Purple/Teal) — scrub clean with **`Space`** before another customer walks past!
4. **Drag Slowly (`0.65×` speed) or Hide the Body (`E`):**
   * Press **`E`** near a knocked-out body to **drag** it slowly behind the Chef (`0.65×` speed — too heavy to toss!).
   * **Temporary Hiding Spots:** If someone walks in, press **`E`** at the **Restroom Stall** or **Alley Dumpster** to stash the body inside (lid/door jiggles slightly, **100% hidden** from Vision Cones!). Press **`E`** again empty-handed when the coast is clear to retrieve it.
5. **Kitchen Meat Processor (`2.2s`):** Drag the knocked-out body into the Kitchen and press **`E`** at the **`Meat Processor`** → wobbly cartoon processing bar (`2.2s`) → outputs **`RAW_BOAR`** or **`RAW_DEER`** on top!
6. **Witnesses & Space Police Suspicion:** If a customer sees a BONK, an unhidden **Knocked-Out Body** (on the floor OR being dragged!), or uncleaned evidence, they enter `PANIC_WITNESS` (`!`) and sprint for the front door (`+15%` instant suspicion on seeing a body, `+40%` on escape!). `100%` = `BUSTED!`.
7. **Cook & Serve:** `Chop Board` (`E`) → `Grill` (auto `3.5s`, burns after `11s`) → Serve to the matching table (`E`).

## 5. Controls
* **P1:** `WASD` Move | `E` Grab / Drag Body / Hide / Process / Chop / Grill / Burn / Serve | `Space` **BONK** / **MOP** Goo | `Q` Toss Item | `2` Toggle P2 | `M` Music | `Esc` Menu
* **P2:** `Arrows` Move | `Enter` Interact | `Right Shift` **BONK** / **MOP** | `/` Toss Item
