import { formatDate } from '@angular/common';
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

/** Options for {@link formatBusinessInstant}. */
export interface BusinessInstantOptions {
    /** An Angular `DatePipe` format or preset (`'short'`, `'dd/MM/yyyy HH:mm'`). Default `'mediumDate'`, as `DatePipe`. */
    format?: string;
    /**
     * The value is a calendar day, not a moment: a UTC-midnight `Date` or ISO
     * string (what the API sends for a day). It then formats as that calendar
     * day (its UTC date) for every viewer and no zone is applied. Set it
     * explicitly; the helper never guesses it from a midnight time.
     */
    dateOnly?: boolean;
}

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** `+HHmm` offset of `zone` at `at`, in the form Angular's `formatDate` accepts, or null when `zone` is unusable. */
function offsetInZone(zone: string, at: Date): string | null {
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: zone,
            hourCycle: 'h23',
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            second: 'numeric',
        }).formatToParts(at);
        const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
        const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
        if (!Number.isFinite(asUtc)) return null;
        const minutes = Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
        const abs = Math.abs(minutes);
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(abs / 60))}${pad(abs % 60)}`;
    } catch {
        return null;
    }
}

/**
 * Format a moment the way Angular's `DatePipe` does, but in the business
 * `zone` so every viewer reads the same wall clock (the shop's, not their
 * own). Angular's pipe takes offsets, not zone names, so the zone's offset at
 * that very instant (DST included) is derived with `Intl.DateTimeFormat` and
 * handed to `formatDate`; the output keeps `DatePipe`'s formats and locale data.
 *
 * - `zone` undefined, empty or unknown: exactly `formatDate(value, format, locale)`,
 *   the browser zone, i.e. the behaviour before the zone existed.
 * - Instant vs day: a bare `yyyy-MM-dd` string is a day by construction (it
 *   names no moment) and never shifts. A `Date`, number or ISO string with a
 *   time is an instant, unless `opts.dateOnly` says it is a UTC-midnight day.
 * - Returns null for null, undefined, '' and NaN, like `DatePipe`.
 */
export function formatBusinessInstant(
    value: string | number | Date | null | undefined,
    locale: string,
    opts: BusinessInstantOptions = {},
    zone?: string | null,
): string | null {
    if (value == null || value === '' || (typeof value === 'number' && Number.isNaN(value))) return null;
    const format = opts.format ?? 'mediumDate';

    if (typeof value === 'string' && DAY_ONLY.test(value)) {
        const [y, m, d] = value.split('-').map(Number);
        return formatDate(new Date(y, m - 1, d), format, locale);
    }
    if (opts.dateOnly) {
        const at = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(at.getTime())) return formatDate(value, format, locale);
        return formatDate(new Date(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()), format, locale);
    }
    if (!zone) return formatDate(value, format, locale);

    const at = value instanceof Date ? value : new Date(value);
    const offset = Number.isNaN(at.getTime()) ? null : offsetInZone(zone, at);
    return offset ? formatDate(at, format, locale, offset) : formatDate(value, format, locale);
}
