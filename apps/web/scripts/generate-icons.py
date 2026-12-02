#!/usr/bin/env python3
"""Rasterize the HISAB360 mark (same geometry as hisab360-mark.svg) to PNGs."""
from PIL import Image, ImageDraw

S = 4  # supersample
NAVY_TOP = (29, 63, 112)     # #1d3f70
NAVY_BOT = (11, 19, 33)      # #0b1321
EMERALD = (16, 185, 129)     # #10b981
EMERALD_L = (52, 211, 153)   # #34d399
WHITE = (255, 255, 255)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def draw_mark(size, full_bleed=False, glyph_scale=1.0):
    """Draw the mark on a size x size canvas (coordinates in 512-space, scaled)."""
    px = size * S
    img = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    k = px / 512.0

    def X(v):
        return v * k

    # background: vertical-ish gradient navy rounded square (or full bleed)
    bg = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bg)
    for y in range(px):
        bd.line([(0, y), (px, y)], fill=lerp(NAVY_TOP, NAVY_BOT, y / px) + (255,))
    if full_bleed:
        img.paste(bg, (0, 0))
    else:
        mask = Image.new("L", (px, px), 0)
        md = ImageDraw.Draw(mask)
        md.rounded_rectangle([X(16), X(16), X(496), X(496)], radius=X(112), fill=255)
        img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)

    # center glyph with optional scale (for maskable safe zone)
    cx, cy = 256.0, 262.0

    def P(x, y):
        return (cx + (x - cx) * glyph_scale, cy + (y - cy) * glyph_scale)

    def Pt(p):
        return P(*p)

    # 360 arc: PIL angles: 0 = 3 o'clock, increasing clockwise (y down).
    # SVG arc goes from (128,340) over the top to (388,348): PIL start=150 end=390(=30)
    r = 148 * glyph_scale
    box = [X(cx - r), X(cy - r), X(cx + r), X(cy + r)]
    d.arc(box, start=150, end=390, fill=EMERALD + (255,), width=int(X(30 * glyph_scale)))
    # round caps
    import math
    for ang in (150, 30):
        ex = cx + r * math.cos(math.radians(ang))
        ey = cy + r * math.sin(math.radians(ang))
        cr = 15 * glyph_scale
        d.ellipse([X(ex - cr), X(ey - cr), X(ex + cr), X(ey + cr)], fill=EMERALD + (255,))
    # end dot
    _dx, _dy = Pt((388, 348))
    ex, ey = X(_dx), X(_dy)
    cr = X(24 * glyph_scale)
    d.ellipse([ex - cr, ey - cr, ex + cr, ey + cr], fill=EMERALD_L + (255,))

    # ledger bars
    bars = [
        (178, 288, 220, 358, (255, 255, 255, 217)),
        (235, 248, 277, 358, WHITE + (255,)),
        (292, 198, 334, 358, EMERALD_L + (255,)),
    ]
    for x0, y0, x1, y1, col in bars:
        a = Pt((x0, y0)); b = Pt((x1, y1))
        d.rounded_rectangle([X(a[0]), X(a[1]), X(b[0]), X(b[1])],
                            radius=X(13 * glyph_scale), fill=col)
    # baseline
    a = Pt((162, 382)); b = Pt((350, 382))
    d.line([X(a[0]), X(a[1]), X(b[0]), X(b[1])], fill=WHITE + (255,),
           width=int(X(17 * glyph_scale)))
    # round baseline caps
    for p in (a, b):
        cr = X(8.5 * glyph_scale)
        d.ellipse([X(p[0]) - cr, X(p[1]) - cr, X(p[0]) + cr, X(p[1]) + cr],
                  fill=WHITE + (255,))

    return img.resize((size, size), Image.LANCZOS)


import os
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icons")
draw_mark(512).save(f"{out}/icon-512.png")
draw_mark(192).save(f"{out}/icon-192.png")
# maskable: full-bleed background, glyph inside the safe zone
draw_mark(512, full_bleed=True, glyph_scale=0.78).save(f"{out}/icon-maskable-512.png")
# apple touch: full-bleed (iOS applies its own rounding)
draw_mark(180, full_bleed=True).save(f"{out}/apple-touch-icon.png")
print("done")
