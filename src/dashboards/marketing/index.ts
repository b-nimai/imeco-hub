import { Grid3X3, LayoutDashboard, Megaphone } from 'lucide-react';

import type { DashboardModule } from '@/shared/types/dashboard';

export const MARKETING_PAGES = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'matrix', label: 'Month × Platform', icon: Grid3X3 },
] as const;

export type MarketingTab = (typeof MARKETING_PAGES)[number]['id'];

export const marketing: DashboardModule = {
  id: 'marketing',
  label: 'Marketing Spent',
  icon: Megaphone,
  description:
    'Monthly ad spend, ad-attributed sales, blended ROI (ROAS) and ACOS across marketplaces.',
  load: () => import('./Page'),
  pages: MARKETING_PAGES,
};
