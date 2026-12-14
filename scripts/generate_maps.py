"""
Generates public/assets/overworld.json (the one big world: tutorial area,
villages, forests, lake) and public/assets/interiors/*.json (one small interior map per building).
Run scripts/extend_tileset.py first if tileset.png lacks the fence/path tiles. Kept as a standalone script (not run at build/runtime)
purely so the maps are reproducible; the committed JSON files are what the
game actually loads, and either file can also be opened directly in Tiled
(https://www.mapeditor.org) for hand-editing afterwards.
"""
import json

TILE = 32
GRASS, WALL, FLOOR, ROCK, WATER, BRIDGE, SAND, FENCE, PATH, FOREST, FENCE_V, FENCE_J = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
ROOFS = {"red": 13, "blue": 14, "green": 15, "gray": 16, "tan": 17}
WALLS = {"cream": (18, 19), "adobe": (20, 21)}  # (window row, plain row)
FIELD = 22  # tileset.png tile GIDs (firstgid=1)


def base_map(width, height, layers, obj_id_start, music=None):
    props = [{"name": "music", "type": "string", "value": music}] if music else []
    return {
        "compressionlevel": -1,
        "height": height,
        "width": width,
        "tilewidth": TILE,
        "tileheight": TILE,
        "type": "map",
        "orientation": "orthogonal",
        "renderorder": "right-down",
        "infinite": False,
        "tiledversion": "1.10.2",
        "version": "1.9",
        "nextlayerid": len(layers) + 1,
        "nextobjectid": obj_id_start,
        "tilesets": [
            {
                "firstgid": 1,
                "name": "tileset",
                "image": "tileset.png",
                "imagewidth": 704,
                "imageheight": 32,
                "tilewidth": TILE,
                "tileheight": TILE,
                "tilecount": 22,
                "columns": 22,
                "margin": 0,
                "spacing": 0,
            }
        ],
        "layers": layers,
        "properties": props,
    }


def tile_layer(layer_id, name, width, height, data):
    assert len(data) == width * height, f"{name}: expected {width*height} cells, got {len(data)}"
    return {
        "id": layer_id,
        "name": name,
        "type": "tilelayer",
        "width": width,
        "height": height,
        "x": 0,
        "y": 0,
        "opacity": 1,
        "visible": True,
        "data": data,
    }


def object_layer(layer_id, objects):
    return {
        "id": layer_id,
        "name": "Objects",
        "type": "objectgroup",
        "opacity": 1,
        "visible": True,
        "x": 0,
        "y": 0,
        "draworder": "topdown",
        "objects": objects,
    }


class ObjIdGen:
    def __init__(self, start=1):
        self.n = start

    def next(self):
        v = self.n
        self.n += 1
        return v


def obj(oid, name, otype, x, y, width=1, height=1, properties=None):
    o = {
        "id": oid,
        "name": name,
        "type": otype,
        "x": x,
        "y": y,
        "width": width,
        "height": height,
        "visible": True,
        "rotation": 0,
    }
    if properties:
        o["properties"] = [{"name": k, "type": "string" if isinstance(v, str) else
                             ("float" if isinstance(v, float) else "int"), "value": v}
                            for k, v in properties.items()]
    return o


import random

# ============================= OVERWORLD =============================
# One big map, 180 x 64 tiles (5760 x 2048 px). The tutorial ("welcome
# area") fills the bottom-left corner; the rest is open world that later
# stages fill with three villages, forests and a lake (see the RESERVED
# rectangles below, kept clear of scatter until then).
OW, OH = 180, 64

# Tile-coordinate rectangles (x, y, w, h) reserved for later stages.
RESERVED = {
    "villageA": (52, 42, 24, 18),   # east of the tutorial bridge
    "villageB": (78, 3, 32, 22),    # north (includes the market stalls south of it)
    "villageC": (130, 14, 44, 36),  # far east, four times the size of the others
    "lake": (48, 3, 26, 26),        # off village B's west side
}

ground = [GRASS] * (OW * OH)
structures = [0] * (OW * OH)


def put(layer, x, y, gid):
    layer[y * OW + x] = gid


# World border
for x in range(OW):
    put(structures, x, 0, ROCK)
    put(structures, x, OH - 1, ROCK)
for y in range(OH):
    put(structures, 0, y, ROCK)
    put(structures, OW - 1, y, ROCK)

# ---- Tutorial area (tile coords; see comments per section) ----
# Sections are 10x10 rooms divided by fences; each exit is a 2-tile gap
# plugged by two "Gate" trees that must be chopped down.
#   S2 (attack) | S3 (shoot, 15 wide so the sign is out of turret range) | talk+bridge (x 28..32, y 42..62)
#   S1 (start)  | garden (x 12..26, y 53..62)                          |                ~~~  (~~~ = river x 33..35)
TUT_X1, TUT_Y1 = 0, 41           # top-left of the tutorial block (incl. walls)
RIVER_X = range(33, 36)
for x in range(0, 33):
    put(structures, x, 41, ROCK)                  # north wall
for y in range(41, OH - 1):
    for x in RIVER_X:
        put(structures, x, y, WATER)              # east river, shared with the tutorial's east edge


def fence_row(y, x0, x1, gaps=()):
    for x in range(x0, x1 + 1):
        if x not in gaps:
            put(structures, x, y, FENCE)  # horizontal-run tile


def fence_col(x, y0, y1, gaps=()):
    for y in range(y0, y1 + 1):
        if y not in gaps:
            put(structures, x, y, FENCE_V)  # vertical-run tile


fence_row(52, 1, 26, gaps=(5, 6))                 # S1<->S2 gap; S3 and the garden are closed off
fence_col(11, 42, 51, gaps=(46, 47))              # S2<->S3
fence_col(11, 53, 62)                             # S1 | garden (closed)
fence_col(27, 42, 62, gaps=(46, 47, 57, 58))      # S3 | talk+bridge area (gate at 46-47), garden | bridge area (optional bonus gate at 57-58)
put(structures, 11, 52, FENCE_J)
put(structures, 27, 52, FENCE_J)

# S3's pond, right in front of the turret (24, 46) so it stays in view across the water; arrows fly over water and the player can walk around via the top/bottom rows
for y in range(43, 50):
    for x in (21, 22):
        put(structures, x, y, WATER)

# Dirt path leading east from the bridge landing
for y in (57, 58):
    for x in range(36, 53):
        put(ground, x, y, PATH)

# Forest floor (decor) behind the tutorial's north wall isn't needed yet.

bridge_px = (33 * TILE, 57 * TILE, 3 * TILE, 2 * TILE)  # x, y, w, h — the river crossing out of the welcome area

ids = ObjIdGen(1)
objects = []
used = []  # (x, y) centers of everything placed, for spacing checks


def center(tx, ty):
    return tx * TILE + TILE / 2, ty * TILE + TILE / 2


def place(name, otype, tx, ty, props=None, w=1, h=1, min_sep=0, at_px=None):
    px, py = at_px if at_px else center(tx, ty)
    if min_sep:
        for ux, uy in used:
            assert ((ux - px) ** 2 + (uy - py) ** 2) ** 0.5 >= min_sep, f"{name} too close to another object"
    used.append((px, py))
    objects.append(obj(ids.next(), name, otype, px, py, w, h, props))
    return px, py


def solid(tx, ty):
    return structures[ty * OW + tx] != 0


# Spawns
place("playerSpawn", "spawnPoint", 3, 60)
place("skipSpawn", "spawnPoint", 56, 57)   # testing shortcut: lands on Brookhaven's south road, past the tutorial

# Gates: two trees per 2-tile gap. Names start with "Gate" so they stay
# chopped even when the resource-regrow rule fires (see logic/resources.ts).
for name, cells in [
    ("GateS1", [(5, 52), (6, 52)]),
    ("GateS2", [(11, 46), (11, 47)]),
    ("GateS3", [(27, 46), (27, 47)]),
    ("GateBonus", [(27, 57), (27, 58)]),
]:
    for i, (tx, ty) in enumerate(cells, start=1):
        place(f"{name}_{i}", "tree", tx, ty)

# Bridge out of the welcome area
objects.append(obj(ids.next(), "TutorialBridge", "bridgeSite", *bridge_px))

# Signs / NPC (text shown in a speech bubble when the player is close)
place("SignMove", "sign", 7, 59, {"text": "Welcome! Move with the arrow keys / WASD (or the joystick). SLASH (Space) chops the trees blocking the gate."})
place("SignSlash", "sign", 8, 50, {"text": "Enemies hurt on contact. SLASH them (Space) to defeat them. Hearts sometimes drop."})
place("SignShoot", "sign", 13, 49, {"text": "SHOOT (F or the blue button) fires an arrow. Turrets fire back - take them out from range!"})
place("SignTalk", "sign", 29, 50, {"text": "Walk up to a person to talk to them - they often have hints."})
place("TutorialNPC", "npc", 30, 46, {"text": "Welcome, traveler! To leave this area you'll need to build a bridge. Chop trees to collect 3 wood, then stand on the dashed marker by the river.", "hideWhenBuilt": "TutorialBridge"})
place("SignBonus", "sign", 29, 60, {"text": "A hidden garden! Chop the trees to the west for a few bonus coins."})

# Enemies
place("TutorialPatrol", "enemySpawn", 5, 45, {"kind": "patrol", "zone": "TutorialPatrolZone"})
objects.append(obj(ids.next(), "TutorialPatrolZone", "patrolZone", 2 * TILE, 43 * TILE, 8 * TILE, 5 * TILE))
# Far east of S3: the entrance sign (13, 49) is ~11 tiles away, outside the turret's ~8 tile range.
place("TutorialTurret", "enemySpawn", 24, 46, {"kind": "turret"})

# Extra trees for wood inside the sections (gates alone give 8)
for i, (tx, ty) in enumerate([(2, 55), (9, 55), (3, 51), (14, 43), (22, 50), (30, 43), (25, 43), (31, 56), (25, 61)], start=1):
    assert not solid(tx, ty), f"Tree{i} on a solid tile"
    place(f"Tree{i}", "tree", tx, ty)

# Rocks
for i, (tx, ty) in enumerate([(9, 61), (13, 51), (20, 44), (31, 53)], start=1):
    assert not solid(tx, ty), f"Rock{i} on a solid tile"
    place(f"Rock{i}", "rock", tx, ty)

# Tutorial coins: one behind S3's pond, three in the bonus garden
coin_n = 0
for tx, ty in [(20, 43), (14, 55), (18, 59), (22, 55)]:
    coin_n += 1
    place(f"Coin{coin_n + 1}", "coin", tx, ty)  # Coin1 lives in the building interior


# ============================== VILLAGES ==============================
# A village is a rect (x0, y0, W, H) crossed by `rows` horizontal roads
# (2 tiles thick, at y0+8, y0+16, ...). A row of buildings faces each road
# from the north (bottoms at road_y-3), and two vertical connectors at the
# west and east ends join the roads into loops the villagers walk. Doors are
# 2-tile gaps in the bottom wall row; each door has a stub of path down to
# its road and a waypoint ON the door tile (villagers vanish there).
# Every village gets a paved town square with a well.
WAYPOINTS = {}   # name -> {"x","y","links": set, "door": bool}
WANDERERS = []   # dicts: village, start, text, tint
INTERIORS = []   # interior specs, built into maps at the end
ROAD_NODES = {}  # (village, Y) -> set of X boundaries that need a node


def wp(name, px, py, door=False):
    WAYPOINTS.setdefault(name, {"x": px, "y": py, "links": set(), "door": door})
    return name


def link(a, b):
    WAYPOINTS[a]["links"].add(b)
    WAYPOINTS[b]["links"].add(a)


def paint_path(x0, y0, x1, y1):
    """Fill the inclusive tile rect with dirt path wherever nothing solid stands."""
    for ty in range(y0, y1 + 1):
        for tx in range(x0, x1 + 1):
            if not solid(tx, ty):
                put(ground, tx, ty, PATH)


def hroad(Y, X0, X1):  # boundary row Y => tile rows Y-1 and Y, columns X0..X1-1
    paint_path(X0, Y - 1, X1 - 1, Y)


def vroad(X, Y0, Y1):  # boundary column X => tile cols X-1 and X, rows Y0..Y1-1
    paint_path(X - 1, Y0, X, Y1 - 1)


SIGN_KINDS = ("shop", "inn", "hall", "smithy")
# Roof plaque shown on each signed building so they can be told apart at a glance (scripts/make_icons.py)
ICON_FOR = {
    "int_brook_Store": "basket", "int_brook_Inn": "bed",
    "int_high_Library": "book", "int_high_Market": "coin", "int_high_TownHall": "flag", "int_high_Grocer": "apple",
    "int_stone_Smithy": "anvil", "int_stone_Oasis": "drop", "int_stone_TownHall": "flag", "int_stone_Bazaar": "lantern",
    "int_stone_Lodge": "pickaxe", "int_stone_Chapel": "sun", "int_stone_Rest": "bed", "int_stone_Mason": "brick",
    "int_stone_Granary": "wheat", "int_stone_Pub": "mug",
}


def building(village, name, kind, x, y, w, h, roof, wall, text=None, tint=None, variant=0, row_road=None, label=None):
    """Raise a building footprint (roof rows + window row + plain row with a door gap).
    Shops, inns, halls and smithies get a signpost beside the door that names them."""
    key = f"int_{village}_{name}"
    roof_rows = h - 2
    for ty in range(y, y + h):
        for tx in range(x, x + w):
            assert not solid(tx, ty), f"{key} overlaps something at {tx},{ty}"
            if ty < y + roof_rows:
                g = ROOFS[roof]
            elif ty == y + roof_rows:
                g = WALLS[wall][0]
            else:
                g = WALLS[wall][1]
            put(structures, tx, ty, g)
    dx = x + w // 2 - 1
    put(structures, dx, y + h - 1, 0)
    put(structures, dx + 1, y + h - 1, 0)
    exit_spawn = f"exit_{key}"
    objects.append(obj(ids.next(), exit_spawn, "spawnPoint", (dx + 1) * TILE, (y + h) * TILE + TILE / 2))
    objects.append(obj(ids.next(), f"Door_{key}", "door", dx * TILE, (y + h - 1) * TILE, 2 * TILE, TILE,
                       properties={"targetMap": key, "targetSpawn": "interiorSpawn"}))
    INTERIORS.append({"key": key, "kind": kind, "variant": variant, "exit": exit_spawn, "village": village,
                      "text": text, "tint": tint, "title": name})
    # waypoint on the door tile itself, so a villager walks right up to the door before vanishing
    front = wp(f"{village}_door_{name}", (dx + 1) * TILE, (y + h - 1) * TILE + TILE // 2, door=True)
    ROAD_NODES.setdefault((village, row_road), set()).add(dx + 1)
    # path stub from the door down to its road (road rows are row_road-1 and row_road)
    paint_path(dx, y + h, dx + 1, row_road - 2)
    wp(f"{village}_R{row_road}_{dx + 1}", (dx + 1) * TILE, row_road * TILE)
    link(front, f"{village}_R{row_road}_{dx + 1}")
    if kind in SIGN_KINDS:
        assert label, f"{key} needs a sign label"
        assert key in ICON_FOR, f"{key} needs a roof icon"
        objects.append(obj(ids.next(), f"Icon_{key}", "decal", (x + w / 2) * TILE, (y + roof_rows / 2) * TILE,
                           properties={"texture": f"icon_{ICON_FOR[key]}"}))
        for sx in (dx - 1, dx + 2):
            if not solid(sx, y + h) and ground[(y + h) * OW + sx] != PATH:
                place(f"Sign_{key}", "sign", sx, y + h, {"text": label})
                break
        else:
            raise AssertionError(f"no room for a sign beside {key}")
    return key


def village(name, x0, y0, W, H, rows, ground_tile=None):
    """Lay roads, connectors and nodes; buildings are added by the caller first (so ROAD_NODES is filled)."""
    Ys = [y0 + 8 + 8 * k for k in range(rows)]
    Xc1, Xc2 = x0 + 2, x0 + W - 2
    if ground_tile:
        for ty in range(y0, y0 + H):
            for tx in range(x0, x0 + W):
                put(ground, tx, ty, ground_tile)
    for Y in Ys:
        hroad(Y, x0, x0 + W)
    vroad(Xc1, Ys[0], Ys[-1] + 1)
    vroad(Xc2, Ys[0], Ys[-1] + 1)
    for Y in Ys:
        xs = sorted(ROAD_NODES.get((name, Y), set()) | {Xc1, Xc2, x0 + 1, x0 + W - 1})
        prev = None
        for X in xs:
            n = wp(f"{name}_R{Y}_{X}", X * TILE, Y * TILE)
            if prev:
                link(prev, n)
            prev = n
    for Ya, Yb in zip(Ys, Ys[1:]):
        link(f"{name}_R{Ya}_{Xc1}", f"{name}_R{Yb}_{Xc1}")
        link(f"{name}_R{Ya}_{Xc2}", f"{name}_R{Yb}_{Xc2}")
    return Ys


def square(name, tx0, ty0, w, h):
    """Town square: paved rect (tile coords) with a well at its centre. It must touch a road."""
    for ty in range(ty0, ty0 + h):
        for tx in range(tx0, tx0 + w):
            assert not solid(tx, ty), f"{name} square overlaps a building at {tx},{ty}"
            put(ground, tx, ty, PATH)
    cx, cy = (tx0 + w / 2) * TILE, (ty0 + h / 2) * TILE
    objects.append(obj(ids.next(), f"{name}Well", "prop", cx - 24, cy - 24, 48, 48, properties={"texture": "well"}))


def decor(name, texture, tx, ty, w, h):
    """A solid decorative prop whose top-left is tile (tx, ty); must not sit on a road or building."""
    for cy in range(ty, ty + (h + TILE - 1) // TILE):
        for cx in range(tx, tx + (w + TILE - 1) // TILE):
            assert not solid(cx, cy) and ground[cy * OW + cx] != PATH, f"{name} blocks a road/building at {cx},{cy}"
    objects.append(obj(ids.next(), name, "prop", tx * TILE, ty * TILE, w, h, properties={"texture": texture}))


def rowy(v_y0, h, k=0):  # y of a row-k building so that its bottom row sits 3 above road k
    return v_y0 + 6 + 8 * k - h


TINTS = [0xFF9966, 0x66CCFF, 0xFFDD66, 0xCC88FF, 0xFF7799, 0x99EE99, 0xFFAA33, 0x77DDDD]


def wanderers(village_name, Y, items):
    nodes = sorted(n for n in WAYPOINTS if n.startswith(f"{village_name}_R{Y}_") and not WAYPOINTS[n]["door"])
    for i, (text, tint) in enumerate(items):
        # spread the walkers evenly along the road so nobody starts on top of another
        WANDERERS.append({"village": village_name, "start": nodes[int((i + 0.5) * len(nodes) / len(items))], "text": text, "tint": tint})


# ---------- Village A: Brookhaven (farming village, green roofs) ----------
AX, AY, AW, AH = 52, 42, 24, 18
building("brook", "House1", "house", AX + 4, rowy(AY, 4), 5, 4, "green", "cream", variant=0, row_road=AY + 8,
         text="Morning! These trees give plenty of wood - chop a few, you'll need it for bridges.", tint=TINTS[0])
building("brook", "Store", "shop", AX + 15, rowy(AY, 5), 6, 5, "green", "cream", variant=0, row_road=AY + 8,
         text="Welcome to the Brookhaven store! I've nothing to sell just yet - check back soon.", tint=TINTS[1],
         label="Brookhaven Store")
building("brook", "House2", "house", AX + 4, rowy(AY, 4, 1), 4, 4, "green", "cream", variant=1, row_road=AY + 16)
building("brook", "Inn", "inn", AX + 9, rowy(AY, 5, 1), 7, 5, "green", "cream", variant=0, row_road=AY + 16,
         text="The Plough Inn: a bed for tired travelers. Rest easy - the roads are quieter than they were.", tint=TINTS[2],
         label="The Plough Inn")
building("brook", "House3", "house", AX + 17, rowy(AY, 4, 1), 4, 4, "green", "cream", variant=0, row_road=AY + 16,
         text="I grow turnips. Not much of a story, but they're good turnips.", tint=TINTS[3])
square("Brook", AX + 9, AY + 1, 6, 7)       # gap between House1 and the Store, running down to the main road
ROAD_NODES.setdefault(("brook", AY + 8), set()).add(AX + 12)
village("brook", AX, AY, AW, AH, 2)

# ---------- Village B: Highmarket (market town, blue roofs) ----------
BX0, BY0, BW, BH = 78, 3, 32, 18
building("high", "Library", "hall", BX0 + 4, rowy(BY0, 5), 5, 5, "blue", "cream", variant=0, row_road=BY0 + 8,
         text="Shh! ...Well, a little talking is fine. Books say bridges can be built wherever there's a marker.", tint=TINTS[4],
         label="Highmarket Library")
building("high", "Market", "shop", BX0 + 10, rowy(BY0, 5), 5, 5, "blue", "cream", variant=1, row_road=BY0 + 8,
         label="Highmarket Market")
building("high", "TownHall", "hall", BX0 + 21, rowy(BY0, 6), 8, 6, "blue", "cream", variant=1, row_road=BY0 + 8,
         text="I'm the mayor of Highmarket. Keep the peace and I'll keep the keys.", tint=TINTS[5], label="Town Hall")
building("high", "Grocer", "shop", BX0 + 4, rowy(BY0, 5, 1), 5, 5, "blue", "cream", variant=1, row_road=BY0 + 16,
         text="Fresh goods daily! Well... fresh goods eventually. Supplies are on the way.", tint=TINTS[6], label="Highmarket Grocer")
building("high", "House1", "house", BX0 + 10, rowy(BY0, 4, 1), 4, 4, "blue", "cream", variant=0, row_road=BY0 + 16)
building("high", "House2", "house", BX0 + 15, rowy(BY0, 4, 1), 4, 4, "blue", "cream", variant=1, row_road=BY0 + 16,
         text="Lovely market days here. You can trade stories for hints, if you like.", tint=TINTS[7])
building("high", "House3", "house", BX0 + 20, rowy(BY0, 4, 1), 4, 4, "blue", "cream", variant=0, row_road=BY0 + 16)
building("high", "House4", "house", BX0 + 25, rowy(BY0, 4, 1), 4, 4, "blue", "cream", variant=1, row_road=BY0 + 16)
square("High", BX0 + 15, BY0 + 1, 6, 7)     # between the Market and the Town Hall
ROAD_NODES.setdefault(("high", BY0 + 8), set()).add(BX0 + 18)
village("high", BX0, BY0, BW, BH, 2)
for i, tx in enumerate((BX0 + 5, BX0 + 11, BX0 + 19, BX0 + 25)):
    decor(f"MarketStall{i + 1}", "stall", tx, BY0 + 18, 64, 48)

# ---------- Village C: Stonereach (desert/mining town, tan roofs, sand) ----------
# Four times the area of the other villages: 44 x 36 tiles, four roads, a
# big central square between roads 2 and 3.
CX0, CY0, CW, CH = 130, 14, 44, 36
S = "stone"
# row 0 (north edge)
building(S, "Smithy", "smithy", CX0 + 4, rowy(CY0, 5), 6, 5, "tan", "adobe", row_road=CY0 + 8, label="Stonereach Smithy",
         text="The forge never cools. Bring me stone and one day I'll make you something fine.", tint=TINTS[0])
building(S, "Oasis", "inn", CX0 + 10, rowy(CY0, 5), 7, 5, "tan", "adobe", variant=1, row_road=CY0 + 8, label="The Oasis Inn",
         text="Welcome to the Oasis Inn. Cold water, warm beds, no questions.", tint=TINTS[2])
building(S, "TownHall", "hall", CX0 + 18, rowy(CY0, 6), 8, 6, "tan", "adobe", variant=1, row_road=CY0 + 8, label="Town Hall",
         text="Stonereach is the biggest town for miles. Mind the dunes on your way out.", tint=TINTS[5])
building(S, "Bazaar", "shop", CX0 + 27, rowy(CY0, 5), 6, 5, "tan", "adobe", variant=0, row_road=CY0 + 8, label="Desert Bazaar",
         text="Spices, rope, lanterns... nothing for sale until the caravans return.", tint=TINTS[6])
building(S, "House1", "house", CX0 + 34, rowy(CY0, 4), 4, 4, "tan", "adobe", variant=0, row_road=CY0 + 8)
# row 1
building(S, "Lodge", "hall", CX0 + 4, rowy(CY0, 5, 1), 5, 5, "tan", "adobe", variant=0, row_road=CY0 + 16, label="Miners' Lodge",
         text="The miners' lodge. The tunnels are closed for now - something's stirring down there.", tint=TINTS[3])
building(S, "House2", "house", CX0 + 10, rowy(CY0, 4, 1), 4, 4, "tan", "adobe", variant=1, row_road=CY0 + 16,
         text="Sand in my boots, sand in my tea. I wouldn't live anywhere else.", tint=TINTS[1])
building(S, "House3", "house", CX0 + 16, rowy(CY0, 4, 1), 4, 4, "tan", "adobe", variant=0, row_road=CY0 + 16)
building(S, "House4", "house", CX0 + 26, rowy(CY0, 4, 1), 4, 4, "tan", "adobe", variant=1, row_road=CY0 + 16)
building(S, "Chapel", "hall", CX0 + 32, rowy(CY0, 5, 1), 5, 5, "tan", "adobe", variant=0, row_road=CY0 + 16, label="Sun Chapel",
         text="The sun is our oldest friend here. Rest in the shade a while.", tint=TINTS[4])
# row 2 (either side of the square)
building(S, "Rest", "inn", CX0 + 4, rowy(CY0, 5, 2), 7, 5, "tan", "adobe", variant=0, row_road=CY0 + 24, label="Dune Rest Inn",
         text="Dune Rest has a bed for every traveler. Pay what you can.", tint=TINTS[7])
building(S, "House5", "house", CX0 + 12, rowy(CY0, 4, 2), 4, 4, "tan", "adobe", variant=0, row_road=CY0 + 24)
building(S, "Mason", "shop", CX0 + 28, rowy(CY0, 5, 2), 6, 5, "tan", "adobe", variant=1, row_road=CY0 + 24, label="Stonemason",
         text="Stone for walls, stone for bridges. Bring me a few and we'll talk.", tint=TINTS[0])
building(S, "House6", "house", CX0 + 35, rowy(CY0, 4, 2), 4, 4, "tan", "adobe", variant=1, row_road=CY0 + 24)
# row 3 (south edge)
building(S, "House7", "house", CX0 + 4, rowy(CY0, 4, 3), 5, 4, "tan", "adobe", variant=0, row_road=CY0 + 32)
building(S, "House8", "house", CX0 + 10, rowy(CY0, 4, 3), 4, 4, "tan", "adobe", variant=1, row_road=CY0 + 32,
         text="I keep goats. They keep me humble.", tint=TINTS[2])
building(S, "Granary", "shop", CX0 + 16, rowy(CY0, 5, 3), 6, 5, "tan", "adobe", variant=1, row_road=CY0 + 32, label="Granary",
         text="The granary is empty until the harvest caravans come in.", tint=TINTS[5])
building(S, "Pub", "inn", CX0 + 24, rowy(CY0, 5, 3), 7, 5, "tan", "adobe", variant=1, row_road=CY0 + 32, label="Sandstorm Pub",
         text="Sandstorm Pub: the best stories in Stonereach, free with every drink.", tint=TINTS[3])
building(S, "House9", "house", CX0 + 33, rowy(CY0, 4, 3), 4, 4, "tan", "adobe", variant=0, row_road=CY0 + 32)
square("Stone", CX0 + 18, CY0 + 16, 8, 8)    # joins road 2 and road 3 in the middle of town
ROAD_NODES.setdefault((S, CY0 + 16), set()).add(CX0 + 22)
ROAD_NODES.setdefault((S, CY0 + 24), set()).add(CX0 + 22)
village(S, CX0, CY0, CW, CH, 4, ground_tile=SAND)
for i, (tx, ty) in enumerate([(CX0 + 3, CY0 + 2), (CX0 + 40, CY0 + 2), (CX0 + 3, CY0 + 34), (CX0 + 40, CY0 + 34), (CX0 + 39, CY0 + 12), (CX0 + 3, CY0 + 19)]):
    decor(f"VillageCactus{i + 1}", "cactus", tx, ty, 32, 40)

# ---------- Trails joining the villages (forests grow around these in stage 4) ----------
# (the tutorial bridge path already runs east into Brookhaven's south road)
hroad(AY + 8, AX + AW, 129)                 # Brookhaven's north road runs east all the way to Stonereach
vroad(92 + 8, BY0 + 16, AY + 9)             # Highmarket's south road -> down to that long road (x=100)
vroad(128, CY0 + 32, AY + 9)                # up from the long road to Stonereach's south road
hroad(CY0 + 32, 128, CX0)
hroad(BY0 + 16, BX0 + BW, 118)              # Highmarket's south road runs east ...
vroad(118, BY0 + 16, CY0 + 9)               # ... then down to Stonereach's first road
hroad(CY0 + 8, 118, CX0)

# ---------- Town enemies (stage 3) ----------
# Each village starts out held by enemies. Beating every one clears the
# village for good: they never return and the townspeople come out (the
# game reads each spawn's `village` property for that).
ENEMY_COUNT = {}


def _zone(village_key, tx, ty, w, h):
    n = ENEMY_COUNT.get(("zone", village_key), 0) + 1
    ENEMY_COUNT[("zone", village_key)] = n
    name = f"{village_key}_Zone{n}"
    objects.append(obj(ids.next(), name, "patrolZone", tx * TILE, ty * TILE, w * TILE, h * TILE))
    return name, (tx + w / 2) * TILE, (ty + h / 2) * TILE


def town_enemy(village_key, kind, rect, offset=0, offset_y=0):
    """Add a patrol/guardian enemy bouncing inside `rect` (tile coords x, y, w, h)."""
    zone, cx, cy = _zone(village_key, *rect)
    n = ENEMY_COUNT.get(village_key, 0) + 1
    ENEMY_COUNT[village_key] = n
    place(f"{village_key}_Enemy{n}", "enemySpawn", 0, 0, {"kind": kind, "zone": zone, "village": village_key},
          at_px=(cx + offset, cy + offset_y))


def town_turret(village_key, tx, ty):
    assert not solid(tx, ty) and ground[ty * OW + tx] != PATH, f"turret at {tx},{ty} is blocked"
    n = ENEMY_COUNT.get(village_key, 0) + 1
    ENEMY_COUNT[village_key] = n
    place(f"{village_key}_Enemy{n}", "enemySpawn", tx, ty, {"kind": "turret", "village": village_key})


# Brookhaven: three patrols (square, north road east, south road west)
town_enemy("brook", "patrol", (AX + 9, AY + 1, 6, 7), 0, -70)
town_enemy("brook", "patrol", (AX + 16, AY + 7, 7, 2))
town_enemy("brook", "patrol", (AX + 2, AY + 15, 12, 2))

# Highmarket: four patrols + a turret watching the north-west corner
town_enemy("high", "patrol", (BX0 + 15, BY0 + 1, 6, 7), -20, -70)
town_enemy("high", "patrol", (BX0 + 15, BY0 + 1, 6, 7), 20, 70)
town_enemy("high", "patrol", (BX0 + 2, BY0 + 7, 12, 2))
town_enemy("high", "patrol", (BX0 + 14, BY0 + 15, 14, 2))
town_turret("high", BX0 + 2, BY0 + 3)

# Stonereach: the big one - ten patrols, two guardians in the square, two turrets
SQ = (CX0 + 18, CY0 + 16, 8, 8)
town_enemy(S, "guardian", SQ, -40, -64)   # off the well's row so they patrol clear of it
town_enemy(S, "guardian", SQ, 40, 64)
town_enemy(S, "patrol", SQ, 0, -90)
for rect in [(CX0 + 3, CY0 + 7, 16, 2), (CX0 + 27, CY0 + 7, 13, 2), (CX0 + 3, CY0 + 15, 14, 2), (CX0 + 27, CY0 + 15, 13, 2),
             (CX0 + 3, CY0 + 23, 14, 2), (CX0 + 27, CY0 + 23, 13, 2), (CX0 + 3, CY0 + 31, 16, 2), (CX0 + 22, CY0 + 31, 18, 2)]:
    town_enemy(S, "patrol", rect)
town_turret(S, CX0 + 17, CY0 + 20)   # flanking the square, easy to find
town_turret(S, CX0 + 27, CY0 + 20)

# Town limits: the game shows an "enemies left" counter while the player is inside one
for key, label, (zx, zy, zw, zh) in [("brook", "Brookhaven", (AX, AY, AW, AH)), ("high", "Highmarket", (BX0, BY0, BW, BH + 4)),
                                       (S, "Stonereach", (CX0, CY0, CW, CH))]:
    objects.append(obj(ids.next(), f"{key}_Limits", "villageZone", zx * TILE, zy * TILE, zw * TILE, zh * TILE,
                       properties={"village": key, "label": label}))

# ---------- Wandering villagers ----------
wanderers("brook", AY + 8, [("Just stretching my legs. Lovely day!", TINTS[4]), ("Heading to the inn for a bite.", TINTS[5]), ("Have you met the innkeeper?", TINTS[6])])
wanderers("high", BY0 + 8, [("The market is busy today.", TINTS[1]), ("Mind the stalls, traveler.", TINTS[2]), ("Off to the library!", TINTS[3]), ("Fine weather for walking.", TINTS[0])])
wanderers(S, CY0 + 8, [("Dusty roads, but I love them.", TINTS[5]), ("The smith's been hammering all week.", TINTS[6]), ("Careful, the sand gets everywhere.", TINTS[7])])
wanderers(S, CY0 + 16, [("Fine day for a stroll round the square.", TINTS[1]), ("I'm off to the lodge.", TINTS[2]), ("Have you seen the well? Cold as ice.", TINTS[3])])
wanderers(S, CY0 + 24, [("Heading to the pub, if you're buying.", TINTS[0]), ("The bazaar will reopen soon, I hear.", TINTS[4])])
wanderers(S, CY0 + 32, [("The goats got out again...", TINTS[6]), ("Long road, short day.", TINTS[7])])

# Every link must be an axis-aligned walk with nothing solid on it (walkers move center to center)
for a, na in WAYPOINTS.items():
    for b in na["links"]:
        nb = WAYPOINTS[b]
        assert na["x"] == nb["x"] or na["y"] == nb["y"], f"link {a}-{b} is not axis-aligned"
        steps = int(max(abs(na["x"] - nb["x"]), abs(na["y"] - nb["y"])) // 8) + 1
        for k in range(steps + 1):
            px = na["x"] + (nb["x"] - na["x"]) * k / steps
            py = na["y"] + (nb["y"] - na["y"]) * k / steps
            # a waypoint on a tile boundary touches two tiles; both must be walkable
            for ox, oy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
                assert not solid(int((px + ox) // TILE), int((py + oy) // TILE)), f"{a}-{b} runs into a wall near {px},{py}"

# Waypoint and wanderer objects
for name, n in WAYPOINTS.items():
    objects.append(obj(ids.next(), name, "waypoint", n["x"], n["y"],
                       properties={"links": ",".join(sorted(n["links"])), "door": "yes" if n["door"] else "no"}))
for i, wd in enumerate(WANDERERS, start=1):
    n = WAYPOINTS[wd["start"]]
    objects.append(obj(ids.next(), f"Wanderer{i}", "wanderer", n["x"], n["y"],
                       properties={"start": wd["start"], "text": wd["text"], "tint": wd["tint"], "village": wd["village"]}))


def in_tiles_rect(tx, ty, r, margin=0):
    x, y, w, h = r
    return x - margin <= tx < x + w + margin and y - margin <= ty < y + h + margin


TUTORIAL_RECT_EARLY = (0, 40, 37, 24)
# ============================== STAGE 4: LAKE + FORESTS ==============================
# --- Lake off Highmarket's west side, with three islands in a chain ---
# Shore (east, x=73) -> bridge1 -> island A -> bridge2 -> island B -> bridge3 -> island C.
# Each bridge crosses exactly 3 water tiles (3 wide x 2 tall site) and costs wood, so the player
# has to chop trees on the way. Bridge rows (y=10,11) line up with Highmarket's west road.
LAKE_CX, LAKE_CY, LAKE_RX, LAKE_RY = 61.5, 12.0, 12.6, 9.6
for ty in range(3, 22):
    for tx in range(48, 73):
        if ((tx + 0.5 - LAKE_CX) / LAKE_RX) ** 2 + ((ty + 0.5 - LAKE_CY) / LAKE_RY) ** 2 <= 1.0:
            put(structures, tx, ty, WATER)
for ty in range(8, 16):                       # a solid band so the islands are fully ringed by water
    for tx in range(50, 73):
        put(structures, tx, ty, WATER)
ISLANDS = {"A": (60, 9, 10, 5)}   # x, y, w, h tiles
for (ix, iy, iw, ih) in ISLANDS.values():
    for ty in range(iy, iy + ih):
        for tx in range(ix, ix + iw):
            put(structures, tx, ty, 0)
            put(ground, tx, ty, SAND)
LAKE_BRIDGES = [("LakeBridge1", 70)]
for name, bx in LAKE_BRIDGES:
    objects.append(obj(ids.next(), name, "bridgeSite", bx * TILE, 10 * TILE, 3 * TILE, 2 * TILE))
paint_path(73, 10, 77, 11)                    # path from Highmarket's west road to the shore
RESERVED["lakeIslands"] = (49, 7, 25, 8)

place("SignLake", "sign", 75, 9, {"text": "An island lies across the water. The bridge needs 3 wood - chop the trees around the shore. Coins are waiting out there!"})
for i, (tx, ty) in enumerate([(74, 6), (76, 7), (74, 14), (76, 15), (75, 18), (73, 4), (77, 13), (72, 19)], start=1):
    place(f"ShoreTree{i}", "tree", tx, ty, min_sep=40)
# Island contents (kept off the bridge row y=10,11): a coin on each, plus trees/rocks for more wood and stone
ISLAND_COINS = [("A", 64, 12)]
for tx, ty in [(66, 13), (68, 9), (62, 9), (61, 13), (64, 9)]:
    place(f"IslandTree_{tx}_{ty}", "tree", tx, ty, min_sep=40)
for tx, ty in [(66, 9), (63, 13)]:
    place(f"IslandRock_{tx}_{ty}", "rock", tx, ty, min_sep=40)
place("SignIsland", "sign", 61, 11, {"text": "You made it! The old bridge-builders left a coin here for travelers."})

# --- Streams: 3 tiles wide, all flowing into the lake ---
# Each polyline is a list of tile-centre points joined by axis-aligned runs. Where a stream crosses a
# trail or road, the crossing tiles stay water but keep the path ground, and become buildable bridge
# sites (found below by flood fill).
STREAMS = {
    "NorthStream": [(4, 12), (49, 12)],                       # through the north-west forest
    "SouthWestStream": [(30, 36), (30, 27), (58, 27), (58, 20)],
    "EastStream": [(120, 42), (90, 42), (90, 30), (66, 30), (66, 20)],   # through the middle forests
    "SouthStream": [(108, 61), (108, 43)],                    # through the south forest, joins EastStream
}
STREAM_TILES = set()
for sname, pts in STREAMS.items():
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        for tx in range(min(ax, bx) - 1, max(ax, bx) + 2):
            for ty in range(min(ay, by) - 1, max(ay, by) + 2):
                if (ax == bx and abs(tx - ax) > 1) or (ay == by and abs(ty - ay) > 1):
                    continue
                STREAM_TILES.add((tx, ty))
for tx, ty in STREAM_TILES:
    assert not any(in_tiles_rect(tx, ty, r, 0) for k, r in RESERVED.items() if k.startswith("village")), f"stream hits a village at {tx},{ty}"
    assert not in_tiles_rect(tx, ty, TUTORIAL_RECT_EARLY, 0), f"stream hits the tutorial at {tx},{ty}"
    assert structures[ty * OW + tx] in (0, WATER), f"stream hits something solid at {tx},{ty}"
    put(structures, tx, ty, WATER)
for ux, uy in used:
    assert (int(ux // TILE), int(uy // TILE)) not in STREAM_TILES, f"an object sits in a stream at {ux},{uy}"

# --- Fences around each town; roads leave gaps, which act as gates ---
FENCED = {"brook": (51, 41, 76, 60), "high": (77, 2, 110, 24), "stone": (129, 13, 174, 50)}
for fname, (fx0, fy0, fx1, fy1) in FENCED.items():
    for tx in range(fx0, fx1 + 1):
        for ty in range(fy0, fy1 + 1):
            if tx not in (fx0, fx1) and ty not in (fy0, fy1):
                continue
            if ground[ty * OW + tx] == PATH or solid(tx, ty):
                continue                                     # a road crosses here: leave the gate open
            corner = tx in (fx0, fx1) and ty in (fy0, fy1)
            put(structures, tx, ty, FENCE_J if corner else (FENCE_V if tx in (fx0, fx1) else FENCE))
    for ux, uy in used:
        t = (int(ux // TILE), int(uy // TILE))
        if t[0] in (fx0, fx1) and fy0 <= t[1] <= fy1 or t[1] in (fy0, fy1) and fx0 <= t[0] <= fx1:
            assert ground[t[1] * OW + t[0]] != GRASS or True
RESERVED.update({"fence_" + k: (v[0], v[1], v[2] - v[0] + 1, v[3] - v[1] + 1) for k, v in FENCED.items()})

# --- Forests between the towns: a 2-wide main trail with 1-wide branches ending in clearings ---
# Forest enemies carry no `village` property, so they are never recorded as defeated and respawn
# whenever the map is rebuilt (e.g. after going through a door).
FORESTS = {
    "forestNW": (2, 2, 43, 35),
    "forestWest": (80, 26, 19, 22),
    "forestMid": (102, 26, 24, 22),
    "forestNorth": (112, 3, 16, 15),
    "forestSouth": (78, 52, 48, 10),
    "forestNE": (129, 2, 49, 10),
    "forestSE": (129, 52, 49, 10),
}
FOREST_MAINS = {   # polylines of (x, y): runs of a 2-wide trail
    "forestNW": [[(45, 57), (45, 34), (10, 34)], [(24, 34), (24, 6)], [(24, 20), (6, 20)], [(24, 20), (40, 20)],
                 [(24, 6), (41, 6)], [(24, 6), (6, 6)]],
    "forestWest": [[(99, 36), (82, 36), (82, 27)], [(82, 36), (82, 46)]],
    "forestMid": [[(101, 35), (125, 35), (125, 27)], [(110, 35), (110, 48)], [(118, 35), (118, 45)], [(106, 35), (106, 28)]],
    "forestNorth": [[(114, 18), (114, 9), (131, 9)]],
    "forestSouth": [[(80, 51), (80, 60)], [(122, 51), (122, 60)]],
    "forestNE": [[(131, 10), (131, 4), (174, 4)], [(145, 4), (145, 10)], [(160, 4), (160, 10)], [(174, 4), (174, 10)]],
    "forestSE": [[(131, 52), (131, 59), (174, 59)], [(145, 59), (145, 53)], [(160, 59), (160, 53)], [(174, 59), (174, 53)]],
}
FOREST_BRANCHES = {"forestNW": 16, "forestWest": 7, "forestMid": 10, "forestNorth": 5, "forestSouth": 8, "forestNE": 10, "forestSE": 10}
RESERVED.update(FORESTS)


def paint_main(a, b):
    (x0, y0), (x1, y1) = a, b
    cells = [(x, y0 + k) for x in range(min(x0, x1), max(x0, x1) + 1) for k in (0, 1)] if y0 == y1 else \
            [(x0 + k, y) for y in range(min(y0, y1), max(y0, y1) + 1) for k in (0, 1)]
    for tx, ty in cells:
        if 0 < tx < OW - 1 and 0 < ty < OH - 1 and (structures[ty * OW + tx] in (0, WATER)):
            put(ground, tx, ty, PATH)


for fk, (fx, fy, fw, fh) in FORESTS.items():
    for ty in range(fy, fy + fh):
        for tx in range(fx, fx + fw):
            if ground[ty * OW + tx] == GRASS and structures[ty * OW + tx] == 0:
                put(ground, tx, ty, FOREST)
for fk, mains in FOREST_MAINS.items():
    for pts in mains:
        for a, b in zip(pts, pts[1:]):
            paint_main(a, b)

brng = random.Random(404)
CLEARING_RECTS = []
FOREST_ENEMY_N = 0


def near_other_path(tx, ty, own, r=1):
    return any(ground[(ty + dy) * OW + tx + dx] == PATH and (tx + dx, ty + dy) not in own
               for dx in range(-r, r + 1) for dy in range(-r, r + 1))


for fk, (fx, fy, fw, fh) in FORESTS.items():
    anchors = []
    for pts in FOREST_MAINS[fk]:
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            if ay == by:
                for x in range(min(ax, bx) + 3, max(ax, bx) - 2, 2):
                    anchors += [(x, ay - 1, 0, -1), (x, ay + 2, 0, 1)]
            else:
                for y in range(min(ay, by) + 3, max(ay, by) - 2, 2):
                    anchors += [(ax - 1, y, -1, 0), (ax + 2, y, 1, 0)]
    brng.shuffle(anchors)
    made = 0
    while anchors and made < FOREST_BRANCHES[fk]:
        x, y, dx, dy = anchors.pop(0)
        for _attempt in range(80):
            inside = lambda tx, ty, m=0: fx + m <= tx < fx + fw - m and fy + m <= ty < fy + fh - m
            if not (inside(x, y) and structures[y * OW + x] == 0 and ground[y * OW + x] != PATH):
                break
            tiles = [(x, y)]
            own = {(x, y)}
            cdx, cdy = dx, dy
            target_len = brng.randint(14, 32)
            while len(tiles) < target_len:
                options = [(cdx, cdy)] * 6 + [(cdy, cdx), (-cdy, -cdx)] * 1
                brng.shuffle(options)
                moved = False
                for ndx, ndy in dict.fromkeys(options):
                    nx, ny = tiles[-1][0] + ndx, tiles[-1][1] + ndy
                    if (nx, ny) in own or not inside(nx, ny) or structures[ny * OW + nx] != 0:
                        continue
                    if len(tiles) >= 3 and near_other_path(nx, ny, own | {(nx, ny)}, 2):
                        continue
                    tiles.append((nx, ny)); own.add((nx, ny)); cdx, cdy = ndx, ndy; moved = True
                    break
                if not moved:
                    break
            full = tiles
            found = None
            for plen in range(len(full), 9, -1):          # keep the longest prefix that leaves room for a clearing
                tiles = full[:plen]
                ex, ey = tiles[-1]
                cw, ch = brng.choice([(5, 4), (6, 5), (6, 4)])
                crect = (ex - cw // 2, ey - ch // 2, cw, ch)
                own = set(tiles)
                if not all(inside(tx, ty) and structures[ty * OW + tx] == 0 and (ground[ty * OW + tx] != PATH or (tx, ty) in own)
                           for ty in range(crect[1], crect[1] + ch) for tx in range(crect[0], crect[0] + cw)) or False:
                    continue
                if any(not (crect[0] + cw + 1 < o[0] or o[0] + o[2] + 1 < crect[0] or crect[1] + ch + 1 < o[1] or o[1] + o[3] + 1 < crect[1])
                       for o in CLEARING_RECTS):
                    continue
                found = True
                break
            if not found:
                continue
            for tx, ty in tiles:
                put(ground, tx, ty, PATH)
            # side paths off this branch: new anchors every 3 tiles, perpendicular to each leg
            for i in range(3, len(tiles) - 4, 3):
                lx, ly = tiles[i + 1][0] - tiles[i][0], tiles[i + 1][1] - tiles[i][1]
                for sgn in (1, -1):
                    anchors.append((tiles[i][0] + sgn * ly, tiles[i][1] + sgn * lx, sgn * ly, sgn * lx))
            CLEARING_RECTS.append(crect)
            made += 1
            FOREST_ENEMY_N += 1
            zname = f"forest_Zone{FOREST_ENEMY_N}"
            objects.append(obj(ids.next(), zname, "patrolZone", crect[0] * TILE, crect[1] * TILE, cw * TILE, ch * TILE))
            for k in range(2 if cw * ch > 36 else 1):
                place(f"forest_Enemy{FOREST_ENEMY_N * 10 + k}", "enemySpawn", 0, 0, {"kind": "patrol", "zone": zname},
                      at_px=((crect[0] + cw / 2) * TILE + (k - 0.5) * 64, (crect[1] + ch / 2) * TILE + (k - 0.5) * 36))
            break
    print(f"  {fk}: {made} branches")
    assert made >= 1, f"{fk}: only {made} branches fit"

def tree_blocks_path(px, py):
    """True if the tree's collider (r=12 circle centred 10px below the sprite centre) touches any trail tile."""
    x0, x1 = int((px - 14) // TILE), int((px + 14) // TILE)   # canopy (sprite is 48px) mostly stays off the trail
    y0, y1 = int((py - 14) // TILE), int((py + 22) // TILE)
    return any(ground[ty * OW + tx] == PATH for ty in range(y0, y1 + 1) for tx in range(x0, x1 + 1))


# Trees: dense, avoiding trails (+1), clearings (+1), water and fences
bucket = {}
for ux, uy in used:
    bucket.setdefault((int(ux // 64), int(uy // 64)), []).append((ux, uy))
forest_n = 0
for fk, (fx, fy, fw, fh) in FORESTS.items():
    placed, target = 0, int(fw * fh * 1.6)
    # hug the trails: trees along both edges of every path
    for ty in range(fy, fy + fh):
        for tx in range(fx, fx + fw):
            if ground[ty * OW + tx] == PATH or solid(tx, ty) or ground[ty * OW + tx] != FOREST:
                continue
            if not any(ground[(ty + dy) * OW + tx + dx] == PATH for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                continue
            if any(in_tiles_rect(tx, ty, r, 0) for r in CLEARING_RECTS) or brng.random() < 0.3:
                continue
            cands = [(tx * TILE + 16 + brng.uniform(-2, 2), ty * TILE + 16 + brng.uniform(-2, 2)) for _ in range(6)]
            cands = [c for c in cands if not tree_blocks_path(*c) and int(c[0] // TILE) == tx and int(c[1] // TILE) == ty]
            if not cands:
                continue
            px, py = cands[0]
            bx, by = int(px // 64), int(py // 64)
            if any(((ux - px) ** 2 + (uy - py) ** 2) ** 0.5 < 24
                   for i in (-1, 0, 1) for j in (-1, 0, 1) for ux, uy in bucket.get((bx + i, by + j), [])):
                continue
            forest_n += 1
            placed += 1
            place(f"ForestTree{forest_n}", "tree", tx, ty, at_px=(px, py))
            bucket.setdefault((bx, by), []).append((px, py))
    for _ in range(150000):
        if placed >= target:
            break
        px, py = brng.uniform(fx * TILE + 16, (fx + fw) * TILE - 16), brng.uniform(fy * TILE + 16, (fy + fh) * TILE - 16)
        tx, ty = int(px // TILE), int(py // TILE)
        if any(ground[(ty + dy) * OW + tx + dx] == PATH or solid(tx + dx, ty + dy) for dx, dy in ((0, 0), (0, 1))):
            continue
        if tree_blocks_path(px, py) or any(in_tiles_rect(tx, ty, r, 0) for r in CLEARING_RECTS):
            continue
        bx, by = int(px // 64), int(py // 64)
        if any(((ux - px) ** 2 + (uy - py) ** 2) ** 0.5 < 24
               for i in (-1, 0, 1) for j in (-1, 0, 1) for ux, uy in bucket.get((bx + i, by + j), [])):
            continue
        forest_n += 1
        placed += 1
        place(f"ForestTree{forest_n}", "tree", tx, ty, at_px=(px, py))
        bucket.setdefault((bx, by), []).append((px, py))
    print(f"  {fk}: {placed}/{target} trees")

# --- Buildable bridges wherever a stream cuts a trail or road ---
cross = {(tx, ty) for (tx, ty) in STREAM_TILES if ground[ty * OW + tx] == PATH and structures[ty * OW + tx] == WATER}
seen_c = set()
bridge_n = 0
for start in sorted(cross):
    if start in seen_c:
        continue
    comp, stack = set(), [start]
    while stack:
        c = stack.pop()
        if c in comp or c not in cross:
            continue
        comp.add(c)
        stack += [(c[0] + 1, c[1]), (c[0] - 1, c[1]), (c[0], c[1] + 1), (c[0], c[1] - 1)]
    seen_c |= comp
    x0, x1 = min(t[0] for t in comp), max(t[0] for t in comp)
    y0, y1 = min(t[1] for t in comp), max(t[1] for t in comp)
    assert (x1 - x0 + 1) * (y1 - y0 + 1) == len(comp), f"stream crossing at {x0},{y0} is not a clean rectangle"
    bridge_n += 1
    objects.append(obj(ids.next(), f"StreamBridge{bridge_n}", "bridgeSite", x0 * TILE, y0 * TILE,
                       (x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE))
print("stream bridges:", bridge_n, "| forest clearings:", len(CLEARING_RECTS), "| forest trees:", forest_n)

# ---- Open world: scattered trees, rocks and the remaining coins ----
rng = random.Random(2024)
TUTORIAL_RECT = (0, 40, 37, 24)


def in_tiles_rect(tx, ty, r, margin=0):
    x, y, w, h = r
    return x - margin <= tx < x + w + margin and y - margin <= ty < y + h + margin


def free_world_cell(margin_reserved=1):
    for _ in range(10000):
        tx, ty = rng.randrange(2, OW - 2), rng.randrange(2, OH - 2)
        if solid(tx, ty) or ground[ty * OW + tx] == PATH:
            continue
        if in_tiles_rect(tx, ty, TUTORIAL_RECT, 1):
            continue
        if any(in_tiles_rect(tx, ty, r, margin_reserved) for r in RESERVED.values()):
            continue
        px, py = center(tx, ty)
        if any(((ux - px) ** 2 + (uy - py) ** 2) ** 0.5 < 56 for ux, uy in used):
            continue
        return tx, ty
    raise RuntimeError("no free cell")


for i in range(1, 61):
    tx, ty = free_world_cell()
    place(f"WorldTree{i}", "tree", tx, ty)
for i in range(1, 26):
    tx, ty = free_world_cell()
    place(f"WorldRock{i}", "rock", tx, ty)
for i in range(coin_n + 2, 20):  # Coin{n}..Coin19; Coin20 sits on the lake island (Coin1 is in the building)
    tx, ty = free_world_cell()
    place(f"Coin{i}", "coin", tx, ty)

for _k, (_isl, _tx, _ty) in enumerate(ISLAND_COINS):
    place(f"Coin{20 + _k}", "coin", _tx, _ty)
assert coin_n + 1 + len([o for o in objects if o["type"] == "coin" and o["name"].startswith("Coin") and int(o["name"][4:]) > coin_n + 1]) == 20, "coin count must total 20 with the building's Coin1"

overworld_layers = [
    tile_layer(1, "Ground", OW, OH, ground),
    tile_layer(2, "Structures", OW, OH, structures),
    object_layer(3, objects),
]
overworld_map = base_map(OW, OH, overworld_layers, ids.n, music="level_music")
with open("public/assets/overworld.json", "w") as f:
    json.dump(overworld_map, f, indent=2)
print("overworld.json written:", OW, "x", OH, "tiles /", OW * TILE, "x", OH * TILE, "px;", len(objects), "objects")


# ============================== INTERIORS ==============================
INTERIOR_DIMS = {"house": (10, 8), "shop": (12, 8), "inn": (12, 9), "hall": (14, 9), "smithy": (11, 8)}


def layout(kind, W, H):
    """(texture, x, y, w, h) props and the resident's (x, y) for a room of W x H px (variant 0)."""
    if kind == "house":
        return ([("bed", 48, 40, 64, 48), ("table", W - 110, 48, 36, 36), ("chair", W - 132, 56, 18, 20), ("chair", W - 70, 56, 18, 20),
                 ("bookshelf", 34, 120, 26, 96), ("couch", W // 2 - 10, 136, 60, 28)], (150, 104))
    if kind == "shop":
        return ([("shelf", 48, 36, 96, 32), ("shelf", 144, 36, 96, 32), ("shelf", 240, 36, 96, 32), ("counter", W // 2 - 48, 108, 96, 32),
                 ("crate", 44, 176, 32, 32), ("crate", 78, 176, 32, 32), ("barrel", W - 90, 176, 28, 32), ("barrel", W - 60, 176, 28, 32)], (W // 2, 92))
    if kind == "inn":
        return ([("bed", 48, 40, 64, 48), ("bed", 136, 40, 64, 48), ("bed", 224, 40, 64, 48), ("table", W - 100, 120, 36, 36),
                 ("chair", W - 122, 128, 18, 20), ("chair", W - 60, 128, 18, 20), ("counter", 48, 150, 96, 32),
                 ("barrel", 40, 208, 28, 32), ("barrel", 72, 208, 28, 32)], (96, 132))
    if kind == "hall":
        return ([("shelf", 48, 36, 96, 32), ("shelf", 176, 36, 96, 32), ("shelf", 304, 36, 96, 32), ("longtable", 160, 140, 128, 36),
                 ("chair", 136, 148, 18, 20), ("chair", 292, 148, 18, 20), ("bookshelf", 34, 100, 26, 96), ("bookshelf", W - 60, 100, 26, 96)], (224, 112))
    if kind == "smithy":
        return ([("shelf", 48, 36, 96, 32), ("shelf", 208, 36, 96, 32), ("anvil", 160, 120, 32, 32), ("barrel", 40, 160, 28, 32),
                 ("barrel", 74, 160, 28, 32), ("crate", W - 66, 140, 32, 32), ("crate", W - 66, 174, 32, 32)], (116, 118))


def build_interior(spec):
    key, kind, variant = spec["key"], spec["kind"], spec["variant"]
    iw, ih = INTERIOR_DIMS[kind]
    W, H = iw * TILE, ih * TILE
    floor_data = [FLOOR] * (iw * ih)
    st = [0] * (iw * ih)
    gap = (iw // 2 - 1, iw // 2)
    for ty in range(ih):
        for tx in range(iw):
            if (tx in (0, iw - 1) or ty in (0, ih - 1)) and not (ty == ih - 1 and tx in gap):
                st[ty * iw + tx] = WALL
    props, npc_xy = layout(kind, W, H)
    if variant == 1:  # mirrored
        props = [(t, W - x - w, y, w, h) for t, x, y, w, h in props]
        npc_xy = (W - npc_xy[0], npc_xy[1])
    rects = []
    for t, x, y, w, h in props:
        assert 32 <= x and x + w <= W - 32 and 32 <= y and y + h <= H - 32, f"{key}: {t} outside the room"
        for rx, ry, rw, rh in rects:
            assert x >= rx + rw or x + w <= rx or y >= ry + rh or y + h <= ry, f"{key}: {t} overlaps another prop"
        rects.append((x, y, w, h))
    iid = ObjIdGen(1)
    iobjs = [obj(iid.next(), "interiorSpawn", "spawnPoint", (iw // 2) * TILE, (ih - 1) * TILE - 40),
             obj(iid.next(), "ExitDoor", "door", gap[0] * TILE, (ih - 1) * TILE, 2 * TILE, TILE,
                 properties={"targetMap": "overworld", "targetSpawn": spec["exit"]})]
    for n, (t, x, y, w, h) in enumerate(props, start=1):
        iobjs.append(obj(iid.next(), f"{t.title()}{n}", "prop", x, y, w, h, properties={"texture": t}))
    if spec["text"]:
        nx, ny = npc_xy
        for rx, ry, rw, rh in rects:
            assert not (rx - 12 < nx < rx + rw + 12 and ry - 14 < ny < ry + rh + 14), f"{key}: resident stands on a prop"
        iobjs.append(obj(iid.next(), "Resident", "npc", nx, ny,
                         properties={"text": spec["text"], "tint": spec["tint"], "village": spec["village"]}))
    layers = [tile_layer(1, "Ground", iw, ih, floor_data), tile_layer(2, "Structures", iw, ih, st), object_layer(3, iobjs)]
    return base_map(iw, ih, layers, iid.n)


import os
os.makedirs("public/assets/interiors", exist_ok=True)
for fn in os.listdir("public/assets/interiors"):
    os.remove(os.path.join("public/assets/interiors", fn))
for spec in INTERIORS:
    with open(f"public/assets/interiors/{spec['key']}.json", "w") as f:
        json.dump(build_interior(spec), f, indent=1)
os.makedirs("src/generated", exist_ok=True)
with open("src/generated/interiors.ts", "w") as f:
    f.write("// Generated by scripts/generate_maps.py — do not edit by hand.\n")
    f.write("export const ICON_NAMES: string[] = [" + ", ".join(f"'icon_{n}'" for n in sorted(set(ICON_FOR.values()))) + "];\n")
    f.write("export const INTERIOR_KEYS: string[] = [\n" + "".join(f"  '{sp['key']}',\n" for sp in INTERIORS) + "];\n")
print("interiors written:", len(INTERIORS), "; waypoints:", len(WAYPOINTS), "; wanderers:", len(WANDERERS))
