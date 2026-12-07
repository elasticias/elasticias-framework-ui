import { signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EF_BUSINESS_TIME_ZONE, EfViewportService } from '@elasticias/core';
import { EfDataCardComponent } from './ef-data-card.component';
import { EfDataCardColumn } from './ef-data-card.types';

/**
 * Instants read on the business clock when the app provides the zone, so a
 * Quebec viewer and a Casablanca viewer see the same time (the suite runs
 * with the browser in Toronto, see vite.config.mts).
 */
describe('ef-data-card date cells and the business time zone', () => {
    const viewport = {
        current: signal('desktop'),
        isMobile: signal(false),
        isTablet: signal(false),
        isDesktop: signal(true),
        isTabletOrBelow: signal(false),
    };
    const INSTANT = '2026-12-06T02:30:00Z';

    function render(zone: string | undefined, cols: EfDataCardColumn[], row: Record<string, unknown>) {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [EfDataCardComponent, TranslateModule.forRoot()],
            providers: [
                { provide: EfViewportService, useValue: viewport },
                ...(zone ? [{ provide: EF_BUSINESS_TIME_ZONE, useValue: zone }] : []),
            ],
        });
        const fixture = TestBed.createComponent(EfDataCardComponent);
        fixture.componentRef.setInput('columns', cols);
        fixture.componentRef.setInput('rows', [row]);
        fixture.detectChanges();
        return fixture.nativeElement.textContent as string;
    }

    const at: EfDataCardColumn = { id: 'at', field: 'at', header: 'At', type: 'datetime' };

    it('shows 6 Dec 03:30 in Africa/Casablanca although the browser is in Toronto', () => {
        expect(render('Africa/Casablanca', [at], { at: INSTANT })).toContain('06/12/2026 03:30');
    });

    it('is byte for byte the old DatePipe output without the token', () => {
        const old = formatDate(INSTANT, 'dd/MM/yyyy HH:mm', 'en-US');
        expect(old).toBe('05/12/2026 21:30');
        expect(render(undefined, [at], { at: INSTANT })).toContain(old);
    });

    it('never shifts a date-only column', () => {
        const day: EfDataCardColumn = { id: 'd', field: 'd', header: 'D', type: 'date', dateOnly: true };
        for (const zone of [undefined, 'Africa/Casablanca', 'Asia/Tokyo']) {
            expect(render(zone, [day], { d: '2026-12-06T00:00:00Z' })).toContain('06/12/2026');
        }
    });
});
