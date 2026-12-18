# Gilded Gambit — design summary

A seeded roguelite lane-battler deckbuilder for the make.fun bounty
`best-card-game-20261218-0000` ($100, free entry). Original game — not a
poker/blackjack clone.

## The run
1. **Draft** 1 of 3 two-card packs onto a 12-card starter deck.
2. **8 battles** across 3 lanes vs named enemies, the Gilded King (boss,
   double intent actions) last. Energy ramps 3,3,4,4,5,5,6,6.
3. **Between battles:** draft 1 of 3 cards (or skip for +15 gold), then a
   shop (2 cards, 1 relic, heal, upgrade, removal) or rest (heal 8, shop
   closes). Battle 4 victory = guaranteed relic choice.

## Core rules
- Units deploy to a lane; at end of turn they attack the opposite unit, or
  the enemy hero if that lane is empty (enemy Guard intercepts).
- Enemy intent (summons with stats/lane + actions) is rolled and shown at
  the start of the player's turn; fresh summons don't attack that turn.
- Keywords: Guard (redirect hero damage), Swift (attack on deploy),
  Venom (decaying poison). Shields absorb before HP; drain bypasses Guard.
- 37 cards (starter/common/rare/epic), 10 relics, card upgrades, exhaust,
  hand limit 8, discard reshuffle.

## Architecture
- `game.js` — one deterministic engine (mulberry32 RNG state inside the run
  object) shared by browser UI, headless bot (`main.ts`) and tests
  (`test.mjs`). No libraries, assets, binary or base64; procedural CSS,
  canvas particles, WebAudio.
- Bot: greedy evaluator over every (card, lane) play plus draft/reward/shop/
  rest heuristics; used for autoplay and balance simulation.
- Daily seed, shareable `#seed=` links, keyboard play (1–8, Q/W/E, Space).

## Measured balance (greedy bot, `node main.ts --simulate 500`)
- Win rate **18.4%** (92/500), avg battles won **6.41/8**, avg HP on win 24.8,
  avg 54.7 turns/run. Deaths by battle: B1–B4: 0, B5: 45, B6: 96, B7: 62,
  B8 (boss): 205. Humans planning around telegraphed intent should beat the
  greedy bot's rate comfortably.
- Tests: **69 checks** (`node test.mjs`, exit 0), including a 300-run
  balance bound (win rate 3–50%, avg battles > 5, no battle-1 deaths).
