"""
Generates public/assets/overworld.json (the one big world: tutorial area,
villages, forests, lake) and public/assets/building.json (the interior map).
Run scripts/extend_tileset.py first if tileset.png lacks the fence/path tiles. Kept as a standalone script (not run at build/runtime)
purely so the maps are reproducible; the committed JSON files are what the
game actually loads, and either file can also be opened directly in Tiled
(https://www.mapeditor.org) for hand-editing afterwards.
"""
import json

TILE = 32
GRASS, WALL, FLOOR, ROCK, WATER, BRIDGE, SAND, FENCE, PATH, FOREST, FENCE_V, FENCE_J = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12  # tileset.png tile GIDs (firstgid=1)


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
                "imagewidth": 384,
                "imageheight": 32,
                "tilewidth": TILE,
                "tileheight": TILE,
                "tilecount": 12,
                "columns": 12,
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
# One big map, 96 x 64 tiles (3072 x 2048 px). The tutorial ("welcome
# area") fills the bottom-left corner; the rest is open world that later
# stages fill with three villages, forests and a lake (see the RESERVED
# rectangles below, kept clear of scatter until then).
OW, OH = 96, 64

# Tile-coordinate rectangles (x, y, w, h) reserved for later stages.
RESERVED = {
    "villageA": (44, 42, 24, 18),   # east of the tutorial bridge
    "villageB": (36, 4, 26, 18),    # north-middle
    "villageC": (70, 22, 22, 18),   # east
    "lake": (4, 4, 26, 26),         # off village B's west side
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
    for x in range(36, 46):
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
place("overworldDoorSpawn", "spawnPoint", 70, 50)  # placeholder until villages have doors (stage 2)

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


for i in range(1, 121):
    tx, ty = free_world_cell()
    place(f"WorldTree{i}", "tree", tx, ty)
for i in range(1, 31):
    tx, ty = free_world_cell()
    place(f"WorldRock{i}", "rock", tx, ty)
for i in range(coin_n + 2, 21):  # fills Coin{n}..Coin20 (Coin1 is in the building)
    tx, ty = free_world_cell()
    place(f"Coin{i}", "coin", tx, ty)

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



# ============================ BUILDING MAP ============================
IW, IH = 10, 8  # tiles -> 320 x 256 px

floor_data = [FLOOR] * (IW * IH)

int_structures = [0] * (IW * IH)  # 0 = empty cell, same convention as the field map
IDOOR_COL = IW // 2 - 1  # left of the two gap columns
IDOOR_ROW = IH - 1
for ty in range(IH):
    for tx in range(IW):
        on_perimeter = tx == 0 or tx == IW - 1 or ty == 0 or ty == IH - 1
        is_door_gap = ty == IDOOR_ROW and tx in (IDOOR_COL, IDOOR_COL + 1)
        if on_perimeter and not is_door_gap:
            int_structures[ty * IW + tx] = WALL

idoor_px_x = IDOOR_COL * TILE
idoor_px_y = IDOOR_ROW * TILE
idoor_px_width = TILE * 2

ids2 = ObjIdGen(1)
iobjects = []
iobjects.append(obj(ids2.next(), "buildingSpawn", "spawnPoint", idoor_px_x + idoor_px_width / 2, idoor_px_y - TILE * 1.5))
iobjects.append(obj(
    ids2.next(), "BuildingDoor", "door", idoor_px_x, idoor_px_y, idoor_px_width, TILE,
    properties={"targetMap": "overworld", "targetSpawn": "overworldDoorSpawn"}
))

# Furniture: a bed against the top wall and a couch in the middle of
# the room — purely visual (non-collectible), but solid, so the player
# has to walk around them rather than through them.
iobjects.append(obj(ids2.next(), "Bed", "prop", 90, 40, 64, 48, properties={"texture": "bed"}))
iobjects.append(obj(ids2.next(), "Couch", "prop", 190, 130, 60, 28, properties={"texture": "couch"}))

# Table and two chairs, top-right corner — clear of the bed, the
# coin, and the right-hand bookshelf below.
iobjects.append(obj(ids2.next(), "Table", "prop", 215, 50, 36, 36, properties={"texture": "table"}))
iobjects.append(obj(ids2.next(), "ChairLeft", "prop", 194, 58, 18, 20, properties={"texture": "chair"}))
iobjects.append(obj(ids2.next(), "ChairRight", "prop", 253, 58, 18, 20, properties={"texture": "chair"}))

# Bookshelves against the left and right walls, positioned toward the
# bottom of the room (16px gap above the bottom wall, mirroring the
# 16px gap the bed has below the top wall).
iobjects.append(obj(ids2.next(), "BookshelfLeft", "prop", 34, 112, 26, 96, properties={"texture": "bookshelf"}))
iobjects.append(obj(ids2.next(), "BookshelfRight", "prop", 260, 112, 26, 96, properties={"texture": "bookshelf"}))

# Coin1 lives here instead of out in the field — clear of the canoe,
# paddles, both bookshelves, the door, and the spawn point.
iobjects.append(obj(ids2.next(), "Coin1", "coin", 150, 100))

building_layers = [
    tile_layer(1, "Ground", IW, IH, floor_data),
    tile_layer(2, "Structures", IW, IH, int_structures),
    object_layer(3, iobjects),
]
building_map = base_map(IW, IH, building_layers, ids2.n, music=None)

with open("public/assets/building.json", "w") as f:
    json.dump(building_map, f, indent=2)
print("building.json written:", IW, "x", IH, "tiles /", IW * TILE, "x", IH * TILE, "px")

print("door gap (building):", IDOOR_COL, IDOOR_ROW, "px", idoor_px_x, idoor_px_y)


