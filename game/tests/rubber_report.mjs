// b87 rubber-band report (owner 2026-12-20 22:23: "build it on a switch and measure it with the new-player and pro bots").
// Every globe, layout A, seeds 201..200+N, player bot novice and pro (random grid slot, as players start).
// Prints per globe and skill: mean place, top 4 %, wins %, and the gap from the player to the winner (s) at the finish.
// Usage (from game/): node tests/rubber_report.mjs [N=20]   Env: RB=0|1 (switch), RBA, RBB, RBF (rbAhead, rbBehind, rbFull), RBD (rbDead).
// fight = share of race time with a rival within one gate of the player (ahead or behind).
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome, progOf } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { DOME as G } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt();
const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
if (process.env.RB) G.rbOn = process.env.RB === '1';
if (process.env.RBA) G.rbAhead = Number(process.env.RBA);
if (process.env.RBB) G.rbBehind = Number(process.env.RBB);
if (process.env.RBF) G.rbFull = Number(process.env.RBF);
if (process.env.RBD) G.rbDead = Number(process.env.RBD);
const N = Number(process.argv[2] || 20);
console.log(`rubber band ${G.rbOn ? 'ON' : 'OFF'} (ahead -${G.rbAhead}, behind +${G.rbBehind}, from ${G.rbDead} to ${G.rbFull} gates), ${N} races per globe and skill`);
const all = { novice: [0, 0, 0, 0, 0, 0, 0], pro: [0, 0, 0, 0, 0, 0, 0] };
for (const track of Object.keys(BOXES)) {
  const line = [];
  for (const skill of ['novice', 'pro']) {
    const a = [0, 0, 0, 0, 0, 0, 0];   // races, place sum, top4, wins, gap-to-winner sum, fight steps, race steps
    for (let sd = 1; sd <= N; sd++) {
      const roster = ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 }));
      const race = createDomeRace({ track, layout: 'A', seed: 200 + sd, roster, playerSkill: skill });
      race.phys = createDomePhysics(J, race, BOXES[track]);
      const me = race.karts[race.player];
      while (!me.finished && race.t < 300) {
        stepDome(race, { auto: true });
        // fight: a rival within one gate of the player (by place order: the karts just ahead and behind)
        if (race.phase === 'race' && race.stepN % 6 === 0) { a[6]++; const pp = progOf(race, me); if (race.karts.some((k) => k !== me && !k.finished && Math.abs(progOf(race, k) - pp) < 1)) a[5]++; }
      }
      let first = Infinity; for (const k of race.karts) if (k.finished) first = Math.min(first, k.finishT);
      a[0]++; a[1] += me.place; if (me.place <= 4) a[2]++; if (me.place === 1) a[3]++; a[4] += (me.finished ? me.finishT : race.t) - first;
      race.phys.destroy();
    }
    for (let i = 0; i < 7; i++) all[skill][i] += a[i];
    line.push(`${skill} place ${(a[1] / a[0]).toFixed(2)} top4 ${(a[2] / a[0] * 100).toFixed(0)}% wins ${(a[3] / a[0] * 100).toFixed(0)}% behind winner ${(a[4] / a[0]).toFixed(1)} s fight ${(a[5] / a[6] * 100).toFixed(0)}%`);
  }
  console.log(track.padEnd(10), line.join(' | '));
}
for (const skill of ['novice', 'pro']) { const a = all[skill]; console.log(`ALL ${skill.padEnd(6)} place ${(a[1] / a[0]).toFixed(2)} top4 ${(a[2] / a[0] * 100).toFixed(0)}% wins ${(a[3] / a[0] * 100).toFixed(0)}% behind winner ${(a[4] / a[0]).toFixed(1)} s fight ${(a[5] / a[6] * 100).toFixed(0)}%`); }
