// b121: a short triangle list for every rider and vehicle in assets/karts.json, for karts far from the camera. The points stay the approved ones;
// only a second index list is added (fields lod, lodN), so nothing up close changes. Run from game/ after build_karts.mjs:
// MESHOPT=<folder of the meshoptimizer npm package> node tools/kart_lod.mjs [share=0.3]
import fs from 'fs'; import zlib from 'zlib'; import { pathToFileURL } from 'url';
const { MeshoptSimplifier: S } = await import(pathToFileURL(process.env.MESHOPT + '/meshopt_simplifier.js')); await S.ready; const SHARE = Number(process.argv[2]) || 0.3;
const P = 'assets/karts.json', d = JSON.parse(fs.readFileSync(P)); let buf = zlib.gunzipSync(Buffer.from(d.buffer.split(',')[1], 'base64')); if (d.lodFrom) buf = buf.subarray(0, d.lodFrom); d.lodFrom = buf.length;
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), out = [buf]; let off = buf.length, a = 0, b = 0;
function one(name, e, extra) {
  const n = e.n, q = new Int16Array(ab, e.pos, n * 3), pos = new Float32Array(n * 3), w = 3 + extra[1], at = new Float32Array(n * w), nr = new Int8Array(ab, e.nrm, n * 3), x = new Uint8Array(ab, e[extra[0]], n * extra[1]);
  for (let i = 0; i < n * 3; i++) { const c = i % 3; pos[i] = e.min[c] + (q[i] + 32768) / 65535 * (e.max[c] - e.min[c]); }
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) at[i * w + k] = nr[i * 3 + k] / 127; for (let k = 0; k < extra[1]; k++) at[i * w + 3 + k] = x[i * extra[1] + k] / (extra[1] === 1 ? 1 : 255); }
  const idx = new Uint32Array(e.idx32 ? new Uint32Array(ab, e.idx, e.ni) : new Uint16Array(ab, e.idx, e.ni)), want = Math.floor(e.ni * SHARE / 3) * 3;
  let [r, err] = S.simplifyWithAttributes(idx, pos, 3, at, w, [0.3, 0.3, 0.3, ...Array(extra[1]).fill(extra[1] === 1 ? 4 : 1)], null, want, 0.03);
  if (r.length > want * 1.3) { [r, err] = S.simplifyWithAttributes(idx, pos, 3, at, w, [0.1, 0.1, 0.1, ...Array(extra[1]).fill(extra[1] === 1 ? 2 : 0.5)], null, want, 0.06); }
  const t = Buffer.from(Uint16Array.from(r).buffer), pad = (4 - off % 4) % 4; if (n > 65535) throw new Error(name); if (pad) { out.push(Buffer.alloc(pad)); off += pad; } e.lod = off; e.lodN = r.length; out.push(t); off += t.length; a += e.ni / 3; b += r.length / 3;
  console.log(name.padEnd(16), e.ni / 3, '->', r.length / 3, 'error', err.toFixed(3));
}
for (const [r, x] of Object.entries(d.riders)) { one(r + ' felt', x.felt, ['mat', 1]); if (x.paint) one(r + ' paint', x.paint, ['col', 3]); }
for (const [v, x] of Object.entries(d.vehicles)) one(v, x, ['col', 3]);
const s0 = fs.statSync(P).size; d.buffer = 'data:application/gzip;base64,' + zlib.gzipSync(Buffer.concat(out), { level: 9 }).toString('base64'); fs.writeFileSync(P, JSON.stringify(d)); console.log(`triangles ${a} -> ${b}; file ${s0 >> 10} -> ${fs.statSync(P).size >> 10} KB`);
