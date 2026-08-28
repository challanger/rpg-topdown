# RPG Field (TypeScript + Vite)

A top-down Phaser 3 RPG built on the same architecture as the
`phaser-sidescroller` project: an open field you walk around freely
(8-directional movement), trees you have to navigate around, a river
crossed by a single bridge, a patrol enemy and two turret enemies
carried over from the sidescroller, a rainbow-colored guardian that
patrols the bridge's entrance and gives chase if you get close, 10
coins to collect, and a small building you can walk into and back out
of. Level layout is entirely data-driven via Tiled JSON tilemaps, just
like before.

## Setup

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:8080).

## Controls

- **Arrow keys or WASD** — walk in any of 8 directions
- **Space** — swing a short-range slash attack in whichever direction you're facing; defeats either enemy type if it lands
- **F** — fire a ranged shot in whichever direction you're facing; same effect as the slash, just from a distance, and aimed the same way the turret enemy aims at you (see "What changed" below)
- On-screen joystick (left) works the same way on touch devices — drag it any direction; speed scales with how far you push it
- On-screen SLASH / SHOOT buttons (right, stacked) — same attacks as Space / F
- Walk into a doorway to go inside; walk into the doorway from the inside to leave
- Collect all 10 coins scattered around the field to complete the level

## What changed vs. the sidescroller, and why

| Sidescroller | RPG | Reason |
|---|---|---|
| Gravity + jump | No gravity, free 8-directional movement | Top-down, not platforming |
| `setFlipX` shows left/right only | A facing indicator with 8 positions around the player | Player can face any of 8 directions, including diagonals, not just left/right |
| One map (`level1.json`) | Two maps (`field.json`, `building.json`) linked by doors | "Enter a building" needs a second space to enter |
| 1-axis platform patrol | 2-axis (bounce-in-a-box) patrol | An open field has room to roam in both axes, not just left/right |
| Stomp-to-defeat combat | Facing-direction slash attack | No jump means no "land on its head" — a directional melee swing takes its place instead |
| Pit = gap in the Ground tile layer | Door = gap in the Structures tile layer | Same trick, applied to a wall instead of a floor |

## Project structure

```
index.html                    # HTML entry point, mounts the canvas + joystick + attack button
src/main.ts                   # Phaser game config (no gravity, unlike the sidescroller)
src/TouchControls.ts          # Binds the on-screen joystick + attack button to input state
src/scenes/GameScene.ts       # Game logic: player, enemies, trees, doors, HUD, attack
src/logic/                    # Pure, unit-tested gameplay math (see Testing)
public/assets/field.json      # Tiled map: the open field
public/assets/building.json   # Tiled map: the building interior
public/assets/tileset.png     # 3-tile tileset (grass, wall, wood floor)
public/assets/*.png           # Player, enemies, tree, door, heart, projectile sprites
scripts/generate_maps.py      # Regenerates both .json maps (see below)
```

## How the levels are defined

As with the sidescroller, everything about *where things are* lives in
the Tiled map files, not in code:

- **Walls / the building** — the `Structures` tile layer. The building
  is a solid rectangle of wall tiles; the doorway is simply a 2-tile-wide
  gap in that rectangle where no wall tile is placed (wide enough that
  the player's full-size collision body can pass through without its
  corners catching on the adjacent wall colliders) — the same "a gap in
  a tile layer needs no special-case code" trick the sidescroller used
  for its pit, just applied to a wall instead of a floor. The field map
  also rings its entire border with a distinct rock tile, both to block
  movement past the edge of the world and to make that edge visually
  obvious (rather than relying only on the invisible physics bounds).
- **Floor** — the `Ground` tile layer (grass outdoors, wood floor
  indoors). Purely visual — it doesn't collide with anything.
- **Trees, coins, enemy spawns, patrol range, spawn points, and doors** —
  objects in the `Objects` layer, read by type (`tree`, `coin`,
  `enemySpawn`, `patrolZone`, `spawnPoint`, `door`) in `GameScene.create()`.
- **Coins and the win condition** — 10 `coin` objects on the field map.
  `coinTotal` is just however many the current map defines (0 on the
  building interior, so nothing there can trigger completion); collecting
  the last one calls `triggerLevelComplete()`.
- **Enemy patrol range** — a `patrolZone` rectangle, exactly like the
  sidescroller's, except the patrol enemy now bounces within it on both
  axes (like a DVD logo) rather than walking back and forth on one.
- **Doors** — a `door` object carries `targetMap` and `targetSpawn`
  properties naming which map and named spawn point it leads to.
  Touching one restarts the scene with that map/spawn as its new init
  data — the same "restart the scene with new state" pattern the
  sidescroller used for game-over and level-complete.
- **Spawn points** — every `spawnPoint` object has a name (its Tiled
  object name). `GameScene` is handed a `spawnName` (via scene init
  data) and looks up the matching point, so the same map can have
  multiple entrances (e.g. the field's default start point vs. the spot
  just outside the building's door).

Gameplay *behavior* (speed, health, fire rate, cooldowns) stays as
constants at the top of `GameScene.ts`, since that's tuning, not layout.

## Editing the levels

Both maps were generated programmatically (`scripts/generate_maps.py`,
requires Python + Pillow — not needed to run the game, only to
regenerate the maps) rather than hand-built in the Tiled editor, but the
JSON follows the standard Tiled format, so you can open either file
directly in [Tiled](https://www.mapeditor.org/) (point it at
`tileset.png` if it asks), edit visually, and re-export. Phaser picks up
any changes next time the page loads, with no code changes required for
layout edits (moving trees, resizing the building, repositioning spawn
points, adding a second door). Code changes are only needed if you add a
new *kind* of object type.

To add a third map: create its `.json`, add
`this.load.tilemapTiledJSON('yourKey', 'assets/yourfile.json')` in
`preload()`, and point a door's `targetMap` at `'yourKey'` — no other
code changes needed.

## Audio

- `level_music.wav` — loops on the field map (set via the field map's
  root-level `music` property, same mechanism as the sidescroller). The
  building has no `music` property, so it's quiet indoors.
- `arrow.wav` — plays when the turret fires
- `hit.wav` — plays when the player takes damage

## Testing

Gameplay math that doesn't need a live Scene/canvas — 8-directional
movement normalization, 8-direction facing snapping, attack-range
checks, 2-axis patrol bouncing, turret aim/fire timing, health/heart
display, Tiled property parsing, and door-target parsing — lives in
standalone modules under `src/logic/`, exactly like the sidescroller,
so it can be unit tested without spinning up Phaser itself.

```bash
npm test           # run once
npm run test:watch # re-run on file changes
```

Uses [Vitest](https://vitest.dev/). Only `src/logic/**/*.test.ts` runs —
`GameScene.ts` itself isn't unit tested, since it's mostly Phaser
Scene/physics wiring that's better checked by playing the game. If you
extract more logic out of `GameScene.ts` in the future, add it to
`src/logic/` alongside a test file and it'll be picked up automatically.

`health.ts` and its test are carried over from the sidescroller
unchanged — hearts work identically in both games. `combat.ts` drops the
sidescroller's `isStomp` (jump-on-an-enemy) check, since there's no jump
here, but keeps `shouldTurretFire`/`aimVelocity` as-is (they were already
2D) — the new `attack.ts` (`isWithinAttackRange`) is the top-down
replacement for stomp-to-defeat combat. `patrol.ts` and `movement.ts`
are the two modules that most reflect the platformer→top-down shift;
`movement.ts` in particular drives facing detection, the facing
indicator's position, *and* where the attack's hit point lands, all
from one 8-direction lookup table, so they can never disagree with
each other. `guardian.ts` (`nextGuardianState`) is a small pure state
machine — patrol / chase / return — that GameScene drives every frame;
keeping the transition rules separate from the Phaser movement/firing
code around them is what makes "chase for a bounded distance, then
fully return before it can chase again" straightforward to get right
and to test.

## Where to go next

- Give the player a directional walk animation instead of the static
  sprite + indicator (swap for a spritesheet and `this.anims.create(...)`).
- Add a second room, an NPC to talk to, or a simple inventory.
- Let the player fight back — a melee swing or a ranged attack — rather
  than only dodging both enemies.
- Add a third map and a second door on the building's other wall to
  chain areas together.
