import { TestBed } from '@angular/core/testing';
import { formatDate } from '@angular/common';
import { businessDaysAgo, formatBusinessInstant, businessToday, EF_BUSINESS_TIME_ZONE, toUtcDay } from './ef-business-time';

const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

describe('ef-business-time', () => {
    it('defaults the token to undefined (browser zone)', () => {
        expect(TestBed.inject(EF_BUSINESS_TIME_ZONE)).toBeUndefined();
    });

    it('is the zone calendar day, not the browser day (21:00 5 Dec in Quebec is 6 Dec in Casablanca)', () => {
        // 02:00Z on 6 Dec: 21:00 on 5 Dec in Toronto, 02:00 on 6 Dec in Casablanca (UTC+0 since 20 Sep 2026; older tzdata still says UTC+1, the day is 6 Dec either way).
        const now = new Date('2026-12-06T02:00:00Z');
        expect(ymd(businessToday('Africa/Casablanca', now))).toEqual([2026, 12, 6]);
        expect(ymd(businessToday('America/Toronto', now))).toEqual([2026, 12, 5]);
        expect(ymd(businessToday('Asia/Tokyo', now))).toEqual([2026, 12, 6]);
    });

    it('returns local midnight of that date', () => {
        const d = businessToday('Africa/Casablanca', new Date('2026-12-06T02:00:00Z'));
        expect([d.getHours(), d.getMinutes(), d.getSeconds()]).toEqual([0, 0, 0]);
    });

    it('uses the browser day with no zone, or an unknown zone', () => {
        const now = new Date(2026, 11, 5, 21, 0);
        expect(ymd(businessToday(undefined, now))).toEqual([2026, 12, 5]);
        expect(ymd(businessToday(null, now))).toEqual([2026, 12, 5]);
        expect(ymd(businessToday('Not/AZone', now))).toEqual([2026, 12, 5]);
    });

    it('counts days back across a month boundary', () => {
        const now = new Date('2026-12-02T12:00:00Z');
        expect(ymd(businessDaysAgo(0, 'Africa/Casablanca', now))).toEqual([2026, 12, 2]);
        expect(ymd(businessDaysAgo(29, 'Africa/Casablanca', now))).toEqual([2026, 11, 3]);
    });

    it('toUtcDay carries the picked day through toISOString in any browser zone', () => {
        expect(toUtcDay(new Date(2026, 11, 1)).toISOString()).toBe('2026-12-01T00:00:00.000Z');
        expect(toUtcDay(new Date(2027, 2, 14)).toISOString()).toBe('2027-03-14T00:00:00.000Z');
    });
});

// Zones with a stable offset only (Abidjan, Tokyo, Kolkata, Toronto): Casablanca's offset depends on the host's tzdata.
describe('formatBusinessInstant (run under TZ=America/Toronto, Africa/Casablanca, Asia/Tokyo, UTC)', () => {
    const instant = '2026-12-06T02:30:00Z';

    it('reads the instant on the business wall clock whatever the browser zone', () => {
        expect(formatBusinessInstant(instant, 'en-US', { format: 'd MMM y, HH:mm' }, 'Africa/Abidjan')).toBe('6 Dec 2026, 02:30');
        expect(formatBusinessInstant(new Date(instant), 'en-US', { format: 'd MMM y, HH:mm' }, 'Africa/Abidjan')).toBe('6 Dec 2026, 02:30');
        expect(formatBusinessInstant(Date.parse(instant), 'en-US', { format: 'dd/MM/yyyy HH:mm' }, 'America/Toronto')).toBe('05/12/2026 21:30');
        expect(formatBusinessInstant(instant, 'en-US', { format: 'dd/MM/yyyy HH:mm' }, 'Asia/Tokyo')).toBe('06/12/2026 11:30');
    });

    it('follows DST of the zone at that instant', () => {
        expect(formatBusinessInstant('2026-07-01T12:00:00Z', 'en-US', { format: 'HH:mm' }, 'America/Toronto')).toBe('08:00');
        expect(formatBusinessInstant('2026-12-01T12:00:00Z', 'en-US', { format: 'HH:mm' }, 'America/Toronto')).toBe('07:00');
        expect(formatBusinessInstant('2026-12-01T12:00:00Z', 'en-US', { format: 'HH:mm' }, 'Asia/Kolkata')).toBe('17:30');
    });

    it('equals DatePipe formatDate byte for byte without a zone', () => {
        for (const format of ['short', 'medium', 'mediumDate', 'dd/MM/yyyy HH:mm']) {
            for (const v of [instant, new Date(instant), Date.parse(instant)]) {
                expect(formatBusinessInstant(v, 'en-US', { format })).toBe(formatDate(v, format, 'en-US'));
                expect(formatBusinessInstant(v, 'en-US', { format }, undefined)).toBe(formatDate(v, format, 'en-US'));
                expect(formatBusinessInstant(v, 'en-US', { format }, '')).toBe(formatDate(v, format, 'en-US'));
            }
        }
        expect(formatBusinessInstant(instant, 'en-US')).toBe(formatDate(instant, 'mediumDate', 'en-US'));
    });

    it('falls back to the browser zone for an unknown zone', () => {
        expect(formatBusinessInstant(instant, 'en-US', { format: 'short' }, 'Not/AZone')).toBe(formatDate(instant, 'short', 'en-US'));
    });

    it('returns null for empty input', () => {
        expect(formatBusinessInstant(null, 'en-US', {}, 'Africa/Casablanca')).toBeNull();
        expect(formatBusinessInstant(undefined, 'en-US')).toBeNull();
        expect(formatBusinessInstant('', 'en-US')).toBeNull();
        expect(formatBusinessInstant(NaN, 'en-US')).toBeNull();
    });

    it('never shifts a date-only value', () => {
        for (const zone of [undefined, 'Africa/Casablanca', 'America/Toronto', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
            // a yyyy-MM-dd string is a day by construction
            expect(formatBusinessInstant('2026-12-06', 'en-US', { format: 'dd/MM/yyyy' }, zone)).toBe('06/12/2026');
            // a UTC-midnight day value, flagged explicitly
            expect(formatBusinessInstant('2026-12-06T00:00:00Z', 'en-US', { format: 'dd/MM/yyyy', dateOnly: true }, zone)).toBe('06/12/2026');
            expect(formatBusinessInstant(new Date(Date.UTC(2026, 11, 6)), 'en-US', { format: 'dd/MM/yyyy', dateOnly: true }, zone)).toBe('06/12/2026');
        }
    });

    it('treats the same UTC-midnight value as an instant unless dateOnly is set', () => {
        expect(formatBusinessInstant('2026-12-06T00:00:00Z', 'en-US', { format: 'dd/MM/yyyy' }, 'America/Toronto')).toBe('05/12/2026');
    });
});
