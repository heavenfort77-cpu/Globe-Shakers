# b69 finish banner (owner 2026-12-14 09:42): when the player finishes, a banner shows, the race runs on behind it (every kart
# keeps driving, home or not), a press before FIN.tapGuard does not skip it, a tap after it brings the results; with no tap the
# results come by themselves; the next globe's song and start line are fetched during the banner; nothing overlaps on a phone.
import sys, json, re
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/'
OUT = sys.argv[2] if len(sys.argv) > 2 else None
res = []
def check(name, ok, info=''): res.append((bool(ok), name, info)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok else '  [' + str(info) + ']'))
cfg = open('race_config.js').read()
def num(k): return float(re.search(r'\n  ' + k + r': ([0-9.]+)', cfg[cfg.index('export const FINISH'):]).group(1))
GUARD = num('tapGuard')
ICE_SONG = re.search(r"\bice: '([a-z_]+)'", cfg[cfg.index('songs:'):]).group(1)
def rect(pg, sel): return pg.evaluate(f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}})()")
def inside(r, w, h): return r[0] >= 0 and r[1] >= 0 and r[2] <= w and r[3] <= h
def apart(a, b): return a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    for (w, h, touch, tap) in ((800, 305, True, True), (1366, 768, False, False)):
        tag = f'{w}x{h}'
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + 'race.html?cup=village,ice,lny&n=0&driver=santa&vehicle=sleigh&auto=1&fast=8&hints=0&teach=0&tier=lock', wait_until='load')
        pg.wait_for_function('window.__race && window.__race.motion', timeout=300000)
        # the press is made in the page in the first frame the banner is up, so the guard is tested on the page's own clock
        early = pg.evaluate("""(tap) => new Promise((ok) => { const f = () => { const m = window.__race.motion(); if (!m.finUp) return requestAnimationFrame(f);
            const at = m.finFor; if (tap) dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); else dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' }));
            ok([at, window.__race.motion().resultsOpen]); }; f(); })""", tap)
        m0 = pg.evaluate('window.__race.motion()'); t0 = pg.evaluate('window.__race.state().t')
        check(f'{tag}: a press {early[0]:.2f} s after the banner (guard {GUARD} s) does not skip it', early[0] < GUARD and not early[1], early)
        check(f'{tag}: banner up when the player finishes, results not yet', m0['finUp'] and not m0['resultsOpen'], {k: m0[k] for k in ('finUp', 'resultsOpen', 'finFor')})
        # b81d: cause: the boxes were read after the 1 race-second wait below plus several page reads: 4.4-4.6 wall s after the
        # banner at 1366x768 (local b80 4.40, b81 4.56/4.59), next to the game's own results time (~5 s once all are home), so a
        # slower machine read them after the results had taken the banner away (runner suite runs 10, 11; local b81 run 1: banner
        # at y -169) / removed by: read them first, while the banner is up, 0.6 s after it (its slide-in is 0.45 s), and fail if the
        # results were already open when they were read
        pg.wait_for_function('window.__race.motion().finFor >= 0.6', timeout=120000, polling=50)
        fr, cr = rect(pg, '#finish'), rect(pg, '#call')
        mR = pg.evaluate('window.__race.motion()'); stR = {k: mR[k] for k in ('finUp', 'resultsOpen', 'finFor')}
        print(f'INFO {tag}: when the boxes are read: {stR}', flush=True)
        check(f'{tag}: the boxes are read while the banner is up (results not open)', mR['finUp'] and not mR['resultsOpen'], stR)
        check(f'{tag}: banner inside the screen', inside(fr, w, h), [fr, stR])
        callOn = pg.evaluate("getComputedStyle(document.getElementById('call')).opacity") != '0'
        check(f'{tag}: the Kid caption sits clear of the banner', apart(fr, cr) and inside(cr, w, h), [fr, cr, callOn, stR])
        warm = pg.evaluate('window.__finWarm')
        check(f'{tag}: the banner was painted once during loading (warm-up frames 3)', warm == 3, warm)
        fx = pg.evaluate("[getComputedStyle(document.querySelector('#finish .rib')).filter, getComputedStyle(finT).textShadow, getComputedStyle(finP).textShadow, getComputedStyle(finS).textShadow]")
        import re as _re
        blur = [x for x in fx[1:] if any(float(b) > 0 for b in [m[2] for m in _re.findall(r'(-?[0-9.]+px)\s+(-?[0-9.]+px)\s+([0-9.]+)px', x)])]
        check(f'{tag}: banner has no blur filter or blurred text shadow (b69c: they cost 297-325 ms frames)', fx[0] == 'none' and not blur, fx)
        txt = pg.evaluate("[finT.textContent, finP.textContent, finS.textContent]")
        check(f'{tag}: banner says FINISH, the place and the globe', txt[0] == 'FINISH!' and txt[1].startswith('You came ') and 'Globe 1 of 3' in txt[2], txt)
        pg.wait_for_function(f'window.__race.state().t > {t0} + 1.0', timeout=120000, polling=50)
        m1 = pg.evaluate('window.__race.motion()')
        moved = [((a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2) ** 0.5 > 0.01 for a, c in zip(m0['karts'], m1['karts'])]
        check(f'{tag}: every kart keeps driving behind the banner (home or not)', all(moved), [round(((a[0]-c[0])**2+(a[1]-c[1])**2)**0.5, 3) for a, c in zip(m0['karts'], m1['karts'])])
        btn = pg.evaluate("[...document.querySelectorAll('.btn,.pad')].filter(e=>e.offsetParent).length")
        check(f'{tag}: race buttons hidden after the finish', btn == 0, btn)
        if OUT and tap: pg.screenshot(path=f'{OUT}/finish_{tag}.png')
        pg.wait_for_function("window.__finPrefetch && window.__finPrefetch.done === window.__finPrefetch.files", timeout=120000, polling=100)
        names = pg.evaluate("performance.getEntriesByType('resource').map(r=>r.name)")
        check(f'{tag}: next globe (ice) song and start line fetched during the banner', any('music/' + ICE_SONG + '.mp3' in n for n in names) and any('start_ice_' in n for n in names), pg.evaluate('window.__finPrefetch'))
        # b89: cause (suite-b86final finish: wait finFor >= GUARD timed out at 60 s, no FAIL line): the tap was made after the
        # 1 race-second wait and the prefetch wait; on a slow runner the results had already come by themselves (all home, minT
        # 3.5 s), so finUp was false and finFor -1 for ever / removed by: the tap is tested on its own page, pressed in the page
        # at its first frame past the guard (the page's own clock, like the early press); this page waits for the results
        if tap:
            tp = ctx.new_page(); tp.on('pageerror', lambda e: errs.append(str(e)))
            tp.goto(BASE + 'race.html?cup=village,ice,lny&n=0&driver=santa&vehicle=sleigh&auto=1&fast=8&hints=0&teach=0&tier=lock', wait_until='load')
            tp.wait_for_function('window.__race && window.__race.motion', timeout=300000)
            late = tp.evaluate("""(g) => new Promise((ok) => { const f = () => { const m = window.__race.motion(); if (!m.finUp || m.finFor < g) { if (m.resultsOpen) return ok([m.finFor, true, m]); return requestAnimationFrame(f); }
                const at = m.finFor; dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
                requestAnimationFrame(() => ok([at, false, window.__race.motion(), document.body.classList.contains('fin')])); }; f(); })""", GUARD)
            check(f'{tag}: a tap {late[0]:.2f} s after the banner (guard {GUARD} s) brings the results, banner gone', not late[1] and late[0] >= GUARD and late[2]['resultsOpen'] and not late[2]['finUp'] and not late[3], late[:2] + [{k: late[2][k] for k in ('finUp', 'resultsOpen', 'finFor')}])
            tp.close()
        pg.wait_for_function('window.__race.motion().resultsOpen', timeout=300000, polling=100)
        if not tap: check(f'{tag}: with no press the results come by themselves', True)
        if OUT and tap: pg.screenshot(path=f'{OUT}/results_{tag}.png')
        nxt = pg.evaluate("[toNextBtn.textContent, getComputedStyle(toNext).display]")
        check(f'{tag}: results offer the next globe', nxt[0] == 'Next globe (2 of 3)' and nxt[1] != 'none', nxt)
        check(f'{tag}: no page errors', not errs, errs[:2])
        ctx.close()
    b.close()
n = sum(1 for r in res if r[0]); print(f'finish test: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})')
sys.exit(0 if n == len(res) else 1)
