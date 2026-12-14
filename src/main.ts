import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { TitleScene } from './scenes/TitleScene';
import { HudScene } from './scenes/HudScene';
import { initControlsVisibility } from './ControlsVisibility';

initControlsVisibility();

// Belt-and-suspenders pinch/double-tap-zoom prevention: the viewport
// meta tag's user-scalable=no is enough on most browsers, but iOS
// Safari specifically has ignored that (for accessibility reasons)
// since iOS 10 — so the page can still zoom via a pinch or a fast
// double-tap regardless of what the meta tag says. These listeners
// block it at the gesture level instead, which iOS does respect.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false }
);
let lastTouchEndAt = 0;
document.addEventListener(
  'touchend',
  (e) => {
    const now = Date.now();
    if (now - lastTouchEndAt <= 300) e.preventDefault();
    lastTouchEndAt = now;
  },
  false
);

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  parent: 'game-container',
  backgroundColor: '#3f6b3f',
  render: { roundPixels: true },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 }, // top-down: no gravity, unlike the sidescroller
      debug: false
    }
  },
  scale: {
    // RESIZE makes the canvas track the window exactly (no letterboxing);
    // scenes lay themselves out from this.scale.width/height and re-run
    // that layout on the scale manager's 'resize' event.
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.NO_CENTER
  },
  scene: [TitleScene, GameScene, HudScene]
};

const game = new Phaser.Game(config);
// Dev-only handle for automated checks (not shipped in production builds).
if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;

// Mobile browsers show/hide toolbars without always firing a window resize; make Phaser re-measure
// whenever the visual viewport changes. The wrapper's CSS insets keep the canvas clear of toolbars.
function syncViewport(): void {
  game.scale.refresh();
}
window.visualViewport?.addEventListener('resize', syncViewport);
window.addEventListener('resize', syncViewport);
window.addEventListener('orientationchange', () => setTimeout(syncViewport, 200));
