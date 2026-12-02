import { useId, useState } from 'react';

import {
  fmtAcos,
  fmtDeltaPct,
  fmtINR,
  fmtINRAxis,
  fmtINRFull,
  fmtRoi,
  roiTier,
} from '@/dashboards/marketing/data/format';
import type { MarketingRecord, MonthSummary } from '@/dashboards/marketing/data/types';
import { cn } from '@/shared/lib/utils';

type ChartMode = 'combo' | 'roi';

/**
 * Interactive SVG combo chart showing Monthly Ads Sales vs Ads Spend (bars, left axis)
 * with Blended ROI overlaid as a trend line (right axis). Clicking a month bar toggles
 * the active month filter.
 */
export function MonthlyTrendChart({
  months,
  selectedMonthKey,
  onSelectMonth,
  title = 'Monthly Ads Sales, Spend & Blended ROI',
  subtitle = 'Click any month bar to focus that month · hover for exact figures',
  height = 270,
  accentColor,
}: {
  months: MonthSummary[];
  selectedMonthKey?: string | 'all';
  onSelectMonth?: (monthKey: string) => void;
  title?: string;
  subtitle?: string;
  height?: number;
  accentColor?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const [mode, setMode] = useState<ChartMode>('combo');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 760;
  const H = height;
  const PAD = { top: 24, right: 54, bottom: 30, left: 58 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const baseY = PAD.top + plotH;

  const maxAmount = Math.max(
    1000,
    ...months.map((m) => Math.max(m.totalSales, m.totalSpend)),
  ) * 1.12;

  const roiValues = months.map((m) => m.roi).filter((v): v is number => v !== null);
  const maxRoi = Math.max(5, ...(roiValues.length ? roiValues : [10])) * 1.18;

  const slotW = months.length > 0 ? plotW / months.length : plotW;
  const xCenter = (i: number) => PAD.left + slotW * (i + 0.5);
  const yAmount = (v: number) => PAD.top + plotH - (Math.max(0, v) / maxAmount) * plotH;
  const yRoi = (v: number) => PAD.top + plotH - (Math.max(0, v) / maxRoi) * plotH;

  const barW = Math.min(24, Math.max(8, slotW * 0.28));
  const barGap = Math.max(3, barW * 0.18);

  const amountTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => (maxAmount / 1.12) * t);
  const roiTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => (maxRoi / 1.18) * t);

  // Build ROI polyline segments (skipping null months cleanly)
  const roiPoints = months
    .map((m, i) => (m.roi !== null ? { i, x: xCenter(i), y: yRoi(m.roi), roi: m.roi } : null))
    .filter((p): p is { i: number; x: number; y: number; roi: number } => p !== null);

  const roiPath = roiPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const roiArea =
    roiPoints.length > 1
      ? `${roiPath} L${roiPoints[roiPoints.length - 1].x.toFixed(1)},${baseY.toFixed(1)} L${roiPoints[0].x.toFixed(1)},${baseY.toFixed(1)} Z`
      : '';

  const activeIdx =
    hoverIdx !== null
      ? hoverIdx
      : selectedMonthKey && selectedMonthKey !== 'all'
        ? months.findIndex((m) => m.key === selectedMonthKey)
        : months.length - 1;
  const activeMonth = months[activeIdx] ?? months[months.length - 1] ?? null;

  const salesColor = accentColor ?? '#10b981';
  const spendColor = '#38bdf8';
  const roiColor = '#f59e0b';

  return (
    <div className="card-glass flex flex-col gap-2.5 rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="eyebrow">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('combo')}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                mode === 'combo'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Sales &amp; Spend + ROI
            </button>
            <button
              type="button"
              onClick={() => setMode('roi')}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                mode === 'roi'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              ROI Curve
            </button>
          </div>
        </div>
      </div>

      {/* Legend + active hover readout strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-1.5 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {mode === 'combo' && (
            <>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2.5 rounded-xs" style={{ background: salesColor }} />
                Ads Sales
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2.5 rounded-xs" style={{ background: spendColor }} />
                Ads Spend
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="h-0.5 w-3.5 rounded-full" style={{ background: roiColor }} />
            ROI (ROAS)
          </span>
        </div>

        {activeMonth && (
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
            <span className="font-sans font-semibold text-foreground">{activeMonth.label}</span>
            <span className="text-muted-foreground">
              Sales:{' '}
              <strong className="text-emerald-400" title={fmtINRFull(activeMonth.totalSales)}>
                {fmtINR(activeMonth.totalSales)}
              </strong>
            </span>
            <span className="text-muted-foreground">
              Spend:{' '}
              <strong className="text-sky-400" title={fmtINRFull(activeMonth.totalSpend)}>
                {fmtINR(activeMonth.totalSpend)}
              </strong>
            </span>
            <span className="text-muted-foreground">
              ROI:{' '}
              <strong className={roiTier(activeMonth.roi).textClass}>
                {fmtRoi(activeMonth.roi)}
              </strong>
            </span>
            <span className="hidden text-muted-foreground sm:inline">
              ACOS: <strong className="text-foreground">{fmtAcos(activeMonth.acos)}</strong>
            </span>
            {activeMonth.roiMoMPct !== null && (
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                  activeMonth.roiMoMPct >= 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400',
                )}
              >
                {fmtDeltaPct(activeMonth.roiMoMPct)} MoM
              </span>
            )}
          </div>
        )}
      </div>

      {/* SVG Canvas */}
      {months.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
          No monthly data available yet.
        </div>
      ) : (
        <div className="relative w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full select-none overflow-visible"
            style={{ height }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={`roi-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={roiColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={roiColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal grid lines + Left & Right Axis Labels */}
            {(mode === 'combo' ? amountTicks : roiTicks).map((val, idx) => {
              const y = mode === 'combo' ? yAmount(val) : yRoi(val);
              const rightVal = roiTicks[idx];
              return (
                <g key={idx}>
                  <line
                    x1={PAD.left}
                    x2={W - PAD.right}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    className="text-border/50"
                    strokeDasharray={idx === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={PAD.left - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-muted-foreground font-mono text-[10px]"
                  >
                    {mode === 'combo' ? fmtINRAxis(val) : `${val.toFixed(1)}x`}
                  </text>
                  {mode === 'combo' && (
                    <text
                      x={W - PAD.right + 8}
                      y={y + 3.5}
                      textAnchor="start"
                      className="fill-amber-400/80 font-mono text-[10px]"
                    >
                      {rightVal.toFixed(1)}x
                    </text>
                  )}
                </g>
              );
            })}

            {/* Hover / Selected column highlight + Bars */}
            {months.map((m, i) => {
              const cx = xCenter(i);
              const isHovered = hoverIdx === i;
              const isSelected = selectedMonthKey === m.key;
              const salesH = Math.max(0, baseY - yAmount(m.totalSales));
              const spendH = Math.max(0, baseY - yAmount(m.totalSpend));

              return (
                <g
                  key={m.key}
                  className={onSelectMonth ? 'cursor-pointer' : undefined}
                  onMouseEnter={() => setHoverIdx(i)}
                  onClick={() => onSelectMonth?.(m.key)}
                >
                  {/* Full-slot hit target & subtle highlight */}
                  <rect
                    x={PAD.left + slotW * i + 2}
                    y={PAD.top}
                    width={Math.max(4, slotW - 4)}
                    height={plotH}
                    rx="6"
                    fill={
                      isSelected
                        ? 'rgba(34, 197, 94, 0.10)'
                        : isHovered
                          ? 'rgba(148, 163, 184, 0.08)'
                          : 'transparent'
                    }
                    stroke={isSelected ? 'rgba(34, 197, 94, 0.45)' : 'none'}
                    strokeWidth="1"
                  />

                  {mode === 'combo' && (
                    <>
                      {/* Ads Sales bar */}
                      <rect
                        x={cx - barW - barGap / 2}
                        y={yAmount(m.totalSales)}
                        width={barW}
                        height={salesH}
                        rx="3"
                        fill={salesColor}
                        fillOpacity={isHovered || isSelected ? 0.95 : 0.78}
                      />
                      {/* Ads Spend bar */}
                      <rect
                        x={cx + barGap / 2}
                        y={yAmount(m.totalSpend)}
                        width={barW}
                        height={spendH}
                        rx="3"
                        fill={spendColor}
                        fillOpacity={isHovered || isSelected ? 0.95 : 0.78}
                      />
                    </>
                  )}

                  {/* X-axis month label */}
                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    className={cn(
                      'font-mono text-[11px]',
                      isSelected || isHovered
                        ? 'fill-foreground font-bold'
                        : 'fill-muted-foreground',
                    )}
                  >
                    {m.shortLabel}
                  </text>
                </g>
              );
            })}

            {/* ROI Area (ROI-only mode) */}
            {mode === 'roi' && roiArea && <path d={roiArea} fill={`url(#roi-area-${uid})`} />}

            {/* ROI Trend Line */}
            {roiPath && (
              <path
                d={roiPath}
                fill="none"
                stroke={roiColor}
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* ROI Nodes + Value Labels */}
            {roiPoints.map((pt) => {
              const isHighlighted = hoverIdx === pt.i || selectedMonthKey === months[pt.i]?.key;
              return (
                <g key={pt.i} className="pointer-events-none">
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isHighlighted ? 5.2 : 3.8}
                    fill={roiColor}
                    stroke="#090d16"
                    strokeWidth="1.8"
                  />
                  <text
                    x={pt.x}
                    y={Math.max(PAD.top + 10, pt.y - 9)}
                    textAnchor="middle"
                    className={cn(
                      'font-mono text-[10px] font-semibold',
                      isHighlighted ? 'fill-amber-300' : 'fill-amber-400/90',
                    )}
                  >
                    {pt.roi.toFixed(1)}x
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

/**
 * Compact inline SVG sparkline showing a platform's monthly ROI trajectory in the table.
 */
export function MiniRoiSparkline({
  monthly,
  color = '#f59e0b',
  width = 96,
  height = 28,
}: {
  monthly: MarketingRecord[];
  color?: string;
  width?: number;
  height?: number;
}) {
  const pts = monthly
    .map((r, idx) => (r.roi !== null ? { idx, roi: r.roi } : null))
    .filter((p): p is { idx: number; roi: number } => p !== null);

  if (pts.length === 0) {
    return <span className="font-mono text-[10px] text-muted-foreground">—</span>;
  }

  const max = Math.max(...pts.map((p) => p.roi), 1);
  const min = Math.min(...pts.map((p) => p.roi), 0);
  const span = Math.max(0.5, max - min);
  const padY = 4;
  const plotH = height - padY * 2;
  const totalSlots = Math.max(1, monthly.length - 1);

  const xAt = (idx: number) => (monthly.length <= 1 ? width / 2 : (idx / totalSlots) * width);
  const yAt = (v: number) => padY + plotH - ((v - min) / span) * plotH;

  const d = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(p.idx).toFixed(1)},${yAt(p.roi).toFixed(1)}`)
    .join(' ');
  const last = pts[pts.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-label="Monthly ROI sparkline"
    >
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={xAt(last.idx)} cy={yAt(last.roi)} r="2.5" fill={color} />
    </svg>
  );
}
