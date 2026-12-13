import { describe, expect, it } from 'vitest';
import { isInView } from './visibility';

const view = { x: 100, y: 200, width: 400, height: 300 };

describe('isInView', () => {
  it('is true inside the view, including its edges', () => {
    expect(isInView(300, 350, view)).toBe(true);
    expect(isInView(100, 200, view)).toBe(true);
    expect(isInView(500, 500, view)).toBe(true);
  });

  it('is false outside the view', () => {
    expect(isInView(99, 350, view)).toBe(false);
    expect(isInView(300, 501, view)).toBe(false);
    expect(isInView(600, 100, view)).toBe(false);
  });

  it('grows the view by the margin', () => {
    expect(isInView(90, 350, view, 16)).toBe(true);
    expect(isInView(80, 350, view, 16)).toBe(false);
  });
});
