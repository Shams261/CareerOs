import { describe, expect, it } from 'vitest';
import { inQuietHours } from '../src/features/nudges/domain';
import { isStudyCategory } from '../src/lib/categories';

describe('days, quiet hours and categories', () => {
  it('handles quiet hours across midnight and equal ends', () => {
    expect(inQuietHours('23:30', '22:00', '07:30')).toBe(true);
    expect(inQuietHours('07:00', '22:00', '07:30')).toBe(true);
    expect(inQuietHours('07:30', '22:00', '07:30')).toBe(false);
    expect(inQuietHours('12:00', '13:00', '14:00')).toBe(false);
    expect(inQuietHours('13:30', '13:00', '14:00')).toBe(true);
    expect(inQuietHours('03:00', '00:00', '00:00')).toBe(false);
  });
  it('matches study categories by name or group', () => {
    expect(isStudyCategory('DSA', ['DSA', 'Technical'])).toBe(true);
    expect(isStudyCategory('system design', ['Technical'])).toBe(
      isStudyCategory('SYSTEM_DESIGN', ['Technical']),
    );
    expect(isStudyCategory('GYM', ['DSA', 'Technical'])).toBe(false);
  });
});
