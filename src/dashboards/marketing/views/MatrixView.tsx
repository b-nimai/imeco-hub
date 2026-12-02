import { useMemo, useState } from 'react';

import {
  fmtAcos,
  fmtINR,
  fmtINRFull,
  fmtRoi,
  platformBrand,
  roiTier,
} from '@/dashboards/marketing/data/format';
import type { MarketingData, MarketingRecord } from '@/dashboards/marketing/data/types';
import { cn } from '@/shared/lib/utils';

type MatrixMetric = 'roi' | 'spend' | 'sales' | 'acos';

const METRICS: { id: MatrixMetric; label: string; hint: string }[] = [
  { id: 'roi', label: 'ROI (ROAS)', hint: 'Ads Sales ÷ Ads Spend (higher is better)' },
  { id: 'spend', label: 'Ads Spend', hint: 'Monthly ad spend per platform in ₹' },
  { id: 'sales', label: 'Ads Sales', hint: 'Monthly ad-attributed sales per platform in ₹' },
  { id: 'acos', label: 'ACOS %', hint: 'Ads Spend ÷ Ads Sales (lower is better)' },
];

function acosCellClass(acos: number | null): string {
  if (acos === null) return 'bg-muted/15 text-muted-foreground border-transparent';
  if (acos <= 10)
    return 'bg-emerald-500/15 text-emerald-950 border-emerald-600/30 dark:bg-emerald-500/18 dark:text-emerald-300 dark:border-emerald-500/30';
  if (acos <= 17)
    return 'bg-green-500/15 text-green-950 border-green-600/30 dark:bg-green-500/12 dark:text-green-300 dark:border-green-500/25';
  if (acos <= 25)
    return 'bg-amber-500/15 text-amber-950 border-amber-600/35 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25';
  return 'bg-rose-500/15 text-rose-950 border-rose-600/30 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
}

function amountCellStyle(value: number, maxVal: number, rgb: string) {
  if (value <= 0 || maxVal <= 0) return undefined;
  const ratio = Math.min(1, value / maxVal);
  const alpha = 0.06 + ratio * 0.28;
  return {
    backgroundColor: `rgba(${rgb}, ${alpha.toFixed(3)})`,
    borderColor: `rgba(${rgb}, ${(alpha + 0.14).toFixed(3)})`,
  };
}

export default function MatrixView({
  data,
  platformFilter,
  onSelectPlatform,
}: {
  data: MarketingData;
  platformFilter: string | 'all';
  onSelectPlatform: (name: string) => void;
}) {
  const [metric, setMetric] = useState<MatrixMetric>('roi');
  const [showPending, setShowPending] = useState(false);

  const rows = useMemo(() => {
    const base = showPending ? data.platforms : data.activePlatforms;
    return platformFilter === 'all' ? base : base.filter((p) => p.name === platformFilter);
  }, [data.platforms, data.activePlatforms, showPending, platformFilter]);

  const { maxSpend, maxSales } = useMemo(() => {
    let sp = 0;
    let sa = 0;
    for (const p of data.activePlatforms) {
      for (const r of p.monthly) {
        if (r.adsSpend > sp) sp = r.adsSpend;
        if (r.adsSales > sa) sa = r.adsSales;
      }
    }
    return { maxSpend: sp, maxSales: sa };
  }, [data.activePlatforms]);

  const activeMetricMeta = METRICS.find((m) => m.id === metric) ?? METRICS[0];

  function renderCell(rec: MarketingRecord | undefined) {
    if (!rec || !rec.hasData) {
      return (
        <div className="flex h-12 items-center justify-center rounded-lg border border-transparent bg-muted/15 font-mono text-xs text-muted-foreground/50">
          —
        </div>
      );
    }

    if (metric === 'roi') {
      const tier = roiTier(rec.roi);
      return (
        <div
          className={cn(
            'flex h-12 flex-col items-center justify-center rounded-lg border px-1.5 font-mono tabular-nums',
            tier.cellClass,
          )}
          title={`${rec.platform} · ${rec.monthLabel}\nSales: ${fmtINRFull(rec.adsSales)}\nSpend: ${fmtINRFull(rec.adsSpend)}\nROI: ${fmtRoi(rec.roi)}`}
        >
          <span className="text-xs font-bold">{fmtRoi(rec.roi)}</span>
          <span className="text-[10px] opacity-80">{fmtINR(rec.adsSpend)}</span>
        </div>
      );
    }

    if (metric === 'acos') {
      return (
        <div
          className={cn(
            'flex h-12 flex-col items-center justify-center rounded-lg border px-1.5 font-mono tabular-nums',
            acosCellClass(rec.acos),
          )}
          title={`${rec.platform} · ${rec.monthLabel}\nACOS: ${fmtAcos(rec.acos)}\nSpend: ${fmtINRFull(rec.adsSpend)} / Sales: ${fmtINRFull(rec.adsSales)}`}
        >
          <span className="text-xs font-bold">{fmtAcos(rec.acos)}</span>
          <span className="text-[10px] opacity-80">{fmtRoi(rec.roi)}</span>
        </div>
      );
    }

    if (metric === 'spend') {
      return (
        <div
          style={amountCellStyle(rec.adsSpend, maxSpend, '56, 189, 248')}
          className="flex h-12 flex-col items-center justify-center rounded-lg border px-1.5 font-mono text-foreground tabular-nums"
          title={`${rec.platform} · ${rec.monthLabel}\nSpend: ${fmtINRFull(rec.adsSpend)}\nROI: ${fmtRoi(rec.roi)}`}
        >
          <span className="text-xs font-bold">{fmtINR(rec.adsSpend)}</span>
          <span className="text-[10px] text-muted-foreground">{fmtRoi(rec.roi)}</span>
        </div>
      );
    }

    return (
      <div
        style={amountCellStyle(rec.adsSales, maxSales, '16, 185, 129')}
        className="flex h-12 flex-col items-center justify-center rounded-lg border px-1.5 font-mono text-foreground tabular-nums"
        title={`${rec.platform} · ${rec.monthLabel}\nSales: ${fmtINRFull(rec.adsSales)}\nROI: ${fmtRoi(rec.roi)}`}
      >
        <span className="text-xs font-bold">{fmtINR(rec.adsSales)}</span>
        <span className="text-[10px] text-muted-foreground">{fmtRoi(rec.roi)}</span>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="card-glass flex flex-col gap-3 rounded-xl p-4">
        {/* Matrix Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="eyebrow">Month × Platform Heatmap Matrix</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {activeMetricMeta.hint} · Click any platform to inspect its full trend drawer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
              {METRICS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetric(m.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    metric === m.id
                      ? 'bg-primary font-semibold text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {data.pendingPlatforms.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPending((v) => !v)}
                className={cn(
                  'h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors',
                  showPending
                    ? 'border-primary/50 bg-primary/12 text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                {showPending ? 'Hide' : 'Show'} {data.pendingPlatforms.length} awaiting data
              </button>
            )}
          </div>
        </div>

        {/* Color Legend (ROI / ACOS modes) */}
        {(metric === 'roi' || metric === 'acos') && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">Heatmap scale:</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-emerald-500/50 ring-1 ring-emerald-500/60" />
              {metric === 'roi' ? '10x+ Star' : '≤10% Excellent'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-green-500/40 ring-1 ring-green-500/50" />
              {metric === 'roi' ? '6–10x Strong' : '10–17% Strong'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-amber-500/40 ring-1 ring-amber-500/50" />
              {metric === 'roi' ? '4–6x Moderate' : '17–25% Watch'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-rose-500/40 ring-1 ring-rose-500/60" />
              {metric === 'roi' ? '<4x Low ROI' : '>25% High ACOS'}
            </span>
          </div>
        )}

        {/* Cross-Tab Grid */}
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-1.5 text-left">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-[165px] rounded-lg bg-card px-3 py-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Platform
                </th>
                {data.months.map((m) => (
                  <th
                    key={m.key}
                    className="min-w-[92px] rounded-lg bg-muted/35 px-2 py-2 text-center font-mono text-[11px] font-semibold text-foreground"
                  >
                    {m.shortLabel}
                  </th>
                ))}
                <th className="min-w-[110px] rounded-lg bg-primary/12 px-2 py-2 text-center font-mono text-[11px] font-bold text-primary uppercase">
                  Blended / Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p, idx) => {
                const brand = platformBrand(p.name, idx);
                const pTier = roiTier(p.roi);
                return (
                  <tr key={p.name} className={!p.hasData ? 'opacity-50' : undefined}>
                    <td className="sticky left-0 z-10 rounded-lg border border-border/70 bg-card/95 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => onSelectPlatform(p.name)}
                        className="group flex w-full items-center gap-2 text-left"
                      >
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: brand.color }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-foreground group-hover:text-primary">
                            {p.name}
                          </div>
                          <div className="font-mono text-[10px] text-muted-foreground">
                            {p.hasData ? fmtINR(p.totalSpend) : 'No entries'}
                          </div>
                        </div>
                      </button>
                    </td>

                    {data.months.map((m) => (
                      <td key={m.key} className="p-0">
                        {renderCell(m.byPlatform[p.name])}
                      </td>
                    ))}

                    <td className="p-0">
                      <div
                        className={cn(
                          'flex h-12 flex-col items-center justify-center rounded-lg border border-border/80 bg-muted/30 px-2 font-mono tabular-nums',
                          metric === 'roi' && p.roi !== null && pTier.textClass,
                        )}
                      >
                        <span className="text-xs font-bold">
                          {metric === 'roi'
                            ? fmtRoi(p.roi)
                            : metric === 'acos'
                              ? fmtAcos(p.acos)
                              : metric === 'spend'
                                ? fmtINR(p.totalSpend)
                                : fmtINR(p.totalSales)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {metric === 'spend'
                            ? fmtRoi(p.roi)
                            : metric === 'sales'
                              ? fmtRoi(p.roi)
                              : fmtINR(p.totalSpend)}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="sticky left-0 z-10 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs font-bold text-foreground uppercase">
                  All Platforms Blended
                </td>
                {data.months.map((m) => {
                  const mTier = roiTier(m.roi);
                  return (
                    <td key={m.key} className="p-0">
                      <div className="flex h-12 flex-col items-center justify-center rounded-lg border border-border/80 bg-muted/40 px-1.5 font-mono tabular-nums">
                        <span
                          className={cn(
                            'text-xs font-bold',
                            metric === 'roi' ? mTier.textClass : 'text-foreground',
                          )}
                        >
                          {metric === 'roi'
                            ? fmtRoi(m.roi)
                            : metric === 'acos'
                              ? fmtAcos(m.acos)
                              : metric === 'spend'
                                ? fmtINR(m.totalSpend)
                                : fmtINR(m.totalSales)}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {metric === 'spend' || metric === 'sales'
                            ? fmtRoi(m.roi)
                            : fmtINR(m.totalSpend)}
                        </span>
                      </div>
                    </td>
                  );
                })}
                <td className="p-0">
                  <div className="flex h-12 flex-col items-center justify-center rounded-lg border border-primary/40 bg-primary/12 px-2 font-mono tabular-nums">
                    <span className="text-xs font-bold text-primary">
                      {metric === 'roi'
                        ? fmtRoi(data.blendedRoi)
                        : metric === 'acos'
                          ? fmtAcos(data.blendedAcos)
                          : metric === 'spend'
                            ? fmtINR(data.totalSpend)
                            : fmtINR(data.totalSales)}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {metric === 'spend' || metric === 'sales'
                        ? fmtRoi(data.blendedRoi)
                        : fmtINR(data.totalSpend)}
                    </span>
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
