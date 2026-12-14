import Phaser from 'phaser';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene');
  }

  preload(): void {
    // Just enough for a bit of thematic decoration — the rest of the
    // game's assets are loaded by GameScene itself once Start is pressed.
    this.load.image('coin', 'assets/coin.png');
  }

  create(): void {
    const { width, height } = this.scale;

    // Layout is computed once from the canvas size, so rebuild it if the
    // window is resized or the device rotates.
    const onResize = () => this.scene.restart();
    this.scale.once('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.add.rectangle(0, 0, width, height, 0x2d5a3d).setOrigin(0, 0);

    this.add.image(width / 2, height / 2 - 110, 'coin').setScale(2.2);

    this.add
      .text(width / 2, height / 2 - 50, 'Coin Collector', {
        fontSize: '40px',
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(0.5);

    const buttonY = height / 2 + 40;
    const button = this.add
      .rectangle(width / 2, buttonY, 160, 50, 0x4caf50)
      .setInteractive({ useHandCursor: true });
    const buttonLabel = this.add
      .text(width / 2, buttonY, 'Start', {
        fontSize: '20px',
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(0.5);

    button.on('pointerover', () => button.setFillStyle(0x66bb6a));
    button.on('pointerout', () => button.setFillStyle(0x4caf50));
    button.on('pointerdown', () => {
      // Instant feedback while GameScene's assets download.
      button.disableInteractive();
      button.setFillStyle(0x2e7d32);
      buttonLabel.setText('Loading…');
      this.time.delayedCall(50, () => this.scene.start('GameScene'));
    });
  }
}
