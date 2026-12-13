// b51 race fairness (game-fairness-testing skill): full races with the player kart driven by bot profiles, logging
// every hit, fall and Kid event that costs the player, with its warning time, and the move-ready windows (how long the
// LEAP light / "Loop ready" text stays on, against a reacting player's reaction time).
// Usage (from game/): node tests/fairness_race.mjs [tracks a,b] [seeds N] [out.json]
// Bots are a floor test, not a human: reaction times are assumptions (fast 0.25 s, comfortable 0.4 s).
import { readFileSync, writeFileSync } from 'node:fs';
import { createDomeRace, stepDome, startShake } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R, DOME as G } from '../race_config.js';
import { TRACKS, TRACK_CONFIG as TC } from '../tracks.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const TR = (process.argv[2] || 'village,lny,workshop,halloween').split(','), SEEDS = +(process.argv[3] || 3), OUT = process.argv[4];
const PROFILES = ['pro', 'fair', 'novice'], LIMIT = 300, HIST = 2000, CONE = Math.cos(30 * Math.PI / 180), FAST = 0.25, COMF = 0.4;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function run(track, seed, skill) {
  const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
  const race = createDomeRace({ track, layout: 'A', seed, roster, playerSkill: skill });
  race.phys = createDomePhysics(J, race, BOXES[track]);
  const pl = race.karts[race.player], hp = new Float32Array(HIST * 3), hv = new Float32Array(HIST * 3), ht = new Float32Array(HIST), hm = new Float32Array(HIST);
  let hn = 0, fallE = null, shakeT = -9, shPh = 0, liftMid = 0, lifts = 0, prop = pl.propHits, kart = pl.kartHits, falls = pl.falls, puts = race.putBacks, lastEyes = -9, win = null, shake2 = false;
  const ev = [], wins = [];
  // a Globe Shake by a rival twice a race, as dome_sim_test does
  while (race.phase !== 'done' && race.t < LIMIT) {
    if ((Math.abs(race.t - 40) < R.step / 2 || Math.abs(race.t - 90) < R.step / 2) && !race.shake.phase && race.shake.used < G.shakeMax) startShake(race, 2);
    const wasHop = pl.hop;
    stepDome(race, { auto: true });
    // the Globe Shake warning starts when its phase goes 0 -> 1 (a forced shake emits before stepDome clears events)
    if (race.shake.phase === 1 && shPh === 0) shakeT = race.t - R.step;
    if (race.shake.phase === 2 && shPh === 1) { lifts++; if (pl.hop) liftMid++; }
    shPh = race.shake.phase;
    for (let e = 0; e < race.evN; e++) { const x = race.events[e]; if (x.type === 'tiltEyes') lastEyes = race.t; if (x.type === 'shake' && x.kart !== race.player) ev.push({ cause: 'globe shake', t: race.t, warn: G.shakeWarn, moveCut: !!pl.hop }); }
    // history: position, velocity, grip margin on the glass (falls when it drops below 0)
    const i = hn % HIST; hp.set(pl.p, i * 3); hv.set(pl.vel, i * 3); ht[i] = race.t;
    const sp2 = dot(pl.vel, pl.vel); hm[i] = !pl.air && !pl.hop ? (sp2 / TC.globeR + (pl.gripIn ? G.gripStick : G.stick) * G.gravity - dot(race.g, pl.n)) / (G.stick * G.gravity) : 9; hn++;
    if (pl.falls > falls && !(fallE && fallE.shakeLift)) {
      // margin as a share of the plain stick force: foreseeable from when it last stood at 0.5 or more
      let w = 0; for (let b = 1; b < Math.min(hn, HIST); b++) { const j = (hn - 1 - b) % HIST; if (hm[j] >= 0.5) break; w = race.t - ht[j]; }
      const tiltT = race.t - lastEyes;
      if (race.shake.phase) { fallE = { cause: 'lifted to the ceiling by a Globe Shake', t: race.t, warn: +(race.t - shakeT).toFixed(2), sp: 0, t0: race.t, ny: 0, gripping: pl.gripIn, sinceEyes: 99, shakeLift: true }; falls = pl.falls; }
      else fallE = { cause: tiltT < G.eyesLead + G.handLead + G.tiltTime + 1.5 ? 'fall off glass (after a Kid tilt tell)' : 'fall off glass (speed, no tell)', t: race.t, warn: +w.toFixed(3), sinceEyes: +tiltT.toFixed(2), gripping: pl.gripIn, ny: +pl.n[1].toFixed(2), sp: +Math.sqrt(sp2).toFixed(3), t0: race.t, gAway: +(dot(race.g, pl.n) / G.gravity).toFixed(2), tilt: race.tilt.phase, shakePh: race.shake.phase, gy: +(race.g[1] / G.gravity).toFixed(2) };
      falls = pl.falls;
    }
    // a fall that lands within 0.3 s and falls again within 0.3 s is one slide-off episode (the kart hops down the glass)
    if (fallE && !pl.air) { fallE.air = +(race.t - fallE.t0).toFixed(2);
      const last = ev.length && ev[ev.length - 1];
      if (last && last.slide && fallE.t0 - last.tEnd < 0.3) { last.hops++; last.tEnd = race.t; last.dur = +(race.t - last.t).toFixed(2); }
      else ev.push(Object.assign(fallE, { slide: true, hops: 1, tEnd: race.t, dur: fallE.air }));
      fallE = null; }
    for (const [cnt, name] of [[pl.propHits - prop, 'prop hit'], [pl.kartHits - kart, 'kart bump']]) if (cnt > 0) {
      // warning: how long the hit spot had been ahead of the kart (inside a 30 degree cone, getting closer)
      let w = 0; const P = pl.p;
      for (let b = 1; b < Math.min(hn, HIST); b++) { const j = (hn - 1 - b) % HIST, d = [P[0] - hp[j * 3], P[1] - hp[j * 3 + 1], P[2] - hp[j * 3 + 2]], dl = Math.hypot(...d), v = [hv[j * 3], hv[j * 3 + 1], hv[j * 3 + 2]], vl = Math.hypot(...v);
        if (dl < 1e-4) { w = race.t - ht[j]; continue; } if (vl < 1e-4 || dot(d, v) / (dl * vl) < CONE) break; w = race.t - ht[j]; }
      // b63: where on the route (route sample and unrolled uv), and the nearest declared pinch of this layout (units)
      const rt = race.route, u = [rt.s[pl.ri] / TC.unit * Math.cos(rt.th[pl.ri]), rt.s[pl.ri] / TC.unit * Math.sin(rt.th[pl.ri])];
      const pin = Math.min(9, ...(race.def.pinches || []).filter((q) => (q.lay || race.layout) === race.layout).map((q) => Math.hypot(u[0] - q.x, u[1] - q.z)));
      ev.push({ cause: name, t: race.t, warn: +w.toFixed(3), ri: pl.ri, u: [+u[0].toFixed(2), +u[1].toFixed(2)], pin: +pin.toFixed(2) });
    }
    prop = pl.propHits; kart = pl.kartHits;
    if (race.putBacks > puts) { puts = race.putBacks; }
    // move-ready windows: contiguous steps with the LEAP light on (loop or ride ready, or b57's late-press time); cut short when a move starts (censored)
    const ready = race.phase === 'race' && !pl.hop && (pl.loopReady || pl.loopLate > 0 || pl.curReady >= 0 || pl.curLate > 0);
    if (ready && !win) win = { t0: race.t, kind: pl.curReady >= 0 ? 'ride' : 'loop' };
    if (!ready && win) { if (!(pl.hop && !wasHop)) wins.push({ kind: win.kind, len: race.t - win.t0 }); win = null; }
  }
  race.phys.destroy();
  return { lifts, liftMid, track, seed, skill, finished: pl.finished, time: +(pl.finished ? pl.finishT : race.t).toFixed(1), place: pl.place, ev, wins, falls: pl.falls, props: pl.propHits, bumps: pl.kartHits };
}

const q = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const runs = [];
for (const t of TR) { if (!TRACKS.find((x) => x.id === t)) { console.log('no track ' + t); continue; } for (const sk of PROFILES) for (let s = 1; s <= SEEDS; s++) runs.push(run(t, s * 7919, sk)); }
console.log('profile  races  finished  mean time  mean place  falls  prop hits  bumps');
for (const sk of PROFILES) { const r = runs.filter((x) => x.skill === sk), m = (f) => (r.reduce((s, x) => s + f(x), 0) / r.length).toFixed(1);
  console.log(`${sk.padEnd(8)} ${String(r.length).padStart(5)} ${String(r.filter((x) => x.finished).length).padStart(9)} ${m((x) => x.time).padStart(10)} ${m((x) => x.place).padStart(11)} ${m((x) => x.falls).padStart(6)} ${m((x) => x.props).padStart(10)} ${m((x) => x.bumps).padStart(6)}`); }
console.log('\ncause (all profiles)                         count  median warn  <0.25 s  <0.4 s');
const all = runs.flatMap((r) => r.ev), causes = [...new Set(all.map((e) => e.cause))];
for (const e of all) if (e.slide && !e.shakeLift) e.cause = e.dur < 0.3 ? 'fall, single micro hop (< 0.3 s)' : e.cause.replace('fall off glass', 'slide off the glass') + (e.sinceEyes < 9 && e.cause.includes('speed') ? '' : '');
const causes2 = [...new Set(all.map((e) => e.cause))]; causes.length = 0; causes.push(...causes2);
const table = causes.map((c) => { const w = all.filter((e) => e.cause === c).map((e) => e.warn); return { cause: c, n: w.length, med: +q(w, 0.5).toFixed(2), u25: Math.round(100 * w.filter((x) => x < FAST).length / w.length), u40: Math.round(100 * w.filter((x) => x < COMF).length / w.length) }; }).sort((a, b) => b.n - a.n);
for (const r of table) console.log(`${r.cause.padEnd(44)} ${String(r.n).padStart(5)} ${String(r.med).padStart(12)} ${String(r.u25).padStart(7)}% ${String(r.u40).padStart(6)}%`);
const sl = all.filter((e) => e.slide && !e.shakeLift && e.dur >= 0.3); console.log(`slide-offs: ${sl.length}, median ${q(sl.map((e) => e.dur), 0.5).toFixed(2)} s long, ${q(sl.map((e) => e.hops), 0.5)} hops; gripping at the start ${sl.filter((e) => e.gripping).length}; median floor-normal y ${q(sl.map((e) => e.ny), 0.5)}, speed ${q(sl.map((e) => e.sp), 0.5)}`);
const shk = all.filter((e) => e.cause === 'globe shake'); console.log(`Globe Shake lifts that caught the player mid loop or ride: ${runs.reduce((s, r) => s + r.liftMid, 0)} of ${runs.reduce((s, r) => s + r.lifts, 0)}`);
console.log('\nmove-ready windows (LEAP light on; a reacting player presses after the light comes on)');
const W = runs.flatMap((r) => r.wins);
for (const k of ['loop', 'ride']) { const l = W.filter((w) => w.kind === k).map((w) => w.len); if (!l.length) continue;
  console.log(`${k.padEnd(5)} windows ${l.length}, median ${q(l, 0.5).toFixed(2)} s, p10 ${q(l, 0.1).toFixed(2)} s; reachable by a fast reaction (0.25 s) ${Math.round(100 * l.filter((x) => x > FAST).length / l.length)}%, comfortable (0.4 s) ${Math.round(100 * l.filter((x) => x > COMF).length / l.length)}%`); }
console.log('\nper track (all profiles): falls / prop hits / bumps per race, loop+ride windows per race');
for (const t of TR) { const r = runs.filter((x) => x.track === t); if (!r.length) continue; const m = (f) => (r.reduce((s, x) => s + f(x), 0) / r.length).toFixed(1); console.log(`${t.padEnd(10)} ${m((x) => x.falls)} / ${m((x) => x.props)} / ${m((x) => x.bumps)}, windows ${m((x) => x.wins.length)}`); }
if (OUT) writeFileSync(OUT, JSON.stringify({ runs, table }, null, 1));
