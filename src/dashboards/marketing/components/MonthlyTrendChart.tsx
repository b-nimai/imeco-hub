import { useId, useMemo, useState } from 'react';

import {
  fmtAcos,
  fmtDeltaPct,
  fmtINR,
  fmtINRAxis,
  fmtINRFull,
  fmtRoi,
  platformBrand,
  roiTier,
} from '@/dashboards/marketing/data/format';
import type {
  MarketingRecord,
  MonthSummary,
  PlatformSummary,
} from '@/dashboards/marketing/data/types';
import { cn } from '@/shared/lib/utils';

type ChartMode = 'combo' | 'roi' | 'platforms';

interface Point2D {
  x: number;
  y: number;
}

/**
 * Fritsch–Carlson monotone cubic Hermite interpolation (matches D3's curveMonotoneX /
 * Recharts `type="monotone"`): smooth curves between points with zero overshoot.
 */
function monotonePath(pts: Point2D[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)} L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  }

  const dx: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const h = pts[i + 1].x - pts[i].x;
    dx.push(h);
    slopes.push(h === 0 ? 0 : (pts[i + 1].y - pts[i].y) / h);
  }

  const m: number[] = new Array<number>(n);
  m[0] = slopes[0];
  m[n - 1] = slopes[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = slopes[i - 1] * slopes[i] > 0 ? (slopes[i - 1] + slopes[i]) / 2 : 0;
  }

  for (let i = 0; i < n - 1; i++) {
    const d = slopes[i];
    if (d === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d;
      const b = m[i + 1] / d;
      const sq = a * a + b * b;
      if (sq > 9) {
        const t = 3 / Math.sqrt(sq);
        m[i] = t * a * d;
        m[i + 1] = t * b * d;
      }
    }
  }

  let path = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const cp1x = pts[i].x + h;
    const cp1y = pts[i].y + m[i] * h;
    const cp2x = pts[i + 1].x - h;
    const cp2y = pts[i + 1].y - m[i + 1] * h;
    path += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return path;
}

/**
 * Interactive SVG chart with three switchable tabs:
 *  - Sales & Spend + ROI: dual-axis grouped bars + ROI trend line
 *  - ROI Curve: focused blended ROI area/line curve
 *  - Platform ROI: smooth multi-channel monotone line chart comparing ROI across all platforms
 */
export function MonthlyTrendChart({
  months,
  platforms,
  selectedMonthKey,
  onSelectMonth,
  title = 'Monthly Ads Sales, Spend & Blended ROI',
  subtitle = 'Click any month bar to focus that month · hover for exact figures',
  height = 270,
  accentColor,
}: {
  months: MonthSummary[];
  /** Active platforms to compare in the "Platform ROI" multi-line tab. */
  platforms?: PlatformSummary[];
  selectedMonthKey?: string | 'all';
  onSelectMonth?: (monthKey: string) => void;
  title?: string;
  subtitle?: string;
  height?: number;
  accentColor?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const [mode, setMode] = useState<ChartMode>('combo');
  const [hiddenPlatforms, setHiddenPlatforms] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const hasMultiPlatform = Boolean(platforms && platforms.length > 1);
  const effectiveMode: ChartMode = mode === 'platforms' && !hasMultiPlatform ? 'combo' : mode;

  const togglePlatformVisibility = (name: string) => {
    setHiddenPlatforms((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else if (platforms && next.size < platforms.length - 1) next.add(name);
      return next;
    });
  };

  const W = 760;
  const H = height;
  // Keep padding and X slot centers identical across all 3 tabs so switching tabs causes zero shift.
  const PAD = {
    top: 24,
    right: 54,
    bottom: 30,
    left: 58,
  };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const baseY = PAD.top + plotH;

  const maxAmount =
    Math.max(1000, ...months.map((m) => Math.max(m.totalSales, m.totalSpend))) * 1.12;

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

  // Build multi-platform ROI series for "Platform ROI" mode
  const platformSeries = useMemo(() => {
    if (!platforms || !platforms.length) {
      return { lines: [], maxVal: 10, ticks: [0, 2.5, 5, 7.5, 10] };
    }
    const visible = platforms.filter((p) => !hiddenPlatforms.has(p.name));
    let peak = 0;

    const rawLines = visible.map((p) => {
      const idx = platforms.findIndex((x) => x.name === p.name);
      const brand = platformBrand(p.name, Math.max(0, idx));
      const values = months.map((m) => {
        const rec = m.byPlatform[p.name];
        if (!rec || !rec.hasData || rec.roi === null) return null;
        return { roi: rec.roi, spend: rec.adsSpend, sales: rec.adsSales };
      });
      for (const v of values) {
        if (v !== null && v.roi > peak) peak = v.roi;
      }
      return { name: p.name, color: brand.color, values };
    });

    const maxVal = Math.max(5, peak) * 1.14;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => (maxVal / 1.14) * t);
    return { lines: rawLines, maxVal, ticks };
  }, [platforms, hiddenPlatforms, months]);

  const yPlatform = (v: number) =>
    PAD.top + plotH - (Math.max(0, v) / platformSeries.maxVal) * plotH;

  // Build blended ROI polyline segments (skipping null months cleanly)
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

  // Sorted platform ROI rows at activeIdx for the tooltip card
  const activePlatformRows = useMemo(() => {
    if (effectiveMode !== 'platforms' || activeIdx < 0) return [];
    return platformSeries.lines
      .map((line) => {
        const pt = line.values[activeIdx] ?? null;
        return pt ? { name: line.name, color: line.color, ...pt } : null;
      })
      .filter(
        (r): r is { name: string; color: string; roi: number; spend: number; sales: number } =>
          r !== null,
      )
      .sort((a, b) => b.roi - a.roi);
  }, [effectiveMode, platformSeries.lines, activeIdx]);

  const salesColor = accentColor ?? '#10b981';
  const spendColor = '#38bdf8';
  const roiColor = '#f59e0b';

  return (
    <div className="card-glass flex h-full flex-col justify-between gap-2.5 rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
        <div className="min-w-0 flex-1">
          <h2 className="eyebrow truncate">
            {effectiveMode === 'platforms' ? 'Channel ROI — All Platforms' : title}
          </h2>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {effectiveMode === 'platforms'
              ? 'Click any platform chip to toggle its line · click a month to focus'
              : subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode('combo')}
              className={cn(
                'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                effectiveMode === 'combo'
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
                effectiveMode === 'roi'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              ROI Curve
            </button>
            {hasMultiPlatform && (
              <button
                type="button"
                onClick={() => setMode('platforms')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                  effectiveMode === 'platforms'
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Platform ROI
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Legend + active hover readout strip (fixed min-h to prevent vertical shift across tabs) */}
      {effectiveMode === 'platforms' && platforms ? (
        <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {platforms.map((p, idx) => {
              const brand = platformBrand(p.name, idx);
              const hidden = hiddenPlatforms.has(p.name);
              return (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => togglePlatformVisibility(p.name)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-semibold transition-opacity',
                    hidden
                      ? 'text-muted-foreground line-through opacity-40'
                      : 'text-foreground hover:bg-muted/60',
                  )}
                >
                  <span className="size-3 rounded-xs" style={{ background: brand.color }} />
                  {p.name}
                </button>
              );
            })}
          </div>

          {activeMonth && (
            <span className="font-mono text-[11px] font-semibold text-muted-foreground">
              {activeMonth.label} · Blended{' '}
              <strong className={roiTier(activeMonth.roi).textClass}>
                {fmtRoi(activeMonth.roi)}
              </strong>
            </span>
          )}
        </div>
      ) : (
        <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {effectiveMode === 'combo' && (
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
                <strong
                  className="text-emerald-700 dark:text-emerald-400"
                  title={fmtINRFull(activeMonth.totalSales)}
                >
                  {fmtINR(activeMonth.totalSales)}
                </strong>
              </span>
              <span className="text-muted-foreground">
                Spend:{' '}
                <strong
                  className="text-sky-700 dark:text-sky-400"
                  title={fmtINRFull(activeMonth.totalSpend)}
                >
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
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400'
                      : 'bg-rose-500/15 text-rose-800 dark:text-rose-400',
                  )}
                >
                  {fmtDeltaPct(activeMonth.roiMoMPct)} MoM
                </span>
              )}
            </div>
          )}
        </div>
      )}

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

            {/* Horizontal grid lines + Axis Labels */}
            {(effectiveMode === 'combo'
              ? amountTicks
              : effectiveMode === 'roi'
                ? roiTicks
                : platformSeries.ticks
            ).map((val, idx) => {
              const y =
                effectiveMode === 'combo'
                  ? yAmount(val)
                  : effectiveMode === 'roi'
                    ? yRoi(val)
                    : yPlatform(val);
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
                    {effectiveMode === 'combo' ? fmtINRAxis(val) : `${val.toFixed(1)}x`}
                  </text>
                  {effectiveMode === 'combo' && (
                    <text
                      x={W - PAD.right + 8}
                      y={y + 3.5}
                      textAnchor="start"
                      className="fill-amber-700 font-mono text-[10px] dark:fill-amber-400/90"
                    >
                      {rightVal.toFixed(1)}x
                    </text>
                  )}
                </g>
              );
            })}

            {/* ── MODE: PLATFORM ROI (Smooth Multi-Channel Monotone Lines) ── */}
            {effectiveMode === 'platforms' ? (
              <>
                {activeIdx >= 0 && months[activeIdx] && (
                  <line
                    x1={xCenter(activeIdx)}
                    x2={xCenter(activeIdx)}
                    y1={PAD.top}
                    y2={baseY}
                    stroke="currentColor"
                    className="text-foreground/25"
                    strokeDasharray="3 3"
                  />
                )}

                {months.map((m, i) => {
                  const cx = xCenter(i);
                  const isSelected = selectedMonthKey === m.key;
                  const isHovered = hoverIdx === i;

                  return (
                    <g
                      key={m.key}
                      className={onSelectMonth ? 'cursor-pointer' : undefined}
                      onMouseEnter={() => setHoverIdx(i)}
                      onClick={() => onSelectMonth?.(m.key)}
                    >
                      <rect
                        x={PAD.left + slotW * i + 2}
                        y={PAD.top}
                        width={Math.max(4, slotW - 4)}
                        height={plotH}
                        rx="6"
                        fill={
                          isSelected
                            ? 'rgba(34, 197, 94, 0.08)'
                            : isHovered
                              ? 'rgba(148, 163, 184, 0.06)'
                              : 'transparent'
                        }
                      />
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

                {platformSeries.lines.map((line) => {
                  const segments: Point2D[][] = [];
                  let currentSeg: Point2D[] = [];
                  line.values.forEach((v, i) => {
                    if (v !== null) {
                      currentSeg.push({ x: xCenter(i), y: yPlatform(v.roi) });
                    } else if (currentSeg.length) {
                      segments.push(currentSeg);
                      currentSeg = [];
                    }
                  });
                  if (currentSeg.length) segments.push(currentSeg);

                  return (
                    <g key={line.name} className="pointer-events-none">
                      {segments.map((seg, sIdx) => (
                        <path
                          key={sIdx}
                          d={monotonePath(seg)}
                          fill="none"
                          stroke={line.color}
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                      {line.values.map((v, i) => {
                        if (v === null) return null;
                        const active = i === activeIdx;
                        return (
                          <circle
                            key={i}
                            cx={xCenter(i)}
                            cy={yPlatform(v.roi)}
                            r={active ? 5 : 3.2}
                            fill={line.color}
                            stroke={active ? 'var(--card)' : 'none'}
                            strokeWidth={active ? 1.8 : 0}
                          />
                        );
                      })}
                    </g>
                  );
                })}
              </>
            ) : (
              <>
                {/* ── MODES: COMBO & ROI CURVE ── */}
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

                      {effectiveMode === 'combo' && (
                        <>
                          <rect
                            x={cx - barW - barGap / 2}
                            y={yAmount(m.totalSales)}
                            width={barW}
                            height={salesH}
                            rx="3"
                            fill={salesColor}
                            fillOpacity={isHovered || isSelected ? 0.95 : 0.78}
                          />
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

                {effectiveMode === 'roi' && roiArea && (
                  <path d={roiArea} fill={`url(#roi-area-${uid})`} />
                )}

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

                {roiPoints.map((pt) => {
                  const isHighlighted = hoverIdx === pt.i || selectedMonthKey === months[pt.i]?.key;
                  return (
                    <g key={pt.i} className="pointer-events-none">
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isHighlighted ? 5.2 : 3.8}
                        fill={roiColor}
                        stroke="var(--card)"
                        strokeWidth="1.8"
                      />
                      <text
                        x={pt.x}
                        y={Math.max(PAD.top + 10, pt.y - 9)}
                        textAnchor="middle"
                        className={cn(
                          'font-mono text-[10px] font-semibold',
                          isHighlighted
                            ? 'fill-amber-800 dark:fill-amber-300'
                            : 'fill-amber-700 dark:fill-amber-400/90',
                        )}
                      >
                        {pt.roi.toFixed(1)}x
                      </text>
                    </g>
                  );
                })}
              </>
            )}
          </svg>

          {/* Floating Tooltip Card on Hover (all 3 chart modes) */}
          {hoverIdx !== null &&
            activeMonth &&
            (effectiveMode !== 'platforms' || activePlatformRows.length > 0) && (
            <div
              style={{
                left: `${(xCenter(hoverIdx) / W) * 100}%`,
                transform:
                  hoverIdx >= months.length / 2
                    ? 'translate(calc(-100% - 14px), 0)'
                    : 'translate(14px, 0)',
              }}
              className="card-glass pointer-events-none absolute top-3 z-10 min-w-[200px] rounded-lg p-2.5 text-xs shadow-lg"
            >
              {effectiveMode === 'platforms' ? (
                activePlatformRows.length > 0 && (
                  <>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{activeMonth.label}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        Blended {fmtRoi(activeMonth.roi)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {activePlatformRows.map((row) => (
                        <div key={row.name} className="flex items-center gap-2">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ background: row.color }}
                          />
                          <span className="truncate text-muted-foreground">{row.name}</span>
                          <span className="ml-auto font-mono font-bold text-foreground tabular-nums">
                            {fmtRoi(row.roi)}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            ({fmtINR(row.spend)})
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )
              ) : (
                <>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{activeMonth.label}</span>
                    {activeMonth.roiMoMPct !== null && (
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums',
                          activeMonth.roiMoMPct >= 0
                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-800 dark:text-rose-400',
                        )}
                      >
                        {fmtDeltaPct(activeMonth.roiMoMPct)} MoM
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1 font-mono tabular-nums">
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1.5 font-sans text-muted-foreground">
                        <span className="size-2 rounded-xs" style={{ background: salesColor }} />
                        Ads Sales
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {fmtINR(activeMonth.totalSales)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="inline-flex items-center gap-1.5 font-sans text-muted-foreground">
                        <span className="size-2 rounded-xs" style={{ background: spendColor }} />
                        Ads Spend
                      </span>
                      <span className="font-bold text-sky-700 dark:text-sky-400">
                        {fmtINR(activeMonth.totalSpend)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-4 border-t border-border/60 pt-1">
                      <span className="inline-flex items-center gap-1.5 font-sans text-muted-foreground">
                        <span className="h-0.5 w-2 rounded-full" style={{ background: roiColor }} />
                        ROI (ROAS)
                      </span>
                      <span className={cn('font-bold', roiTier(activeMonth.roi).textClass)}>
                        {fmtRoi(activeMonth.roi)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-sans text-muted-foreground">ACOS</span>
                      <span className="font-semibold text-foreground">
                        {fmtAcos(activeMonth.acos)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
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
