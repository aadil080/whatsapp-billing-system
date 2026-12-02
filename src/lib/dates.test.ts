import { describe, expect, it } from 'vitest';
import { addDays, dateInZone, dayRangeUtc } from './dates';

describe('dayRangeUtc', () => {
  it('converts store-local days to a half-open UTC range', () => {
    expect(dayRangeUtc('2026-12-02', '2026-12-02', 'Asia/Kolkata')).toEqual({
      fromUtc: '2026-12-01T18:30:00.000Z',
      toUtc: '2026-12-02T18:30:00.000Z',
    });
  });

  it('spans a custom inclusive range', () => {
    const range = dayRangeUtc('2026-12-01', '2026-12-03', 'UTC');
    expect(range).toEqual({ fromUtc: '2026-12-01T00:00:00.000Z', toUtc: '2026-12-04T00:00:00.000Z' });
  });

  it('handles daylight saving transitions', () => {
    // US clocks go forward on 2026-03-08, so that local day is 23 hours long.
    const range = dayRangeUtc('2026-03-08', '2026-03-08', 'America/New_York');
    expect(range).toEqual({ fromUtc: '2026-03-08T05:00:00.000Z', toUtc: '2026-03-09T04:00:00.000Z' });
  });
});

describe('dateInZone', () => {
  it('uses the store time zone across midnight', () => {
    const instant = new Date('2026-12-02T20:00:00Z');
    expect(dateInZone(instant, 'UTC')).toBe('2026-12-02');
    expect(dateInZone(instant, 'Asia/Kolkata')).toBe('2026-12-03');
  });
});

describe('addDays', () => {
  it('crosses month boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
