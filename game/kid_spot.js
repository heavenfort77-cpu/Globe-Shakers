// b94 where the Kid looks in from (owner 2026-12-24 00:22 "the kid does not read as outside globe"). He used to stand wherever
// the camera faced, all through a tell: behind a roof as often as not, and sliding round the globe with every steer, like a
// picture stuck to the screen. Now he picks a gap: for each direction in reach, lines from where the camera is and will be
// to his eyes are run through the prop height grid (cam_arm.js camBlocked), and the clearest wins. Then he stays there.
// No three, no allocation.
import { camBlocked } from './cam_arm.js';
import { KID_SHOT as KS } from './race_config.js';
import { TRACK_CONFIG as TC } from './tracks.js';

const RIN2 = (Math.sqrt(TC.globeR ** 2 - TC.domeLift ** 2) - 0.002) ** 2;
const TMP = { cover: 0, tried: 0, ahead: 0 };
export { TMP as best };
// FRAME-START
// share of the line from (x, y, z) to (X, Y, Z) that a prop blocks: 1 as soon as one sample inside the floor's circle is blocked
function lineHit(G, x, y, z, X, Y, Z) {
  const dx = X - x, dy = Y - y, dz = Z - z, n = Math.ceil(Math.hypot(dx, dy, dz) / KS.spot.step);
  for (let i = 2; i < n; i++) { const f = i / n, a = x + dx * f, c = z + dz * f; if (a * a + c * c > RIN2) return 0; if (camBlocked(G, a, y + dy * f, c)) return 1; }
  return 0;
}
// cams: n camera places (x, y, z each); az: the heading to look round; eyeY, eyeR: height and distance of his eyes from the
// globe's middle; half: half the gap between his eyes. Returns the best turn from az (radians); TMP.cover = share hidden
export function pickSpot(G, cams, n, az, eyeY, eyeR, half) {
  let turn = 0, low = 1e9; TMP.tried = 0;
  for (let k = 0; k <= KS.spot.turns * 2; k++) {
    // 0, then left and right by turns, wider each time
    const o = Math.ceil(k / 2) * (k % 2 ? 1 : -1) * KS.spot.reach / KS.spot.turns, a = az + o, sx = Math.sin(a), sz = Math.cos(a); let hit = 0;
    for (let c = 0; c < n; c++) for (let e = -1; e <= 1; e++) hit += lineHit(G, cams[c * 3], cams[c * 3 + 1], cams[c * 3 + 2], sx * eyeR + sz * half * e, eyeY, sz * eyeR - sx * half * e) * (e ? 1 : 0.6);
    const share = hit / (n * 2.6), score = share + Math.abs(o) / KS.spot.reach * KS.spot.straight; TMP.tried++; if (k === 0) TMP.ahead = share;
    if (score < low - 1e-9) { low = score; turn = o; TMP.cover = share; }
  }
  return turn;
}
// FRAME-END
