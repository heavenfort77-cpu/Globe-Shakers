# b48: the approved Kid (index.html, the same viewer and pose() as gif.py) rendered as a small frame atlas for the race:
# the Kid's warning panel shows exactly the approved grab (owner 2026-12-12: "the grab by kid must show like this").
# Frames: glance in 5 directions (eyes tell), reach-and-grip in 9 steps for 3 eye directions (mitten tell), a shake loop,
# a blink. Writes ../../game/assets/tex/kid_atlas.jpg and kid_atlas.json. Run from art/kid (three@0.170.0 in node_modules):
#   python3 -I race_frames.py
import sys, os, json, math, subprocess, time, base64, io
from playwright.sync_api import sync_playwright
from PIL import Image
# ---------------- CONFIG ----------------
# render size, frame size in the atlas, columns, JPEG quality
RW, RH = 768, 432
FW, FH = 320, 180
COLS = 8
QUALITY = 82
# eye glance per direction: gx (degrees, - looks to the viewer's left), gy (approved gif uses 2 at rest, 9 for a low look)
GLANCE = {'L': (-19, 6), 'l': (-10, 4), 'c': (0, 2), 'r': (10, 4), 'R': (20, 6)}
# reach-and-grip steps (approved gif: reach eases in, grip closes after, head lowers 14)
GRAB_STEPS = 9
# shake loop frames (approved gif: roll 0.15, sx 0.5, sy 0.22, 2.6 shakes a second)
SHAKE_N = 8
OUT = '../../game/assets/tex/kid_atlas'
# ---------------- end CONFIG ----------------
frames, names = [], []
def add(name, q): names.append(name); frames.append(q)
for k, (gx, gy) in GLANCE.items(): add('glance_' + k, dict(gx=gx, gy=gy))
for k in 'LcR':
    gx, gy = GLANCE[k]
    for i in range(GRAB_STEPS):
        u = i / (GRAB_STEPS - 1); reach = 1 - (1 - min(1, u * 1.4)) ** 3; grip = max(0, (u - 0.55) / 0.45); grip = grip * grip * (3 - 2 * grip)
        add(f'grab_{k}{i}', dict(gx=gx, gy=gy, reach=round(reach, 3), grip=round(grip, 3), low=round(14 * grip, 2), lid=round(-9 * reach, 2)))
for i in range(SHAKE_N):
    w = i / SHAKE_N * 2 * math.pi
    add(f'shake{i}', dict(gx=3, gy=1, reach=1, grip=1, low=14, lid=10, roll=round(.15 * math.sin(w), 3), sx=round(.5 * math.sin(w + .5), 3), sy=round(.22 * math.sin(2 * w), 3)))
add('blink', dict(gy=2, lid=101))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8123', '-d', '.'], stdout=-3, stderr=-3); time.sleep(.8)
rows = (len(frames) + COLS - 1) // COLS; atlas = Image.new('RGB', (FW * COLS, FH * rows))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'])
        pg = b.new_page(viewport={'width': RW, 'height': RH}); pg.on('pageerror', lambda e: print('ERR', str(e)[:300]))
        pg.goto('http://localhost:8123/index.html?eye=kid&fuzz=1'); pg.wait_for_function("document.title=='done'", timeout=180000)
        for i, q in enumerate(frames):
            d = pg.evaluate("q=>{__pose(q);return document.querySelector('canvas').toDataURL('image/png')}", q)
            im = Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB').resize((FW, FH), Image.LANCZOS)
            atlas.paste(im, ((i % COLS) * FW, (i // COLS) * FH))
        b.close()
finally: srv.kill()
atlas.save(OUT + '.jpg', quality=QUALITY)
json.dump({'w': FW, 'h': FH, 'cols': COLS, 'frames': {n: i for i, n in enumerate(names)}, 'grabSteps': GRAB_STEPS, 'shakeN': SHAKE_N}, open(OUT + '.json', 'w'))
print(len(frames), 'frames', atlas.size, os.path.getsize(OUT + '.jpg'), 'bytes')
