import Phaser from 'phaser';
import { heartKeyForSlot } from '../logic/health';

export interface HudState {
  healthUnits: number;
  /** Max health in half-heart units; the HUD shows one heart per 2 units. */
  maxHealthUnits: number;
  coinsCollected: number;
  coinTotal: number;
  woodCount: number;
  stoneCount: number;
}

/**
 * The hearts/coin/wood/stone readout, launched by GameScene and left
 * running for the rest of the session — it survives GameScene's
 * scene.restart() (door transitions, game over, level complete) instead
 * of being rebuilt every time, since it renders in its own always-on-top
 * scene rather than being interleaved into GameScene's own display list.
 *
 * GameScene owns all the actual state (health, coins, wood, stone); this
 * scene only ever mirrors it, pulled once at launch via getHudSnapshot()
 * and pushed thereafter via the 'hud-update' event — see syncHud() in
 * GameScene.
 */
export class HudScene extends Phaser.Scene {
  private heartImages: Phaser.GameObjects.Image[] = [];
  private heartPanel!: Phaser.GameObjects.Rectangle;
  private coinCountText!: Phaser.GameObjects.Text;
  private woodCountText!: Phaser.GameObjects.Text;
  private stoneCountText!: Phaser.GameObjects.Text;

  constructor() {
    super('HudScene');
  }

  create(): void {
    this.heartImages = [];

    this.heartPanel = this.add.rectangle(12, 10, 3 * 18 + 8, 20, 0x000000, 0.35).setOrigin(0, 0).setDepth(9);

    this.add.rectangle(12, 38, 80, 20, 0x000000, 0.35).setOrigin(0, 0).setDepth(9);
    this.add.image(26, 48, 'coin').setDepth(10).setScale(0.5);
    this.coinCountText = this.add
      .text(40, 48, '0 / 0', { fontSize: '12px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0, 0.5)
      .setDepth(10);

    // Wood/stone counters, top-right — a container pinned to the right
    // edge of the canvas (children laid out in negative x from it), so a
    // window resize only has to move the container.
    const woodPanelWidth = 84;
    const woodPanelX = -12 - woodPanelWidth;
    const rightHud = this.add.container(this.scale.width, 0).setDepth(9);
    const onResize = (size: Phaser.Structs.Size) => rightHud.setX(size.width);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    rightHud.add(this.add.rectangle(woodPanelX, 16, woodPanelWidth, 32, 0x000000, 0.35).setOrigin(0, 0));
    rightHud.add(this.add.image(woodPanelX + 18, 32, 'wood'));
    this.woodCountText = this.add
      .text(woodPanelX + 34, 32, '0', { fontSize: '16px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0, 0.5);
    rightHud.add(this.woodCountText);

    rightHud.add(this.add.rectangle(woodPanelX, 56, woodPanelWidth, 32, 0x000000, 0.35).setOrigin(0, 0));
    rightHud.add(this.add.image(woodPanelX + 18, 72, 'stone'));
    this.stoneCountText = this.add
      .text(woodPanelX + 34, 72, '0', { fontSize: '16px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0, 0.5);
    rightHud.add(this.stoneCountText);

    const gameScene = this.scene.get('GameScene') as Phaser.Scene & { getHudSnapshot(): HudState };
    this.applyState(gameScene.getHudSnapshot());
    gameScene.events.on('hud-update', this.applyState, this);
    this.events.once('shutdown', () => gameScene.events.off('hud-update', this.applyState, this));
  }

  private applyState(state: HudState): void {
    // One heart per 2 max-health units; clearing a town adds a slot.
    const slots = Math.ceil(state.maxHealthUnits / 2);
    while (this.heartImages.length < slots) {
      const i = this.heartImages.length;
      this.heartImages.push(this.add.image(8 + i * 18 + 18, 20, 'heart-full').setScale(0.5).setDepth(10));
    }
    this.heartPanel.width = slots * 18 + 8;
    this.heartImages.forEach((heart, i) => {
      heart.setVisible(i < slots);
      heart.setTexture(heartKeyForSlot(state.healthUnits, i));
    });
    this.coinCountText.setText(`${state.coinsCollected} / ${state.coinTotal}`);
    this.woodCountText.setText(`${state.woodCount}`);
    this.stoneCountText.setText(`${state.stoneCount}`);
  }
}
