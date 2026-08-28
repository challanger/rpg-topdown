export interface TouchState {
  /** Roughly -1..1 on each axis; magnitude clamped to 1. Both 0 when idle/untouched. */
  x: number;
  y: number;
  /**
   * True for one frame after the slash button is pressed. GameScene
   * reads this once per frame and is responsible for clearing it back
   * to false, the same "edge-triggered" pattern as Phaser's own
   * JustDown() for keyboard keys.
   */
  attackRequested: boolean;
  /** Same edge-triggered pattern as attackRequested, for the ranged-shot button. */
  rangedRequested: boolean;
}

/**
 * Binds the on-screen joystick and the two attack buttons in index.html
 * to a shared state object that GameScene reads from every frame,
 * alongside the keyboard. The joystick outputs a continuous vector
 * rather than discrete up/down/left/right booleans, so touch movement
 * can point in any direction (and, in GameScene, scale speed by how far
 * it's pushed) instead of being locked to 8 fixed directions.
 */
export function createTouchControls(): TouchState {
  const state: TouchState = { x: 0, y: 0, attackRequested: false, rangedRequested: false };

  const resetJoystick = bindJoystick(state);
  const clearAttack = bindActionButton('attack-btn', state, 'attackRequested');
  const clearRanged = bindActionButton('ranged-btn', state, 'rangedRequested');

  // Safety net: if a touch sequence gets interrupted by something
  // outside our control — a pinch/double-tap-zoom gesture hijacking the
  // pointer mid-drag, an incoming call, switching apps — the browser
  // doesn't always deliver a matching pointerup/pointercancel, which
  // would otherwise leave the joystick (or a button's held state)
  // stuck. Losing focus or visibility is always a safe moment to force
  // every touch input back to its released state.
  const resetAll = () => {
    resetJoystick();
    clearAttack();
    clearRanged();
  };
  window.addEventListener('blur', resetAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetAll();
  });

  return state;
}

function bindJoystick(state: TouchState): () => void {
  const base = document.getElementById('joystick-base');
  const knob = document.getElementById('joystick-knob');
  if (!base || !knob) return () => {};

  const maxRadius = base.clientWidth / 2;
  let activePointerId: number | null = null;

  const setKnob = (dx: number, dy: number) => {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const updateFromEvent = (clientX: number, clientY: number) => {
    const rect = base.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob(dx, dy);
    state.x = dx / maxRadius;
    state.y = dy / maxRadius;
  };

  const reset = () => {
    activePointerId = null;
    state.x = 0;
    state.y = 0;
    setKnob(0, 0);
  };

  base.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    activePointerId = e.pointerId;
    base.setPointerCapture(e.pointerId);
    updateFromEvent(e.clientX, e.clientY);
  });
  base.addEventListener('pointermove', (e) => {
    if (activePointerId !== e.pointerId) return;
    e.preventDefault();
    updateFromEvent(e.clientX, e.clientY);
  });
  const end = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;
    reset();
  };
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  base.addEventListener('pointerleave', (e) => {
    // Only reset on leave if the pointer wasn't captured (capture keeps
    // delivering move/up events even after the cursor leaves the base).
    if (activePointerId !== null && !base.hasPointerCapture(e.pointerId)) reset();
  });

  return reset;
}

function bindActionButton(elementId: string, state: TouchState, key: 'attackRequested' | 'rangedRequested'): () => void {
  const el = document.getElementById(elementId);
  if (!el) return () => {};

  const clear = () => {
    state[key] = false;
    el.classList.remove('active');
  };

  const press = (e: Event) => {
    e.preventDefault();
    state[key] = true;
    el.classList.add('active');
  };
  const release = (e: Event) => {
    e.preventDefault();
    clear();
  };

  el.addEventListener('pointerdown', press);
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('pointerleave', release);

  return clear;
}
