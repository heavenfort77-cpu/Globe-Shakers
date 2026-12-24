# b79s stall hunt (owner 2026-12-16 14:47: hunt the random stalls themselves, "using all git hub access"). A ladder of
# controls, each rung adding one thing, browser capped at the display rate like players (vsync and frame limit on):
#   R0 empty    tests/empty.html: requestAnimationFrame only (browser + machine)
#   R1 ref      tests/ref.html: the plain three.js reference scene
#   R2 norender the village race running (logic, HUD, sound) with the 3D scene never drawn (race.html?norender=1)
#   R3 village  the village race, autopilot
#   R4 lny      the Lunar New Year race (heaviest), autopilot
# b106 (New Year's Globe Shake: 3 of 7 benches had one 178-219 ms frame, Snow Village 0 of 7, but New Year always ran second):
#   V village, N nye, S nye without sparkles, P nye without the fireworks: each with a Globe Shake at 8 s; V.2 = V again
# Decision (set before the data): N's rate over 50 ms no more than twice V's, both orders -> not New Year; N clearly higher
# and S or P back at V's -> that part; N higher and neither helps -> New Year's own scene, split further
# Each rung in a fresh page: settle 8 s, then 60 s of frame intervals: frames over 25, 50 and 100 ms per 1000 frames.
# Decision (set before the data): stalls on R0/R1 -> the machine or browser, not the game; first on R2 -> our CPU/page
# side; only on R3/R4 -> our drawing load. Usage: python3 -I tests/stall_ladder.py <base url> <out.json> [rungs in order]
import json, os, sys, time
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1].rstrip('/'), sys.argv[2]
RUNGS = (sys.argv[3] if len(sys.argv) > 3 else 'R0,R1,R2,R3,R4').split(',')
SOFT = '--allow-software' in sys.argv
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if SOFT else ['--enable-gpu', '--ignore-gpu-blocklist']
RACE = '/race.html?driver=santa&vehicle=sleigh&auto=1&seed=5&hints=0&teach=0&tier=lock&film=0'
PAGES = {'R0': '/tests/empty.html', 'R1': '/tests/ref.html', 'R2': RACE + '&track=village&norender=1', 'R3': RACE + '&track=village', 'R4': RACE + '&track=lny',
    'V': RACE + '&track=village&shake=8', 'N': RACE + '&track=nye&shake=8', 'S': RACE + '&track=nye&shake=8&sparkle=0', 'P': RACE + '&track=nye&shake=8&setpiece=0'}
RACING = "window.__race && window.__race.state().phase === 'race'"
READY = {'R0': 'window.__ready', 'R1': 'window.__ready', 'R2': "window.__race && window.__race.state().phase === 'race'", 'R3': "window.__race && window.__race.state().phase === 'race'", 'R4': "window.__race && window.__race.state().phase === 'race'"}
SETTLE, TIMED = (8000, 60000) if '--quick' not in sys.argv else (1000, 3000)
# New Year's race can end at 66 s: 45 s timed keeps the finish banner out
if '--short' in sys.argv: TIMED = 45000
REC = """() => { const d = new Float64Array(20000); let n = 0, last = 0, on = false; window.__rec = { start() { n = 0; last = 0; on = true; },
  stop() { on = false; const a = Array.from(d.subarray(0, n)), s = a.slice().sort((x, y) => x - y), c = (m) => a.filter((v) => v > m).length;
    return { frames: n, p50: s[Math.floor(n * 0.5)] || 0, p95: s[Math.floor(n * 0.95)] || 0, worst: s[n - 1] || 0, over25: c(25), over50: c(50), over100: c(100),
      long: a.map((v, i) => [i, +v.toFixed(1)]).filter((x) => x[1] > 25).slice(0, 60), raceT: window.__race ? +window.__race.state().t.toFixed(1) : 0 }; } };
  const f = (t) => { if (on && last && n < d.length) d[n++] = t - last; last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
res = {'rungs': {}, 'order': RUNGS}
def log(m): print(f'[{time.strftime("%H:%M:%S")}] {m}', flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS, headless=SOFT, **({'executable_path': '/usr/bin/google-chrome'} if SOFT else {}))
    for rung in RUNGS:
        pg = b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        try:
            pg.goto(BASE + PAGES[rung.split('.')[0]], wait_until='domcontentloaded', timeout=120000)
            pg.wait_for_function(READY.get(rung, RACING), timeout=240000, polling=200)
            gpu = pg.evaluate("() => { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); const x = gl && gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none'; }")
            pg.evaluate(REC); pg.wait_for_timeout(SETTLE); pg.evaluate('window.__rec.start()'); pg.wait_for_timeout(TIMED)
            r = pg.evaluate('window.__rec.stop()'); r['errors'] = errs; r['gpu'] = gpu
            r['per1000'] = {k: round(1000 * r[k] / max(1, r['frames']), 2) for k in ('over25', 'over50', 'over100')}
            res['rungs'][rung] = r
            log(f"{rung}: {r['frames']} frames, p50 {r['p50']:.1f}, p95 {r['p95']:.1f}, worst {r['worst']:.1f}, per 1000: >25 {r['per1000']['over25']}, >50 {r['per1000']['over50']}, >100 {r['per1000']['over100']}; errors {len(errs)}")
        except Exception as e:
            res['rungs'][rung] = {'error': str(e).split(chr(10))[0][:200]}; log(f'{rung}: ERROR {e}')
        pg.close()
    b.close()
os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
json.dump(res, open(OUT, 'w'), indent=1)
