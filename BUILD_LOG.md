# Build log — Gilded Gambit (make.fun round 12)

- Target: slug `best-card-game-20261218-0000`, $100, free entry
  (entry_fee null), closes 2026-12-19T00:00Z (07:00 WIB). Repo
  `daystoreotc2/best-card-game-20261218` (created/pushed by coordinator).
- Followed the proven entry pattern (README badges, `game.js` engine,
  `index.html`, `main.ts`, `test.mjs`, `SUMMARY.md`, `BUILD_LOG.md`,
  MIT `LICENSE`); all game code and text original.

## Design choices
- Lane battler + deckbuilder instead of a casino clone: 3 lanes make
  placement/trades readable, telegraphed intent makes losses fair, and
  draft/shop/relic/rest gives run-level decisions beyond a single battle.
- Deterministic engine with RNG state in the run object → daily seed,
  shareable seed links, identical bot/test/browser behaviour.
- No libraries/assets/binary/base64; emoji icons, CSS, canvas, WebAudio.

## Balance tuning (bot simulation driven)
1. First build: **0%** bot win rate, cliff at battle 5 (minions scaled too
   fast, double summons + strike intents). Softened minion atk/hp scaling,
   second-summon chance, strike amounts; added victory heal.
2. Still 0% (avg 5.07/8): player power didn't scale. Energy ramp changed to
   3,3,4,4,5,5,6,6, draw 3/turn, enemy HP trimmed (16→42 curve).
3. 6.7% with boss wall: boss HP 48→42, boss extra-summon 75%→50%, player
   HP 30→34, victory heal 6, cheaper shop.
4. Greedy-bot heal/shield valuation + richer loot → final: **18.4%** win
   rate over 500 runs, 6.41/8 avg battles, 0 deaths in battles 1–4, boss
   the main wall. Left there deliberately: challenging for a greedy bot,
   beatable by a human reading intents.

## Verification
- `node test.mjs` → 69 checks passed, exit 0 (determinism, keywords, guard/
  drain/shield/poison rules, draft/reward/shop/rest/relic flow, upgrades,
  win/lose, 300-run balance bounds; prints bot winrate).
- Test caught a real bug: Meteor's hero damage was hitting the targeted
  lane's unit instead of the hero as its text says — engine fixed.
- `node main.ts --simulate 500`, `node main.ts --seed demo-seed` (bot won
  that run 8/8), `node main.ts --serve` smoke-tested with curl
  (index/game.js both 200), `node --check game.js` clean.
- Not bundled/pushed/submitted here — coordinator handles that.
