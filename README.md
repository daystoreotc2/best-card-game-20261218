# ♛ Gilded Gambit — a lane-battler deckbuilder

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/daystoreotc2/best-card-game-20261218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/daystoreotc2/best-card-game-20261218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Most card-game demos are poker with a skin. Gilded Gambit is a full
**roguelite run**: draft a pack to shape your 12-card starter deck, then hold
**three lanes** through **8 battles** — Pickpocket Pip to the Gilded King —
drafting cards, buying relics, upgrading and thinning your deck in the shop
(or resting instead) between fights. The enemy's entire plan is
**telegraphed** before you act, so every loss is a planning loss. Balance
isn't vibes: a greedy bot plays the exact same rules, and the test suite
measures it across hundreds of seeded runs.

**Play:** open `index.html` in any browser (or `node main.ts --serve`).
No build step, no libraries, no assets — procedural CSS, canvas particles
and WebAudio sound.

## How to play

Draft 1 of 3 packs (War / Vault / Gambit), then fight. Each turn your
⚡ **energy** refills (3 → 6 as the run deepens) and you draw cards. Click a
card, then a glowing lane to deploy or strike; tactics play instantly. End
the turn and **your units attack** the unit opposite them — or the enemy hero
if that lane is empty, unless an enemy **Guard** intercepts. Then the enemy
executes its telegraphed **intent**: summons with known stats in known lanes,
strikes, buffs, heals, shields, drains.

- **37 cards** across starter/common/rare/epic: units, lane strikes, AoE,
  draw, energy surge, gold transmutation, recruits, a meteor.
- **Keywords that matter:** **Guard** redirects hero damage to itself,
  **Swift** attacks the moment it deploys, **Venom** stacks decaying poison.
- **Deckbuilding between battles:** draft 1 of 3 cards (or skip for gold to
  stay thin), then a **shop** — cards, a relic, healing, card **upgrades**
  (+1/+2 units, +2 strikes), card **removal** — or **rest** to heal 8 instead.
  Battle 4 guarantees a **relic** choice; 10 relics bend the rules (extra
  energy, extra draw, strike damage, deploy buffs, second heart…).
- **Daily seed + shareable seed links** (the URL hash carries the seed):
  same seed = same draft, same intents, same run — compare gambits.
- **Bot autoplay** plays the whole run by the same rules; watch it, then
  out-plan it. Keys: `1–8` pick a card, `Q/W/E` pick a lane, `Space` end turn.

## Why it's the best card game (the engineering)

- **One deterministic engine, three front doors.** The same `game.js` powers
  the browser game, a headless bot demo (`node main.ts`) and the invariant
  tests (`node test.mjs`). RNG state lives inside the run object, so a seed
  plus your choices reproduces a run bit-for-bit anywhere.
- **Telegraphed intent, real decisions.** Summons (stats + lane) and enemy
  actions are rolled at the start of *your* turn and displayed in the banner
  and on the lanes themselves. Fresh summons never attack the turn they
  arrive — you always get a turn to answer. Guard placement, lane trades,
  poison timing and lethal math are all readable, never coin flips.
- **Measured balance, tuned by simulation.** The greedy bot (drafts, shops,
  rests and fights by the same rules) wins **18.4%** of 500 seeded runs and
  clears **6.41/8 battles** on average, with zero battle-1 deaths and the
  boss as the main wall (205/500 deaths). Early tuning passes showed a 0%
  win rate with a battle-5 cliff; minion scaling, energy ramp (3,3,4,4,5,5,
  6,6), victory healing and shop prices were rebalanced until the curve
  above emerged. A human planning two turns ahead has real headroom over a
  greedy bot — the run is challenging, not rigged.
- **Rules with no loopholes.** Energy costs, lane occupancy, guard
  redirection vs drain bypass, shield absorption order, poison tick/decay,
  hand limit, reshuffle, exhaust, upgrade math, shop/rest/relic flow,
  win/lose — each is pinned by a test (**69 checks**, exit 0).
- **Polish without assets.** Gold-foil card frames by rarity, deploy
  animations, targetable-lane pulsing, incoming-summon warnings, floating
  damage numbers, canvas particle bursts, screen shake, a live combat log,
  deck viewer, and a WebAudio soundscape from raw oscillators.

## Commands

```sh
node main.ts                    # headless bot plays today's daily seed (narrated)
node main.ts --seed my-gambit   # bot plays a specific seed
node main.ts --simulate 500     # balance sweep: win rate, deaths by battle
node main.ts --serve            # serve the browser game on :8077
node test.mjs                   # 69 invariant/rules/balance checks, exit 0 = pass
```

## Files

| File | What |
|---|---|
| `index.html` | Browser shell + all CSS (gold-foil cards, lanes, HUD) |
| `game.js` | Deterministic engine + bot + DOM/canvas/WebAudio UI, zero deps |
| `main.ts` | Headless bot demo / simulate / serve (Node stdlib only) |
| `test.mjs` | Determinism, rules, keywords, shop/relic flow, balance tests |
| `SUMMARY.md` / `BUILD_LOG.md` | Design summary and build record |

Built for the make.fun bounty
[Make the best card game](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000).
New to make.fun? Join with my referral: https://make.fun/?ref=r0r79t3g
