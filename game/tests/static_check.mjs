// Static perf gate (owner rule 24): no object creation, closures, array chains, name lookups,
// audio-graph nodes or unchecked DOM writes inside FRAME and EVENT regions of main.js, race.js, dome_sim.js and dome_phys.js.
import { readFileSync } from 'node:fs';
const FILES = ['main.js', 'race.js', 'dome_sim.js', 'kid_play.js', 'shake_ride.js', 'kid_glow.js', 'ceil_road.js', 'set_piece.js', 'train_art.js', 'fire_art.js', 'works_art.js', 'ghost_art.js', 'ice_art.js', 'belt_art.js', 'puddle_art.js', 'egg_art.js', 'burn_art.js', 'track_shape.js', 'race_map.js', 'cross_art.js', 'room_art.js', 'sparkle.js', 'kid_glass.js', 'kid_spot.js', 'dome_phys.js', 'route_border.js', 'kid3d.js'];
const RULES = [
  [/\bnew\s+[A-Z]/, 'object creation'], [/=>/, 'closure'], [/\bfunction\s*\(/, 'closure'],
  [/\.(map|filter|reduce|forEach|slice|concat|sort|findIndex|find)\(/, 'array chain'],
  [/getObjectByName|traverse\(|querySelector|getElementById/, 'name lookup or traversal'],
  [/create(Oscillator|Gain|BiquadFilter|ScriptProcessor|Analyser|Convolver)/, 'audio node'],
  [/\.(innerHTML|textContent)\s*=|\.style\.\w+\s*=/, 'unchecked DOM write'],
  [/=\s*\[|=\s*\{(?!\s*$)/, 'array or object literal'], [/for\s*\(\s*const\s+\w+\s+of\s+\[/, 'array literal in loop'],
];
let region = null, fails = 0, scanned = 0;
for (const file of FILES) { region = null; readFileSync(new URL('../' + file, import.meta.url), 'utf8').split('\n').forEach((line, n) => {
  if (/\/\/ (FRAME|EVENT)-START/.test(line)) { region = line.match(/(FRAME|EVENT)/)[1]; return; }
  if (/\/\/ (FRAME|EVENT)-END/.test(line)) { region = null; return; }
  if (!region) return; scanned++;
  const code = line.replace(/\/\/.*$/, '').replace(/'[^']*'/g, "''");
  for (const [re, what] of RULES) if (re.test(code)) { fails++; console.log(`FAIL ${file}:${n + 1} [${region}] ${what}: ${line.trim().slice(0, 110)}`); }
}); }
console.log(fails ? `static check: FAIL (${fails}) over ${scanned} lines` : `static check: PASS over ${scanned} lines`);
process.exit(fails ? 1 : 0);
