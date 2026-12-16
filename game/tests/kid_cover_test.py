# b79c gate (owner 2026-12-16: "the kid must be outside the globe", "it must not look unnatural and must look as if he
# is outside globe"; chose look A: props cover him as they physically would and fade where they cross his face, KS.fade).
# For every globe, with the Kid held on screen and during a Globe Shake, the race hook __race.kidCover() counts his eye
# pixels drawn alone and in the scene (karts, their shadows, ribbons and speed lines, sprites, glass and snow hidden).
# b79e (owner 2026-12-16 "Keep as now": the globe's floor may hide him as it physically does; the check counts props only):
# pass when his eyes are in the frame (>= 100 eye pixels), the hook sees him (kidSeen >= 100), and props cover at most
# 40% of the eye pixels the floor leaves (propShare; nothing to judge when the floor leaves under 50).
# Between tells (0.6 s of race time after his first tell ends) he is kept in the scene (KS.keep) and changes 0 pixels of
# the scene (kidSeen, whole body, play colours; owner 2026-12-16 "Yes, change it": count what a player sees).
# --mutate: the same with the face fade off (kidfade=0): props must then hide his eyes somewhere, or the check proves
# nothing. Server on 127.0.0.1:8765 from game/.
# Usage: python3 -I tests/kid_cover_test.py [globes] [cases: held,shake,between] [--mutate]
import sys, json
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; A = [a for a in sys.argv[1:] if a != '--mutate']
GLOBES = A[0].split(',') if A else ['village', 'workshop', 'ice', 'nye', 'lny', 'valentine', 'easter', 'halloween']
CASES = [('held', 'kidhold=1&stopat=9', 8.99), ('shake', 'shake=8&stopat=8.6', 8.59), ('between', '', 0)]
if len(A) > 1: CASES = [c for c in CASES if c[0] in A[1].split(',')]
MIN_SEEN = 0.6
MIN_OPEN = 50
checks, mut = [], []
def check(name, ok, detail): checks.append(ok); print(('PASS ' if ok else 'FAIL ') + name + ': ' + detail, flush=True)
# waits on race time, not the clock (a slow machine draws few frames in 0.6 s while his sink eases by game time)
WATCH = "() => { const W = window.__kb = { seen: false, end: -1 }; const f = () => { const s = window.__race.kid().shot, t = window.__race.state().t; if (s) { W.seen = true; W.end = -1; } else if (W.seen && W.end < 0) W.end = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for t in GLOBES:
        for name, q, at in CASES:
            pg = b.new_page(viewport={'width': 960, 'height': 540}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(f'http://127.0.0.1:8765/race.html?track={t}&driver=santa&vehicle=sleigh&auto=1&seed=5&hints=0&teach=0&tier=lock&film=0&{q}' + ('&kidfade=0' if MUT else ''), timeout=120000)
            if name == 'between':
                pg.wait_for_function('window.__race', timeout=400000, polling=500); pg.evaluate(WATCH)
                pg.wait_for_function('window.__kb.end > 0 && window.__race.state().t - window.__kb.end > 0.6 && !window.__race.kid().shot', timeout=600000, polling=100)
                both = pg.evaluate('({ kid: window.__race.kid(), eyes: window.__race.kidCover() })')
                if not MUT: check(f'{t} between tells: Kid kept in the scene and unseen', both['kid']['inScene'] and not both['kid']['shot'] and (both['eyes'] or {}).get('kidSeen', 1) == 0, json.dumps(both)[:300])
            else:
                pg.wait_for_function(f'window.__race && window.__race.state().t >= {at}', timeout=400000, polling=500); pg.wait_for_timeout(800)
                e = pg.evaluate('window.__race.kidCover()') or {}
                open_px = e.get('eyePixels', 0) - e.get('floorHidden', 0)
                if MUT: mut.append((t, name, e.get('propShare', 0) if open_px >= MIN_OPEN else 0))
                else: check(f'{t} {name}: eyes in frame, props cover at most {1 - MIN_SEEN:.0%} of what the floor leaves', e.get('eyePixels', 0) >= 100 and e.get('kidSeen', 0) >= 100 and (open_px < MIN_OPEN or e.get('propShare', 1) <= 1 - MIN_SEEN), json.dumps(e))
            check(f'{t} {name}: no page errors', not errs, '; '.join(errs)[:200]); pg.close()
    b.close()
if MUT:
    hit = [x for x in mut if x[2] > 1 - MIN_SEEN]
    check('mutation caught (kidfade=0: props hide his eyes somewhere, the check sees it)', len(hit) > 0, f'eyes hidden past the line in {len(hit)} of {len(mut)} cases: ' + ', '.join(f'{t} {n} {sh}' for t, n, sh in hit))
n = sum(checks)
print(f"kid cover{' mutation' if MUT else ''}: {'PASS' if n == len(checks) else 'FAIL'} ({n} of {len(checks)})")
# b79d: the exit code carries the result (suite run 3 showed FAIL lines with exit 0, so run_all counted the list clean)
sys.exit(0 if n == len(checks) else 1)
