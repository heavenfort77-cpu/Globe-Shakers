// b64 fall-call report (owner 2026-12-13 16:29 "how come there a off you pop?"): full bot races on all 8 globes, pro and
// novice player bots; per race, the player's 'fall' events (the Kid's "Oopsie" / "Off you pop... back on!" line and the
// fall sound) by cause: fell off the glass outside a Globe Shake lift, during the lift, put back (stuck or no gate 25 s).
// Gate [team]: no 'fall' event during a Globe Shake lift; real falls and put-backs still send it.
// Usage (from game/): node tests/fall_call_report.mjs
import { readFileSync } from 'node:fs';
import { createDomeRace, stepDome } from '../dome_sim.js';
import { createDomePhysics } from '../dome_phys.js';
import { RACE as R } from '../race_config.js';
import initJolt from 'jolt-physics/wasm';
const J = await initJolt(); const BOXES = JSON.parse(readFileSync(new URL('../assets/colliders.json', import.meta.url)));
const ROSTER = ['santa:sleigh', 'elf:tincar', 'frost:skate', 'time:rocket', 'lion:dragon', 'cupid:choco', 'bunny:egg', 'jack:cauldron'];
const c = { glass: 0, lift: 0, put: 0, liftFalls: 0 }; let races = 0;
for (const track of ['village', 'workshop', 'easter', 'lny', 'valentine', 'nye', 'ice', 'halloween']) for (let s = 1; s <= 3; s++) for (const sk of ['pro', 'novice']) {
  const race = createDomeRace({ track, layout: 'A', seed: s * 7919, roster: ROSTER.map((r, i) => ({ driver: r.split(':')[0], vehicle: r.split(':')[1], player: i === 7 })), playerSkill: sk });
  race.phys = createDomePhysics(J, race, BOXES[track]); races++; const p = race.karts[race.player];
  while (race.phase !== 'done' && race.t < 300) {
    const f0 = p.falls; stepDome(race, { auto: true });
    if (p.falls > f0 && race.shake.phase === 2) c.liftFalls += p.falls - f0;
    for (let e = 0; e < race.evN; e++) { const ev = race.events[e]; if (ev.type !== 'fall') continue;
      if (p.putT > 0 && p.putT >= R.putBackTime - R.step * 1.5) c.put++; else if (race.shake.phase === 2) c.lift++; else c.glass++; }
  }
  race.phys.destroy();
}
const ok = c.lift === 0 && c.liftFalls > 0;
console.log(`player fall calls per race over ${races} races: off the glass ${(c.glass / races).toFixed(2)}, put back ${(c.put / races).toFixed(2)}, during Globe Shake lifts ${(c.lift / races).toFixed(2)} (lift falls counted ${(c.liftFalls / races).toFixed(2)})`);
console.log(`fall call gate: ${ok ? 'PASS' : 'FAIL'}${c.liftFalls ? '' : ' (no Globe Shake lift happened: not measured)'}`);
