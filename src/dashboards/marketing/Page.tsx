import { AlertTriangle, ExternalLink, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';

import { PlatformDrawer } from '@/dashboards/marketing/components/PlatformDrawer';
import { fmtSyncAge } from '@/dashboards/marketing/data/format';
import { buildScopedView } from '@/dashboards/marketing/data/parseMarketing';
import { SHEET_URL } from '@/dashboards/marketing/data/sheetsClient';
import { useMarketingData } from '@/dashboards/marketing/hooks/useMarketingData';
import { MARKETING_PAGES, type MarketingTab } from '@/dashboards/marketing';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { usePublishNavBadges } from '@/shared/hooks/useNavBadges';
import { useSubPage } from '@/shared/hooks/useSubPage';
import { cn } from '@/shared/lib/utils';

const OverviewView = lazy(() => import('@/dashboards/marketing/views/OverviewView'));
const MatrixView = lazy(() => import('@/dashboards/marketing/views/MatrixView'));

const TABS = MARKETING_PAGES.map((p) => p.id);

const SUBTITLES: Record<MarketingTab, string> = {
  overview:
    'Live ad spend, ad-attributed sales, blended ROI (ROAS) and ACOS across marketplaces',
  matrix: 'Month-by-month cross-tab heatmap of ROI, Spend, Sales and ACOS across all platforms',
};

export default function MarketingPage() {
  const { data, fetchedAt, syncing, error, refresh } = useMarketingData();
  const { page: tab, select: setTab } = useSubPage(TABS, 'overview');

  const [monthKey, setMonthKey] = useState<string | 'all'>('all');
  const [platformFilter, setPlatformFilter] = useState<string | 'all'>('all');
  const [drawerPlatformName, setDrawerPlatformName] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const scoped = useMemo(() => {
    if (!data) return null;
    return buildScopedView(data, monthKey, platformFilter);
  }, [data, monthKey, platformFilter]);

  const warningCount = useMemo(
    () => (data ? data.insights.filter((i) => i.tone === 'warning').length : 0),
    [data],
  );

  usePublishNavBadges('marketing', {
    overview: { n: warningCount, alert: warningCount > 0 },
    matrix: { n: data?.activePlatforms.length ?? 0 },
  });

  const drawerPlatform = useMemo(
    () => data?.platforms.find((p) => p.name === drawerPlatformName) ?? null,
    [data, drawerPlatformName],
  );

  const handleToggleMonth = (clickedKey: string) => {
    setMonthKey((prev) => (prev === clickedKey ? 'all' : clickedKey));
  };

  return (
    <div className="bg-grid flex min-h-full min-w-0 flex-col gap-3 p-3 md:p-4">
      {/* ── Top Header & Global Filters ── */}
      <div className="flex flex-none flex-wrap items-end justify-between gap-x-4 gap-y-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Marketing Spent
            </h1>

            {/* Sub-page pill switcher (also works on /tv/marketing where sidebar is hidden) */}
            <div className="inline-flex rounded-lg border border-border bg-card/70 p-0.5 text-xs">
              {MARKETING_PAGES.map((p) => {
                const Icon = p.icon;
                const active = tab === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setTab(p.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon className="size-3.5" />
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{SUBTITLES[tab]}</p>
        </div>

        {/* Right Controls: Platform Filter, Sync Badge, Refresh, Sheet Link */}
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              aria-label="Filter by platform"
              className="h-8 rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">
                All Active Platforms ({data.activePlatforms.length})
              </option>
              {data.activePlatforms.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          {/* Live Sync Badge */}
          <div
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs',
              error
                ? 'border-rose-600/35 bg-rose-500/12 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300'
                : 'border-emerald-600/35 bg-emerald-500/12 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/10 dark:text-emerald-300',
            )}
            title={
              fetchedAt
                ? `Last synced ${new Date(fetchedAt).toLocaleString('en-IN')} · Auto-refreshes every 15m`
                : 'Syncing with Google Sheets'
            }
          >
            <span
              className={cn(
                'size-2 rounded-full',
                syncing && 'animate-pulse',
                error ? 'bg-rose-600 dark:bg-rose-400' : 'bg-emerald-600 dark:bg-emerald-400',
              )}
            />
            <span className="font-mono text-[11px] tabular-nums">
              {syncing && !data
                ? 'Loading…'
                : syncing
                  ? 'Syncing…'
                  : error
                    ? data
                      ? `Cached · ${fmtSyncAge(fetchedAt, nowMs)}`
                      : 'Sync failed'
                    : `Synced ${fmtSyncAge(fetchedAt, nowMs)}`}
            </span>
          </div>

          <button
            type="button"
            onClick={refresh}
            disabled={syncing}
            aria-label="Refresh marketing data"
            title="Force refresh from Google Sheets"
            className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={cn('size-4', syncing && 'animate-spin')} />
          </button>

          {SHEET_URL && (
            <a
              href={SHEET_URL}
              target="_blank"
              rel="noreferrer"
              title="Open source Google Sheet"
              aria-label="Open source Google Sheet"
              className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
            >
              <ExternalLink className="size-4" />
            </a>
          )}
        </div>
      </div>

      {/* ── Month Scope Bar (Overview tab) ── */}
      {data && tab === 'overview' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMonthKey('all')}
            className={cn(
              'rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
              monthKey === 'all'
                ? 'border-primary/50 bg-primary/15 font-semibold text-foreground'
                : 'border-border bg-card/70 text-muted-foreground hover:text-foreground',
            )}
          >
            All Months ({data.months.length})
          </button>
          {data.months.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => handleToggleMonth(m.key)}
              className={cn(
                'rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition-colors',
                monthKey === m.key
                  ? 'border-primary/50 bg-primary/15 font-semibold text-foreground'
                  : 'border-border bg-card/70 text-muted-foreground hover:text-foreground',
              )}
            >
              {m.shortLabel}
            </button>
          ))}
        </div>
      )}

      {/* ── Main Content / Loading / Error States ── */}
      {!data || !scoped ? (
        error ? (
          <div className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/5 p-6 text-center">
            <AlertTriangle className="size-6 text-rose-400" />
            <div className="text-sm font-semibold text-foreground">
              Couldn&apos;t load Marketing Spent sheet
            </div>
            <p className="text-xs text-muted-foreground">
              {error}. Make sure{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                VITE_MARKETING_SPREADSHEET_ID
              </code>{' '}
              is set and the sheet is shared as &ldquo;Anyone with the link → Viewer&rdquo;.
            </p>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground"
            >
              <RefreshCw className="size-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
            <div className="grid gap-3 xl:grid-cols-12">
              <Skeleton className="h-80 rounded-xl xl:col-span-7" />
              <Skeleton className="h-80 rounded-xl xl:col-span-5" />
            </div>
            <Skeleton className="h-72 rounded-xl" />
          </div>
        )
      ) : (
        <>
          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-600/35 bg-amber-500/12 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="size-4 text-amber-700 dark:text-amber-400" />
                Live sync failed ({error}) — showing cached data from{' '}
                {fetchedAt ? new Date(fetchedAt).toLocaleString('en-IN') : 'earlier'}.
              </span>
              <button
                type="button"
                onClick={refresh}
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-amber-600/35 px-2.5 font-medium hover:bg-amber-500/15 dark:border-amber-500/40 dark:hover:bg-amber-500/10"
              >
                <RefreshCw className="size-3.5" />
                Retry
              </button>
            </div>
          )}

          <div key={tab} className="animate-fade-in-up min-w-0 flex-1">
            <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
              {tab === 'overview' && (
                <OverviewView
                  scoped={scoped}
                  allActivePlatforms={data.activePlatforms}
                  insights={data.insights}
                  onSelectMonth={handleToggleMonth}
                  onSelectPlatform={setDrawerPlatformName}
                />
              )}
              {tab === 'matrix' && (
                <MatrixView
                  data={data}
                  platformFilter={platformFilter}
                  onSelectPlatform={setDrawerPlatformName}
                />
              )}
            </Suspense>
          </div>
        </>
      )}

      {/* ── Platform Deep-Dive Slide-Over Drawer ── */}
      {data && (
        <PlatformDrawer
          platform={drawerPlatform}
          allPlatforms={data.platforms}
          allMonths={data.months}
          onSelectPlatform={setDrawerPlatformName}
          onClose={() => setDrawerPlatformName(null)}
        />
      )}
    </div>
  );
}
