const STORAGE_KEY = 'rpg-topdown:controlsVisible';

/** Coarse/no-hover pointer is the standard signal for "touch is the primary input" — a mouse-driven browser reports fine/hover instead, even on a touch-capable laptop. */
function isLikelyMobile(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

/**
 * Wires the "Hide/Show Controls" button to the on-screen joystick/attack
 * buttons bar. Defaults to hidden on non-touch devices (desktop players
 * have a keyboard) and visible on touch ones, but a manual toggle always
 * overrides that default and is remembered across reloads.
 */
export function initControlsVisibility(): void {
  const controls = document.getElementById('touch-controls');
  const toggleBtn = document.getElementById('controls-toggle-btn');
  if (!controls || !toggleBtn) return;

  const stored = localStorage.getItem(STORAGE_KEY);
  let visible = stored === null ? isLikelyMobile() : stored === 'true';

  const apply = () => {
    controls.classList.toggle('hidden', !visible);
    toggleBtn.textContent = visible ? 'Hide Controls' : 'Show Controls';
  };
  apply();

  toggleBtn.addEventListener('click', () => {
    visible = !visible;
    localStorage.setItem(STORAGE_KEY, String(visible));
    apply();
  });
}
