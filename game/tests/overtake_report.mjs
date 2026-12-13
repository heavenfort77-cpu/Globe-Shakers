// b64 overtake report (owner 2026-12-13 16:30 "i dont get how i was over take when i see no one"). Full bot races on all 8
// globes, pro and novice player bots. For each 'overtaken' event (the Kid's overtaken call): the kart that went ahead,
// how far it was from the player (world units; the chase camera sits 0.03 behind), and the moment: the passer riding a
// snow current or flying, the player riding or flying (gate: none then, nor in a Shake), a Globe Shake, a put-back, place flip-backs (the player gets the
// place back within 1 s: an overtake nobody saw), or plain passes close by. Usage: node tests/overtake_report.mjs
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const cause = {}, dists = []; let n = 0, races = 0, flips = 0;
const add = (k) => { cause[k] = (cause[k] || 0) + 1; };
for (const track of ['village', 'workshop', 'easter', 'lny', 'valentine', 'nye', 'ice', 'halloween']) for (let s = 1; s <= 3; s++) for (const sk of ['pro', 'novice']) {
  const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: sk });
  race.phys = createDomePhysics(J, race, BOXES[track]); races++; const p = race.karts[race.player]; const pend = [];
  while (race.phase !== 'done' && race.t < 300) {
    const order0 = race.karts.map((k) => k.place), put0 = p.putT;
    stepDome(race, { auto: true });
    for (const q of pend) if (!q.done && race.t - q.t <= 1 && p.place <= q.place0) { q.done = true; flips++; }
    for (let e = 0; e < race.evN; e++) { const ev = race.events[e]; if (ev.type !== 'overtaken') continue; n++;
      const passer = race.karts.find((k) => k.place === p.place - 1 && order0[k.i] > order0[p.i]) || race.karts.find((k) => k.place === p.place - 1);
      const d = Math.hypot(passer.p[0] - p.p[0], passer.p[1] - p.p[1], passer.p[2] - p.p[2]); dists.push(d);
      pend.push({ t: race.t, place0: p.place - 1, done: false });
      if (race.shake.phase) add('during a Globe Shake'); else if (p.putT > 0 || put0 > 0) add('player put back by the Kid');
      else if (p.hop || p.air) add('player riding or in the air'); else if (passer.hop || passer.air) add('passer riding a snow current or in the air');
      else if (passer.putT > 0) add('passer put back'); else if (d > 0.08) add('passer far away (> 0.08)'); else add('plain pass nearby (<= 0.08)');
    }
  }
  race.phys.destroy();
}
const q = (a, f) => [...a].sort((x, y) => x - y)[Math.floor(a.length * f)] || 0;
console.log(`${n} overtaken calls in ${races} races (${(n / races).toFixed(1)} a race); passer distance median ${q(dists, 0.5).toFixed(3)}, p90 ${q(dists, 0.9).toFixed(3)} (camera 0.03 behind, globe radius 0.28)`);
for (const [k, v] of Object.entries(cause).sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${v} (${(100 * v / n).toFixed(0)}%)`);
console.log(`  of all: place won back within 1 s (a flicker): ${flips} (${(100 * flips / n).toFixed(0)}%)`);
// gate [team, b64]: no overtaken call during a Globe Shake or while the player rides or flies
const bad = (cause['during a Globe Shake'] || 0) + (cause['player riding or in the air'] || 0);
console.log(`overtake call gate: ${bad === 0 && n > 0 ? 'PASS' : 'FAIL'} (${bad} calls in a Shake or the player's air)`);
