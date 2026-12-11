import sys
from playwright.sync_api import sync_playwright
from PIL import Image
# Close still of one globe at 1920 x 1080 from the choosing view (method step 3 in the handoff).
# Usage (from game/, server on 8765): python3 -I tests/close_still.py <globe index 0-7> <out.png> [crop x0,y0,x1,y1 for a zoom at 2x]
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
gi, out = int(sys.argv[1]), sys.argv[2]
with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS); pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    pg.goto('http://127.0.0.1:8765/index.html?speed=8&tier=medium'); pg.wait_for_function('window.__game && window.__game.ready', timeout=90000)
    for _ in range(gi): pg.keyboard.press('ArrowRight')
    pg.wait_for_function(f"window.__game.focus === {gi} && Math.abs(window.__game.screenOf('globe', {gi}).x / innerWidth - 0.5) < 0.005 && JSON.stringify(window.__game.shownGlobes()) === '[{gi}]'", timeout=60000)
    pg.wait_for_timeout(1500); pg.screenshot(path=out)
    b.close()
if len(sys.argv) > 3:
    x0, y0, x1, y1 = (int(v) for v in sys.argv[3].split(','))
    im = Image.open(out).crop((x0, y0, x1, y1)); im.resize((im.width * 2, im.height * 2), Image.NEAREST).save(out.replace('.png', '_zoom.png'))
