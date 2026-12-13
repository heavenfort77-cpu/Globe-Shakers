# b51 controls and understanding audit of the race page on phone and laptop sizes (headless, software GL).
# Per viewport: touch buttons at least 44 px and inside the screen, nothing overlapping a button or another HUD text,
# every Kid caption fits the screen, the pause card's Resume reachable without scrolling, and whether any control help
# is on screen before the player pauses. Usage (from game/, server on 8765): python3 -I tests/controls_audit.py [out.json]
import json, sys
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh'
# b57: the controls card shows on a player's first race only (fresh context = first race); phones play landscape only
SIZES = [('phone landscape', 800, 305, True), ('phone portrait', 390, 844, True), ('laptop', 1366, 768, False), ('desktop', 1920, 1080, False)]
HUD = ['place', 'lap', 'clock', 'item', 'gate', 'surf', 'call', 'kid', 'btnPause']
BTN = ['btnItem', 'btnDrift', 'btnGrip']
RECT = """(ids) => Object.fromEntries(ids.map(id => { const e = document.getElementById(id); if (!e) return [id, null]; const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  return [id, { x: r.left, y: r.top, w: r.width, h: r.height, shown: s.display !== 'none' && r.width > 0, text: (e.textContent || '').trim().slice(0, 40) }]; }))"""
CALLS = """async () => { const m = await import('./race_config.js'); const el = document.getElementById('call'), keep = el.textContent, out = [];
  for (const [k, lines] of Object.entries(m.RACE_CALLS)) for (const l of lines) { el.textContent = l; const r = el.getBoundingClientRect(); out.push([k, l, Math.round(r.left), Math.round(r.right)]); }
  el.textContent = keep; return out; }"""
fails, res = [], {}
R_COUNT = 3  # race_config RACE.countdown
def check(name, ok, detail):
    res.setdefault('checks', []).append({'check': name, 'pass': bool(ok), 'detail': detail})
    if not ok: fails.append(name)
# line boxes are taller than their letters: an overlap counts past 4 px
def over(a, b): return a['shown'] and b['shown'] and a['x'] < b['x'] + b['w'] - 4 and b['x'] < a['x'] + a['w'] - 4 and a['y'] < b['y'] + b['h'] - 4 and b['y'] < a['y'] + a['h'] - 4
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for name, w, h, touch in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, device_scale_factor=1)
        pg = ctx.new_page(); pg.goto(URL); pg.wait_for_function("window.__race && window.__race.state().hints !== undefined", timeout=300000)
        if touch and h > w:
            # b57 (owner): portrait is not played: the turn card covers the screen and the race clock waits
            pg.wait_for_timeout(1500); st = pg.evaluate('window.__race.state()'); pg.wait_for_timeout(1000); st2 = pg.evaluate('window.__race.state()')
            rc = pg.evaluate("(() => { const e = document.getElementById('rotate'), r = e.getBoundingClientRect(); return { shown: getComputedStyle(e).display !== 'none', w: r.width, h: r.height, text: e.innerText }; })()")
            check(f'{name}: turn-your-phone card covers the screen, race waits', rc['shown'] and rc['w'] >= w and rc['h'] >= h and 'sideways' in rc['text'] and st['portrait'] and st2['t'] == st['t'], f"{rc} t {st['t']} -> {st2['t']}")
            pg.set_viewport_size({'width': h, 'height': w}); pg.wait_for_timeout(500)
            check(f'{name}: turning sideways removes it', not pg.evaluate('window.__race.state().portrait') and pg.evaluate("getComputedStyle(document.getElementById('rotate')).display") == 'none', '')
            ctx.close(); continue
        # b56 (owner): the controls card before the first race sets off; the clock waits; Start visible without scrolling
        pg.wait_for_timeout(1500); st = pg.evaluate('window.__race.state()')
        hc = pg.evaluate("""(() => { const h = document.getElementById('hints'), b = document.getElementById('btnGo'), r = b.getBoundingClientRect(), c = h.querySelector('.card');
          const lis = Array.from(h.querySelectorAll('li')).filter(e => e.getBoundingClientRect().height > 0).map(e => e.textContent);
          return { all: h.querySelector('.card').innerText, shown: getComputedStyle(h).display !== 'none', startBottom: r.bottom, startH: r.height, vh: innerHeight, cardH: c.clientHeight, scrollH: c.scrollHeight, lines: lis }; })()""")
        res[name + ' hints'] = hc
        check(f'{name}: controls card shown before set off, clock waiting', hc['shown'] and st['hints'] and st['phase'] == 'countdown' and st['t'] <= -R_COUNT + 0.05, f"shown {hc['shown']}, state {st}")
        # b62 (owner 12-13 ~03:00): LEAP off when its button is hidden: two buttons, the card names the blue ring, and no
        # card, help or button may mention LEAP or loops
        leap_off = pg.evaluate("document.getElementById('btnDrift').hidden")
        btns = [k for k in BTN if not (leap_off and k == 'btnDrift')]
        # b64 (owner 2026-12-13 14:11): the SURF button is named BOOST, so the phone card must name 'boost'
        if leap_off: want = ('left thumb', 'grip', 'boost', 'blue ring') if touch else ('grip', 'shift', 'esc', 'blue ring')
        else: want = ('left thumb', 'leap', 'grip', 'surf') if touch else ('space', 'leap', 'grip', 'shift', 'esc')
        txt = ' '.join(hc['lines']).lower(); miss = [w for w in want if w not in txt]
        wrong = [w for w in (('space', 'enter', 'shift', 'esc') if touch else ('left thumb', 'it lights blue')) if w in hc['all'].lower()]
        check(f'{name}: card names this device\'s controls and no other device\'s', not miss and not wrong and len(hc['lines']) >= 5, f"missing {miss}; wrong device {wrong}; lines {len(hc['lines'])}")
        if leap_off:
            pause_txt = pg.evaluate("document.getElementById('pausecard').textContent.toLowerCase()")
            said = [w for w in ('leap', 'loop') if w in hc['all'].lower() or w in pause_txt]
            check(f'{name}: b62 no LEAP: no LEAP button, card and pause help never say leap or loop', not said and pg.evaluate("getComputedStyle(document.getElementById('btnDrift')).display") == 'none', f'said {said}')
        check(f'{name}: card fits, Start visible without scrolling, >= 44 px', hc['startBottom'] <= hc['vh'] and hc['scrollH'] <= hc['cardH'] + 2 and hc['startH'] >= 44, json.dumps({k: hc[k] for k in ('startBottom', 'startH', 'vh', 'cardH', 'scrollH')}))
        if touch: pg.tap('#btnGo')
        else: pg.keyboard.press('Space')
        pg.wait_for_function("window.__race.state().phase === 'race' && window.__race.state().t > 1", timeout=300000)
        pg.goto(URL); pg.wait_for_function("window.__race && window.__race.state().hints !== undefined", timeout=300000)
        check(f'{name}: second race on this device starts without the card', not pg.evaluate('window.__race.state().hints') and pg.evaluate("getComputedStyle(document.getElementById('hints')).display") == 'none', '')
        pg.wait_for_function("window.__race.state().phase === 'race' && window.__race.state().t > 1", timeout=300000)
        check(f'{name}: race starts after the card', not pg.evaluate('window.__race.state().hints') and pg.evaluate("getComputedStyle(document.getElementById('hints')).display") == 'none', '')
        # fill the HUD as in play: item text at its longest, a caption, the Kid panel (layout only)
        txt = pg.evaluate("Array.from(document.querySelectorAll('.hud, .btn')).filter(e => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && st.display !== 'none' && st.opacity !== '0'; }).map(e => e.textContent.trim()).filter(Boolean).join(' | ')")
        pg.evaluate("document.getElementById('item').textContent = 'Loop ready: SPACE'; document.getElementById('call').style.opacity = 1")
        r = pg.evaluate(RECT, HUD + BTN); res[name] = r
        vis = [k for k in HUD + BTN if r[k] and r[k]['shown'] and k not in ('kid',)]
        if touch:
            check(f'{name}: touch buttons shown', all(r[k]['shown'] for k in btns), ', '.join(k for k in btns if not r[k]['shown']))
            small = [f"{k} {r[k]['w']:.0f}x{r[k]['h']:.0f}" for k in btns + ['btnPause'] if r[k]['shown'] and min(r[k]['w'], r[k]['h']) < 44]
            check(f'{name}: touch targets >= 44 px', not small, '; '.join(small))
        out = [k for k in vis if r[k]['x'] < 0 or r[k]['y'] < 0 or r[k]['x'] + r[k]['w'] > w + 1 or r[k]['y'] + r[k]['h'] > h + 1]
        check(f'{name}: HUD and buttons inside the screen', not out, ', '.join(f"{k} x {r[k]['x']:.0f}..{r[k]['x'] + r[k]['w']:.0f}" for k in out))
        ov = [f'{a}/{c}' for i, a in enumerate(vis) for c in vis[i + 1:] if over(r[a], r[c])]
        check(f'{name}: nothing overlaps', not ov, ', '.join(ov))
        if touch:
            pad = pg.evaluate(RECT, ['steerPad'])['steerPad']; hit = [k for k in btns if over(pad, r[k])]
            check(f'{name}: steer pad clear of the buttons', not hit, ', '.join(hit))
        calls = pg.evaluate(CALLS); wide = [f'{k} "{l}" {a}..{c}' for k, l, a, c in calls if a < 0 or c > w]
        check(f'{name}: every Kid caption fits ({len(calls)} lines)', not wide, f'{len(wide)} too wide: ' + '; '.join(wide[:3]))
        # help on screen before pausing: any visible text naming a key or a button's job
        res[name + ' visible text'] = txt
        # pause card: Resume reachable without scrolling the card
        pg.keyboard.press('KeyP') if not touch else pg.tap('#btnPause'); pg.wait_for_timeout(300)
        pc = pg.evaluate("(() => { const c = document.querySelector('#pausecard .card'), b = document.getElementById('btnResume'), r = b.getBoundingClientRect(); return { cardH: c.clientHeight, scrollH: c.scrollHeight, resumeBottom: r.bottom, vh: innerHeight }; })()")
        res[name + ' pause'] = pc
        check(f'{name}: pause card Resume visible without scrolling', pc['resumeBottom'] <= pc['vh'], json.dumps(pc))
        pg.screenshot(path=f"/tmp/ctl_{name.replace(' ', '_')}_pause.png")
        ctx.close()
    b.close()
if len(sys.argv) > 1: json.dump(res, open(sys.argv[1], 'w'), indent=1)
for c in res['checks']: print(('PASS ' if c['pass'] else 'FAIL ') + c['check'] + (': ' + c['detail'] if not c['pass'] else ''))
print(f"controls audit: {sum(c['pass'] for c in res['checks'])} of {len(res['checks'])} pass")
