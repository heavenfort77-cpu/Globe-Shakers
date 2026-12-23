// b91 the Kid's eyes and shake as play (owner 2026-12-23 21:56 "all 4 they work best together"). Logic only (no drawing, no
// three), called by dome_sim.js once a step; values and the four switches in race_config.js KID_PLAY.
// 1 brace: press GRIP while the Kid's eyes turn, before the mittens: no knock and a head start on the slingshot. Sometimes
//   it is a bluff (eyes, no mittens, no tilt).
// 2 show: the Kid watches a stretch of road (the gold glow); moves done on it fill the kart's shake meter.
// 3 earn: a full meter makes the Kid shake the globe (this replaces the old random chance per gate).
// 4 ride: tap GRIP on the beat while on the ceiling: land with a boost; miss them all and land slowly.
import { KID_PLAY as KP, DOME as G, RACE as R } from './race_config.js';

// length of a shake's phase 2 (b97: the flight up belongs to it)
export const ceilT = G.shakeRide ? G.shakeUp + G.shakeCeiling : G.shakeCeiling;
export function createKidPlay(opts, rng) {
  const on = KP.on && opts.kidPlay !== false;
  return { brace: on && KP.brace.on, show: on && KP.show.on, earn: on && KP.show.on && KP.earn.on, ride: on && KP.ride.on,
    rand: rng((opts.seed || 1) * 53 + 29), eyes: on && KP.brace.on ? KP.brace.eyesLead : G.eyesLead, eyesT: 0, seen: 0, bluffed: false, bluffs: 0, spot: -1, beat: -1 };
}
// per kart: brace 0 none, 1 armed; bTry the bot's press time in this glance (-1: not this time); m the shake meter (0-1)
export function createKartPlay() { return { prev: false, brace: 0, bTry: -1, hold: false, m: 0, fullT: 0, moveT: 0, place: 0, hits: 0, spent: false, tapT: -9, land: -1, daze: 1, dazeT: 0, braces: 0, stunts: 0, earned: 0, goodLand: 0 }; }

// FRAME-START (per-step code: no allocation, no closures, no lookups by name)
// the glance starts: is it a bluff, which stretch does the Kid watch next, which bots try the brace
export function glance(race) {
  const kp = race.kp, ks = race.karts; kp.seen++; kp.eyesT = 0; kp.bluff = false;
  if (kp.brace) {
    kp.bluff = kp.seen > KP.brace.firstReal && !kp.bluffed && kp.rand() < KP.brace.bluff; kp.bluffed = kp.bluff; if (kp.bluff) kp.bluffs++;
    for (let i = 0; i < ks.length; i++) { const k = ks[i]; k.kp.bTry = kp.rand() < (k.skill.brace || 0) ? k.react + KP.brace.botThink * (0.5 + kp.rand()) : -1; }
  }
  if (kp.show && !race.shake.phase && (!kp.earn || race.shake.used < G.shakeMax)) {
    // the stretch starts just ahead of one of the toys, any place with the same chance
    let j = Math.floor(kp.rand() * ks.length); for (let c = 0; c < ks.length && ks[j].finished; c++) j = (j + 1) % ks.length;
    kp.spot = (ks[j].ri + Math.round((KP.show.ahead + KP.show.half) / race.route.step)) % race.route.n;
  } else kp.spot = -1;
}
// inside the glow: on the road within `half` of its middle along the route
export function watched(race, k) {
  const kp = race.kp; if (kp.spot < 0 || race.shake.phase || k.finished) return false;
  const n = race.route.n, d = Math.abs(k.ri - kp.spot); return Math.min(d, n - d) * race.route.step <= KP.show.half;
}
function stunt(race, k, pts, emit, code) {
  const kp = race.kp; if (!kp.show || race.phase !== 'race' || (kp.earn && race.shake.used >= G.shakeMax)) return;
  if (k.kp.m < 1 && k.kp.m + pts >= 1) k.kp.fullT = race.t;
  k.kp.m = Math.min(1, k.kp.m + pts); k.kp.stunts++; if (k.i === race.player) emit(race, 'stunt', k.i, code);
}
// moves the sim reports: 1 slingshot, 2 ring ride, 3 BOOST (4 pass and 5 brace are found below)
export function move(race, k, code, emit) { if (watched(race, k)) stunt(race, k, code === 1 ? KP.show.sling : code === 2 ? KP.show.ride : KP.show.boost, emit, code); }
// bots: hold GRIP from their press until the globe tips (the mittens never come on a bluff: they let go)
export function botBrace(race, k) {
  const q = k.kp, ph = race.tilt.phase; if (!race.kp.brace) return false;
  if (ph === 'eyes') q.hold = q.bTry >= 0 && race.kp.eyesT >= q.bTry && !k.air && !k.hop;
  else if (ph === 'tilt' && q.hold) { q.hold = false; k.slingT = 2; }
  else if (ph === 'wait') q.hold = false;
  return q.hold;
}
// one step for one kart, before it moves
export function kartPlay(race, k, dt, emit) {
  const kp = race.kp, q = k.kp, ph = race.tilt.phase, grip = G.gripOn && k.gripIn, press = grip && !q.prev; q.prev = grip;
  if (kp.brace) {
    if (!grip || k.air || k.hop) q.brace = 0;
    else if (press && ph === 'eyes') q.brace = 1;
    else if (q.brace && ph === 'tilt') {
      q.brace = 0; q.braces++; k.wind = Math.min(G.windMax, k.wind + KP.brace.wind * G.windMax);
      if (k.i === race.player) emit(race, 'brace', k.i, -1);
      stunt(race, k, KP.show.brace, emit, 5);
    }
  }
  if (kp.show) {
    q.moveT += dt;
    if (k.place < q.place && q.moveT > KP.show.passGap && !k.air && !k.hop && watched(race, k)) { q.moveT = 0; stunt(race, k, KP.show.pass, emit, 4); }
    q.place = k.place;
  }
  if (q.dazeT > 0) { q.dazeT -= dt; if (q.dazeT <= 0) q.daze = 1; }
  if (kp.ride && race.shake.phase === 2 && !k.finished) {
    // beats: a tap inside the window counts once; a tap outside it spoils the beat it was nearest to (no mashing)
    const e = ceilT - race.shake.t, i = Math.round((e - KP.ride.first) / KP.ride.gap), off = Math.abs(e - KP.ride.first - i * KP.ride.gap), ok = i >= 0 && i < KP.ride.beats;
    if (q.beat !== i) { q.beat = i; q.spent = false; }
    if (k.isPlayer && !race.autoP) { if (press && ok && !q.spent) { q.spent = true; if (off <= KP.ride.window) { q.hits = Math.min(KP.ride.beats, q.hits + 1); if (k.i === race.player) emit(race, 'beat', k.i, q.hits); } else if (k.i === race.player) emit(race, 'beatMiss', k.i, i); } }
    else if (ok && !q.spent && off <= dt) { q.spent = true; if (kp.rand() < (k.skill.beat || 0)) q.hits = Math.min(KP.ride.beats, q.hits + 1); }
  }
  if (q.land >= 0 && !race.shake.phase && !k.air && !k.hop) {
    const s = q.land; q.land = -1;
    if (s >= KP.ride.good) { q.goodLand++; k.slingV = Math.max(k.flingT > 0 ? k.slingV : 1, 1 + (KP.ride.top - 1) * s); k.flingT = Math.max(k.flingT, KP.ride.hold * s); if (k.i === race.player) emit(race, 'landGood', k.i, Math.round(s * 100)); }
    else if (s <= 0) { q.daze = KP.ride.daze; q.dazeT = KP.ride.dazeTime; if (k.i === race.player) emit(race, 'landBad', k.i, -1); }
  }
}
// b97: the leader is so close to the finish that it would finish on the ceiling
export function tooLate(race) {
  const ks = race.karts, ng = race.route.gates.length;
  for (let i = 0; i < ks.length; i++) { const k = ks[i]; if (!k.finished && k.lap >= R.laps - 1 && (ng - (k.gate || ng) + 0.5) * G.gateGap < G.shakeLast * R.vMaxRef) return true; }
  return false;
}
// once a step after the karts: full meters. Returns the kart that earned a shake, -2 when the Kid shakes unasked (nobody
// earned one by the last lap), or -1
export function earner(race) {
  const kp = race.kp, ks = race.karts; if (!kp.earn || race.phase !== 'race' || race.shake.phase || race.shake.used >= G.shakeMax || race.t < KP.earn.from) return -1;
  // b97: no shake so late that the leader would finish on the ceiling
  if (tooLate(race)) return -1;
  // the first to fill its meter gets it (b97: it went to the kart further back, so bars filled before KID_PLAY.earn.from were a lottery)
  let best = -1; for (let i = 0; i < ks.length; i++) if (ks[i].kp.m >= 1 && !ks[i].finished && (best < 0 || ks[i].kp.fullT < ks[best].kp.fullT)) best = i;
  // everyone's meter starts again after a shake, so the next one is a new contest
  if (best >= 0) { for (let i = 0; i < ks.length; i++) ks[i].kp.m = 0; ks[best].kp.earned++; return best; }
  if (!race.shake.used) for (let i = 0; i < ks.length; i++) if (ks[i].lap >= R.laps - 1 && !ks[i].finished) return -2;
  return -1;
}
// a shake begins (any cause): glow off, beats cleared. It ends: each kart's landing from its beats; the earner always lands well
export function shakeBegins(race) { race.kp.spot = -1; const ks = race.karts; for (let i = 0; i < ks.length; i++) { const q = ks[i].kp; q.hits = ks[i].pk.freeBeats; q.spent = false; q.beat = -99; q.land = -1; } }
export function shakeEnds(race) {
  if (!race.kp.ride) return; const ks = race.karts;
  for (let i = 0; i < ks.length; i++) { const q = ks[i].kp, s = q.hits / KP.ride.beats; if (!ks[i].finished) q.land = i === race.shake.by ? Math.max(KP.ride.earner, s) : s; }
}
// FRAME-END
