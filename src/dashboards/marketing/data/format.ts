export interface PlatformBrand {
  color: string;
  bg: string;
  fg: string;
  tint: string;
  border: string;
}

const BRAND_COLORS: Record<string, { color: string; fg: string }> = {
  blinkit: { color: '#eab308', fg: '#111827' },
  flipkart: { color: '#3b82f6', fg: '#ffffff' },
  flipkartsupercoin: { color: '#60a5fa', fg: '#0f172a' },
  meesho: { color: '#f43397', fg: '#ffffff' },
  myntra: { color: '#a855f7', fg: '#ffffff' },
  snapdeal: { color: '#ef4444', fg: '#ffffff' },
  amazonsc: { color: '#ff9900', fg: '#111827' },
  amazonvc: { color: '#f59e0b', fg: '#111827' },
  amazon: { color: '#ff9900', fg: '#111827' },
  swiggyinstamart: { color: '#fc8019', fg: '#ffffff' },
  swiggy: { color: '#fc8019', fg: '#ffffff' },
  instamart: { color: '#fc8019', fg: '#ffffff' },
  bigbasket: { color: '#84c225', fg: '#111827' },
  firstclub: { color: '#16a34a', fg: '#ffffff' },
  zepto: { color: '#8b5cf6', fg: '#ffffff' },
  jiomart: { color: '#0f3cc9', fg: '#ffffff' },
};

const FALLBACK_COLORS = ['#0ea5e9', '#14b8a6', '#a855f7', '#eab308', '#ef4444', '#64748b'];

function normKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

export function platformBrand(name: string, index = 0): PlatformBrand {
  const hit = BRAND_COLORS[normKey(name)];
  const color = hit?.color ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];
  const fg = hit?.fg ?? '#ffffff';
  const [r, g, b] = hexToRgb(color);
  return {
    color,
    bg: color,
    fg,
    tint: `rgba(${r}, ${g}, ${b}, 0.12)`,
    border: `rgba(${r}, ${g}, ${b}, 0.35)`,
  };
}

/** Compact Indian-rupee string: ₹4.82 Cr, ₹73.2 L, ₹64.7 K, ₹8,996. */
export function fmtINR(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const v = Math.abs(value);
  if (v >= 10_000_000) return `${sign}₹${(v / 10_000_000).toFixed(2)} Cr`;
  if (v >= 100_000) return `${sign}₹${(v / 100_000).toFixed(2)} L`;
  if (v >= 1_000) return `${sign}₹${(v / 1_000).toFixed(1)} K`;
  return `${sign}₹${Math.round(v).toLocaleString('en-IN')}`;
}

/** Tighter axis-friendly rupee string: ₹4.8Cr, ₹73L, ₹65K. */
export function fmtINRAxis(value: number): string {
  const v = Math.abs(value);
  if (v >= 10_000_000) return `₹${(v / 10_000_000).toFixed(1)}Cr`;
  if (v >= 100_000) return `₹${(v / 100_000).toFixed(v >= 1_000_000 ? 0 : 1)}L`;
  if (v >= 1_000) return `₹${Math.round(v / 1_000)}K`;
  return `₹${Math.round(v)}`;
}

/** Exact Indian-grouped rupee string: ₹12,86,776. */
export function fmtINRFull(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  return `${sign}₹${Math.round(Math.abs(value)).toLocaleString('en-IN')}`;
}

export function fmtRoi(roi: number | null | undefined): string {
  if (roi === null || roi === undefined || !Number.isFinite(roi)) return '—';
  return `${roi.toFixed(2)}x`;
}

export function fmtAcos(acos: number | null | undefined): string {
  if (acos === null || acos === undefined || !Number.isFinite(acos)) return '—';
  return `${acos.toFixed(1)}%`;
}

export function fmtShare(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  return `${pct.toFixed(1)}%`;
}

export function fmtDeltaPct(pct: number | null | undefined): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function fmtSyncAge(fetchedAt: number | null, nowMs: number): string {
  if (!fetchedAt) return 'Not synced';
  const sec = Math.max(0, Math.floor((nowMs - fetchedAt) / 1000));
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  return `${hrs}h ${min % 60}m ago`;
}

export interface RoiTierStyle {
  label: string;
  textClass: string;
  badgeClass: string;
  cellClass: string;
}

/** Semantic color ramp for ROI (ROAS) multiples. */
export function roiTier(roi: number | null): RoiTierStyle {
  if (roi === null || !Number.isFinite(roi)) {
    return {
      label: 'No data',
      textClass: 'text-muted-foreground',
      badgeClass: 'border-border bg-muted/40 text-muted-foreground',
      cellClass: 'bg-muted/15 text-muted-foreground',
    };
  }
  if (roi >= 10) {
    return {
      label: 'Star (10x+)',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      badgeClass:
        'border-emerald-600/35 bg-emerald-500/15 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300',
      cellClass:
        'bg-emerald-500/15 text-emerald-950 border-emerald-600/30 dark:bg-emerald-500/18 dark:text-emerald-300 dark:border-emerald-500/30',
    };
  }
  if (roi >= 6) {
    return {
      label: 'Strong (6–10x)',
      textClass: 'text-green-700 dark:text-green-400',
      badgeClass:
        'border-green-600/35 bg-green-500/15 text-green-800 dark:border-green-500/35 dark:bg-green-500/12 dark:text-green-300',
      cellClass:
        'bg-green-500/15 text-green-950 border-green-600/30 dark:bg-green-500/12 dark:text-green-300 dark:border-green-500/25',
    };
  }
  if (roi >= 4) {
    return {
      label: 'Moderate (4–6x)',
      textClass: 'text-amber-700 dark:text-amber-400',
      badgeClass:
        'border-amber-600/35 bg-amber-500/15 text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/12 dark:text-amber-300',
      cellClass:
        'bg-amber-500/15 text-amber-950 border-amber-600/35 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25',
    };
  }
  return {
    label: 'Watch (<4x)',
    textClass: 'text-rose-700 dark:text-rose-400',
    badgeClass:
      'border-rose-600/35 bg-rose-500/15 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300',
    cellClass:
      'bg-rose-500/15 text-rose-950 border-rose-600/30 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  };
}
