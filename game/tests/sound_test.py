# b49 sound gate (headless Chrome): a key press unlocks audio; every effect rendered and not silent; this globe's song
# loads and plays (time advances); pause stops the song and resume restarts it; M toggles music. From game/, server on 8765.
import sys, json, time
from playwright.sync_api import sync_playwright
ok, fail = 0, 0
def check(name, cond, detail=''):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print(f'FAIL {name} {detail}')
# b66b: Easter has its own song now (owner 2026-12-14); the title song is no longer anyone's fallback in play
SONGS = {'village': 'sleigh_sleigh_overdrive.mp3', 'easter': 'hop_hop_redline.mp3', 'valentine': 'candy_heart_drift.mp3', 'lny': 'gemini_music.mp3'}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    for track, song in SONGS.items():
        pg = b.new_page(viewport={'width': 960, 'height': 540}); errors = []
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.goto(f'http://127.0.0.1:8765/race.html?track={track}&tier=lock&hints=0'); pg.wait_for_function('window.__race', timeout=120000)
        pg.keyboard.press('ArrowUp'); pg.wait_for_function('window.__race.sound().ready', timeout=60000)
        pg.wait_for_function('window.__race.sound().time > 1.0', timeout=60000)
        s = pg.evaluate('window.__race.sound()')
        check(f'{track}: song is {song}', s['song'] == song, s['song'])
        check(f'{track}: song playing', s['playing'] and s['time'] > 1.0, json.dumps(s)[:200])
        if track == 'village':
            silent = [n for n, v in s['peaks'].items() if v < 0.02]
            # b75f (owner 2026-12-15 10:05 "i dont want engine sound"): the engine is gone; the 13 effects are named, so a
            # missing or extra one fails
            # b81 (owner 2026-12-20 00:46 picks S6 wind sound): the pass-by swoosh is the 14th effect; the wind is a loop, not an effect
            want = {'beep', 'go', 'eyes', 'hand', 'tilt', 'gate', 'surf', 'hop', 'land', 'bump', 'fall', 'shake', 'finish', 'swoosh'}
            # b103: the village's train adds its whistle and wheels
            want |= {'whistle', 'chug'}
            check('16 effects rendered (no engine), none silent', set(s['peaks']) == want and not silent, str(s['peaks']))
            check('b81 wind loop built', s.get('wind') is not None, str(s.get('wind')))
            # b55: every Kid voice line decoded, none silent, and he speaks during the race. b67: the number comes from
            # RACE_CALLS (every line but the other seven globes' start lines: 71 in b67), not a fixed count
            want = pg.evaluate("import('./race_config.js').then((m) => Object.entries(m.RACE_CALLS).filter(([k]) => !k.startsWith('start_') || k === 'start_village').reduce((n, [, l]) => n + l.length, 0))")
            check(f'{want} Kid voice lines decoded, none silent', s['voices'] == want and want >= 70 and s['voicePeakMin'] > 0.05, f"{s['voices']} lines, quietest peak {s['voicePeakMin']}")
            pg.wait_for_function('window.__race.sound().voiceCount > 0', timeout=120000); check('the Kid speaks in the race', pg.evaluate('window.__race.sound().voiceCount') > 0, str(pg.evaluate('window.__race.sound().voiceCount')))
            pg.keyboard.press('KeyP'); time.sleep(0.5); s2 = pg.evaluate('window.__race.sound()')
            check('pause stops the song', not s2['playing'] and s2['ctx'] == 'suspended', json.dumps(s2)[:160])
            pg.keyboard.press('KeyP'); time.sleep(0.8); s3 = pg.evaluate('window.__race.sound()')
            check('resume plays again', s3['playing'] and s3['ctx'] == 'running', json.dumps(s3)[:160])
            pg.keyboard.press('KeyM'); s4 = pg.evaluate('window.__race.sound()'); pg.keyboard.press('KeyM'); s5 = pg.evaluate('window.__race.sound()')
            check('M toggles music', s4['musicOn'] is False and s5['musicOn'] is True, f"{s4['musicOn']} {s5['musicOn']}")
        check(f'{track}: no page errors', not errors, ' | '.join(errors[:2]))
        pg.close()
    b.close()
print(f'sound: {"PASS" if not fail else "FAIL"} ({ok} of {ok + fail})')
sys.exit(1 if fail else 0)
