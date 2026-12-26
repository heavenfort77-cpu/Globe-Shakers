# b50: the race on every track with the full art (headless, software GPU: counts and pictures only, never fps).
# Per track: play-camera stills at three race times, peak draw calls and triangles; then a bench smoke run (the flow only).
# Usage (from game/, server on 8765): python3 -I tests/track_stills.py <outdir>
import sys, os, json, time
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
TRACKS = ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']; TIMES = [4, 14, 30]
res, fail = {}, 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for t in TRACKS:
        pg = b.new_page(viewport={'width': 1280, 'height': 720}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:8765/race.html?track={t}&auto=1&fast=8&tier=lock'); pg.wait_for_function('window.__race', timeout=180000)
        mc = mt = 0
        for at in TIMES:
            while pg.evaluate('window.__race.state().t') < at:
                c = pg.evaluate('window.__race.counts()'); mc = max(mc, c['calls']); mt = max(mt, c['triangles']); time.sleep(0.2)
            pg.screenshot(path=f'{OUT}/{t}_{at}.jpg', quality=78)
        res[t] = {'calls': mc, 'triangles': mt, 'errors': errs[:2]}
        if errs or mc >= 500 or mt >= 500000: fail += 1
        print(t, json.dumps(res[t]), flush=True); pg.close()
    # b114: a small screen: the bench times 20 s and a runner's software GPU drew only 24-29 frames of it at 1280 x 720 (the bar
    # is 50 frames); the flow is the same at any size. b126: 240 x 135, as slow runners gave 44-46 at 480 x 270 (87 and 208 frames here), bar unchanged
    pg = b.new_page(viewport={'width': 240, 'height': 135}); pg.goto('http://127.0.0.1:8765/race.html?track=village&bench=1')
    pg.wait_for_function('window.__race && window.__race.bench()', timeout=600000)
    r = pg.evaluate('window.__race.bench()'); vis = pg.evaluate("getComputedStyle(document.getElementById('results')).display")
    ok = r['frames'] > 50 and vis == 'flex'; fail += 0 if ok else 1
    print('bench flow', 'PASS' if ok else 'FAIL', json.dumps(r)); pg.screenshot(path=f'{OUT}/bench_card.jpg', quality=78)
    b.close()
json.dump(res, open(f'{OUT}/counts.json', 'w'), indent=1)
print('track stills:', 'PASS' if not fail else 'FAIL', f'({len(TRACKS) + 1 - fail} of {len(TRACKS) + 1})')
sys.exit(1 if fail else 0)
