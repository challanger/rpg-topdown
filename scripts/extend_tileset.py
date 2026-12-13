"""
Extends public/assets/tileset.png with the extra tiles the overworld needs
(fence, dirt path, forest floor) and draws the sign sprite. Idempotent: it
always rebuilds from the first 7 original tiles (grass, wall, floor, rock,
water, bridge, sand), so running it twice gives the same file.

Tile GIDs (firstgid=1): 1 grass, 2 wall, 3 floor, 4 rock, 5 water, 6 bridge,
7 sand, 8 fence (horizontal run), 9 path, 10 forest floor, 11 fence (vertical run), 12 fence junction, 13-17 roofs (red, blue, green,
gray, tan), 18-21 walls (plaster window/plain, adobe window/plain), 22 crop field.
"""
from PIL import Image, ImageDraw
import random

T = 32
A = "public/assets/"
src = Image.open(A + "tileset.png").convert("RGBA")
base = src.crop((0, 0, 7 * T, T))
sheet = Image.new("RGBA", (22 * T, T), (0, 0, 0, 0))
sheet.paste(base, (0, 0))
rng = random.Random(7)

# 8: horizontal fence run — transparent background so grass shows through;
# two continuous rails and one post per tile, centered, so a row of these
# reads as a regular fence (a post every 32px).
d = ImageDraw.Draw(sheet)
RAIL, RAIL_DK, POST, POST_DK, CAP = (176, 128, 78, 255), (120, 82, 46, 255), (140, 98, 58, 255), (88, 58, 32, 255), (196, 150, 98, 255)


def draw_h(ox):
    for y0 in (11, 20):
        d.rectangle([ox, y0, ox + 31, y0 + 3], fill=RAIL)
        d.line([ox, y0 + 3, ox + 31, y0 + 3], fill=RAIL_DK)
        d.line([ox, y0, ox + 31, y0], fill=CAP)
    d.rectangle([ox + 13, 6, ox + 18, 29], fill=POST, outline=POST_DK)
    d.rectangle([ox + 13, 6, ox + 18, 8], fill=CAP)


def draw_v(ox):
    # A vertical run seen from the front/above: one continuous beam with a
    # slightly wider cap block every tile where the posts are.
    d.rectangle([ox + 12, 0, ox + 19, 31], fill=RAIL, outline=RAIL_DK)
    d.line([ox + 13, 0, ox + 13, 31], fill=CAP)
    d.rectangle([ox + 9, 12, ox + 22, 19], fill=POST, outline=POST_DK)
    d.rectangle([ox + 9, 12, ox + 22, 13], fill=CAP)


draw_h(7 * T)

# 9: dirt path
ox = 8 * T
d.rectangle([ox, 0, ox + 31, 31], fill=(190, 156, 108, 255))
for _ in range(26):
    x, y = rng.randrange(32), rng.randrange(32)
    d.point((ox + x, y), fill=rng.choice([(168, 136, 92, 255), (206, 176, 128, 255)]))

# 10: forest floor (darker grass with leaf litter)
ox = 9 * T
d.rectangle([ox, 0, ox + 31, 31], fill=(62, 118, 58, 255))
for _ in range(30):
    x, y = rng.randrange(31), rng.randrange(31)
    d.point((ox + x, y), fill=rng.choice([(48, 98, 46, 255), (80, 136, 70, 255), (110, 92, 52, 255)]))
draw_v(10 * T)  # 11: vertical fence run
draw_h(11 * T)  # 12: junction where a horizontal and vertical run meet
draw_v(11 * T)

# 13-17: roofs (red, blue, green, gray, tan) — shingle rows with offset ticks
for i, (base, dark, light) in enumerate([
    ((176, 70, 58), (128, 46, 38), (204, 98, 82)),
    ((64, 104, 168), (44, 72, 124), (96, 140, 200)),
    ((78, 134, 78), (52, 94, 54), (112, 166, 104)),
    ((112, 116, 128), (78, 82, 94), (148, 152, 164)),
    ((196, 148, 96), (148, 104, 62), (224, 182, 132)),
]):
    ox = (12 + i) * T
    d.rectangle([ox, 0, ox + 31, 31], fill=base + (255,))
    for row in range(4):
        y0 = row * 8
        d.line([ox, y0 + 7, ox + 31, y0 + 7], fill=dark + (255,))
        d.line([ox, y0, ox + 31, y0], fill=light + (255,))
        for x in range((row % 2) * 8 + 4, 32, 16):
            d.line([ox + x, y0 + 1, ox + x, y0 + 6], fill=dark + (255,))

# 18-21: walls — plaster (cream) and adobe, each as a window tile and a plain tile
for i, (base, shade, trim) in enumerate([
    ((236, 226, 198), (206, 194, 160), (120, 84, 50)),
    ((236, 226, 198), (206, 194, 160), (120, 84, 50)),
    ((214, 170, 118), (186, 140, 90), (120, 84, 50)),
    ((214, 170, 118), (186, 140, 90), (120, 84, 50)),
]):
    ox = (17 + i) * T
    d.rectangle([ox, 0, ox + 31, 31], fill=base + (255,))
    d.rectangle([ox, 28, ox + 31, 31], fill=shade + (255,))
    d.rectangle([ox, 0, ox + 31, 2], fill=trim + (255,))
    d.rectangle([ox, 0, ox + 2, 31], fill=trim + (255,))
    d.rectangle([ox + 29, 0, ox + 31, 31], fill=trim + (255,))
    if i % 2 == 0:  # window
        d.rectangle([ox + 8, 7, ox + 23, 22], fill=(96, 150, 196, 255), outline=trim + (255,), width=2)
        d.line([ox + 15, 7, ox + 15, 22], fill=trim + (255,))
        d.line([ox + 8, 14, ox + 23, 14], fill=trim + (255,))
        d.line([ox + 10, 9, ox + 13, 9], fill=(190, 224, 244, 255))

# 22: crop field (tilled soil with green rows)
ox = 21 * T
d.rectangle([ox, 0, ox + 31, 31], fill=(124, 88, 56, 255))
for y0 in (4, 13, 22):
    d.line([ox, y0 + 3, ox + 31, y0 + 3], fill=(92, 62, 38, 255))
    for x in range(3, 32, 6):
        d.ellipse([ox + x - 2, y0 - 2, ox + x + 2, y0 + 2], fill=(86, 160, 70, 255))
sheet.save(A + "tileset.png")

# Sign sprite: wooden board on a post (32x32, transparent).
sign = Image.new("RGBA", (T, T), (0, 0, 0, 0))
s = ImageDraw.Draw(sign)
s.rectangle([14, 16, 17, 30], fill=(110, 76, 40, 255))
s.rectangle([4, 4, 27, 18], fill=(196, 150, 98, 255), outline=(88, 58, 32, 255))
for y in (8, 12):
    s.line([8, y, 23, y], fill=(120, 82, 46, 255))
sign.save(A + "sign.png")
print("tileset.png ->", sheet.size, "; sign.png written")


# ---- Prop sprites (solid furniture / decor), sizes match their Tiled object sizes ----
def prop(name, w, h, fn):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fn(ImageDraw.Draw(im), w, h)
    im.save(A + name + ".png")


WOOD, WOOD_DK, WOOD_LT = (176, 128, 78, 255), (110, 76, 42, 255), (206, 160, 104, 255)


def counter(g, w, h):
    g.rectangle([0, 6, w - 1, h - 1], fill=WOOD, outline=WOOD_DK)
    g.rectangle([0, 0, w - 1, 9], fill=WOOD_LT, outline=WOOD_DK)
    for x in range(8, w - 4, 24):
        g.line([x, 14, x, h - 3], fill=WOOD_DK)


def shelf(g, w, h):
    g.rectangle([0, 0, w - 1, h - 1], fill=WOOD, outline=WOOD_DK)
    g.line([1, h // 2, w - 2, h // 2], fill=WOOD_DK)
    cols = [(196, 70, 58, 255), (70, 120, 190, 255), (230, 190, 70, 255), (96, 160, 86, 255)]
    for row, y0 in enumerate((3, h // 2 + 2)):
        for i, x in enumerate(range(5, w - 8, 12)):
            g.rectangle([x, y0, x + 7, y0 + 10], fill=cols[(i + row) % 4], outline=WOOD_DK)


def crate(g, w, h):
    g.rectangle([1, 1, w - 2, h - 2], fill=WOOD, outline=WOOD_DK, width=2)
    g.line([2, 2, w - 3, h - 3], fill=WOOD_DK)
    g.line([w - 3, 2, 2, h - 3], fill=WOOD_DK)


def barrel(g, w, h):
    g.ellipse([2, 1, w - 3, h - 2], fill=(150, 104, 62, 255), outline=WOOD_DK, width=2)
    for y in (h // 3, 2 * h // 3):
        g.line([4, y, w - 5, y], fill=WOOD_DK, width=2)


def anvil(g, w, h):
    g.rectangle([4, 4, w - 5, 14], fill=(86, 90, 100, 255), outline=(40, 42, 50, 255))
    g.polygon([(0, 8), (6, 4), (6, 14)], fill=(86, 90, 100, 255), outline=(40, 42, 50, 255))
    g.rectangle([10, 14, w - 11, h - 8], fill=(70, 74, 84, 255), outline=(40, 42, 50, 255))
    g.rectangle([5, h - 8, w - 6, h - 2], fill=(60, 64, 74, 255), outline=(40, 42, 50, 255))


def stall(g, w, h):
    g.rectangle([2, 22, 5, h - 1], fill=WOOD_DK)
    g.rectangle([w - 6, 22, w - 3, h - 1], fill=WOOD_DK)
    for i, x in enumerate(range(0, w, 8)):
        g.rectangle([x, 0, x + 7, 20], fill=(196, 70, 58, 255) if i % 2 == 0 else (240, 232, 214, 255), outline=(120, 60, 50, 255))
    g.rectangle([2, 30, w - 3, h - 1], fill=WOOD, outline=WOOD_DK)
    for i, x in enumerate(range(8, w - 8, 14)):
        g.ellipse([x, 24, x + 9, 33], fill=[(220, 70, 60, 255), (240, 190, 60, 255), (110, 170, 70, 255)][i % 3], outline=(60, 40, 30, 255))


def well(g, w, h):
    g.ellipse([2, 14, w - 3, h - 2], fill=(130, 134, 144, 255), outline=(70, 72, 82, 255), width=2)
    g.ellipse([9, 20, w - 10, h - 10], fill=(40, 88, 145, 255), outline=(70, 72, 82, 255))
    g.rectangle([5, 2, 8, 24], fill=WOOD_DK)
    g.rectangle([w - 9, 2, w - 6, 24], fill=WOOD_DK)
    g.rectangle([3, 0, w - 4, 6], fill=(176, 70, 58, 255), outline=(110, 40, 34, 255))


def longtable(g, w, h):
    g.rectangle([0, 4, w - 1, h - 1], fill=WOOD, outline=WOOD_DK)
    g.rectangle([0, 0, w - 1, 8], fill=WOOD_LT, outline=WOOD_DK)


prop("counter", 96, 32, counter)
prop("shelf", 96, 32, shelf)
prop("crate", 32, 32, crate)
prop("barrel", 28, 32, barrel)
prop("anvil", 32, 32, anvil)
prop("stall", 64, 48, stall)
prop("well", 48, 48, well)
prop("longtable", 128, 36, longtable)
print("props written")
