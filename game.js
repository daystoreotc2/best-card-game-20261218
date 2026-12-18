'use strict';
/* Gilded Gambit — a lane-battler deckbuilder.
   One deterministic engine shared by the browser UI, the headless bot
   (main.ts) and the invariant tests (test.mjs). No libraries, no assets.
   Same seed + same choices = bit-identical run everywhere. */

/* ---------------- seeded RNG (mulberry32, state lives in the run) -------- */
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str == null ? 'gilded' : str);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) || 1;
}
function rnd(run) {
  run.rngState = (run.rngState + 0x6D2B79F5) >>> 0;
  let t = run.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function randInt(run, lo, hi) { return lo + Math.floor(rnd(run) * (hi - lo + 1)); }
function pick(run, arr) { return arr[Math.floor(rnd(run) * arr.length)]; }
function shuffle(run, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd(run) * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function dailySeed(date) {
  const d = date || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return 'daily-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* ---------------- card pool ---------------------------------------------- */
/* kind: unit (deploy to a lane) | strike (target a lane) | tactic.
   Keywords: guard (hero damage is redirected to this unit),
   swift (attacks the moment it deploys), venom (hits apply poison). */
function C(id, name, cost, rarity, kind, o) {
  return Object.assign({ id, name, cost, rarity, kind, atk: 0, hp: 0, text: '' }, o || {});
}
const CARDS = {};
[
  // starter deck
  C('squire', 'Gilded Squire', 1, 'starter', 'unit', { atk: 2, hp: 3, icon: '♟', text: 'A loyal 2/3 for one energy.' }),
  C('bowman', 'Lane Bowman', 2, 'starter', 'unit', { atk: 3, hp: 2, swift: true, icon: '🏹', text: 'Swift — shoots the moment he deploys.' }),
  C('shieldbearer', 'Shieldbearer', 2, 'starter', 'unit', { atk: 1, hp: 6, guard: true, icon: '🛡', text: 'Guard — hero damage is redirected here.' }),
  C('strike', 'Gilded Strike', 1, 'starter', 'strike', { dmg: 3, icon: '⚔', text: 'Deal 3 to a lane (unit there, else the enemy hero).' }),
  C('mend', 'Mend', 1, 'starter', 'tactic', { heal: 4, draw: 1, icon: '✚', text: 'Heal 4. Draw a card.' }),
  C('rally', 'Rally', 1, 'starter', 'tactic', { buffAllAtk: 1, buffAllHp: 1, icon: '⚑', text: 'Your units get +1/+1.' }),
  // commons
  C('imp', 'Coin Imp', 1, 'common', 'unit', { atk: 2, hp: 1, swift: true, icon: '👺', text: 'Swift. Cheap, rude, effective.' }),
  C('wall', 'Vault Wall', 1, 'common', 'unit', { atk: 0, hp: 7, guard: true, icon: '🧱', text: 'Guard. It is a wall. It walls.' }),
  C('lancer', 'Lancer', 2, 'common', 'unit', { atk: 3, hp: 3, swift: true, icon: '🗡', text: 'Swift.' }),
  C('duelist', 'Venom Duelist', 2, 'common', 'unit', { atk: 3, hp: 2, venom: true, icon: '🐍', text: 'Venom — hits apply poison.' }),
  C('alchemist', 'Alchemist', 2, 'common', 'unit', { atk: 2, hp: 3, draw: 1, icon: '⚗', text: 'Deploy: draw a card.' }),
  C('cleric', 'Field Cleric', 2, 'common', 'unit', { atk: 1, hp: 4, heal: 3, icon: '🕯', text: 'Deploy: heal 3.' }),
  C('bolt', 'Bolt', 1, 'common', 'strike', { dmg: 3, draw: 1, icon: '⚡', text: 'Deal 3 to a lane. Draw a card.' }),
  C('venomdart', 'Venom Dart', 1, 'common', 'strike', { dmg: 1, poison: 3, icon: '🎯', text: 'Deal 1 to a lane and apply 3 poison.' }),
  C('armor', 'Gilded Armor', 1, 'common', 'tactic', { shield: 6, icon: '🥇', text: 'Gain 6 shield.' }),
  C('insight', 'Insight', 0, 'common', 'tactic', { draw: 2, exhaust: true, icon: '👁', text: 'Draw 2. Exhaust.' }),
  C('transmute', 'Transmute', 0, 'common', 'tactic', { gold: 30, draw: 1, exhaust: true, icon: '🪙', text: 'Gain 30 gold. Draw a card. Exhaust.' }),
  C('bless', 'Blessing', 1, 'common', 'tactic', { target: 'lane', buffAtk: 2, buffHp: 2, icon: '✨', text: 'A unit gets +2/+2.' }),
  // rares
  C('knight', 'Vault Knight', 3, 'rare', 'unit', { atk: 3, hp: 7, guard: true, icon: '♞', text: 'Guard.' }),
  C('brute', 'Ogre Brute', 3, 'rare', 'unit', { atk: 5, hp: 5, icon: '👹', text: 'Five. Five. No notes.' }),
  C('assassin', 'Assassin', 3, 'rare', 'unit', { atk: 4, hp: 2, swift: true, venom: true, icon: '🥷', text: 'Swift. Venom.' }),
  C('sniper', 'Rooftop Sniper', 3, 'rare', 'unit', { atk: 4, hp: 2, swift: true, icon: '🔭', text: 'Swift.' }),
  C('captain', 'Banner Captain', 4, 'rare', 'unit', { atk: 3, hp: 5, buffAllAtk: 1, buffAllHp: 1, icon: '🚩', text: 'Deploy: your other units get +1/+1.' }),
  C('golem', 'Mint Golem', 4, 'rare', 'unit', { atk: 4, hp: 9, guard: true, icon: '🗿', text: 'Guard.' }),
  C('heavy', 'Heavy Blow', 2, 'rare', 'strike', { dmg: 5, icon: '🔨', text: 'Deal 5 to a lane.' }),
  C('execute', 'Execute', 2, 'rare', 'strike', { dmg: 4, killDraw: 2, icon: '🪓', text: 'Deal 4 to a lane. If it kills, draw 2.' }),
  C('frost', 'Frostbite', 2, 'rare', 'strike', { dmg: 2, weaken: 2, icon: '❄', text: 'Deal 2 to a lane; a surviving unit loses 2 attack.' }),
  C('barrage', 'Barrage', 3, 'rare', 'strike', { allDmg: 2, icon: '🎆', text: 'Deal 2 to ALL enemy units.' }),
  C('surge', 'Surge', 0, 'rare', 'tactic', { energy: 2, exhaust: true, icon: '🔋', text: 'Gain 2 energy this turn. Exhaust.' }),
  C('fortune', 'Fortune', 1, 'rare', 'tactic', { draw: 3, icon: '🍀', text: 'Draw 3.' }),
  C('feast', 'Feast', 2, 'rare', 'tactic', { heal: 8, icon: '🍗', text: 'Heal 8.' }),
  C('warcry', 'Warcry', 1, 'rare', 'tactic', { buffAllAtk: 2, icon: '📯', text: 'Your units get +2 attack.' }),
  C('recruit', 'Recruit', 2, 'rare', 'tactic', { summon: 2, icon: '📜', text: 'Summon a 2/2 Recruit in up to two empty lanes.' }),
  // epics
  C('phoenix', 'Phoenix', 5, 'epic', 'unit', { atk: 5, hp: 5, swift: true, heal: 5, icon: '🔥', text: 'Swift. Deploy: heal 5.' }),
  C('dragon', 'Gilded Dragon', 6, 'epic', 'unit', { atk: 8, hp: 7, swift: true, icon: '🐉', text: 'Swift. The gambit, gilded.' }),
  C('titan', 'Vault Titan', 7, 'epic', 'unit', { atk: 10, hp: 10, guard: true, icon: '🏛', text: 'Guard.' }),
  C('meteor', 'Meteor', 5, 'epic', 'strike', { allDmg: 5, dmg: 3, icon: '☄', text: 'Deal 5 to ALL enemy units and 3 to the enemy hero.' }),
  C('jackpot', 'Jackpot', 2, 'epic', 'tactic', { draw: 2, energy: 1, gold: 20, icon: '🎰', text: 'Draw 2, gain 1 energy and 20 gold.' }),
].forEach((c) => { CARDS[c.id] = c; });
const POOL = Object.values(CARDS).filter((c) => c.rarity !== 'starter');
const STARTER_DECK = ['squire', 'squire', 'squire', 'bowman', 'bowman', 'shieldbearer',
  'shieldbearer', 'strike', 'strike', 'strike', 'mend', 'rally'];

/* A card instance is {uid, id, up}; upgrades are baked in by getCard(). */
function getCard(inst) {
  const base = CARDS[inst.id];
  if (!inst.up) return base;
  const c = Object.assign({}, base, { name: base.name + '+', upgraded: true });
  if (c.kind === 'unit') { c.atk += 1; c.hp += 2; }
  if (c.dmg) c.dmg += 2;
  if (c.allDmg) c.allDmg += 1;
  if (c.heal) c.heal += 3;
  if (c.shield) c.shield += 3;
  if (c.poison) c.poison += 2;
  return c;
}
function cardScore(c) { // rough power score: bot drafting / shop / removal
  let s = c.cost * 2;
  if (c.kind === 'unit') s += c.atk * 2.1 + c.hp * 1.1 + (c.guard ? 2.5 : 0) + (c.swift ? 2 : 0) + (c.venom ? 2 : 0);
  if (c.dmg) s += c.dmg * 1.5;
  if (c.allDmg) s += c.allDmg * 3.2;
  if (c.draw) s += c.draw * 2.2;
  if (c.energy) s += c.energy * 3;
  if (c.heal) s += c.heal * 0.8;
  if (c.shield) s += c.shield * 0.7;
  if (c.buffAllAtk) s += c.buffAllAtk * 3;
  if (c.summon) s += c.summon * 4;
  if (c.poison) s += c.poison * 1.2;
  if (c.rarity === 'epic') s += 3; if (c.rarity === 'rare') s += 1.5;
  return s;
}

/* ---------------- relics -------------------------------------------------- */
const RELICS = {};
[
  ['crown', '♛', 'Crown of Interest', '+1 max energy every battle.'],
  ['ledger', '📒', 'Golden Ledger', 'Draw +1 card on turn 1 of each battle.'],
  ['chalice', '🏆', 'Chalice of Vigor', 'Heal 3 after every victory.'],
  ['edge', '🗡', 'Gilded Edge', 'Your strike cards deal +1 damage.'],
  ['banner', '⚑', 'War Banner', 'Your units deploy with +0/+2.'],
  ['purse', '👛', 'Bottomless Purse', 'Gain +20 gold after every victory.'],
  ['aegis', '🛡', 'Aegis Charm', 'Start each battle with 6 shield.'],
  ['fang', '🦷', 'Venom Fang', 'Your venom applies +1 extra poison.'],
  ['heart', '❤', 'Second Heart', '+8 max HP (and heal 8) when taken.'],
  ['hourglass', '⌛', 'Hourglass', 'Draw +1 card at the start of every turn.'],
].forEach(([id, icon, name, text]) => { RELICS[id] = { id, icon, name, text }; });
function hasRelic(run, id) { return run.relics.indexOf(id) >= 0; }

/* ---------------- enemies: an 8-battle run, battle 8 is the boss -------- */
const BATTLES = [
  { name: 'Pickpocket Pip', icon: '🦊', hp: 16, minions: ['Cutpurse', 'Street Rat', 'Fence'] },
  { name: 'Madame Ledger', icon: '🦉', hp: 20, minions: ['Auditor', 'Tax Bat', 'Clerk Golem'] },
  { name: 'The Toll Troll', icon: '🧌', hp: 24, minions: ['Toll Imp', 'Bridge Brute', 'Coin Eater'] },
  { name: 'Sister Sable', icon: '🦇', hp: 27, minions: ['Night Acolyte', 'Grave Bat', 'Veiled Blade'] },
  { name: 'Captain Ruin', icon: '🏴‍☠', hp: 30, minions: ['Deckhand', 'Powder Monkey', 'Bilge Ogre'] },
  { name: 'The Alchemist', icon: '🧪', hp: 34, minions: ['Homunculus', 'Acid Slime', 'Failed Clone'] },
  { name: 'General Gilt', icon: '🎖', hp: 38, minions: ['Gilt Lancer', 'Shield Wall', 'War Hound'] },
  { name: '👑 THE GILDED KING', icon: '👑', hp: 42, boss: true, minions: ['Royal Guard', 'Crown Knight', 'Mint Dragon'] },
];

/* ---------------- run construction --------------------------------------- */
function makeInst(run, id) { return { uid: run.nextUid++, id, up: false }; }
function log(run, msg) { run.log.push(msg); if (run.log.length > 80) run.log.shift(); }

function rollCardChoice(run, count) {
  const out = [], seen = {};
  let guard = 0;
  while (out.length < count && guard++ < 200) {
    const r = rnd(run);
    const rarity = r < 0.12 ? 'epic' : r < 0.48 ? 'rare' : 'common';
    const c = pick(run, POOL.filter((x) => x.rarity === rarity));
    if (seen[c.id]) continue;
    seen[c.id] = true; out.push(c.id);
  }
  return out;
}
function rollRelicChoices(run, count) {
  const avail = Object.keys(RELICS).filter((id) => !hasRelic(run, id));
  shuffle(run, avail);
  return avail.slice(0, count);
}

function newRun(seed) {
  const run = {
    seed: String(seed == null ? dailySeed() : seed),
    rngState: hashSeed(seed == null ? dailySeed() : seed),
    nextUid: 1, phase: 'draft', battleIndex: 0,
    playerHp: 34, maxHp: 34, gold: 70,
    deck: [], relics: [], log: [], battle: null,
    draftChoices: [], rewardChoices: [], rewardIsRelic: false,
    shop: [], restUsed: false,
    stats: { battlesWon: 0, cardsPlayed: 0, damageDealt: 0, damageTaken: 0, goldEarned: 0, turns: 0 },
  };
  run.deck = STARTER_DECK.map((id) => makeInst(run, id));
  // Draft: pick 1 of 3 two-card packs to shape the deck before battle 1.
  const themes = [['⚔ War Pack', 'Hit hard, end lanes fast'], ['🛡 Vault Pack', 'Guard up and outlast'], ['🎲 Gambit Pack', 'Draw, surge and improvise']];
  run.draftChoices = themes.map(([name, desc]) => ({ name, desc, cards: rollCardChoice(run, 2) }));
  log(run, 'A new gambit begins. Draft a pack, then survive 8 battles.');
  return run;
}
function chooseDraft(run, idx) {
  if (run.phase !== 'draft' || !run.draftChoices[idx]) return false;
  run.draftChoices[idx].cards.forEach((id) => run.deck.push(makeInst(run, id)));
  log(run, 'Drafted ' + run.draftChoices[idx].name + ': ' +
    run.draftChoices[idx].cards.map((id) => CARDS[id].name).join(', ') + '.');
  startBattle(run, 0);
  return true;
}

/* ---------------- battle engine ------------------------------------------ */
function makeUnit(name, atk, hp, o) {
  return Object.assign({ name, atk, hp, maxHp: hp, shield: 0, poison: 0,
    guard: false, swift: false, venom: false, justSummoned: false, icon: '♟' }, o || {});
}
function startBattle(run, idx) {
  run.battleIndex = idx;
  const spec = BATTLES[idx];
  const maxEnergy = 3 + Math.floor(idx / 2) + (hasRelic(run, 'crown') ? 1 : 0); // 3,3,4,4,5,5,6,6
  run.battle = {
    enemyName: spec.name, enemyIcon: spec.icon, boss: !!spec.boss,
    enemyHp: spec.hp, maxEnemyHp: spec.hp, enemyShield: 0, enemyPoison: 0,
    playerShield: hasRelic(run, 'aegis') ? 6 : 0, playerPoison: 0,
    turn: 0, energy: maxEnergy, maxEnergy,
    hand: [], drawPile: shuffle(run, run.deck.slice()), discard: [], exhaust: [],
    playerLanes: [null, null, null], enemyLanes: [null, null, null],
    intent: null, over: false,
  };
  run.phase = 'battle';
  run.restUsed = false;
  log(run, 'Battle ' + (idx + 1) + '/8 — ' + spec.name + ' (' + spec.hp + ' HP)' +
    (spec.boss ? '. The King does not negotiate.' : '.'));
  startPlayerTurn(run, true);
}
function drawCards(run, n) {
  const b = run.battle; let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (b.hand.length >= 8) break;
    if (!b.drawPile.length) {
      if (!b.discard.length) break;
      b.drawPile = shuffle(run, b.discard); b.discard = [];
      log(run, 'Discard reshuffled into the deck.');
    }
    b.hand.push(b.drawPile.pop()); drawn++;
  }
  return drawn;
}
function startPlayerTurn(run, first) {
  const b = run.battle;
  b.turn++; run.stats.turns++;
  b.energy = b.maxEnergy;
  // poison ticks at the start of the victim's turn
  if (b.enemyPoison > 0) { damageEnemyHero(run, b.enemyPoison, true); b.enemyPoison = Math.max(0, b.enemyPoison - 1); }
  tickPoison(run, b.enemyLanes);
  if (checkBattleEnd(run)) return;
  if (b.playerPoison > 0) { damagePlayerHero(run, b.playerPoison, true); b.playerPoison = Math.max(0, b.playerPoison - 1); }
  if (checkBattleEnd(run)) return;
  const draw = first ? 5 + (hasRelic(run, 'ledger') ? 1 : 0)
                     : 3 + (hasRelic(run, 'hourglass') ? 1 : 0);
  drawCards(run, draw);
  b.intent = rollIntent(run);
}
function tickPoison(run, lanes) {
  for (let i = 0; i < 3; i++) {
    const u = lanes[i];
    if (u && u.poison > 0) {
      u.hp -= u.poison; u.poison = Math.max(0, u.poison - 1);
      log(run, '☠ ' + u.name + ' takes poison damage.');
      if (u.hp <= 0) { log(run, u.name + ' melts away.'); lanes[i] = null; }
    }
  }
}

/* Enemy intent is fully telegraphed: summons (with stats) + actions are
   rolled at the start of your turn, so every loss is a planning loss. */
function rollMinion(run) {
  const i = run.battleIndex, spec = BATTLES[i];
  const atk = 1 + Math.floor(i / 3) + randInt(run, 0, 1) + (spec.boss ? 1 : 0);
  const hp = 3 + Math.floor(i * 0.8) + randInt(run, 0, 2);
  const u = makeUnit(pick(run, spec.minions), atk, hp, { icon: spec.icon });
  const r = rnd(run);
  if (r < 0.18) u.guard = true; else if (r < 0.34) u.venom = true;
  return u;
}
function rollIntent(run) {
  const b = run.battle, i = run.battleIndex;
  const empty = [0, 1, 2].filter((l) => !b.enemyLanes[l]);
  shuffle(run, empty);
  const summonCount = Math.min(empty.length,
    1 + ((i >= 4 && rnd(run) < 0.35) || (b.boss && rnd(run) < 0.5) ? 1 : 0));
  const summons = empty.slice(0, summonCount).map((lane) => ({ lane, unit: rollMinion(run) }));
  const actions = [];
  const nActions = b.boss ? 2 : (i >= 4 && rnd(run) < 0.4 ? 2 : 1);
  for (let k = 0; k < nActions; k++) {
    const r = rnd(run);
    if (r < 0.42) actions.push({ type: 'strike', amount: 2 + Math.floor(i * 0.5) + randInt(run, 0, 1) });
    else if (r < 0.58) actions.push({ type: 'buff', amount: 1 });
    else if (r < 0.72) actions.push({ type: 'heal', amount: 4 + i });
    else if (r < 0.86) actions.push({ type: 'shield', amount: 5 + i });
    else actions.push({ type: 'drain', amount: 2 + Math.floor(i / 2) });
  }
  return { summons, actions };
}
function intentText(intent) {
  if (!intent) return '';
  const parts = intent.summons.map((s) =>
    'summon ' + s.unit.name + ' ' + s.unit.atk + '/' + s.unit.hp + ' → lane ' + (s.lane + 1));
  intent.actions.forEach((a) => {
    if (a.type === 'strike') parts.push('strike you for ' + a.amount);
    if (a.type === 'buff') parts.push('buff its units +1 attack');
    if (a.type === 'heal') parts.push('heal ' + a.amount);
    if (a.type === 'shield') parts.push('gain ' + a.amount + ' shield');
    if (a.type === 'drain') parts.push('drain ' + a.amount + ' (bypasses guard)');
  });
  return parts.join(' · ') || 'brooding…';
}

/* damage plumbing — shield first, guard redirects hero damage */
function damageUnit(run, lanes, lane, amount) {
  const u = lanes[lane]; if (!u || amount <= 0) return 0;
  const absorbed = Math.min(u.shield, amount);
  u.shield -= absorbed; u.hp -= (amount - absorbed);
  if (u.hp <= 0) { log(run, '💥 ' + u.name + ' is destroyed.'); lanes[lane] = null; return 1; }
  return 0;
}
function damageEnemyHero(run, amount, bypassShield) {
  const b = run.battle; if (amount <= 0) return;
  let left = amount;
  if (!bypassShield) { const a = Math.min(b.enemyShield, left); b.enemyShield -= a; left -= a; }
  b.enemyHp -= left; run.stats.damageDealt += left;
}
function damagePlayerHero(run, amount, bypassGuard) {
  const b = run.battle; if (amount <= 0) return;
  if (!bypassGuard) {
    const g = b.playerLanes.findIndex((u) => u && u.guard);
    if (g >= 0) { log(run, '🛡 ' + b.playerLanes[g].name + ' intercepts ' + amount + ' damage.'); damageUnit(run, b.playerLanes, g, amount); return; }
  }
  let left = amount;
  const a = Math.min(b.playerShield, left); b.playerShield -= a; left -= a;
  run.playerHp -= left; run.stats.damageTaken += left;
}
function healPlayer(run, amount) {
  const before = run.playerHp;
  run.playerHp = Math.min(run.maxHp, run.playerHp + amount);
  return run.playerHp - before;
}

/* playing cards */
function cardNeedsLane(c) { return c.kind === 'unit' || c.kind === 'strike' || c.target === 'lane'; }
function canPlay(run, handIdx, lane) {
  const b = run.battle;
  if (run.phase !== 'battle' || !b || b.over) return false;
  const inst = b.hand[handIdx]; if (!inst) return false;
  const c = getCard(inst);
  if (c.cost > b.energy) return false;
  if (c.kind === 'unit') return lane >= 0 && lane < 3 && !b.playerLanes[lane];
  if (c.kind === 'strike') return lane >= 0 && lane < 3;
  if (c.target === 'lane') return lane >= 0 && lane < 3 && !!b.playerLanes[lane];
  return true;
}
function unitAttack(run, side, lane) {
  const b = run.battle;
  const mine = side === 'player' ? b.playerLanes : b.enemyLanes;
  const theirs = side === 'player' ? b.enemyLanes : b.playerLanes;
  const u = mine[lane]; if (!u || u.atk <= 0) return;
  const venomAmt = u.venom ? 1 + (side === 'player' && hasRelic(run, 'fang') ? 1 : 0) : 0;
  if (theirs[lane]) {
    damageUnit(run, theirs, lane, u.atk);
    if (theirs[lane] && venomAmt) theirs[lane].poison += venomAmt;
  } else if (side === 'player') {
    // an enemy guard intercepts hero-bound attacks from empty lanes
    const g = theirs.findIndex((x) => x && x.guard);
    if (g >= 0) { damageUnit(run, theirs, g, u.atk); if (theirs[g] && venomAmt) theirs[g].poison += venomAmt; }
    else { damageEnemyHero(run, u.atk); if (venomAmt) b.enemyPoison += venomAmt; }
  } else {
    damagePlayerHero(run, u.atk, false);
    if (venomAmt && !b.playerLanes.some((x) => x && x.guard)) b.playerPoison += venomAmt;
  }
}
function playCard(run, handIdx, lane) {
  if (!canPlay(run, handIdx, lane)) return false;
  const b = run.battle;
  const inst = b.hand.splice(handIdx, 1)[0];
  const c = getCard(inst);
  b.energy -= c.cost; run.stats.cardsPlayed++;
  log(run, '▶ ' + c.name + (cardNeedsLane(c) ? ' → lane ' + (lane + 1) : '') + '.');
  if (c.kind === 'unit') {
    const hp = c.hp + (hasRelic(run, 'banner') ? 2 : 0);
    const u = makeUnit(c.name, c.atk, hp, { guard: !!c.guard, swift: !!c.swift, venom: !!c.venom, icon: c.icon });
    b.playerLanes[lane] = u;
    if (c.buffAllAtk || c.buffAllHp) b.playerLanes.forEach((x, i) => {
      if (x && i !== lane) { x.atk += c.buffAllAtk || 0; x.hp += c.buffAllHp || 0; x.maxHp += c.buffAllHp || 0; }
    });
    if (c.swift) unitAttack(run, 'player', lane);
  } else if (c.kind === 'strike') {
    const bonus = hasRelic(run, 'edge') ? 1 : 0;
    if (c.allDmg) for (let l = 0; l < 3; l++) damageUnit(run, b.enemyLanes, l, c.allDmg + bonus);
    if (c.dmg && c.allDmg) damageEnemyHero(run, c.dmg + bonus); // Meteor: hero damage is unconditional
    else if (c.dmg) {
      if (b.enemyLanes[lane]) {
        const killed = damageUnit(run, b.enemyLanes, lane, c.dmg + bonus);
        if (!killed && b.enemyLanes[lane]) {
          if (c.poison) b.enemyLanes[lane].poison += c.poison;
          if (c.weaken) b.enemyLanes[lane].atk = Math.max(0, b.enemyLanes[lane].atk - c.weaken);
        } else if (killed && c.killDraw) drawCards(run, c.killDraw);
      } else {
        const g = b.enemyLanes.findIndex((x) => x && x.guard);
        if (g >= 0 && !c.allDmg) damageUnit(run, b.enemyLanes, g, c.dmg + bonus);
        else { damageEnemyHero(run, c.dmg + bonus); if (c.poison) b.enemyPoison += c.poison; }
      }
    }
  } else { // tactic
    if (c.target === 'lane' && b.playerLanes[lane]) {
      const u = b.playerLanes[lane];
      u.atk += c.buffAtk || 0; u.hp += c.buffHp || 0; u.maxHp += c.buffHp || 0;
    }
    if (c.buffAllAtk || c.buffAllHp) b.playerLanes.forEach((x) => {
      if (x) { x.atk += c.buffAllAtk || 0; x.hp += c.buffAllHp || 0; x.maxHp += c.buffAllHp || 0; }
    });
    if (c.summon) {
      let left = c.summon;
      for (let l = 0; l < 3 && left > 0; l++) if (!b.playerLanes[l]) {
        b.playerLanes[l] = makeUnit('Recruit', 2, 2 + (hasRelic(run, 'banner') ? 2 : 0), { icon: '📜' }); left--;
      }
    }
  }
  if (c.heal) healPlayer(run, c.heal);
  if (c.shield) b.playerShield += c.shield;
  if (c.energy) b.energy += c.energy;
  if (c.gold) { run.gold += c.gold; run.stats.goldEarned += c.gold; }
  if (c.draw) drawCards(run, c.draw);
  (c.exhaust ? b.exhaust : b.discard).push(inst);
  checkBattleEnd(run);
  return true;
}
function endTurn(run) {
  const b = run.battle;
  if (run.phase !== 'battle' || !b || b.over) return false;
  // your units attack, lane by lane
  for (let l = 0; l < 3; l++) { unitAttack(run, 'player', l); if (checkBattleEnd(run)) return true; }
  // enemy executes its telegraphed intent
  const intent = b.intent || { summons: [], actions: [] };
  intent.summons.forEach((s) => {
    let lane = s.lane;
    if (b.enemyLanes[lane]) lane = b.enemyLanes.findIndex((x) => !x);
    if (lane >= 0) {
      const u = Object.assign({}, s.unit, { justSummoned: true });
      b.enemyLanes[lane] = u;
      log(run, b.enemyIcon + ' summons ' + u.name + ' ' + u.atk + '/' + u.hp + ' in lane ' + (lane + 1) + '.');
    }
  });
  intent.actions.forEach((a) => {
    if (a.type === 'strike') { log(run, b.enemyIcon + ' strikes you for ' + a.amount + '.'); damagePlayerHero(run, a.amount, false); }
    if (a.type === 'buff') b.enemyLanes.forEach((x) => { if (x) x.atk += a.amount; });
    if (a.type === 'heal') b.enemyHp = Math.min(b.maxEnemyHp, b.enemyHp + a.amount);
    if (a.type === 'shield') b.enemyShield += a.amount;
    if (a.type === 'drain') { damagePlayerHero(run, a.amount, true); b.enemyHp = Math.min(b.maxEnemyHp, b.enemyHp + a.amount); }
  });
  if (checkBattleEnd(run)) return true;
  // poison ticks, then surviving enemy units attack (not fresh summons)
  tickPoison(run, b.playerLanes);
  for (let l = 0; l < 3; l++) {
    const u = b.enemyLanes[l];
    if (u && !u.justSummoned) unitAttack(run, 'enemy', l);
    if (u) u.justSummoned = false;
    if (checkBattleEnd(run)) return true;
  }
  startPlayerTurn(run, false);
  return true;
}
function checkBattleEnd(run) {
  const b = run.battle;
  if (!b || b.over) return !!(b && b.over);
  if (run.playerHp <= 0) {
    b.over = true; run.phase = 'lost';
    log(run, '💀 You fall in battle ' + (run.battleIndex + 1) + '. The King keeps your gold.');
    return true;
  }
  if (b.enemyHp <= 0) {
    b.over = true; run.stats.battlesWon++;
    const loot = 42 + run.battleIndex * 10 + (hasRelic(run, 'purse') ? 20 : 0);
    run.gold += loot; run.stats.goldEarned += loot;
    healPlayer(run, 6 + (hasRelic(run, 'chalice') ? 3 : 0)); // catch your breath
    log(run, '🏆 ' + b.enemyName + ' defeated! +' + loot + ' gold.');
    if (run.battleIndex >= BATTLES.length - 1) {
      run.phase = 'won';
      log(run, '👑 THE GILDED KING FALLS. The vault is yours, gambit won!');
    } else if (run.battleIndex === 3) {
      run.phase = 'reward'; run.rewardIsRelic = true;
      run.rewardChoices = rollRelicChoices(run, 3);
    } else {
      run.phase = 'reward'; run.rewardIsRelic = false;
      run.rewardChoices = rollCardChoice(run, 3);
    }
    return true;
  }
  return false;
}

/* ---------------- rewards, shop, rest ------------------------------------ */
function gainRelic(run, id) {
  if (!RELICS[id] || hasRelic(run, id)) return false;
  run.relics.push(id);
  if (id === 'heart') { run.maxHp += 8; healPlayer(run, 8); }
  log(run, 'Relic gained: ' + RELICS[id].icon + ' ' + RELICS[id].name + ' — ' + RELICS[id].text);
  return true;
}
function chooseReward(run, idx) {
  if (run.phase !== 'reward') return false;
  if (idx >= 0 && run.rewardChoices[idx] != null) {
    if (run.rewardIsRelic) gainRelic(run, run.rewardChoices[idx]);
    else {
      run.deck.push(makeInst(run, run.rewardChoices[idx]));
      log(run, 'Added ' + CARDS[run.rewardChoices[idx]].name + ' to your deck.');
    }
  } else { run.gold += 15; run.stats.goldEarned += 15; log(run, 'Skipped the reward for +15 gold.'); }
  openShop(run);
  return true;
}
function weakestDeckCard(run) {
  let best = null, bestScore = Infinity;
  run.deck.forEach((inst) => {
    const s = cardScore(getCard(inst)) + (inst.up ? 4 : 0);
    if (s < bestScore) { bestScore = s; best = inst; }
  });
  return best;
}
function openShop(run) {
  run.phase = 'shop'; run.restUsed = false;
  const cards = rollCardChoice(run, 2);
  const relics = rollRelicChoices(run, 1);
  const weak = weakestDeckCard(run);
  const upgradable = run.deck.filter((i) => !i.up);
  const upgradeTarget = upgradable.length
    ? upgradable.reduce((a, b2) => (cardScore(getCard(b2)) > cardScore(getCard(a)) ? b2 : a)) : null;
  run.shop = [
    { kind: 'card', id: cards[0], price: CARDS[cards[0]].rarity === 'epic' ? 80 : CARDS[cards[0]].rarity === 'rare' ? 55 : 40 },
    { kind: 'card', id: cards[1], price: CARDS[cards[1]].rarity === 'epic' ? 80 : CARDS[cards[1]].rarity === 'rare' ? 55 : 40 },
  ];
  if (relics.length) run.shop.push({ kind: 'relic', id: relics[0], price: 85 });
  run.shop.push({ kind: 'heal', amount: 10, price: 35 });
  if (upgradeTarget) run.shop.push({ kind: 'upgrade', uid: upgradeTarget.uid, price: 45 });
  if (weak && run.deck.length > 10) run.shop.push({ kind: 'remove', uid: weak.uid, price: 35 });
}
function shopItemLabel(run, item) {
  if (!item) return '';
  if (item.kind === 'card') return CARDS[item.id].icon + ' ' + CARDS[item.id].name + ' (' + CARDS[item.id].rarity + ')';
  if (item.kind === 'relic') return RELICS[item.id].icon + ' ' + RELICS[item.id].name;
  if (item.kind === 'heal') return '✚ Heal ' + item.amount + ' HP';
  if (item.kind === 'upgrade') {
    const inst = run.deck.find((i) => i.uid === item.uid);
    return '⬆ Upgrade ' + (inst ? CARDS[inst.id].name : '?') + ' → +';
  }
  if (item.kind === 'remove') {
    const inst = run.deck.find((i) => i.uid === item.uid);
    return '🗑 Remove ' + (inst ? CARDS[inst.id].name : '?') + ' from deck';
  }
  return item.kind;
}
function buyShop(run, idx) {
  const item = run.shop[idx];
  if (run.phase !== 'shop' || !item || item.sold || run.gold < item.price) return false;
  run.gold -= item.price; item.sold = true;
  if (item.kind === 'card') run.deck.push(makeInst(run, item.id));
  if (item.kind === 'relic') gainRelic(run, item.id);
  if (item.kind === 'heal') healPlayer(run, item.amount);
  if (item.kind === 'upgrade') { const i = run.deck.find((x) => x.uid === item.uid); if (i) i.up = true; }
  if (item.kind === 'remove') run.deck = run.deck.filter((x) => x.uid !== item.uid);
  log(run, 'Bought: ' + shopItemLabel(run, item) + ' for ' + item.price + ' gold.');
  return true;
}
function rest(run) { // rest instead of shopping: heal 8, shop closes
  if (run.phase !== 'shop' || run.restUsed) return false;
  run.restUsed = true;
  const healed = healPlayer(run, 8);
  log(run, '🌙 You rest and heal ' + healed + ' HP. The shop closes.');
  run.shop = [];
  return true;
}
function continueRun(run) {
  if (run.phase !== 'shop') return false;
  startBattle(run, run.battleIndex + 1);
  return true;
}

/* ---------------- bot: greedy, same rules as the player ------------------ */
function botLaneValue(run, c, lane) {
  const b = run.battle, foe = b.enemyLanes[lane];
  let v = 0;
  if (c.kind === 'unit') {
    v = c.atk * 2.1 + c.hp * 1.1 + (c.guard ? 3 : 0) + (c.swift ? 2 : 0) + (c.venom ? 2 : 0);
    if (!foe) v += c.atk * 1.6;                       // face damage every turn
    else if (c.atk >= foe.hp) v += 4;                  // trades up / kills
    if (c.guard && b.intent && b.intent.actions.some((a) => a.type === 'strike')) v += 3;
    if (foe && foe.atk >= c.hp && !c.swift) v -= 2;    // dies before swinging
  } else if (c.kind === 'strike') {
    const dmg = (c.dmg || 0) + (hasRelic(run, 'edge') ? 1 : 0);
    if (c.allDmg) v += b.enemyLanes.reduce((s, x) => s + (x ? Math.min(x.hp, c.allDmg) * 1.4 + (x.hp <= c.allDmg ? 4 : 0) : 0), 0);
    if (foe) v += Math.min(foe.hp, dmg) * 1.6 + (foe.hp <= dmg ? 5 + foe.atk : 0);
    else v += dmg * 1.7 + (dmg >= b.enemyHp ? 100 : 0);
    if (c.poison) v += c.poison;
    if (c.draw) v += 2;
  } else {
    if (c.target === 'lane') { const u = b.playerLanes[lane]; v = u ? (c.buffAtk || 0) * 2 + (c.buffHp || 0) : -99; }
    if (c.buffAllAtk || c.buffAllHp) {
      const n = b.playerLanes.filter(Boolean).length;
      v = n * ((c.buffAllAtk || 0) * 2 + (c.buffAllHp || 0)) - (n === 0 ? 99 : 0);
    }
    if (c.summon) v = Math.min(c.summon, b.playerLanes.filter((x) => !x).length) * 5;
    if (c.heal) v += Math.min(c.heal, run.maxHp - run.playerHp) * (run.playerHp < 18 ? 1.1 : 0.45);
    if (c.shield) v += c.shield * (b.intent && b.intent.actions.some((a) => a.type === 'strike') ? 0.8 : 0.35);
    if (c.draw) v += c.draw * 2.4;
    if (c.energy) v += c.energy * 3.2;
    if (c.gold) v += 1;
  }
  return v - c.cost * 0.4;
}
function botPlayTurn(run) {
  if (run.phase !== 'battle') return;
  let guard = 0;
  while (run.phase === 'battle' && guard++ < 40) {
    const b = run.battle;
    let best = null;
    b.hand.forEach((inst, hi) => {
      const c = getCard(inst);
      const lanes = cardNeedsLane(c) ? [0, 1, 2] : [-1];
      lanes.forEach((lane) => {
        if (!canPlay(run, hi, lane)) return;
        const v = botLaneValue(run, c, lane);
        if (!best || v > best.v) best = { hi, lane, v };
      });
    });
    if (!best || best.v <= 0.5) break;
    if (!playCard(run, best.hi, best.lane)) break;
  }
  if (run.phase === 'battle') endTurn(run);
}
function botIntermission(run) {
  if (run.phase === 'draft') {
    let best = 0, bestScore = -Infinity;
    run.draftChoices.forEach((p, i) => {
      const s = p.cards.reduce((sum, id) => sum + cardScore(CARDS[id]), 0);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    chooseDraft(run, best);
  } else if (run.phase === 'reward') {
    if (run.rewardIsRelic) {
      const order = ['crown', 'hourglass', 'ledger', 'banner', 'edge', 'heart', 'aegis', 'chalice', 'fang', 'purse'];
      let best = 0, bestRank = Infinity;
      run.rewardChoices.forEach((id, i) => { const r = order.indexOf(id); if (r < bestRank) { bestRank = r; best = i; } });
      chooseReward(run, best);
    } else {
      let best = -1, bestScore = 7; // skip weak cards for gold (deck thinning)
      run.rewardChoices.forEach((id, i) => {
        const s = cardScore(CARDS[id]);
        if (s > bestScore) { bestScore = s; best = i; }
      });
      chooseReward(run, best);
    }
  } else if (run.phase === 'shop') {
    if (run.playerHp <= 11 && run.gold < 40) { rest(run); }
    else {
      let acted = true, guard = 0;
      while (acted && guard++ < 8) {
        acted = false;
        run.shop.forEach((item, i) => {
          if (item.sold || run.gold < item.price) return;
          const want =
            (item.kind === 'relic' && run.gold >= item.price + 10) ||
            (item.kind === 'heal' && run.playerHp <= run.maxHp - 9) ||
            (item.kind === 'upgrade' && run.gold >= 90) ||
            (item.kind === 'remove' && run.gold >= 110 && run.deck.length > 14) ||
            (item.kind === 'card' && cardScore(CARDS[item.id]) >= 11 && run.gold >= item.price + 30);
          if (want && buyShop(run, i)) acted = true;
        });
      }
      if (run.playerHp <= 13) rest(run);
    }
    continueRun(run);
  }
}
function botPlayRun(seed) {
  const run = newRun(seed);
  let guard = 0;
  while (run.phase !== 'won' && run.phase !== 'lost' && guard++ < 600) {
    if (run.phase === 'battle') botPlayTurn(run);
    else botIntermission(run);
  }
  return run;
}
function simulate(n, baseSeed) {
  let wins = 0, battles = 0, hpLeft = 0, turns = 0;
  const deathsByBattle = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const run = botPlayRun(String(baseSeed || 'sim') + '-' + i);
    if (run.phase === 'won') { wins++; hpLeft += run.playerHp; }
    else deathsByBattle[run.battleIndex]++;
    battles += run.stats.battlesWon; turns += run.stats.turns;
  }
  return { runs: n, wins, winRate: n ? wins / n : 0,
    avgBattlesWon: n ? battles / n : 0, avgHpOnWin: wins ? hpLeft / wins : 0,
    avgTurns: n ? turns / n : 0, deathsByBattle };
}
function runSummary(run) {
  return { seed: run.seed, phase: run.phase, battle: run.battleIndex + 1,
    playerHp: run.playerHp, maxHp: run.maxHp, gold: run.gold,
    deckSize: run.deck.length, relics: run.relics.slice(), stats: Object.assign({}, run.stats) };
}

const GildedGambit = { CARDS, POOL, STARTER_DECK, RELICS, BATTLES, hashSeed, dailySeed,
  newRun, chooseDraft, startBattle, playCard, canPlay, cardNeedsLane, endTurn,
  chooseReward, buyShop, rest, continueRun, shopItemLabel, gainRelic, hasRelic,
  getCard, cardScore, intentText, drawCards, healPlayer, damagePlayerHero,
  damageEnemyHero, damageUnit, botPlayTurn, botIntermission, botPlayRun,
  simulate, runSummary };
if (typeof module !== 'undefined' && module.exports) module.exports = GildedGambit;
if (typeof window !== 'undefined') window.GildedGambit = GildedGambit;

/* ---------------- browser UI (skipped headless) -------------------------- */
if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  let run = null, selected = -1, autoTimer = null, soundOn = true, audioCtx = null;
  let prevEnemyHp = null, prevPlayerHp = null;

  function beep(freq, dur, type, vol) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.12));
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + (dur || 0.12));
    } catch (e) { /* audio is decoration */ }
  }
  const sfx = {
    play: () => beep(520, 0.1, 'triangle'),
    hit: () => beep(160, 0.16, 'sawtooth', 0.05),
    hurt: () => beep(110, 0.2, 'sawtooth', 0.06),
    coin: () => { beep(880, 0.09, 'sine'); setTimeout(() => beep(1320, 0.12, 'sine'), 70); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.08), i * 130)),
    lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'triangle', 0.08), i * 150)),
  };

  /* canvas particle bursts */
  const fx = $('fx'), fxCtx = fx.getContext('2d');
  let particles = [], fxRunning = false;
  function sizeFx() { fx.width = window.innerWidth; fx.height = window.innerHeight; }
  window.addEventListener('resize', sizeFx); sizeFx();
  function burst(x, y, color, n) {
    for (let i = 0; i < (n || 22); i++) {
      const a = Math.random() * Math.PI * 2, sp = 1 + Math.random() * 4;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5,
        life: 34 + Math.random() * 22, color });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxStep); }
  }
  function fxStep() {
    fxCtx.clearRect(0, 0, fx.width, fx.height);
    particles = particles.filter((p) => p.life > 0);
    particles.forEach((p) => {
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--;
      fxCtx.globalAlpha = Math.max(0, p.life / 50);
      fxCtx.fillStyle = p.color;
      fxCtx.beginPath(); fxCtx.arc(p.x, p.y, 3, 0, Math.PI * 2); fxCtx.fill();
    });
    fxCtx.globalAlpha = 1;
    if (particles.length) requestAnimationFrame(fxStep);
    else { fxRunning = false; fxCtx.clearRect(0, 0, fx.width, fx.height); }
  }
  function burstAt(el, color, n) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, color, n);
  }
  function floater(text, cls, el) {
    const d = document.createElement('div');
    d.className = 'floater ' + (cls || ''); d.textContent = text;
    if (el) { const r = el.getBoundingClientRect(); d.style.left = (r.left + r.width / 2) + 'px'; d.style.top = r.top + 'px'; }
    else { d.style.left = '50%'; d.style.top = '38%'; }
    $('floaters').appendChild(d);
    setTimeout(() => d.remove(), 1250);
  }

  function kw(u) {
    return [u.guard ? '🛡 Guard' : '', u.swift ? '⚡ Swift' : '', u.venom ? '🐍 Venom' : '',
      u.poison ? '☠ ' + u.poison : '', u.shield ? '⛨ ' + u.shield : ''].filter(Boolean).join(' · ');
  }
  function unitHTML(u, side, lane) {
    if (!u) return '<div class="slot empty" data-lane="' + lane + '"><span class="lane-label">lane ' + (lane + 1) + '</span></div>';
    const pct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
    return '<div class="slot unit ' + side + (u.guard ? ' guard' : '') + '" data-lane="' + lane + '">' +
      '<div class="unit-icon">' + u.icon + '</div>' +
      '<div class="unit-name">' + esc(u.name) + '</div>' +
      '<div class="unit-stats"><b class="atk">⚔ ' + u.atk + '</b><b class="hp">♥ ' + u.hp + '/' + u.maxHp + '</b></div>' +
      '<div class="hpbar"><i style="width:' + pct + '%"></i></div>' +
      (kw(u) ? '<div class="unit-kw">' + kw(u) + '</div>' : '') + '</div>';
  }
  function cardHTML(c, idx, playable, isSelected) {
    const stats = c.kind === 'unit' ? '<div class="card-stats">⚔ ' + c.atk + ' &nbsp; ♥ ' + c.hp + '</div>' : '';
    const kws = [c.guard ? 'Guard' : '', c.swift ? 'Swift' : '', c.venom ? 'Venom' : '', c.exhaust ? 'Exhaust' : '']
      .filter(Boolean).join(' · ');
    return '<button class="card rarity-' + c.rarity + (playable ? ' playable' : ' unplayable') +
      (isSelected ? ' selected' : '') + '" data-hand="' + idx + '" title="' + esc(c.text) + '">' +
      '<span class="cost">' + c.cost + '</span><span class="rarity">' + c.rarity + '</span>' +
      '<div class="card-icon">' + c.icon + '</div><div class="card-name">' + esc(c.name) + '</div>' +
      stats + (kws ? '<div class="card-kw">' + kws + '</div>' : '') +
      '<div class="card-text">' + esc(c.text) + '</div></button>';
  }
  function miniCard(id) {
    const c = CARDS[id];
    return '<div class="mini rarity-' + c.rarity + '"><span class="cost">' + c.cost + '</span> ' +
      c.icon + ' <b>' + esc(c.name) + '</b>' +
      (c.kind === 'unit' ? ' <span class="mini-stats">⚔' + c.atk + ' ♥' + c.hp + '</span>' : '') +
      '<div class="mini-text">' + esc(c.text) + '</div></div>';
  }

  function render() {
    const b = run.battle;
    // HUD
    $('hud').innerHTML =
      '<span class="pill">🗺 Battle <b>' + Math.min(8, run.battleIndex + 1) + '/8</b></span>' +
      '<span class="pill">♥ <b>' + Math.max(0, run.playerHp) + '/' + run.maxHp + '</b></span>' +
      '<span class="pill">🪙 <b>' + run.gold + '</b> gold</span>' +
      '<span class="pill">🂠 Deck <b>' + run.deck.length + '</b></span>' +
      (b && run.phase === 'battle'
        ? '<span class="pill energy">⚡ Energy <b>' + b.energy + '/' + b.maxEnergy + '</b></span>' +
          '<span class="pill">Turn <b>' + b.turn + '</b></span>' : '') +
      '<span class="pill seed">seed <b>' + esc(run.seed) + '</b></span>' +
      (run.relics.length ? '<span class="pill relics">' + run.relics.map((id) =>
        '<span title="' + esc(RELICS[id].name + ' — ' + RELICS[id].text) + '">' + RELICS[id].icon + '</span>').join(' ') + '</span>' : '');
    // intent banner
    $('intent').innerHTML = (run.phase === 'battle' && b)
      ? '👁 <b>' + esc(b.enemyName) + ' intends:</b> ' + esc(intentText(b.intent)) +
        ' <span class="hint">— plan around it. Guard redirects hero damage.</span>'
      : '';
    $('intent').style.display = $('intent').innerHTML ? '' : 'none';
    // board
    if (b) {
      const epct = Math.max(0, (b.enemyHp / b.maxEnemyHp) * 100);
      const ppct = Math.max(0, (run.playerHp / run.maxHp) * 100);
      let html = '<div class="hero enemy-hero" id="enemyHero"><span class="hero-icon">' + b.enemyIcon + '</span>' +
        '<div><div class="hero-name">' + esc(b.enemyName) + (b.enemyShield ? ' ⛨' + b.enemyShield : '') +
        (b.enemyPoison ? ' ☠' + b.enemyPoison : '') + '</div>' +
        '<div class="hpbar big"><i style="width:' + epct + '%"></i></div></div>' +
        '<b class="hero-hp">♥ ' + Math.max(0, b.enemyHp) + '/' + b.maxEnemyHp + '</b></div>';
      html += '<div class="lanes">';
      for (let l = 0; l < 3; l++) {
        const incoming = b.intent && run.phase === 'battle'
          ? b.intent.summons.find((s) => s.lane === l) : null;
        html += '<div class="lane">' + unitHTML(b.enemyLanes[l], 'enemy', l) +
          (incoming && !b.enemyLanes[l]
            ? '<div class="incoming">👁 ' + esc(incoming.unit.name) + ' ' + incoming.unit.atk + '/' + incoming.unit.hp + ' incoming</div>'
            : '<div class="vs">⚔</div>') +
          unitHTML(b.playerLanes[l], 'player', l) + '</div>';
      }
      html += '</div>';
      html += '<div class="hero player-hero" id="playerHero"><span class="hero-icon">🧙</span>' +
        '<div><div class="hero-name">You' + (b.playerShield ? ' ⛨' + b.playerShield : '') +
        (b.playerPoison ? ' ☠' + b.playerPoison : '') + '</div>' +
        '<div class="hpbar big mine"><i style="width:' + ppct + '%"></i></div></div>' +
        '<b class="hero-hp">♥ ' + Math.max(0, run.playerHp) + '/' + run.maxHp + '</b></div>';
      $('board').innerHTML = html;
      document.querySelectorAll('#board .slot').forEach((el) => {
        el.addEventListener('click', () => onLaneClick(Number(el.dataset.lane)));
      });
      // highlight legal lanes for the selected card
      if (selected >= 0 && b.hand[selected]) {
        document.querySelectorAll('#board .slot').forEach((el) => {
          if (canPlay(run, selected, Number(el.dataset.lane))) el.classList.add('targetable');
        });
      }
    } else $('board').innerHTML = '';
    // hand
    $('hand').innerHTML = (run.phase === 'battle' && b)
      ? b.hand.map((inst, i) => {
          const c = getCard(inst);
          const playable = cardNeedsLane(c)
            ? [0, 1, 2].some((l) => canPlay(run, i, l)) : canPlay(run, i, -1);
          return cardHTML(c, i, playable, i === selected);
        }).join('') || '<div class="empty-hand">Hand empty — end the turn to draw.</div>'
      : '';
    document.querySelectorAll('#hand .card').forEach((el) => {
      el.addEventListener('click', () => onCardClick(Number(el.dataset.hand)));
    });
    $('btnEnd').style.display = run.phase === 'battle' ? '' : 'none';
    $('btnEnd').textContent = selected >= 0 ? '▶ End turn (units attack, then enemy acts)' : '▶ End turn';
    renderPanel();
    $('log').innerHTML = run.log.slice(-14).map((m) => '<div>' + esc(m) + '</div>').join('');
    $('log').scrollTop = $('log').scrollHeight;
    // damage floaters / shake
    if (b && prevEnemyHp != null && b.enemyHp < prevEnemyHp) {
      floater('-' + (prevEnemyHp - b.enemyHp) + ' ♥', 'dmg-enemy', $('enemyHero'));
      burstAt($('enemyHero'), '#ffd94d', 18); sfx.hit();
    }
    if (prevPlayerHp != null && run.playerHp < prevPlayerHp) {
      floater('-' + (prevPlayerHp - run.playerHp) + ' ♥', 'dmg-player', $('playerHero'));
      burstAt($('playerHero'), '#ff5d5d', 18); sfx.hurt();
      document.body.classList.remove('shake'); void document.body.offsetWidth;
      document.body.classList.add('shake');
    }
    prevEnemyHp = b ? b.enemyHp : null; prevPlayerHp = run.playerHp;
  }

  function renderPanel() {
    const p = $('panel');
    if (run.phase === 'draft') {
      p.innerHTML = '<h2>🎲 Draft your gambit</h2><p>Pick a pack — its two cards join your 12-card starter deck. ' +
        'Then: 8 battles, a relic after battle 4, the Gilded King last. Same seed = same run, share it!</p>' +
        '<div class="choices">' + run.draftChoices.map((pack, i) =>
          '<button class="choice" data-act="draft" data-i="' + i + '"><h3>' + esc(pack.name) + '</h3>' +
          '<p>' + esc(pack.desc) + '</p>' + pack.cards.map(miniCard).join('') + '</button>').join('') + '</div>';
    } else if (run.phase === 'reward') {
      p.innerHTML = '<h2>' + (run.rewardIsRelic ? '🏆 Choose a relic' : '🏆 Victory — choose a card') + '</h2>' +
        '<div class="choices">' + run.rewardChoices.map((id, i) => run.rewardIsRelic
          ? '<button class="choice" data-act="reward" data-i="' + i + '"><h3>' + RELICS[id].icon + ' ' +
            esc(RELICS[id].name) + '</h3><p>' + esc(RELICS[id].text) + '</p></button>'
          : '<button class="choice" data-act="reward" data-i="' + i + '">' + miniCard(id) + '</button>').join('') +
        '<button class="choice skip" data-act="reward" data-i="-1"><h3>🪙 Skip</h3><p>+15 gold, thinner deck.</p></button></div>';
    } else if (run.phase === 'shop') {
      p.innerHTML = '<h2>🏪 The Gilded Shop <span class="gold-note">🪙 ' + run.gold + ' gold</span></h2>' +
        '<p>Buy what the next battle demands — or rest instead (heal 8, shop closes). Next: battle ' +
        (run.battleIndex + 2) + ' vs ' + esc(BATTLES[run.battleIndex + 1].name) + '.</p>' +
        '<div class="choices shop">' + run.shop.map((item, i) => {
          const label = shopItemLabel(run, item);
          const detail = item.kind === 'card' ? miniCard(item.id)
            : item.kind === 'relic' ? '<p>' + esc(RELICS[item.id].text) + '</p>' : '';
          return '<button class="choice" data-act="buy" data-i="' + i + '"' +
            (item.sold || run.gold < item.price ? ' disabled' : '') + '><h3>' + esc(label) + '</h3>' +
            detail + '<p class="price">' + (item.sold ? 'SOLD' : '🪙 ' + item.price) + '</p></button>';
        }).join('') + '</div>' +
        '<div class="panel-actions">' +
        (run.restUsed ? '' : '<button class="big-btn" data-act="rest">🌙 Rest instead (heal 8)</button>') +
        '<button class="big-btn primary" data-act="continue">⚔ Battle ' + (run.battleIndex + 2) + ' →</button></div>';
    } else if (run.phase === 'won' || run.phase === 'lost') {
      const s = run.stats;
      p.innerHTML = '<h2>' + (run.phase === 'won' ? '👑 THE VAULT IS YOURS!' : '💀 The gambit fails…') + '</h2>' +
        '<p>' + (run.phase === 'won'
          ? 'The Gilded King falls. Seed <b>' + esc(run.seed) + '</b> conquered with ' + run.playerHp + ' HP to spare.'
          : 'You fell in battle ' + (run.battleIndex + 1) + ' vs ' + esc(BATTLES[run.battleIndex].name) +
            '. Same seed, same intents — plan better and retry.') + '</p>' +
        '<p class="stats">Battles won <b>' + s.battlesWon + '/8</b> · cards played <b>' + s.cardsPlayed +
        '</b> · damage dealt <b>' + s.damageDealt + '</b> · taken <b>' + s.damageTaken +
        '</b> · gold earned <b>' + s.goldEarned + '</b> · deck <b>' + run.deck.length + '</b> cards' +
        (run.relics.length ? ' · relics ' + run.relics.map((id) => RELICS[id].icon).join(' ') : '') + '</p>' +
        '<div class="panel-actions"><button class="big-btn" data-act="retry">↻ Retry seed</button>' +
        '<button class="big-btn primary" data-act="new">🎲 New random run</button>' +
        '<button class="big-btn" data-act="share">🔗 Copy seed link</button></div>';
    } else { p.innerHTML = ''; return; }
    p.querySelectorAll('[data-act]').forEach((el) => {
      el.addEventListener('click', () => onPanelAction(el.dataset.act, Number(el.dataset.i)));
    });
  }

  function onPanelAction(act, i) {
    stopAuto();
    if (act === 'draft') { chooseDraft(run, i); sfx.coin(); }
    if (act === 'reward') { chooseReward(run, i); sfx.coin(); }
    if (act === 'buy') { if (buyShop(run, i)) sfx.coin(); }
    if (act === 'rest') { rest(run); sfx.play(); }
    if (act === 'continue') { continueRun(run); sfx.play(); }
    if (act === 'retry') startRun(run.seed);
    if (act === 'new') startRun('run-' + Math.floor(Math.random() * 1e9).toString(36));
    if (act === 'share') shareSeed();
    selected = -1; render();
    if (run.phase === 'won') { sfx.win(); burst(window.innerWidth / 2, window.innerHeight / 3, '#ffd94d', 90); }
    if (run.phase === 'lost') sfx.lose();
  }
  function onCardClick(i) {
    const b = run.battle; if (!b || run.phase !== 'battle') return;
    const c = getCard(b.hand[i]);
    if (cardNeedsLane(c)) {
      selected = selected === i ? -1 : i; sfx.play(); render();
    } else if (canPlay(run, i, -1)) {
      playCard(run, i, -1); selected = -1; sfx.play(); render(); afterAction();
    }
  }
  function onLaneClick(lane) {
    if (selected < 0 || run.phase !== 'battle') return;
    if (playCard(run, selected, lane)) {
      selected = -1; sfx.play(); render(); afterAction();
    }
  }
  function afterAction() {
    if (run.phase === 'won') { sfx.win(); burst(window.innerWidth / 2, window.innerHeight / 3, '#ffd94d', 90); }
    if (run.phase === 'lost') sfx.lose();
    if (run.phase === 'reward') sfx.coin();
  }
  function shareSeed() {
    const url = location.origin + location.pathname + '#seed=' + encodeURIComponent(run.seed);
    history.replaceState(null, '', '#seed=' + encodeURIComponent(run.seed));
    if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
    floater('🔗 seed link copied!', 'info', null); sfx.coin();
  }
  function startRun(seed) {
    stopAuto();
    run = newRun(seed); selected = -1;
    prevEnemyHp = null; prevPlayerHp = null;
    $('seedInput').value = run.seed;
    history.replaceState(null, '', '#seed=' + encodeURIComponent(run.seed));
    render();
  }
  function stopAuto() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; $('btnAuto').textContent = '🤖 Bot autoplay'; }
  }
  $('btnEnd').addEventListener('click', () => {
    if (run.phase !== 'battle') return;
    selected = -1; endTurn(run); render(); afterAction();
  });
  $('btnNew').addEventListener('click', () => {
    const v = $('seedInput').value.trim();
    startRun(v || 'run-' + Math.floor(Math.random() * 1e9).toString(36));
  });
  $('btnDaily').addEventListener('click', () => startRun(dailySeed()));
  $('btnShare').addEventListener('click', shareSeed);
  $('btnSound').addEventListener('click', () => {
    soundOn = !soundOn; $('btnSound').textContent = soundOn ? '🔊 Sound' : '🔇 Muted';
  });
  $('btnAuto').addEventListener('click', () => {
    if (autoTimer) { stopAuto(); return; }
    $('btnAuto').textContent = '⏸ Stop bot';
    autoTimer = setInterval(() => {
      if (run.phase === 'won' || run.phase === 'lost') { stopAuto(); render(); afterAction(); return; }
      if (run.phase === 'battle') botPlayTurn(run); else botIntermission(run);
      selected = -1; render(); afterAction();
    }, 650);
  });
  $('btnDeck').addEventListener('click', () => {
    const view = $('deckView');
    if (view.style.display !== 'none') { view.style.display = 'none'; return; }
    const counts = {};
    run.deck.forEach((inst) => {
      const c = getCard(inst);
      counts[c.name] = counts[c.name] || { n: 0, c };
      counts[c.name].n++;
    });
    view.innerHTML = '<h3>🂠 Your deck (' + run.deck.length + ')</h3>' +
      Object.values(counts).sort((a, b2) => a.c.cost - b2.c.cost || a.c.name.localeCompare(b2.c.name))
        .map(({ n, c }) => '<div class="deck-row">' + c.icon + ' <b>' + esc(c.name) + '</b> ×' + n +
          ' <span>(' + c.cost + '⚡ ' + c.rarity + ')</span></div>').join('');
    view.style.display = '';
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); $('btnEnd').click(); }
    const num = Number(e.key);
    if (num >= 1 && num <= 8 && run.battle && run.battle.hand[num - 1]) onCardClick(num - 1);
    const laneKeys = { q: 0, w: 1, e: 2 };
    if (e.key.toLowerCase() in laneKeys) onLaneClick(laneKeys[e.key.toLowerCase()]);
  });
  const hashSeedMatch = /seed=([^&]+)/.exec(location.hash || '');
  startRun(hashSeedMatch ? decodeURIComponent(hashSeedMatch[1]) : dailySeed());
}
