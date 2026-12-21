import { useEffect, useRef } from 'react';
import {
  countDismissibleAndroidLayers,
  resolveAndroidBackAction,
  type AndroidBackAction,
  type AndroidBackLayerState,
} from '../utils/androidBackNav';

const SENTINEL_KEY = '__noneplay_back_guard__';

function pushBackSentinel(): boolean {
  if (typeof window === 'undefined' || !window.history) return false;
  try {
    const current = window.history.state;
    if (!current || !current[SENTINEL_KEY]) {
      window.history.pushState(
        { ...(typeof current === 'object' && current ? current : {}), [SENTINEL_KEY]: true },
        ''
      );
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Intercepts the Android system Back gesture / hardware Back button via History API
 * so overlays, sheets, expanded video player, and non-home tabs dismiss smoothly
 * step-by-step instead of abruptly closing the PWA.
 */
export function useAndroidBackNavigation(
  state: AndroidBackLayerState,
  onAction: (action: Exclude<AndroidBackAction, 'allow_exit'>) => void
) {
  const stateRef = useRef(state);
  const actionRef = useRef(onAction);
  const guardActiveRef = useRef(false);

  stateRef.current = state;
  actionRef.current = onAction;

  const layerCount = countDismissibleAndroidLayers(state);

  // Maintain a history sentinel entry whenever at least one dismissible layer is open
  useEffect(() => {
    if (layerCount > 0 && !guardActiveRef.current) {
      if (pushBackSentinel()) {
        guardActiveRef.current = true;
      }
    }
  }, [layerCount]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const currentState = stateRef.current;
      const action = resolveAndroidBackAction(currentState);
      if (action === 'allow_exit') {
        guardActiveRef.current = false;
        return;
      }

      const remainingAfterDismiss = countDismissibleAndroidLayers(currentState) - 1;
      if (remainingAfterDismiss > 0) {
        // Keep the guard armed for the remaining layers underneath (e.g. Sheet -> Tab -> Home)
        guardActiveRef.current = pushBackSentinel();
      } else {
        guardActiveRef.current = false;
      }

      actionRef.current(action);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);
}
