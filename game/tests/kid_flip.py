# b58 gate (owner 2026-12-12: no small strip; "if upside down just flip kid upside down"): with the Kid's tell held up
# all race (test-only kidhold=1), every 4th frame: are his eyes on screen (eyes inside the view, in front of the camera)?
# Reported for upright and not-upright views; gate: on screen in >= 95% of not-upright samples and of upright samples.
# Also saves up to 4 stills of not-upright moments. Usage (from game/, server on 8765):
#   python3 -I tests/kid_flip.py <outdir> [track] [seconds] [kidturn 0|1]
import base64, json, os, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; TRACK = sys.argv[2] if len(sys.argv) > 2 else 'village'; LIM = float(sys.argv[3]) if len(sys.argv) > 3 else 120
TURN = sys.argv[4] if len(sys.argv) > 4 else ''
os.makedirs(OUT, exist_ok=True)
JS = """() => { const c = document.querySelector('canvas'), S = window.__fl = { up: [0, 0], flip: [0, 0], shots: [], err: '' }; let n = 0;
  const f = () => { try { const k = window.__race.kid(), s = window.__race.state();
      if (k.shot && k.inScene && k.eyesNdc && ++n % 4 === 0) {
        const e = k.eyesNdc, on = Math.abs(e[0]) < 1 && Math.abs(e[1]) < 1 && e[2] <= 1, b = k.upright ? S.up : S.flip; b[0]++; if (on) b[1]++; else if ((S.offs = S.offs || []).length < 12) S.offs.push([k.upright ? 'U' : 'F', e, +s.t.toFixed(1)]);
        if (!k.upright && S.shots.length < 4 && (!S.shots.length || s.t - S.shots[S.shots.length - 1].t > 10)) S.shots.push({ t: s.t, on, e, img: c.toDataURL('image/jpeg', 0.85) });
      }
      if (s.phase !== 'done') requestAnimationFrame(f);
    } catch (err) { S.err = String(err); } };
  requestAnimationFrame(f); }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 800, 'height': 305}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(f'http://127.0.0.1:8765/race.html?track={TRACK}&driver=santa&vehicle=sleigh&tier=lock&auto=1&fast=4&kidhold=1' + (f'&kidturn={TURN}' if TURN else ''))
    pg.wait_for_function('window.__race', timeout=300000); pg.evaluate(JS)
    pg.wait_for_function(f"window.__race.state().phase === 'done' || window.__race.state().t > {LIM}", timeout=1500000, polling=3000)
    S = pg.evaluate('window.__fl')
    for i, sh in enumerate(S['shots']): open(f"{OUT}/kidflip_{TRACK}_{i}_{'on' if sh['on'] else 'OFF'}.jpg", 'wb').write(base64.b64decode(sh['img'].split(',')[1]))
print('offs', S.get('offs'))
up = S['up'][1] / max(1, S['up'][0]); fl = S['flip'][1] / max(1, S['flip'][0])
checks = [(S['flip'][0] >= 20, f"not-upright samples: {S['flip'][0]} (need 20)"), (fl >= 0.95, f"eyes on screen when not upright: {100 * fl:.0f}% of {S['flip'][0]}"),
          (up >= 0.95, f"eyes on screen when upright: {100 * up:.0f}% of {S['up'][0]}"), (not errs and not S['err'], f"no page errors: {'; '.join(errs)[:160]} {S['err']}")]
for ok, msg in checks: print(('PASS ' if ok else 'FAIL ') + msg)
print(f"kid flip ({TRACK}{', kidturn ' + TURN if TURN else ''}): {'PASS' if all(c[0] for c in checks) else 'FAIL'} ({sum(c[0] for c in checks)} of {len(checks)})")
