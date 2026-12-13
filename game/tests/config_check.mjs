// Config gate: 8 of each, every link valid, every caption present and 8 words or fewer.
import { CONFIG, GLOBES, DRIVERS, VEHICLES, TEXT, CAPTIONS } from '../config.js';
const fails = []; const ok = (c, m) => { if (!c) fails.push(m); };
ok(GLOBES.length === 8 && DRIVERS.length === 8 && VEHICLES.length === 8, 'eight globes, drivers, vehicles');
for (const g of GLOBES) ok(DRIVERS.some((d) => d.id === g.driver), `globe ${g.id} driver link`);
for (const d of DRIVERS) ok(VEHICLES.some((v) => v.id === d.home), `driver ${d.id} home vehicle link`);
for (const v of VEHICLES) ok(CONFIG.classBars[v.cls], `vehicle ${v.id} class`);
for (const d of DRIVERS) ok(d.weight in CONFIG.weightAccel, `driver ${d.id} weight`);
const keys = [...GLOBES, ...DRIVERS, ...VEHICLES].map((x) => x.id).concat(['why', 'why2', 'howGlobes', 'howRider', 'howRide', 'snap', 'push', 'backLine']);
for (const k of keys) { ok(typeof CAPTIONS[k] === 'string', `caption ${k} missing`); if (CAPTIONS[k]) ok(CAPTIONS[k].trim().split(/\s+/).length <= 8, `caption ${k} over 8 words`); }
for (const k of ['stageTrack', 'stageDriver', 'stageVehicle', 'stageDone', 'hintDesktop', 'hintTouch', 'back', 'grabBtn', 'again', 'raceNext', 'barSpeed', 'barTurn', 'barAccel', 'homeRide', 'error', 'cupUp', 'cupDown', 'hintSwipe', 'pickBtn', 'putBack', 'go', 'raceN']) ok(typeof TEXT[k] === 'string', `text ${k} missing`);
for (const f of fails) console.log('FAIL', f);
console.log(fails.length ? `config check: FAIL (${fails.length})` : `config check: PASS (${keys.length} captions)`);
process.exit(fails.length ? 1 : 0);
