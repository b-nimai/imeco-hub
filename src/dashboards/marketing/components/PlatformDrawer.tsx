import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo } from 'react';

import { MonthlyTrendChart } from '@/dashboards/marketing/components/MonthlyTrendChart';
import {
  fmtAcos,
  fmtDeltaPct,
  fmtINR,
  fmtINRFull,
  fmtRoi,
  fmtShare,
  platformBrand,
  roiTier,
} from '@/dashboards/marketing/data/format';
import type { MonthSummary, PlatformSummary } from '@/dashboards/marketing/data/types';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table';
import { cn } from '@/shared/lib/utils';

/**
 * Right-side slide-over drawer showing a single platform's full monthly trajectory,
 * blended efficiency KPIs, and month-by-month spend/sales/ROI/ACOS breakdown.
 */
export function PlatformDrawer({
  platform,
  allPlatforms,
  allMonths,
  onSelectPlatform,
  onClose,
}: {
  platform: PlatformSummary | null;
  allPlatforms: PlatformSummary[];
  allMonths: MonthSummary[];
  onSelectPlatform: (name: string) => void;
  onClose: () => void;
}) {
  const currentIdx = platform ? allPlatforms.findIndex((p) => p.name === platform.name) : -1;
  const prevPlatform = currentIdx > 0 ? allPlatforms[currentIdx - 1] : null;
  const nextPlatform =
    currentIdx >= 0 && currentIdx < allPlatforms.length - 1 ? allPlatforms[currentIdx + 1] : null;

  const platformMonths = useMemo<MonthSummary[]>(() => {
    if (!platform) return [];
    const list: MonthSummary[] = allMonths.map((m) => {
      const rec = m.byPlatform[platform.name];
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
    for (let i = 1; i < list.length; i++) {
      const curr = list[i];
      const prev = list[i - 1];
      curr.spendMoMPct =
        prev.totalSpend > 0 ? ((curr.totalSpend - prev.totalSpend) / prev.totalSpend) * 100 : null;
      curr.salesMoMPct =
        prev.totalSales > 0 ? ((curr.totalSales - prev.totalSales) / prev.totalSales) * 100 : null;
      curr.roiMoMPct =
        curr.roi !== null && prev.roi !== null && prev.roi > 0
          ? ((curr.roi - prev.roi) / prev.roi) * 100
          : null;
    }
    return list;
  }, [platform, allMonths]);

  if (!platform) return null;

  const brand = platformBrand(platform.name, Math.max(0, currentIdx));
  const tier = roiTier(platform.roi);

  return (
    <Dialog open={Boolean(platform)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent side="right" className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="size-3 shrink-0 rounded-full"
                style={{ background: brand.color }}
              />
              <DialogTitle className="truncate text-lg">{platform.name}</DialogTitle>
              <span
                className={cn(
                  'rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums',
                  tier.badgeClass,
                )}
              >
                {fmtRoi(platform.roi)} ROI
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!prevPlatform}
                onClick={() => prevPlatform && onSelectPlatform(prevPlatform.name)}
                aria-label="Previous platform"
                className="flex size-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                disabled={!nextPlatform}
                onClick={() => nextPlatform && onSelectPlatform(nextPlatform.name)}
                aria-label="Next platform"
                className="flex size-7 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground disabled:opacity-35"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
          <DialogDescription>
            {platform.hasData
              ? `Active across ${platform.activeMonths} of ${allMonths.length} months · ${fmtShare(platform.spendSharePct)} of total ad budget · ${fmtShare(platform.salesSharePct)} of ad sales`
              : 'Tracked in the Marketing Spent sheet — awaiting spend & sales entries'}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="flex flex-col gap-4">
          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-border/80 bg-card/60 p-3">
              <div className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                Total Ads Spend
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-foreground tabular-nums">
                {fmtINR(platform.totalSpend)}
              </div>
              <div className="text-[10px] text-muted-foreground tabular-nums">
                {fmtINRFull(platform.totalSpend)}
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card/60 p-3">
              <div className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                Total Ads Sales
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {fmtINR(platform.totalSales)}
              </div>
              <div className="text-[10px] text-muted-foreground tabular-nums">
                {fmtINRFull(platform.totalSales)}
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card/60 p-3">
              <div className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                Blended ROI
              </div>
              <div className={cn('mt-1 font-mono text-lg font-bold tabular-nums', tier.textClass)}>
                {fmtRoi(platform.roi)}
              </div>
              <div className="text-[10px] text-muted-foreground">{tier.label}</div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card/60 p-3">
              <div className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                Blended ACOS
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-foreground tabular-nums">
                {fmtAcos(platform.acos)}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {platform.roiMoMPct !== null
                  ? `Latest ROI ${fmtDeltaPct(platform.roiMoMPct)} MoM`
                  : 'Spend / Ad Sales'}
              </div>
            </div>
          </div>

          {/* Monthly Chart */}
          {platform.hasData && (
            <MonthlyTrendChart
              months={platformMonths}
              title={`${platform.name} — Monthly Sales, Spend & ROI`}
              subtitle="Hover any month to inspect exact ad sales, spend, ROI and MoM shift"
              height={220}
              accentColor={brand.color}
            />
          )}

          {/* Month-by-month breakdown table */}
          <div className="rounded-xl border border-border/80 bg-card/50 p-3">
            <h3 className="eyebrow mb-2">Month-by-Month Breakdown</h3>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Ads Spend</TableHead>
                    <TableHead className="text-right">Ads Sales</TableHead>
                    <TableHead className="text-right">ROI</TableHead>
                    <TableHead className="text-right">ACOS</TableHead>
                    <TableHead className="text-right">ROI MoM</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {platformMonths.map((m) => {
                    const mTier = roiTier(m.roi);
                    const hasData = m.totalSales > 0 || m.totalSpend > 0;
                    return (
                      <TableRow key={m.key} className={!hasData ? 'opacity-50' : undefined}>
                        <TableCell className="font-medium text-foreground">{m.label}</TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {hasData ? fmtINRFull(m.totalSpend) : '—'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {hasData ? fmtINRFull(m.totalSales) : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          {m.roi !== null ? (
                            <span
                              className={cn(
                                'inline-flex rounded border px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums',
                                mTier.badgeClass,
                              )}
                            >
                              {fmtRoi(m.roi)}
                            </span>
                          ) : (
                            <span className="font-mono text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                          {fmtAcos(m.acos)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {m.roiMoMPct !== null ? (
                            <span
                              className={
                                m.roiMoMPct >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-700 dark:text-rose-400'
                              }
                            >
                              {fmtDeltaPct(m.roiMoMPct)}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
