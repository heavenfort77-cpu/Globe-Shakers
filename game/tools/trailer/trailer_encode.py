# Trailer encode: slot 0 = the shelf screenshot with a slow push-in, slots 1-19 = the filmed shots, then the end card; captions
# on the first four slots in the game's lettering; one mp4 per slot (same size, rate, encoder), joined with -c copy, music added.
# Usage (from game/): python3 -I tools/trailer/trailer_encode.py <grid.json> <shots dir> <shelf.png> <end_card.png> <music.wav> <out.mp4>
import sys, os, json, subprocess
# --vertical: the YouTube Short, 1080 x 1920 (owner 2026-12-16 00:27)
VERT = '--vertical' in sys.argv; A = [a for a in sys.argv[1:] if a != '--vertical']
GRID, SH, SHELF, END, MUSIC, OUT = A[0:6]
W, H = (1080, 1920) if VERT else (1920, 1080)
G = json.load(open(GRID)); P, D0, B0 = G['period'], G['drop'], G['beats'][0]
cuts = [0.0, B0 + 8 * P, B0 + 16 * P, B0 + 24 * P, D0] + [D0 + 4 * P * k for k in range(1, 17)] + [G['length']]
F = lambda t: round(t * 30)
# ---- CONFIG: captions per slot (the itch page's lines), font, colours (the wordmark's cream and red)
CAPS = {0: '8 FESTIVE SNOW GLOBES', 1: 'TINY TOY KARTS', 2: 'ONE VERY EXCITED KID', 3: 'HOLD ON TIGHT...'}
# the Short: two lines each (one line ran past both edges of the 1080-wide frame at 78 px)
CAPS_V = {0: ['8 FESTIVE', 'SNOW GLOBES'], 1: ['TINY', 'TOY KARTS'], 2: ['ONE VERY', 'EXCITED KID'], 3: ['HOLD ON', 'TIGHT...']}
FONT = subprocess.run(['fc-match', '-f', '%{file}', 'Archivo Black'], capture_output=True, text=True).stdout
CAP = "drawtext=fontfile='{f}':text='{t}':fontsize={s}:fontcolor=0xfff3e6:borderw=8:bordercolor=0xb3122a:shadowcolor=0x000000AA:shadowx=0:shadowy=8:x=(w-text_w)/2:y={y}:alpha='min(1,t/0.25)'"
def caption(k):
    if k not in CAPS: return ''
    if VERT: return ''.join(',' + CAP.format(f=FONT, t=line, s=100, y=f'h*0.70+{i * 118}') for i, line in enumerate(CAPS_V[k]))
    return ',' + CAP.format(f=FONT, t=CAPS[k], s=96, y='h*0.74')
ENC = ['-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30']
tmp = os.path.join(os.path.dirname(OUT), 'parts'); os.makedirs(tmp, exist_ok=True); parts = []
def run(args, dst):
    t = dst[:-4] + '.tmp.mp4'; subprocess.run(['ffmpeg', '-v', 'error', '-y'] + args + [t], check=True); os.replace(t, dst); parts.append(dst)
for k in range(len(cuts) - 1):
    n = F(cuts[k + 1]) - F(cuts[k]); dst = f'{tmp}/p{k:02d}.mp4'; cap = caption(k)
    if k == 0:
        # the shelf still: a slow push-in from 100% to 108% over the slot
        pre = 'scale=-2:3840,crop=2160:3840' if VERT else 'scale=3840:2160'
        vf = f"{pre},zoompan=z='1+0.08*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps=30,trim=end_frame={n}{cap},format=yuv420p"
        run(['-i', SHELF, '-vf', vf, '-frames:v', str(n)] + ENC, dst)
    elif k == len(cuts) - 2:
        vf = f"format=yuv420p,loop=-1:1,trim=end_frame={n},fade=in:st=0:d=0.25:color=white"
        run(['-framerate', '30', '-i', END, '-vf', vf, '-frames:v', str(n)] + ENC, dst)
    else:
        d = f'{SH}/s{k:02d}'; have = len(os.listdir(d)); assert have == n, (k, have, n)
        run(['-framerate', '30', '-i', f'{d}/f%04d.jpg', '-vf', 'format=yuv420p' + cap, '-frames:v', str(n)] + ENC, dst)
lst = f'{tmp}/list.txt'; open(lst, 'w').write(''.join(f"file '{os.path.abspath(p)}'\n" for p in parts))
v = f'{tmp}/video.mp4'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', v], check=True)
t = OUT[:-4] + '.tmp.mp4'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', v, '-i', MUSIC, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', t], check=True); os.replace(t, OUT)
print('frames per slot', [F(cuts[k + 1]) - F(cuts[k]) for k in range(len(cuts) - 1)], 'total', F(cuts[-1]))
