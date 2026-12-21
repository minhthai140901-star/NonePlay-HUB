import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCountdownSeconds,
  computeSecondsUntilClockTime,
  formatSleepCountdown,
  formatVietnameseDuration,
  formatShutoffClockTime,
} from './sleepTimer';

test('computeCountdownSeconds handles valid hours and minutes', () => {
  assert.deepEqual(computeCountdownSeconds('0', '25'), { valid: true, seconds: 1500 });
  assert.deepEqual(computeCountdownSeconds('1', '30'), { valid: true, seconds: 5400 });
  assert.deepEqual(computeCountdownSeconds('', '45'), { valid: true, seconds: 2700 });
  assert.deepEqual(computeCountdownSeconds('2', ''), { valid: true, seconds: 7200 });
  assert.deepEqual(computeCountdownSeconds('0', '90'), { valid: true, seconds: 5400 });
});

test('computeCountdownSeconds rejects empty, zero, negative, and >24h values', () => {
  assert.equal(computeCountdownSeconds('', '').valid, false);
  assert.equal(computeCountdownSeconds('0', '0').valid, false);
  assert.equal(computeCountdownSeconds('-1', '10').valid, false);
  assert.equal(computeCountdownSeconds('25', '0').valid, false);
});

test('computeSecondsUntilClockTime schedules later today or rolls over to tomorrow', () => {
  const now = new Date(2026, 11, 20, 22, 15, 0); // 22:15:00
  const laterToday = computeSecondsUntilClockTime('23:00', now);
  assert.equal(laterToday.valid, true);
  assert.equal(laterToday.isTomorrow, false);
  assert.equal(laterToday.formattedTime, '23:00');
  assert.equal(laterToday.seconds, 45 * 60);

  const nextMorning = computeSecondsUntilClockTime('00:30', now);
  assert.equal(nextMorning.valid, true);
  assert.equal(nextMorning.isTomorrow, true);
  assert.equal(nextMorning.formattedTime, '00:30');
  assert.equal(nextMorning.seconds, (2 * 60 + 15) * 60);

  assert.equal(computeSecondsUntilClockTime('25:99', now).valid, false);
  assert.equal(computeSecondsUntilClockTime('invalid', now).valid, false);
});

test('formatSleepCountdown formats MM:SS under an hour and H:MM:SS for 1h+', () => {
  assert.equal(formatSleepCountdown(65), '01:05');
  assert.equal(formatSleepCountdown(3599), '59:59');
  assert.equal(formatSleepCountdown(3600), '1:00:00');
  assert.equal(formatSleepCountdown(5405), '1:30:05');
});

test('formatVietnameseDuration & formatShutoffClockTime produce clean Vietnamese copy', () => {
  assert.equal(formatVietnameseDuration(1500), '25 phút');
  assert.equal(formatVietnameseDuration(3600), '1 giờ');
  assert.equal(formatVietnameseDuration(5400), '1 giờ 30 phút');

  const now = new Date(2026, 11, 20, 22, 15, 0);
  assert.equal(formatShutoffClockTime(45 * 60, now), '23:00');
});
