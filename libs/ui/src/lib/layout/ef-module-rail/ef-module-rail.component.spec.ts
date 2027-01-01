import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { EF_MODULES_TOKEN, EfModule, EfPermissionService } from '@elasticias/core';
import { EfModuleRailComponent } from './ef-module-rail.component';

const mod = (id: string, group: string, placement?: 'main' | 'footer') =>
    ({ id, labelKey: id, icon: 'pi pi-circle', accent: `m-${id}`, defaultRoute: `/${id}`, group, placement, navSections: [] }) as unknown as EfModule;

const MODULES = [mod('sales', 'operations'), mod('help', 'help', 'footer'), mod('admin', 'admin')];

describe('EfModuleRailComponent footer placement', () => {
    function render() {
        TestBed.configureTestingModule({
            imports: [EfModuleRailComponent, TranslateModule.forRoot()],
            providers: [provideRouter([]), { provide: EF_MODULES_TOKEN, useValue: MODULES }],
        });
        TestBed.inject(EfPermissionService).setPermissions(
            MODULES.map((m) => ({ module: m.id, level: 'read' as const })),
        );
        const fixture = TestBed.createComponent(EfModuleRailComponent);
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    const modulesIn = (root: Element | null) =>
        [...(root?.querySelectorAll(':scope > .ef-module-rail__btn') ?? [])].map((b) => b.getAttribute('data-module'));

    it('draws a footer module at the foot of the rail, not among the groups', () => {
        const el = render();
        expect(modulesIn(el.querySelector('.ef-module-rail'))).toEqual(['sales', 'admin']);
        expect(modulesIn(el.querySelector('.ef-module-rail__footer'))).toEqual(['help']);
    });

    it('puts no divider where the footer module would have been', () => {
        const el = render();
        expect(el.querySelectorAll('.ef-module-rail > .ef-module-rail__divider').length).toBe(1);
    });
});
