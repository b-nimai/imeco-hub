import { fmtDeltaPct, fmtINR, fmtRoi } from '@/dashboards/marketing/data/format';
import type {
  MarketingData,
  MarketingInsight,
  MarketingRecord,
  MonthSummary,
  PlatformSummary,
  ScopedMarketingView,
} from '@/dashboards/marketing/data/types';
import type { RangeMap, Rows } from '@/shared/data/sheetsClient';

interface MonthMeta {
  key: string;
  label: string;
  shortLabel: string;
  order: number;
}

// Indian Fiscal Year order: Apr (0) → Mar (11).
const FY_MONTHS: Record<string, { label: string; shortLabel: string; order: number }> = {
  apr: { label: 'April', shortLabel: 'Apr', order: 0 },
  april: { label: 'April', shortLabel: 'Apr', order: 0 },
  may: { label: 'May', shortLabel: 'May', order: 1 },
  jun: { label: 'June', shortLabel: 'Jun', order: 2 },
  june: { label: 'June', shortLabel: 'Jun', order: 2 },
  jul: { label: 'July', shortLabel: 'Jul', order: 3 },
  july: { label: 'July', shortLabel: 'Jul', order: 3 },
  aug: { label: 'August', shortLabel: 'Aug', order: 4 },
  august: { label: 'August', shortLabel: 'Aug', order: 4 },
  sep: { label: 'September', shortLabel: 'Sep', order: 5 },
  sept: { label: 'September', shortLabel: 'Sep', order: 5 },
  september: { label: 'September', shortLabel: 'Sep', order: 5 },
  oct: { label: 'October', shortLabel: 'Oct', order: 6 },
  october: { label: 'October', shortLabel: 'Oct', order: 6 },
  nov: { label: 'November', shortLabel: 'Nov', order: 7 },
  november: { label: 'November', shortLabel: 'Nov', order: 7 },
  dec: { label: 'December', shortLabel: 'Dec', order: 8 },
  december: { label: 'December', shortLabel: 'Dec', order: 8 },
  jan: { label: 'January', shortLabel: 'Jan', order: 9 },
  january: { label: 'January', shortLabel: 'Jan', order: 9 },
  feb: { label: 'February', shortLabel: 'Feb', order: 10 },
  february: { label: 'February', shortLabel: 'Feb', order: 10 },
  mar: { label: 'March', shortLabel: 'Mar', order: 11 },
  march: { label: 'March', shortLabel: 'Mar', order: 11 },
};

export function normalizeMonth(raw: string, fallbackIndex: number): MonthMeta {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  const m = cleaned.match(/^([a-zA-Z]+)(?:\s*['’-]?\s*(\d{2,4}))?$/);
  if (m) {
    const token = m[1].toLowerCase();
    const yearRaw = m[2];
    const hit = FY_MONTHS[token];
    if (hit) {
      const yearNum = yearRaw
        ? yearRaw.length === 2
          ? 2000 + Number(yearRaw)
          : Number(yearRaw)
        : null;
      const yearSuffix = yearNum ? ` '${String(yearNum).slice(-2)}` : '';
      const order = yearNum ? yearNum * 100 + hit.order : hit.order;
      return {
        key: `${hit.shortLabel.toLowerCase()}${yearNum ?? ''}`,
        label: `${hit.label}${yearSuffix}`,
        shortLabel: `${hit.shortLabel}${yearSuffix}`,
        order,
      };
    }
  }
  const key = cleaned.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return {
    key: key || `m-${fallbackIndex}`,
    label: cleaned,
    shortLabel: cleaned.slice(0, 6),
    order: 10_000 + fallbackIndex,
  };
}

export function parseNumber(cell: unknown): number {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : 0;
  if (cell === null || cell === undefined) return 0;
  const raw = String(cell).trim();
  if (!raw || raw.startsWith('#')) return 0; // ignores #DIV/0!, #N/A, #VALUE!
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function resolveColumns(header: string[]) {
  const norm = header.map((h) => String(h ?? '').trim().toLowerCase());
  const monthCol = norm.findIndex((h) => /\bmonth\b|\bperiod\b|\bdate\b/.test(h));
  const platformCol = norm.findIndex((h) => /\bplatform\b|\bchannel\b|\bmarketplace\b/.test(h));
  const salesCol = norm.findIndex((h) => /\bsales\b|\brevenue\b|\bgmv\b/.test(h));
  const spendCol = norm.findIndex((h) => /\bspent\b|\bspend\b|\bcost\b|\bbudget\b/.test(h));
  return {
    monthCol: monthCol >= 0 ? monthCol : 0,
    platformCol: platformCol >= 0 ? platformCol : 1,
    salesCol: salesCol >= 0 ? salesCol : 2,
    spendCol: spendCol >= 0 ? spendCol : 3,
  };
}

function pctChange(curr: number | null, prev: number | null): number | null {
  if (curr === null || prev === null || prev <= 0) return null;
  return ((curr - prev) / prev) * 100;
}

export function extractSheetRows(ranges: RangeMap): { sheetName: string; rows: Rows } {
  const entries = Object.entries(ranges);
  if (!entries.length) return { sheetName: 'Sheet1', rows: [] };
  const [rangeKey, rows] = entries[0];
  const nameMatch = rangeKey.match(/^'?([^'!]+)'?!/);
  return { sheetName: nameMatch ? nameMatch[1] : 'Sheet1', rows: rows ?? [] };
}

export function parseMarketingRows(rows: Rows, sheetName = 'Sheet1'): MarketingData {
  if (!rows.length) {
    return {
      sheetName,
      months: [],
      platforms: [],
      activePlatforms: [],
      pendingPlatforms: [],
      totalSales: 0,
      totalSpend: 0,
      blendedRoi: null,
      blendedAcos: null,
      insights: [],
    };
  }

  const { monthCol, platformCol, salesCol, spendCol } = resolveColumns(rows[0] ?? []);

  const monthMetaMap = new Map<string, MonthMeta>();
  const platformOrder: string[] = [];
  // Map key: `${monthKey}::${platform}`
  const cellMap = new Map<string, { sales: number; spend: number }>();

  let lastMonthRaw = '';

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] ?? [];
    const monthCell = String(row[monthCol] ?? '').trim();
    const platformRaw = String(row[platformCol] ?? '').trim();

    if (!monthCell && !platformRaw) continue;
    // Skip summary/total rows if someone adds a bottom TOTAL row to the sheet later.
    if (/^(grand\s*)?total$/i.test(monthCell) || /^(grand\s*)?total$/i.test(platformRaw)) continue;

    const effectiveMonth = monthCell || lastMonthRaw;
    if (!effectiveMonth || !platformRaw) continue;
    lastMonthRaw = effectiveMonth;

    const mMeta = normalizeMonth(effectiveMonth, monthMetaMap.size);
    if (!monthMetaMap.has(mMeta.key)) monthMetaMap.set(mMeta.key, mMeta);

    const platform = platformRaw.replace(/\s+/g, ' ');
    if (!platformOrder.includes(platform)) platformOrder.push(platform);

    const sales = parseNumber(row[salesCol]);
    const spend = parseNumber(row[spendCol]);
    const cellKey = `${mMeta.key}::${platform}`;
    const existing = cellMap.get(cellKey);
    if (existing) {
      existing.sales += sales;
      existing.spend += spend;
    } else {
      cellMap.set(cellKey, { sales, spend });
    }
  }

  const orderedMonths = [...monthMetaMap.values()].sort((a, b) => a.order - b.order);

  // Build MonthSummary objects
  const months: MonthSummary[] = orderedMonths.map((m) => {
    const byPlatform: Record<string, MarketingRecord> = {};
    let totalSales = 0;
    let totalSpend = 0;
    let activePlatformCount = 0;

    for (const platform of platformOrder) {
      const cell = cellMap.get(`${m.key}::${platform}`);
      const adsSales = cell?.sales ?? 0;
      const adsSpend = cell?.spend ?? 0;
      const hasData = adsSales > 0 || adsSpend > 0;
      const roi = adsSpend > 0 ? adsSales / adsSpend : null;
      const acos = adsSales > 0 ? (adsSpend / adsSales) * 100 : null;

      byPlatform[platform] = {
        monthKey: m.key,
        monthLabel: m.shortLabel,
        platform,
        adsSales,
        adsSpend,
        roi,
        acos,
        hasData,
      };

      totalSales += adsSales;
      totalSpend += adsSpend;
      if (hasData) activePlatformCount += 1;
    }

    return {
      key: m.key,
      label: m.label,
      shortLabel: m.shortLabel,
      order: m.order,
      totalSales,
      totalSpend,
      roi: totalSpend > 0 ? totalSales / totalSpend : null,
      acos: totalSales > 0 ? (totalSpend / totalSales) * 100 : null,
      activePlatformCount,
      spendMoMPct: null,
      salesMoMPct: null,
      roiMoMPct: null,
      byPlatform,
    };
  });

  // Compute month-over-month deltas
  for (let i = 1; i < months.length; i++) {
    const curr = months[i];
    const prev = months[i - 1];
    curr.spendMoMPct = pctChange(curr.totalSpend, prev.totalSpend);
    curr.salesMoMPct = pctChange(curr.totalSales, prev.totalSales);
    curr.roiMoMPct = pctChange(curr.roi, prev.roi);
  }

  const totalSales = months.reduce((s, m) => s + m.totalSales, 0);
  const totalSpend = months.reduce((s, m) => s + m.totalSpend, 0);
  const blendedRoi = totalSpend > 0 ? totalSales / totalSpend : null;
  const blendedAcos = totalSales > 0 ? (totalSpend / totalSales) * 100 : null;

  // Build PlatformSummary objects
  const platforms: PlatformSummary[] = platformOrder.map((name) => {
    const monthly = months.map((m) => m.byPlatform[name]);
    const pSales = monthly.reduce((s, r) => s + r.adsSales, 0);
    const pSpend = monthly.reduce((s, r) => s + r.adsSpend, 0);
    const activeRecs = monthly.filter((r) => r.hasData);
    const latestRecord = activeRecs.length > 0 ? activeRecs[activeRecs.length - 1] : null;
    const previousRecord = activeRecs.length > 1 ? activeRecs[activeRecs.length - 2] : null;

    return {
      name,
      totalSales: pSales,
      totalSpend: pSpend,
      roi: pSpend > 0 ? pSales / pSpend : null,
      acos: pSales > 0 ? (pSpend / pSales) * 100 : null,
      spendSharePct: totalSpend > 0 ? (pSpend / totalSpend) * 100 : 0,
      salesSharePct: totalSales > 0 ? (pSales / totalSales) * 100 : 0,
      activeMonths: activeRecs.length,
      hasData: activeRecs.length > 0,
      monthly,
      latestRecord,
      previousRecord,
      roiMoMPct: pctChange(latestRecord?.roi ?? null, previousRecord?.roi ?? null),
      spendMoMPct: pctChange(latestRecord?.adsSpend ?? null, previousRecord?.adsSpend ?? null),
      salesMoMPct: pctChange(latestRecord?.adsSales ?? null, previousRecord?.adsSales ?? null),
    };
  });

  // Sort active platforms by total spend descending, keeping pending platforms in sheet order at the end.
  platforms.sort((a, b) => {
    if (a.hasData !== b.hasData) return a.hasData ? -1 : 1;
    if (b.totalSpend !== a.totalSpend) return b.totalSpend - a.totalSpend;
    return b.totalSales - a.totalSales;
  });

  const activePlatforms = platforms.filter((p) => p.hasData);
  const pendingPlatforms = platforms.filter((p) => !p.hasData);
  const insights = buildInsights(months, activePlatforms, pendingPlatforms);

  return {
    sheetName,
    months,
    platforms,
    activePlatforms,
    pendingPlatforms,
    totalSales,
    totalSpend,
    blendedRoi,
    blendedAcos,
    insights,
  };
}

function buildInsights(
  months: MonthSummary[],
  activePlatforms: PlatformSummary[],
  pendingPlatforms: PlatformSummary[],
): MarketingInsight[] {
  const insights: MarketingInsight[] = [];
  const latestMonth = [...months].reverse().find((m) => m.totalSpend > 0 || m.totalSales > 0);
  if (!latestMonth || !activePlatforms.length) return insights;

  // 1. Sharpest MoM ROI drop in the latest month (warning)
  const drops = activePlatforms
    .filter(
      (p) =>
        p.latestRecord?.monthKey === latestMonth.key &&
        p.previousRecord &&
        p.roiMoMPct !== null &&
        p.roiMoMPct <= -15,
    )
    .sort((a, b) => (a.roiMoMPct ?? 0) - (b.roiMoMPct ?? 0));

  for (const p of drops.slice(0, 2)) {
    insights.push({
      id: `roi-drop-${p.name}`,
      tone: 'warning',
      platform: p.name,
      title: `${p.name} ROI dipped in ${latestMonth.shortLabel}`,
      detail: `Dropped from ${fmtRoi(p.previousRecord?.roi)} (${p.previousRecord?.monthLabel}) to ${fmtRoi(p.latestRecord?.roi)} on ${fmtINR(p.latestRecord?.adsSpend)} spend.`,
      metric: fmtDeltaPct(p.roiMoMPct),
    });
  }

  // 2. Standout efficiency leader (positive)
  const bestRoi = [...activePlatforms]
    .filter((p) => p.roi !== null)
    .sort((a, b) => (b.roi ?? 0) - (a.roi ?? 0))[0];
  if (bestRoi) {
    insights.push({
      id: `top-roi-${bestRoi.name}`,
      tone: 'positive',
      platform: bestRoi.name,
      title: `${bestRoi.name} leads ROI efficiency`,
      detail: `Generates ${bestRoi.salesSharePct.toFixed(1)}% of ad sales using only ${bestRoi.spendSharePct.toFixed(1)}% of total ad budget (${fmtINR(bestRoi.totalSpend)}).`,
      metric: fmtRoi(bestRoi.roi),
    });
  }

  // 3. Biggest MoM ROI improvement in the latest month (positive)
  const risers = activePlatforms
    .filter(
      (p) =>
        p.latestRecord?.monthKey === latestMonth.key &&
        p.previousRecord &&
        p.roiMoMPct !== null &&
        p.roiMoMPct >= 10,
    )
    .sort((a, b) => (b.roiMoMPct ?? 0) - (a.roiMoMPct ?? 0));

  if (risers[0] && risers[0].name !== bestRoi?.name) {
    const r = risers[0];
    insights.push({
      id: `roi-rise-${r.name}`,
      tone: 'positive',
      platform: r.name,
      title: `${r.name} ROI improved in ${latestMonth.shortLabel}`,
      detail: `Rose from ${fmtRoi(r.previousRecord?.roi)} (${r.previousRecord?.monthLabel}) to ${fmtRoi(r.latestRecord?.roi)} (${fmtINR(r.latestRecord?.adsSales)} sales).`,
      metric: fmtDeltaPct(r.roiMoMPct),
    });
  }

  // 4. Pending platforms awaiting sheet entries
  if (pendingPlatforms.length > 0 && insights.length < 4) {
    insights.push({
      id: 'pending-platforms',
      tone: 'neutral',
      title: `${pendingPlatforms.length} tracked platforms awaiting data`,
      detail: `${pendingPlatforms.map((p) => p.name).join(', ')} have no spend logged yet — they will appear automatically once filled in the sheet.`,
      metric: `${activePlatforms.length}/${activePlatforms.length + pendingPlatforms.length} live`,
    });
  }

  return insights.slice(0, 4);
}

/**
 * Slice MarketingData by selected month (`'all'` or a `monthKey`) and optional platform filter.
 * All aggregates (blended ROI, ACOS, shares, MoM deltas) are recomputed accurately for the scope.
 */
export function buildScopedView(
  data: MarketingData,
  monthKey: string | 'all',
  platformFilter: string | 'all',
): ScopedMarketingView {
  const selectedMonthIdx =
    monthKey === 'all' ? -1 : data.months.findIndex((m) => m.key === monthKey);
  const selectedMonth = selectedMonthIdx >= 0 ? data.months[selectedMonthIdx] : null;
  const prevMonth = selectedMonthIdx > 0 ? data.months[selectedMonthIdx - 1] : null;

  // Monthly trend series respects the platformFilter (so selecting "BLINKIT" shows Blinkit's full monthly curve)
  const scopedMonths: MonthSummary[] = data.months.map((m) => {
    if (platformFilter === 'all') return m;
    const rec = m.byPlatform[platformFilter];
    const totalSales = rec?.adsSales ?? 0;
    const totalSpend = rec?.adsSpend ?? 0;
    return {
      ...m,
      totalSales,
      totalSpend,
      roi: totalSpend > 0 ? totalSales / totalSpend : null,
      acos: totalSales > 0 ? (totalSpend / totalSales) * 100 : null,
      activePlatformCount: rec?.hasData ? 1 : 0,
      spendMoMPct: null,
      salesMoMPct: null,
      roiMoMPct: null,
    };
  });

  if (platformFilter !== 'all') {
    for (let i = 1; i < scopedMonths.length; i++) {
      scopedMonths[i].spendMoMPct = pctChange(
        scopedMonths[i].totalSpend,
        scopedMonths[i - 1].totalSpend,
      );
      scopedMonths[i].salesMoMPct = pctChange(
        scopedMonths[i].totalSales,
        scopedMonths[i - 1].totalSales,
      );
      scopedMonths[i].roiMoMPct = pctChange(scopedMonths[i].roi, scopedMonths[i - 1].roi);
    }
  }

  // Filter platforms list
  const candidatePlatforms =
    platformFilter === 'all'
      ? data.platforms
      : data.platforms.filter((p) => p.name === platformFilter);

  const rawPlatformTotals = candidatePlatforms.map((p) => {
    if (!selectedMonth) {
      return {
        platform: p,
        sales: p.totalSales,
        spend: p.totalSpend,
        activeMonths: p.activeMonths,
        latestRecord: p.latestRecord,
        previousRecord: p.previousRecord,
        roiMoMPct: p.roiMoMPct,
        spendMoMPct: p.spendMoMPct,
        salesMoMPct: p.salesMoMPct,
      };
    }
    const currRec = selectedMonth.byPlatform[p.name] ?? null;
    const prevRec = prevMonth?.byPlatform[p.name] ?? null;
    const sales = currRec?.adsSales ?? 0;
    const spend = currRec?.adsSpend ?? 0;
    return {
      platform: p,
      sales,
      spend,
      activeMonths: currRec?.hasData ? 1 : 0,
      latestRecord: currRec?.hasData ? currRec : null,
      previousRecord: prevRec?.hasData ? prevRec : null,
      roiMoMPct: pctChange(currRec?.roi ?? null, prevRec?.roi ?? null),
      spendMoMPct: pctChange(currRec?.hasData ? spend : null, prevRec?.hasData ? prevRec.adsSpend : null),
      salesMoMPct: pctChange(currRec?.hasData ? sales : null, prevRec?.hasData ? prevRec.adsSales : null),
    };
  });

  const totalSales = rawPlatformTotals.reduce((s, r) => s + r.sales, 0);
  const totalSpend = rawPlatformTotals.reduce((s, r) => s + r.spend, 0);
  const blendedRoi = totalSpend > 0 ? totalSales / totalSpend : null;
  const blendedAcos = totalSales > 0 ? (totalSpend / totalSales) * 100 : null;

  const platforms: PlatformSummary[] = rawPlatformTotals
    .map((item) => ({
      ...item.platform,
      totalSales: item.sales,
      totalSpend: item.spend,
      roi: item.spend > 0 ? item.sales / item.spend : null,
      acos: item.sales > 0 ? (item.spend / item.sales) * 100 : null,
      spendSharePct: totalSpend > 0 ? (item.spend / totalSpend) * 100 : 0,
      salesSharePct: totalSales > 0 ? (item.sales / totalSales) * 100 : 0,
      activeMonths: item.activeMonths,
      hasData: item.sales > 0 || item.spend > 0,
      latestRecord: item.latestRecord,
      previousRecord: item.previousRecord,
      roiMoMPct: item.roiMoMPct,
      spendMoMPct: item.spendMoMPct,
      salesMoMPct: item.salesMoMPct,
    }))
    .sort((a, b) => {
      if (a.hasData !== b.hasData) return a.hasData ? -1 : 1;
      if (b.totalSpend !== a.totalSpend) return b.totalSpend - a.totalSpend;
      return b.totalSales - a.totalSales;
    });

  const activePlatforms = platforms.filter((p) => p.hasData);
  const pendingPlatforms = platforms.filter((p) => !p.hasData);

  const activeMonthCount = Math.max(
    1,
    scopedMonths.filter((m) => m.totalSpend > 0 || m.totalSales > 0).length,
  );

  const scopedSelectedMonth = selectedMonth
    ? scopedMonths[selectedMonthIdx]
    : null;

  const topRoiPlatform =
    [...activePlatforms]
      .filter((p) => p.roi !== null)
      .sort((a, b) => (b.roi ?? 0) - (a.roi ?? 0))[0] ?? null;

  const topSpendPlatform =
    [...activePlatforms].sort((a, b) => b.totalSpend - a.totalSpend)[0] ?? null;

  const scopeLabel = selectedMonth
    ? selectedMonth.label
    : scopedMonths.length > 1
      ? `${scopedMonths[0].shortLabel} – ${scopedMonths[scopedMonths.length - 1].shortLabel}`
      : (scopedMonths[0]?.label ?? 'All Months');

  return {
    scopeLabel,
    monthKey,
    platformFilter,
    totalSales,
    totalSpend,
    blendedRoi,
    blendedAcos,
    spendMoMPct: scopedSelectedMonth?.spendMoMPct ?? null,
    salesMoMPct: scopedSelectedMonth?.salesMoMPct ?? null,
    roiMoMPct: scopedSelectedMonth?.roiMoMPct ?? null,
    avgMonthlySpend: totalSpend / activeMonthCount,
    avgMonthlySales: totalSales / activeMonthCount,
    months: scopedMonths,
    platforms,
    activePlatforms,
    pendingPlatforms,
    topRoiPlatform,
    topSpendPlatform,
  };
}
