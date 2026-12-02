export interface MarketingRecord {
  monthKey: string;
  monthLabel: string;
  platform: string;
  adsSales: number;
  adsSpend: number;
  /** Computed as adsSales / adsSpend when adsSpend > 0; null otherwise. */
  roi: number | null;
  /** Advertising Cost of Sales (%): (adsSpend / adsSales) * 100 when adsSales > 0. */
  acos: number | null;
  hasData: boolean;
}

export interface MonthSummary {
  key: string;
  label: string;
  shortLabel: string;
  order: number;
  totalSales: number;
  totalSpend: number;
  roi: number | null;
  acos: number | null;
  activePlatformCount: number;
  /** Percentage change vs the immediately preceding month. */
  spendMoMPct: number | null;
  salesMoMPct: number | null;
  /** Percentage change in ROI vs the immediately preceding month. */
  roiMoMPct: number | null;
  /** Per-platform entries for this month (keyed by platform name). */
  byPlatform: Record<string, MarketingRecord>;
}

export interface PlatformSummary {
  name: string;
  totalSales: number;
  totalSpend: number;
  roi: number | null;
  acos: number | null;
  spendSharePct: number;
  salesSharePct: number;
  activeMonths: number;
  hasData: boolean;
  /** Ordered month-by-month records matching the workbook's month order. */
  monthly: MarketingRecord[];
  /** Latest active month's record for this platform (if any). */
  latestRecord: MarketingRecord | null;
  /** Previous active month's record (for MoM comparison). */
  previousRecord: MarketingRecord | null;
  roiMoMPct: number | null;
  spendMoMPct: number | null;
  salesMoMPct: number | null;
}

export type InsightTone = 'positive' | 'warning' | 'neutral';

export interface MarketingInsight {
  id: string;
  tone: InsightTone;
  platform?: string;
  title: string;
  detail: string;
  metric: string;
}

export interface MarketingData {
  sheetName: string;
  months: MonthSummary[];
  /** All platforms found in the sheet, ordered by total spend desc (empty ones last). */
  platforms: PlatformSummary[];
  /** Platforms that have at least one non-zero spend or sales entry. */
  activePlatforms: PlatformSummary[];
  /** Platforms listed in the sheet with no spend/sales data yet. */
  pendingPlatforms: PlatformSummary[];
  totalSales: number;
  totalSpend: number;
  blendedRoi: number | null;
  blendedAcos: number | null;
  insights: MarketingInsight[];
}

export interface ScopedMarketingView {
  scopeLabel: string;
  monthKey: string | 'all';
  platformFilter: string | 'all';
  totalSales: number;
  totalSpend: number;
  blendedRoi: number | null;
  blendedAcos: number | null;
  spendMoMPct: number | null;
  salesMoMPct: number | null;
  roiMoMPct: number | null;
  avgMonthlySpend: number;
  avgMonthlySales: number;
  months: MonthSummary[];
  platforms: PlatformSummary[];
  activePlatforms: PlatformSummary[];
  pendingPlatforms: PlatformSummary[];
  topRoiPlatform: PlatformSummary | null;
  topSpendPlatform: PlatformSummary | null;
}
