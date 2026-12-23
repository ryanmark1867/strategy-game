"""Draws the app icon (a flame on a hex) and writes every size the web app and Android app need.
Run from the game folder: python tools/make-icons.py"""
import math
from PIL import Image, ImageDraw

BG, HEX, RIM, GOLD, CORE = (31, 39, 49), (176, 52, 28), (240, 201, 106), (246, 170, 52), (255, 236, 170)

def hexagon(cx, cy, r):
    return [(cx + r * math.cos(math.radians(60 * i - 30)), cy + r * math.sin(math.radians(60 * i - 30))) for i in range(6)]

def flame(cx, cy, w, h):
    # a teardrop pointing up with a slight lick to one side
    pts = []
    for i in range(200):
        t = 2 * math.pi * i / 200
        x = w * math.sin(t) * math.sin(t / 2) ** 1.2
        y = -h * math.cos(t)
        x += 0.12 * w * math.sin(3 * t) * (1 - math.cos(t)) / 2 * (y < 0)
        pts.append((cx + x, cy + y))
    return pts

def mark(size, scale=1.0, background=True):
    """The artwork at size x size. scale shrinks it toward the centre (Android adaptive icons need a safe margin)."""
    S = size * 4  # draw large, then downsample for smooth edges
    im = Image.new('RGBA', (S, S), BG + (255,) if background else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c, r = S / 2, S * 0.40 * scale
    d.polygon(hexagon(c, c, r), fill=RIM)
    d.polygon(hexagon(c, c, r - S * 0.035 * scale), fill=HEX)
    d.polygon(flame(c, c + r * 0.10, r * 0.55, r * 0.62), fill=GOLD)
    d.polygon(flame(c, c + r * 0.28, r * 0.30, r * 0.38), fill=CORE)
    return im.resize((size, size), Image.LANCZOS)

# web app (manifest and browser tab)
for n in (192, 512):
    mark(n).save(f'icons/icon-{n}.png')
mark(512, scale=0.78).save('icons/icon-maskable-512.png')
mark(180).convert('RGB').save('icons/apple-touch-icon.png')
mark(64).save('icons/favicon.png')
# Android app sources for @capacitor/assets
mark(1024).save('app/assets/icon-only.png')
mark(1024, scale=0.62, background=False).save('app/assets/icon-foreground.png')
Image.new('RGBA', (1024, 1024), BG + (255,)).save('app/assets/icon-background.png')
for name in ('splash.png', 'splash-dark.png'):
    sp = Image.new('RGBA', (2732, 2732), BG + (255,))
    sp.alpha_composite(mark(700, background=False), (1016, 1016))
    sp.save('app/assets/' + name)
print('icons written')
