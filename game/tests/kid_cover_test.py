# b79k gate (owner 2026-12-16 07:50 "kid was supposed to be outside the globe"; 08:45 "the kid must be outside the globe";
# chosen look: glass and karts over him, props never cover his eyes). For every globe, with the Kid held on screen and
# during a Globe Shake, the race hook __race.kidCover() compares the Kid drawn alone with the scene drawn with only karts
# (and their shadows, ribbons, speed lines), sprites, glass and snow hidden: a Kid pixel that changed is covered by
# something that must not cover him. Pass: under 0.5% of his pixels covered, and he is on screen (>= 1000 pixels).
# b79w: also 0.6 s after his first tell ends: he is in the scene (kept warm, KS.keep) yet draws 0 pixels.
# --mutate: the same with kidover=0 (props hide him naturally): each case passes only if the cover is seen there
# (a globe where no prop happens to stand in front of him at that moment cannot catch it: listed, not hidden).
# Server on 127.0.0.1:8765 from game/. Usage: python3 -I tests/kid_cover_test.py [globes] [cases: held,shake,between] [--mutate]
import sys, json
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; A = [a for a in sys.argv[1:] if a != '--mutate']
GLOBES = A[0].split(',') if A else ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']
CASES = [('held', 'kidhold=1&stopat=9', 8.99), ('shake', 'shake=8&stopat=8.6', 8.59), ('between', '', 0)]
if len(A) > 1: CASES = [c for c in CASES if c[0] in A[1].split(',')]
checks = []
def check(name, ok, detail): checks.append(ok); print(('PASS ' if ok else 'FAIL ') + name + ': ' + detail, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for t in GLOBES:
        for name, q, at in CASES:
            pg = b.new_page(viewport={'width': 960, 'height': 540}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'http://127.0.0.1:8765/race.html?track={t}&driver=santa&vehicle=sleigh&auto=1&seed=5&hints=0&teach=0&tier=lock&{q}' + ('&kidover=0' if MUT else ''), timeout=120000)
            if name == 'between':
                # after his first tell has ended and he has sunk (0.6 s of race time, his ease is 0.18 s); state and draw read in one go
                pg.wait_for_function('window.__race', timeout=400000, polling=500)
                # waits on race time, not the clock (a slow machine draws few frames in 0.6 s while his sink eases by game time)
                pg.evaluate("() => { const W = window.__kb = { seen: false, end: -1 }; const f = () => { const s = window.__race.kid().shot, t = window.__race.state().t; if (s) { W.seen = true; W.end = -1; } else if (W.seen && W.end < 0) W.end = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }")
                pg.wait_for_function('window.__kb.end > 0 && window.__race.state().t - window.__kb.end > 0.6 && !window.__race.kid().shot', timeout=600000, polling=100)
                both = pg.evaluate('({ kid: window.__race.kid(), cover: window.__race.kidCover() })'); r = both['cover'] or {}
            else:
                pg.wait_for_function(f'window.__race && window.__race.state().t >= {at}', timeout=400000, polling=500); pg.wait_for_timeout(800)
                r = pg.evaluate('window.__race.kidCover()') or {}
            if name == 'between':
                # b79w (KS.keep): between tells he stays in the scene, sunk and unseen: in the scene, not telling, 0 pixels drawn
                k = both['kid']
                if not MUT: check(f'{t} between tells: Kid kept in the scene and unseen', k['inScene'] and not k['shot'] and r.get('kidPixels', 1) == 0, json.dumps({'kid': k, 'cover': r})[:300])
                check(f'{t} {name}: no page errors', not errs, '; '.join(errs)[:200]); pg.close(); continue
            if MUT: check(f'{t} {name}: mutation caught (kidover=0: props cover him, the check sees it)', r.get('kidPixels', 0) >= 1000 and r.get('share', 0) >= 0.005, json.dumps(r)[:300])
            else: check(f'{t} {name}: no prop over the Kid', r.get('kidPixels', 0) >= 1000 and r.get('share', 1) < 0.005, json.dumps(r)[:300])
            check(f'{t} {name}: no page errors', not errs, '; '.join(errs)[:200]); pg.close()
    b.close()
n = sum(checks)
print(f"kid cover{' mutation' if MUT else ''}: {'PASS' if n == len(checks) else 'FAIL'} ({n} of {len(checks)})")
