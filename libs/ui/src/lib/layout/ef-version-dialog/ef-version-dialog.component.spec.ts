import { registerLocaleData } from '@angular/common';
import localeAr from '@angular/common/locales/ar-MA';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EF_BUSINESS_TIME_ZONE } from '@elasticias/core';
import { EfVersionDialogComponent } from './ef-version-dialog.component';
import { EfVersionInfo } from './ef-version-info';

const INFO: EfVersionInfo = {
    application: 'crescilio-erp',
    version: 'develop',
    commit: '15d6d6b',
    environment: 'DEV',
    startedAt: '2026-11-11T03:11:10Z',
};

describe('EfVersionDialogComponent', () => {
    function setup(info: EfVersionInfo | null, loading = false, locale?: string) {
        TestBed.configureTestingModule({ imports: [EfVersionDialogComponent, TranslateModule.forRoot()] });
        const fixture = TestBed.createComponent(EfVersionDialogComponent);
        fixture.componentRef.setInput('info', info);
        fixture.componentRef.setInput('loading', loading);
        if (locale) fixture.componentRef.setInput('locale', locale);
        fixture.componentInstance.visible.set(true);
        fixture.detectChanges();
        const q = (s: string) => document.querySelector<HTMLElement>(s);
        const buttons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('.es-dialog .btn'));
        return { fixture, q, buttons };
    }

    afterEach(() => document.body.querySelectorAll('.p-dialog-mask').forEach((m) => m.remove()));

    it('shows the build and the line it copies', async () => {
        const { fixture, q } = setup(INFO);
        await fixture.whenStable();
        expect(q('.ef-version__code')!.textContent!.trim()).toBe('crescilio-erp develop+15d6d6b DEV');
        expect(q('.ef-version__code')!.getAttribute('dir')).toBe('ltr');
        expect(q('.ef-version__rows')!.textContent).toContain('15d6d6b');
        // Every value is bidi-isolated, so an Arabic page cannot reorder a hash or a date.
        const values = Array.from(document.querySelectorAll('.ef-version__row dd'));
        expect(values).toHaveLength(4);
        expect(values.every((dd) => dd.querySelector('span[dir]'))).toBe(true);
    });

    it('shows the start time on the business clock when the zone is provided', async () => {
        TestBed.configureTestingModule({
            imports: [EfVersionDialogComponent, TranslateModule.forRoot()],
            providers: [{ provide: EF_BUSINESS_TIME_ZONE, useValue: 'Asia/Tokyo' }],
        });
        const fixture = TestBed.createComponent(EfVersionDialogComponent);
        fixture.componentRef.setInput('info', INFO);
        fixture.componentRef.setInput('locale', 'en-US');
        fixture.componentInstance.visible.set(true);
        fixture.detectChanges();
        await fixture.whenStable();
        // 03:11Z is 12:11 in Tokyo, 22:11 the evening before in Toronto (the suite's browser zone).
        expect(document.querySelector('.ef-version__rows')!.textContent).toMatch(/Nov 11, 2026, 12:11:10\sPM/);
    });

    it('copies the line and says so, without closing', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        const { fixture, buttons, q } = setup(INFO);
        await fixture.whenStable();

        buttons()[0].click();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(writeText).toHaveBeenCalledWith('crescilio-erp develop+15d6d6b DEV');
        expect(fixture.componentInstance.visible()).toBe(true);
        expect(q('.ef-version__status')!.textContent).toContain('version_copied_announce');
    });

    it('says the copy failed when the clipboard refuses', async () => {
        const writeText = vi.fn().mockRejectedValue(new Error('denied'));
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        const { fixture, buttons, q } = setup(INFO);
        await fixture.whenStable();

        buttons()[0].click();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(q('.ef-version__status')!.textContent).toContain('version_copy_failed');
    });

    it('says the information is unavailable when there is none, and cannot copy', async () => {
        const { fixture, q, buttons } = setup(null);
        await fixture.whenStable();
        expect(q('.ef-version__empty')!.textContent).toContain('version_unavailable');
        expect(buttons()[0].disabled).toBe(true);
    });

    it('shows a skeleton while loading', async () => {
        const { fixture, q } = setup(null, true);
        await fixture.whenStable();
        expect(q('ef-skeleton')).not.toBeNull();
        expect(q('.ef-version__empty')).toBeNull();
    });

    it('formats the start time in the locale it is given, not the startup one', async () => {
        registerLocaleData(localeAr, 'ar-MA');
        const { fixture } = setup(INFO, false, 'ar-MA');
        await fixture.whenStable();
        const started = Array.from(document.querySelectorAll('.ef-version__row dd')).at(-1)!.textContent!;
        // ar-MA's medium pattern is numeric with an Arabic comma; the startup
        // locale here (en-US) would have written "Nov".
        expect(started).toContain('،');
        expect(started).not.toContain('Nov');
    });
});
