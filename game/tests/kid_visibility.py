# b55: how much of the Kid shows during his tells when he stands behind the real glass (owner 2026-12-12 18:13).
# Plays a race at phone size with the AI driving, samples once per tell when his mittens are in, and reports the share
# of his outline not hidden by props and the floor (__race.kidVis) and how much of the screen he would cover.
# b79v: samples only while he is telling (shot): since KS.keep he is in the scene between tells too. Last line: JSON.
# Usage (from game/, server on 8765): python3 -I tests/kid_visibility.py [track] [WxH] [tells] [eye height, test only]
import sys, json
from playwright.sync_api import sync_playwright
TRACK = sys.argv[1] if len(sys.argv) > 1 else 'village'
W, H = map(int, (sys.argv[2] if len(sys.argv) > 2 else '800x305').split('x'))
N = int(sys.argv[3]) if len(sys.argv) > 3 else 10
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': W, 'height': H}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(f'http://127.0.0.1:8765/race.html?track={TRACK}&driver=santa&vehicle=sleigh&tier=lock&auto=1&fast=6' + (f'&kideye={sys.argv[4]}' if len(sys.argv) > 4 else '')); pg.wait_for_function('window.__race', timeout=240000)
    out, last = [], -9
    while len(out) < N:
        pg.wait_for_function(f"__race.kid().shot && __race.kid().inScene && __race.kid().grip > 0.4 && __race.state().t > {last + 1.5}", timeout=600000, polling=30)
        v = pg.evaluate('__race.kidVis()'); t = pg.evaluate('__race.state().t'); last = t
        if v: out.append(v); print(f't {t:6.1f}  visible {v["share"]:.2f} of him, eyes {v["eyes"]:.2f} (eye pixels {v["eyesOnScreen"]}), he would cover {v["screen"]:.2f} of the screen', flush=True)
    b.close()
sh = sorted(v['share'] for v in out); es = sorted(v['eyes'] for v in out)
print(f'{TRACK} {W}x{H}: {len(out)} tells; visible share median {sh[len(sh)//2]:.2f}, min {sh[0]:.2f}, max {sh[-1]:.2f}; under 0.3 in {sum(1 for x in sh if x < 0.3)} of {len(sh)}; eyes median {es[len(es)//2]:.2f}, eyes under half seen in {sum(1 for x in es if x < 0.5)} of {len(es)}; errors {errs[:2]}')
print('JSON ' + json.dumps({'track': TRACK, 'size': f'{W}x{H}', 'eye': sys.argv[4] if len(sys.argv) > 4 else 'default', 'tells': out, 'errors': errs}))
