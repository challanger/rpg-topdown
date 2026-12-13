import { describe, expect, it } from 'vitest';
import { nextWaypoint, parseLinks } from './wander';

describe('nextWaypoint', () => {
  it('returns undefined with nowhere to go', () => {
    expect(nextWaypoint([], undefined, 0.5)).toBeUndefined();
  });

  it('does not turn straight back when another way exists', () => {
    expect(nextWaypoint(['a', 'b'], 'a', 0)).toBe('b');
    expect(nextWaypoint(['a', 'b', 'c'], 'b', 0.99)).toBe('c');
  });

  it('turns back at a dead end', () => {
    expect(nextWaypoint(['a'], 'a', 0.3)).toBe('a');
  });

  it('uses the random value to choose among options', () => {
    expect(nextWaypoint(['a', 'b', 'c'], undefined, 0)).toBe('a');
    expect(nextWaypoint(['a', 'b', 'c'], undefined, 0.5)).toBe('b');
    expect(nextWaypoint(['a', 'b', 'c'], undefined, 0.999)).toBe('c');
  });
});

describe('parseLinks', () => {
  it('splits and trims', () => {
    expect(parseLinks('a, b ,c')).toEqual(['a', 'b', 'c']);
  });
  it('handles missing or non-string values', () => {
    expect(parseLinks(undefined)).toEqual([]);
    expect(parseLinks('')).toEqual([]);
    expect(parseLinks(5)).toEqual([]);
  });
});
