import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAndroidBackAction,
  hasDismissibleAndroidLayer,
  countDismissibleAndroidLayers,
  type AndroidBackLayerState,
} from './androidBackNav';

const ROOT_STATE: AndroidBackLayerState = {
  pureFocusMode: false,
  bubbleExpanded: false,
  quickSettingsOpen: false,
  eqOpen: false,
  sleepTimerOpen: false,
  pasteLinkOpen: false,
  shareOpen: false,
  searchOpen: false,
  isPlayerExpanded: false,
  hasActiveChannel: false,
  activeNav: 'home',
};

test('root Home state allows native Android app exit', () => {
  assert.equal(resolveAndroidBackAction(ROOT_STATE), 'allow_exit');
  assert.equal(hasDismissibleAndroidLayer(ROOT_STATE), false);
  assert.equal(countDismissibleAndroidLayers(ROOT_STATE), 0);
});

test('Android Back dismisses overlays in strict visual top-down priority order', () => {
  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      pureFocusMode: true,
      sleepTimerOpen: true,
      isPlayerExpanded: true,
    }),
    'exit_focus'
  );

  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      bubbleExpanded: true,
      isPlayerExpanded: true,
    }),
    'close_bubble'
  );

  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      sleepTimerOpen: true,
      searchOpen: true,
      isPlayerExpanded: true,
    }),
    'close_sleep_timer'
  );

  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      searchOpen: true,
      isPlayerExpanded: true,
    }),
    'close_search'
  );

  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      isPlayerExpanded: true,
      activeNav: 'shorts',
    }),
    'minimize_player'
  );
});

test('Android Back closes channel page before returning from secondary tabs to Home', () => {
  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      hasActiveChannel: true,
      activeNav: 'subscriptions',
    }),
    'close_channel'
  );

  assert.equal(
    resolveAndroidBackAction({
      ...ROOT_STATE,
      activeNav: 'you',
    }),
    'go_home'
  );
  assert.equal(hasDismissibleAndroidLayer({ ...ROOT_STATE, activeNav: 'shorts' }), true);
  assert.equal(
    countDismissibleAndroidLayers({
      ...ROOT_STATE,
      activeNav: 'you',
      sleepTimerOpen: true,
    }),
    2
  );
});
