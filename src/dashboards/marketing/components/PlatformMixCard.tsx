import {
  fmtAcos,
  fmtINR,
  fmtRoi,
  fmtShare,
  platformBrand,
  roiTier,
} from '@/dashboards/marketing/data/format';
import type { PlatformSummary } from '@/dashboards/marketing/data/types';
import { cn } from '@/shared/lib/utils';

/**
 * Budget Allocation vs Ad Sales Share breakdown across active platforms.
 * Immediately surfaces efficiency outliers (low spend share, high sales share).
 */
export function PlatformMixCard({
  platforms,
  scopeLabel,
  onSelectPlatform,
}: {
  platforms: PlatformSummary[];
  scopeLabel: string;
  onSelectPlatform: (name: string) => void;
}) {
  return (
    <div className="card-glass flex h-full flex-col justify-between gap-3 rounded-xl p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="eyebrow">Budget Share vs Sales Share</h2>
          <span className="font-mono text-[11px] text-muted-foreground">{scopeLabel}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Compare each marketplace&apos;s share of ad budget against its share of ad-attributed sales.
        </p>
      </div>

      {/* Segmented Spend Allocation Bar */}
      {platforms.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
            {platforms.map((p, idx) => {
              const brand = platformBrand(p.name, idx);
              return (
                <div
                  key={p.name}
                  style={{ width: `${p.spendSharePct}%`, background: brand.color }}
                  title={`${p.name}: ${fmtShare(p.spendSharePct)} of spend (${fmtINR(p.totalSpend)})`}
                  className="transition-all"
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Top bar = Spend Share %</span>
            <span>Bottom bar = Ad Sales Share %</span>
          </div>
        </div>
      )}

      {/* Platform Rows */}
      <div className="flex flex-1 flex-col gap-2">
        {platforms.map((p, idx) => {
          const brand = platformBrand(p.name, idx);
          const tier = roiTier(p.roi);
          return (
            <button
              key={p.name}
              type="button"
              onClick={() => onSelectPlatform(p.name)}
              className="group flex flex-col gap-1.5 rounded-lg border border-border/60 bg-card/50 px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-muted/40"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: brand.color }}
                  />
                  <span className="truncate text-xs font-semibold text-foreground group-hover:text-primary">
                    {p.name}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="text-muted-foreground">{fmtINR(p.totalSpend)}</span>
                  <span
                    className={cn(
                      'rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
                      tier.badgeClass,
                    )}
                  >
                    {fmtRoi(p.roi)}
                  </span>
                </div>
              </div>

              {/* Dual Spend Share vs Sales Share progress lines */}
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <div className="flex flex-col gap-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(2, p.spendSharePct))}%`,
                        background: brand.color,
                      }}
                    />
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted/70">
                    <div
                      className="h-full rounded-full bg-emerald-600/85 transition-all dark:bg-emerald-400/85"
                      style={{
                        width: `${Math.min(100, Math.max(2, p.salesSharePct))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex flex-col items-end font-mono text-[10px] leading-tight tabular-nums">
                  <span className="text-muted-foreground">
                    Spend <strong className="text-foreground">{fmtShare(p.spendSharePct)}</strong>
                  </span>
                  <span className="text-muted-foreground">
                    Sales{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {fmtShare(p.salesSharePct)}
                    </strong>{' '}
                    · ACOS {fmtAcos(p.acos)}
                  </span>
                </div>
              </div>
            </button>
          );
        })}

        {platforms.length === 0 && (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No active platform spend in this scope.
          </div>
        )}
      </div>
    </div>
  );
}
