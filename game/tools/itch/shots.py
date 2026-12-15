# store screenshots from the exact build, served from the unzipped itch zip: desktop 1920 x 1080, default tier
# Usage: python3 -I shots.py <base url> <out dir>
import sys, os
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
R = 'race.html?hints=0&teach=0&film=0&tier=lock'
SHOTS = [
    # name, url, wait condition, settle ms
    ('1 Shelf', 'index.html?skipintro=1&norace=1', 'window.__game && window.__game.ready', 2500),
    ('2 Start line', R + '&track=village&seed=5&stopat=-1.6', '__race.state().t >= -1.7', 1200),
    ('3 The Kid tips the globe', R + '&track=village&seed=5&auto=1&fast=4&stopat=12.7', '__race.state().t >= 12.68', 1500),
    ('4 Slingshot', R + '&track=village&seed=5&auto=1&fast=4&stopat=18.35', '__race.state().t >= 18.33', 1200),
    ('5 Snow ride', R + '&track=village&seed=5&auto=1&fast=4&stopat=21.2', '__race.state().t >= 21.18', 1200),
    ('6 Valentine', R + '&track=valentine&seed=5&auto=1&fast=4&stopat=9', '__race.state().t >= 8.98', 1200),
    ('7 Lunar New Year', R + '&track=lny&seed=5&auto=1&fast=4&stopat=9', '__race.state().t >= 8.98', 1200),
    ('8 Halloween', R + '&track=halloween&seed=5&auto=1&fast=4&stopat=9', '__race.state().t >= 8.98', 1200),
]
only = sys.argv[3].split(',') if len(sys.argv) > 3 else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for name, url, cond, settle in SHOTS:
        if only and name.split(' ')[0] not in only: continue
        pg = b.new_page(viewport={'width': 1920, 'height': 1080}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE + url); pg.wait_for_function('window.__race && window.__race.state ? (' + cond + ') : (window.__game && window.__game.ready)', timeout=900000, polling=300); pg.wait_for_timeout(settle)
        pg.screenshot(path=f'{OUT}/{name}.png'); print(name, 'errors', errs[:1], flush=True); pg.close()
    b.close()
