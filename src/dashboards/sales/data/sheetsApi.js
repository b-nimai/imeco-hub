import { listSheets as listSheetsShared, fetchSheetValues } from './sheetsClient.js';
import { formatCompactINR } from './salesData.js';
import { resolveFYPlan } from '../growth/fyTargets.js';

const SPREADSHEET_ID = import.meta.env.VITE_SALES_SPREADSHEET_ID;
const AD_SPEND_SHEET_ID = import.meta.env.VITE_SALES_AD_SPEND_SPREADSHEET_ID;
const D2C_AD_SPEND_SHEET_ID = import.meta.env.VITE_SALES_D2C_AD_SPEND_SPREADSHEET_ID;
const MEESHO_AD_SPEND_SHEET_ID = import.meta.env.VITE_SALES_MEESHO_AD_SPEND_SPREADSHEET_ID;

const MONTH_MAP = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function parseSheetMeta(name) {
  const stripped = name.replace(/^dsr[_ ]*/i, '').toLowerCase().trim();
  const yearMatch = stripped.match(/(\d{2})\s*$/);
  const year = yearMatch ? 2000 + parseInt(yearMatch[1]) : null;
  const monthMatch = stripped.match(/([a-z]+)/i);
  const monthWord = monthMatch ? monthMatch[1].toLowerCase() : null;
  const month = monthWord !== null ? MONTH_MAP[monthWord] : undefined;
  if (year === null || month === undefined) return null;
  return { month, year, sortKey: year * 12 + month };
}

function getMonthLabel(meta) {
  return `${MONTH_LABELS[meta.month]} ${meta.year}`;
}

function getDaysInMonth(month, year) {
  return new Date(year, month + 1, 0).getDate();
}

function parseNum(val) {
  if (val === null || val === undefined || val === '') return 0;
  const n = parseFloat(String(val).replace(/[₹,%\s]/g, '').replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
}

const listSheets = () => listSheetsShared(SPREADSHEET_ID);

const fetchSheetRows = (sheetName, spreadsheetId = SPREADSHEET_ID, range = 'A1:Z65') =>
  fetchSheetValues(sheetName, spreadsheetId, range);

// Ad-spend sources. Each entry says: which DSR-side channel name to populate,
// which spreadsheet to fetch, and how to extract the spend total.
//   - `tab` (string)            → fixed-tab source (e.g. AZ, FK). Daily rows
//                                  in col F are summed; rows filtered by the
//                                  current month name in col A.
//   - `tabFor` (meta → string)  → per-month-tab source (e.g. May'26). Tab name
//                                  encodes the month; sum logic same as above.
//   - `cell` (string)           → single-cell source (e.g. B1). Reads that one
//                                  cell directly. Use when the sheet keeps the
//                                  pre-computed total in a header cell.
const AD_SPEND_SOURCES = [
  { spreadsheetId: AD_SPEND_SHEET_ID,     channel: 'Amazon (SC & VC)',   tab: 'AZ',         cell: 'F1', roasCell: 'L1' },
  { spreadsheetId: AD_SPEND_SHEET_ID,     channel: 'Flipkart',           tab: 'FK',         cell: 'F1', roasCell: 'L1' },
  { spreadsheetId: AD_SPEND_SHEET_ID,     channel: 'Blinkit',            tab: 'Blinkit',    cell: 'F1', roasCell: 'L1' },
  { spreadsheetId: AD_SPEND_SHEET_ID,     channel: 'Myntra (incl. SJIT)', tab: 'Myntra',    cell: 'F1', roasCell: 'L1' },
  { spreadsheetId: AD_SPEND_SHEET_ID,     channel: 'Instamart',          tab: 'Instamart',  cell: 'F1', roasCell: 'L1' },
  { spreadsheetId: AD_SPEND_SHEET_ID,     channel: 'Bigbasket',          tab: 'Big Basket', cell: 'F1', roasCell: 'L1' },
  {
    spreadsheetId: D2C_AD_SPEND_SHEET_ID,
    channel: 'D2C Website & Bulk',
    tabFor: (meta) => `${LONG_MONTH_NAMES[meta.month]}'${String(meta.year).slice(-2)}`,
    roasCell: 'L1',
  },
  {
    spreadsheetId: MEESHO_AD_SPEND_SHEET_ID,
    channel: 'Meesho (incl. B2B)',
    tabFor: (meta) => `${LONG_MONTH_NAMES[meta.month].toUpperCase()}-${meta.year}`,
    cell: 'B1',
  },
];

// Ad spend / ROAS is hidden for now (mission-control 8de5491) but kept for when it returns.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const AD_TRACKED_CHANNELS = new Set(AD_SPEND_SOURCES.map(s => s.channel));

async function fetchAdSpendForSource(src, meta) {
  if (!src.spreadsheetId) return null;
  const tab = src.tabFor ? src.tabFor(meta) : src.tab;
  if (!tab) return null;

  // Single-cell mode (e.g. Meesho's B1 pre-computed total).
  if (src.cell) {
    try {
      const [spendRows, roasRows] = await Promise.all([
        fetchSheetRows(tab, src.spreadsheetId, src.cell),
        src.roasCell
          ? fetchSheetRows(tab, src.spreadsheetId, src.roasCell).catch(() => null)
          : Promise.resolve(null),
      ]);
      const spend = parseNum(spendRows[0]?.[0]);
      const roas = roasRows ? parseNum(roasRows[0]?.[0]) : null;
      return { spend, roas: roas && roas > 0 ? roas : null };
    } catch (err) {
      console.warn(`[AdSpend ${src.channel}/${tab}!${src.cell}]`, err.message);
      return null;
    }
  }

  // Daily-rows mode: sum col F where col A starts with the current month name.
  const monthShort = MONTH_LABELS[meta.month]?.toLowerCase();
  if (!monthShort) return null;
  try {
    const rows = await fetchSheetRows(tab, src.spreadsheetId, 'A1:F65');
    let sum = 0;
    for (let i = 2; i < rows.length; i++) {
      const dateCell = String(rows[i]?.[0] || '').trim();
      const match = dateCell.match(/^([A-Za-z]+)[-\s]\d{1,2}$/);
      if (!match) continue;
      if (match[1].toLowerCase() !== monthShort) continue;
      sum += parseNum(rows[i][5]); // Column F = "Spends Ach"
    }
    let roas = null;
    if (src.roasCell) {
      try {
        const roasRows = await fetchSheetRows(tab, src.spreadsheetId, src.roasCell);
        const v = parseNum(roasRows[0]?.[0]);
        if (v > 0) roas = v;
      } catch {
        // leave null
      }
    }
    return { spend: sum, roas };
  } catch (err) {
    console.warn(`[AdSpend ${src.channel}/${tab}]`, err.message);
    return null;
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function fetchAdSpendForMonth(meta) {
  const entries = await Promise.all(
    AD_SPEND_SOURCES.map(async (src) => {
      const result = await fetchAdSpendForSource(src, meta);
      return [src.channel, result];
    })
  );
  const out = new Map();
  for (const [name, result] of entries) {
    if (result && result.spend > 0) out.set(name, result);
  }
  return out;
}

export function parseSheet(rows, meta) {
  // Find the row where col A = "Date" — that is the column header row
  let headerIdx = -1;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i]?.[0]?.toString().trim().toLowerCase() === 'date') {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 2) return null;

  const header = rows[headerIdx];
  const targetRow = rows[headerIdx - 2] || [];
  const actualRow = rows[headerIdx - 1] || [];
  const dailyRows = rows.slice(headerIdx + 1);

  // "Total" column = exact match (not "AZ Total" etc.)
  const totalIdx = header.findIndex(h => h?.toString().trim().toLowerCase() === 'total');
  if (totalIdx === -1) return null;

  const channels = [];
  for (let i = 1; i < totalIdx; i++) {
    if (!header[i]) continue;
    const target = parseNum(targetRow[i]);
    const actual = parseNum(actualRow[i]);
    // Skip completely empty channels (no target and no sales)
    if (target === 0 && actual === 0) continue;
    channels.push({
      name: header[i].toString().trim(),
      target,
      actual,
      pct: target > 0 ? Math.round((actual / target) * 100) : 0,
      colIdx: i,
      daily: [],
    });
  }

  // Monthly target = sum of all channel targets (more robust than reading Total column)
  const monthActual = parseNum(actualRow[totalIdx]);
  const daysInMonth = getDaysInMonth(meta.month, meta.year);

  const dailyData = [];
  for (const row of dailyRows) {
    if (!row[0]) continue;
    const d = new Date(row[0]);
    if (isNaN(d.getTime())) continue;
    const revenue = parseNum(row[totalIdx]);
    if (revenue <= 0) continue;
    dailyData.push({ day: String(d.getDate()), revenue });
    for (const ch of channels) {
      ch.daily.push(parseNum(row[ch.colIdx]));
    }
  }

  // Merge all Meesho variants (Meesho, Meesho B2B, Meesho (incl. B2B), etc.) into one
  // combined channel (sum daily arrays element-wise). Rename even when only one variant
  // exists in a month so month-over-month comparison and ALL TIME aggregation match by name.
  const meeshoChannels = channels.filter(c => c.name.toLowerCase().startsWith('meesho'));
  if (meeshoChannels.length > 0) {
    const [meesho, ...rest] = meeshoChannels;
    meesho.name = 'Meesho (incl. B2B)';
    for (const other of rest) {
      meesho.target += other.target;
      meesho.actual += other.actual;
      meesho.daily = meesho.daily.map((v, i) => v + (other.daily[i] || 0));
      channels.splice(channels.indexOf(other), 1);
    }
    meesho.pct = meesho.target > 0 ? Math.round((meesho.actual / meesho.target) * 100) : 0;
  }

  // Merge all Myntra variants (Myntra, Myntra PPMP, Myntra SJIT, Myntra (incl. SJIT), etc.)
  // into one combined channel (sum daily arrays element-wise). Rename even when only one
  // variant exists in a month so month-over-month comparison and ALL TIME aggregation match by name.
  const myntraChannels = channels.filter(c => c.name.toLowerCase().startsWith('myntra'));
  if (myntraChannels.length > 0) {
    const [myntra, ...rest] = myntraChannels;
    myntra.name = 'Myntra (incl. SJIT)';
    for (const other of rest) {
      myntra.target += other.target;
      myntra.actual += other.actual;
      myntra.daily = myntra.daily.map((v, i) => v + (other.daily[i] || 0));
      channels.splice(channels.indexOf(other), 1);
    }
    myntra.pct = myntra.target > 0 ? Math.round((myntra.actual / myntra.target) * 100) : 0;
  }

  // Merge D2C Website + D2C Website & Bulk into one card — same channel, the column
  // name differs between months. Rename even when only one exists so month-over-month
  // and ALL TIME aggregation match by name.
  const d2cChannels = channels.filter(c => c.name.toLowerCase().startsWith('d2c website'));
  if (d2cChannels.length > 0) {
    const [d2c, ...rest] = d2cChannels;
    d2c.name = 'D2C Website & Bulk';
    for (const other of rest) {
      d2c.target += other.target;
      d2c.actual += other.actual;
      d2c.daily = d2c.daily.map((v, i) => v + (other.daily[i] || 0));
      channels.splice(channels.indexOf(other), 1);
    }
    d2c.pct = d2c.target > 0 ? Math.round((d2c.actual / d2c.target) * 100) : 0;
  }

  // Merge RK World + Clicktech + Amazon SC → Amazon (SC & VC)
  function isAmazonChannel(name) {
    const n = name.toLowerCase();
    return n.includes('rk world') || n.includes('clicktech') || n.includes('amazon sc');
  }
  const amazonChannels = channels.filter(c => isAmazonChannel(c.name));
  if (amazonChannels.length >= 2) {
    const dailyLen = amazonChannels[0]?.daily?.length || 0;
    const combined = {
      name: 'Amazon (SC & VC)',
      target: amazonChannels.reduce((s, c) => s + c.target, 0),
      actual: amazonChannels.reduce((s, c) => s + c.actual, 0),
      pct: 0,
      daily: Array.from({ length: dailyLen }, (_, i) =>
        amazonChannels.reduce((s, c) => s + (c.daily[i] || 0), 0)
      ),
    };
    combined.pct = combined.target > 0 ? Math.round((combined.actual / combined.target) * 100) : 0;
    const firstIdx = channels.indexOf(amazonChannels[0]);
    channels.splice(firstIdx, 0, combined);
    amazonChannels.forEach(c => channels.splice(channels.indexOf(c), 1));
  }

  const monthTarget = channels.reduce((sum, ch) => sum + ch.target, 0);
  const dailyTarget = monthTarget > 0 ? Math.round(monthTarget / daysInMonth) : 0;
  for (const d of dailyData) d.target = dailyTarget;

  const dataRowsDone = dailyData.length;
  const dayFrac = daysInMonth > 0 ? dataRowsDone / daysInMonth : 0;
  for (const ch of channels) {
    ch.expected = Math.round(ch.target * dayFrac);
    ch.pacePct = ch.expected > 0
      ? Math.round((ch.actual / ch.expected) * 100)
      : (ch.actual > 0 ? 999 : 0);
    ch.delta = ch.actual - ch.expected;
  }

  return {
    meta,
    label: getMonthLabel(meta),
    monthTarget,
    monthActual,
    channels,
    dailyData,
    dataRowsDone: dailyData.length,
    daysInMonth,
    dailyTarget,
  };
}

// vs-last-month comparison for one parsed month, looked up against the full
// (unfiltered) month list so e.g. April can still compare against the prior
// financial year's March.
function computeVsLast(monthEntry, allMonths) {
  const idx = allMonths.indexOf(monthEntry);
  const prev = idx > 0 ? allMonths[idx - 1] : null;
  const N = monthEntry.dataRowsDone;
  const lastByName = prev ? new Map(prev.channels.map(c => [c.name, c])) : null;

  const channels = monthEntry.channels.map((ch) => {
    const prevCh = lastByName?.get(ch.name);
    if (!prevCh || !prevCh.daily) {
      return { ...ch, lastSameDays: null, prevDailySlice: null, vsLastPct: null };
    }
    const slice = prevCh.daily.slice(0, N);
    const sum = slice.reduce((s, v) => s + v, 0);
    return {
      ...ch,
      lastSameDays: sum,
      prevDailySlice: slice,
      vsLastPct: sum > 0
        ? Math.round(((ch.actual - sum) / sum) * 100)
        : (ch.actual > 0 ? null : 0),
    };
  });

  const lastMonthSameDays = prev
    ? prev.dailyData.slice(0, N).reduce((s, d) => s + (d.revenue || 0), 0)
    : null;
  const currentMRR = prev ? prev.monthActual : monthEntry.monthActual;

  return { channels, lastMonthSameDays, currentMRR };
}

// Financial year runs Apr → Mar. Anchored on the latest DSR sheet found (rather
// than the system clock) so the dashboard stays correct even if a month's sheet
// hasn't been added yet.
function getFYBounds(latestMeta) {
  const startYear = latestMeta.month >= 3 ? latestMeta.year : latestMeta.year - 1;
  const startKey = startYear * 12 + 3; // April
  const endKey = startKey + 11;        // March next year
  return { startYear, startKey, endKey };
}

export async function fetchAllSalesData() {
  const allNames = await listSheets();

  const dsrSheets = allNames
    .map(name => ({ name, meta: parseSheetMeta(name) }))
    .filter(({ name, meta }) =>
      meta !== null &&
      name.toLowerCase().startsWith('dsr') &&
      !(name.toLowerCase().includes('oct') && name.toLowerCase().includes('nov')) &&
      !name.toLowerCase().includes('daily report')
    )
    .sort((a, b) => a.meta.sortKey - b.meta.sortKey);

  if (dsrSheets.length === 0) throw new Error('No DSR monthly sheets found');

  const parsed = await Promise.all(
    dsrSheets.map(({ name, meta }) =>
      fetchSheetRows(name).then(rows => parseSheet(rows, meta))
    )
  );

  const valid = parsed.filter(Boolean);
  if (valid.length === 0) throw new Error('Could not parse any DSR sheets');

  // The "current" month is the latest tab that already has daily sales. A new month's
  // tab is usually created before any rows are filled in; until its first day of data
  // arrives the dashboard stays on the previous month (and, on 1 April, on the previous
  // FY) instead of flipping to an empty month. Picked up on the next hourly refresh.
  const withData = valid.filter(m => m.dataRowsDone > 0);
  const anchorPool = withData.length > 0 ? withData : valid;
  const anchor = anchorPool[anchorPool.length - 1];

  // Restrict to the current financial year (Apr–Mar) — older sheets from a
  // prior FY are only used above for month-over-month "vs last" comparisons.
  const { startYear: fyStartYear, startKey: fyStartKey, endKey: fyEndKey } =
    getFYBounds(anchor.meta);
  const fyValid = valid.filter(
    m => m.meta.sortKey >= fyStartKey && m.meta.sortKey <= Math.min(fyEndKey, anchor.meta.sortKey)
  );
  if (fyValid.length === 0) throw new Error('No DSR sheets found for the current financial year');

  // Ads data hidden for now — the badges it fed are commented out in
  // src/components/ChannelCard.jsx. Skipping the fetch avoids the Sheets
  // calls to the ad-spend spreadsheets on every refresh.
  // const adSpendByName = await fetchAdSpendForMonth(current.meta);

  const monthScopes = fyValid.map((m) => {
    const { channels, lastMonthSameDays, currentMRR } = computeVsLast(m, valid);
    return {
      key: String(m.meta.sortKey),
      chipLabel: MONTH_LABELS[m.meta.month].toUpperCase(),
      hint: formatCompactINR(m.monthActual),
      currentMTD: m.monthActual,
      currentTarget: m.monthTarget,
      daysDone: m.dataRowsDone,
      totalDays: m.daysInMonth,
      dailyTarget: m.dailyTarget,
      channelData: channels,
      dailyData: m.dailyData,
      currentMonthLabel: m.label,
      lastMonthSameDays,
      currentMRR,
    };
  });

  // "ALL TIME" = financial-year-to-date aggregate across every FY month fetched so far.
  const allTimeTarget = fyValid.reduce((s, m) => s + m.monthTarget, 0);
  const allTimeActual = fyValid.reduce((s, m) => s + m.monthActual, 0);
  const allTimeDaysDone = fyValid.reduce((s, m) => s + m.dataRowsDone, 0);
  const allTimeTotalDays = fyValid.reduce((s, m) => s + m.daysInMonth, 0);
  const allTimeDailyTarget = allTimeTotalDays > 0
    ? Math.round(allTimeTarget / allTimeTotalDays)
    : 0;
  const allTimeDayFrac = allTimeTotalDays > 0 ? allTimeDaysDone / allTimeTotalDays : 0;

  const channelTotalsByName = new Map();
  for (const m of fyValid) {
    for (const ch of m.channels) {
      const acc = channelTotalsByName.get(ch.name) || { name: ch.name, target: 0, actual: 0, daily: [], monthly: [] };
      acc.target += ch.target;
      acc.actual += ch.actual;
      acc.daily = acc.daily.concat(ch.daily);
      // Per-month breakdown for the ALL TIME channel × month matrix
      acc.monthly.push({
        key: String(m.meta.sortKey),
        label: MONTH_LABELS[m.meta.month],
        actual: ch.actual,
        target: ch.target,
      });
      channelTotalsByName.set(ch.name, acc);
    }
  }
  const allTimeChannels = Array.from(channelTotalsByName.values()).map((ch) => {
    const pct = ch.target > 0 ? Math.round((ch.actual / ch.target) * 100) : 0;
    const expected = Math.round(ch.target * allTimeDayFrac);
    return {
      ...ch,
      pct,
      expected,
      pacePct: expected > 0 ? Math.round((ch.actual / expected) * 100) : (ch.actual > 0 ? 999 : 0),
      delta: ch.actual - expected,
      lastSameDays: null,
      prevDailySlice: null,
      vsLastPct: null,
    };
  });

  const allTimeDailyData = [];
  let dayCounter = 0;
  for (const m of fyValid) {
    for (const d of m.dailyData) {
      dayCounter += 1;
      allTimeDailyData.push({
        ...d,
        day: String(dayCounter),
        target: allTimeDailyTarget,
        month: MONTH_LABELS[m.meta.month],
        monthDay: Number(d.day),
        monthTarget: m.dailyTarget,
      });
    }
  }

  const fyLabel = `FY ${String(fyStartYear).slice(-2)}-${String(fyStartYear + 1).slice(-2)}`;

  const allTimeScope = {
    key: 'all',
    chipLabel: 'ALL TIME',
    hint: formatCompactINR(allTimeActual),
    currentMTD: allTimeActual,
    currentTarget: allTimeTarget,
    daysDone: allTimeDaysDone,
    totalDays: allTimeTotalDays,
    dailyTarget: allTimeDailyTarget,
    channelData: allTimeChannels,
    dailyData: allTimeDailyData,
    currentMonthLabel: fyLabel,
    lastMonthSameDays: null,
    currentMRR: allTimeActual,
    // Full-year targets: each tab's sheet Target row wins; typed plan only for months
    // without a tab yet. Includes tabs created ahead of their first day of data.
    fyPlan: resolveFYPlan(
      fyStartYear,
      valid
        .filter(m => m.meta.sortKey >= fyStartKey && m.meta.sortKey <= fyEndKey)
        .map(m => ({ month: MONTH_LABELS[m.meta.month], targetCr: m.monthTarget / 1e7 }))
    ),
    // Month-level rollup for the ALL TIME overview
    months: fyValid.map((m, i) => ({
      key: String(m.meta.sortKey),
      label: MONTH_LABELS[m.meta.month],
      year: m.meta.year,
      actual: m.monthActual,
      target: m.monthTarget,
      daysDone: m.dataRowsDone,
      daysInMonth: m.daysInMonth,
      dailyTarget: m.dailyTarget,
      partial: i === fyValid.length - 1 && m.dataRowsDone < m.daysInMonth,
    })),
  };

  const scopes = [allTimeScope, ...monthScopes];
  const defaultKey = monthScopes[monthScopes.length - 1]?.key ?? 'all';

  return {
    monthlyData: fyValid.map((m, i) => ({
      month: m.label,
      revenue: m.monthActual,
      target: m.monthTarget,
      partial: i === fyValid.length - 1 && m.dataRowsDone < m.daysInMonth,
    })),
    scopes,
    defaultKey,
  };
}
