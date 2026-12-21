import type { MainNavTab } from '../types/video';

export interface NavTapState {
  tab: MainNavTab;
  at: number;
}

export const DOUBLE_TAP_WINDOW_MS = 800;

export function isRefreshableNavTab(tab: MainNavTab): tab is 'home' | 'shorts' {
  return tab === 'home' || tab === 'shorts';
}

/**
 * Pure detector for double-tapping the Home or Shorts navigation buttons.
 * Resets state on a successful double-tap so a third tap starts a fresh sequence.
 */
export function evaluateNavDoubleTap(
  lastTap: NavTapState | null,
  tab: MainNavTab,
  nowMs: number,
  windowMs: number = DOUBLE_TAP_WINDOW_MS
): { shouldRefresh: boolean; nextTap: NavTapState | null } {
  if (!isRefreshableNavTab(tab)) {
    return { shouldRefresh: false, nextTap: null };
  }

  if (lastTap && lastTap.tab === tab && nowMs - lastTap.at >= 0 && nowMs - lastTap.at <= windowMs) {
    return { shouldRefresh: true, nextTap: null };
  }

  return { shouldRefresh: false, nextTap: { tab, at: nowMs } };
}
