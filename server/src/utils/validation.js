import { z } from 'zod';

export const GITHUB_USERNAME_REGEX = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function getCurrentYear(now = new Date()) {
  return now.getUTCFullYear();
}

export function buildUsernameSchema() {
  return z
    .string()
    .trim()
    .min(1)
    .max(39)
    .regex(GITHUB_USERNAME_REGEX, 'Username GitHub tidak valid.');
}

export function buildWrappedQuerySchema(now = new Date()) {
  const maxYear = getCurrentYear(now);
  return z.object({
    year: z.coerce.number().int().min(2008).max(maxYear).default(maxYear),
    tz: z.coerce.number().int().min(-720).max(840).default(420),
    refresh: z
      .enum(['0', '1', 'true', 'false'])
      .optional()
      .transform((val) => val === '1' || val === 'true'),
  });
}

export function buildCardQuerySchema(now = new Date()) {
  const maxYear = getCurrentYear(now);
  return z.object({
    year: z.coerce.number().int().min(2008).max(maxYear).default(maxYear),
    theme: z.enum(['moss', 'paper']).default('moss'),
  });
}

export function shiftDateToOffset(isoTimestamp, tzOffsetMinutes = 420) {
  const ms = Date.parse(isoTimestamp);
  if (!Number.isFinite(ms)) return null;
  const shifted = new Date(ms + tzOffsetMinutes * 60 * 1000);
  return {
    hour: shifted.getUTCHours(),
    weekday: shifted.getUTCDay(), // 0 = Sun ... 6 = Sat
    date: shifted.toISOString().slice(0, 10),
  };
}
