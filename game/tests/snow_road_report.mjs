// b99 deep snow stretches on the road (SNOW_ROAD): where they stand, what a pass costs on the clear line, off it and with
// BOOST, and what they do to the balance (same seeds with and without). Usage (from game/):
// node tests/snow_road_report.mjs [N=80] [--gate] [--mutate] [--globes=a,b]   --mutate: no slow-down (the check must fail)
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { SNOW_ROAD as SR } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(), BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const N = Number(process.argv[2]) || 80, GATE = process.argv.includes('--gate'), MUT = process.argv.includes('--mutate');
if (MUT) SR.plough = 1, SR.h = 0.00001;
const f = []; let lines = 0; const ok = (c, m) => { lines++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) f.push(m); };
const ONLY = (process.argv.find((a) => a.startsWith('--globes=')) || '').slice(9).split(',').filter(Boolean);
for (const track of Object.keys(SR.globes).filter((t) => SR.globes[t] && (!ONLY.length || ONLY.includes(t)))) {
  const want = SR.globes[track], out = {}, pass = { line: [0, 0], deep: [0, 0], boost: [0, 0] };
  for (const on of [true, false]) for (const skill of ['novice', 'pro']) {
    const a = out[skill + (on ? '' : ' off')] = { n: 0, top4: 0, win: 0, behind: 0, time: 0, puts: 0, deepMe: 0, deepAi: 0, inMe: 0, inAi: 0 };
    for (let sd = 1; sd <= N; sd++) {
      const race = createDomeRace({ track, layout: sd % 2 ? 'A' : 'B', seed: 500 + sd, playerSkill: skill, snowRoad: on, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })) });
      race.phys = createDomePhysics(J, race, BOXES[track]); const me = race.karts[race.player];
      if (on && sd <= 2 && skill === 'novice') for (const L of sd === 1 ? ['A', 'B'] : []) { const rt = race.routes[L]; ok(rt.sdAt.length >= 1 || rt.sdTurn < 0, `${track} ${L}: ${rt.sdAt.length} of up to ${want} stretches, at ${rt.sdAt.map((i) => (i / rt.n * 100).toFixed(0) + '% of the lap').join(', ')}`); }
      const P = race.karts.map(() => null);
      while (!me.finished && race.t < 300) {
        stepDome(race, { auto: true }); if (!on || race.phase !== 'race') continue;
        for (const k of race.karts) {
          const rt = race.route, d = !k.air && !k.hop && !k.fl.m && k.putT <= 0 && rt.sdK ? rt.sdK[k.ri] : 0; let q = P[k.i];
          if (d > 0) { if (!q) q = P[k.i] = { t0: race.t, i0: k.ri, n: 0, deep: 0, b: 0 }; q.n++; q.i1 = k.ri; if (k.snowR > SR.h * 0.3) q.deep++; if (k.surfT > 0) q.b++; const m = k === me; a[m ? 'inMe' : 'inAi']++; if (k.snowR > SR.h * 0.3) a[m ? 'deepMe' : 'deepAi']++; }
          else if (q) { if ((q.i1 - q.i0) * rt.step > SR.len * 0.85) { const w = q.b > q.n * 0.5 ? 'boost' : q.deep > q.n * 0.5 ? 'deep' : q.deep < q.n * 0.1 ? 'line' : ''; if (w) { pass[w][0]++; pass[w][1] += race.t - q.t0; } } P[k.i] = null; }
        }
      }
      let win = Infinity; for (const k of race.karts) if (k.finished) win = Math.min(win, k.finishT);
      a.n++; if (me.place <= 4) a.top4++; if (me.place === 1) a.win++; a.behind += (me.finished ? me.finishT : 300) - win; a.time += race.t; a.puts += race.putBacks; race.phys.destroy();
    }
    const c = (x) => (x / a.n * 100).toFixed(0) + '%';
    console.log(`${track} ${(skill + (on ? ' ON' : ' off')).padEnd(10)} top4 ${c(a.top4)} win ${c(a.win)} behind ${(a.behind / a.n).toFixed(2)} s race ${(a.time / a.n).toFixed(1)} s putbacks ${(a.puts / a.n).toFixed(2)}` + (on ? ` | of time in a stretch, deep: player ${(a.deepMe / a.inMe * 100).toFixed(0)}%, rivals ${(a.deepAi / a.inAi * 100).toFixed(0)}%` : ''));
  }
  // controlled: the same kart alone, set down before the same stretch on a level floor, steered along the clear line, along the
  // far side of the road from it, and along the far side with BOOST lit at the start of the snow
  // (b118: the clear line runs down the middle, 7.2 mm to each side: the far side is the snow beyond it)
  const FAR = Math.max(0.0075, SR.lineHalf + SR.lineEdge + 0.0006);
  const ctl = (L, at, how, side) => {
    const race = createDomeRace({ track, layout: L, seed: 1, kidPlay: false, roster: [{ driver: 'santa', vehicle: 'tincar', player: true }] }), rt = race.route, k = race.karts[0]; race.tilt.phase = 'wait'; race.tilt.t = 1e9;
    while (race.phase === 'countdown') stepDome(race, { steer: 0, go: 0 });
    const lat = (i) => { const l = rt.sdL[(i + rt.n) % rt.n] || rt.sdL[at]; return how === 'line' ? l : (l || (side ? 1 : -1)) > 0 ? -FAR : FAR; };
    const s = (at - 20 + rt.n) % rt.n, B = (i) => { const j = i * 3, N = rt.nrm, T = rt.tan; return [N[j + 1] * T[j + 2] - N[j + 2] * T[j + 1], N[j + 2] * T[j] - N[j] * T[j + 2], N[j] * T[j + 1] - N[j + 1] * T[j]]; };
    const b0 = B(s); for (let a = 0; a < 3; a++) { k.p[a] = rt.pos[s * 3 + a] + b0[a] * lat(at); k.f[a] = rt.tan[s * 3 + a]; k.vel[a] = k.f[a] * 0.045; } k.ri = s; k.gate = Math.max(0, rt.gates.findIndex((g) => g > s)); k.lastGateT = race.t; k.surf = 1; k.putT = 0; race.tilt.t = 1e9;
    let t0 = 0, dp = 0, n = 0; const w = Math.round(SR.len / rt.step), end = race.t + 12;
    while (race.t < end) {
      const i = (k.ri + 6) % rt.n, b = B(i), o = lat(k.ri < at ? at : i); let dx = 0, dy = 0; const l = [k.n[1] * k.f[2] - k.n[2] * k.f[1], k.n[2] * k.f[0] - k.n[0] * k.f[2], k.n[0] * k.f[1] - k.n[1] * k.f[0]];
      for (let a = 0; a < 3; a++) { const d = rt.pos[i * 3 + a] + b[a] * o - k.p[a]; dx += d * k.f[a]; dy += d * l[a]; }
      k.lastGateT = race.t; race.tilt.t = 1e9; const inn = k.ri >= at && k.ri < at + w; if (inn && !t0) t0 = race.t; if (inn) { n++; dp += k.snowR / SR.h; }
      stepDome(race, { steer: Math.max(-1, Math.min(1, Math.atan2(dy, dx) * 3)), go: 1, surf: how === 'boost' && inn ? 1 : 0 }); if (k.ri >= at + w && t0) return [race.t - t0, dp / n];
    }
    return [NaN, 0];
  };
  const T = { line: [], far: [], boost: [] }; for (const L of ['A', 'B']) for (const at of createDomeRace({ track, layout: L, seed: 1, roster: [{ driver: 'santa', vehicle: 'tincar', player: true }] }).route.sdAt) for (const h of Object.keys(T)) for (const side of [0, 1]) T[h].push(ctl(L, at, h, side));
  const av = (h) => T[h].reduce((x, y) => x + y[0], 0) / T[h].length; console.log(`${track} controlled pass, s (mean depth): ` + Object.keys(T).map((h) => `${h} ${T[h].map((x) => `${x[0].toFixed(2)} (${x[1].toFixed(2)})`).join(' ')}`).join(' | '));
  const m = (w) => pass[w][1] / pass[w][0]; console.log(`${track} one pass: ` + Object.keys(pass).map((w) => `${w} ${m(w).toFixed(2)} s (${pass[w][0]})`).join(', '));
  ok(av('far') >= av('line') * 1.15, `${track}: deep snow costs at least 15% more time than the clear line`);
  ok(av('boost') - av('line') <= (av('far') - av('line')) * 0.4, `${track}: BOOST through saves at least 60% of what the deep snow costs`);
  const o = out; ok((o.novice.deepAi + o.pro.deepAi) / (o.novice.inAi + o.pro.inAi) <= 0.4, `${track}: rivals take the clear line most of the time`);
  ok(Math.abs(o.novice.top4 / o.novice.n - o['novice off'].top4 / N) <= 0.15 && Math.abs(o.pro.top4 / N - o['pro off'].top4 / N) <= 0.15, `${track}: top 4 within 15 points of the same races without`);
  ok(o.novice.puts <= o['novice off'].puts + 0.3 * N, `${track}: no more put-backs`);
}
console.log(`snow road: ${f.length ? 'FAIL' : 'PASS'} (${lines - f.length} of ${lines})`); process.exit(GATE && f.length ? 1 : 0);
