# b54: stills of the Kid's shot from the exact build (owner 2026-12-12: the grab takes up the screen "with the drivers on
# track"). Per size: his eyes turned (tell 1), his mittens gripping (tell 2) and a Globe Shake warning; checks that the
# shot is on, the model is in the scene, and the page has no errors. Usage (from game/, server on 8765):
#   python3 -I tests/kid_stills.py <outdir> [WxH,WxH...]
import sys, os, json
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
SIZES = [tuple(map(int, s.split('x'))) for s in (sys.argv[2] if len(sys.argv) > 2 else '800x305,1920x1080').split(',')]
BASE = 'http://127.0.0.1:8765/race.html?track=village&driver=santa&vehicle=sleigh&tier=lock&auto=1'
res = []
def ok(c, m): res.append((bool(c), m))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for (w, h) in SIZES:
        for name, url, cond in [('eyes', BASE, "__race.state().tilt==='eyes' && __race.kid().gx !== 0 && Math.abs(__race.kid().gx) > 6 && __race.kid().inScene"),
                                ('grip', BASE, "__race.state().tilt==='hand' && __race.kid().grip > 0.55 && __race.kid().inScene"),
                                ('shake', BASE + '&shake=8', "__race.state().shake===1 && __race.kid().reach > 0.9 && (__race.kid().inScene || (!__race.kid().upright && document.getElementById('kid').classList.contains('on')))")]:
            pg = b.new_page(viewport={'width': w, 'height': h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            pg.goto(url); pg.wait_for_function('window.__race', timeout=240000)
            c0 = pg.evaluate('__race.counts()')
            try:
                pg.wait_for_function(cond, timeout=400000, polling=50)
                pg.keyboard.press('p'); pg.wait_for_timeout(300)
                k = pg.evaluate('__race.kid()'); st = pg.evaluate('__race.state()')
                pg.evaluate("document.getElementById('pausecard').style.display='none'")
                f = f'{OUT}/kid_{name}_{w}x{h}.png'; pg.screenshot(path=f)
                ok(k['shot'] and k['model'] and (k['inScene'] or (not k['upright'] and pg.evaluate("document.getElementById('kid').classList.contains('on')"))), f'{w}x{h} {name}: Kid in the scene (reach {k["reach"]:.2f}, grip {k["grip"]:.2f}, gx {k["gx"]}) -> {os.path.basename(f)}')
            except Exception as e:
                ok(False, f'{w}x{h} {name}: condition not reached ({str(e)[:80]})')
            c1 = pg.evaluate('__race.counts()')
            ok(c1['geometries'] == c0['geometries'] and c1['textures'] == c0['textures'] and c1['programs'] == c0['programs'], f"{w}x{h} {name}: nothing uploaded at the Kid's tell (geometries {c0['geometries']}->{c1['geometries']}, textures {c0['textures']}->{c1['textures']}, programs {c0['programs']}->{c1['programs']})")
            ok(not errs, f'{w}x{h} {name}: no page errors {errs[:2]}')
            pg.close()
    b.close()
n = sum(1 for r in res if r[0])
for c, m in res:
    if not c: print('FAIL', m)
print(f'kid stills: {"PASS" if n == len(res) else "FAIL"} ({n} of {len(res)})')
