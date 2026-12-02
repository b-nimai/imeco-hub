import { describe, expect, it } from 'vitest';

import {
  buildScopedView,
  normalizeMonth,
  parseMarketingRows,
  parseNumber,
  resolveColumns,
} from '@/dashboards/marketing/data/parseMarketing';

const SAMPLE_ROWS = [
  ['MONTH', 'PLATFORM', 'ADS SALES', 'ADS SPENT', 'ROI'],
  ['APRIL', 'AMAZON SC', '', '', '#DIV/0!'],
  ['APRIL', 'MEESHO', '1286776', '64730.9', '19.88'],
  ['APRIL', 'BLINKIT', '1572706', '209988', '7.49'],
  ['MAY', 'AMAZON SC', '', '', '#DIV/0!'],
  ['MAY', 'FLIPKART', '1536401', '232000.2', '6.62'],
  ['MAY', 'MEESHO', '1123235', '61483.65', '18.27'],
  ['MAY', 'BLINKIT', '3120609', '397613', '7.85'],
  ['SEPT', 'FLIPKART', '2375475', '471303.3', '5.04'],
  ['NOV', 'FLIPKART', '801505', '322508.85', '2.49'],
  ['NOV', 'MEESHO', '1952762', '92495.45', '21.11'],
];

describe('parseMarketing', () => {
  it('parses numbers safely and ignores Sheets formula errors', () => {
    expect(parseNumber('1286776')).toBe(1286776);
    expect(parseNumber('₹1,28,677.50')).toBe(128677.5);
    expect(parseNumber('#DIV/0!')).toBe(0);
    expect(parseNumber('#N/A')).toBe(0);
    expect(parseNumber('')).toBe(0);
  });

  it('normalizes month names in Indian Fiscal Year order (Apr → Mar)', () => {
    const apr = normalizeMonth('APRIL', 0);
    const sept = normalizeMonth('SEPT', 1);
    const nov = normalizeMonth('NOV', 2);
    const jan = normalizeMonth('JAN', 3);
    expect(apr.shortLabel).toBe('Apr');
    expect(sept.shortLabel).toBe('Sep');
    expect(apr.order).toBeLessThan(sept.order);
    expect(sept.order).toBeLessThan(nov.order);
    expect(nov.order).toBeLessThan(jan.order);
  });

  it('resolves columns dynamically from header names', () => {
    expect(resolveColumns(['Month', 'Channel', 'Revenue', 'Ad Spend', 'ROAS'])).toEqual({
      monthCol: 0,
      platformCol: 1,
      salesCol: 2,
      spendCol: 3,
    });
  });

  it('computes blended ROI, ACOS, active vs pending platforms, and MoM deltas', () => {
    const parsed = parseMarketingRows(SAMPLE_ROWS, 'Sheet1');

    expect(parsed.months.map((m) => m.shortLabel)).toEqual(['Apr', 'May', 'Sep', 'Nov']);
    expect(parsed.activePlatforms.map((p) => p.name)).toEqual(['FLIPKART', 'BLINKIT', 'MEESHO']);
    expect(parsed.pendingPlatforms.map((p) => p.name)).toEqual(['AMAZON SC']);

    // Blended ROI must be weighted sum(sales) / sum(spend), not simple average of ROIs
    const expectedSales =
      1286776 + 1572706 + 1536401 + 1123235 + 3120609 + 2375475 + 801505 + 1952762;
    const expectedSpend =
      64730.9 + 209988 + 232000.2 + 61483.65 + 397613 + 471303.3 + 322508.85 + 92495.45;
    expect(parsed.totalSales).toBeCloseTo(expectedSales, 2);
    expect(parsed.totalSpend).toBeCloseTo(expectedSpend, 2);
    expect(parsed.blendedRoi).toBeCloseTo(expectedSales / expectedSpend, 4);
    expect(parsed.blendedAcos).toBeCloseTo((expectedSpend / expectedSales) * 100, 4);

    // Flipkart dropped sharply from Sep (5.04x) to Nov (2.49x) → warning insight generated
    const fkDrop = parsed.insights.find((i) => i.id === 'roi-drop-FLIPKART');
    expect(fkDrop).toBeDefined();
    expect(fkDrop?.tone).toBe('warning');
  });

  it('slices data accurately by month and platform via buildScopedView', () => {
    const parsed = parseMarketingRows(SAMPLE_ROWS, 'Sheet1');

    const mayView = buildScopedView(parsed, 'may', 'all');
    expect(mayView.scopeLabel).toBe('May');
    expect(mayView.totalSales).toBeCloseTo(1536401 + 1123235 + 3120609, 2);
    expect(mayView.totalSpend).toBeCloseTo(232000.2 + 61483.65 + 397613, 2);
    expect(mayView.topRoiPlatform?.name).toBe('MEESHO');
    expect(mayView.topSpendPlatform?.name).toBe('BLINKIT');
    expect(mayView.spendMoMPct).not.toBeNull();

    const meeshoAll = buildScopedView(parsed, 'all', 'MEESHO');
    expect(meeshoAll.activePlatforms).toHaveLength(1);
    expect(meeshoAll.activePlatforms[0].name).toBe('MEESHO');
    expect(meeshoAll.months[0].totalSales).toBe(1286776);
  });

  it('skips blank rows and summary total rows cleanly', () => {
    const withTotal = [
      ...SAMPLE_ROWS,
      ['', '', '', '', ''],
      ['TOTAL', '', '99999999', '9999999', '10'],
    ];
    const parsed = parseMarketingRows(withTotal, 'Sheet1');
    expect(parsed.months.map((m) => m.shortLabel)).toEqual(['Apr', 'May', 'Sep', 'Nov']);
  });
});
