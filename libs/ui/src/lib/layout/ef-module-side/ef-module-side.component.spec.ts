import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import {
    EF_MODULES_TOKEN,
    EfActiveModuleService,
    EfModule,
    EfPermissionService,
} from '@elasticias/core';
import { EfModuleSideComponent } from './ef-module-side.component';

const MODULES = [
    {
        id: 'sales',
        labelKey: 'm_sales',
        icon: 'pi pi-shopping-bag',
        accent: 'm-sales',
        defaultRoute: '/sales',
        navSections: [
            {
                id: 'sales',
                items: [
                    { id: 'SalesOrders', labelKey: 'orders', route: '/sales/orders', screenCode: 'SalesOrders' },
                    { id: 'Free', labelKey: 'free', route: '/sales/free' },
                ],
            },
            {
                id: 'catalog',
                items: [
                    { id: 'CatalogProducts', labelKey: 'products', route: '/sales/products', screenCode: 'CatalogProducts' },
                ],
            },
        ],
    },
] as unknown as EfModule[];

describe('EfModuleSideComponent per-screen filter', () => {
    function setup() {
        TestBed.configureTestingModule({
            imports: [EfModuleSideComponent, TranslateModule.forRoot()],
            providers: [provideRouter([]), { provide: EF_MODULES_TOKEN, useValue: MODULES }],
        });
        TestBed.inject(EfPermissionService).setPermissions([{ module: 'sales', level: 'admin' }]);
        TestBed.inject(EfActiveModuleService).setActiveModule('sales');
        return {
            perms: TestBed.inject(EfPermissionService),
            comp: TestBed.createComponent(EfModuleSideComponent).componentInstance,
        };
    }

    const ids = (c: EfModuleSideComponent) =>
        c.visibleSections().map(s => [s.id, s.items.map(i => i.id)]);

    it('keeps screenCode items when no screen grants were ever set', () => {
        const { comp } = setup();
        expect(ids(comp)).toEqual([
            ['sales', ['SalesOrders', 'Free']],
            ['catalog', ['CatalogProducts']],
        ]);
    });

    it('hides items without Read and drops sections left empty; items without screenCode stay', () => {
        const { comp, perms } = setup();
        perms.setScreenGrants({ SalesOrders: { permissions: ['Read', 'Delete'] } });
        expect(ids(comp)).toEqual([['sales', ['SalesOrders', 'Free']]]);
        perms.setScreenGrants({ SalesOrders: { permissions: ['Edit'] } });
        expect(ids(comp)).toEqual([['sales', ['Free']]]);
    });

    it('shows an item once Read is granted', () => {
        const { comp, perms } = setup();
        perms.setScreenGrants({ CatalogProducts: { permissions: ['Read'] } });
        expect(ids(comp)).toEqual([
            ['sales', ['Free']],
            ['catalog', ['CatalogProducts']],
        ]);
    });
});

describe('EfModuleSideComponent keeps the current screen in view', () => {
    @Component({ standalone: true, template: '' })
    class BlankComponent {}

    const tick = () => new Promise<void>(r => setTimeout(r, 0));

    // jsdom lays nothing out: give the scroller a 400px box and put every
    // entry after the first far below it, then watch what the panel asks for.
    function layout(fixture: { nativeElement: HTMLElement }) {
        const scroller = fixture.nativeElement.querySelector('.ef-module-side__scroll') as HTMLElement;
        scroller.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400 }) as DOMRect;
        fixture.nativeElement.querySelectorAll<HTMLElement>('.ef-module-side__item').forEach((el, i) => {
            el.getBoundingClientRect = () => ({ top: i === 0 ? 40 : 900, bottom: (i === 0 ? 40 : 900) + 34, height: 34 }) as DOMRect;
        });
        const scrollTo = vi.fn();
        scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo;
        return scrollTo;
    }

    async function setup(url: string) {
        TestBed.configureTestingModule({
            imports: [EfModuleSideComponent, TranslateModule.forRoot()],
            providers: [
                provideRouter([
                    { path: 'sales/orders', component: BlankComponent },
                    { path: 'sales/free', component: BlankComponent },
                    { path: 'sales/products', component: BlankComponent },
                ]),
                { provide: EF_MODULES_TOKEN, useValue: MODULES },
            ],
        });
        TestBed.inject(EfPermissionService).setPermissions([{ module: 'sales', level: 'admin' }]);
        TestBed.inject(EfActiveModuleService).setActiveModule('sales');
        const router = TestBed.inject(Router);
        await router.navigateByUrl(url);
        const fixture = TestBed.createComponent(EfModuleSideComponent);
        fixture.detectChanges();
        const scrollTo = layout(fixture);
        await fixture.whenStable();
        fixture.detectChanges();
        await tick();
        return { fixture, router, scrollTo };
    }

    it('places an entry below the fold on first paint, without animation', async () => {
        const { scrollTo } = await setup('/sales/products');
        expect(scrollTo).toHaveBeenCalledTimes(1);
        expect(scrollTo.mock.calls[0][0].behavior).toBe('auto');
    });

    it('does not move the list when the current entry is already visible', async () => {
        const { scrollTo } = await setup('/sales/orders');
        expect(scrollTo).not.toHaveBeenCalled();
    });

    it('follows a later navigation to an entry below the fold, smoothly', async () => {
        const { fixture, router, scrollTo } = await setup('/sales/orders');
        await router.navigateByUrl('/sales/products');
        fixture.detectChanges();
        await tick();
        expect(scrollTo).toHaveBeenCalledTimes(1);
        expect(scrollTo.mock.calls[0][0].behavior).toBe('smooth');
    });

    it('places the entry once, instantly, when a folded panel is unfolded', async () => {
        let resize: (() => void) | undefined;
        const original = globalThis.ResizeObserver;
        globalThis.ResizeObserver = class {
            constructor(cb: () => void) { resize = cb; }
            observe(): void { /* the test fires the callback itself */ }
            disconnect(): void { /* nothing observed */ }
        } as unknown as typeof ResizeObserver;
        try {
            TestBed.configureTestingModule({
                imports: [EfModuleSideComponent, TranslateModule.forRoot()],
                providers: [
                    provideRouter([{ path: 'sales/products', component: BlankComponent }]),
                    { provide: EF_MODULES_TOKEN, useValue: MODULES },
                ],
            });
            TestBed.inject(EfPermissionService).setPermissions([{ module: 'sales', level: 'admin' }]);
            TestBed.inject(EfActiveModuleService).setActiveModule('sales');
            await TestBed.inject(Router).navigateByUrl('/sales/products');
            const fixture = TestBed.createComponent(EfModuleSideComponent);
            fixture.detectChanges();
            const scrollTo = layout(fixture);
            const scroller = fixture.nativeElement.querySelector('.ef-module-side__scroll') as HTMLElement;
            // Folded: the column is 0 wide.
            scroller.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400, width: 0 }) as DOMRect;
            await fixture.whenStable();
            fixture.detectChanges();
            await tick();
            expect(scrollTo).not.toHaveBeenCalled();

            scroller.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400, width: 240 }) as DOMRect;
            resize?.();
            await tick();
            resize?.();
            await tick();
            expect(scrollTo).toHaveBeenCalledTimes(1);
            expect(scrollTo.mock.calls[0][0].behavior).toBe('auto');
        } finally {
            globalThis.ResizeObserver = original;
        }
    });
});
