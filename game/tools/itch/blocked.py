# shipped build, one asset blocked at a time: the race must still load and run (no blank screen, no page errors)
from playwright.sync_api import sync_playwright
B = 'http://127.0.0.1:8767/race.html?cup=village,ice,lny&n=0&driver=santa&vehicle=sleigh&hints=0&teach=0&film=0&tier=lock'
BLOCK = ['assets/music/sleigh_sleigh_overdrive.mp3', 'assets/voice/start_village_1.mp3', 'assets/tex/room.jpg', 'assets/video/cutscene_phone.mp4']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'])
    n = 0
    for f in BLOCK:
        ctx = b.new_context(viewport={'width': 800, 'height': 305}, has_touch=True, is_mobile=True); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/' + f, lambda r: r.abort())
        pg.goto(B)
        try: pg.wait_for_function('window.__race && __race.state().phase === "race" && __race.state().t > 3', timeout=300000, polling=500); ok_run = True
        except Exception: ok_run = False
        drawn = pg.evaluate("(() => { const c = document.querySelector('canvas'); return !!c && c.width > 0; })()")
        ok = ok_run and drawn and not errs; n += ok
        print(('PASS ' if ok else 'FAIL ') + f'{f} blocked: race runs, canvas drawn, no page errors' + ('' if ok else f' run {ok_run} drawn {drawn} errors {errs[:1]}'), flush=True); ctx.close()
    b.close()
print(f'blocked assets: {"PASS" if n == len(BLOCK) else "FAIL"} ({n} of {len(BLOCK)})')
