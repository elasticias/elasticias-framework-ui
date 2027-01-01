import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { TranslateModule } from '@ngx-translate/core';
import {
    EfActiveModuleService,
    EfNavItem,
    EfNavSection,
    EfPermissionService,
} from '@elasticias/core';
import { navScrollBehavior, scrollActiveIntoView } from '../shared/scroll-active-into-view';

/**
 * 240px module-specific side panel. Renders the active module's
 * `navSections`, filtered by `EfPermissionService.can()` against
 * each item's `requiredAction` (defaults to `'read'`).
 *
 * When no module is active, or the active module has no sections,
 * the panel collapses (renders nothing) — apps using `ef-app-shell`
 * already handle the layout reflow.
 */
@Component({
    selector: 'ef-module-side',
    standalone: true,
    templateUrl: './ef-module-side.component.html',
    styleUrl: './ef-module-side.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CommonModule, RouterLink, RouterLinkActive, TranslateModule],
    host: {
        '[attr.data-module]': 'moduleId()',
    },
})
export class EfModuleSideComponent {
    private readonly active = inject(EfActiveModuleService);
    private readonly perms = inject(EfPermissionService);

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);

    readonly module = this.active.activeModule;
    readonly moduleId = this.active.activeModuleId;

    /** Until the selected entry has been placed once, placing it is the first paint. */
    private placed = false;
    private pending: ReturnType<typeof setTimeout> | undefined;

    readonly visibleSections = computed<EfNavSection[]>(() => {
        const m = this.module();
        if (!m) return [];

        return m.navSections
            .map(section => ({
                ...section,
                items: section.items.filter(item =>
                    this.perms.can(m.id, item.requiredAction ?? 'read') &&
                    (!item.screenCode || this.perms.canScreen(item.screenCode)),
                ),
            }))
            .filter(section => section.items.length > 0);
    });

    /*
     * Keep the current screen in view. A long list (Paramètres has about 30
     * entries) opened with the selected entry below the fold, so the panel did
     * not show where you were. It is placed on first paint without animation,
     * then follows each navigation, smoothly unless reduced motion is asked.
     * The list re-renders when the module or the permissions change, so that
     * re-places it too.
     */
    constructor() {
        effect(() => {
            this.visibleSections();
            this.placeActive();
        });
        this.router.events
            .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
            .subscribe(() => this.placeActive());
        // The shell folds the panel to width 0 rather than removing it (tablets
        // start folded), so nothing above fires on unfold. Watch the size and
        // place the entry the first time the panel has room for it.
        if (typeof ResizeObserver === 'function') {
            const ro = new ResizeObserver(() => {
                if (!this.placed) this.placeActive();
            });
            ro.observe(this.host.nativeElement);
            this.destroyRef.onDestroy(() => ro.disconnect());
        }
        this.destroyRef.onDestroy(() => clearTimeout(this.pending));
    }

    /* A macrotask, so it runs after the render and after RouterLinkActive has
       moved the `is-active` class (it does that in a microtask). */
    private placeActive(): void {
        clearTimeout(this.pending);
        this.pending = setTimeout(() => {
            const scroller = this.host.nativeElement.querySelector<HTMLElement>('.ef-module-side__scroll');
            const behavior = this.placed ? navScrollBehavior() : 'auto';
            if (scrollActiveIntoView(scroller, '.ef-module-side__item.is-active', behavior)) {
                this.placed = true;
            }
        });
    }

    trackSection(_: number, s: EfNavSection): string {
        return s.id;
    }

    trackItem(_: number, i: EfNavItem): string {
        return i.id;
    }
}
