import { describe, expect, it } from 'vitest';
import { isPermanentlyCleared, keepAfterRegrow } from './resources';

describe('resource regrow', () => {
  it('treats Gate trees as permanently cleared', () => {
    expect(isPermanentlyCleared('GateS1_1')).toBe(true);
    expect(isPermanentlyCleared('Tree3')).toBe(false);
    expect(isPermanentlyCleared('WorldTree12')).toBe(false);
  });

  it('keeps only gates when regrowing', () => {
    expect(keepAfterRegrow(['Tree1', 'GateS2_1', 'Rock4', 'GateBonus_2'])).toEqual(['GateS2_1', 'GateBonus_2']);
    expect(keepAfterRegrow([])).toEqual([]);
  });
});
