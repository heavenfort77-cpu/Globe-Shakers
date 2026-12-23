# b91 the Kid's eyes and shake as play (owner 2026-12-23 21:56 "all 4 they work best together"), on the page with real key
# presses: S pressed in the glance and held gives one brace and wind on tilt; S pressed only once the mittens show gives none;
# S tapped on the four beats of a shake scores them and lands well; the gold glow shows on the road; the prompt and pill
# speak; in the Shake the kart and the camera are upside down on the glowing ceiling track (b97); no page errors. --mutate: kidplay=0: the lines that need the feature must fail.
# Usage (from game/, server on 8765): python3 -I tests/kid_play_page_test.py [--mutate] [stills dir]
import sys, json
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv; OUT = next((a for a in sys.argv[1:] if not a.startswith('--')), '')
JS = """(late) => { const S = window.__kt = { braces: 0, windAt: -1, texts: {}, glow: 0, late: 0, beatOn: 0, upside: 0, done: 0 }; let down = false, last = '', bi = -1, up = 0;
  const key = (d) => { if (d === down) return; down = d; dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: 'KeyS', key: 's', bubbles: true })); };
  const f = () => { const q = __race.kidplay(), st = __race.state(); const t = document.getElementById('kpT').textContent; if (t) S.texts[t] = 1; const w = document.getElementById('teachWhy').textContent; if (w) S.texts[w] = 1;
    if (q.glow && q.glow.shown) S.glow++; if (+getComputedStyle(document.getElementById('beat')).opacity > 0) S.beatOn++;
    if (q.shake === 2) { const c = __race.ceiling(); if (c.ny < -0.5 && c.camUpY < -0.4 && c.road && c.road.amount > 0.9 && c.y > 0.28) S.upside++; const e = q.beatE, i = Math.round(e), off = e - i; if (i >= 0 && i < 4 && i !== bi && off >= -0.08) { bi = i; key(true); up = 2; } else if (up > 0 && --up === 0) key(false); }
    else if (!q.shake) { const go = late ? q.tilt === 'hand' : q.tilt === 'eyes' && q.eyesT > 0.3; if (go) key(true); else if (q.tilt === 'wait') key(false); }
    if (q.braces > S.braces) { S.braces = q.braces; S.windAt = q.wind; } S.q = q; S.t = st.t; requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
res = []
def check(n, ok, i=''): res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + n + ('' if ok else f'  [{i}]'), flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    def run(extra, late, until):
        pg = b.new_page(viewport={'width': 640, 'height': 360}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&seed=5&hints=0&tier=lock&film=0' + extra + ('&kidplay=0' if MUT else ''), timeout=120000)
        pg.wait_for_function("window.__race && typeof window.__race.kidplay === 'function'", timeout=600000)
        pg.evaluate(JS, late); pg.wait_for_function(until, timeout=1500000, polling=500)
        S = pg.evaluate('window.__kt'); pg.close(); return S, errs
    S, e1 = run('&teach=1&shake=13', False, "window.__kt.t >= 24")
    print('INFO ' + json.dumps({k: v for k, v in S.items()}), flush=True); T = S['texts']
    check('GRIP pressed in the glance and held: a brace', S['braces'] >= 1, S['braces'])
    check('the brace starts the slingshot wind', S['windAt'] >= 0.19, S['windAt'])
    check('the prompt teaches the glance', any('before the mittens' in x for x in T), list(T))
    check('the gold glow shows on the road', S['glow'] > 5, S['glow'])
    check('the beat ring shows in the shake', S['beatOn'] > 3, S['beatOn'])
    check('taps on the beat count (3 or 4 of 4)', S['q']['hits'] >= 3, S['q']['hits'])
    check('b97: upside down on the ceiling, camera too, the glowing track shown', S['upside'] > 15, S['upside'])
    check('and land well', S['q']['goodLand'] == 1, S['q']['goodLand'])
    L, e2 = run('&teach=0', True, "window.__kt.q && window.__kt.q.seen >= 2 && window.__kt.q.tilt === 'wait'")
    check('GRIP pressed only at the mittens: no brace', MUT or L['braces'] == 0, L['braces'])
    check('no page errors', not e1 and not e2, (e1, e2)[:2])
    b.close()
print(f'kid play page: {sum(res)} of {len(res)} pass'); sys.exit(0 if all(res) else 1)
