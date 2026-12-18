// Gilded Gambit — headless front door.
//   node main.ts                  bot plays today's daily seed (narrated)
//   node main.ts --seed my-run    bot plays a specific seed
//   node main.ts --simulate 500   balance sweep over 500 seeded bot runs
//   node main.ts --serve [port]   serve the browser game (default :8077)
// Node stdlib only; the engine is the same game.js the browser uses.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const G = require('./game.js');
const here = dirname(fileURLToPath(import.meta.url));

const args: string[] = process.argv.slice(2);
function argValue(flag: string): string | null {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : null;
}

function narrate(seed: string): void {
  const run = G.botPlayRun(seed);
  console.log('♛ GILDED GAMBIT — bot run, seed "' + seed + '"\n');
  for (const line of run.log) console.log('  ' + line);
  const s = G.runSummary(run);
  console.log('\n— Result: ' + (s.phase === 'won' ? '👑 VAULT ROBBED' : '💀 fell in battle ' + s.battle) +
    ' · battles won ' + s.stats.battlesWon + '/8 · HP ' + Math.max(0, s.playerHp) + '/' + s.maxHp +
    ' · gold ' + s.gold + ' · deck ' + s.deckSize + ' cards' +
    (s.relics.length ? ' · relics: ' + s.relics.map((id: string) => G.RELICS[id].name).join(', ') : ''));
  console.log('  cards played ' + s.stats.cardsPlayed + ' · damage dealt ' + s.stats.damageDealt +
    ' · taken ' + s.stats.damageTaken + ' · turns ' + s.stats.turns);
  console.log('  Play this exact run in the browser: index.html#seed=' + encodeURIComponent(seed));
}

function simulate(n: number): void {
  const r = G.simulate(n, 'sim');
  console.log('♛ GILDED GAMBIT — balance simulation, ' + n + ' greedy-bot runs');
  console.log('  bot win rate:      ' + (r.winRate * 100).toFixed(1) + '%  (' + r.wins + '/' + r.runs + ')');
  console.log('  avg battles won:   ' + r.avgBattlesWon.toFixed(2) + ' / 8');
  console.log('  avg HP on a win:   ' + r.avgHpOnWin.toFixed(1));
  console.log('  avg turns per run: ' + r.avgTurns.toFixed(1));
  console.log('  deaths by battle:  ' + r.deathsByBattle
    .map((d: number, i: number) => 'B' + (i + 1) + ':' + d).join('  '));
  console.log('  (The bot is greedy and never plans two turns ahead; a human reading');
  console.log('   telegraphed intents has real headroom over this number.)');
}

async function serve(port: number): Promise<void> {
  const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
  const server = createServer(async (req, res) => {
    const path = (req.url || '/').split('?')[0].split('#')[0];
    const file = path === '/' ? 'index.html' : path.replace(/^\//, '');
    if (file !== 'index.html' && file !== 'game.js') { res.writeHead(404); res.end('not found'); return; }
    try {
      const body = await readFile(join(here, file));
      res.writeHead(200, { 'Content-Type': types[file.slice(file.lastIndexOf('.'))] || 'text/plain' });
      res.end(body);
    } catch { res.writeHead(500); res.end('error'); }
  });
  server.listen(port, () => console.log('♛ Gilded Gambit at http://localhost:' + port + '/  (Ctrl+C to stop)'));
}

if (args.includes('--serve')) {
  const p = Number(argValue('--serve'));
  serve(Number.isFinite(p) && p > 0 ? p : 8077);
} else if (args.includes('--simulate')) {
  const n = Number(argValue('--simulate'));
  simulate(Number.isFinite(n) && n > 0 ? Math.floor(n) : 200);
} else {
  narrate(argValue('--seed') || G.dailySeed());
}
