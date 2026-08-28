import { describe, it, expect } from 'vitest';
import { propsToMap } from './tiledProps';

describe('propsToMap', () => {
  it('returns an empty object for undefined properties', () => {
    expect(propsToMap(undefined)).toEqual({});
  });

  it('returns an empty object for an empty array', () => {
    expect(propsToMap([])).toEqual({});
  });

  it('flattens name/value pairs into a plain object', () => {
    const props = [
      { name: 'kind', value: 'patrol' },
      { name: 'scale', value: 1.2 }
    ];
    expect(propsToMap(props)).toEqual({ kind: 'patrol', scale: 1.2 });
  });

  it('lets a later duplicate name win, matching plain-object assignment semantics', () => {
    const props = [
      { name: 'kind', value: 'patrol' },
      { name: 'kind', value: 'turret' }
    ];
    expect(propsToMap(props)).toEqual({ kind: 'turret' });
  });
});
