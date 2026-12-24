// b118 the map in the race (owner 2026-12-24 21:12 "track shown? how play er know"): the road of the layout in play from above, you, the
// rivals, the tube and a sign at the globe's hazard. Both layouts' roads are drawn once into their own canvases (plain, and in the
// "changed" colour); after that only the dots are drawn over them, RM.rate times a second. On the ceiling and in the air a kart shows
// at its place along the road.
import { RACE_MAP as RM, SET_PIECE } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';
import { trackShape, shapeBox, drawShape } from './track_shape.js';

export function createRaceMap(el, race0, track, colours) {
  const ctx = el.getContext('2d'), W = RM.px, pos = [0, 0], pic = {}; el.width = el.height = W;
  const A = trackShape(track, 'A', RM.points), B = trackShape(track, 'B', RM.points), box = shapeBox(A, B); let K = 1, X0 = 0, Z0 = 0, t = 0, lay = race0.layout, fresh = 0, n = 0;
  // the still picture of a layout: the road, the tube, a sign at each hazard
  const draw = (s, L, colour) => {
    const c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'), rt = race0.routes[L], R = race0; [K, X0, Z0] = drawShape(x, W, s, box, { ...RM.look, colour });
    const at = (i) => { const q = ((i % rt.n) + rt.n) % rt.n, r = rt.s[q] / TC.unit; return [W / 2 + (r * Math.cos(rt.th[q]) - X0) * K, W / 2 + (r * Math.sin(rt.th[q]) - Z0) * K]; };
    x.lineCap = 'round'; for (const q of rt.currents) { const [x0, y0] = at(q.i), [x1, y1] = at(q.k); x.strokeStyle = RM.tubeColour; x.lineWidth = RM.tube * W; x.setLineDash([W * 0.03, W * 0.035]); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.setLineDash([]); }
    const H = R.fire ? [rt.fire] : R.train ? [rt.cross] : R.eggs ? [rt.eggs[0] - Math.round(SET_PIECE.eggs.roll / 2 / rt.step)] : R.fireworks ? rt.works : R.ghosts ? rt.ghosts : R.puddles ? rt.puddles : R.belts ? rt.belts : rt.iceAt || [];
    for (const i of H) { const [a, b] = at(i), r = RM.sign * W; x.beginPath(); x.moveTo(a, b - r); x.lineTo(a + r * 0.95, b + r * 0.7); x.lineTo(a - r * 0.95, b + r * 0.7); x.closePath(); x.fillStyle = RM.hazard; x.strokeStyle = RM.look.rim; x.lineWidth = W * 0.012; x.lineJoin = 'round'; x.fill(); x.stroke(); x.fillStyle = RM.look.rim; x.fillRect(a - r * 0.11, b - r * 0.4, r * 0.22, r * 0.55); x.fillRect(a - r * 0.11, b + r * 0.3, r * 0.22, r * 0.2); }
    return c; };
  pic.A = draw(A, 'A', RM.look.colour); pic.B = draw(B, 'B', RM.look.colour); pic.A2 = draw(A, 'A', RM.changed); pic.B2 = draw(B, 'B', RM.changed);
  // FRAME-START
  // where a kart is on the map (canvas pixels), into pos
  function place(race, k) {
    const rt = race.routes[race.layout], onRoad = race.route.ceiling || k.fl.m > 0 || k.air || k.hop || k.putT > 0, i = (k.hop ? k.hopFrom : k.ri) % rt.n;
    let r = (onRoad ? rt.s[i] : k.s) / TC.unit, a = onRoad ? rt.th[i] : Math.atan2(k.p[2], k.p[0]), x = r * Math.cos(a), z = r * Math.sin(a);
    // in the tube: straight from its ring to its landing
    if (k.hop && race.route.currents.length) { const u = Math.min(1, k.rideD / race.route.currents[k.hopCur].P), j = k.hopI % rt.n; r = rt.s[j] / TC.unit; a = rt.th[j]; x += (r * Math.cos(a) - x) * u; z += (r * Math.sin(a) - z) * u; }
    pos[0] = W / 2 + (x - X0) * K; pos[1] = W / 2 + (z - Z0) * K;
  }
  function dot(r, fill, rim) { ctx.beginPath(); ctx.arc(pos[0], pos[1], r, 0, 6.2832); ctx.fillStyle = rim; ctx.fill(); ctx.beginPath(); ctx.arc(pos[0], pos[1], r * 0.74, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); }
  function update(race, dt) {
    if (race.layout !== lay) { lay = race.layout; fresh = RM.changedT; t = 0; } if (fresh > 0) fresh -= dt;
    t -= dt; if (t > 0) return; t = 1 / RM.rate; n++;
    const lit = fresh > 0 && Math.floor(fresh * 4) % 2 === 0; ctx.clearRect(0, 0, W, W); ctx.drawImage(lay === 'A' ? (lit ? pic.A2 : pic.A) : lit ? pic.B2 : pic.B, 0, 0);
    for (let i = 0; i < race.karts.length; i++) if (i !== race.player) { place(race, race.karts[i]); dot(RM.rival * W, colours[i], RM.look.rim); }
    place(race, race.karts[race.player]); dot(RM.you * W, RM.youColour, RM.youRim);
  }
  // FRAME-END
  // read only, for the tests: times drawn, layout shown, a kart's dot and its place on the road (canvas pixels)
  return { update, info(race, i) { const k = race.karts[i], rt = race.routes[race.layout], r = rt.s[k.ri] / TC.unit; place(race, k); return { n, layout: lay, flash: fresh > 0, at: [...pos], road: [W / 2 + (r * Math.cos(rt.th[k.ri]) - X0) * K, W / 2 + (r * Math.sin(rt.th[k.ri]) - Z0) * K], px: W }; } };
}
