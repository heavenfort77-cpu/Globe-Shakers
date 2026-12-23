// Config gate: 8 of each, every link valid, every caption present and 8 words or fewer.
import { CONFIG, GLOBES, DRIVERS, VEHICLES, TEXT, CAPTIONS } from '../config.js';
import { RACE_CALLS, RACE_CLASSES, RACE_TEXT, PERKS } from '../race_config.js';
import { existsSync, readFileSync } from 'node:fs';
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
ok(GLOBES.length === 8 && DRIVERS.length === 8 && VEHICLES.length === 8, 'eight globes, drivers, vehicles');
for (const g of GLOBES) ok(DRIVERS.some((d) => d.id === g.driver), `globe ${g.id} driver link`);
for (const d of DRIVERS) ok(VEHICLES.some((v) => v.id === d.home), `driver ${d.id} home vehicle link`);
for (const v of VEHICLES) ok(CONFIG.classBars[v.cls], `vehicle ${v.id} class`);
for (const d of DRIVERS) ok(d.weight in CONFIG.weightAccel, `driver ${d.id} weight`);
const keys = [...GLOBES, ...DRIVERS, ...VEHICLES].map((x) => x.id).concat(['why', 'why2', 'howGlobes', 'howRider', 'howRide', 'snap', 'push', 'backLine']);
for (const k of keys) { ok(typeof CAPTIONS[k] === 'string', `caption ${k} missing`); if (CAPTIONS[k]) ok(CAPTIONS[k].trim().split(/\s+/).length <= 8, `caption ${k} over 8 words`); }
for (const k of ['stageTrack', 'stageDriver', 'stageVehicle', 'stageDone', 'hintDesktop', 'hintTouch', 'back', 'grabBtn', 'again', 'raceNext', 'barSpeed', 'barTurn', 'barAccel', 'homeRide', 'error', 'cupUp', 'cupDown', 'hintSwipe', 'pickBtn', 'putBack', 'go', 'raceN']) ok(typeof TEXT[k] === 'string', `text ${k} missing`);
// b67 (owner 2026-12-14 "ensure the line are fit and suitable for a kid"): every Kid line, select and race, 8 words or fewer,
// none of these words (mean words, scary words beyond Halloween's "ooooh", and body or looks words: claude/TONE.md), and
// every race line voiced (assets/voice/<key>_<n>.mp3) and every select line (assets/voice/sel_<key>.mp3)
const BANNED = ['stupid', 'idiot', 'dumb', 'hate', 'kill', 'dead', 'die', 'blood', 'hell', 'damn', 'crap', 'suck', 'sucks', 'shut', 'loser', 'ugly', 'fat', 'skinny', 'belly', 'bald', 'old', 'weird', 'gross', 'idiots', 'stinks'];
const word = (t) => t.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
let raceLines = 0;
for (const [k, lines] of Object.entries(RACE_CALLS)) lines.forEach((l, i) => { raceLines++;
  ok(l.trim().split(/\s+/).length <= 8, `race line ${k} ${i + 1} over 8 words`);
  ok(existsSync(new URL(`../assets/voice/${k}_${i + 1}.mp3`, import.meta.url)), `race line ${k}_${i + 1} has no voice file`); });
for (const [k, l] of [...Object.entries(CAPTIONS).map(([k, l]) => ['sel ' + k, l]), ...Object.entries(RACE_CALLS).flatMap(([k, ls]) => ls.map((l) => [k, l]))]) for (const w of word(l)) ok(!BANNED.includes(w), `"${l}" (${k}) uses "${w}"`);
for (const k of Object.keys(CAPTIONS)) ok(existsSync(new URL(`../assets/voice/sel_${k}.mp3`, import.meta.url)), `select line ${k} has no voice file`);
// the driver and ride cards say what each does (owner: one word told the player nothing)
for (const d of DRIVERS) ok(typeof d.card === 'string' && d.card.split(/\s+/).length >= 5, `driver ${d.id} card`);
// b93: each perk in the race has its line on the card, and the other way round
for (const d of DRIVERS) ok(d.card.includes('Perk:') && PERKS.rider[d.id], `driver ${d.id} perk and its line`);
for (const v of VEHICLES) ok(typeof TEXT.ridePerk[v.id] === 'string' && PERKS.vehicle[v.id], `vehicle ${v.id} perk and its line`);
for (const v of VEHICLES) ok(typeof TEXT.classCard[v.cls] === 'string' && RACE_CLASSES[v.cls.toLowerCase()], `vehicle ${v.id} class card`);
// b69: every RT.<key> the race page uses exists in RACE_TEXT, and every RACE_TEXT key is used (no dead or missing strings)
const raceSrc = readFileSync(new URL('../race.js', import.meta.url), 'utf8'), used = new Set([...raceSrc.matchAll(/\bRT\.([a-zA-Z]+)/g)].map((m) => m[1]));
for (const k of used) ok(typeof RACE_TEXT[k] === 'string' && RACE_TEXT[k].length > 0, `race.js uses RT.${k}, missing in RACE_TEXT`);
for (const k of Object.keys(RACE_TEXT)) ok(used.has(k), `RACE_TEXT.${k} is never used`);
for (const f of fails) console.log('FAIL', f);
console.log(fails.length ? `config check: FAIL (${fails.length})` : `config check: PASS (${keys.length} select captions, ${raceLines} race lines)`);
process.exit(fails.length ? 1 : 0);
