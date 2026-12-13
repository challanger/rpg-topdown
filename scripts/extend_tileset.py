"""
Extends public/assets/tileset.png with the extra tiles the overworld needs
(fence, dirt path, forest floor) and draws the sign sprite. Idempotent: it
always rebuilds from the first 7 original tiles (grass, wall, floor, rock,
water, bridge, sand), so running it twice gives the same file.

Tile GIDs (firstgid=1): 1 grass, 2 wall, 3 floor, 4 rock, 5 water, 6 bridge,
7 sand, 8 fence (horizontal run), 9 path, 10 forest floor, 11 fence (vertical run), 12 fence junction.
"""
from PIL import Image, ImageDraw
import random

T = 32
A = "public/assets/"
src = Image.open(A + "tileset.png").convert("RGBA")
base = src.crop((0, 0, 7 * T, T))
sheet = Image.new("RGBA", (12 * T, T), (0, 0, 0, 0))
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
