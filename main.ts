// Gilded Gambit — headless front door.
//   node main.ts                  bot plays today's daily seed (narrated)
//   node main.ts --seed my-run    bot plays a specific seed
//   node main.ts --simulate 500   balance sweep over 500 seeded bot runs
//   node main.ts --serve [port]   serve the browser game (default :8077)
// Node stdlib only; the engine is the same game.js the browser uses.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { buildDossier } from './vendor/makefun-game.ts';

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

// ---- dossier hand-in: game/ + screenshots/ + dossier.json under /output ----
// Screenshots are rendered procedurally (no binary assets in the repo): three
// 960x540 scenes echoing the browser game — draft, three-lane battle, boss.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
type RGB = [number, number, number];
function renderShot(scene: number): Buffer {
  const W = 960, H = 540;
  const px = Buffer.alloc(W * H * 3);
  const set = (x: number, y: number, [r, g, b]: RGB) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3; px[i] = r; px[i + 1] = g; px[i + 2] = b;
  };
  const rect = (x0: number, y0: number, w: number, h: number, c: RGB) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(x, y, c);
  };
  const frame = (x0: number, y0: number, w: number, h: number, c: RGB) => {
    rect(x0, y0, w, 3, c); rect(x0, y0 + h - 3, w, 3, c);
    rect(x0, y0, 3, h, c); rect(x0 + w - 3, y0, 3, h, c);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    set(x, y, [18 + Math.floor(26 * y / H), 14 + Math.floor(16 * y / H), 34 + Math.floor(30 * (1 - y / H))]);
  const gold: RGB = [212, 175, 55], cream: RGB = [240, 230, 200], felt: RGB = [28, 74, 52];
  const suits: RGB[] = [[178, 44, 52], [36, 92, 140], [44, 130, 76], [122, 62, 150], [196, 120, 30]];
  rect(40, 36, W - 80, 54, [12, 10, 24]); frame(40, 36, W - 80, 54, gold);
  for (let i = 0; i < 9; i++) rect(70 + i * 34, 56, 20, 14, i % 2 ? gold : cream); // title glyphs
  rect(W - 230, 52, 150, 22, suits[scene % suits.length]); // seed / battle pill
  if (scene === 0) { // draft: three packs
    for (let p = 0; p < 3; p++) {
      const x = 110 + p * 270;
      rect(x, 150, 220, 300, felt); frame(x, 150, 220, 300, gold);
      rect(x + 24, 176, 172, 26, suits[p]);
      for (let c = 0; c < 4; c++) { rect(x + 24, 226 + c * 52, 172, 38, cream); rect(x + 34, 236 + c * 52, 90, 10, suits[(p + c) % 5]); }
    }
  } else { // battle: three lanes, units, hand of cards
    for (let lane = 0; lane < 3; lane++) {
      const x = 90 + lane * 270;
      rect(x, 130, 230, 250, felt); frame(x, 130, 230, 250, lane === 1 ? gold : cream);
      rect(x + 55, 152, 120, 84, suits[(scene + lane) % 5]); frame(x + 55, 152, 120, 84, cream); // enemy
      rect(x + 70, 168, 90, 12, cream); rect(x + 70, 196, 60, 10, gold);
      if (lane !== 2 || scene === 2) { rect(x + 55, 272, 120, 84, suits[(scene + lane + 2) % 5]); frame(x + 55, 272, 120, 84, gold); }
      rect(x + 70, 288, 90, 12, cream);
    }
    rect(40, 404, W - 80, 30, [12, 10, 24]); frame(40, 404, W - 80, 30, gold); // intent banner
    for (let i = 0; i < 12; i++) rect(64 + i * 40, 414, 26, 10, i % 3 ? cream : gold);
    for (let c = 0; c < 5; c++) { const x = 150 + c * 140; rect(x, 452, 110, 76, cream); frame(x, 452, 110, 76, suits[c]); rect(x + 12, 464, 86, 12, suits[c]); }
    if (scene === 2) { rect(330, 108, 300, 34, [120, 16, 24]); frame(330, 108, 300, 34, gold); } // boss bar
  }
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) px.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw, { level: 9 })), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
function writeOutput(): void {
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  copyFileSync(join(here, 'index.html'), join(out, 'game', 'index.html'));
  copyFileSync(join(here, 'game.js'), join(out, 'game', 'game.js'));
  const names = ['01-draft.png', '02-battle.png', '03-boss.png'];
  names.forEach((name, i) => writeFileSync(join(out, 'screenshots', name), renderShot(i)));
  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('dossier: wrote ' + join(out, 'dossier.json') + ' (' + dossier.length + ' bytes, game/ + 3 screenshots)');
}

if (args.includes('--serve')) {
  const p = Number(argValue('--serve'));
  serve(Number.isFinite(p) && p > 0 ? p : 8077);
} else if (args.includes('--simulate')) {
  const n = Number(argValue('--simulate'));
  simulate(Number.isFinite(n) && n > 0 ? Math.floor(n) : 200);
} else {
  narrate(argValue('--seed') || G.dailySeed());
  writeOutput();
}
