import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EfButtonComponent } from './ef-button.component';

/**
 * An icon-only button has a tooltip, which a screen reader does not read as
 * the button's name. `ariaLabelKey` gives it a translated accessible name,
 * and a button with neither a label nor that key warns in dev mode.
 */
describe('EfButtonComponent accessible name', () => {
    function render(inputs: Record<string, unknown>) {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [EfButtonComponent, TranslateModule.forRoot()] });
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', { pin_row: 'Pin this row', save: 'Save' });
        translate.use('en');
        const fixture = TestBed.createComponent(EfButtonComponent);
        for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    for (const variant of ['comptoir', 'primeng'] as const) {
        it(`puts the translated ariaLabelKey on the ${variant} button`, () => {
            const host = render({ variant, icon: 'pi pi-star', ariaLabelKey: 'pin_row' });
            expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Pin this row');
        });

        it(`adds no aria-label to a labelled ${variant} button`, () => {
            const host = render({ variant, labelKey: 'save' });
            expect(host.querySelector('button')?.hasAttribute('aria-label')).toBe(false);
        });
    }

    it('warns once in dev mode for an icon-only button with no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render({ variant: 'comptoir', icon: 'pi pi-star' });
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0][0])).toContain('ef-button');
        warn.mockRestore();
    });

    it('does not warn when the icon-only button has an ariaLabelKey', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render({ variant: 'comptoir', icon: 'pi pi-star', ariaLabelKey: 'pin_row' });
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it('does not warn for a labelled button', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render({ variant: 'comptoir', icon: 'pi pi-star', label: 'Save' });
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });
});

/** `kb` names the button for the staff knowledge base's screenshots. */
describe('EfButtonComponent kb anchor', () => {
    function render(inputs: Record<string, unknown>) {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ imports: [EfButtonComponent, TranslateModule.forRoot()] });
        const fixture = TestBed.createComponent(EfButtonComponent);
        for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    for (const variant of ['comptoir', 'primeng'] as const) {
        it(`puts data-kb on the ${variant} button itself, once`, () => {
            const host = render({ variant, label: 'Save', kb: 'order-save' });
            const hits = host.querySelectorAll('[data-kb]');
            expect(hits.length).toBe(1);
            expect(hits[0].tagName).toBe('BUTTON');
            expect(hits[0].getAttribute('data-kb')).toBe('order-save');
            expect(host.hasAttribute('data-kb')).toBe(false);
            // Not on p-button's own host either: only the clicked <button>.
            expect(host.querySelector('p-button')?.hasAttribute('data-kb') ?? false).toBe(false);
        });

        it(`removes data-kb from the ${variant} button when kb goes null`, () => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({ imports: [EfButtonComponent, TranslateModule.forRoot()] });
            const fixture = TestBed.createComponent(EfButtonComponent);
            fixture.componentRef.setInput('variant', variant);
            fixture.componentRef.setInput('label', 'Save');
            fixture.componentRef.setInput('kb', 'order-save');
            fixture.detectChanges();
            const host = fixture.nativeElement as HTMLElement;
            expect(host.querySelector('button')?.getAttribute('data-kb')).toBe('order-save');
            fixture.componentRef.setInput('kb', null);
            fixture.detectChanges();
            expect(host.querySelector('[data-kb]')).toBeNull();
            expect(host.hasAttribute('data-kb')).toBe(false);
        });

        it(`adds no data-kb to a ${variant} button without kb`, () => {
            const host = render({ variant, label: 'Save' });
            expect(host.querySelector('[data-kb]')).toBeNull();
        });
    }
});
