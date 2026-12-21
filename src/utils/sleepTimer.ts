export interface CustomDurationResult {
  valid: boolean;
  seconds: number;
  error?: string;
}

export interface TargetClockResult {
  valid: boolean;
  seconds: number;
  isTomorrow: boolean;
  formattedTime: string;
  error?: string;
}

export const MAX_SLEEP_TIMER_SECONDS = 24 * 3600;

/**
 * Computes countdown duration in seconds from user-entered hours and minutes.
 * Allows entering minutes > 59 (e.g., 0h 90m -> 90 minutes) up to 24 hours total.
 */
export function computeCountdownSeconds(hoursRaw: string, minutesRaw: string): CustomDurationResult {
  const hTrim = hoursRaw.trim();
  const mTrim = minutesRaw.trim();

  if (hTrim === '' && mTrim === '') {
    return { valid: false, seconds: 0, error: 'Vui lòng nhập số giờ hoặc số phút.' };
  }

  const hours = hTrim === '' ? 0 : Number.parseInt(hTrim, 10);
  const minutes = mTrim === '' ? 0 : Number.parseInt(mTrim, 10);

  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    hours < 0 ||
    minutes < 0 ||
    !/^\d*$/.test(hTrim) ||
    !/^\d*$/.test(mTrim)
  ) {
    return { valid: false, seconds: 0, error: 'Chỉ chấp nhận số nguyên không âm.' };
  }

  const totalSeconds = hours * 3600 + minutes * 60;
  if (totalSeconds <= 0) {
    return { valid: false, seconds: 0, error: 'Thời gian hẹn tắt phải lớn hơn 0 phút.' };
  }

  if (totalSeconds > MAX_SLEEP_TIMER_SECONDS) {
    return { valid: false, seconds: 0, error: 'Thời gian tối đa là 24 giờ.' };
  }

  return { valid: true, seconds: totalSeconds };
}

/**
 * Computes remaining seconds from `now` until a target 24-hour clock string ("HH:MM").
 * If the clock time has already passed today (or matches the current minute), schedules for tomorrow.
 */
export function computeSecondsUntilClockTime(
  timeStr: string,
  now: Date = new Date()
): TargetClockResult {
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) {
    return {
      valid: false,
      seconds: 0,
      isTomorrow: false,
      formattedTime: '',
      error: 'Vui lòng nhập giờ tắt hợp lệ (HH:MM).',
    };
  }

  const targetHours = Number.parseInt(match[1], 10);
  const targetMinutes = Number.parseInt(match[2], 10);

  if (targetHours < 0 || targetHours > 23 || targetMinutes < 0 || targetMinutes > 59) {
    return {
      valid: false,
      seconds: 0,
      isTomorrow: false,
      formattedTime: '',
      error: 'Giờ phải từ 00–23 và phút từ 00–59.',
    };
  }

  const formattedTime = `${String(targetHours).padStart(2, '0')}:${String(targetMinutes).padStart(2, '0')}`;
  const target = new Date(now.getTime());
  target.setHours(targetHours, targetMinutes, 0, 0);

  let isTomorrow = false;
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
    isTomorrow = true;
  }

  const diffSeconds = Math.max(1, Math.round((target.getTime() - now.getTime()) / 1000));
  return {
    valid: true,
    seconds: diffSeconds,
    isTomorrow,
    formattedTime,
  };
}

/**
 * Formats countdown seconds as MM:SS (< 1 hour) or H:MM:SS (>= 1 hour).
 */
export function formatSleepCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats a duration in seconds as natural Vietnamese text (e.g. "25 phút", "1 giờ 30 phút").
 */
export function formatVietnameseDuration(totalSeconds: number): string {
  const totalMinutes = Math.max(1, Math.round(totalSeconds / 60));
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  if (hrs > 0 && mins > 0) {
    return `${hrs} giờ ${mins} phút`;
  }
  if (hrs > 0) {
    return `${hrs} giờ`;
  }
  return `${mins} phút`;
}

/**
 * Formats estimated shutoff clock time ("HH:MM") given a countdown in seconds from `now`.
 */
export function formatShutoffClockTime(secondsFromNow: number, now: Date = new Date()): string {
  const target = new Date(now.getTime() + Math.max(0, secondsFromNow) * 1000);
  return `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
}

/**
 * Suggests a sensible default clock input value (30 minutes from `now`).
 */
export function getDefaultClockTime(now: Date = new Date(), offsetMinutes = 30): string {
  return formatShutoffClockTime(offsetMinutes * 60, now);
}
