import { describe, it, expect } from 'vitest';
import { doorTargetFromProperties } from './doors';

describe('doorTargetFromProperties', () => {
  it('reads a valid target map + spawn', () => {
    expect(doorTargetFromProperties({ targetMap: 'building', targetSpawn: 'buildingSpawn' })).toEqual({
      mapKey: 'building',
      spawnName: 'buildingSpawn'
    });
  });

  it('ignores unrelated properties on the same object', () => {
    expect(
      doorTargetFromProperties({ targetMap: 'field', targetSpawn: 'fieldDoorSpawn', locked: false })
    ).toEqual({ mapKey: 'field', spawnName: 'fieldDoorSpawn' });
  });

  it('returns null when targetMap is missing', () => {
    expect(doorTargetFromProperties({ targetSpawn: 'buildingSpawn' })).toBeNull();
  });

  it('returns null when targetSpawn is missing', () => {
    expect(doorTargetFromProperties({ targetMap: 'building' })).toBeNull();
  });

  it('returns null when a property is present but empty', () => {
    expect(doorTargetFromProperties({ targetMap: '', targetSpawn: 'buildingSpawn' })).toBeNull();
  });

  it('returns null when a property is the wrong type', () => {
    expect(doorTargetFromProperties({ targetMap: 123, targetSpawn: 'buildingSpawn' })).toBeNull();
  });
});
