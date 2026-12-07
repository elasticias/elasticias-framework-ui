import { TestBed } from '@angular/core/testing';
import { businessDaysAgo, businessToday, EF_BUSINESS_TIME_ZONE, toUtcDay } from './ef-business-time';

const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

describe('ef-business-time', () => {
    it('defaults the token to undefined (browser zone)', () => {
        expect(TestBed.inject(EF_BUSINESS_TIME_ZONE)).toBeUndefined();
    });

    it('is the zone calendar day, not the browser day (21:00 5 Dec in Quebec is 6 Dec in Casablanca)', () => {
        // 02:00Z on 6 Dec: 21:00 on 5 Dec in Toronto, 03:00 on 6 Dec in Casablanca (UTC+1).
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
