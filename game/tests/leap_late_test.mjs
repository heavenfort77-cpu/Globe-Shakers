// b57 late-press gate (owner 2026-12-12: "accept a press shortly after it goes off, else most human can't do it").
// Run 1: the AI drives the player without moves until a loop window opens and closes again; its inputs are recorded.
// Run 2 (control): the same inputs replayed by hand reach the same closing step with no move.
// Run 3: Leap tapped `late` seconds after the window closed (a 0.25 s and a 0.35 s reaction past the end): a loop
// must start, landing ahead of where the press was made. --mutate: with leapLate 0 (the old behaviour) it must fail.
// Usage (from game/): node tests/leap_late_test.mjs [--mutate]
import { createDomeRace, stepDome } from '../dome_sim.js';
import { RACE as R, DOME as G } from '../race_config.js';
// b62: LEAP is switched off in the game (loopOn false, rides automatic); this test switches it back on to keep the
// code behind the switch working until the owner approves removing it
G.loopOn = true; G.curAuto = false;

const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const roster = () => ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
const LATES = [0.25, 0.35];
// the player kart drives itself with no moves and no wobble, so the hand replay matches it step for step
R.skills.lateTest = { grip: 0.93, wobble: 0, drift: true, items: false };

function oneCase(track, layout, seed) {
  // run 1: the AI drives the player (moves off: it never presses Leap); find the first loop window that closes
  const race = createDomeRace({ track, layout, seed, roster: roster(), playerSkill: 'lateTest' }), p = race.karts[race.player];
  const rec = [], auto = { auto: true, steer: 0, go: 1 };
  let open = -1, close = -1;
  for (let n = 0; n < 200 / R.step; n++) {
    if (race.phase === 'race' && !p.hop) { if (p.loopReady && open < 0) open = n; if (!p.loopReady && open >= 0) { close = n; break; } }
    if (race.shake.phase) open = -1;
    stepDome(race, auto); rec.push([p.steer, p.go]);
    if (p.hop) return { skip: 'moved' };
  }
  if (close < 0) return { skip: 'no loop window closed' };
  const replay = (pressAt) => {
    const r2 = createDomeRace({ track, layout, seed, roster: roster(), playerSkill: 'lateTest' }), q = r2.karts[r2.player], inp = { auto: false, steer: 0, go: 0, surf: false, leap: false, grip: false };
    for (let n = 0; n < close + Math.round(1 / R.step); n++) {
      const v = rec[Math.min(n, rec.length - 1)];
      if (n < rec.length) { inp.steer = v[0]; inp.go = v[1]; }
      inp.leap = pressAt >= 0 && n >= pressAt && n < pressAt + 2;
      if (n === close && pressAt < 0) return { closedAgain: !q.loopReady && !q.hop };
      const ri = q.ri; stepDome(r2, inp);
      if (q.hop) { const ahead = ((q.hopI - ri + r2.route.n) % r2.route.n) * r2.route.step; return { started: true, kind: q.hopKind, ahead, at: n }; }
    }
    return { started: false };
  };
  const ctl = replay(-1), hits = LATES.map((l) => replay(close + Math.round(l / R.step)));
  return { win: +((close - open) * R.step).toFixed(2), control: ctl.closedAgain, hits };
}

function gate() {
  const res = [];
  for (const [t, l, s] of [['village', 'A', 1], ['village', 'B', 2], ['village', 'A', 3], ['workshop', 'A', 1], ['lny', 'B', 1], ['nye', 'A', 2], ['ice', 'A', 1]]) {
    const c = oneCase(t, l, s);
    if (c.skip) { res.push([null, `${t}/${l} seed ${s}: skipped (${c.skip})`]); continue; }
    res.push([c.control, `${t}/${l} seed ${s}: replay reaches the end of a ${c.win} s loop window (control)`]);
    LATES.forEach((late, i) => { const h = c.hits[i]; res.push([h.started && h.kind === 1 && h.ahead > 0, `${t}/${l} seed ${s}: Leap ${late} s after the light's window closed loops (${h.started ? 'kind ' + h.kind + ', lands ' + h.ahead.toFixed(3) + ' u ahead' : 'nothing'})`]); });
  }
  return res;
}

const mutate = process.argv.includes('--mutate');
const keep = G.leapLate;
if (mutate) G.leapLate = 0;
const res = gate(), ran = res.filter((r) => r[0] !== null), pass = ran.filter((r) => r[0]).length;
for (const [ok, msg] of res) if (ok !== true) console.log((ok === null ? 'SKIP ' : 'FAIL ') + msg);
G.leapLate = keep;
const need = ran.length >= 9;
if (mutate) console.log(`leap late mutation (leapLate 0): ${pass < ran.length ? 'CAUGHT' : 'MISSED'} (${pass} of ${ran.length} pass)`);
else console.log(`leap late gate: ${pass === ran.length && need ? 'PASS' : 'FAIL'} (${pass} of ${ran.length}${need ? '' : ', too few cases ran'})`);
process.exit(mutate ? (pass < ran.length ? 0 : 1) : (pass === ran.length && need ? 0 : 1));
