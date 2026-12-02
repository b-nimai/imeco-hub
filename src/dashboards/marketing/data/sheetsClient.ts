// Marketing Spent's view of the shared Google Sheets client: binds the spreadsheet ID,
// 15-minute TTL and namespaced localStorage cache key (`hub:marketing:v1`).

import * as sheets from '@/shared/data/sheetsClient';

export type { CachedPayload, RangeMap, Rows } from '@/shared/data/sheetsClient';

export const TTL_MS = 15 * 60 * 1000;
const LS_KEY = 'hub:marketing:v1';

const DEFAULT_SPREADSHEET_ID = '1ndS8isuspkxezRyXkESzwgvsmWx4hx_aT5Jc6NTD6I4';

export const SPREADSHEET_ID =
  (import.meta.env.VITE_MARKETING_SPREADSHEET_ID as string | undefined) || DEFAULT_SPREADSHEET_ID;
export const CONFIGURED_SHEET = import.meta.env.VITE_MARKETING_SHEET_NAME as string | undefined;

export const SHEET_URL = SPREADSHEET_ID
  ? `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`
  : null;

function target() {
  return {
    spreadsheetId: SPREADSHEET_ID,
    envName: 'VITE_MARKETING_SPREADSHEET_ID',
    ttlMs: TTL_MS,
  };
}

export async function resolveSheetName(): Promise<string> {
  if (CONFIGURED_SHEET) return CONFIGURED_SHEET;
  const tabs = await sheets.getSheetTitles(target());
  if (!tabs.length) throw new Error('Marketing Spent spreadsheet has no sheets');
  return tabs[0];
}

export async function fetchMarketingSheet(): Promise<{
  sheetName: string;
  ranges: sheets.RangeMap;
}> {
  const sheetName = await resolveSheetName();
  const rangeKey = `'${sheetName}'!A1:Z1000`;
  const ranges = await sheets.batchGetValues(target(), [rangeKey]);
  return { sheetName, ranges };
}

export const readCachedPayload = () => sheets.readCachedPayload(LS_KEY);
export const writeCachedPayload = (ranges: sheets.RangeMap) =>
  sheets.writeCachedPayload(LS_KEY, ranges);
export const clearSheetsCache = () => sheets.clearSheetsCache(LS_KEY);

export function isStale(fetchedAt: number): boolean {
  return Date.now() - fetchedAt >= TTL_MS;
}
