import Phaser from 'phaser';
import { createTouchControls, TouchState } from '../TouchControls';
import { applyDamage, applyHealing, isDepleted, heartKeyForSlot } from '../logic/health';
import { hasCooldownElapsed, shouldTurretFire, aimVelocity, shouldDropHeart } from '../logic/combat';
import { nextPatrolVelocity, clampToPatrolBounds, patrolBoundsFromZone, PatrolBounds } from '../logic/patrol';
import {
  normalizeMovementVector,
  facingFromVelocity,
  facingIndicatorOffset,
  facingRotationDegrees,
  Facing
} from '../logic/movement';
import { propsToMap } from '../logic/tiledProps';
import { keepAfterRegrow } from '../logic/resources';
import { isInView } from '../logic/visibility';
import { clearedVillages as findClearedVillages, enemiesRemaining } from '../logic/towns';
import { nextWaypoint, parseLinks } from '../logic/wander';
import { ICON_NAMES, INTERIOR_KEYS } from '../generated/interiors';
import { doorTargetFromProperties } from '../logic/doors';
import { isWithinAttackRange } from '../logic/attack';
import { nextGuardianState, GuardianState } from '../logic/guardian';
import type { HudState } from './HudScene';

// Gameplay tuning — behavior, not layout. Everything about *where things
// are* (walls, trees, enemy spawns/patrol range, doors, spawn points)
// comes from the Tiled maps (public/assets/overworld.json, building.json)
// instead — see the "Maps" section of README.md.
/** What Phaser's arcade collide/overlap callbacks hand back for each side — a sprite, a raw body, or a tile. Handlers here only ever receive sprites and cast accordingly. */
type ArcadeCallbackObject =
  | Phaser.Types.Physics.Arcade.GameObjectWithBody
  | Phaser.Physics.Arcade.Body
  | Phaser.Physics.Arcade.StaticBody
  | Phaser.Tilemaps.Tile;

const PLAYER_SPEED = 190;
const ENEMY_PATROL_SPEED = 55;
const ENEMY_HALF_SIZE = 16; // insets the patrol zone so the enemy's whole body (32px sprite) stays inside it
const MAX_HEALTH_UNITS = 6; // 3 hearts, 2 half-heart units each
const TOTAL_COINS = 20; // fixed across the whole game, not derived per-map — coins are split across maps (19 overworld, 1 building), so "however many Coin objects this map has" would be wrong
const DAMAGE_COOLDOWN_MS = 700; // brief invulnerability after taking a hit
const KNOCKBACK_SPEED = 260;
const KNOCKBACK_DURATION_MS = 150; // how long the knockback overrides movement input
const HEART_DROP_CHANCE = 0.5;
const HEART_HEAL_UNITS = 2; // 1 full heart
const GAME_OVER_COUNTDOWN_SECONDS = 5;
const ENEMY2_RANGE = 260; // how close the player must be for the turret to fire
const ENEMY2_FIRE_COOLDOWN_MS = 1800;
const ENEMY_FIRE_GRACE_MS = 1000; // turret/guardian won't fire for this long after any scene load, so arriving somewhere new (e.g. right out of a doorway) isn't an instant hit
const PROJECTILE_SPEED = 240;
const TREE_COLLISION_RADIUS = 12; // smaller than the sprite so only the trunk blocks movement
const DOOR_TRANSITION_GRACE_MS = 500; // ignore door overlaps right after arriving, so you can't bounce straight back
const FACING_INDICATOR_DISTANCE = 22;
const ATTACK_COOLDOWN_MS = 400;
const ATTACK_REACH = 20; // how far in front of the player the hit point sits
const ATTACK_HIT_RADIUS = 42; // how close an enemy must be to that hit point to be struck — generous, so the swipe is forgiving to aim
const ATTACK_EFFECT_SCALE = 1.6; // visual size of the slash effect, independent of the hit radius above
const ATTACK_EFFECT_DURATION_MS = 150;
const ENEMY_DEATH_FADE_MS = 300;
const RANGED_COOLDOWN_MS = 700;
const RANGED_PROJECTILE_SPEED = 320;
const WATER_TILE_INDEX = 5; // matches WATER's GID in scripts/generate_maps.py's tileset — the one Structures tile ranged shots are allowed to fly over
const GUARDIAN_PATROL_SPEED = 50;
const GUARDIAN_HALF_SIZE = 16;
const GUARDIAN_CHASE_SPEED = 115; // faster than its patrol speed, so being noticed feels like a real threat
const GUARDIAN_CHASE_TRIGGER_RANGE = 140; // how close the player must get to start a chase
const GUARDIAN_MAX_CHASE_DISTANCE = 130; // how far it will chase from where the chase began before turning back — the "short distance" in "chase you for a short distance"
const GUARDIAN_RETURN_ARRIVE_THRESHOLD = 8; // how close counts as "back home" and resumes patrolling
const GUARDIAN_FIRE_RANGE = 220;
const GUARDIAN_FIRE_COOLDOWN_MS = 1500;
const FIRE_PROJECTILE_SPEED = 200;
const TREE_HITS_TO_CHOP = 3;
const ROCK_HITS_TO_CHOP = 4;
const ROCK_SHAKE_ANGLE = 18;
const ROCK_SHAKE_DURATION_MS = 50;
const ROCK_FADE_DELAY_MS = 200;
const ROCK_FADE_DURATION_MS = 300;
const WANDERER_SPEED = 38; // px/s — a slow stroll
/** Display names for the village keys used in the map's `village` properties. */
const VILLAGE_NAMES: Record<string, string> = { brook: 'Brookhaven', high: 'Highmarket', stone: 'Stonereach' };
const WANDERER_LANE = 16; // px sideways from the road centre, so walkers pass each other
const WANDERER_SPACING = 30; // px; a villager waits if a lower-numbered one is this close
const NPC_INTERACTION_RANGE = 70; // how close the player must be for the NPC's speech bubble to show
const TREE_SHAKE_ANGLE = 10;
const TREE_SHAKE_DURATION_MS = 50;
const TREE_FADE_DELAY_MS = 200; // lets the final shake play briefly before the tree starts fading
const TREE_FADE_DURATION_MS = 300;
const BRIDGE_COST_WOOD = 3;
const BRIDGE_GID = 6; // matches BRIDGE's GID in scripts/generate_maps.py's tileset
const BRIDGE_MARKER_DASH_LENGTH = 6;
const BRIDGE_MARKER_GAP_LENGTH = 4;
const BRIDGE_MARKER_EXTRA_TILES = 1; // extends the marker (and its walk-in trigger) this many tiles left/right of the actual bridge, so there's room to stand and reach it
const DEFAULT_MAP_KEY = 'overworld';
/**
 * Testing shortcut: skip the welcome area and start in Brookhaven. Enabled
 * with `?skip` in the URL or the VITE_SKIP_TUTORIAL=true build variable.
 */
const SKIP_TUTORIAL =
  import.meta.env.VITE_SKIP_TUTORIAL === 'true' ||
  (typeof location !== 'undefined' && new URLSearchParams(location.search).has('skip'));
const DEFAULT_SPAWN_NAME = SKIP_TUTORIAL ? 'skipSpawn' : 'playerSpawn';

interface SceneInitData {
  mapKey?: string;
  spawnName?: string;
  /** Carried through door transitions so health persists across maps; omitted (undefined) means a fresh run — see init(). */
  healthUnits?: number;
  /** Names (Tiled object names, e.g. "Coin3") of coins already collected this run — also carried through door transitions. */
  collectedCoinNames?: string[];
  /** Wood collected so far this run, carried through door transitions the same way as health/coins. */
  woodCount?: number;
  /** Names of trees already chopped down this run — so they don't grow back when a map is rebuilt. */
  choppedTreeNames?: string[];
  /** Names of bridges already built this run (a map may define several) — same persistence pattern as choppedTreeNames, reset only on a fresh run. */
  builtBridgeNames?: string[];
  /** Stone collected so far this run, same persistence pattern as wood. */
  stoneCount?: number;
  /** Names of rocks already chopped down this run — same persistence pattern as choppedTreeNames. */
  choppedRockNames?: string[];
  defeatedEnemyNames?: string[];
  clearedVillages?: string[];
}

/** A place a bridge could be (or has been) built — a map can define any number of these. */
interface BridgeSite {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  col: number;
  row: number;
  tileSpan: number;
  /** How many rows tall the tile swap in revealBridgeTiles() is — 1 for a horizontal crossing (the field's diagonal river), more for a wide river crossed vertically (e.g. the desert's horizontal main river). */
  rowSpan: number;
  /** Same spot as x/y/width/height, but padded left/right for the visual marker and its walk-in trigger — the actual tile swap in revealBridgeTiles() still only touches the site's own (narrower) span. */
  markerBounds: { x: number; y: number; width: number; height: number };
  markerGraphics?: Phaser.GameObjects.Graphics;
  markerHammer?: Phaser.GameObjects.Image;
  wasInSite: boolean;
}

function objectProperties(obj: Phaser.Types.Tilemaps.TiledObject): Record<string, unknown> {
  return propsToMap(obj.properties as { name: string; value: unknown }[] | undefined);
}

interface Wanderer {
  sprite: Phaser.Physics.Arcade.Sprite;
  bubble?: Phaser.GameObjects.Container;
  bubbleOffset: number;
  current: string;
  target?: string;
  previous?: string;
  pauseUntil: number;
  /** True while the villager is out of sight inside a building. */
  inside: boolean;
  waitSince?: number;
  ignoreBlockUntil: number;
}

export class GameScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private facingIndicator!: Phaser.GameObjects.Image;
  private facing: Facing = 'down';

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
  };
  private attackKey!: Phaser.Input.Keyboard.Key;
  private rangedKey!: Phaser.Input.Keyboard.Key;
  private touch!: TouchState;
  private lastAttackAt = -Infinity;
  private lastRangedAt = -Infinity;
  private playerProjectiles!: Phaser.Physics.Arcade.Group;

  private mapKey = DEFAULT_MAP_KEY;
  private spawnName = DEFAULT_SPAWN_NAME;
  private worldWidth = 0;
  private worldHeight = 0;

  private trees!: Phaser.Physics.Arcade.StaticGroup;
  private props!: Phaser.Physics.Arcade.StaticGroup;

  // Patrolling red enemies (a map may define any number of them)
  private patrolEnemies: {
    sprite: Phaser.Physics.Arcade.Sprite;
    bounds: PatrolBounds;
    velocity: { vx: number; vy: number };
    lastX?: number;
    lastY?: number;
    lastCheck?: number;
  }[] = [];

  // Stationary yellow turret enemies (a map may define any number of them)
  private turrets: Phaser.Physics.Arcade.Sprite[] = [];

  // Rainbow guardians — array so a map can define any number (the
  // field has one; the desert has two), each tracking its own
  // patrol/chase/return state independently.
  private guardians: {
    sprite: Phaser.Physics.Arcade.Sprite;
    bounds: PatrolBounds;
    velocity: { vx: number; vy: number };
    state: GuardianState;
    returnX: number;
    returnY: number;
    returnStartedAt?: number;
  }[] = [];
  private projectiles!: Phaser.Physics.Arcade.Group;

  private doorZones: { zone: Phaser.GameObjects.Zone; mapKey: string; spawnName: string }[] = [];
  private sceneCreatedAt = 0;

  private isRunEnded = false;
  private healthUnits = MAX_HEALTH_UNITS;
  private lastDamageAt = -Infinity;
  private knockbackUntil = -Infinity;

  private coins!: Phaser.Physics.Arcade.Group;
  private coinsCollected = 0;
  private coinTotal = 0;
  /** Coin names collected so far this run — persists across door transitions (see doors' target data in handleDoorOverlap), reset only on a fresh run. */
  private collectedCoinNames = new Set<string>();

  /** Heart pickups dropped by defeated enemies — a plain physics group, not tied to any map data (spawned at runtime, not persisted). */
  private heartPickups!: Phaser.Physics.Arcade.Group;

  private woodCount = 0;
  /** Tree names chopped down so far this run — same persistence pattern as collectedCoinNames. */
  private choppedTreeNames = new Set<string>();

  private rocks!: Phaser.Physics.Arcade.StaticGroup;
  private stoneCount = 0;
  /** Rock names chopped down so far this run — same persistence pattern as choppedTreeNames. */
  private choppedRockNames = new Set<string>();

  // Bridge building — a bridge doesn't exist until the player builds it
  // (see updateBridgeSites/openBridgeDialog); until then the river
  // there is solid water like everywhere else, and a dashed marker
  // shows where one could go. A map can define any number of bridge
  // sites (the field has one; the desert has two), each built
  // independently and tracked by name in builtBridgeNames.
  private groundLayer!: Phaser.Tilemaps.TilemapLayer;
  private structuresLayer!: Phaser.Tilemaps.TilemapLayer;
  private builtBridgeNames = new Set<string>();
  private bridgeSites: BridgeSite[] = [];
  private bridgeDialogOpen = false;
  private bridgeDialogElements: Phaser.GameObjects.GameObject[] = [];
  /** Talkers (NPCs and signs): a fixed spot plus a speech bubble shown only while the player is close. */
  /** Villagers that stroll between waypoints, pausing to talk when the player is close. */
  private wanderers: Wanderer[] = [];
  private waypoints = new Map<string, { x: number; y: number; links: string[]; door: boolean }>();
  private talkers: { x: number; y: number; bubble?: Phaser.GameObjects.Container; hideWhenBuilt?: string }[] = [];

  private bgMusic?: Phaser.Sound.BaseSound;
  private levelMusicKey: string | null = null;

  private pendingHealthUnits?: number;
  private pendingCollectedCoinNames: string[] = [];
  private pendingWoodCount?: number;
  private pendingChoppedTreeNames: string[] = [];
  private pendingBuiltBridgeNames: string[] = [];
  private pendingStoneCount?: number;
  private pendingChoppedRockNames: string[] = [];
  private pendingDefeatedEnemyNames: string[] = [];
  private pendingClearedVillages: string[] = [];
  /** Village enemies defeated for good (they never come back, even on later visits). */
  private defeatedEnemyNames = new Set<string>();
  /** Villages whose enemies are all gone: their townspeople are out and about. */
  private clearedVillages = new Set<string>();
  /** Village enemies still standing, per village (this map only). */
  private villageEnemiesLeft = new Map<string, number>();
  /** Villagers waiting for their village to be cleared before they appear. */
  /** Town limits; the "enemies left" counter shows while the player is inside one. */
  private villageZones: { village: string; label: string; rect: Phaser.Geom.Rectangle }[] = [];
  private enemyCounterText?: Phaser.GameObjects.Text;
  private waitingWanderers = new Map<string, Phaser.Types.Tilemaps.TiledObject[]>();

  constructor() {
    super('GameScene');
  }

  init(data: SceneInitData): void {
    this.mapKey = data.mapKey || DEFAULT_MAP_KEY;
    this.spawnName = data.spawnName || DEFAULT_SPAWN_NAME;
    // undefined here (the default, e.g. on the very first launch, or the
    // fresh-start restarts after a game over / level complete) means
    // create() should reset to a brand new run, rather than carrying
    // over health/coins from wherever this data came from.
    this.pendingHealthUnits = data.healthUnits;
    this.pendingCollectedCoinNames = data.collectedCoinNames || [];
    this.pendingWoodCount = data.woodCount;
    this.pendingChoppedTreeNames = data.choppedTreeNames || [];
    this.pendingBuiltBridgeNames = data.builtBridgeNames || [];
    this.pendingStoneCount = data.stoneCount;
    this.pendingChoppedRockNames = data.choppedRockNames || [];
    this.pendingDefeatedEnemyNames = data.defeatedEnemyNames || [];
    this.pendingClearedVillages = data.clearedVillages || [];
  }

  /** Full-screen "Loading…" overlay with a progress bar, removed when the asset queue finishes. */
  private showLoadingScreen(): void {
    // The loader only starts (and only emits 'start') when something actually needs fetching, so a
    // scene restart with everything cached shows no overlay.
    this.load.once('start', () => this.buildLoadingOverlay());
  }

  private buildLoadingOverlay(): void {
    const { width, height } = this.scale;
    const barW = Math.min(280, width - 80);
    const bg = this.add.rectangle(0, 0, width, height, 0x2d5a3d).setOrigin(0, 0).setDepth(1000).setScrollFactor(0);
    const label = this.add
      .text(width / 2, height / 2 - 24, 'Loading…', { fontSize: '24px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(1001);
    const track = this.add.rectangle(width / 2, height / 2 + 14, barW, 14, 0x000000, 0.4).setDepth(1001);
    track.setStrokeStyle(2, 0xffffff, 0.6);
    const fill = this.add.rectangle(width / 2 - barW / 2 + 2, height / 2 + 14, 0, 10, 0xffd700).setOrigin(0, 0.5).setDepth(1002);
    const onProgress = (value: number) => {
      fill.width = Math.max(0, (barW - 4) * value);
    };
    this.load.on('progress', onProgress);
    this.load.once('complete', () => {
      this.load.off('progress', onProgress);
      [bg, label, track, fill].forEach((o) => o.destroy());
    });
  }

  preload(): void {
    this.showLoadingScreen();
    // All three maps are small, so they're all loaded unconditionally —
    // this lets create() switch between them (via scene.restart with
    // new init data) without a separate conditional-loading step.
    this.load.image('tileset', 'assets/tileset.png');
    this.load.tilemapTiledJSON('overworld', 'assets/overworld.json');
    INTERIOR_KEYS.forEach((key) => this.load.tilemapTiledJSON(key, `assets/interiors/${key}.json`));

    this.load.image('player', 'assets/player.png');
    this.load.image('facing-indicator', 'assets/facing-indicator.png');
    this.load.image('enemy', 'assets/enemy_red.png');
    this.load.image('enemy-yellow', 'assets/enemy_yellow.png');
    this.load.image('projectile', 'assets/projectile.png');
    this.load.image('tree', 'assets/tree.png');
    this.load.image('door', 'assets/door.png');
    this.load.image('coin', 'assets/coin.png');
    this.load.image('slash', 'assets/slash.png');
    this.load.image('wood', 'assets/wood.png');
    this.load.image('hammer', 'assets/hammer.png');
    this.load.image('rock-obstacle', 'assets/rock.png');
    this.load.image('stone', 'assets/stone.png');
    this.load.image('canoe', 'assets/canoe.png');
    this.load.image('paddles', 'assets/paddles.png');
    this.load.image('bookshelf', 'assets/bookshelf.png');
    this.load.image('bed', 'assets/bed.png');
    this.load.image('couch', 'assets/couch.png');
    this.load.image('table', 'assets/table.png');
    this.load.image('chair', 'assets/chair.png');
    this.load.image('npc', 'assets/npc.png');
    this.load.image('sign', 'assets/sign.png');
    ICON_NAMES.forEach((name) => this.load.image(name, `assets/${name}.png`));
    ['counter', 'shelf', 'crate', 'barrel', 'anvil', 'stall', 'well', 'longtable'].forEach((name) =>
      this.load.image(name, `assets/${name}.png`)
    );
    this.load.image('cactus', 'assets/cactus.png');
    this.load.image('guardian', 'assets/guardian.png');
    this.load.image('fireball', 'assets/fireball.png');
    this.load.image('heart-full', 'assets/heart_full.png');
    this.load.image('heart-half', 'assets/heart_half.png');
    this.load.image('heart-empty', 'assets/heart_empty.png');

    // Audio is intentionally NOT loaded here — see loadAudioThenPlayMusic(),
    // called once the level has already been built, so a problem loading
    // or playing audio can never prevent the level itself from loading.
  }

  create(): void {
    try {
      this.sound.stopAll();
    } catch (e) {
      console.warn('sound.stopAll() failed:', e);
    }

    // Reset run state — this scene restarts in place (with new init data)
    // both on map transitions and after a game over. Health and
    // collected coins are the two exceptions: they carry over across a
    // door transition (see handleDoorOverlap), so they only reset here
    // when init() didn't receive them — i.e. a genuinely fresh run.
    this.isRunEnded = false;
    this.lastDamageAt = -Infinity;
    this.knockbackUntil = -Infinity;
    this.lastAttackAt = -Infinity;
    this.lastRangedAt = -Infinity;
    this.healthUnits = this.pendingHealthUnits ?? MAX_HEALTH_UNITS;
    this.collectedCoinNames = new Set(this.pendingCollectedCoinNames);
    this.woodCount = this.pendingWoodCount ?? 0;
    this.choppedTreeNames = new Set(this.pendingChoppedTreeNames);
    this.stoneCount = this.pendingStoneCount ?? 0;
    this.choppedRockNames = new Set(this.pendingChoppedRockNames);
    this.defeatedEnemyNames = new Set(this.pendingDefeatedEnemyNames);
    this.clearedVillages = new Set(this.pendingClearedVillages);
    this.villageEnemiesLeft = new Map();
    this.waitingWanderers = new Map();
    this.villageZones = [];
    this.enemyCounterText = undefined;
    this.builtBridgeNames = new Set(this.pendingBuiltBridgeNames);
    this.bridgeSites = [];
    this.bridgeDialogOpen = false;
    this.bridgeDialogElements = [];
    this.talkers = [];
    this.wanderers = [];
    this.waypoints = new Map();
    this.coinsCollected = this.collectedCoinNames.size;
    this.coinTotal = 0;
    this.doorZones = [];
    this.patrolEnemies = [];
    this.turrets = [];
    this.guardians = [];
    this.facing = 'down';
    this.sceneCreatedAt = this.time.now;

    // --- Build the level from the active tilemap ---
    const map = this.make.tilemap({ key: this.mapKey });
    const tileset = map.addTilesetImage('tileset', 'tileset')!;
    // "Ground" is floor texture only (grass/floorboards) — no collision.
    // "Structures" is walls/buildings and is what the player, enemies,
    // and projectiles actually collide with — same "layout via tile
    // layers" pattern the sidescroller used for its ground/platforms.
    this.groundLayer = map.createLayer('Ground', tileset, 0, 0)!;
    const structuresLayer = map.createLayer('Structures', tileset, 0, 0)!;
    this.structuresLayer = structuresLayer;
    structuresLayer.setCollisionByExclusion([-1]);

    this.worldWidth = map.widthInPixels;
    this.worldHeight = map.heightInPixels;
    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
    // Camera bounds are set later (see the mapFitsOnScreen block below) —
    // gameplay physics always uses the map's real extent (above), but
    // the camera's bounds get padded out for small maps so centering
    // isn't clamped back into a corner.

    const objectsLayer = map.getObjectLayer('Objects')!;
    const objects = objectsLayer.objects;
    const byType = (t: string) => objects.filter((o) => o.type === t);

    // --- Trees: static obstacles the player has to walk around, and
    // choppable — 3 melee hits fells one (see performAttack's tree
    // check and handleTreeHit). Skips trees already chopped down this
    // run (choppedTreeNames, restored from init data), so a felled tree
    // doesn't grow back when this map is rebuilt after a door
    // transition.
    this.trees = this.physics.add.staticGroup();
    byType('tree').forEach((obj) => {
      if (this.choppedTreeNames.has(obj.name)) return;
      const tree = this.trees.create(obj.x!, obj.y!, 'tree') as Phaser.Physics.Arcade.Sprite;
      tree.name = obj.name;
      tree.setData('hitsRemaining', TREE_HITS_TO_CHOP);
      const body = tree.body as Phaser.Physics.Arcade.StaticBody;
      // A small circle over the trunk (near the bottom-center of the
      // 48x48 sprite), rather than the full canopy, so the player can
      // walk under the edge of the leaves and only collides with the
      // solid trunk itself.
      const offsetX = tree.width / 2 - TREE_COLLISION_RADIUS;
      const offsetY = tree.height - TREE_COLLISION_RADIUS * 2 - 2;
      body.setCircle(TREE_COLLISION_RADIUS, offsetX, offsetY);
      body.updateFromGameObject();
    });

    // --- Rocks: choppable obstacles, same idea as trees (hit counter,
    // shake per hit, fade + reward on the final hit) but tougher
    // (ROCK_HITS_TO_CHOP) and yielding stone instead of wood. Skips
    // rocks already chopped down this run, same persistence pattern as
    // trees.
    this.rocks = this.physics.add.staticGroup();
    byType('rock').forEach((obj) => {
      if (this.choppedRockNames.has(obj.name)) return;
      const rock = this.rocks.create(obj.x!, obj.y!, 'rock-obstacle') as Phaser.Physics.Arcade.Sprite;
      rock.name = obj.name;
      rock.setData('hitsRemaining', ROCK_HITS_TO_CHOP);
      const body = rock.body as Phaser.Physics.Arcade.StaticBody;
      body.updateFromGameObject();
    });

    // --- Props: purely decorative, but solid — e.g. the canoe and
    // paddles in the building interior. Each `prop` object names its
    // own texture via a `texture` property, and is sized/collided to
    // match the object's own width/height from the map, so adding a new
    // decoration is just adding another object in Tiled (with a loaded
    // texture key), no code changes needed.
    this.props = this.physics.add.staticGroup();
    byType('prop').forEach((obj) => {
      const textureKey = objectProperties(obj).texture;
      if (typeof textureKey !== 'string' || !this.textures.exists(textureKey)) {
        console.warn(`Prop "${obj.name}" on map "${this.mapKey}" has a missing/invalid texture property`);
        return;
      }
      const width = obj.width ?? 32;
      const height = obj.height ?? 32;
      const prop = this.props.create(obj.x! + width / 2, obj.y! + height / 2, textureKey) as Phaser.Physics.Arcade.Sprite;
      const body = prop.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(width, height);
      body.updateFromGameObject();
    });

    // --- Village enemies: once every enemy of a village has been defeated
    // the village counts as cleared for good (see onVillageCleared()).
    const villageEnemies = byType('enemySpawn')
      .filter((o) => typeof objectProperties(o).village === 'string')
      .map((o) => ({ name: o.name, village: objectProperties(o).village as string }));
    findClearedVillages(villageEnemies, this.defeatedEnemyNames).forEach((v) => this.clearedVillages.add(v));
    new Set(villageEnemies.map((e) => e.village)).forEach((v) =>
      this.villageEnemiesLeft.set(v, enemiesRemaining(villageEnemies, v, this.defeatedEnemyNames))
    );

    byType('villageZone').forEach((z) => {
      const p = objectProperties(z);
      if (typeof p.village !== 'string') return;
      this.villageZones.push({
        village: p.village,
        label: typeof p.label === 'string' ? p.label : p.village,
        rect: new Phaser.Geom.Rectangle(z.x!, z.y!, z.width!, z.height!)
      });
    });

    // --- NPCs and signs: fixed, solid characters/objects (added to the
    // props static group, so the player and projectiles collide with
    // them) with a speech bubble from their `text` property, shown only
    // while the player is close by (see updateTalkers()). An optional
    // `hideWhenBuilt` property names a bridge site; once that bridge
    // exists the bubble is dropped.
    // Townspeople who live inside a building only turn up once their village is cleared.
    const resident = (o: Phaser.Types.Tilemaps.TiledObject) => {
      const village = objectProperties(o).village;
      return typeof village !== 'string' || this.clearedVillages.has(village);
    };
    [...byType('npc').filter(resident), ...byType('sign')].forEach((talkerObj) => {
      const texture = talkerObj.type === 'sign' ? 'sign' : 'npc';
      const sprite = this.props.create(talkerObj.x!, talkerObj.y!, texture) as Phaser.Physics.Arcade.Sprite;
      (sprite.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
      const props = objectProperties(talkerObj);
      if (typeof props.tint === 'number') sprite.setTint(props.tint);
      const talker: GameScene['talkers'][number] = { x: talkerObj.x!, y: talkerObj.y! };
      const hideWhenBuilt = typeof props.hideWhenBuilt === 'string' ? props.hideWhenBuilt : undefined;
      talker.hideWhenBuilt = hideWhenBuilt;
      const text = typeof props.text === 'string' ? props.text : '';
      if (text && !(hideWhenBuilt && this.builtBridgeNames.has(hideWhenBuilt))) {
        talker.bubble = this.createSpeechBubble(talkerObj.x!, talkerObj.y!, text);
        talker.bubble.setVisible(false);
      }
      this.talkers.push(talker);
    });

    // --- Waypoints + wandering villagers (see updateWanderers()) ---
    // Roof plaques (purely visual) that tell the signed buildings apart.
    byType('decal').forEach((o) => {
      const texture = objectProperties(o).texture;
      if (typeof texture === 'string' && this.textures.exists(texture)) this.add.image(o.x!, o.y!, texture).setDepth(2);
    });

    byType('waypoint').forEach((o) => {
      const p = objectProperties(o);
      this.waypoints.set(o.name, { x: o.x!, y: o.y!, links: parseLinks(p.links), door: p.door === 'yes' });
    });
    byType('wanderer').forEach((o) => {
      const village = String(objectProperties(o).village ?? '');
      if (!village || this.clearedVillages.has(village)) {
        this.createWanderer(o, false);
      } else {
        const list = this.waitingWanderers.get(village) ?? [];
        list.push(o);
        this.waitingWanderers.set(village, list);
      }
    });

    const spawnPoints = byType('spawnPoint');
    const playerSpawn = spawnPoints.find((o) => o.name === this.spawnName) ?? spawnPoints[0];
    if (!playerSpawn) {
      console.warn(`No spawnPoint found on map "${this.mapKey}" (looked for "${this.spawnName}")`);
    }
    const spawnX = playerSpawn?.x ?? this.worldWidth / 2;
    const spawnY = playerSpawn?.y ?? this.worldHeight / 2;

    this.player = this.physics.add.sprite(spawnX, spawnY, 'player');
    this.player.setCollideWorldBounds(true);
    // Shrink the collision body a bit smaller than the 32x32 sprite so
    // the player can pass cleanly through a doorway without the corners
    // of a full-size hitbox catching on the adjacent wall tiles'
    // colliders (a very common tile-collision snag).
    this.player.body!.setSize(22, 22);
    this.physics.add.collider(this.player, structuresLayer);
    this.physics.add.collider(this.player, this.trees);
    this.physics.add.collider(this.player, this.props);
    this.physics.add.collider(this.player, this.rocks);

    this.facingIndicator = this.add.image(spawnX, spawnY - FACING_INDICATOR_DISTANCE, 'facing-indicator');
    this.facingIndicator.setDepth(5);
    this.player.setDepth(4);

    // --- Coins: one per Coin* object in the map — but coinTotal itself
    // is the fixed TOTAL_COINS constant, not "how many Coin objects
    // this particular map has", since coins are split across both maps
    // (9 on the field, 1 in the building) and the win condition needs
    // the true grand total regardless of which map is currently loaded.
    // collectedCoinNames (restored above from init data) determines
    // which ones actually spawn, so a coin picked up before a door
    // transition doesn't reappear when this map is rebuilt on the way
    // back.
    const coinObjects = byType('coin');
    this.coinTotal = TOTAL_COINS;
    this.coins = this.physics.add.group({ allowGravity: false });
    coinObjects.forEach((obj) => {
      if (this.collectedCoinNames.has(obj.name)) return;
      const coin = this.coins.create(obj.x!, obj.y!, 'coin') as Phaser.Physics.Arcade.Sprite;
      coin.name = obj.name; // so handleCoinCollected knows which one this was
      // A gentle bob so they read as collectible rather than scenery.
      this.tweens.add({
        targets: coin,
        y: obj.y! - 6,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    });
    this.physics.add.overlap(this.player, this.coins, this.handleCoinCollected, undefined, this);

    // Heart pickups — the group exists on every map (harmless if empty),
    // with enemies populating it at runtime via defeatEnemy().
    this.heartPickups = this.physics.add.group({ allowGravity: false });
    this.physics.add.overlap(this.player, this.heartPickups, this.handleHeartPickupCollected, undefined, this);

    // The hearts/coin/wood/stone readout lives in its own always-on-top
    // scene (HudScene) rather than here, so it survives this scene's
    // scene.restart() (door transitions, game over, level complete)
    // instead of flickering through a rebuild every time. Launched only
    // once — it's still running from a prior create() on every restart
    // after the first.
    if (!this.scene.isActive('HudScene')) {
      this.scene.launch('HudScene');
    }
    this.syncHud();

    // The player's own ranged shots — created before the enemies below
    // so an overlap with each can be wired up as soon as that enemy
    // exists (enemies are optional per-map, hence the checks there).
    this.playerProjectiles = this.physics.add.group();

    // --- Patrol enemies: spawn point + patrol range both come from the
    // map — a `zone` property on the enemySpawn object names which
    // patrolZone rectangle it should bounce within (so a map can define
    // more than one, each with its own independent zone), and moving/
    // resizing that zone in the map is all it takes to keep the enemy
    // in sync. Bounces within the zone in both x and y (rather than one
    // axis), which suits an open field better than a sidescroller's
    // left/right platform patrol.
    const patrolZones = byType('patrolZone');
    byType('enemySpawn')
      .filter((o) => objectProperties(o).kind === 'patrol')
      .forEach((patrolSpawn) => {
        const zoneName = objectProperties(patrolSpawn).zone;
        const patrolZone = patrolZones.find((z) => z.name === zoneName);
        if (!patrolZone) {
          console.warn(`Patrol enemy "${patrolSpawn.name}" on map "${this.mapKey}" has no matching patrolZone ("${zoneName}")`);
          return;
        }
        const bounds = patrolBoundsFromZone(
          patrolZone.x!,
          patrolZone.y!,
          patrolZone.width!,
          patrolZone.height!,
          ENEMY_HALF_SIZE,
          ENEMY_HALF_SIZE
        );
        if (this.defeatedEnemyNames.has(patrolSpawn.name)) return;
        const sprite = this.physics.add.sprite(patrolSpawn.x!, patrolSpawn.y!, 'enemy');
        this.tagVillageEnemy(sprite, patrolSpawn);
        sprite.setCollideWorldBounds(true);
        // Solid scenery (wells, crates, trees, buildings) blocks patrol enemies like it blocks the player.
        this.physics.add.collider(sprite, this.structuresLayer);
        this.physics.add.collider(sprite, this.trees);
        this.physics.add.collider(sprite, this.props);
        this.physics.add.collider(sprite, this.rocks);
        this.physics.add.collider(this.player, sprite, this.handlePlayerEnemyContact, undefined, this);
        this.physics.add.overlap(this.playerProjectiles, sprite, this.handlePlayerProjectileHitEnemy, undefined, this);
        this.patrolEnemies.push({
          sprite,
          bounds,
          velocity: { vx: -ENEMY_PATROL_SPEED, vy: ENEMY_PATROL_SPEED * 0.6 }
        });
      });

    // --- Turrets: stationary, aim and fire at the player when in range
    // — this logic (aimVelocity/shouldTurretFire) is 2D already, so it
    // carries over from the sidescroller unchanged. A map can define
    // any number of them (e.g. the field has one guarding the open
    // ground and a second guarding the far side of the river bridge);
    // each tracks its own fire cooldown via Phaser's per-object data
    // store, so multiple turrets never share — or block each other's —
    // cooldown.
    byType('enemySpawn')
      .filter((o) => objectProperties(o).kind === 'turret')
      .forEach((turretSpawn) => {
        if (this.defeatedEnemyNames.has(turretSpawn.name)) return;
        const turret = this.physics.add.sprite(turretSpawn.x!, turretSpawn.y!, 'enemy-yellow');
        this.tagVillageEnemy(turret, turretSpawn);
        turret.setImmovable(true);
        turret.setData('lastFireAt', -Infinity);
        this.physics.add.collider(this.player, turret, this.handlePlayerEnemyContact, undefined, this);
        this.physics.add.overlap(this.playerProjectiles, turret, this.handlePlayerProjectileHitEnemy, undefined, this);
        this.turrets.push(turret);
      });

    // --- Rainbow guardians: each patrols between two points (a narrow
    // patrolZone, same bounce-in-a-box mechanism as the regular patrol
    // enemy) until the player gets close, chases for a short distance,
    // then returns to right where it left off and resumes patrolling.
    // Also fires a fireball at the player when in range, independent of
    // which of those states it's currently in — see updateGuardian().
    // A guardian's enemySpawn object names its own patrolZone via a
    // `zone` property, since a map can have more than one of each.
    byType('enemySpawn')
      .filter((o) => objectProperties(o).kind === 'guardian')
      .forEach((guardianSpawn) => {
        const zoneName = objectProperties(guardianSpawn).zone;
        const guardianZone = patrolZones.find((z) => z.name === zoneName);
        if (!guardianZone) {
          console.warn(`Guardian "${guardianSpawn.name}" on map "${this.mapKey}" has no matching patrolZone ("${zoneName}")`);
          return;
        }
        const bounds = patrolBoundsFromZone(
          guardianZone.x!,
          guardianZone.y!,
          guardianZone.width!,
          guardianZone.height!,
          GUARDIAN_HALF_SIZE,
          GUARDIAN_HALF_SIZE
        );
        if (this.defeatedEnemyNames.has(guardianSpawn.name)) return;
        const sprite = this.physics.add.sprite(guardianSpawn.x!, guardianSpawn.y!, 'guardian');
        this.tagVillageEnemy(sprite, guardianSpawn);
        sprite.setCollideWorldBounds(true);
        sprite.setData('lastFireAt', -Infinity);
        // Guardians can't pass through buildings, trees, rocks or props.
        this.physics.add.collider(sprite, this.structuresLayer);
        this.physics.add.collider(sprite, this.trees);
        this.physics.add.collider(sprite, this.props);
        this.physics.add.collider(sprite, this.rocks);
        this.physics.add.collider(this.player, sprite, this.handlePlayerEnemyContact, undefined, this);
        this.physics.add.overlap(this.playerProjectiles, sprite, this.handlePlayerProjectileHitEnemy, undefined, this);
        this.guardians.push({
          sprite,
          bounds,
          velocity: { vx: GUARDIAN_PATROL_SPEED, vy: 0 },
          state: 'patrol',
          returnX: 0,
          returnY: 0
        });
      });

    this.projectiles = this.physics.add.group();
    this.physics.add.overlap(this.player, this.projectiles, this.handleProjectileHit, undefined, this);
    const destroyProjectile = (proj: ArcadeCallbackObject) => {
      (proj as Phaser.Physics.Arcade.Sprite).destroy();
    };
    // Both the turret's and the player's shots fly over water (the
    // bridge is already a gap in Structures, so it never blocked either
    // of them to begin with) — a processCallback returning false skips
    // collision resolution for just that one tile type, while walls,
    // rock, trees, and props still stop them as normal.
    const skipWaterTiles = (_proj: ArcadeCallbackObject, tile: ArcadeCallbackObject) =>
      (tile as Phaser.Tilemaps.Tile).index !== WATER_TILE_INDEX;
    this.physics.add.collider(this.projectiles, structuresLayer, destroyProjectile, skipWaterTiles, this);
    this.physics.add.collider(this.projectiles, this.trees, destroyProjectile);
    this.physics.add.collider(this.projectiles, this.props, destroyProjectile);
    this.physics.add.collider(this.projectiles, this.rocks, destroyProjectile);
    this.physics.add.collider(this.playerProjectiles, structuresLayer, destroyProjectile, skipWaterTiles, this);
    this.physics.add.collider(this.playerProjectiles, this.trees, destroyProjectile);
    this.physics.add.collider(this.playerProjectiles, this.props, destroyProjectile);
    this.physics.add.collider(this.playerProjectiles, this.rocks, destroyProjectile);

    // --- Doors: overlap zones that transition to another map, reading
    // where they lead entirely from the map's own data (see doors.ts).
    byType('door').forEach((doorObj) => {
      const target = doorTargetFromProperties(objectProperties(doorObj));
      if (!target) {
        console.warn(`Door "${doorObj.name}" on map "${this.mapKey}" is missing targetMap/targetSpawn`);
        return;
      }
      // Plain gaps between two outdoor areas (e.g. the field/desert
      // crossing) don't get the door graphic — that's a building
      // threshold image, and looks wrong floating in an open gap in a
      // rock wall. The transition itself still works either way.
      if (objectProperties(doorObj).hideVisual !== 'true') {
        this.add.image(doorObj.x! + doorObj.width! / 2, doorObj.y! + 28, 'door').setDepth(1);
      }
      const zone = this.add.zone(doorObj.x!, doorObj.y!, doorObj.width!, doorObj.height!).setOrigin(0, 0);
      this.physics.add.existing(zone, true);
      this.physics.add.overlap(this.player, zone, () => this.handleDoorOverlap(target), undefined, this);
      this.doorZones.push({ zone, mapKey: target.mapKey, spawnName: target.spawnName });
    });

    // --- Bridge sites: where a bridge across a river can be built. A
    // map can define any number (the field has one; the desert has
    // two). Nothing is carved into the tile layers at load time (see
    // scripts/generate_maps.py) — each river is solid water there just
    // like everywhere else until the player actually builds a bridge.
    // If a given site was already built earlier this run, apply that
    // immediately since the map has just been rebuilt from scratch;
    // otherwise show its dashed marker and start watching for the
    // player to walk up to it (see updateBridgeSites()).
    byType('bridgeSite').forEach((bridgeSiteObj) => {
      const width = bridgeSiteObj.width!;
      const height = bridgeSiteObj.height!;
      // Pad whichever axis actually reaches dry land: a wide, short
      // site (the field's bridge, the desert's branch bridge) is
      // crossed east-west, so padding left/right extends onto the
      // banks; a tall, narrow site (the desert's main bridge, crossing
      // a river several rows thick) is crossed north-south instead, so
      // padding needs to be up/down instead — padding the wrong axis
      // would extend the marker along the river itself, never reaching
      // sand at all.
      const wider = width >= height;
      const extraWidth = wider ? BRIDGE_MARKER_EXTRA_TILES * map.tileWidth : 0;
      const extraHeight = wider ? 0 : BRIDGE_MARKER_EXTRA_TILES * map.tileHeight;
      const site: BridgeSite = {
        name: bridgeSiteObj.name,
        x: bridgeSiteObj.x!,
        y: bridgeSiteObj.y!,
        width,
        height,
        col: Math.floor(bridgeSiteObj.x! / map.tileWidth),
        row: Math.floor(bridgeSiteObj.y! / map.tileHeight),
        tileSpan: Math.round(width / map.tileWidth),
        rowSpan: Math.round(height / map.tileHeight),
        markerBounds: {
          x: bridgeSiteObj.x! - extraWidth,
          y: bridgeSiteObj.y! - extraHeight,
          width: width + extraWidth * 2,
          height: height + extraHeight * 2
        },
        wasInSite: false
      };
      this.bridgeSites.push(site);
      if (this.builtBridgeNames.has(site.name)) {
        this.revealBridgeTiles(site);
      } else {
        this.createBridgeMarker(site);
      }
    });

    // Camera follows the player — unless the whole map already fits
    // within the view (e.g. the small building interior), in which case
    // following would just pin the map into a corner determined by
    // wherever the player happens to spawn. Centering it instead keeps
    // it clear of the fixed HUD elements (hearts etc.) in the corner.
    //
    // Camera.setBounds clamps any scroll/centerOn position so the
    // camera's view never shows anything outside those bounds — if the
    // bounds were just the map's own (small) rectangle, that clamp
    // would immediately undo centerOn and pin the view back into a
    // corner, which is exactly what was happening before this padded
    // the bounds out to (at least) the viewport's own size, centered on
    // the map. With bounds that size, centering the map is a valid,
    // unclamped camera position.
    this.layoutCamera();
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.scale.on('resize', this.layoutCamera, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.layoutCamera, this));

    // Input: arrow keys + WASD to move, Space to slash, F to shoot,
    // plus the on-screen joystick and the two attack buttons.
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = {
      left: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      up: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      down: this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S)
    };
    this.attackKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.rangedKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.touch = createTouchControls();
    // The on-screen joystick is held by one finger, so allow extra touch pointers for tapping dialog buttons.
    this.input.addPointer(2);

    // The level itself is fully built at this point. Audio is loaded
    // and started as a separate, independent load pass from here on.
    this.levelMusicKey =
      (propsToMap(map.properties as { name: string; value: unknown }[] | undefined).music as string) || null;
    this.loadAudioThenPlayMusic();
  }

  /**
   * Loads sound effects plus whichever background track the map named
   * (via levelMusicKey), then starts it looping once loaded. Kept fully
   * separate from the level's own loading so a problem here — including
   * an environment that doesn't support playable audio at all — can
   * never affect the level.
   */
  private loadAudioThenPlayMusic(): void {
    try {
      this.load.audio('arrow', 'assets/audio/arrow.wav');
      this.load.audio('hit', 'assets/audio/hit.wav');
      if (this.levelMusicKey) {
        this.load.audio(this.levelMusicKey, `assets/audio/${this.levelMusicKey}.wav`);
      }

      this.load.once('complete', () => {
        if (!this.levelMusicKey || !this.cache.audio.exists(this.levelMusicKey)) return;
        try {
          this.bgMusic = this.sound.add(this.levelMusicKey, { loop: true, volume: 0.3 });
          this.bgMusic.play();
        } catch (e) {
          console.warn('Background music failed to start:', e);
        }
      });
      this.load.start();
    } catch (e) {
      console.warn('Audio failed to load:', e);
    }
  }

  update(): void {
    if (this.isRunEnded || this.bridgeDialogOpen) return;

    // Analog joystick (continuous vector) takes priority when it's
    // pushed past a small deadzone — speed scales with how far it's
    // tilted. Otherwise fall back to keyboard, which is always
    // full-speed in whichever of 8 directions is held.
    const JOY_DEADZONE = 0.15;
    const joyMagnitude = Math.hypot(this.touch.x, this.touch.y);

    let velocity: { x: number; y: number };
    if (joyMagnitude > JOY_DEADZONE) {
      velocity = { x: this.touch.x * PLAYER_SPEED, y: this.touch.y * PLAYER_SPEED };
    } else {
      const left = this.cursors.left.isDown || this.wasd.left.isDown;
      const right = this.cursors.right.isDown || this.wasd.right.isDown;
      const up = this.cursors.up.isDown || this.wasd.up.isDown;
      const down = this.cursors.down.isDown || this.wasd.down.isDown;
      const dx = (right ? 1 : 0) - (left ? 1 : 0);
      const dy = (down ? 1 : 0) - (up ? 1 : 0);
      velocity = normalizeMovementVector(dx, dy, PLAYER_SPEED);
    }
    // Skip applying input-driven velocity/facing while a knockback is
    // still in effect, so the impulse from damagePlayer() isn't
    // instantly overwritten the very next frame — Arcade bodies keep
    // whatever velocity they were last given, so simply not calling
    // setVelocity() here is enough to let the knockback play out.
    if (this.time.now >= this.knockbackUntil) {
      this.player.setVelocity(velocity.x, velocity.y);
      this.facing = facingFromVelocity(velocity.x, velocity.y, this.facing);
    }
    const offset = facingIndicatorOffset(this.facing, FACING_INDICATOR_DISTANCE);
    this.facingIndicator.setPosition(this.player.x + offset.x, this.player.y + offset.y);
    this.facingIndicator.setAngle(facingRotationDegrees(this.facing));

    const attackPressed = Phaser.Input.Keyboard.JustDown(this.attackKey) || this.touch.attackRequested;
    this.touch.attackRequested = false;
    if (attackPressed) {
      this.performAttack();
    }

    const rangedPressed = Phaser.Input.Keyboard.JustDown(this.rangedKey) || this.touch.rangedRequested;
    this.touch.rangedRequested = false;
    if (rangedPressed) {
      this.performRangedAttack();
    }

    // Patrol enemies: bounce back and forth within their zone. Each is
    // skipped once defeated (body disabled by defeatEnemy()).
    this.patrolEnemies.forEach((enemy) => {
      if (!enemy.sprite.body || !enemy.sprite.body.enable) return;
      const next = nextPatrolVelocity(enemy.sprite.x, enemy.sprite.y, enemy.bounds, enemy.velocity.vx, enemy.velocity.vy);
      // Bounce off scenery too: if it's pressed against a tree/wall/well, turn around on that axis.
      const touching = (enemy.sprite.body as Phaser.Physics.Arcade.Body).touching;
      if ((touching.left && next.vx < 0) || (touching.right && next.vx > 0)) next.vx = -next.vx;
      if ((touching.up && next.vy < 0) || (touching.down && next.vy > 0)) next.vy = -next.vy;
      // Wedged between scenery (circle colliders don't report `touching`): if it
      // barely moved in the last 300ms, pick a new heading.
      if (enemy.lastCheck === undefined || this.time.now - enemy.lastCheck >= 300) {
        if (enemy.lastCheck !== undefined && Math.hypot(enemy.sprite.x - (enemy.lastX ?? 0), enemy.sprite.y - (enemy.lastY ?? 0)) < 4) {
          const ang = Math.random() * Math.PI * 2;
          next.vx = Math.cos(ang) * ENEMY_PATROL_SPEED;
          next.vy = Math.sin(ang) * ENEMY_PATROL_SPEED;
        }
        enemy.lastX = enemy.sprite.x;
        enemy.lastY = enemy.sprite.y;
        enemy.lastCheck = this.time.now;
      }
      enemy.velocity = next;
      enemy.sprite.setVelocity(next.vx, next.vy);
      // Hard clamp as a safety net so it can never drift outside the
      // zone even for a frame, regardless of velocity/timestep rounding.
      const clamped = clampToPatrolBounds(enemy.sprite.x, enemy.sprite.y, enemy.bounds);
      enemy.sprite.setPosition(clamped.x, clamped.y);
    });

    // Turrets: face the player and fire when in range. Each is skipped
    // once defeated (body disabled by defeatEnemy()).
    this.turrets.forEach((turret) => {
      if (turret.body && turret.body.enable) {
        this.updateTurret(turret);
      }
    });

    // Rainbow guardians: patrol/chase/return state machine, plus their
    // own fire attack. Each is skipped once defeated.
    this.guardians.forEach((guardian) => {
      if (guardian.sprite.body && guardian.sprite.body.enable) {
        this.updateGuardian(guardian);
      }
    });

    // Clean up projectiles that have drifted off the world.
    const cleanupOffWorld = (child: Phaser.GameObjects.GameObject) => {
      const projectile = child as Phaser.Physics.Arcade.Sprite;
      if (
        projectile.x < -50 ||
        projectile.x > this.worldWidth + 50 ||
        projectile.y < -50 ||
        projectile.y > this.worldHeight + 50
      ) {
        projectile.destroy();
      }
    };
    this.projectiles.getChildren().forEach(cleanupOffWorld);
    this.playerProjectiles.getChildren().forEach(cleanupOffWorld);

    this.updateBridgeSites();
    this.updateTalkers();
    this.updateWanderers();
    this.updateEnemyCounter();
  }

  /** While the player is inside a town that still has enemies, shows how many are left. */
  private updateEnemyCounter(): void {
    const zone = this.villageZones.find((z) => z.rect.contains(this.player.x, this.player.y));
    const left = zone ? (this.villageEnemiesLeft.get(zone.village) ?? 0) : 0;
    if (!zone || left <= 0) {
      this.enemyCounterText?.setVisible(false);
      return;
    }
    if (!this.enemyCounterText) {
      this.enemyCounterText = this.add
        .text(0, 0, '', {
          fontSize: '16px',
          color: '#ffffff',
          backgroundColor: '#000000aa',
          padding: { x: 10, y: 6 }
        })
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(24);
    }
    this.enemyCounterText
      .setText(`${zone.label}: ${left} ${left === 1 ? 'enemy' : 'enemies'} left`)
      .setPosition(this.scale.width / 2, 48)
      .setVisible(true);
  }

  /** Marks an enemy as belonging to a village (so beating it counts toward clearing that village). */
  private tagVillageEnemy(sprite: Phaser.Physics.Arcade.Sprite, spawn: Phaser.Types.Tilemaps.TiledObject): void {
    const village = objectProperties(spawn).village;
    if (typeof village !== 'string') return;
    sprite.setData('village', village);
    sprite.setData('enemyName', spawn.name);
  }

  /** Creates one wandering villager from its map object; `fadeIn` is for ones arriving mid-game. */
  private createWanderer(o: Phaser.Types.Tilemaps.TiledObject, fadeIn: boolean): void {
    const p = objectProperties(o);
    const sprite = this.physics.add.sprite(o.x!, o.y!, 'npc').setDepth(3);
    if (typeof p.tint === 'number') sprite.setTint(p.tint);
    if (fadeIn) {
      sprite.setAlpha(0);
      this.tweens.add({ targets: sprite, alpha: 1, duration: 800 });
    }
    const text = typeof p.text === 'string' ? p.text : '';
    const bubble = text ? this.createSpeechBubble(o.x!, o.y!, text) : undefined;
    bubble?.setVisible(false);
    this.wanderers.push({
      sprite,
      bubble,
      bubbleOffset: bubble ? bubble.y - o.y! : 0,
      current: typeof p.start === 'string' ? p.start : '',
      target: undefined,
      previous: undefined,
      pauseUntil: 0,
      inside: false,
      ignoreBlockUntil: 0
    });
  }

  /** Records a village enemy as beaten for good; the last one down clears the village. */
  private recordVillageEnemyDefeated(enemy: Phaser.Physics.Arcade.Sprite): void {
    const village = enemy.getData('village') as string | undefined;
    const name = enemy.getData('enemyName') as string | undefined;
    if (!village || !name || this.defeatedEnemyNames.has(name)) return;
    this.defeatedEnemyNames.add(name);
    const left = (this.villageEnemiesLeft.get(village) ?? 1) - 1;
    this.villageEnemiesLeft.set(village, left);
    if (left <= 0) this.onVillageCleared(village);
  }

  /** The villagers come back out, and a banner says so. */
  private onVillageCleared(village: string): void {
    if (this.clearedVillages.has(village)) return;
    this.clearedVillages.add(village);
    (this.waitingWanderers.get(village) ?? []).forEach((o) => this.createWanderer(o, true));
    this.waitingWanderers.delete(village);
    // Reward: clearing a town adds a bonus heart (max health grows via maxHealthUnits()) and fills it.
    this.healthUnits = Math.min(this.maxHealthUnits(), this.healthUnits + HEART_HEAL_UNITS);
    this.syncHud();
    this.showBanner(`${VILLAGE_NAMES[village] ?? village} is safe! The villagers are coming back out. +1 heart!`);
  }

  /** A short message across the top of the screen that fades away. */
  private showBanner(message: string): void {
    const text = this.add
      .text(this.scale.width / 2, 72, message, {
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#000000aa',
        padding: { x: 12, y: 8 },
        align: 'center',
        wordWrap: { width: Math.min(560, this.scale.width - 40) }
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(25);
    this.tweens.add({ targets: text, alpha: 0, delay: 3500, duration: 800, onComplete: () => text.destroy() });
  }

  /**
   * Walks each villager node to node along the waypoint graph. They stop
   * (and show their bubble) while the player is nearby, and linger a moment
   * at door nodes as if popping in and out of the building.
   */
  private updateWanderers(): void {
    const speed = WANDERER_SPEED;
    for (const [index, w] of this.wanderers.entries()) {
      const sprite = w.sprite;
      if (w.inside) w.bubble?.setVisible(false);
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      if (w.inside) {
        // Out of sight in a building: wait, then step back out of the door.
        if (this.time.now < w.pauseUntil) continue;
        w.inside = false;
        sprite.setVisible(true);
        this.tweens.add({ targets: sprite, alpha: 1, duration: 200 });
        w.pauseUntil = this.time.now + 300;
      }
      const near = Math.hypot(this.player.x - sprite.x, this.player.y - sprite.y) <= NPC_INTERACTION_RANGE;
      w.bubble?.setVisible(near);
      if (w.bubble) w.bubble.setPosition(sprite.x, sprite.y + w.bubbleOffset);
      if (near || this.time.now < w.pauseUntil) {
        body.setVelocity(0, 0);
        continue;
      }
      if (!w.target) {
        const here = this.waypoints.get(w.current);
        const next = here ? nextWaypoint(here.links, w.previous, Math.random()) : undefined;
        if (!next || !this.waypoints.has(next)) {
          w.pauseUntil = this.time.now + 1000;
          continue;
        }
        w.target = next;
      }
      const node = this.waypoints.get(w.target)!;
      // Walk in a lane to one side of the road (never at a door, which is a single doorway).
      const from = this.waypoints.get(w.current);
      let goal = { x: node.x, y: node.y };
      if (from && !node.door && !from.door) {
        const len = Math.hypot(node.x - from.x, node.y - from.y) || 1;
        goal = {
          x: node.x - ((node.y - from.y) / len) * WANDERER_LANE,
          y: node.y + ((node.x - from.x) / len) * WANDERER_LANE
        };
      }
      const dx = goal.x - sprite.x;
      const dy = goal.y - sprite.y;
      // Don't walk into another villager: wait if one is right in front of us
      // (head-on pairs break the tie by number). A long wait is waved through
      // so two villagers can never block each other for good.
      const dist = Math.hypot(dx, dy) || 1;
      const hx = dx / dist;
      const hy = dy / dist;
      const blocker = this.wanderers.some((o, j) => {
        if (j === index || o.inside) return false;
        const ox = o.sprite.x - sprite.x;
        const oy = o.sprite.y - sprite.y;
        if (Math.hypot(ox, oy) >= WANDERER_SPACING || ox * hx + oy * hy <= 0) return false;
        if (Math.abs(ox * hy - oy * hx) > WANDERER_LANE * 1.5) return false;
        const ov = (o.sprite.body as Phaser.Physics.Arcade.Body).velocity;
        const headOn = -ox * ov.x - oy * ov.y > 0;
        return headOn ? index > j : true;
      });
      if (blocker && this.time.now >= w.ignoreBlockUntil) {
        if (w.waitSince === undefined) w.waitSince = this.time.now;
        if (this.time.now - w.waitSince > 2000) {
          w.ignoreBlockUntil = this.time.now + 1500;
          w.waitSince = undefined;
        }
        body.setVelocity(0, 0);
        continue;
      }
      w.waitSince = undefined;
      if (Math.hypot(dx, dy) <= 3) {
        sprite.setPosition(goal.x, goal.y);
        body.setVelocity(0, 0);
        w.previous = w.current;
        w.current = w.target;
        w.target = undefined;
        if (node.door) {
          // Reached a door: slip inside and vanish for a few seconds.
          w.inside = true;
          w.pauseUntil = this.time.now + 3000 + Math.random() * 4000;
          w.bubble?.setVisible(false);
          this.tweens.add({ targets: sprite, alpha: 0, duration: 200, onComplete: () => { if (w.inside) sprite.setVisible(false); } });
        } else {
          w.pauseUntil = this.time.now + (Math.random() < 0.25 ? 800 : 0);
        }
        continue;
      }
      const v = aimVelocity(dx, dy, speed);
      body.setVelocity(v.x, v.y);
    }
  }

  /** Shows each talker's speech bubble only while the player is standing close to it. */
  private updateTalkers(): void {
    for (const talker of this.talkers) {
      if (!talker.bubble) continue;
      const distance = Math.hypot(this.player.x - talker.x, this.player.y - talker.y);
      talker.bubble.setVisible(distance <= NPC_INTERACTION_RANGE);
    }
  }

  /**
   * Runs one guardian's patrol/chase/return state machine (see
   * guardian.ts for the actual transition rules) and its fire attack.
   * Firing happens independent of state — like a turret, just mobile —
   * so it's checked here every frame regardless of what nextGuardianState
   * decides.
   */
  private updateGuardian(guardian: {
    sprite: Phaser.Physics.Arcade.Sprite;
    bounds: PatrolBounds;
    velocity: { vx: number; vy: number };
    state: GuardianState;
    returnX: number;
    returnY: number;
    returnStartedAt?: number;
  }): void {
    const sprite = guardian.sprite;

    const dxPlayer = this.player.x - sprite.x;
    const dyPlayer = this.player.y - sprite.y;
    const distanceToPlayer = Math.hypot(dxPlayer, dyPlayer);

    if (this.time.now - this.sceneCreatedAt >= ENEMY_FIRE_GRACE_MS) {
      const lastFireAt = sprite.getData('lastFireAt') as number;
      if (shouldTurretFire(distanceToPlayer, GUARDIAN_FIRE_RANGE, this.time.now, lastFireAt, GUARDIAN_FIRE_COOLDOWN_MS)) {
        this.fireProjectile(sprite, dxPlayer, dyPlayer, 'fireball', FIRE_PROJECTILE_SPEED);
        sprite.setData('lastFireAt', this.time.now);
      }
    }

    // Distance from wherever the chase began — while chasing, this is
    // "how far it's strayed from its post"; while returning, the same
    // number is "how close it's gotten back", since the chase's start
    // point doubles as the return target.
    const distanceFromChaseStart = Math.hypot(sprite.x - guardian.returnX, sprite.y - guardian.returnY);

    // Only notice (or keep chasing) the player with a clear line between
    // them — a guardian never chases through, or around, a building.
    const canSee = this.hasLineOfSight(sprite.x, sprite.y, this.player.x, this.player.y);
    const nextState = nextGuardianState(
      guardian.state,
      canSee ? distanceToPlayer : Infinity,
      GUARDIAN_CHASE_TRIGGER_RANGE,
      distanceFromChaseStart,
      GUARDIAN_MAX_CHASE_DISTANCE,
      distanceFromChaseStart,
      GUARDIAN_RETURN_ARRIVE_THRESHOLD
    );
    if (nextState !== guardian.state) {
      if (nextState === 'chase') {
        // Remember where it was patrolling from — this is where it'll
        // head back to once the chase ends.
        guardian.returnX = sprite.x;
        guardian.returnY = sprite.y;
      }
      guardian.state = nextState;
    }
    if (guardian.state === 'chase' && !canSee) guardian.state = 'return';
    if (guardian.state === 'return') {
      guardian.returnStartedAt ??= this.time.now;
      // Boxed in behind scenery for too long: just go back to the post.
      if (this.time.now - guardian.returnStartedAt > 3000) {
        sprite.setPosition(guardian.returnX, guardian.returnY);
        guardian.state = 'patrol';
      }
    }
    if (guardian.state !== 'return') guardian.returnStartedAt = undefined;

    if (guardian.state === 'patrol') {
      const next = nextPatrolVelocity(sprite.x, sprite.y, guardian.bounds, guardian.velocity.vx, guardian.velocity.vy);
      guardian.velocity = next;
      sprite.setVelocity(next.vx, next.vy);
      const clamped = clampToPatrolBounds(sprite.x, sprite.y, guardian.bounds);
      sprite.setPosition(clamped.x, clamped.y);
    } else if (guardian.state === 'chase') {
      const velocity = aimVelocity(dxPlayer, dyPlayer, GUARDIAN_CHASE_SPEED);
      sprite.setVelocity(velocity.x, velocity.y);
    } else {
      // return
      const velocity = aimVelocity(guardian.returnX - sprite.x, guardian.returnY - sprite.y, GUARDIAN_CHASE_SPEED);
      sprite.setVelocity(velocity.x, velocity.y);
    }
  }

  /** True when no wall/water tile of the structures layer lies on the straight line between the two points. */
  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tile = this.structuresLayer.getTileAtWorldXY(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      if (tile && tile.index !== -1) return false;
    }
    return true;
  }

  /**
   * Turns the turret to face the player and fires a projectile aimed at
   * them, on cooldown — but never within ENEMY_FIRE_GRACE_MS of this
   * scene having loaded, so walking through a door (or starting fresh)
   * always gives a moment to react before anything can shoot at you.
   * Each turret tracks its own "lastFireAt" via Phaser's per-object data
   * store, so multiple turrets on the same map fire independently
   * rather than sharing one cooldown.
   */
  private updateTurret(turret: Phaser.Physics.Arcade.Sprite): void {
    const dx = this.player.x - turret.x;
    const dy = this.player.y - turret.y;
    const distance = Math.hypot(dx, dy);
    turret.setFlipX(dx < 0);

    if (this.time.now - this.sceneCreatedAt < ENEMY_FIRE_GRACE_MS) return;

    // Only fire when the turret is on screen, so the player is never shot
    // by something they can't see.
    if (!isInView(turret.x, turret.y, this.cameras.main.worldView)) return;

    const lastFireAt = turret.getData('lastFireAt') as number;
    if (shouldTurretFire(distance, ENEMY2_RANGE, this.time.now, lastFireAt, ENEMY2_FIRE_COOLDOWN_MS)) {
      this.fireProjectile(turret, dx, dy);
      turret.setData('lastFireAt', this.time.now);
    }
  }

  /** Fires a projectile from `source` toward (dx, dy), used by both turrets (defaults) and the guardian (a faster fireball). */
  private fireProjectile(
    source: Phaser.Physics.Arcade.Sprite,
    dx: number,
    dy: number,
    textureKey: string = 'projectile',
    speed: number = PROJECTILE_SPEED
  ): void {
    const projectile = this.projectiles.create(source.x, source.y, textureKey) as Phaser.Physics.Arcade.Sprite;
    const velocity = aimVelocity(dx, dy, speed);
    projectile.setVelocity(velocity.x, velocity.y);
    this.playSound('arrow', { volume: 0.5 });

    this.time.delayedCall(4000, () => {
      if (projectile.active) projectile.destroy();
    });
  }

  private handleProjectileHit(
    _playerObj: ArcadeCallbackObject,
    projectileObj: ArcadeCallbackObject
  ): void {
    (projectileObj as Phaser.Physics.Arcade.Sprite).destroy();
    this.damagePlayer();
  }

  /** Collects a coin: removes it with a little pop, updates the counter, and checks for level completion. */
  private handleCoinCollected(
    _playerObj: ArcadeCallbackObject,
    coinObj: ArcadeCallbackObject
  ): void {
    const coin = coinObj as Phaser.Physics.Arcade.Sprite;
    if (!coin.active || !coin.body) return;

    coin.body.enable = false; // stop it triggering this overlap again mid-tween
    this.collectedCoinNames.add(coin.name);
    this.coinsCollected = this.collectedCoinNames.size;
    this.syncHud();

    this.tweens.add({
      targets: coin,
      scale: 1.6,
      alpha: 0,
      duration: 200,
      onComplete: () => coin.destroy()
    });

    if (this.coinTotal > 0 && this.coinsCollected >= this.coinTotal) {
      this.triggerLevelComplete();
    }
  }

  /**
   * Any contact with either enemy damages the player — walking into one
   * doesn't defeat it (there's no jump/stomp mechanic here, unlike the
   * sidescroller); use the slash attack (performAttack) instead. Also
   * knocks the player back away from whichever enemy they touched.
   */
  private handlePlayerEnemyContact(
    _playerObj: ArcadeCallbackObject,
    enemyObj: ArcadeCallbackObject
  ): void {
    const enemy = enemyObj as Phaser.Physics.Arcade.Sprite;
    this.damagePlayer({ x: enemy.x, y: enemy.y });
  }

  /**
   * Damages the player (subject to the usual invulnerability cooldown).
   * If knockbackFrom is given, also shoves the player away from that
   * point — used for enemy contact, but not projectile hits, which
   * don't carry a "direction" in the same way.
   */
  private damagePlayer(knockbackFrom?: { x: number; y: number }): void {
    if (!hasCooldownElapsed(this.time.now, this.lastDamageAt, DAMAGE_COOLDOWN_MS)) return;
    this.lastDamageAt = this.time.now;

    this.healthUnits = applyDamage(this.healthUnits, 1);
    this.syncHud();
    this.playSound('hit', { volume: 0.5 });

    this.player.setTintFill(0xffffff);
    this.time.delayedCall(120, () => this.player.clearTint());

    if (knockbackFrom) {
      const velocity = aimVelocity(this.player.x - knockbackFrom.x, this.player.y - knockbackFrom.y, KNOCKBACK_SPEED);
      this.player.setVelocity(velocity.x, velocity.y);
      this.knockbackUntil = this.time.now + KNOCKBACK_DURATION_MS;
    }

    if (isDepleted(this.healthUnits)) {
      this.triggerGameOver();
    }
  }

  /**
   * Swings a short-range slash in whichever direction the player is
   * currently facing (reusing facingIndicatorOffset from movement.ts to
   * place the hit point, so the attack always lines up with the facing
   * indicator). On cooldown; any enemy within ATTACK_HIT_RADIUS of that
   * point is defeated.
   */
  private performAttack(): void {
    if (!hasCooldownElapsed(this.time.now, this.lastAttackAt, ATTACK_COOLDOWN_MS)) return;
    this.lastAttackAt = this.time.now;

    const offset = facingIndicatorOffset(this.facing, ATTACK_REACH);
    const hitX = this.player.x + offset.x;
    const hitY = this.player.y + offset.y;
    this.showAttackEffect(hitX, hitY);

    [...this.patrolEnemies.map((e) => e.sprite), ...this.turrets, ...this.guardians.map((g) => g.sprite)].forEach((enemy) => {
      if (
        enemy &&
        enemy.body &&
        enemy.body.enable &&
        isWithinAttackRange(hitX, hitY, enemy.x, enemy.y, ATTACK_HIT_RADIUS)
      ) {
        this.defeatEnemy(enemy);
      }
    });

    this.trees.getChildren().forEach((child) => {
      const tree = child as Phaser.Physics.Arcade.Sprite;
      if (
        tree.active &&
        tree.body &&
        tree.body.enable &&
        isWithinAttackRange(hitX, hitY, tree.x, tree.y, ATTACK_HIT_RADIUS)
      ) {
        this.handleTreeHit(tree);
      }
    });

    this.rocks.getChildren().forEach((child) => {
      const rock = child as Phaser.Physics.Arcade.Sprite;
      if (
        rock.active &&
        rock.body &&
        rock.body.enable &&
        isWithinAttackRange(hitX, hitY, rock.x, rock.y, ATTACK_HIT_RADIUS)
      ) {
        this.handleRockHit(rock);
      }
    });
  }

  /** Draws the slash sprite at the hit point, rotated to match facing, and fades it out quickly. */
  private showAttackEffect(x: number, y: number): void {
    const effect = this.add.image(x, y, 'slash');
    effect.setAngle(facingRotationDegrees(this.facing));
    effect.setScale(ATTACK_EFFECT_SCALE);
    effect.setDepth(6);
    this.tweens.add({
      targets: effect,
      alpha: 0,
      scale: ATTACK_EFFECT_SCALE * 1.3,
      duration: ATTACK_EFFECT_DURATION_MS,
      onComplete: () => effect.destroy()
    });
  }

  /**
   * Defeats an enemy struck by the slash: stops it moving, disables its
   * body (so it can no longer damage the player or, for the turret,
   * keep firing), and fades it out. Guards against a missing body —
   * Phaser can null it out around a scene teardown (e.g. a door
   * transition), and a stray physics callback landing in that gap
   * shouldn't crash the frame.
   */
  private defeatEnemy(enemy: Phaser.Physics.Arcade.Sprite): void {
    if (!enemy || !enemy.body) return;
    const dropX = enemy.x;
    const dropY = enemy.y;
    enemy.setVelocity(0, 0);
    enemy.body.enable = false;
    this.recordVillageEnemyDefeated(enemy);
    this.playSound('hit', { volume: 0.4 });
    this.tweens.add({
      targets: enemy,
      alpha: 0,
      duration: ENEMY_DEATH_FADE_MS,
      onComplete: () => enemy.setVisible(false)
    });

    if (shouldDropHeart(Math.random(), HEART_DROP_CHANCE)) {
      this.spawnHeartPickup(dropX, dropY);
    }
  }

  /** Drops a collectible heart at (x, y) — walking over it restores HEART_HEAL_UNITS, capped at max health. */
  private spawnHeartPickup(x: number, y: number): void {
    const pickup = this.heartPickups.create(x, y, 'heart-full') as Phaser.Physics.Arcade.Sprite;
    this.tweens.add({
      targets: pickup,
      y: y - 6,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  /** Collects a dropped heart: removes it and restores health (no-op, health-wise, if already full — but the pickup still disappears). */
  private handleHeartPickupCollected(
    _playerObj: ArcadeCallbackObject,
    pickupObj: ArcadeCallbackObject
  ): void {
    const pickup = pickupObj as Phaser.Physics.Arcade.Sprite;
    if (!pickup.active) return;
    pickup.destroy();
    this.healthUnits = applyHealing(this.healthUnits, HEART_HEAL_UNITS, this.maxHealthUnits());
    this.syncHud();
    this.playSound('hit', { volume: 0.3 });
  }

  /**
   * Registers one chop against a tree: shakes it every hit, and on the
   * TREE_HITS_TO_CHOP-th hit, disables its body (so the player isn't
   * still blocked by a tree that's visibly falling), fades it out,
   * awards 1 wood, and records its name in choppedTreeNames so it
   * doesn't grow back if this map is rebuilt later (a door transition).
   */
  private handleTreeHit(tree: Phaser.Physics.Arcade.Sprite): void {
    const hitsRemaining = (tree.getData('hitsRemaining') as number) - 1;
    tree.setData('hitsRemaining', hitsRemaining);

    this.tweens.add({
      targets: tree,
      angle: TREE_SHAKE_ANGLE,
      duration: TREE_SHAKE_DURATION_MS,
      yoyo: true,
      repeat: 3,
      onComplete: () => tree.setAngle(0)
    });

    if (hitsRemaining > 0) return;

    tree.body!.enable = false;
    this.choppedTreeNames.add(tree.name);
    this.woodCount += 1;
    this.syncHud();
    this.playSound('hit', { volume: 0.4 });

    this.tweens.add({
      targets: tree,
      alpha: 0,
      delay: TREE_FADE_DELAY_MS,
      duration: TREE_FADE_DURATION_MS,
      onComplete: () => tree.destroy()
    });
  }

  /** Same idea as handleTreeHit, but for rocks: more hits, yields stone instead of wood. */
  private handleRockHit(rock: Phaser.Physics.Arcade.Sprite): void {
    const hitsRemaining = (rock.getData('hitsRemaining') as number) - 1;
    rock.setData('hitsRemaining', hitsRemaining);

    this.tweens.add({
      targets: rock,
      angle: ROCK_SHAKE_ANGLE,
      duration: ROCK_SHAKE_DURATION_MS,
      yoyo: true,
      repeat: 4,
      onComplete: () => rock.setAngle(0)
    });

    if (hitsRemaining > 0) return;

    rock.body!.enable = false;
    this.choppedRockNames.add(rock.name);
    this.stoneCount += 1;
    this.syncHud();
    this.playSound('hit', { volume: 0.4 });

    this.tweens.add({
      targets: rock,
      alpha: 0,
      delay: ROCK_FADE_DELAY_MS,
      duration: ROCK_FADE_DURATION_MS,
      onComplete: () => rock.destroy()
    });
  }

  /**
   * Fires a shot in whichever direction the player is currently facing
   * — reuses facingIndicatorOffset the same way the melee attack does,
   * just at projectile speed instead of a short reach, so it's really
   * the same "aim from facing" trick as the turret's aimVelocity, just
   * with a fixed direction instead of aiming at a target. On cooldown.
   */
  private performRangedAttack(): void {
    if (!hasCooldownElapsed(this.time.now, this.lastRangedAt, RANGED_COOLDOWN_MS)) return;
    this.lastRangedAt = this.time.now;

    const velocity = facingIndicatorOffset(this.facing, RANGED_PROJECTILE_SPEED);
    const projectile = this.playerProjectiles.create(this.player.x, this.player.y, 'projectile') as Phaser.Physics.Arcade.Sprite;
    projectile.setVelocity(velocity.x, velocity.y);
    this.playSound('arrow', { volume: 0.4 });

    this.time.delayedCall(3000, () => {
      if (projectile.active) projectile.destroy();
    });
  }

  /** A player-fired shot hit an enemy: destroys the shot and defeats that enemy, same as a landed slash. */
  private handlePlayerProjectileHitEnemy(
    projectileObj: ArcadeCallbackObject,
    enemyObj: ArcadeCallbackObject
  ): void {
    // Arcade swaps the callback arguments when a sprite is overlapped against a
    // group, so don't trust the order: the projectile is whichever one is in the group.
    const aIsProjectile = this.playerProjectiles.contains(projectileObj as Phaser.GameObjects.GameObject);
    const projectile = (aIsProjectile ? projectileObj : enemyObj) as Phaser.Physics.Arcade.Sprite;
    const enemy = (aIsProjectile ? enemyObj : projectileObj) as Phaser.Physics.Arcade.Sprite;
    if (!enemy.body || !enemy.body.enable) return; // already defeated (or torn down), ignore
    projectile.destroy();
    this.defeatEnemy(enemy);
  }

  /**
   * A door was touched: transitions to its target map at its target
   * spawn point by restarting the scene with new init data — the same
   * "same scene, new data" pattern the sidescroller used for game
   * over/level restart. Ignored for a brief grace period right after a
   * transition, so the player doesn't immediately overlap the door they
   * just arrived at.
   */
  private handleDoorOverlap(target: { mapKey: string; spawnName: string }): void {
    if (this.isRunEnded) return;
    if (this.time.now - this.sceneCreatedAt < DOOR_TRANSITION_GRACE_MS) return;
    this.isRunEnded = true; // freezes update() during the transition

    // Exiting a building (going from inside back out to the field) lets
    // any trees/rocks chopped down before entering grow back — a
    // resource-respawn loop tied to visiting a building, rather than
    // "gone forever" like the sidescroller-style persistence everything
    // else here uses. Wood/stone already collected isn't affected, only
    // which specific tree/rock objects respawn.
    const exitingBuilding = this.mapKey.startsWith('int_') && target.mapKey === DEFAULT_MAP_KEY;

    this.scene.restart({
      mapKey: target.mapKey,
      spawnName: target.spawnName,
      // Carries the run forward across the transition — see init()'s
      // comment on why a fresh-run restart (game over / play again)
      // deliberately omits these two instead.
      healthUnits: this.healthUnits,
      collectedCoinNames: Array.from(this.collectedCoinNames),
      woodCount: this.woodCount,
      choppedTreeNames: exitingBuilding ? keepAfterRegrow(Array.from(this.choppedTreeNames)) : Array.from(this.choppedTreeNames),
      builtBridgeNames: Array.from(this.builtBridgeNames),
      defeatedEnemyNames: Array.from(this.defeatedEnemyNames),
      clearedVillages: Array.from(this.clearedVillages),
      stoneCount: this.stoneCount,
      choppedRockNames: exitingBuilding ? keepAfterRegrow(Array.from(this.choppedRockNames)) : Array.from(this.choppedRockNames)
    });
  }

  /** Draws the dashed white outline + hammer icon marking where a bridge could be built. */
  private createBridgeMarker(site: BridgeSite): void {
    const { x, y, width, height } = site.markerBounds;

    const graphics = this.add.graphics();
    graphics.lineStyle(2, 0xffffff, 1);
    this.drawDashedRect(graphics, x, y, width, height);
    graphics.setDepth(2);
    site.markerGraphics = graphics;

    site.markerHammer = this.add.image(x + width / 2, y + height / 2, 'hammer').setDepth(3);
  }

  private drawDashedRect(graphics: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number): void {
    this.drawDashedLine(graphics, x, y, x + width, y);
    this.drawDashedLine(graphics, x + width, y, x + width, y + height);
    this.drawDashedLine(graphics, x + width, y + height, x, y + height);
    this.drawDashedLine(graphics, x, y + height, x, y);
  }

  private drawDashedLine(graphics: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const distance = Math.hypot(dx, dy);
    const ux = dx / distance;
    const uy = dy / distance;
    const step = BRIDGE_MARKER_DASH_LENGTH + BRIDGE_MARKER_GAP_LENGTH;

    for (let pos = 0; pos < distance; pos += step) {
      const dashEnd = Math.min(pos + BRIDGE_MARKER_DASH_LENGTH, distance);
      graphics.beginPath();
      graphics.moveTo(x1 + ux * pos, y1 + uy * pos);
      graphics.lineTo(x1 + ux * dashEnd, y1 + uy * dashEnd);
      graphics.strokePath();
    }
  }

  /** Checks whether the player has just walked up to any (still-unbuilt) bridge site, and opens the build prompt if so. */
  private updateBridgeSites(): void {
    for (const site of this.bridgeSites) {
      if (this.builtBridgeNames.has(site.name)) continue;

      const bounds = site.markerBounds;
      const inSite =
        this.player.x >= bounds.x &&
        this.player.x <= bounds.x + bounds.width &&
        this.player.y >= bounds.y &&
        this.player.y <= bounds.y + bounds.height;

      if (inSite && !site.wasInSite && !this.bridgeDialogOpen) {
        this.openBridgeDialog(site);
      }
      site.wasInSite = inSite;
    }
  }

  /**
   * Sizes the camera to the (full-window) canvas. Zoom grows in quarter
   * steps once the window is bigger than the original 800x600 view, so
   * sprites stay a sensible size on large screens instead of the map
   * shrinking into a corner. The bounds are padded out to at least the
   * visible area on each axis, centered on the map — so a map smaller
   * than the view on an axis (the building interior, or the field on an
   * ultrawide window) sits centered there, while larger axes scroll
   * with the player. Runs at create() and again on every resize.
   */
  private layoutCamera(): void {
    const camera = this.cameras.main;
    const { width, height } = this.scale;
    const zoom = Math.max(1, Math.floor(Math.min(width / 800, height / 600) * 4) / 4);
    camera.setSize(width, height);
    camera.setZoom(zoom);
    const padX = Math.max(0, (width / zoom - this.worldWidth) / 2);
    const padY = Math.max(0, (height / zoom - this.worldHeight) / 2);
    camera.setBounds(-padX, -padY, this.worldWidth + padX * 2, this.worldHeight + padY * 2);
  }

  /** Shows the "build the bridge?" confirmation for a specific site, freezing gameplay until the player answers. */
  private openBridgeDialog(site: BridgeSite): void {
    this.bridgeDialogOpen = true;
    this.physics.pause();
    // Drop any held joystick input so nothing drifts when the dialog closes.
    this.touch.x = 0;
    this.touch.y = 0;

    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;
    const canAfford = this.woodCount >= BRIDGE_COST_WOOD;

    const elements: Phaser.GameObjects.GameObject[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(el: T): T => {
      elements.push(el);
      return el;
    };

    add(this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.5).setOrigin(0, 0).setScrollFactor(0).setDepth(30));
    add(
      this.add
        .rectangle(cx, cy, 280, 140, 0x222222, 0.95)
        .setStrokeStyle(2, 0xffffff)
        .setScrollFactor(0)
        .setDepth(31)
    );

    const message = canAfford
      ? `Build a bridge here for ${BRIDGE_COST_WOOD} wood?`
      : `Need ${BRIDGE_COST_WOOD} wood to build a bridge (have ${this.woodCount})`;
    add(
      this.add
        .text(cx, cy - 30, message, { fontSize: '14px', color: '#ffffff', align: 'center', wordWrap: { width: 240 } })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(32)
    );

    const makeButton = (buttonX: number, label: string, fillColor: number, onClick: () => void) => {
      const button = this.add
        .rectangle(buttonX, cy + 35, 90, 36, fillColor)
        .setScrollFactor(0)
        .setDepth(31)
        .setInteractive({ useHandCursor: true });
      const text = this.add
        .text(buttonX, cy + 35, label, { fontSize: '14px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(32);
      button.on('pointerdown', onClick);
      add(button);
      add(text);
    };

    if (canAfford) {
      makeButton(cx - 55, 'Yes', 0x4caf50, () => this.confirmBuildBridge(site));
      makeButton(cx + 55, 'No', 0xaa4444, () => this.closeBridgeDialog());
    } else {
      makeButton(cx, 'OK', 0xaa4444, () => this.closeBridgeDialog());
    }

    this.bridgeDialogElements = elements;
  }

  private confirmBuildBridge(site: BridgeSite): void {
    this.woodCount -= BRIDGE_COST_WOOD;
    this.syncHud();
    this.builtBridgeNames.add(site.name);
    this.revealBridgeTiles(site);
    site.markerGraphics?.destroy();
    site.markerHammer?.destroy();
    // Talkers tied to this bridge (hideWhenBuilt) stop talking about it.
    for (const talker of this.talkers) {
      if (talker.hideWhenBuilt === site.name) {
        talker.bubble?.destroy();
        talker.bubble = undefined;
      }
    }
    this.closeBridgeDialog();
  }

  /** Draws a speech bubble sized to its text, with a downward tail, above (x, y). */
  private createSpeechBubble(x: number, y: number, message: string): Phaser.GameObjects.Container {
    const text = this.add
      .text(0, 0, message, { fontSize: '16px', color: '#222222', align: 'center', wordWrap: { width: 250 } })
      .setOrigin(0.5);
    const width = text.width + 16;
    const height = text.height + 14;
    const tail = 12;

    const graphics = this.add.graphics();
    graphics.fillStyle(0xffffff, 0.95);
    graphics.lineStyle(2, 0x333333, 1);
    graphics.fillRoundedRect(-width / 2, -height / 2, width, height, 8);
    graphics.strokeRoundedRect(-width / 2, -height / 2, width, height, 8);
    graphics.fillTriangle(-8, height / 2 - 1, 8, height / 2 - 1, 0, height / 2 + tail);
    graphics.strokeTriangle(-8, height / 2 - 1, 8, height / 2 - 1, 0, height / 2 + tail);

    // Tail tip sits ~20px above the speaker's origin, whatever the bubble's height.
    const container = this.add.container(x, y - 20 - tail - height / 2, [graphics, text]);
    container.setDepth(6);
    return container;
  }

  private closeBridgeDialog(): void {
    this.bridgeDialogElements.forEach((el) => el.destroy());
    this.bridgeDialogElements = [];
    this.bridgeDialogOpen = false;
    this.physics.resume();
  }

  /** Swaps in the actual bridge: wood planks on Ground, collision cleared on Structures, across this site's tiles. */
  private revealBridgeTiles(site: BridgeSite): void {
    const { col, row, tileSpan, rowSpan } = site;
    for (let i = 0; i < tileSpan; i++) {
      for (let j = 0; j < rowSpan; j++) {
        this.groundLayer.putTileAt(BRIDGE_GID, col + i, row + j);
        this.structuresLayer.removeTileAt(col + i, row + j);
      }
    }
  }

  private playSound(key: string, config?: Phaser.Types.Sound.SoundConfig): void {
    if (!this.cache.audio.exists(key)) return;
    try {
      this.sound.play(key, config);
    } catch (e) {
      console.warn(`Sound "${key}" failed to play:`, e);
    }
  }

  /** The current snapshot HudScene mirrors — pulled once when it launches, then pushed on every change via syncHud(). */
  /** Max health: the base hearts plus one bonus heart for every town cleared this run. */
  private maxHealthUnits(): number {
    return MAX_HEALTH_UNITS + HEART_HEAL_UNITS * this.clearedVillages.size;
  }

  getHudSnapshot(): HudState {
    return {
      healthUnits: this.healthUnits,
      maxHealthUnits: this.maxHealthUnits(),
      coinsCollected: this.coinsCollected,
      coinTotal: this.coinTotal,
      woodCount: this.woodCount,
      stoneCount: this.stoneCount
    };
  }

  private syncHud(): void {
    this.events.emit('hud-update', this.getHudSnapshot());
  }

  /** Freezes the action, shows a "Game Over" overlay, and restarts back at the field's default spawn. */
  private triggerGameOver(): void {
    if (this.isRunEnded) return;
    this.isRunEnded = true;

    this.physics.pause();
    this.player.setTint(0xff4444);
    this.bgMusic?.stop();

    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.65)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(20);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 - 24, 'GAME OVER', {
        fontSize: '40px',
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);

    let secondsLeft = GAME_OVER_COUNTDOWN_SECONDS;
    const countdownText = this.add
      .text(this.scale.width / 2, this.scale.height / 2 + 24, `Restarting in ${secondsLeft}...`, {
        fontSize: '18px',
        color: '#ffffff'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);

    this.time.addEvent({
      delay: 1000,
      repeat: GAME_OVER_COUNTDOWN_SECONDS - 1,
      callback: () => {
        secondsLeft -= 1;
        if (secondsLeft > 0) {
          countdownText.setText(`Restarting in ${secondsLeft}...`);
        } else {
          this.scene.restart({ mapKey: DEFAULT_MAP_KEY, spawnName: DEFAULT_SPAWN_NAME });
        }
      }
    });
  }

  /**
   * Freezes the action and shows a "Level Complete" overlay once every
   * coin has been collected, with a Play Again button that restarts at
   * the field's default spawn immediately (no countdown, unlike the
   * game-over screen).
   */
  private triggerLevelComplete(): void {
    if (this.isRunEnded) return;
    this.isRunEnded = true;

    this.physics.pause();
    this.bgMusic?.stop();

    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.7)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(20);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 - 60, 'LEVEL COMPLETE!', {
        fontSize: '32px',
        color: '#ffd700',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 - 12, `All ${this.coinTotal} coins collected!`, {
        fontSize: '18px',
        color: '#ffffff'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);

    this.add
      .text(this.scale.width / 2, this.scale.height / 2 + 16, 'Hearts remaining:', {
        fontSize: '16px',
        color: '#ffffff'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(21);

    const heartSpacing = 28;
    const heartsY = this.scale.height / 2 + 44;
    const heartCount = this.maxHealthUnits() / 2;
    const heartsStartX = this.scale.width / 2 - ((heartCount - 1) * heartSpacing) / 2;
    for (let i = 0; i < heartCount; i++) {
      const key = heartKeyForSlot(this.healthUnits, i);
      this.add
        .image(heartsStartX + i * heartSpacing, heartsY, key)
        .setScale(1.3)
        .setScrollFactor(0)
        .setDepth(21);
    }

    const buttonY = this.scale.height / 2 + 92;
    const button = this.add
      .rectangle(this.scale.width / 2, buttonY, 160, 44, 0x4caf50)
      .setScrollFactor(0)
      .setDepth(21)
      .setInteractive({ useHandCursor: true });

    this.add
      .text(this.scale.width / 2, buttonY, 'Play Again', {
        fontSize: '18px',
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(22);

    button.on('pointerover', () => button.setFillStyle(0x66bb6a));
    button.on('pointerout', () => button.setFillStyle(0x4caf50));
    button.on('pointerdown', () =>
      this.scene.restart({ mapKey: DEFAULT_MAP_KEY, spawnName: DEFAULT_SPAWN_NAME })
    );
  }
}
