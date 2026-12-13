"""Draws the 32x32 roof plaques that tell shops, inns, halls and smithies apart.
Run from the repo root: python3 scripts/make_icons.py  ->  public/assets/icon_<name>.png"""
from PIL import Image, ImageDraw

BG, EDGE = (84, 56, 32), (240, 214, 160)
ICONS = {}


def icon(fn):
    ICONS[fn.__name__] = fn
    return fn


@icon
def bed(d):
    d.rectangle((2, 5, 3, 12), fill=(120, 80, 40)); d.rectangle((3, 8, 13, 11), fill=(240, 240, 235))
    d.rectangle((7, 8, 13, 11), fill=(200, 60, 60)); d.rectangle((3, 7, 6, 8), fill=(255, 255, 255)); d.rectangle((12, 11, 13, 13), fill=(120, 80, 40))


@icon
def basket(d):
    d.arc((4, 3, 12, 11), 180, 360, fill=(190, 140, 70)); d.polygon([(3, 8), (13, 8), (11, 13), (5, 13)], fill=(190, 140, 70))
    d.line((4, 10, 12, 10), fill=(130, 90, 40)); d.ellipse((5, 6, 7, 8), fill=(220, 60, 60)); d.ellipse((9, 6, 11, 8), fill=(240, 200, 60))


@icon
def book(d):
    d.rectangle((3, 3, 12, 12), fill=(190, 50, 50)); d.rectangle((3, 3, 4, 12), fill=(120, 30, 30))
    d.line((6, 6, 11, 6), fill=(250, 235, 200)); d.line((6, 8, 11, 8), fill=(250, 235, 200)); d.line((6, 10, 9, 10), fill=(250, 235, 200))


@icon
def coin(d):
    d.ellipse((3, 3, 12, 12), fill=(250, 200, 40), outline=(190, 140, 20)); d.rectangle((7, 5, 8, 10), fill=(190, 140, 20))


@icon
def flag(d):
    d.rectangle((4, 2, 4, 13), fill=(150, 110, 60)); d.polygon([(5, 3), (13, 3), (10, 6), (13, 9), (5, 9)], fill=(60, 110, 220))


@icon
def apple(d):
    d.ellipse((3, 5, 12, 13), fill=(215, 50, 50)); d.rectangle((7, 3, 8, 5), fill=(120, 80, 40)); d.polygon([(9, 3), (12, 3), (10, 5)], fill=(70, 170, 70))


@icon
def anvil(d):
    d.rectangle((3, 5, 12, 7), fill=(170, 170, 180)); d.polygon([(0, 5), (3, 5), (3, 7)], fill=(170, 170, 180))
    d.rectangle((6, 8, 9, 10), fill=(120, 120, 130)); d.rectangle((4, 11, 11, 13), fill=(90, 90, 100))


@icon
def drop(d):
    d.polygon([(7, 2), (11, 8), (3, 8)], fill=(70, 160, 240)); d.ellipse((3, 6, 11, 13), fill=(70, 160, 240)); d.ellipse((5, 8, 6, 9), fill=(200, 230, 255))


@icon
def sun(d):
    for a, b in [(7, 1), (7, 13), (1, 7), (13, 7), (3, 3), (11, 11), (3, 11), (11, 3)]:
        d.rectangle((a, b, a + 1, b + 1), fill=(255, 220, 90))
    d.ellipse((4, 4, 11, 11), fill=(255, 200, 40))


@icon
def lantern(d):
    d.rectangle((6, 2, 9, 3), fill=(60, 60, 70)); d.rectangle((5, 4, 10, 11), fill=(250, 210, 80), outline=(60, 60, 70))
    d.line((7, 4, 7, 11), fill=(190, 150, 40)); d.rectangle((6, 12, 9, 13), fill=(60, 60, 70))


@icon
def wheat(d):
    d.line((8, 5, 8, 14), fill=(170, 130, 50))
    for y in (4, 7, 10):
        d.rectangle((5, y, 6, y + 1), fill=(235, 195, 70)); d.rectangle((9, y, 10, y + 1), fill=(235, 195, 70))
    d.rectangle((7, 2, 8, 4), fill=(235, 195, 70))


@icon
def brick(d):
    for x, y, w in [(2, 3, 6), (9, 3, 5), (2, 7, 3), (6, 7, 6), (2, 11, 6), (9, 11, 5)]:
        d.rectangle((x, y, x + w - 1, y + 2), fill=(190, 190, 195), outline=(120, 120, 130))


@icon
def pickaxe(d):
    d.line((4, 13, 11, 5), fill=(140, 95, 50), width=2); d.arc((2, 1, 14, 11), 200, 340, fill=(180, 180, 190), width=2)


@icon
def mug(d):
    d.rectangle((4, 5, 10, 12), fill=(230, 160, 50), outline=(160, 100, 20)); d.rectangle((4, 3, 10, 5), fill=(255, 250, 235))
    d.arc((9, 6, 13, 11), 270, 90, fill=(160, 100, 20), width=1)


for name, fn in ICONS.items():
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((0, 0, 15, 15), radius=3, fill=BG, outline=EDGE)
    fn(d)
    img.resize((32, 32), Image.NEAREST).save(f"public/assets/icon_{name}.png")
print("icons:", ", ".join(ICONS))
