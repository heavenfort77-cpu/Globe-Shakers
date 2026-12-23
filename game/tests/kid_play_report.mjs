// b91 kid-play report (owner 2026-12-23 "all 4 they work best together"): what the four parts do in real races and what they
// do to the balance. Every globe, layout A, seeds 301..300+N, player bot novice and pro, kid play on and off (same seeds).
// Usage (from game/): node tests/kid_play_report.mjs [N=10] [--gate]   --gate: exit 1 when a line leaves its bar.
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome, progOf } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { watched } from '../kid_play.js';
import { KID_PLAY as KP } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
// SET=show.half:0.2,brace.wind:0.4 tries other values without editing the config
for (const q of (process.env.SET || '').split(',').filter(Boolean)) { const [k, v] = q.split(':'), [a, b] = k.split('.'); if (!(b in KP[a])) throw new Error('no ' + k); KP[a][b] = Number(v); }
const N = Number(process.argv[2]) || 10, GATE = process.argv.includes('--gate'), OUT = {};
for (const kidPlay of [true, false]) for (const skill of ['novice', 'pro']) {
  const a = OUT[skill + (kidPlay ? '' : ' off')] = { n: 0, top4: 0, win: 0, behind: 0, fight: 0, steps: 0, shakes: 0, none: 0, mine: 0, kidOwn: 0, glow: 0, braces: 0, aiBraces: 0, stunts: 0, bluffs: 0, seen: 0, good: 0, first: 0, falls: 0, puts: 0, time: 0 };
  for (const track of Object.keys(BOXES)) for (let sd = 1; sd <= N; sd++) {
    const race = createDomeRace({ track, layout: 'A', seed: 300 + sd, playerSkill: skill, kidPlay, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })) });
    race.phys = createDomePhysics(J, race, BOXES[track]); const me = race.karts[race.player]; let first = 0;
    while (!me.finished && race.t < 300) { stepDome(race, { auto: true });
      for (let e = 0; e < race.evN; e++) if (race.events[e].type === 'shake') { if (!first) first = race.t; if (race.events[e].kart === race.player) a.mine++; else if (race.events[e].kart < 0) a.kidOwn++; }
      if (race.phase === 'race' && race.stepN % 6 === 0) { a.steps++; if (watched(race, me)) a.glow++; const pp = progOf(race, me); if (race.karts.some((k) => k !== me && !k.finished && Math.abs(progOf(race, k) - pp) < 1)) a.fight++; } }
    let win = Infinity; for (const k of race.karts) { if (k.finished) win = Math.min(win, k.finishT); if (k !== me) a.aiBraces += k.kp.braces / 7; }
    a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.behind += (me.finished ? me.finishT : 300) - win; a.shakes += race.shake.used; if (!race.shake.used) a.none++; else a.first += first;
    a.braces += me.kp.braces; a.stunts += me.kp.stunts; a.good += me.kp.goodLand; a.bluffs += race.kp.bluffs; a.seen += race.kp.seen; a.falls += me.falls; a.puts += race.putBacks; a.time += race.t; race.phys.destroy();
  }
  const p = (x) => (x / a.n).toFixed(2), c = (x) => (x / a.n * 100).toFixed(0) + '%';
  console.log(`${(skill + (kidPlay ? ' ON ' : ' off')).padEnd(11)} top4 ${c(a.top4)} win ${c(a.win)} behind ${p(a.behind)} s fight ${(a.fight / a.steps * 100).toFixed(0)}% race ${(a.time / a.n).toFixed(1)} s putbacks ${p(a.puts)} | shakes ${p(a.shakes)} (none ${c(a.none)}, first at ${(a.first / Math.max(1, a.n - a.none)).toFixed(0)} s, player ${p(a.mine)}, unasked ${p(a.kidOwn)}) glow ${(a.glow / a.steps * 100).toFixed(0)}% glances ${p(a.seen)} bluffs ${p(a.bluffs)} braces ${p(a.braces)} (rival ${p(a.aiBraces)}) stunts ${p(a.stunts)} good landings ${p(a.good)}`);
}
// bars (measured 2026-12-23, 80 races each: novice top 4 69% on / 66% off; pro 86 / 76; shakes 1.8, first at 28-32 s; player earns 0.68)
if (GATE) {
  const f = [], ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f.push(m); }, n = OUT.novice, n0 = OUT['novice off'], q = OUT.pro, q0 = OUT['pro off'];
  ok(n.none + q.none === 0, 'every race has a Globe Shake'); ok(n.first / n.n >= 18 && q.first / q.n >= 18, 'the first shake comes after 18 s on average');
  ok(n.top4 / n.n >= n0.top4 / n0.n - 0.1, 'a player who uses no moves places no worse than 10 points below kid play off');
  ok(q.win / q.n <= q0.win / q0.n + 0.15 && q.top4 / q.n >= q0.top4 / q0.n - 0.1, 'a skilled player gains or holds, and does not run away with it');
  ok(q.mine / q.n >= 0.35, 'a skilled player earns a shake in one race of three or more'); ok(q.braces / q.n >= 2, 'a skilled player lands two braces a race or more');
  ok(n0.braces + n0.stunts + n0.good + q0.braces + q0.stunts + q0.good === 0, 'kid play off: none of it runs');
  console.log(`kid play gate: ${f.length ? 'FAIL' : 'PASS'} (${7 - f.length} of 7)`); process.exit(f.length ? 1 : 0);
}
