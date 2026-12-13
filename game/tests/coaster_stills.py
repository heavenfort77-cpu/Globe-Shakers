# b64 roller-coaster downhill view (owner 2026-12-13 14:10 "should be like look from a roller coaster"): the same race
# moment while the player heads DOWNHILL on the floor during a tilt, with no view, the coaster camera at true slope
# (roll 1.0) and exaggerated (roll 1.5), both with the snow streaming; a sheet and a 3 s clip stepped at 15 fps.
# Checks: no page errors; the camera turns from the floor normal by at least 0.8 x roll x tilt (capped at 90%).
# Usage (from game/, server on 8765): python3 -I tests/coaster_stills.py <outdir> [track] [seed] [WxH]
import sys, os, subprocess, cv2, numpy as np
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT + '/clip', exist_ok=True)
TRACK = sys.argv[2] if len(sys.argv) > 2 else 'lny'; SEED = sys.argv[3] if len(sys.argv) > 3 else '5'
W, H = map(int, (sys.argv[4] if len(sys.argv) > 4 else '800x305').split('x'))
BASE = f'http://127.0.0.1:8765/race.html?track={TRACK}&seed={SEED}&auto=1&tier=lock&hints=0&teach=0'
VARS = [('0', 'no view', '&view=0'), ('1', 'coaster, true slope', '&view=1,2&roll=1'), ('15', 'coaster, slope x1.5', '&view=1,2&roll=1.5')]
res = []
def ok(c, m): res.append((bool(c), m))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    def page(url):
        pg = b.new_page(viewport={'width': W, 'height': H}, has_touch=True, is_mobile=True); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.goto(url); pg.wait_for_function('window.__race', timeout=240000); return pg, errs
    pg, errs = page(BASE + '&view=0'); T = None
    try:
        pg.wait_for_function("(() => { const h = __race.hill(), s = __race.state(); return s.phase === 'race' && s.t > 4 && h.floor && h.hm > 1.12 && Math.hypot(h.tx, h.tz) > 15; })()", timeout=900000, polling=50)
        T = round(pg.evaluate('__race.state().t') + 0.3, 2)
    except Exception as e: ok(False, f'no downhill floor moment ({str(e)[:80]})')
    pg.close()
    frames = {}
    if T is not None:
        for key, name, q in VARS:
            t0 = round(T - 3, 2); pg, errs = page(BASE + q + f'&stopat={t0}'); pg.wait_for_function(f'__race.state().t >= {t0}', timeout=600000, polling=100)
            fr = []
            for i in range(46):
                t = round(t0 + i / 15, 3); pg.evaluate(f'__race.stopAt({t})'); pg.wait_for_function(f'__race.state().t >= {t}', timeout=60000, polling=20); pg.wait_for_timeout(60)
                fr.append(cv2.imdecode(np.frombuffer(pg.screenshot(type='jpeg', quality=88), np.uint8), 1))
            h = pg.evaluate('__race.hill()'); frames[key] = (fr, name, h); tilt = float(np.hypot(h['tx'], h['tz']))
            ok(not errs, f'{name}: no page errors {errs[:1]}')
            r = 0 if key == '0' else (1.0 if key == '1' else 1.5)
            ok(h['rollDeg'] >= 0.8 * min(0.9 * 90, r * tilt) if r else h['rollDeg'] < 1, f'{name}: camera {h["rollDeg"]:.1f} deg from the floor normal (tilt {tilt:.0f}, hill share x{h["hm"]:.2f})')
            pg.close()
        b.close()
        rows = []
        for key, (fr, name, h) in frames.items():
            im = fr[-1].copy(); cv2.rectangle(im, (0, 0), (W, 22), (0, 0, 0), -1)
            cv2.putText(im, f'{name}   t={T}s  tilt {np.hypot(h["tx"], h["tz"]):.0f} deg  heading downhill x{h["hm"]:.2f}', (6, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA); rows.append(im)
        cv2.imwrite(f'{OUT}/coaster_sheet.jpg', np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])
        for i in range(46):
            ims = []
            for key, (fr, name, h) in frames.items():
                im = fr[i].copy(); cv2.rectangle(im, (0, H - 20), (230, H), (0, 0, 0), -1); cv2.putText(im, name, (6, H - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1, cv2.LINE_AA); ims.append(im)
            cv2.imwrite(f'{OUT}/clip/{i:03d}.jpg', np.vstack(ims), [cv2.IMWRITE_JPEG_QUALITY, 88])
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '15', '-i', f'{OUT}/clip/%03d.jpg', '-c:v', 'libx264', '-preset', 'veryfast', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-pix_fmt', 'yuv420p', f'{OUT}/coaster_clip.mp4'], check=True)
for c, m in res: print(('PASS ' if c else 'FAIL ') + m)
print(f'coaster stills: {sum(c for c, _ in res)} of {len(res)} pass, moment t={T}')
