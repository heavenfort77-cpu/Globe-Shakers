# b64 ring timer look (owner 2026-12-13 11:25 "blue-ring ride on a timer"): stills of the player's approach to a blue
# ring while it is shut, counting down and open, at the owner's phone size; checks no page errors and each look seen.
# Usage (from game/, server on 8765): python3 -I tests/ring_stills.py <outdir> [track] [seed]
import sys, os, cv2, numpy as np
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
TRACK = sys.argv[2] if len(sys.argv) > 2 else 'lny'; SEED = sys.argv[3] if len(sys.argv) > 3 else '5'
names = {0: 'shut', 1: 'countdown', 2: 'countdown', 3: 'open'}; got = {}; errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(f'http://127.0.0.1:8765/race.html?track={TRACK}&seed={SEED}&auto=1&tier=lock&hints=0&teach=0')
    pg.wait_for_function('window.__race', timeout=240000)
    while len(got) < 3 and pg.evaluate('__race.state().phase') != 'done' and pg.evaluate('__race.state().t') < 150:
        h = pg.evaluate('__race.hill()')
        if h['ringD']:
            k = min(range(len(h['ringD'])), key=lambda j: h['ringD'][j]); n = names.get(h['rings'][k])
            if h['ringD'][k] < 0.07 and n and n not in got:
                got[n] = 1; pg.screenshot(path=f'{OUT}/ring_{n}.png'); print(f'{n}: t={pg.evaluate("__race.state().t"):.1f} ring {k} at {h["ringD"][k]:.3f}')
        pg.wait_for_timeout(100)
    b.close()
res = [(not errs, f'no page errors {errs[:1]}')] + [(n in got, f'ring look seen: {n}') for n in ('shut', 'countdown', 'open')]
for c, m in res: print(('PASS ' if c else 'FAIL ') + m)
print(f'ring stills: {sum(c for c, _ in res)} of {len(res)} pass')
