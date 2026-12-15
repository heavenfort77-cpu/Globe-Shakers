# b75: cut the filmed shots (tools/film_cutscene.py) into the loading-screen cutscene: BOOST, then GRIP (the Kid tips
# the globe, the kart winds up), then SLINGSHOT; a caption per move in the HUD's words, font and colours; H.264 MP4,
# no sound, 30 fps. Two sizes: desktop (master) and phone (dialled down).
# Usage: python3 -I tools/cutscene_encode.py <filmed dir> <out dir> [--sample]
import sys, os, subprocess, json
import numpy as np, cv2, cairocffi as cairo

SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
# cut list: shot, first and last frame kept (30 fps), caption section
# b75d: whole shots (their lengths are set in film_cutscene.py); None = to the last frame filmed
CUTS = [('boost', 0, None, 'boost'), ('tip', 0, None, 'grip'), ('grip', 0, None, 'grip'), ('sling', 0, None, 'sling')]
CUTS = [(sh, a, b if b is not None else len([f for f in os.listdir(f'{SRC}/{sh}') if f.endswith('.jpg')]) - 1, sec) for sh, a, b, sec in CUTS]
# captions: word in the HUD colour of that move (BOOST bar #7fe0ff, GRIP fill #ffd23f, let-go green #7dff8a), and the
# line from the race's own first-race prompts (race_config.js TEACH)
CAP = {
    'boost': ('BOOST', '#7fe0ff', 'A short burst of speed from the blue bar'),
    'grip': ('GRIP', '#ffd23f', 'The Kid tips the globe: hold to wind up'),
    'sling': ('SLINGSHOT!', '#7dff8a', 'Let go facing downhill: your fastest boost'),
}
FADE = 6  # frames a caption takes to come in
# b75d (owner 2026-12-15 09:04 "the video was not insert smooth. it was jarring"): shots crossfade over XF frames instead of
# cutting, and the loop seam too (the end blends into the start, so the loop never jumps)
XF = 9
SIZES = [('cutscene_desktop', 960, 540, 26), ('cutscene_phone', 640, 360, 28)]

def rgb(h): return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))

def caption(img, sec, k):
    h, w = img.shape[:2]; s = w / 960
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h); c = cairo.Context(surf)
    a = min(1, (k + 1) / FADE); word, col, line = CAP[sec]
    c.select_font_face('Inter', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    c.set_font_size(44 * s); ew = c.text_extents(word)[4]; c.set_font_size(20 * s); lw = c.text_extents(line)[4]
    bw, bh, x, y = max(ew, lw) + 36 * s, 92 * s, 24 * s, h - 24 * s - 92 * s
    r = 14 * s; c.new_sub_path()
    c.arc(x + bw - r, y + r, r, -1.5708, 0); c.arc(x + bw - r, y + bh - r, r, 0, 1.5708); c.arc(x + r, y + bh - r, r, 1.5708, 3.1416); c.arc(x + r, y + r, r, 3.1416, 4.7124)
    c.close_path(); c.set_source_rgba(0.08, 0.05, 0.04, 0.62 * a); c.fill()
    c.set_font_size(44 * s); c.move_to(x + 18 * s, y + 48 * s); c.set_source_rgba(*rgb(col), a); c.show_text(word)
    c.set_font_size(20 * s); c.move_to(x + 18 * s, y + 78 * s); c.set_source_rgba(1, 1, 1, 0.95 * a); c.show_text(line)
    ov = np.frombuffer(surf.get_data(), np.uint8).reshape(h, surf.get_stride() // 4, 4)[:, :w]
    al = ov[:, :, 3:4].astype(np.uint16)
    # cairo is premultiplied BGRA: out = ov + img x (1 - alpha)
    return (ov[:, :, :3].astype(np.uint16) + (img.astype(np.uint16) * (255 - al) + 127) // 255).clip(0, 255).astype(np.uint8)

frames = []
for shot, a, b, sec in CUTS:
    for i in range(a, b + 1): frames.append((f'{SRC}/{shot}/f{i:05d}.jpg', sec))
# shot index per frame, so the crossfades go where one shot meets the next
shot_of = [i for i, (shot, a, b, sec) in enumerate(CUTS) for _ in range(a, b + 1)]
for name, W, H, crf in SIZES:
    d = f'{OUT}/{name}_frames'; os.makedirs(d, exist_ok=True)
    # pictures first, blended without captions (b75d: blended captions made a double image); captions go on after
    cap = [cv2.resize(cv2.imread(path), (W, H), interpolation=cv2.INTER_AREA) for path, sec in frames]
    secs = [sec for path, sec in frames]
    # each shot's last XF frames blend into the next shot's first XF frames (those are used up in the blend); the last
    # shot blends into the first, and the film starts XF frames in, so frame N-1 flows into frame 0
    starts = [shot_of.index(i) for i in range(len(CUTS))]; ends = starts[1:] + [len(cap)]
    seq = []
    for i in range(len(CUTS)):
        a, b = starts[i] + XF, ends[i] - XF
        seq += [(cap[x], secs[x]) for x in range(a, b)]
        na = starts[(i + 1) % len(CUTS)]
        for j in range(XF):
            w = (j + 1) / (XF + 1)
            # the caption changes at the blend's midpoint
            seq.append((cv2.addWeighted(cap[b + j], 1 - w, cap[na + j], w, 0), secs[b + j] if w < 0.5 else secs[na + j]))
    prev, k = seq[-1][1], FADE
    for n, (img, sec) in enumerate(seq):
        k = k + 1 if sec == prev else 0; prev = sec
        cv2.imwrite(f'{d}/{n:05d}.png', caption(img, sec, k))
    mp4 = f'{OUT}/{name}.mp4'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', f'{d}/%05d.png', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', str(crf),
                    '-pix_fmt', 'yuv420p', '-profile:v', 'main', '-movflags', '+faststart', '-an', mp4], check=True)
    print(name, W, H, len(seq), 'frames', f'{len(seq) / 30:.1f} s', os.path.getsize(mp4), 'bytes')
json.dump({'cuts': CUTS, 'frames': len(frames)}, open(f'{OUT}/cutscene.json', 'w'))
