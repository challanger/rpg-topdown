"""
Generates public/assets/field.json and public/assets/building.json — the two
Tiled maps for the RPG. Kept as a standalone script (not run at build/runtime)
purely so the maps are reproducible; the committed JSON files are what the
game actually loads, and either file can also be opened directly in Tiled
(https://www.mapeditor.org) for hand-editing afterwards.
"""
import json

TILE = 32
GRASS, WALL, FLOOR, ROCK, WATER, BRIDGE, SAND = 1, 2, 3, 4, 5, 6, 7  # tileset.png tile GIDs (firstgid=1)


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
                "imagewidth": 224,
                "imageheight": 32,
                "tilewidth": TILE,
                "tileheight": TILE,
                "tilecount": 7,
                "columns": 7,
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


# ============================= FIELD MAP =============================
FW, FH = 40, 26  # tiles -> 1280 x 832 px

ground = [GRASS] * (FW * FH)

# Building footprint (tile coords): a solid wall rectangle with a
# 2-tile-wide gap (the door) in its south wall — wide enough that a
# full-size player body can pass through without its corners catching
# on the adjacent wall tiles' colliders (a 1-tile gap is exactly the
# player's width, which causes exactly that kind of snagging). Interior
# tiles are walls too, since the player is teleported to the real
# interior map the instant they touch the door gap — they never
# actually stand "inside" this footprint.
BX, BY, BW, BH = 22, 8, 6, 5  # x, y, width, height in tiles
DOOR_COL = BX + BW // 2 - 1  # left of the two gap columns, centered on the south wall
DOOR_ROW = BY + BH - 1

structures = [0] * (FW * FH)  # 0 = empty cell (Tiled JSON convention; Phaser maps this to its own internal tile index -1 after parsing)
for ty in range(BY, BY + BH):
    for tx in range(BX, BX + BW):
        if ty == DOOR_ROW and tx in (DOOR_COL, DOOR_COL + 1):
            continue  # the doorway: no wall tile here (2 tiles wide)
        structures[ty * FW + tx] = WALL

# Rock border around the entire playable field, so it's visually obvious
# where the world ends (in addition to the invisible physics bounds that
# were already there) — same "wall = tiles in the Structures layer"
# mechanism as the building, just ringing the whole map instead. The
# top border has its own 4-tile gap at the top-middle leading north
# into the desert map (see FieldNorthDoor below) — its own separate
# crossing, not related to the river's corner-crossing gaps.
NORTH_GAP_COLS = range(19, 23)
for tx in range(FW):
    if tx not in NORTH_GAP_COLS:
        structures[0 * FW + tx] = ROCK
    structures[(FH - 1) * FW + tx] = ROCK
for ty in range(FH):
    structures[ty * FW + 0] = ROCK
    structures[ty * FW + (FW - 1)] = ROCK

# River from the top border to the right border, cutting through the
# upper-right corner at a clean 45-degree angle (one column over for
# every one row down) — a straight diagonal line connecting a point on
# the top edge to a point on the right edge, 3 tiles wide. Placed after
# (so it overwrites) the rock border, which makes it look like the
# river runs off the edge of the world at both ends rather than
# stopping short of them.
RIVER_TOP_COL = 28  # where the river meets the top border
RIVER_WIDTH = 3
RIVER_END_ROW = (FW - 1) - RIVER_TOP_COL  # where it reaches the right border, given the 45-degree slope
RIVER_ROWS = range(0, RIVER_END_ROW + 1)


def river_start_col(row):
    return RIVER_TOP_COL + row  # +1 column per +1 row = 45 degrees


for ty in RIVER_ROWS:
    start_col = river_start_col(ty)
    for w in range(RIVER_WIDTH):
        col = start_col + w
        if 0 <= col < FW:
            structures[ty * FW + col] = WATER


def in_river(col, row):
    if row not in RIVER_ROWS:
        return False
    start_col = river_start_col(row)
    return start_col <= col <= start_col + RIVER_WIDTH - 1


# Bridge: NOT carved into the map at load time — the river stays solid
# water here just like everywhere else along its length. Instead a
# "bridgeSite" object (added below, alongside the other objects) marks
# where a bridge *can* be built; GameScene shows a build prompt there
# and only swaps these tiles (Structures cleared, Ground to wood
# planks) once the player actually builds it. One row thick, the same
# width as the river itself, is enough to cross once it exists, since
# the row on either side of it is already open ground beyond the
# river's diagonal band.
BRIDGE_ROW = 5
BRIDGE_START_COL = river_start_col(BRIDGE_ROW)
bridge_px_x = BRIDGE_START_COL * TILE
bridge_px_y = BRIDGE_ROW * TILE
bridge_px_width = RIVER_WIDTH * TILE


door_px_x = DOOR_COL * TILE
door_px_y = DOOR_ROW * TILE
door_px_width = TILE * 2

ids = ObjIdGen(1)
objects = []

# Spawn points
objects.append(obj(ids.next(), "playerSpawn", "spawnPoint", 3 * TILE, 20 * TILE))
objects.append(obj(ids.next(), "fieldDoorSpawn", "spawnPoint", door_px_x + door_px_width / 2, door_px_y + TILE * 1.5))

# Door: leads into the building interior map (2 tiles wide, matching the gap)
objects.append(obj(
    ids.next(), "FieldDoor", "door", door_px_x, door_px_y, door_px_width, TILE,
    properties={"targetMap": "building", "targetSpawn": "buildingSpawn"}
))

# Door: leads north into the desert map, through the gap in the top
# border carved out above. hideVisual is set since this is a plain gap
# in a rock wall between two outdoor areas, not a building threshold —
# the door.png graphic (a wooden door) wouldn't make sense floating in
# an open gap like this, even though the transition itself still works.
north_door_px_x = NORTH_GAP_COLS.start * TILE
north_door_px_width = len(NORTH_GAP_COLS) * TILE
objects.append(obj(ids.next(), "fieldNorthSpawn", "spawnPoint", north_door_px_x + north_door_px_width / 2, TILE * 1.5))
objects.append(obj(
    ids.next(), "FieldNorthDoor", "door", north_door_px_x, 0, north_door_px_width, TILE,
    properties={"targetMap": "desert", "targetSpawn": "desertSouthSpawn", "hideVisual": "true"}
))

# Canoe and paddles, outside now — leaning against the building's east
# (right) wall rather than stored inside.
objects.append(obj(ids.next(), "Canoe", "prop", (BX + BW) * TILE + 4, BY * TILE + 44, 96, 32, properties={"texture": "canoe"}))
objects.append(obj(ids.next(), "Paddles", "prop", (BX + BW) * TILE + 14, BY * TILE + 84, 40, 40, properties={"texture": "paddles"}))

# Bridge site: where a bridge across the river can be built, once the
# player has enough wood. See the "Bridge" comment above — nothing is
# carved into the tile layers here; this object just marks the spot.
objects.append(obj(ids.next(), "BridgeSite", "bridgeSite", bridge_px_x, bridge_px_y, bridge_px_width, TILE))

# NPC standing north of the bridge — above the marker's own y-range
# (rather than beside it), so its speech bubble (drawn further above
# its head) never overlaps the bridge/marker itself. Still on the
# near/walkable side of the river at this row.
objects.append(obj(ids.next(), "RiverNPC", "npc", 950, 90))

# Enemies
objects.append(obj(ids.next(), "PatrolEnemy", "enemySpawn", 10 * TILE, 6 * TILE, properties={"kind": "patrol", "zone": "PatrolZone"}))
objects.append(obj(ids.next(), "TurretEnemy", "enemySpawn", 30 * TILE, 18 * TILE, properties={"kind": "turret"}))
# A second turret guards the far side of the bridge, in the little
# pocket of land cut off by the river.
objects.append(obj(ids.next(), "TurretEnemy2", "enemySpawn", 38 * TILE, 6 * TILE, properties={"kind": "turret"}))
objects.append(obj(ids.next(), "PatrolZone", "patrolZone", 7 * TILE, 4 * TILE, 8 * TILE, 6 * TILE))

# Rainbow guardian: patrols a short band right at the near (south-west)
# entrance of the bridge, clear of the water itself, guarding the
# crossing. Its own patrolZone is named (rather than being "whichever
# patrolZone object comes first", like the original patrol enemy still
# is) so the two patrol-style enemies don't collide over which zone
# belongs to which.
objects.append(obj(ids.next(), "RainbowGuardian", "enemySpawn", 995, 176, properties={"kind": "guardian", "zone": "BridgeGuardZone"}))
objects.append(obj(ids.next(), "BridgeGuardZone", "patrolZone", 940, 168, 110, 16))

# Trees scattered around the open field, clear of the building, spawns,
# and the patrol zone (validated below).
tree_tiles = [
    (2, 3), (5, 8), (8, 16), (6, 20), (12, 22), (16, 2), (18, 18),
    (20, 3), (26, 6), (33, 9), (36, 15), (31, 22), (24, 20), (17, 12),
    (37, 4), (2, 14),
]

PATROL_X, PATROL_Y, PATROL_W, PATROL_H = 7 * TILE, 4 * TILE, 8 * TILE, 6 * TILE


def in_rect(px, py, rx, ry, rw, rh):
    return rx <= px <= rx + rw and ry <= py <= ry + rh


for i, (tx, ty) in enumerate(tree_tiles, start=1):
    px, py = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    assert not in_rect(px, py, BX * TILE, BY * TILE, BW * TILE, BH * TILE), f"Tree{i} overlaps building"
    assert not in_rect(px, py, PATROL_X, PATROL_Y, PATROL_W, PATROL_H), f"Tree{i} overlaps patrol zone"
    assert not in_river(tx, ty), f"Tree{i} overlaps river"
    objects.append(obj(ids.next(), f"Tree{i}", "tree", px, py))

# 9 coins scattered across the open field (a 10th, Coin1, lives inside
# the building instead — see TOTAL_COINS in GameScene.ts, which is why
# the win condition uses a fixed count rather than "however many coin
# objects are on the current map"). Clear of the building, patrol zone,
# and river (validated below same as trees). Coin7 sits in the little
# pocket beyond the river, only reachable via the bridge.
coin_tiles = [
    (9, 18), (14, 15), (19, 4), (25, 17),
    (30, 22), (36, 2), (36, 11), (11, 23), (5, 11),
]
for i, (tx, ty) in enumerate(coin_tiles, start=2):
    px, py = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    assert not in_rect(px, py, BX * TILE, BY * TILE, BW * TILE, BH * TILE), f"Coin{i} overlaps building"
    assert not in_rect(px, py, PATROL_X, PATROL_Y, PATROL_W, PATROL_H), f"Coin{i} overlaps patrol zone"
    assert not in_river(tx, ty), f"Coin{i} overlaps river"
    objects.append(obj(ids.next(), f"Coin{i}", "coin", px, py))

# Rocks scattered around the open field — obstacles/resources in their
# own right now, rather than specifically guarding the door. Validated
# against the building, patrol zone, river, and a minimum separation
# from every object already placed above (trees, coins, spawns,
# enemies, etc.), so none of them land on top of something else.
rock_tiles = [
    (7, 17), (16, 9), (32, 20), (10, 3), (38, 20), (4, 10), (28, 24), (18, 23),
]
MIN_ROCK_SEPARATION = 40
for i, (tx, ty) in enumerate(rock_tiles, start=1):
    px, py = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    assert not in_rect(px, py, BX * TILE, BY * TILE, BW * TILE, BH * TILE), f"Rock{i} overlaps building"
    assert not in_rect(px, py, PATROL_X, PATROL_Y, PATROL_W, PATROL_H), f"Rock{i} overlaps patrol zone"
    assert not in_river(tx, ty), f"Rock{i} overlaps river"
    for existing in objects:
        if "x" not in existing:
            continue
        dist = ((existing["x"] - px) ** 2 + (existing["y"] - py) ** 2) ** 0.5
        assert dist >= MIN_ROCK_SEPARATION, f"Rock{i} too close to {existing['name']} (dist={dist:.1f})"
    objects.append(obj(ids.next(), f"Rock{i}", "rock", px, py))

field_layers = [
    tile_layer(1, "Ground", FW, FH, ground),
    tile_layer(2, "Structures", FW, FH, structures),
    object_layer(3, objects),
]
field_map = base_map(FW, FH, field_layers, ids.n, music="level_music")

with open("public/assets/field.json", "w") as f:
    json.dump(field_map, f, indent=2)
print("field.json written:", FW, "x", FH, "tiles /", FW * TILE, "x", FH * TILE, "px")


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
    properties={"targetMap": "field", "targetSpawn": "fieldDoorSpawn"}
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

print("door gap (field):", DOOR_COL, DOOR_ROW, "px", door_px_x, door_px_y)
print("door gap (building):", IDOOR_COL, IDOOR_ROW, "px", idoor_px_x, idoor_px_y)


# ============================= DESERT MAP =============================
# A second outdoor area, reached through the gap in the field's north
# border. Desert-themed (sand ground, cacti), with its own river
# system: a horizontal main river across the middle (crossed via one
# bridge site) and a vertical branch off it that splits the top section
# into two halves (crossed via a second bridge site) — so reaching
# either top corner requires building a bridge.
DW, DH = 40, 26  # tiles -> 1280 x 832 px, same footprint as the field

dground = [SAND] * (DW * DH)
dstructures = [0] * (DW * DH)

# Border, with a gap at the bottom-middle leading back to the field —
# the same columns as the field's own north gap, so the two line up.
SOUTH_GAP_COLS = range(19, 23)
for tx in range(DW):
    dstructures[0 * DW + tx] = ROCK
    if tx not in SOUTH_GAP_COLS:
        dstructures[(DH - 1) * DW + tx] = ROCK
for ty in range(DH):
    dstructures[ty * DW + 0] = ROCK
    dstructures[ty * DW + (DW - 1)] = ROCK

# Main river: a horizontal band across the middle, the full width of
# the map (so it visually runs off both the left and right edges,
# same idea as the field river reaching its two borders).
MAIN_RIVER_ROWS = range(12, 15)
for ty in MAIN_RIVER_ROWS:
    for tx in range(DW):
        dstructures[ty * DW + tx] = WATER

# Branch river: splits off the main river and runs north to the top
# border, bisecting the top section into a west half and an east half.
BRANCH_COLS = range(19, 22)
BRANCH_ROWS = range(0, 12)  # up to (not including) the main river's own rows
for ty in BRANCH_ROWS:
    for tx in BRANCH_COLS:
        dstructures[ty * DW + tx] = WATER


def in_main_river(col, row):
    return row in MAIN_RIVER_ROWS


def in_branch_river(col, row):
    return row in BRANCH_ROWS and col in BRANCH_COLS


def in_desert_river(col, row):
    return in_main_river(col, row) or in_branch_river(col, row)


south_door_px_x = SOUTH_GAP_COLS.start * TILE
south_door_px_width = len(SOUTH_GAP_COLS) * TILE

dids = ObjIdGen(1)
dobjects = []

dobjects.append(obj(dids.next(), "desertSouthSpawn", "spawnPoint", south_door_px_x + south_door_px_width / 2, (DH - 1) * TILE - TILE * 1.5))
dobjects.append(obj(
    dids.next(), "DesertSouthDoor", "door", south_door_px_x, (DH - 1) * TILE, south_door_px_width, TILE,
    properties={"targetMap": "field", "targetSpawn": "fieldNorthSpawn", "hideVisual": "true"}
))

# Bridge sites — nothing carved into the tiles yet (see the field's own
# "Bridge" comment for why); these objects just mark where the two
# bridges can be built. The main one is 2 tiles wide and spans all 3
# rows of the main river's thickness; the branch one is 2 rows tall and
# spans all 3 columns of the branch's thickness.
MAIN_BRIDGE_COL = 10
dobjects.append(obj(
    dids.next(), "DesertMainBridge", "bridgeSite",
    MAIN_BRIDGE_COL * TILE, MAIN_RIVER_ROWS.start * TILE,
    2 * TILE, len(list(MAIN_RIVER_ROWS)) * TILE
))
BRANCH_BRIDGE_ROW = 5
dobjects.append(obj(
    dids.next(), "DesertBranchBridge", "bridgeSite",
    BRANCH_COLS.start * TILE, BRANCH_BRIDGE_ROW * TILE,
    len(list(BRANCH_COLS)) * TILE, 2 * TILE
))

# Enemies: 2 of each type, spread across the bottom section and both
# top halves. Each patrol-style enemy (patrol/guardian) carries its own
# `zone` property naming its patrolZone object, since this map has
# several of each.
dobjects.append(obj(dids.next(), "DesertPatrol1", "enemySpawn", 5 * TILE, 19 * TILE, properties={"kind": "patrol", "zone": "DesertPatrolZone1"}))
dobjects.append(obj(dids.next(), "DesertPatrolZone1", "patrolZone", 3 * TILE, 18 * TILE, 4 * TILE, 2 * TILE))

dobjects.append(obj(dids.next(), "DesertPatrol2", "enemySpawn", 27.5 * TILE, 3.5 * TILE, properties={"kind": "patrol", "zone": "DesertPatrolZone2"}))
dobjects.append(obj(dids.next(), "DesertPatrolZone2", "patrolZone", 25 * TILE, 2 * TILE, 5 * TILE, 3 * TILE))

dobjects.append(obj(dids.next(), "DesertTurret1", "enemySpawn", 33 * TILE, 18 * TILE, properties={"kind": "turret"}))
dobjects.append(obj(dids.next(), "DesertTurret2", "enemySpawn", 5 * TILE, 4 * TILE, properties={"kind": "turret"}))

dobjects.append(obj(dids.next(), "DesertGuardian1", "enemySpawn", 11.5 * TILE, 15.5 * TILE, properties={"kind": "guardian", "zone": "DesertGuardZone1"}))
dobjects.append(obj(dids.next(), "DesertGuardZone1", "patrolZone", 9 * TILE, 15 * TILE, 5 * TILE, 1 * TILE))

dobjects.append(obj(dids.next(), "DesertGuardian2", "enemySpawn", 16.5 * TILE, 5.5 * TILE, properties={"kind": "guardian", "zone": "DesertGuardZone2"}))
dobjects.append(obj(dids.next(), "DesertGuardZone2", "patrolZone", 14 * TILE, 5 * TILE, 5 * TILE, 1 * TILE))


def in_desert_zone(px, py, zone_x_tiles, zone_y_tiles, zone_w_tiles, zone_h_tiles):
    return in_rect(px, py, zone_x_tiles * TILE, zone_y_tiles * TILE, zone_w_tiles * TILE, zone_h_tiles * TILE)


# Cacti scattered across all three sections — solid but non-choppable
# decoration, reusing the generic `prop` system. Validated the same way
# the field's rocks are: clear of the rivers/zones, and a minimum
# separation from every object already placed above.
cactus_tiles = [
    (2, 16), (8, 21), (12, 18), (35, 21), (30, 17),
    (4, 6), (11, 3), (17, 9), (30, 8), (36, 4),
]
MIN_CACTUS_SEPARATION = 40
for i, (tx, ty) in enumerate(cactus_tiles, start=1):
    px, py = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    assert not in_desert_river(tx, ty), f"Cactus{i} overlaps river"
    for existing in dobjects:
        if "x" not in existing:
            continue
        dist = ((existing["x"] - px) ** 2 + (existing["y"] - py) ** 2) ** 0.5
        assert dist >= MIN_CACTUS_SEPARATION, f"Cactus{i} too close to {existing['name']} (dist={dist:.1f})"
    dobjects.append(obj(dids.next(), f"Cactus{i}", "prop", px - 16, py - 20, 32, 40, properties={"texture": "cactus"}))

# 10 coins spread across the bottom section and both top halves, so
# collecting them all means building both bridges.
desert_coin_tiles = [
    (5, 22), (15, 20), (25, 22), (35, 18),
    (3, 3), (10, 8), (15, 3),
    (28, 8), (33, 3), (37, 9),
]
for i, (tx, ty) in enumerate(desert_coin_tiles, start=1):
    px, py = tx * TILE + TILE / 2, ty * TILE + TILE / 2
    assert not in_desert_river(tx, ty), f"DesertCoin{i} overlaps river"
    for existing in dobjects:
        if "x" not in existing:
            continue
        dist = ((existing["x"] - px) ** 2 + (existing["y"] - py) ** 2) ** 0.5
        assert dist >= 36, f"DesertCoin{i} too close to {existing['name']} (dist={dist:.1f})"
    dobjects.append(obj(dids.next(), f"DesertCoin{i}", "coin", px, py))

desert_layers = [
    tile_layer(1, "Ground", DW, DH, dground),
    tile_layer(2, "Structures", DW, DH, dstructures),
    object_layer(3, dobjects),
]
desert_map = base_map(DW, DH, desert_layers, dids.n, music="level_music")

with open("public/assets/desert.json", "w") as f:
    json.dump(desert_map, f, indent=2)
print("desert.json written:", DW, "x", DH, "tiles /", DW * TILE, "x", DH * TILE, "px")
