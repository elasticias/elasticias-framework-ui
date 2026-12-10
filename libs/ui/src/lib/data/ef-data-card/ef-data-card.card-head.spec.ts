import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { EfDataCardComponent } from './ef-data-card.component';

function makeViewport() {
    return {
        current: signal('mobile'),
        isMobile: signal(true),
        isTablet: signal(false),
        isDesktop: signal(false),
        isTabletOrBelow: signal(true),
    };
}

/**
 * In card layout a collapsed row already shows its first four fields. When it
 * has no more than that, expanding reveals nothing, so the head must not
 * pretend to be an expander: no button role, no tab stop, no aria-expanded.
 */
describe('ef-data-card mobile row head', () => {
    const row = { id: '1', name: 'Acme', a: 'A', b: 'B', c: 'C', d: 'D', e: 'E' };

    function columns(detailCount: number) {
        return [
            { id: 'name', field: 'name', header: 'Name' },
            ...['a', 'b', 'c', 'd', 'e'].slice(0, detailCount).map(f => ({ id: f, field: f, header: f })),
        ];
    }

    async function make(layout: 'card' | 'row', detailCount: number, navigable: boolean) {
        TestBed.resetTestingModule();
        await TestBed.configureTestingModule({
            imports: [EfDataCardComponent, TranslateModule.forRoot()],
            providers: [{ provide: EfViewportService, useValue: makeViewport() }],
        }).compileComponents();
        const fixture = TestBed.createComponent(EfDataCardComponent);
        fixture.componentRef.setInput('columns', columns(detailCount));
        fixture.componentRef.setInput('rows', [row]);
        fixture.componentRef.setInput('mobileLayout', layout);
        fixture.componentRef.setInput('rowDoubleClickable', navigable);
        const opened: unknown[] = [];
        fixture.componentInstance.rowDoubleClick.subscribe((r: unknown) => opened.push(r));
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const head = el.querySelector('.mrow__head') as HTMLElement;
        const isOpen = () => el.querySelector('.mrow')!.classList.contains('is-open');
        return { fixture, el, head, opened, isOpen };
    }

    describe('card layout, four fields or fewer', () => {
        it('is not a control and carries no aria-expanded', async () => {
            const { head } = await make('card', 4, false);
            expect(head.getAttribute('role')).toBeNull();
            expect(head.getAttribute('tabindex')).toBeNull();
            expect(head.getAttribute('aria-expanded')).toBeNull();
            expect(head.classList).not.toContain('is-tappable');
        });

        it('does nothing when tapped or keyed', async () => {
            const { fixture, head, isOpen, opened } = await make('card', 2, false);
            head.click();
            fixture.detectChanges();
            expect(isOpen()).toBe(false);
            head.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            fixture.detectChanges();
            expect(isOpen()).toBe(false);
            expect(opened).toEqual([]);
        });

        it('still opens the record when the screen wired navigation', async () => {
            const { head, opened } = await make('card', 2, true);
            expect(head.getAttribute('role')).toBe('button');
            expect(head.getAttribute('aria-expanded')).toBeNull();
            head.click();
            expect(opened).toEqual([row]);
        });
    });

    describe('card layout, more than four fields', () => {
        it('stays an expander', async () => {
            const { fixture, head, isOpen } = await make('card', 5, false);
            expect(head.getAttribute('role')).toBe('button');
            expect(head.getAttribute('tabindex')).toBe('0');
            expect(head.getAttribute('aria-expanded')).toBe('false');
            head.click();
            fixture.detectChanges();
            expect(isOpen()).toBe(true);
        });
    });

    describe('row layout', () => {
        it('stays an expander with a single field', async () => {
            const { fixture, head, isOpen } = await make('row', 1, false);
            expect(head.getAttribute('role')).toBe('button');
            expect(head.getAttribute('aria-expanded')).toBe('false');
            head.click();
            fixture.detectChanges();
            expect(isOpen()).toBe(true);
        });

        it('opens the record when navigable', async () => {
            const { head, opened } = await make('row', 1, true);
            expect(head.getAttribute('role')).toBe('button');
            expect(head.getAttribute('aria-expanded')).toBeNull();
            head.click();
            expect(opened).toEqual([row]);
        });
    });
});
