// b54 phone fix gate: a Leap press made shortly before a loop or ride is ready still fires it (owner 2026-12-12:
// "on phone leap etc don't seem to work"; ready windows measured 0.13-0.25 s, shorter than a reaction).
// Run 1: the AI drives the player and the first step where a ride or loop is ready is found; its steering is recorded.
// Run 2 (control): the same inputs replayed by hand reach the same ready step (proves the replay matches).
// Run 3: Leap tapped for two steps, `early` seconds before that step, then released: the move must start.
// --mutate: the same with leapBuffer 0 (the old behaviour) must fail.
// Usage (from game/): node tests/leap_buffer_test.mjs [--mutate]
import { createDomeRace, stepDome } from '../dome_sim.js';
import { RACE as R, DOME as G } from '../race_config.js';
// b62: LEAP is switched off in the game (loopOn false, rides automatic); this test switches it back on to keep the
// code behind the switch working until the owner approves removing it
G.loopOn = true; G.curAuto = false;

const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const roster = () => ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
const early = 0.3;

function oneCase(track, layout, seed) {
  // run 1: AI drives the player; record what it set each step until the first ready step
  let race = createDomeRace({ track, layout, seed, roster: roster() }), p = race.karts[race.player];
  const rec = [], auto = { auto: true, steer: 0, go: 1 };
  let ready = -1, kind = '';
  for (let n = 0; n < 200 / R.step && ready < 0; n++) {
    if (race.phase === 'race' && (p.loopReady || p.curReady >= 0) && !p.hop) { ready = n; kind = p.curReady >= 0 ? 'ride' : 'loop'; break; }
    stepDome(race, auto); rec.push([p.steer, p.go, p.surfIn, p.gripIn]);
    if (p.hop) return { skip: 'AI moved first' };
  }
  if (ready < 0) return { skip: 'never ready' };
  // b63: no moves during a Globe Shake by design (b53); a ready moment inside one (lny/B seed 1: the loop lights as the
  // lifted kart lands, so the press 0.3 s before falls in the air) is not a Leap case
  if (race.shake.phase) return { skip: 'ready during a Globe Shake' };
  const replay = (pressAt) => {
    const r2 = createDomeRace({ track, layout, seed, roster: roster() }), q = r2.karts[r2.player], inp = { auto: false, steer: 0, go: 0, surf: false, leap: false, grip: false };
    for (let n = 0; n < ready + Math.round(1 / R.step); n++) {
      const v = rec[Math.min(n, rec.length - 1)];
      if (n < rec.length) { inp.steer = v[0]; inp.go = v[1]; inp.surf = v[2]; inp.grip = v[3]; }
      inp.leap = pressAt >= 0 && n >= pressAt && n < pressAt + 2;
      if (n === ready && pressAt < 0) return { readyAgain: q.loopReady || q.curReady >= 0 };
      stepDome(r2, inp);
      if (q.hop) return { started: true, at: n };
    }
    return { started: false };
  };
  const ctl = replay(-1), hit = replay(ready - Math.round(early / R.step));
  return { kind, ready: +(ready * R.step).toFixed(2), control: ctl.readyAgain, started: hit.started };
}

function gate() {
  const res = [];
  // b63: the routes changed (floor routes), so the case for each track and layout is the first seed from the listed
  // one whose hand replay matches the AI run (the control); the replay can drift by float rounding (workshop/A seed 1:
  // 4e-7 m at 11.35 s), which says nothing about Leap. The control is still reported for the seed used.
  for (const [t, l, s0] of [['village', 'A', 1], ['village', 'B', 2], ['village', 'A', 3], ['workshop', 'A', 1], ['lny', 'B', 1]]) {
    let c, s = s0;
    for (; s < s0 + 8; s++) { c = oneCase(t, l, s); if (!c.skip && c.control) break; }  // skipped seeds are passed over too
    if (s === s0 + 8) s = s0, c = oneCase(t, l, s0);
    if (c.skip) { res.push([null, `${t}/${l} seed ${s}: skipped (${c.skip})`]); continue; }
    res.push([c.control, `${t}/${l} seed ${s}: replay reaches the ${c.kind} ready at ${c.ready} s (control)`]);
    res.push([c.started, `${t}/${l} seed ${s}: Leap tapped ${early} s before the ${c.kind} is ready starts it`]);
  }
  return res;
}

const mutate = process.argv.includes('--mutate');
const keep = G.leapBuffer;
if (mutate) G.leapBuffer = 0;
const res = gate(), ran = res.filter((r) => r[0] !== null), pass = ran.filter((r) => r[0]).length;
for (const [ok, msg] of res) if (ok !== true) console.log((ok === null ? 'SKIP ' : 'FAIL ') + msg);
G.leapBuffer = keep;
const need = ran.length >= 6;
if (mutate) console.log(`leap buffer mutation (leapBuffer 0): ${pass < ran.length ? 'CAUGHT' : 'MISSED'} (${pass} of ${ran.length} pass)`);
else console.log(`leap buffer gate: ${pass === ran.length && need ? 'PASS' : 'FAIL'} (${pass} of ${ran.length}${need ? '' : ', too few cases ran'})`);
process.exit(mutate ? (pass < ran.length ? 0 : 1) : (pass === ran.length && need ? 0 : 1));
