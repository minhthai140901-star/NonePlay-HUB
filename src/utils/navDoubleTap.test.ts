import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNavDoubleTap, DOUBLE_TAP_WINDOW_MS } from './navDoubleTap';

test('triggers refresh when tapping Home or Shorts twice within double-tap window', () => {
  const firstHome = evaluateNavDoubleTap(null, 'home', 1000);
  assert.equal(firstHome.shouldRefresh, false);
  assert.deepEqual(firstHome.nextTap, { tab: 'home', at: 1000 });

  const secondHome = evaluateNavDoubleTap(firstHome.nextTap, 'home', 1280);
  assert.equal(secondHome.shouldRefresh, true);
  assert.equal(secondHome.nextTap, null);

  // Third rapid tap starts fresh instead of double-triggering
  const thirdHome = evaluateNavDoubleTap(secondHome.nextTap, 'home', 1420);
  assert.equal(thirdHome.shouldRefresh, false);

  const firstShorts = evaluateNavDoubleTap(null, 'shorts', 2000);
  const secondShorts = evaluateNavDoubleTap(firstShorts.nextTap, 'shorts', 2000 + DOUBLE_TAP_WINDOW_MS);
  assert.equal(secondShorts.shouldRefresh, true);
});

test('does not trigger refresh for slow taps, switching tabs, or non-refreshable tabs', () => {
  const first = evaluateNavDoubleTap(null, 'home', 1000);
  const slowSecond = evaluateNavDoubleTap(first.nextTap, 'home', 1900);
  assert.equal(slowSecond.shouldRefresh, false);
  assert.deepEqual(slowSecond.nextTap, { tab: 'home', at: 1900 });

  const switched = evaluateNavDoubleTap(first.nextTap, 'shorts', 1200);
  assert.equal(switched.shouldRefresh, false);

  const subs1 = evaluateNavDoubleTap(null, 'subscriptions', 3000);
  const subs2 = evaluateNavDoubleTap(subs1.nextTap, 'subscriptions', 3150);
  assert.equal(subs2.shouldRefresh, false);

  const you1 = evaluateNavDoubleTap(null, 'you', 4000);
  const you2 = evaluateNavDoubleTap(you1.nextTap, 'you', 4150);
  assert.equal(you2.shouldRefresh, false);
});
