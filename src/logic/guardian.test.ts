import { describe, it, expect } from 'vitest';
import { nextGuardianState } from './guardian';

describe('nextGuardianState', () => {
  describe('from patrol', () => {
    it('stays on patrol while the player is out of trigger range', () => {
      expect(nextGuardianState('patrol', 200, 140, 0, 130, 0, 10)).toBe('patrol');
    });

    it('switches to chase once the player is within trigger range', () => {
      expect(nextGuardianState('patrol', 140, 140, 0, 130, 0, 10)).toBe('chase');
      expect(nextGuardianState('patrol', 50, 140, 0, 130, 0, 10)).toBe('chase');
    });
  });

  describe('from chase', () => {
    it('keeps chasing while still within the max chase distance', () => {
      expect(nextGuardianState('chase', 30, 140, 80, 130, 999, 10)).toBe('chase');
    });

    it('switches to return once it has chased far enough from where it started', () => {
      expect(nextGuardianState('chase', 30, 140, 130, 130, 999, 10)).toBe('return');
      expect(nextGuardianState('chase', 30, 140, 200, 130, 999, 10)).toBe('return');
    });

    it('ignores the player getting close again — distance-from-start is what matters, not distance-to-player', () => {
      expect(nextGuardianState('chase', 5, 140, 130, 130, 999, 10)).toBe('return');
    });
  });

  describe('from return', () => {
    it('keeps returning while still far from the return point', () => {
      expect(nextGuardianState('return', 999, 140, 999, 130, 50, 10)).toBe('return');
    });

    it('switches back to patrol once it has arrived at the return point', () => {
      expect(nextGuardianState('return', 999, 140, 999, 130, 10, 10)).toBe('patrol');
      expect(nextGuardianState('return', 999, 140, 999, 130, 0, 10)).toBe('patrol');
    });

    it('does not re-trigger chase even if the player is right next to it while returning', () => {
      expect(nextGuardianState('return', 5, 140, 999, 130, 50, 10)).toBe('return');
    });
  });
});
