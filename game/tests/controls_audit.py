# b51 controls and understanding audit of the race page on phone and laptop sizes (headless, software GL).
# Per viewport: touch buttons at least 44 px and inside the screen, nothing overlapping a button or another HUD text,
# every Kid caption fits the screen, the pause card's Resume reachable without scrolling, and whether any control help
# is on screen before the player pauses. Usage (from game/, server on 8765): python3 -I tests/controls_audit.py [out.json]
import json, sys
from playwright.sync_api import sync_playwright
URL = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh'
SIZES = [('phone landscape', 800, 305, True), ('phone portrait', 390, 844, True), ('laptop', 1366, 768, False), ('desktop', 1920, 1080, False)]
HUD = ['place', 'lap', 'clock', 'item', 'gate', 'surf', 'call', 'kid', 'btnPause']
BTN = ['btnItem', 'btnDrift', 'btnGrip']
RECT = """(ids) => Object.fromEntries(ids.map(id => { const e = document.getElementById(id); if (!e) return [id, null]; const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  return [id, { x: r.left, y: r.top, w: r.width, h: r.height, shown: s.display !== 'none' && r.width > 0, text: (e.textContent || '').trim().slice(0, 40) }]; }))"""
CALLS = """async () => { const m = await import('./race_config.js'); const el = document.getElementById('call'), keep = el.textContent, out = [];
  for (const [k, lines] of Object.entries(m.RACE_CALLS)) for (const l of lines) { el.textContent = l; const r = el.getBoundingClientRect(); out.push([k, l, Math.round(r.left), Math.round(r.right)]); }
  el.textContent = keep; return out; }"""
fails, res = [], {}
def check(name, ok, detail):
    res.setdefault('checks', []).append({'check': name, 'pass': bool(ok), 'detail': detail})
    if not ok: fails.append(name)
# line boxes are taller than their letters: an overlap counts past 4 px
def over(a, b): return a['shown'] and b['shown'] and a['x'] < b['x'] + b['w'] - 4 and b['x'] < a['x'] + a['w'] - 4 and a['y'] < b['y'] + b['h'] - 4 and b['y'] < a['y'] + a['h'] - 4
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for name, w, h, touch in SIZES:
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, device_scale_factor=1)
        pg = ctx.new_page(); pg.goto(URL); pg.wait_for_function("window.__race && window.__race.state().phase === 'race' && window.__race.state().t > 1", timeout=300000)
        # fill the HUD as in play: item text at its longest, a caption, the Kid panel (layout only)
        txt = pg.evaluate("Array.from(document.querySelectorAll('.hud, .btn')).filter(e => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && st.display !== 'none' && st.opacity !== '0'; }).map(e => e.textContent.trim()).filter(Boolean).join(' | ')")
        pg.evaluate("document.getElementById('item').textContent = 'Loop ready: SPACE'; document.getElementById('call').style.opacity = 1")
        r = pg.evaluate(RECT, HUD + BTN); res[name] = r
        vis = [k for k in HUD + BTN if r[k] and r[k]['shown'] and k not in ('kid',)]
        if touch:
            check(f'{name}: touch buttons shown', all(r[k]['shown'] for k in BTN), ', '.join(k for k in BTN if not r[k]['shown']))
            small = [f"{k} {r[k]['w']:.0f}x{r[k]['h']:.0f}" for k in BTN + ['btnPause'] if r[k]['shown'] and min(r[k]['w'], r[k]['h']) < 44]
            check(f'{name}: touch targets >= 44 px', not small, '; '.join(small))
        out = [k for k in vis if r[k]['x'] < 0 or r[k]['y'] < 0 or r[k]['x'] + r[k]['w'] > w + 1 or r[k]['y'] + r[k]['h'] > h + 1]
        check(f'{name}: HUD and buttons inside the screen', not out, ', '.join(f"{k} x {r[k]['x']:.0f}..{r[k]['x'] + r[k]['w']:.0f}" for k in out))
        ov = [f'{a}/{c}' for i, a in enumerate(vis) for c in vis[i + 1:] if over(r[a], r[c])]
        check(f'{name}: nothing overlaps', not ov, ', '.join(ov))
        if touch:
            pad = pg.evaluate(RECT, ['steerPad'])['steerPad']; hit = [k for k in BTN if over(pad, r[k])]
            check(f'{name}: steer pad clear of the buttons', not hit, ', '.join(hit))
        calls = pg.evaluate(CALLS); wide = [f'{k} "{l}" {a}..{c}' for k, l, a, c in calls if a < 0 or c > w]
        check(f'{name}: every Kid caption fits ({len(calls)} lines)', not wide, f'{len(wide)} too wide: ' + '; '.join(wide[:3]))
        # help on screen before pausing: any visible text naming a key or a button's job
        res[name + ' visible text'] = txt
        helpful = any(k in txt.lower() for k in ('space', 'arrow', 'steer', 'hold', 'press', 'tap'))
        check(f'{name}: controls explained on screen without pausing', helpful, 'visible: ' + txt[:160])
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
