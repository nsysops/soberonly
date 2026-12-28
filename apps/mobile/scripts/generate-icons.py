#!/usr/bin/env python3
"""Generate crisp 1024x1024 PNG icon assets matching soberonly-mobile-app-mockup.html."""

import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")
ICONS = os.path.join(ASSETS, "icons")
os.makedirs(ICONS, exist_ok=True)

SIZE = 1024
SS = 2
S = SIZE * SS

PAPER = (247, 245, 240, 255)      # #F7F5F0
WHITE = (255, 255, 255, 255)      # #FFFFFF
SOFT = (239, 236, 229, 255)       # #EFECE5
INK = (18, 19, 24, 255)           # #121318
SUN = (255, 90, 44, 255)          # #FF5A2C
SUN_DARK = (226, 70, 27, 255)     # #E2461B
SUN_SOFT = (255, 236, 229, 255)   # #FFECE5
SKY = (47, 91, 234, 255)          # #2F5BEA
SKY_SOFT = (233, 239, 255, 255)   # #E9EFFF


def finalize(img: Image.Image, path: str, mode: str = "RGB") -> None:
    out = img.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    if mode == "RGB" and out.mode == "RGBA":
        bg = Image.new("RGB", (SIZE, SIZE), (18, 19, 24))
        bg.paste(out, mask=out.split()[3])
        out = bg
    out.save(path, "PNG")


def draw_mark(draw: ImageDraw.ImageDraw, cx: float, cy: float, scale: float, sun_color=SUN, path_color=WHITE) -> None:
    def pt(x: float, y: float):
        return (cx + (x - 51.0) * scale, cy + (y - 51.0) * scale)

    rays = [
        ((56, 5), (56, 17)),
        ((31, 14), (38, 23)),
        ((16, 31), (26, 36)),
        ((81, 14), (74, 23)),
        ((95, 31), (85, 36)),
    ]
    sw = max(2, int(round(9 * scale)))
    r_cap = sw / 2.0
    for (x1, y1), (x2, y2) in rays:
        p1 = pt(x1, y1)
        p2 = pt(x2, y2)
        draw.line([p1, p2], fill=sun_color, width=sw)
        for px, py in (p1, p2):
            draw.ellipse([px - r_cap, py - r_cap, px + r_cap, py + r_cap], fill=sun_color)

    sun_box = [
        cx + (32 - 51) * scale,
        cy + (25 - 51) * scale,
        cx + (80 - 51) * scale,
        cy + (73 - 51) * scale,
    ]
    draw.pieslice(sun_box, start=180, end=360, fill=sun_color)

    def quad(p0, p1, p2, steps=18):
        pts = []
        for i in range(steps + 1):
            t = i / steps
            x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
            y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
            pts.append(pt(x, y))
        return pts

    def cubic(p0, p1, p2, p3, steps=20):
        pts = []
        for i in range(steps + 1):
            t = i / steps
            mt = 1 - t
            x = mt ** 3 * p0[0] + 3 * mt ** 2 * t * p1[0] + 3 * mt * t ** 2 * p2[0] + t ** 3 * p3[0]
            y = mt ** 3 * p0[1] + 3 * mt ** 2 * t * p1[1] + 3 * mt * t ** 2 * p2[1] + t ** 3 * p3[1]
            pts.append(pt(x, y))
        return pts

    poly = []
    poly.extend(quad((99, 55), (66, 48), (31, 55)))
    poly.extend(cubic((31, 55), (13, 59), (4, 67), (12, 70))[1:])
    poly.extend(cubic((12, 70), (22, 74), (68, 72), (64, 77))[1:])
    poly.extend(quad((64, 77), (53, 81), (1, 91))[1:])
    poly.append(pt(26, 101))
    poly.extend(cubic((26, 101), (53, 93), (92, 84), (92, 73))[1:])
    poly.extend(cubic((92, 73), (93, 62), (50, 65), (35, 63))[1:])
    poly.extend(quad((35, 63), (31, 61), (91, 57))[1:])
    draw.polygon(poly, fill=path_color)


def stroke_line(draw: ImageDraw.ImageDraw, pts, width: int, color):
    r = width / 2.0
    for i in range(len(pts) - 1):
        draw.line([pts[i], pts[i + 1]], fill=color, width=width)
    for px, py in pts:
        draw.ellipse([px - r, py - r, px + r, py + r], fill=color)


def make_classic_sun():
    img = Image.new("RGBA", (S, S), INK)
    d = ImageDraw.Draw(img)
    draw_mark(d, S / 2, S / 2 + 12, scale=12.6, sun_color=SUN, path_color=WHITE)
    finalize(img, os.path.join(ICONS, "classic-sun.png"), "RGB")
    finalize(img, os.path.join(ASSETS, "icon.png"), "RGB")


def make_adaptive_and_splash():
    adaptive = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(adaptive)
    draw_mark(d, S / 2, S / 2 + 10, scale=10.6, sun_color=SUN, path_color=INK)
    finalize(adaptive, os.path.join(ASSETS, "adaptive-icon.png"), "RGBA")

    splash = Image.new("RGBA", (S, S), PAPER)
    d2 = ImageDraw.Draw(splash)
    draw_mark(d2, S / 2, S / 2 + 10, scale=8.8, sun_color=SUN, path_color=INK)
    finalize(splash, os.path.join(ASSETS, "splash-icon.png"), "RGBA")


def make_quiet_path():
    # Matches mockup iconSvgById('quiet'): #EFECE5 bg, #121318 arc + circle
    img = Image.new("RGBA", (S, S), SOFT)
    d = ImageDraw.Draw(img)
    sw = 92
    # Circle at (12, 9) r=3 mapped to 24x24 viewport
    unit = S * 0.56 / 24.0
    ox = (S - 24.0 * unit) / 2.0
    oy = (S - 24.0 * unit) / 2.0
    cx = ox + 12 * unit
    cy = oy + 9 * unit
    cr = 3 * unit
    d.ellipse([cx - cr - sw / 2, cy - cr - sw / 2, cx + cr + sw / 2, cy + cr + sw / 2], outline=INK, width=sw)
    # Curve M4 17c4-6 12-6 16 0
    pts = []
    for i in range(40):
        t = i / 39.0
        mt = 1 - t
        x = mt ** 3 * 4 + 3 * mt ** 2 * t * 8 + 3 * mt * t ** 2 * 16 + t ** 3 * 20
        y = mt ** 3 * 17 + 3 * mt ** 2 * t * 11 + 3 * mt * t ** 2 * 11 + t ** 3 * 17
        pts.append((ox + x * unit, oy + y * unit))
    stroke_line(d, pts, sw, INK)
    finalize(img, os.path.join(ICONS, "quiet-path.png"), "RGB")


def make_calendar_mark():
    # Matches mockup iconSvgById('calendar'): #E9EFFF bg, #2F5BEA calendar outline
    img = Image.new("RGBA", (S, S), SKY_SOFT)
    d = ImageDraw.Draw(img)
    sw = 88
    unit = S * 0.54 / 24.0
    ox = (S - 24.0 * unit) / 2.0
    oy = (S - 24.0 * unit) / 2.0
    d.rounded_rectangle(
        [ox + 3 * unit, oy + 5 * unit, ox + 21 * unit, oy + 21 * unit],
        radius=3 * unit,
        outline=SKY,
        width=sw,
    )
    stroke_line(d, [(ox + 8 * unit, oy + 3 * unit), (ox + 8 * unit, oy + 7 * unit)], sw, SKY)
    stroke_line(d, [(ox + 16 * unit, oy + 3 * unit), (ox + 16 * unit, oy + 7 * unit)], sw, SKY)
    stroke_line(d, [(ox + 3 * unit, oy + 10 * unit), (ox + 21 * unit, oy + 10 * unit)], sw, SKY)
    finalize(img, os.path.join(ICONS, "calendar-mark.png"), "RGB")


def make_warm_horizon():
    # Matches mockup iconSvgById('horizon'): #FFECE5 bg, #E2461B minimal sun & horizon
    img = Image.new("RGBA", (S, S), SUN_SOFT)
    d = ImageDraw.Draw(img)
    sw = 88
    unit = S * 0.56 / 24.0
    ox = (S - 24.0 * unit) / 2.0
    oy = (S - 24.0 * unit) / 2.0
    cx = ox + 12 * unit
    cy = oy + 14 * unit
    cr = 5 * unit
    d.ellipse([cx - cr - sw / 2, cy - cr - sw / 2, cx + cr + sw / 2, cy + cr + sw / 2], outline=SUN_DARK, width=sw)
    stroke_line(d, [(ox + 3 * unit, oy + 19 * unit), (ox + 21 * unit, oy + 19 * unit)], sw, SUN_DARK)
    stroke_line(d, [(ox + 12 * unit, oy + 4 * unit), (ox + 12 * unit, oy + 7 * unit)], sw, SUN_DARK)
    finalize(img, os.path.join(ICONS, "warm-horizon.png"), "RGB")


def main():
    make_classic_sun()
    make_adaptive_and_splash()
    make_quiet_path()
    make_calendar_mark()
    make_warm_horizon()
    print("Generated mockup-matched SoberOnly icon assets successfully.")


if __name__ == "__main__":
    main()
