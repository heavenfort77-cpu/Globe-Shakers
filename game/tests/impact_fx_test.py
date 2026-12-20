# b90 impact feel (owner 2026-12-20 21:24 "particles and camera shake for boosts and bumps"): village seed 5 autopilot, fast 4,
# sampled every drawn frame for 25 s of race: the player's bumps and BOOST/slingshot starts each add a shake and a burst;
# the burst pool never holds more than its size and empties again; the roll never passes IMPACT_FX.maxRoll; the camera's
# place is the same with the shake as without it in the same frame (the shake only turns the view, so the spring arm's
# prop clearance holds); no page errors. --mutate: impactfx=0: the lines that need the effect must fail.
# Usage (from game/, server on 8765): python3 -I tests/impact_fx_test.py [--mutate]
import sys, re, json
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
cfg = open('race_config.js').read(); blk = cfg[cfg.index('export const IMPACT_FX'):]
def num(k): return float(re.search(r'\n  ' + k + r': ([0-9.]+)', blk).group(1))
POOL, MAXROLL = int(num('pool')), num('maxRoll')
JS = """() => { const S = window.__ip = { f: 0, overPool: 0, liveMax: 0, shakeFrames: 0, moved: 0, bumps: 0 }; let h0 = 0;
  const f = () => { const i = __race.impact(), st = __race.state(), h = __race.hits()[__race.motion().me];
    if (st.phase === 'race') { S.f++; if (i.live > %POOL%) S.overPool++; S.liveMax = Math.max(S.liveMax, i.live); if (i.trauma > 0) S.shakeFrames++;
      const c = __race.camPlace(); if (c && Math.hypot(c[0] - c[3], c[1] - c[4], c[2] - c[5]) > 1e-9) S.moved++; if (h.prop + h.kart > h0) S.bumps++; }
    h0 = h.prop + h.kart; if (st.t < 25) requestAnimationFrame(f); }; requestAnimationFrame(f); }""".replace('%POOL%', str(POOL))
res = []
def check(name, ok, info=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  [' + str(info) + ']'), flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    pg = b.new_page(viewport={'width': 640, 'height': 360}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&auto=1&seed=5&hints=0&teach=0&tier=lock&film=0&fast=4' + ('&impactfx=0' if MUT else ''), timeout=120000)
    pg.wait_for_function("window.__race && typeof window.__race.impact === 'function'", timeout=600000)
    pg.evaluate(JS); pg.wait_for_function('window.__race.state().t >= 25', timeout=2400000, polling=1000); pg.wait_for_timeout(1500)
    S = pg.evaluate('window.__ip'); I = pg.evaluate('window.__race.impact()')
    print('INFO ' + json.dumps({**S, **I}), flush=True)
    check('bumps and BOOST/slingshot starts shake the camera', I['shakes'] >= 3 and S['shakeFrames'] > 0, (I['shakes'], S['shakeFrames']))
    check('bumps and BOOST/slingshot starts throw bursts', I['bursts'] >= 3 and S['liveMax'] > 0, (I['bursts'], S['liveMax']))
    check(f'the burst pool never holds more than its {POOL}', S['overPool'] == 0 and S['liveMax'] <= POOL, (S['overPool'], S['liveMax']))
    check('the burst pool empties again', I['live'] == 0 or I['trauma'] > 0, I)
    check(f'the roll stays within maxRoll {MAXROLL} deg', I['rollMax'] <= MAXROLL + 1e-6, I['rollMax'])
    check("the shake never moves the camera's place (only turns the view)", S['moved'] == 0, S['moved'])
    check('no page errors', not errs, errs[:2])
    b.close()
n = sum(res)
if MUT:
    need = res[0:2]
    print(f"impact fx mutation: {'CAUGHT' if not any(need) else 'MISSED'} ({sum(1 for x in need if not x)} of 2 effect lines failed with impactfx=0)")
    sys.exit(0 if not any(need) else 1)
print(f'impact fx: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})')
sys.exit(0 if n == len(res) else 1)
