# b110: every set-piece's own sounds are rendered and none is silent, on the globe that uses them (sound_test.py names the village's).
# Usage: python3 -I tests/piece_sound_test.py (server on 8765)
import sys
from playwright.sync_api import sync_playwright
WANT = {'lny': ['huff', 'roar'], 'nye': ['whizz', 'bang'], 'halloween': ['wooo', 'boo'], 'ice': ['scrape'], 'workshop': ['tick', 'clunk'], 'valentine': ['squelch'], 'easter': ['rumble', 'crack']}
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    for g, names in WANT.items():
        pg = b.new_page(viewport={'width': 320, 'height': 180}); pg.goto(f'http://127.0.0.1:8765/race.html?track={g}&tier=lock&hints=0&film=0', timeout=120000); pg.wait_for_function('window.__race', timeout=300000)
        pg.keyboard.press('ArrowUp'); pg.wait_for_function('window.__race.sound().ready', timeout=300000); k = pg.evaluate('window.__race.sound().peaks'); ok = all(0.02 < k.get(n, 0) <= 1.0 for n in names); bad += not ok
        print(('PASS ' if ok else 'FAIL ') + f'{g}: ' + ', '.join(f'{n} {k.get(n, 0):.2f}' for n in names), flush=True); pg.close()
    b.close()
print(f"piece sounds: {'FAIL' if bad else 'PASS'} ({len(WANT) - bad} of {len(WANT)})"); sys.exit(1 if bad else 0)
