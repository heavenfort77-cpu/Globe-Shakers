# b75 loading-film check (owner 2026-12-15: the BOOST / GRIP / SLINGSHOT film on the race's loading screen).
# Phone (800 x 305, touch) and desktop (1280 x 720): while loading the film is visible, playing (its clock moves), the
# right file for the device, and "Loading..." shows above it; once the race is ready it is hidden, paused and its file let
# go. With the film files blocked the race still loads, the film stays hidden and there are no page errors.
# --mutate shows the film again after the race is ready: the "gone in the race" checks must FAIL.
# Usage (from game/, server on 8765): python3 -I tests/load_film_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
URL = 'http://127.0.0.1:8765/race.html?track=village&seed=5&hints=0&teach=0&tier=lock'
res = []
# the film's media events with page time and its clock, for failure details
EV = """window.__ev = []; document.addEventListener('DOMContentLoaded', () => { const v = document.getElementById('loadFilm');
  for (const e of ['play', 'pause', 'waiting', 'seeking', 'emptied', 'ended', 'error', 'stalled']) v.addEventListener(e, () => window.__ev.push(e + '@' + performance.now().toFixed(0) + ':' + v.currentTime.toFixed(2))); });"""
def check(name, ok, detail=''): res.append((bool(ok), name + ('' if ok else ': ' + detail))); print(('PASS ' if ok else 'FAIL ') + res[-1][1], flush=True)
FILM = """() => { const v = document.getElementById('loadFilm'), b = document.getElementById('big'), r = v.getBoundingClientRect();
  return { vis: v.checkVisibility(), src: v.getAttribute('src') || '', t: v.currentTime, paused: v.paused, w: r.width, h: r.height,
    big: b.textContent, bigOnTop: +getComputedStyle(b).zIndex > +getComputedStyle(v).zIndex, ready: !!window.__raceReady }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for name, w, h, mob, want in (('phone', 800, 305, True, 'cutscene_phone.mp4'), ('desktop', 1280, 720, False, 'cutscene_desktop.mp4')):
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=mob, is_mobile=mob); pg = ctx.new_page(); errs = []
        pg.add_init_script(EV)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL, wait_until='commit')
        pg.wait_for_function("document.getElementById('loadFilm') && document.getElementById('loadFilm').getAttribute('src')", timeout=60000, polling=100)
        pg.wait_for_function("document.getElementById('loadFilm').currentTime > 0.3 || window.__raceReady", timeout=60000, polling=100)
        a = pg.evaluate(FILM)
        if a['ready']: check(f'{name}: the film was seen while loading', False, 'the race was ready before the film could be checked')
        else:
            check(f'{name}: film visible while loading, the {want}', a['vis'] and a['src'].endswith(want) and a['w'] >= w * 0.99, str(a))
            # set at 0 when the page opened; read while still loading (ready false), so a clock past 0.3 s means it played
            # (a second reading can land after the race is ready, when the film is rightly stopped, so it is not used)
            check(f'{name}: film playing while loading (its clock moved from 0 to {a["t"]:.2f} s before the race was ready)', not a['paused'] and a['t'] >= 0.3 and not a['ready'], f"{a} events {pg.evaluate('window.__ev')}")
            check(f'{name}: "Loading..." shows above the film', a['big'].startswith('Loading') and a['bigOnTop'], str(a))
        pg.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=500)
        if MUT: pg.evaluate("() => { const v = document.getElementById('loadFilm'); v.src = 'assets/video/cutscene_phone.mp4'; v.hidden = false; v.play(); }"); pg.wait_for_timeout(500)
        c = pg.evaluate(FILM)
        check(f'{name}: film gone once the race is ready (hidden, paused, file let go)', not c['vis'] and c['paused'] and not c['src'], str(c))
        check(f'{name}: no page errors', not errs, ' | '.join(errs[:2]))
        ctx.close()
    # the film files blocked: plain loading screen, race loads
    ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/assets/video/**', lambda r: r.abort())
    pg.goto(URL); pg.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=500)
    c = pg.evaluate(FILM)
    check('film blocked: the race still loads, film hidden, no page errors', not c['vis'] and not errs, str(c) + ' ' + ' | '.join(errs[:2]))
    ctx.close(); b.close()
gone = [r for r in res if 'film gone' in r[1]]
if MUT:
    caught = sum(1 for r in gone if not r[0]); print(f'load film mutation: {"PASS" if caught == len(gone) else "FAIL"} ({caught} of {len(gone)} caught)'); sys.exit(0 if caught == len(gone) else 1)
n = sum(r[0] for r in res); print(f'load film: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})'); sys.exit(0 if n == len(res) else 1)
