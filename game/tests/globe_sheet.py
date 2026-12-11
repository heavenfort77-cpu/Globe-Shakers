import sys
from playwright.sync_api import sync_playwright
from PIL import Image
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
out = sys.argv[1]
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto('http://127.0.0.1:8765/index.html?speed=8&tier=medium'); pg.wait_for_function('window.__game && window.__game.ready', timeout=60000)
    tiles = []
    for i in range(8):
        pg.wait_for_function(f"window.__game.focus === {i} && Math.abs(window.__game.screenOf('globe', {i}).x / innerWidth - 0.5) < 0.005 && JSON.stringify(window.__game.shownGlobes()) === '[{i}]'", timeout=30000)
        pg.wait_for_timeout(1200); pg.screenshot(path='/tmp/g.png'); tiles.append(Image.open('/tmp/g.png').crop((440, 220, 840, 470)).copy())
        pg.keyboard.press('ArrowRight')
    b.close()
W, H = 400, 250; sheet = Image.new('RGB', (W * 4, H * 2))
for i, t in enumerate(tiles): sheet.paste(t, ((i % 4) * W, (i // 4) * H))
sheet.save(out)
