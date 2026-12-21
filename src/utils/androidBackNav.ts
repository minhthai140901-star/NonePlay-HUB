export interface AndroidBackLayerState {
  pureFocusMode: boolean;
  bubbleExpanded: boolean;
  quickSettingsOpen: boolean;
  eqOpen: boolean;
  sleepTimerOpen: boolean;
  pasteLinkOpen: boolean;
  shareOpen: boolean;
  searchOpen: boolean;
  isPlayerExpanded: boolean;
  hasActiveChannel: boolean;
  activeNav: 'home' | 'shorts' | 'subscriptions' | 'you';
}

export type AndroidBackAction =
  | 'exit_focus'
  | 'close_bubble'
  | 'close_quick_settings'
  | 'close_eq'
  | 'close_sleep_timer'
  | 'close_paste_link'
  | 'close_share'
  | 'close_search'
  | 'minimize_player'
  | 'close_channel'
  | 'go_home'
  | 'allow_exit';

/**
 * Resolves the highest-priority overlay or navigation state to dismiss when the
 * user performs an Android hardware Back button / edge-swipe back gesture.
 */
export function resolveAndroidBackAction(state: AndroidBackLayerState): AndroidBackAction {
  if (state.pureFocusMode) return 'exit_focus';
  if (state.bubbleExpanded) return 'close_bubble';
  if (state.sleepTimerOpen) return 'close_sleep_timer';
  if (state.eqOpen) return 'close_eq';
  if (state.quickSettingsOpen) return 'close_quick_settings';
  if (state.pasteLinkOpen) return 'close_paste_link';
  if (state.shareOpen) return 'close_share';
  if (state.searchOpen) return 'close_search';
  if (state.isPlayerExpanded) return 'minimize_player';
  if (state.hasActiveChannel) return 'close_channel';
  if (state.activeNav !== 'home') return 'go_home';
  return 'allow_exit';
}

export function hasDismissibleAndroidLayer(state: AndroidBackLayerState): boolean {
  return resolveAndroidBackAction(state) !== 'allow_exit';
}

/**
 * Counts how many independent Android Back presses are needed to return to root Home.
 */
export function countDismissibleAndroidLayers(state: AndroidBackLayerState): number {
  let count = 0;
  if (state.pureFocusMode) count += 1;
  if (state.bubbleExpanded) count += 1;
  if (state.sleepTimerOpen) count += 1;
  if (state.eqOpen) count += 1;
  if (state.quickSettingsOpen) count += 1;
  if (state.pasteLinkOpen) count += 1;
  if (state.shareOpen) count += 1;
  if (state.searchOpen) count += 1;
  if (state.isPlayerExpanded) count += 1;
  if (state.hasActiveChannel) count += 1;
  if (state.activeNav !== 'home') count += 1;
  return count;
}
