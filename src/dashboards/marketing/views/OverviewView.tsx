import {
  AlertTriangle,
  ArrowUpDown,
  Award,
  IndianRupee,
  Info,
  Search,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  MiniRoiSparkline,
  MonthlyTrendChart,
} from '@/dashboards/marketing/components/MonthlyTrendChart';
import { PlatformMixCard } from '@/dashboards/marketing/components/PlatformMixCard';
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
import type {
  MarketingInsight,
  PlatformSummary,
  ScopedMarketingView,
} from '@/dashboards/marketing/data/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table';
import { cn } from '@/shared/lib/utils';

type SortKey = 'spend_desc' | 'sales_desc' | 'roi_desc' | 'roi_asc' | 'acos_asc' | 'name_asc';

export default function OverviewView({
  scoped,
  allActivePlatforms,
  insights,
  onSelectMonth,
  onSelectPlatform,
}: {
  scoped: ScopedMarketingView;
  allActivePlatforms: PlatformSummary[];
  insights: MarketingInsight[];
  onSelectMonth: (monthKey: string) => void;
  onSelectPlatform: (name: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('spend_desc');
  const [showPending, setShowPending] = useState(false);

  const visiblePlatforms = useMemo(() => {
    const base = showPending ? scoped.platforms : scoped.activePlatforms;
    const q = search.trim().toLowerCase();
    const filtered = q ? base.filter((p) => p.name.toLowerCase().includes(q)) : base;

    return [...filtered].sort((a, b) => {
      if (a.hasData !== b.hasData) return a.hasData ? -1 : 1;
      switch (sortBy) {
        case 'spend_desc':
          return b.totalSpend - a.totalSpend || b.totalSales - a.totalSales;
        case 'sales_desc':
          return b.totalSales - a.totalSales;
        case 'roi_desc':
          return (b.roi ?? -1) - (a.roi ?? -1);
        case 'roi_asc':
          return (a.roi ?? 999999) - (b.roi ?? 999999);
        case 'acos_asc':
          return (a.acos ?? 999999) - (b.acos ?? 999999);
        case 'name_asc':
          return a.name.localeCompare(b.name);
      }
    });
  }, [scoped.platforms, scoped.activePlatforms, showPending, search, sortBy]);

  const blendedTier = roiTier(scoped.blendedRoi);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* ── Top 5 KPI Cards ── */}
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
        <div className="card-glass flex flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium tracking-wider uppercase">Total Ads Spend</span>
            <Wallet className="size-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div
            className="mt-2 font-mono text-2xl font-bold text-foreground tabular-nums"
            title={fmtINRFull(scoped.totalSpend)}
          >
            {fmtINR(scoped.totalSpend)}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
            {scoped.spendMoMPct !== null ? (
              <span
                className={cn(
                  'font-mono font-semibold',
                  scoped.spendMoMPct <= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400',
                )}
              >
                {fmtDeltaPct(scoped.spendMoMPct)} vs prev mo
              </span>
            ) : (
              <span>Avg {fmtINR(scoped.avgMonthlySpend)} / mo</span>
            )}
            <span className="hidden truncate font-mono text-[10px] sm:inline">
              {scoped.scopeLabel}
            </span>
          </div>
        </div>

        <div className="card-glass flex flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium tracking-wider uppercase">Total Ads Sales</span>
            <IndianRupee className="size-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div
            className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400"
            title={fmtINRFull(scoped.totalSales)}
          >
            {fmtINR(scoped.totalSales)}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
            {scoped.salesMoMPct !== null ? (
              <span
                className={cn(
                  'font-mono font-semibold',
                  scoped.salesMoMPct >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400',
                )}
              >
                {fmtDeltaPct(scoped.salesMoMPct)} vs prev mo
              </span>
            ) : (
              <span>Avg {fmtINR(scoped.avgMonthlySales)} / mo</span>
            )}
            <span className="hidden truncate font-mono text-[10px] sm:inline">
              {scoped.activePlatforms.length} active ch.
            </span>
          </div>
        </div>

        <div className="card-glass flex flex-col justify-between rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium tracking-wider uppercase">Blended ROI</span>
            <TrendingUp className="size-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={cn('font-mono text-2xl font-bold tabular-nums', blendedTier.textClass)}
            >
              {fmtRoi(scoped.blendedRoi)}
            </span>
            {scoped.roiMoMPct !== null && (
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                  scoped.roiMoMPct >= 0
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400'
                    : 'bg-rose-500/15 text-rose-800 dark:text-rose-400',
                )}
              >
                {fmtDeltaPct(scoped.roiMoMPct)}
              </span>
            )}
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground tabular-nums">
            ACOS: <strong className="font-mono text-foreground">{fmtAcos(scoped.blendedAcos)}</strong>{' '}
            · {blendedTier.label}
          </div>
        </div>

        <button
          type="button"
          onClick={() => scoped.topRoiPlatform && onSelectPlatform(scoped.topRoiPlatform.name)}
          disabled={!scoped.topRoiPlatform}
          className="card-glass flex flex-col justify-between rounded-xl p-3.5 text-left transition-colors hover:border-primary/40 disabled:cursor-default"
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium tracking-wider uppercase">Highest ROI</span>
            <Award className="size-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-foreground">
            {scoped.topRoiPlatform?.name ?? '—'}
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {fmtRoi(scoped.topRoiPlatform?.roi)} ROI
            </span>
            <span>
              {scoped.topRoiPlatform
                ? `${fmtShare(scoped.topRoiPlatform.salesSharePct)} sales`
                : ''}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => scoped.topSpendPlatform && onSelectPlatform(scoped.topSpendPlatform.name)}
          disabled={!scoped.topSpendPlatform}
          className="card-glass col-span-2 flex flex-col justify-between rounded-xl p-3.5 text-left transition-colors hover:border-primary/40 disabled:cursor-default md:col-span-1"
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium tracking-wider uppercase">Top Spend Channel</span>
            <Sparkles className="size-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-2 truncate text-lg font-bold text-foreground">
            {scoped.topSpendPlatform?.name ?? '—'}
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
              {fmtINR(scoped.topSpendPlatform?.totalSpend)}
            </span>
            <span>
              {scoped.topSpendPlatform
                ? `${fmtShare(scoped.topSpendPlatform.spendSharePct)} budget`
                : ''}
            </span>
          </div>
        </button>
      </div>

      {/* ── Main Visuals Row: Monthly Trajectory + Budget vs Sales Allocation ── */}
      <div className="grid gap-3 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <MonthlyTrendChart
            months={scoped.months}
            platforms={
              scoped.platformFilter === 'all' ? allActivePlatforms : scoped.activePlatforms
            }
            selectedMonthKey={scoped.monthKey}
            onSelectMonth={onSelectMonth}
            title={
              scoped.platformFilter === 'all'
                ? 'Monthly Ads Sales, Spend & Blended ROI'
                : `${scoped.platformFilter} — Monthly Ads Sales, Spend & ROI`
            }
            subtitle="Click any month bar to focus that month (click again for All Months)"
          />
        </div>
        <div className="xl:col-span-5">
          <PlatformMixCard
            platforms={scoped.activePlatforms}
            scopeLabel={scoped.scopeLabel}
            onSelectPlatform={onSelectPlatform}
          />
        </div>
      </div>

      {/* ── Automated Signals & Watchlist Strip ── */}
      {insights.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {insights.map((ins) => {
            const Icon =
              ins.tone === 'warning'
                ? AlertTriangle
                : ins.tone === 'positive'
                  ? TrendingUp
                  : Info;
            const toneClasses =
              ins.tone === 'warning'
                ? 'border-l-amber-500 bg-amber-500/[0.06] dark:border-l-amber-400 dark:bg-amber-500/[0.04]'
                : ins.tone === 'positive'
                  ? 'border-l-emerald-600 bg-emerald-500/[0.06] dark:border-l-emerald-400 dark:bg-emerald-500/[0.04]'
                  : 'border-l-sky-600 bg-card/70 dark:border-l-sky-400 dark:bg-card/50';
            const badgeClasses =
              ins.tone === 'warning'
                ? 'border-amber-600/35 bg-amber-500/15 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                : ins.tone === 'positive'
                  ? 'border-emerald-600/35 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'border-sky-600/35 bg-sky-500/12 text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/12 dark:text-sky-300';

            const clickable = Boolean(ins.platform);
            const Wrapper = clickable ? 'button' : 'div';
            return (
              <Wrapper
                key={ins.id}
                type={clickable ? 'button' : undefined}
                onClick={clickable && ins.platform ? () => onSelectPlatform(ins.platform!) : undefined}
                className={cn(
                  'card-glass flex flex-col justify-between gap-1.5 rounded-xl border-l-4 p-3 text-left transition-colors',
                  toneClasses,
                  clickable && 'cursor-pointer hover:border-primary/40',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className={cn(
                        'size-3.5 shrink-0',
                        ins.tone === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : ins.tone === 'positive'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-sky-700 dark:text-sky-400',
                      )}
                    />
                    <span className="text-xs font-semibold text-foreground">{ins.title}</span>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums',
                      badgeClasses,
                    )}
                  >
                    {ins.metric}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">{ins.detail}</p>
              </Wrapper>
            );
          })}
        </div>
      )}

      {/* ── Platform Leaderboard Table ── */}
      <div className="card-glass flex flex-col gap-3 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="eyebrow">
              Platform Performance Breakdown · {scoped.scopeLabel}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Click any platform row to open its full monthly trajectory and month-by-month table.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter platform…"
                className="h-8 w-44 rounded-lg border border-border bg-card pr-2.5 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2">
              <ArrowUpDown className="size-3.5 text-muted-foreground" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Sort platforms"
                className="h-8 bg-transparent text-xs text-foreground focus:outline-none"
              >
                <option value="spend_desc">Highest Spend First</option>
                <option value="sales_desc">Highest Sales First</option>
                <option value="roi_desc">Highest ROI First</option>
                <option value="roi_asc">Lowest ROI First</option>
                <option value="acos_asc">Lowest ACOS First</option>
                <option value="name_asc">Platform (A → Z)</option>
              </select>
            </div>

            {scoped.pendingPlatforms.length > 0 && (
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
                {showPending ? 'Hide' : 'Show'} {scoped.pendingPlatforms.length} awaiting data
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[180px]">Platform</TableHead>
                <TableHead className="text-right">Ads Spend</TableHead>
                <TableHead className="text-right">Spend Share</TableHead>
                <TableHead className="text-right">Ads Sales</TableHead>
                <TableHead className="text-right">Sales Share</TableHead>
                <TableHead className="text-right">ROI (ROAS)</TableHead>
                <TableHead className="text-right">ACOS %</TableHead>
                <TableHead className="w-[110px]">ROI Trend</TableHead>
                <TableHead className="text-right">Latest ROI MoM</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiblePlatforms.map((p, idx) => {
                const brand = platformBrand(p.name, idx);
                const tier = roiTier(p.roi);
                return (
                  <TableRow
                    key={p.name}
                    onClick={() => onSelectPlatform(p.name)}
                    className={cn(
                      'cursor-pointer transition-colors hover:bg-muted/50',
                      !p.hasData && 'opacity-55',
                    )}
                  >
                    <TableCell className="py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: brand.color }}
                        />
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">{p.name}</span>
                          <span className="text-[10px] text-muted-foreground">
                            {p.hasData
                              ? `${p.activeMonths} active month${p.activeMonths === 1 ? '' : 's'}`
                              : 'Awaiting sheet data'}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell
                      className="text-right font-mono text-xs font-semibold text-foreground tabular-nums"
                      title={p.hasData ? fmtINRFull(p.totalSpend) : undefined}
                    >
                      {p.hasData ? fmtINR(p.totalSpend) : '—'}
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {p.hasData ? fmtShare(p.spendSharePct) : '—'}
                    </TableCell>

                    <TableCell
                      className="text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400"
                      title={p.hasData ? fmtINRFull(p.totalSales) : undefined}
                    >
                      {p.hasData ? fmtINR(p.totalSales) : '—'}
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {p.hasData ? fmtShare(p.salesSharePct) : '—'}
                    </TableCell>

                    <TableCell className="text-right">
                      {p.roi !== null ? (
                        <span
                          className={cn(
                            'inline-flex rounded-md border px-2 py-0.5 font-mono text-xs font-bold tabular-nums',
                            tier.badgeClass,
                          )}
                        >
                          {fmtRoi(p.roi)}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {fmtAcos(p.acos)}
                    </TableCell>

                    <TableCell>
                      <MiniRoiSparkline monthly={p.monthly} color={brand.color} />
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {p.roiMoMPct !== null ? (
                        <span
                          className={cn(
                            'font-semibold',
                            p.roiMoMPct >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400',
                          )}
                        >
                          {fmtDeltaPct(p.roiMoMPct)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}

              {visiblePlatforms.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={9}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    No platforms match your filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
