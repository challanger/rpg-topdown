import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    port: 8080,
    open: true
  },
  build: {
    outDir: 'dist'
  },
  test: {
    // Only the pure logic modules are unit tested — anything touching
    // Phaser's Scene/canvas lifecycle is exercised by playing the game
    // instead. See src/logic/*.test.ts.
    include: ['src/logic/**/*.test.ts'],
    environment: 'node'
  }
});
