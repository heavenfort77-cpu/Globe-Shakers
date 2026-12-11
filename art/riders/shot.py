"""Render rider views headless (software GPU: stills and counts only, never fps).
python3 -I shot.py <outdir> name,w,h,query [name,w,h,query ...]   e.g. q34,960,960,view=q34l"""
import sys, subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8124', '--bind', '127.0.0.1', '-d', ROOT], stdout=-3, stderr=-3); time.sleep(.8)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'])
        for a in sys.argv[2:]:
            n, w, h, q = a.split(',', 3); pg = b.new_page(viewport={'width': int(w), 'height': int(h)})
            pg.on('console', lambda m: print('LOG', m.text[:300]) if m.type == 'error' else 0); pg.on('pageerror', lambda e: print('ERR', str(e)[:300]))
            pg.goto('http://127.0.0.1:8124/art/riders/index.html?' + q); pg.wait_for_function("document.title=='done'", timeout=120000)
            print(n, pg.evaluate('JSON.stringify(window.__info)')); pg.screenshot(path=f'{out}/{n}.png', timeout=120000); pg.close()
finally: srv.kill()
