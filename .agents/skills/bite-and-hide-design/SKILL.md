---
name: bite-and-hide-design
description: >-
  Guides game systems design, stealth-comedy pacing, Nights 1-5 progression, Night 1
  tutorial flow, suspicion economy, lures, Space Police raids, Space Rhino, Rude
  Customers, shop meta, and 1P/2P scaling for Bite & Hide in the PlantGame workspace.
  Use this skill whenever designing, balancing, reviewing, or playtesting Bite & Hide.
---

# Bite & Hide — Game Design & Balance Skill

## Source of Truth & Cross-Links
- **Master Spec:** [secretfoods_md_bite_hide_master_brief (1).md](../../../secretfoods_md_bite_hide_master_brief%20%281%29.md) (`Checklist #1–#24`, `#19ข` Soft PBR, `#22B` reactive police Night 2+, C3 Rhino, C4 Rude Customers).
- **Full Tables & Phase Rules:** [references/progression_and_balance.md](./references/progression_and_balance.md)
- **Sibling Skills:** [bite-and-hide-dev](../bite-and-hide-dev/SKILL.md) | [bite-and-hide-3d-art](../bite-and-hide-3d-art/SKILL.md)

## Core Stealth-Comedy Design Pillars
1. **Readable Cutaway Sightlines:** Restroom (NW) and Smoking Alley (East, linked by the secret Kitchen Back Door) stay walled off from Dining Room vision cones so stalking always feels fair and readable.
2. **Tension After the Bonk:** Takedowns never magically produce clean meat. Every `BONK!` creates physical chores (`KnockedOutBody` dragging at slow speed, temporary hiding, `2.2 s` Meat Processor, `GooPuddle` mopping, `EVIDENCE_*` burning).
3. **Zero-Gore Slapstick:** Dark humor comes strictly from cartoon timing (dizzy stars, jiggling dumpster lids, `*CLANG!*` rhino helmet, frantic witness sprints), never gruesome visuals.
4. **Co-op Amplification Without Breaking Solo:** 1P must stay completely winnable (slow drag, hiding spots, lures). 2P adds exciting multitasking (`Team Drag 1.0×`, `Door Toss Pass`, `Distraction Play`).

## Locked Execution Order & Key Rules
- **Order:** **Step 0** (move E2E test to `tests/`, archive old skills) → **Step 1** (playtest baseline with 3–5 testers, apply 8.1/8.2) → **Phase A** (`Lure Soda` first) → **B** → **C** (`C1 → C2 → C3 → C4`) → **D** → **E** → **F**.
- **Dependencies:** Do not raise `MAX_CUSTOMERS` to `4` until Date Pair and the 2nd booth seat arrive (Phase C); keep `3` until then. Team Drag arrives in Phase E.
- **Locked Core Numbers (Section 8.1):**
  - Clean suspicion drift: `-0.5/s` (down from baseline `-1.8/s`).
  - Permanent suspicion floor: `+15` per escaped witness (`+20` per cookable cop), capped at **`60`** total (dark-red locked HUD segment).
  - Wrong dish: `50%` base price, `$0` tip, `+8` suspicion (re-check after Boar `2×` meat).
  - `Space` priority: **`BONK > crime goo > spit`** (seated diners must never be bonked accidentally while mopping near a booth).
  - Runner speed: keep `4.4 m/s` (raise to `5.4 m/s` only if playtests show chasing kills `Q` toss-to-stun).
  - 2P Team Drag speed: `1.0×`.

## Hard Scope Guardrails (Never Re-Introduce!)
- **Section 9 (Unapproved):** Do **not** build unapproved proposals without explicit owner sign-off.
- **Deferred (wait for playtest):** Goo Footprints, Accidental Evidence Cooking, AC Unit trap.
- **Parked:** `Snooper` trait.
- **Permanently CUT (never implement):**
  - `Complainer` and `Dine & Dasher` traits
  - `Kitchen Pass-Through Counter`
  - `Regular` special dish
  - Chefs slipping on soap
  - `Sleepy Spice Drink`

## Design Review Checklist
Before approving any new mechanic, level, or tuning change:
- [ ] Respects Section 8 locked rules and does **not** touch Section 8.9 cut items.
- [ ] Zero gore; maintains cute Team17 slapstick tone.
- [ ] Crime evidence vs. harmless mess is unmistakably distinct (e.g., Rude Spitter food splat ignored by police/vision cones).
- [ ] Every high-risk encounter has fair telegraphing and counterplay (e.g., `5 s` police siren, blind-side BONK cancels `3 s` radio call, Rhino countered by Restroom Soap Trap).
- [ ] Fits cleanly within Night 1–5 escalation curve without stacking conflicting special spawns (e.g., Rude Customers never overlap with Regular, Date Pair, Rhino, or Police).
