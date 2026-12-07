import { InjectionToken } from '@angular/core';

/**
 * The IANA time zone the business runs on (e.g. `'Africa/Casablanca'`).
 *
 * "Today" and the relative date presets (this week, last 30 days) are the
 * calendar date in this zone, so a back office used from another continent
 * agrees with the shop about which day it is. `undefined` (the default)
 * means the browser's own zone, which is the behaviour before the token
 * existed; an app opts in by providing it:
 *
 *     { provide: EF_BUSINESS_TIME_ZONE, useValue: 'Africa/Casablanca' }
 *
 * An unknown zone name falls back to the browser zone rather than throwing.
 */
export const EF_BUSINESS_TIME_ZONE = new InjectionToken<string | undefined>('EF_BUSINESS_TIME_ZONE', {
    factory: () => undefined,
});

/** The calendar date `now` falls on in `zone`, as numeric parts, or null when `zone` is unusable. */
function partsInZone(zone: string, now: Date): { y: number; m: number; d: number } | null {
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: zone,
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
        }).formatToParts(now);
        const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
        const y = get('year');
        const m = get('month');
        const d = get('day');
        return Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d) ? { y, m, d } : null;
    } catch {
        return null;
    }
}

/**
 * The business calendar day as a `Date` at 00:00 in the browser zone (the
 * shape the date pickers and the screens already work with). With no `zone`
 * this is the browser's own today. `now` exists for tests.
 */
export function businessToday(zone?: string | null, now: Date = new Date()): Date {
    const p = zone ? partsInZone(zone, now) : null;
    return p
        ? new Date(p.y, p.m - 1, p.d)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** `n` calendar days before {@link businessToday}, at 00:00 in the browser zone. */
export function businessDaysAgo(n: number, zone?: string | null, now: Date = new Date()): Date {
    const t = businessToday(zone, now);
    t.setDate(t.getDate() - n);
    return t;
}

/**
 * Re-anchor a picked calendar day (a browser-local `Date`) to UTC midnight of
 * the same date, so `toISOString()` always carries that day whatever the
 * browser zone. Without it a browser at UTC+1 sends 1 Dec as 30 Nov 23:00Z.
 */
export function toUtcDay(d: Date): Date {
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}
