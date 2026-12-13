# b64 downhill views (owner 2026-12-13 11:59 "test all"): the same race moment (same seed, held at the same race time)
# with none and each of the three downhill views, at the owner's phone size. First finds a moment on the floor during a
# tilt of at least 15 degrees, then takes one still per view and a sheet. Checks: no page errors; view 1 turns the
# camera's up away from the floor normal; view 3 shows the arrow. Usage (from game/, server on 8765):
#   python3 -I tests/downhill_stills.py <outdir> [track] [seed] [WxH]
import sys, os, cv2, numpy as np
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
TRACK = sys.argv[2] if len(sys.argv) > 2 else 'lny'; SEED = sys.argv[3] if len(sys.argv) > 3 else '5'
W, H = map(int, (sys.argv[4] if len(sys.argv) > 4 else '800x305').split('x'))
BASE = f'http://127.0.0.1:8765/race.html?track={TRACK}&seed={SEED}&auto=1&tier=lock&hints=0&teach=0'
res = []
def ok(c, m): res.append((bool(c), m))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    def page(url):
        pg = b.new_page(viewport={'width': W, 'height': H}, has_touch=True, is_mobile=True); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.goto(url); pg.wait_for_function('window.__race', timeout=240000); return pg, errs
    # 1: find the moment: the player on the floor, 0.6 s after a tilt of 15+ degrees has finished tipping
    pg, errs = page(BASE + '&view=0')
    T = None
    try:
        pg.wait_for_function("(() => { const h = __race.hill(), s = __race.state(); if (s.phase !== 'race') return false; if (s.tilt === 'tilt') window.__tt = s.t; return window.__tt !== undefined && s.t > window.__tt + 1.8 && Math.hypot(h.tx, h.tz) > 15 && h.floor; })()", timeout=600000, polling=50)
        T = round(pg.evaluate('window.__tt') + 1.8, 2)
    except Exception as e: ok(False, f'no floor moment after a 15-degree tilt ({str(e)[:80]})')
    pg.close()
    shots = []
    if T is not None:
        for v, name in [('0', 'none'), ('1', '1 horizon tips'), ('2', '2 snow slides'), ('3', '3 arrow'), ('1,2,3', 'all three')]:
            pg, errs = page(BASE + f'&view={v}&stopat={T}')
            pg.wait_for_function(f'__race.state().t >= {T}', timeout=600000, polling=100); pg.wait_for_timeout(400)
            h = pg.evaluate('__race.hill()'); f = f'{OUT}/view_{v.replace(",", "")}.png'; pg.screenshot(path=f); shots.append((f, name, h))
            ok(not errs, f'view {v}: no page errors {errs[:1]}')
            if v == '1': ok(h['rollDeg'] > 0.3 * np.hypot(h['tx'], h['tz']), f'view 1: camera rolled {h["rollDeg"]:.1f} deg from the floor normal (tilt {np.hypot(h["tx"], h["tz"]):.0f})')
            if v == '0': ok(h['rollDeg'] < 1, f'view 0: camera roll {h["rollDeg"]:.1f} deg')
            if v == '3': ok(h['mark'], f'view 3: arrow shown (colour {h["markCol"]}, hill share {h["hm"]:.2f})')
            if v == '0': ok(not h['mark'], 'view 0: no arrow')
            pg.close()
        # sheet: stills in a column with labels
        ims = []
        for f, name, h in shots:
            im = cv2.imread(f); cv2.rectangle(im, (0, 0), (W, 22), (0, 0, 0), -1)
            cv2.putText(im, f'{name}   t={T}s  tilt {np.hypot(h["tx"], h["tz"]):.0f} deg  kart speed x{h["hm"]:.2f} from the slope', (6, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA)
            ims.append(im)
        cv2.imwrite(f'{OUT}/downhill_sheet.jpg', np.vstack(ims), [cv2.IMWRITE_JPEG_QUALITY, 88])
    b.close()
for c, m in res: print(('PASS ' if c else 'FAIL ') + m)
print(f"downhill stills: {sum(c for c, _ in res)} of {len(res)} pass, moment t={T}")
# clips (option 2 only moves): the same 3 s up to the moment, stepped at 15 frames a second, none / snow slides / all
# three side by side in rows -> downhill_clip.mp4 (ffmpeg)
if T is not None and '--clip' in sys.argv:
    import subprocess
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        rows = {}
        for v in ['0', '2', '1,2,3']:
            pg = b.new_page(viewport={'width': W, 'height': H}, has_touch=True, is_mobile=True)
            t0 = round(T - 3, 3); pg.goto(BASE + f'&view={v}&stopat={t0}'); pg.wait_for_function(f'window.__race && __race.state().t >= {t0}', timeout=600000, polling=100)
            fr = []
            for i in range(46):
                t = round(t0 + i / 15, 3); pg.evaluate(f'__race.stopAt({t})'); pg.wait_for_function(f'__race.state().t >= {t}', timeout=60000, polling=20); pg.wait_for_timeout(60)
                fr.append(cv2.imdecode(np.frombuffer(pg.screenshot(type='jpeg', quality=85), np.uint8), 1))
            rows[v] = fr; pg.close()
        b.close()
    os.makedirs(f'{OUT}/clip', exist_ok=True)
    for i in range(46):
        ims = []
        for v, name in [('0', 'none'), ('2', '2 snow slides'), ('1,2,3', 'all three')]:
            im = rows[v][i].copy(); cv2.rectangle(im, (0, H - 20), (200, H), (0, 0, 0), -1); cv2.putText(im, name, (6, H - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA); ims.append(im)
        cv2.imwrite(f'{OUT}/clip/{i:03d}.jpg', np.vstack(ims), [cv2.IMWRITE_JPEG_QUALITY, 88])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '15', '-i', f'{OUT}/clip/%03d.jpg', '-c:v', 'libx264', '-preset', 'veryfast', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-pix_fmt', 'yuv420p', f'{OUT}/downhill_clip.mp4'], check=True)
    print(f'clip: {OUT}/downhill_clip.mp4 (46 frames per view)')
