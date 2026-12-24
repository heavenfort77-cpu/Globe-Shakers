# b75 loading-film check (owner 2026-12-15: the BOOST / GRIP / SLINGSHOT film on the race's loading screen; 09:04 "not
# insert smooth, jarring"; 09:06 "cut before anything could be learn").
# Phone (800 x 305, touch), first visit: while loading the film is visible, playing, the phone file, faded in, with
#   "Loading..." above it; when the race is ready it waits for the film: clock held, "Tap to skip" shown, film still on;
#   the film plays to its end, then fades out, its file is let go and the race clock runs.
# Phone, second visit (same device): the film ends with the loading (no wait), faded out and let go.
# Phone, first visit, tapped during the wait: skipped, race clock runs.
# Desktop (1280 x 720), first visit: the desktop file; Enter skips the wait.
# Film files blocked: the race still loads with no wait and no page errors.
# Every gone-check waits on the film's own state (hidden), never a fixed time.
# --mutate keeps the film on after it should end: the "gone" checks must FAIL.
# Usage (from game/, server on 8765): python3 -I tests/load_film_test.py [--mutate]
import sys
from playwright.sync_api import sync_playwright
MUT = '--mutate' in sys.argv
URL = 'http://127.0.0.1:8765/race.html?track=village&seed=5&hints=0&teach=0&tier=lock'
res = []
def check(name, ok, detail=''): res.append((bool(ok), name + ('' if ok else ': ' + detail))); print(('PASS ' if ok else 'FAIL ') + res[-1][1], flush=True)
FILM = """() => { const v = document.getElementById('loadFilm'), b = document.getElementById('big'), r = v.getBoundingClientRect();
  return { vis: v.checkVisibility(), on: v.classList.contains('on'), src: v.getAttribute('src') || '', t: +v.currentTime.toFixed(2), dur: +(v.duration || 0).toFixed(2),
    paused: v.paused, w: r.width, big: b.textContent, bigOnTop: +getComputedStyle(b).zIndex > +getComputedStyle(v).zIndex,
    ready: !!window.__raceReady, rt: window.__race ? +__race.state().t.toFixed(2) : null, phase: window.__race ? __race.state().phase : null }; }"""
# the mutation: whenever the film is let go, put it straight back
# (installed before the page's own scripts, so it cannot miss the moment the film is let go)
MUTJS = """document.addEventListener('DOMContentLoaded', () => { const v = document.getElementById('loadFilm'); new MutationObserver(() => { if (v.hidden && window.__raceReady) { v.hidden = false; v.src = 'assets/video/cutscene_phone.mp4'; v.classList.add('on'); } }).observe(v, { attributes: true }); });"""
# b116: once it is seen playing the film runs at a third of its speed here, so it always outlasts the loading: a runner's software GPU came to load
# the race slower than the 8.8 s film (suite-b113, b114), and then there is no wait left to check
SLOWJS = "document.addEventListener('DOMContentLoaded', () => { const v = document.getElementById('loadFilm'); if (v) v.addEventListener('timeupdate', () => { if (v.currentTime > 0.35 && v.playbackRate === 1) v.playbackRate = 0.33; }); });"
GONE = "document.getElementById('loadFilm').hidden"

def opened(pg, url=URL):
    pg.goto(url, wait_until='commit')
    pg.wait_for_function("document.getElementById('loadFilm') && document.getElementById('loadFilm').getAttribute('src')", timeout=60000, polling=100)
    pg.wait_for_function("document.getElementById('loadFilm').currentTime > 0.3 || window.__raceReady", timeout=60000, polling=100)
    return pg.evaluate(FILM)

def gone(pg, timeout=20000):
    try: pg.wait_for_function(GONE, timeout=timeout, polling=100); return True
    except Exception: return False

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    # phone, first visit: loading, then the wait for the whole film
    ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); ctx.add_init_script(SLOWJS); errs = []
    if MUT: ctx.add_init_script(MUTJS)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    a = opened(pg)
    if a['ready']: check('phone: the film was seen while loading', False, 'the race was ready before the film could be checked')
    else:
        check('phone: film visible while loading, the phone file, faded in', a['vis'] and a['on'] and a['src'].endswith('cutscene_phone.mp4') and a['w'] >= 799, str(a))
        check(f'phone: film playing while loading (clock 0 -> {a["t"]} s before the race was ready)', not a['paused'] and a['t'] >= 0.3, str(a))
        check('phone: "Loading..." above the film', a['big'].startswith('Loading') and a['bigOnTop'], str(a))
    pg.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=200)
    w1 = pg.evaluate(FILM); pg.wait_for_timeout(1000); w2 = pg.evaluate(FILM)
    if w2['t'] >= w2['dur'] - 0.2 or w2['vis'] is False: check('phone first visit: the race waits for the film', False, f'film already over: {w1} {w2}')
    else: check('phone first visit: the race waits for the film (race clock held, "Tap to skip", film on)', w1['rt'] == w2['rt'] and w2['phase'] == 'countdown' and w2['big'] == 'Tap to skip' and w2['vis'] and not w2['paused'], f'{w1} {w2}')
    ok = gone(pg, 30000); e = pg.evaluate(FILM)
    check('phone first visit: film plays to its end, then gone (hidden, paused, let go)', ok and not e['vis'] and e['paused'] and not e['src'], str(e))
    pg.wait_for_timeout(1500); r = pg.evaluate(FILM)
    check('phone first visit: race clock runs after the film', r['rt'] is not None and r['rt'] > e['rt'], f"{e['rt']} -> {r['rt']}")
    # second visit, same device
    pg2 = ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
    a = opened(pg2); pg2.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=200)
    ok = gone(pg2, 5000); e = pg2.evaluate(FILM)
    check('phone second visit: no wait, film ends with the loading (gone within its fade)', ok and not e['vis'] and e['paused'] and not e['src'] and e['big'] != 'Tap to skip', str(e))
    check('phone: no page errors', not errs, ' | '.join(errs[:2]))
    ctx.close()
    # phone, first visit, tap during the wait
    ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); ctx.add_init_script(SLOWJS); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); opened(pg)
    pg.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=200); s0 = pg.evaluate(FILM)
    pg.tap('#loadFilm'); ok = gone(pg, 5000); pg.wait_for_timeout(1500); r = pg.evaluate(FILM)
    check('phone: a tap skips the wait, the film goes and the race clock runs', s0['big'] == 'Tap to skip' and ok and not r['vis'] and r['rt'] > s0['rt'] and not errs, f"{s0} {r} {errs[:1]}")
    ctx.close()
    # desktop, first visit: desktop file, Enter skips
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}); ctx.add_init_script(SLOWJS); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); a = opened(pg)
    check('desktop: the desktop file, faded in', a['src'].endswith('cutscene_desktop.mp4') and (a['on'] or a['ready']), str(a))
    pg.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=200); s0 = pg.evaluate(FILM)
    pg.keyboard.press('Enter'); ok = gone(pg, 5000); pg.wait_for_timeout(1500); r = pg.evaluate(FILM)
    check('desktop: "Press Enter to skip", Enter skips, the race clock runs', s0['big'] == 'Press Enter to skip' and ok and not r['vis'] and r['rt'] > s0['rt'] and not errs, f"{s0} {r} {errs[:1]}")
    ctx.close()
    # the film files blocked: plain loading screen, race loads, no wait
    ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); ctx.add_init_script(SLOWJS); pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/assets/video/**', lambda r: r.abort())
    pg.goto(URL); pg.wait_for_function('window.__raceReady && window.__race', timeout=600000, polling=200); pg.wait_for_timeout(1500)
    c = pg.evaluate(FILM)
    check('film blocked: the race still loads with no wait, film hidden, no page errors', not c['vis'] and c['big'] != 'Tap to skip' and c['rt'] > -3 and not errs, str(c) + ' ' + ' | '.join(errs[:2]))
    ctx.close(); b.close()
gn = [r for r in res if 'gone' in r[1] or 'ends with' in r[1]]
if MUT:
    caught = sum(1 for r in gn if not r[0]); print(f'load film mutation: {"PASS" if caught == len(gn) else "FAIL"} ({caught} of {len(gn)} caught)'); sys.exit(0 if caught == len(gn) else 1)
n = sum(r[0] for r in res); print(f'load film: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})'); sys.exit(0 if n == len(res) else 1)
