# itch cover 630 x 500: the race shot inside a drawn snow globe, two smaller themed globes beside it, the title above
# Usage: python3 -I make_cover.py <cover frame png> <screenshots dir> <out png>
import sys, io, math, random
import cairocffi as cairo
from PIL import Image, ImageFilter, ImageEnhance
FRAME, SHOTS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
W, H = 630, 500
# main globe: dome centre, radius; base top, bottom, half widths (top, bottom)
DOME = (315, 268, 168)
BASE = (402, 486, 150, 172)
# side globes: centre x, centre y, radius, screenshot, crop centre (x, y) and crop size in the 1920 x 1080 shot
SIDES = [(84, 382, 62, '8 Halloween.png', (1140, 760), 640),
         (546, 382, 62, '6 Valentine.png', (1150, 760), 640)]
# main frame crop in the 1000 x 1000 cover frame (left, top, size)
CROP = (0, 0, 1000)
# colours: lacquer base, gold trim, title gold, glass rim
RED, RED_D, GOLD, RIM = (0.66, 0.13, 0.17), (0.38, 0.05, 0.08), (1.0, 0.82, 0.25), (0.85, 0.94, 1.0)
TITLE_FONT = 'Inter Display'
# side globe brightness lift, so they read at thumbnail size
SIDE_LIFT = 1.3

def surf(img):
    b = io.BytesIO(); img.convert('RGBA').save(b, 'PNG'); b.seek(0)
    return cairo.ImageSurface.create_from_png(b)

def globe(cx, cy, r, img, base_top, base_bot, top_hw, bot_hw, label=None):
    # picture inside the dome
    ctx.save(); ctx.arc(cx, cy, r, 0, 2 * math.pi); ctx.clip()
    s = surf(img.resize((2 * r, 2 * r), Image.LANCZOS)); ctx.set_source_surface(s, cx - r, cy - r); ctx.paint()
    # glass: darker edge, soft top-left sheen
    g = cairo.RadialGradient(cx, cy, r * 0.62, cx, cy, r); g.add_color_stop_rgba(0, 0, 0, 0, 0); g.add_color_stop_rgba(1, 0.05, 0.1, 0.2, 0.45)
    ctx.set_source(g); ctx.paint()
    g = cairo.RadialGradient(cx - r * 0.45, cy - r * 0.5, 0, cx - r * 0.45, cy - r * 0.5, r * 0.7); g.add_color_stop_rgba(0, 1, 1, 1, 0.28); g.add_color_stop_rgba(1, 1, 1, 1, 0)
    ctx.set_source(g); ctx.paint()
    # snow
    rnd = random.Random(int(cx))
    for _ in range(int(r * 0.5)):
        a, d = rnd.uniform(0, 2 * math.pi), r * math.sqrt(rnd.random()); ctx.arc(cx + d * math.cos(a), cy + d * math.sin(a), rnd.uniform(0.8, 2.2) * r / 168 + 0.6, 0, 2 * math.pi)
        ctx.set_source_rgba(1, 1, 1, rnd.uniform(0.55, 0.95)); ctx.fill()
    ctx.restore()
    # rim and highlight arcs
    ctx.set_line_width(max(2, r * 0.025)); ctx.set_source_rgba(*RIM, 0.85); ctx.arc(cx, cy, r, 0, 2 * math.pi); ctx.stroke()
    ctx.set_line_cap(cairo.LINE_CAP_ROUND); ctx.set_line_width(r * 0.05); ctx.set_source_rgba(1, 1, 1, 0.75)
    ctx.arc(cx, cy, r * 0.88, math.radians(200), math.radians(245)); ctx.stroke()
    ctx.set_line_width(r * 0.03); ctx.set_source_rgba(1, 1, 1, 0.5); ctx.arc(cx, cy, r * 0.88, math.radians(252), math.radians(262)); ctx.stroke()
    # lacquer base with gold bands
    ctx.move_to(cx - top_hw, base_top); ctx.line_to(cx + top_hw, base_top); ctx.line_to(cx + bot_hw, base_bot); ctx.line_to(cx - bot_hw, base_bot); ctx.close_path()
    g = cairo.LinearGradient(cx - bot_hw, 0, cx + bot_hw, 0)
    for st, c in ((0, RED_D), (0.3, RED), (0.55, (0.8, 0.22, 0.25)), (1, RED_D)): g.add_color_stop_rgb(st, *c)
    ctx.set_source(g); ctx.fill_preserve(); ctx.set_source_rgba(0, 0, 0, 0.5); ctx.set_line_width(1.5); ctx.stroke()
    h = base_bot - base_top
    for f, w in ((0.0, 0.11), (0.86, 0.08)):
        y0, y1 = base_top + h * f, base_top + h * (f + w); k0, k1 = f, f + w
        ctx.move_to(cx - (top_hw + (bot_hw - top_hw) * k0), y0); ctx.line_to(cx + (top_hw + (bot_hw - top_hw) * k0), y0)
        ctx.line_to(cx + (top_hw + (bot_hw - top_hw) * k1), y1); ctx.line_to(cx - (top_hw + (bot_hw - top_hw) * k1), y1); ctx.close_path()
        ctx.set_source_rgb(*GOLD); ctx.fill()
    if label:
        ctx.select_font_face(TITLE_FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); ctx.set_font_size(label[1])
        e = ctx.text_extents(label[0]); ctx.move_to(cx - e[4] / 2, base_top + h * 0.56 + e[3] / 2)
        ctx.set_source_rgb(*GOLD); ctx.show_text(label[0])

def text(s, size, y, fill, cx=W / 2, outline=7):
    ctx.select_font_face(TITLE_FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); ctx.set_font_size(size)
    e = ctx.text_extents(s); x = cx - e[4] / 2
    ctx.move_to(x, y); ctx.text_path(s); ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.set_source_rgba(0.22, 0.03, 0.06, 1); ctx.set_line_width(outline); ctx.stroke_preserve(); ctx.set_source_rgb(*fill); ctx.fill()
    return e

out = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); ctx = cairo.Context(out)
# background: the shelf shot, blurred and darkened, so the globes sit on the Kid's shelf
bg = Image.open(f'{SHOTS}/1 Shelf.png').convert('RGB').resize((W * 2, int(W * 2 * 1080 / 1920))).crop((W // 2, 40, W // 2 + W, 40 + H))
bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(10))).enhance(0.55)
ctx.set_source_surface(surf(bg), 0, 0); ctx.paint()
g = cairo.RadialGradient(W / 2, H * 0.55, 120, W / 2, H * 0.55, 460); g.add_color_stop_rgba(0, 0, 0, 0, 0); g.add_color_stop_rgba(1, 0, 0, 0, 0.55); ctx.set_source(g); ctx.paint()
# shelf board under the globes
ctx.rectangle(0, 452, W, 48); ctx.set_source_rgb(0.33, 0.19, 0.1); ctx.fill(); ctx.rectangle(0, 452, W, 4); ctx.set_source_rgb(0.55, 0.34, 0.18); ctx.fill()
fr = Image.open(FRAME).convert('RGB'); x, y, s = CROP; main = fr.crop((x, y, x + s, y + s))
for cx, cy, r, f, (mx, my), ms in SIDES:
    im = Image.open(f'{SHOTS}/{f}').convert('RGB').crop((mx - ms // 2, my - ms // 2, mx + ms // 2, my + ms // 2))
    im = ImageEnhance.Brightness(im).enhance(SIDE_LIFT)
    globe(cx, cy, r, im, cy + r * 0.78, 466, r * 0.88, r * 1.0)
cx, cy, r = DOME; globe(cx, cy, r, main, BASE[0], BASE[1], BASE[2], BASE[3], label=('8 FESTIVE GLOBES · 1 VERY EXCITED KID', 15))
# title: one line, 'GP' in gold, centred together
ctx.select_font_face(TITLE_FONT, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); ctx.set_font_size(58)
w1, w2 = ctx.text_extents('GLOBE SHAKERS ')[4], ctx.text_extents('GP')[4]
x0 = (W - w1 - w2) / 2
text('GLOBE SHAKERS ', 58, 72, (1, 1, 1), cx=x0 + w1 / 2, outline=9)
text('GP', 58, 72, GOLD, cx=x0 + w1 + w2 / 2, outline=9)
out.write_to_png(OUT); print('wrote', OUT)
