import { describe, it, expect } from 'vitest';
import { parseSheet } from './sheetsApi.js';

const META_NOV = { month: 10, year: 2026, sortKey: 2026 * 12 + 10 };

describe('parseSheet Myntra consolidation', () => {
  it('merges Myntra PPMP and Myntra SJIT into Myntra (incl. SJIT)', () => {
    const rows = [
      ['Target', '100000', '500000', '0', '600000'],
      ['Actual', '80000', '180000', '98200', '358200'],
      ['Date', 'Blinkit', 'Myntra PPMP', 'Myntra SJIT', 'Total'],
      ['2026-11-01', '50000', '100000', '40000', '190000'],
      ['2026-11-02', '30000', '80000', '58200', '168200'],
    ];

    const parsed = parseSheet(rows, META_NOV);
    expect(parsed).not.toBeNull();
    expect(parsed.channels.map((c) => c.name)).toEqual(['Blinkit', 'Myntra (incl. SJIT)']);

    const myntra = parsed.channels.find((c) => c.name === 'Myntra (incl. SJIT)');
    expect(myntra.target).toBe(500000);
    expect(myntra.actual).toBe(278200);
    expect(myntra.pct).toBe(56);
    expect(myntra.daily).toEqual([140000, 138200]);
  });

  it('merges Myntra (incl. SJIT), Myntra PPMP, and Myntra SJIT into one channel', () => {
    const rows = [
      ['Target', '200000', '300000', '100000', '600000'],
      ['Actual', '100000', '150000', '50000', '300000'],
      ['Date', 'Myntra (incl. SJIT)', 'Myntra PPMP', 'Myntra SJIT', 'Total'],
      ['2026-11-01', '100000', '150000', '50000', '300000'],
    ];

    const parsed = parseSheet(rows, META_NOV);
    expect(parsed.channels).toHaveLength(1);
    expect(parsed.channels[0].name).toBe('Myntra (incl. SJIT)');
    expect(parsed.channels[0].target).toBe(600000);
    expect(parsed.channels[0].actual).toBe(300000);
    expect(parsed.channels[0].pct).toBe(50);
    expect(parsed.channels[0].daily).toEqual([300000]);
  });

  it('renames a lone Myntra variant to Myntra (incl. SJIT)', () => {
    const rows = [
      ['Target', '300000', '300000'],
      ['Actual', '150000', '150000'],
      ['Date', 'Myntra PPMP', 'Total'],
      ['2026-11-01', '150000', '150000'],
    ];

    const parsed = parseSheet(rows, META_NOV);
    expect(parsed.channels).toHaveLength(1);
    expect(parsed.channels[0].name).toBe('Myntra (incl. SJIT)');
    expect(parsed.channels[0].actual).toBe(150000);
  });
});

describe('parseSheet Meesho consolidation', () => {
  it('merges Meesho and Meesho B2B into Meesho (incl. B2B)', () => {
    const rows = [
      ['Target', '100000', '400000', '100000', '600000'],
      ['Actual', '80000', '200000', '50000', '330000'],
      ['Date', 'Blinkit', 'Meesho', 'Meesho B2B', 'Total'],
      ['2026-11-01', '50000', '120000', '30000', '200000'],
      ['2026-11-02', '30000', '80000', '20000', '130000'],
    ];

    const parsed = parseSheet(rows, META_NOV);
    expect(parsed).not.toBeNull();
    expect(parsed.channels.map((c) => c.name)).toEqual(['Blinkit', 'Meesho (incl. B2B)']);

    const meesho = parsed.channels.find((c) => c.name === 'Meesho (incl. B2B)');
    expect(meesho.target).toBe(500000);
    expect(meesho.actual).toBe(250000);
    expect(meesho.pct).toBe(50);
    expect(meesho.daily).toEqual([150000, 100000]);
  });

  it('renames a lone Meesho column to Meesho (incl. B2B) when Meesho B2B is absent or empty', () => {
    const rows = [
      ['Target', '5000000', '0', '5000000'],
      ['Actual', '97500', '0', '97500'],
      ['Date', 'Meesho', 'Meesho B2B', 'Total'],
      ['2026-12-01', '50000', '0', '50000'],
      ['2026-12-02', '47500', '0', '47500'],
    ];

    const parsed = parseSheet(rows, { month: 11, year: 2026, sortKey: 2026 * 12 + 11 });
    expect(parsed.channels).toHaveLength(1);
    expect(parsed.channels[0].name).toBe('Meesho (incl. B2B)');
    expect(parsed.channels[0].target).toBe(5000000);
    expect(parsed.channels[0].actual).toBe(97500);
    expect(parsed.channels[0].daily).toEqual([50000, 47500]);
  });

  it('merges Meesho (incl. B2B) and Meesho variants into one channel', () => {
    const rows = [
      ['Target', '300000', '200000', '500000'],
      ['Actual', '150000', '100000', '250000'],
      ['Date', 'Meesho (incl. B2B)', 'Meesho', 'Total'],
      ['2026-12-01', '150000', '100000', '250000'],
    ];

    const parsed = parseSheet(rows, META_NOV);
    expect(parsed.channels).toHaveLength(1);
    expect(parsed.channels[0].name).toBe('Meesho (incl. B2B)');
    expect(parsed.channels[0].target).toBe(500000);
    expect(parsed.channels[0].actual).toBe(250000);
    expect(parsed.channels[0].pct).toBe(50);
    expect(parsed.channels[0].daily).toEqual([250000]);
  });
});
