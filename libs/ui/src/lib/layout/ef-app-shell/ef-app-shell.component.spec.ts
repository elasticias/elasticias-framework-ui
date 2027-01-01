import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import {
    EF_MODULES_TOKEN,
    EfActiveModuleService,
    EfModule,
    EfPermissionService,
    EF_PREFERENCE_STORE,
    EfPreferenceStore,
    EfViewport,
    EfViewportService,
} from '@elasticias/core';
import { Component, computed, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { EfAppShellComponent } from './ef-app-shell.component';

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

describe('EfAppShellComponent mobile sheet per-screen filter', () => {
    function setup() {
        TestBed.configureTestingModule({
            imports: [EfAppShellComponent, TranslateModule.forRoot()],
            providers: [provideRouter([]), { provide: EF_MODULES_TOKEN, useValue: MODULES }],
        });
        TestBed.inject(EfPermissionService).setPermissions([{ module: 'sales', level: 'admin' }]);
        TestBed.inject(EfActiveModuleService).setActiveModule('sales');
        return {
            perms: TestBed.inject(EfPermissionService),
            comp: TestBed.createComponent(EfAppShellComponent).componentInstance,
        };
    }

    const ids = (c: EfAppShellComponent) =>
        c.moduleSections().map(s => [s.id, s.items.map(i => i.id)]);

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

describe('EfAppShellComponent side-panel preference store', () => {
    function fakeStore(initial: Record<string, string> = {}) {
        const data = { ...initial };
        const changes = new Subject<string>();
        return {
            data,
            changes,
            store: {
                get: (k: string) => data[k] ?? null,
                set: (k: string, v: string) => { data[k] = v; },
                remove: (k: string) => { delete data[k]; },
                changes: changes.asObservable(),
            } satisfies EfPreferenceStore,
        };
    }

    function create(store: EfPreferenceStore) {
        TestBed.configureTestingModule({
            imports: [EfAppShellComponent, TranslateModule.forRoot()],
            providers: [
                provideRouter([]),
                { provide: EF_MODULES_TOKEN, useValue: MODULES },
                { provide: EF_PREFERENCE_STORE, useValue: store },
            ],
        });
        return TestBed.createComponent(EfAppShellComponent).componentInstance;
    }

    it('reads the fold from the store and writes the toggle back to it', () => {
        const f = fakeStore({ 'ef.shell.side-collapsed': '1' });
        const comp = create(f.store);
        expect(comp.sideCollapsed()).toBe(true);
        comp.toggleSide();
        expect(f.data['ef.shell.side-collapsed']).toBe('0');
        expect(comp.sideCollapsed()).toBe(false);
    });

    it('follows a hydrate announced by the store', () => {
        const f = fakeStore();
        const comp = create(f.store);
        expect(comp.sideCollapsed()).toBe(false);
        f.data['ef.shell.side-collapsed'] = '1';
        f.changes.next('ef.shell.side-collapsed');
        expect(comp.sideCollapsed()).toBe(true);
    });
});

describe('EfAppShellComponent side-panel default on tablets', () => {
    function fakeViewport(initial: EfViewport) {
        const current = signal<EfViewport>(initial);
        return {
            current,
            vp: {
                current: current.asReadonly(),
                isMobile: computed(() => current() === 'mobile'),
                isTablet: computed(() => current() === 'tablet'),
                isDesktop: computed(() => current() === 'desktop'),
            },
        };
    }

    function fakeStore(initial: Record<string, string> = {}) {
        const data: Record<string, string> = { ...initial };
        const changes = new Subject<string>();
        const sets: Array<[string, string]> = [];
        return {
            data,
            changes,
            sets,
            store: {
                get: (k: string) => data[k] ?? null,
                set: (k: string, v: string) => { sets.push([k, v]); data[k] = v; },
                remove: (k: string) => { delete data[k]; },
                changes: changes.asObservable(),
            } satisfies EfPreferenceStore,
        };
    }

    function create(viewport: EfViewport, stored: Record<string, string> = {}) {
        const v = fakeViewport(viewport);
        const f = fakeStore(stored);
        TestBed.configureTestingModule({
            imports: [EfAppShellComponent, TranslateModule.forRoot()],
            providers: [
                provideRouter([]),
                { provide: EF_MODULES_TOKEN, useValue: MODULES },
                { provide: EF_PREFERENCE_STORE, useValue: f.store },
                { provide: EfViewportService, useValue: v.vp },
            ],
        });
        const comp = TestBed.createComponent(EfAppShellComponent).componentInstance;
        return { comp, v, f };
    }

    it('folds on a tablet when nothing is stored', () => {
        const { comp } = create('tablet');
        expect(comp.sideCollapsed()).toBe(true);
    });

    it('stays open on a desktop when nothing is stored', () => {
        const { comp } = create('desktop');
        expect(comp.sideCollapsed()).toBe(false);
    });

    it('honours an explicit open preference on a tablet', () => {
        const { comp } = create('tablet', { 'ef.shell.side-collapsed': '0' });
        expect(comp.sideCollapsed()).toBe(false);
    });

    it('honours an explicit folded preference on a desktop', () => {
        const { comp } = create('desktop', { 'ef.shell.side-collapsed': '1' });
        expect(comp.sideCollapsed()).toBe(true);
    });

    it('follows the viewport while nothing is stored', () => {
        const { comp, v } = create('tablet');
        v.current.set('desktop');
        expect(comp.sideCollapsed()).toBe(false);
        v.current.set('tablet');
        expect(comp.sideCollapsed()).toBe(true);
    });

    it('ignores viewport changes once a preference is stored', () => {
        const { comp, v } = create('tablet', { 'ef.shell.side-collapsed': '0' });
        v.current.set('desktop');
        expect(comp.sideCollapsed()).toBe(false);
        v.current.set('tablet');
        expect(comp.sideCollapsed()).toBe(false);
    });

    it('keeps a toggle made on a tablet across a viewport change', () => {
        const { comp, v } = create('tablet');
        comp.toggleSide();
        expect(comp.sideCollapsed()).toBe(false);
        v.current.set('desktop');
        v.current.set('tablet');
        expect(comp.sideCollapsed()).toBe(false);
    });

    it('never writes the default to the store', () => {
        const { v, f } = create('tablet');
        v.current.set('desktop');
        v.current.set('tablet');
        expect(f.sets).toEqual([]);
    });

    it('falls back to the viewport default when a hydrate removes the key', () => {
        const { comp, f } = create('tablet', { 'ef.shell.side-collapsed': '0' });
        expect(comp.sideCollapsed()).toBe(false);
        delete f.data['ef.shell.side-collapsed'];
        f.changes.next('ef.shell.side-collapsed');
        expect(comp.sideCollapsed()).toBe(true);
    });
});

describe('EfAppShellComponent mobile sheet marks the current screen', () => {
    @Component({ standalone: true, template: '' })
    class BlankComponent {}

    async function setup(url: string) {
        const current = signal<EfViewport>('mobile');
        TestBed.configureTestingModule({
            imports: [EfAppShellComponent, TranslateModule.forRoot()],
            providers: [
                provideRouter([
                    { path: 'sales/orders', component: BlankComponent },
                    { path: 'sales/orders/details/:id', component: BlankComponent },
                    { path: 'sales/free', component: BlankComponent },
                ]),
                { provide: EF_MODULES_TOKEN, useValue: MODULES },
                {
                    provide: EfViewportService,
                    useValue: {
                        current: current.asReadonly(),
                        isMobile: computed(() => current() === 'mobile'),
                        isTablet: computed(() => false),
                        isDesktop: computed(() => false),
                    },
                },
            ],
        });
        TestBed.inject(EfPermissionService).setPermissions([{ module: 'sales', level: 'admin' }]);
        TestBed.inject(EfActiveModuleService).setActiveModule('sales');
        const fixture = TestBed.createComponent(EfAppShellComponent);
        fixture.detectChanges();
        await TestBed.inject(Router).navigateByUrl(url);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const link = (route: string) =>
            fixture.nativeElement.querySelector(`a.ef-app-shell__sheet-item[href="${route}"]`) as HTMLAnchorElement;
        return { link, fixture };
    }

    it('marks the screen link that matches the URL, and only that one', async () => {
        const { link } = await setup('/sales/orders');
        expect(link('/sales/orders').classList).toContain('is-active');
        expect(link('/sales/orders').getAttribute('aria-current')).toBe('page');
        expect(link('/sales/free').classList).not.toContain('is-active');
    });

    it('keeps the list screen marked on its detail pages, as the desktop panel does', async () => {
        const { link } = await setup('/sales/orders/details/42');
        expect(link('/sales/orders').classList).toContain('is-active');
    });

    it('places the current screen in view each time the sheet opens, without animation', async () => {
        const { fixture } = await setup('/sales/free');
        const body = fixture.nativeElement.querySelector('.ef-bottom-sheet__body') as HTMLElement;
        body.getBoundingClientRect = () => ({ top: 0, bottom: 300, height: 300 }) as DOMRect;
        const free = fixture.nativeElement.querySelector('a.ef-app-shell__sheet-item[href="/sales/free"]') as HTMLElement;
        free.getBoundingClientRect = () => ({ top: 700, bottom: 748, height: 48 }) as DOMRect;
        const scrollTo = vi.fn();
        body.scrollTo = scrollTo as unknown as typeof body.scrollTo;

        fixture.componentInstance.openSwitcher();
        fixture.detectChanges();
        await new Promise<void>(r => setTimeout(r, 0));
        expect(scrollTo).toHaveBeenCalledTimes(1);
        expect(scrollTo.mock.calls[0][0].behavior).toBe('auto');

        fixture.componentInstance.closeSwitcher();
        fixture.detectChanges();
        await new Promise<void>(r => setTimeout(r, 0));
        expect(scrollTo).toHaveBeenCalledTimes(1);
    });
});
