"""
Extends public/assets/tileset.png with the extra tiles the overworld needs
(fence, dirt path, forest floor) and draws the sign sprite. Idempotent: it
always rebuilds from the first 7 original tiles (grass, wall, floor, rock,
water, bridge, sand), so running it twice gives the same file.

Tile GIDs (firstgid=1): 1 grass, 2 wall, 3 floor, 4 rock, 5 water, 6 bridge,
7 sand, 8 fence, 9 path, 10 forest floor.
"""
from PIL import Image, ImageDraw
import random

T = 32
A = "public/assets/"
src = Image.open(A + "tileset.png").convert("RGBA")
base = src.crop((0, 0, 7 * T, T))
sheet = Image.new("RGBA", (10 * T, T), (0, 0, 0, 0))
sheet.paste(base, (0, 0))
rng = random.Random(7)

# 8: fence — transparent background so grass shows through; two rails + posts.
d = ImageDraw.Draw(sheet)
ox = 7 * T
for y0 in (9, 19):
    d.rectangle([ox, y0, ox + 31, y0 + 3], fill=(176, 128, 78, 255))
    d.line([ox, y0 + 3, ox + 31, y0 + 3], fill=(120, 82, 46, 255))
for x0 in (2, 25):
    d.rectangle([ox + x0, 5, ox + x0 + 4, 29], fill=(140, 98, 58, 255), outline=(88, 58, 32, 255))
    d.rectangle([ox + x0, 5, ox + x0 + 4, 7], fill=(196, 150, 98, 255))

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
