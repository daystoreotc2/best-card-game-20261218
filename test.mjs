// Gilded Gambit — invariant, rules and balance tests.
// Run: node test.mjs   (exit 0 = all pass)
import { createRequire } from 'node:module';
const G = createRequire(import.meta.url)('./game.js');

let passed = 0; const failures = [];
function check(name, cond) {
  if (cond) passed++;
  else { failures.push(name); console.log('  ✗ FAIL: ' + name); }
}
let uid = 90000;
const inst = (id, up) => ({ uid: uid++, id, up: !!up });
const U = (name, atk, hp, o) => Object.assign({ name, atk, hp, maxHp: hp, shield: 0,
  poison: 0, guard: false, swift: false, venom: false, justSummoned: false, icon: '♟' }, o || {});
function battle(seed) {
  const run = G.newRun(seed || 'test');
  G.chooseDraft(run, 0);
  run.battle.energy = 99;
  return run;
}
function clearBoard(run) {
  run.battle.playerLanes = [null, null, null];
  run.battle.enemyLanes = [null, null, null];
  run.battle.intent = { summons: [], actions: [] };
  run.battle.hand = [];
}
function give(run, id, up) { run.battle.hand.unshift(inst(id, up)); return 0; }
function toShop(seed) {
  const run = battle(seed);
  clearBoard(run); run.battle.enemyHp = 1;
  give(run, 'strike'); G.playCard(run, 0, 0);       // lethal → reward
  G.chooseReward(run, -1);                          // skip → shop
  return run;
}

/* pool & structure */
check('card pool has 35+ cards', Object.keys(G.CARDS).length >= 35);
check('all rarities present', ['starter', 'common', 'rare', 'epic']
  .every((r) => Object.values(G.CARDS).some((c) => c.rarity === r)));
check('10 relics', Object.keys(G.RELICS).length >= 10);
check('8 battles, boss last with most HP', G.BATTLES.length === 8 &&
  G.BATTLES[7].boss && G.BATTLES[7].hp > G.BATTLES[6].hp);
check('every card has cost/text/icon', Object.values(G.CARDS)
  .every((c) => c.cost >= 0 && c.text && c.icon));
check('daily seed format', /^daily-\d{4}-\d{2}-\d{2}$/.test(G.dailySeed(new Date(2026, 11, 18))));
check('hashSeed stable & distinct', G.hashSeed('a') === G.hashSeed('a') && G.hashSeed('a') !== G.hashSeed('b'));

/* draft & determinism */
{
  const run = G.newRun('draft-test');
  check('draft offers 3 packs of 2', run.draftChoices.length === 3 &&
    run.draftChoices.every((p) => p.cards.length === 2));
  check('starter deck is 12', run.deck.length === 12);
  G.chooseDraft(run, 1);
  check('draft grows deck to 14 and starts battle 1', run.deck.length === 14 && run.phase === 'battle');
  check('opening hand is 5, energy 3', run.battle.hand.length === 5 && run.battle.maxEnergy === 3);
}
{
  const a = G.botPlayRun('same-seed'), b = G.botPlayRun('same-seed');
  check('determinism: same seed = identical run',
    JSON.stringify(G.runSummary(a)) === JSON.stringify(G.runSummary(b)) &&
    JSON.stringify(a.log) === JSON.stringify(b.log));
  check('different seeds draft differently',
    JSON.stringify(G.newRun('seed-one').draftChoices) !== JSON.stringify(G.newRun('seed-two').draftChoices));
}

/* playing cards: costs, lanes, keywords */
{
  const run = battle(); clearBoard(run);
  run.battle.energy = 1; give(run, 'dragon');
  check('cannot play a card you cannot afford', !G.canPlay(run, 0, 0) && !G.playCard(run, 0, 0));
  run.battle.energy = 99;
  const hpBefore = run.battle.enemyHp;
  give(run, 'squire'); G.playCard(run, 0, 1);
  check('unit deploys to its lane', !!run.battle.playerLanes[1]);
  check('non-swift unit does not attack on deploy', run.battle.enemyHp === hpBefore);
  give(run, 'squire');
  check('occupied lane rejects deployment', !G.canPlay(run, 0, 1));
  give(run, 'bowman'); G.playCard(run, 0, 0);
  check('swift unit attacks on deploy', run.battle.enemyHp === hpBefore - 3);
  G.endTurn(run);
  check('units attack at end of turn (bowman 3 + squire 2)',
    run.battle.enemyHp === hpBefore - 3 - 5);
}
{
  const run = battle(); clearBoard(run);
  run.battle.playerLanes[2] = U('Wall', 0, 10, { guard: true });
  const hp = run.playerHp;
  G.damagePlayerHero(run, 6, false);
  check('guard redirects hero damage', run.playerHp === hp && run.battle.playerLanes[2].hp === 4);
  G.damagePlayerHero(run, 6, true);
  check('drain-style damage bypasses guard', run.playerHp === hp - 6);
}
{
  const run = battle(); clearBoard(run);
  run.battle.enemyLanes[0] = U('Royal Guard', 0, 10, { guard: true });
  run.battle.playerLanes[1] = U('Lancer', 3, 3);
  const ehp = run.battle.enemyHp;
  G.endTurn(run);
  check('enemy guard intercepts hero-bound unit attacks',
    run.battle.enemyHp === ehp && run.battle.enemyLanes[0].hp === 7);
}
{
  const run = battle(); clearBoard(run);
  run.battle.enemyLanes[0] = U('Imp', 2, 3);
  const handBefore = run.battle.hand.length;
  give(run, 'execute'); G.playCard(run, 0, 0);
  check('execute kills and draws 2', !run.battle.enemyLanes[0] &&
    run.battle.hand.length === handBefore + 2);
  const ehp = run.battle.enemyHp;
  give(run, 'strike'); G.playCard(run, 0, 2);
  check('strike on empty lane hits enemy hero', run.battle.enemyHp === ehp - 3);
  run.battle.enemyLanes[1] = U('Brute', 4, 6);
  give(run, 'frost'); G.playCard(run, 0, 1);
  check('frostbite damages and weakens', run.battle.enemyLanes[1].hp === 4 &&
    run.battle.enemyLanes[1].atk === 2);
}
{
  const run = battle(); clearBoard(run);
  run.battle.enemyLanes = [U('A', 1, 9), U('B', 1, 9), U('C', 1, 9)];
  give(run, 'barrage'); G.playCard(run, 0, 0);
  check('barrage hits all enemy units', run.battle.enemyLanes.every((u) => u.hp === 7));
  const ehp = run.battle.enemyHp;
  give(run, 'meteor'); G.playCard(run, 0, 0);
  check('meteor: 5 to all units + 3 to hero',
    run.battle.enemyLanes.every((u) => u.hp === 2) && run.battle.enemyHp === ehp - 3);
}
{
  const run = battle(); clearBoard(run);
  run.battle.enemyLanes[0] = U('Ogre', 3, 12);
  give(run, 'venomdart'); G.playCard(run, 0, 0);
  check('venom dart applies poison', run.battle.enemyLanes[0].poison === 3 &&
    run.battle.enemyLanes[0].hp === 11);
  G.endTurn(run); // poison ticks at start of next player turn
  check('poison ticks and decays', run.battle.enemyLanes[0].hp === 8 &&
    run.battle.enemyLanes[0].poison === 2);
}
{
  const run = battle(); clearBoard(run);
  give(run, 'recruit'); G.playCard(run, 0, -1);
  check('recruit summons into two empty lanes',
    run.battle.playerLanes.filter(Boolean).length === 2);
  give(run, 'rally'); G.playCard(run, 0, -1);
  check('rally buffs all your units', run.battle.playerLanes.every((u) => !u || (u.atk === 3 && u.hp === 3)));
  const e0 = run.battle.energy;
  give(run, 'surge'); G.playCard(run, 0, -1);
  check('surge gains 2 energy and exhausts', run.battle.energy === e0 + 2 &&
    run.battle.exhaust.length === 1 && run.battle.discard.length === 2);
}
{
  const run = battle(); clearBoard(run);
  run.battle.playerShield = 5;
  const hp = run.playerHp;
  G.damagePlayerHero(run, 8, true);
  check('player shield absorbs first', run.playerHp === hp - 3 && run.battle.playerShield === 0);
  run.battle.enemyShield = 4;
  const ehp = run.battle.enemyHp;
  G.damageEnemyHero(run, 6, false);
  check('enemy shield absorbs first', run.battle.enemyHp === ehp - 2);
  run.playerHp = run.maxHp - 2;
  check('healing caps at max HP', G.healPlayer(run, 10) === 2 && run.playerHp === run.maxHp);
}
{
  const run = battle(); clearBoard(run);
  run.battle.hand = Array.from({ length: 7 }, () => inst('squire'));
  G.drawCards(run, 5);
  check('hand limit is 8', run.battle.hand.length === 8);
  run.battle.hand = []; run.battle.drawPile = [];
  run.battle.discard = [inst('squire'), inst('strike'), inst('mend')];
  G.drawCards(run, 2);
  check('discard reshuffles into draw pile', run.battle.hand.length === 2 && run.battle.drawPile.length === 1);
}

/* enemy intent */
{
  const run = battle();
  check('intent is telegraphed with text', !!run.battle.intent &&
    typeof G.intentText(run.battle.intent) === 'string' && G.intentText(run.battle.intent).length > 0);
  clearBoard(run);
  run.battle.intent = { summons: [{ lane: 2, unit: U('Ambush', 9, 5) }], actions: [] };
  const hp = run.playerHp;
  G.endTurn(run);
  check('telegraphed summon arrives in its lane', !!run.battle.enemyLanes[2]);
  check('fresh summons do not attack the turn they arrive', run.playerHp === hp);
  clearBoard(run);
  run.battle.enemyLanes[0] = U('Raider', 4, 5);
  G.endTurn(run);
  check('established enemy units attack you', run.playerHp === hp - 4);
}

/* rewards, shop, rest, relics */
{
  const run = battle(); clearBoard(run);
  run.playerHp = 10; run.battle.enemyHp = 1;
  const gold = run.gold;
  give(run, 'strike'); G.playCard(run, 0, 0);
  check('victory → reward phase with 3 choices', run.phase === 'reward' && run.rewardChoices.length === 3);
  check('victory pays gold and heals 6', run.gold > gold && run.playerHp === 16);
  const deck = run.deck.length;
  G.chooseReward(run, 0);
  check('reward card joins deck, shop opens', run.deck.length === deck + 1 && run.phase === 'shop');
  check('shop stocks cards + services', run.shop.length >= 4);
  run.gold = 0;
  check('cannot buy without gold', !G.buyShop(run, 0));
  run.gold = 500;
  const price = run.shop[0].price, deck2 = run.deck.length;
  check('buying a shop card deducts gold and adds it',
    G.buyShop(run, 0) && run.gold === 500 - price && run.deck.length === deck2 + 1 && run.shop[0].sold);
  check('sold items cannot be rebought', !G.buyShop(run, 0));
}
{
  const run = toShop('shop-upgrade'); run.gold = 999;
  const i = run.shop.findIndex((x) => x.kind === 'upgrade');
  const targetUid = run.shop[i].uid;
  G.buyShop(run, i);
  check('shop upgrade marks the card upgraded',
    run.deck.find((x) => x.uid === targetUid).up === true);
  const j = run.shop.findIndex((x) => x.kind === 'remove');
  const deck = run.deck.length;
  G.buyShop(run, j);
  check('shop removal thins the deck', run.deck.length === deck - 1);
  check('upgraded unit gets +1/+2', (() => { const c = G.getCard(inst('squire', true)); return c.atk === 3 && c.hp === 5; })());
  check('upgraded strike deals +2', G.getCard(inst('strike', true)).dmg === 5);
}
{
  const run = toShop('rest-test');
  run.playerHp = 10;
  check('rest heals 8 and closes shop', G.rest(run) && run.playerHp === 18 && run.shop.length === 0);
  check('cannot rest twice', !G.rest(run));
  const idx = run.battleIndex;
  check('continue starts the next battle', G.continueRun(run) &&
    run.phase === 'battle' && run.battleIndex === idx + 1);
}
{
  const run = battle('relic-reward');
  G.startBattle(run, 3); clearBoard(run); run.battle.energy = 99;
  run.battle.enemyHp = 1;
  give(run, 'strike'); G.playCard(run, 0, 0);
  check('battle 4 victory rewards a relic choice', run.phase === 'reward' && run.rewardIsRelic);
  G.chooseReward(run, 0);
  check('relic is gained', run.relics.length === 1);
  check('duplicate relic rejected', !G.gainRelic(run, run.relics[0]));
}
{
  const run = battle('relic-effects');
  const maxHp = run.maxHp;
  G.gainRelic(run, 'heart');
  check('Second Heart: +8 max HP', run.maxHp === maxHp + 8);
  G.gainRelic(run, 'crown'); G.startBattle(run, 0);
  check('Crown of Interest: +1 max energy', run.battle.maxEnergy === 4);
  G.gainRelic(run, 'banner'); clearBoard(run); run.battle.energy = 99;
  give(run, 'squire'); G.playCard(run, 0, 0);
  check('War Banner: units deploy +0/+2', run.battle.playerLanes[0].hp === 5);
  G.gainRelic(run, 'edge');
  const ehp = run.battle.enemyHp;
  give(run, 'strike'); G.playCard(run, 0, 2);
  check('Gilded Edge: strikes +1', run.battle.enemyHp === ehp - 4);
  G.startBattle(run, 7);
  check('boss battle energy is 6 (+1 crown = 7)', run.battle.maxEnergy === 7);
}

/* win / lose */
{
  const run = battle('boss-kill');
  G.startBattle(run, 7); clearBoard(run); run.battle.energy = 99;
  run.battle.enemyHp = 2;
  give(run, 'strike'); G.playCard(run, 0, 0);
  check('killing the Gilded King wins the run', run.phase === 'won' && run.stats.battlesWon >= 1);
}
{
  const run = battle('death-test'); clearBoard(run);
  run.playerHp = 3;
  run.battle.intent = { summons: [], actions: [{ type: 'strike', amount: 5 }] };
  G.endTurn(run);
  check('lethal intent strike loses the run', run.phase === 'lost');
}

/* bot & balance */
{
  let finished = 0;
  for (let i = 0; i < 25; i++) {
    const r = G.botPlayRun('finish-' + i);
    if (r.phase === 'won' || r.phase === 'lost') finished++;
  }
  check('bot always finishes a run (25/25)', finished === 25);
  const sim = G.simulate(300, 'sim');
  console.log('  bot simulation: ' + sim.runs + ' runs, winrate ' +
    (sim.winRate * 100).toFixed(1) + '%, avg battles won ' + sim.avgBattlesWon.toFixed(2) + '/8');
  check('bot winrate is challenging but beatable (3%–50%)', sim.winRate > 0.03 && sim.winRate < 0.5);
  check('bot reaches late game on average (>5 battles)', sim.avgBattlesWon > 5);
  check('early battles are fair (no battle-1 deaths)', sim.deathsByBattle[0] === 0);
}

console.log('\n' + passed + ' checks passed, ' + failures.length + ' failed.');
if (failures.length) { console.log('Failures: ' + failures.join('; ')); process.exit(1); }
