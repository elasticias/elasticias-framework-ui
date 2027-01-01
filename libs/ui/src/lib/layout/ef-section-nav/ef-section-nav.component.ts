import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    afterNextRender,
    booleanAttribute,
    computed,
    contentChildren,
    effect,
    inject,
    input,
    output,
    untracked,
    viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { SCREEN_REF_DATA_SERVICE, ScreenReferenceDataService } from '@elasticias/screens';
import { EfStatusColor, EfStatusReferenceItem, resolveEfStatusColor } from '../../feedback/ef-status-chip/ef-status-chip.types';
import { EfSectionDirective } from './ef-section.directive';
import { EfScrollSpy, reducedMotion } from '../ef-scroll-spy/ef-scroll-spy';

/** How the nav renders: a sticky column beside the content (desktop) or a sticky chip bar above it. */
export type EfSectionNavMode = 'rail' | 'bar';

/** One nav item, as the template renders it. */
export interface EfSectionNavItem {
    id: string;
    domId: string;
    labelKey: string;
    icon: string;
    status: EfSectionNavStatus | null;
}

/** A section's one-line state: a translation key (with params) or an already translated text, and a tone. */
export interface EfSectionNavStatus {
    key?: string;
    params?: Record<string, unknown> | null;
    text?: string;
    color: EfStatusColor;
}

/**
 * Section navigation for long configuration screens, with scrollspy.
 *
 * Wrap the screen's sections and mark each one with `efSection`; the nav
 * lists them in document order. Clicking an item scrolls its section under
 * the sticky detail toolbar (smoothly, or instantly under
 * `prefers-reduced-motion`) and moves focus to it; scrolling highlights the
 * section being read.
 *
 * ```html
 * <ef-detail-toolbar …>…</ef-detail-toolbar>
 * <ef-section-nav ariaLabelKey="email_settings_sections" updateUrl>
 *   <div class="settings" [efServerErrors]="serverErrors()" [efReadOnly]="!canWrite()">
 *     <ef-card efSection="delivery" titleKey="email_settings_card_delivery"
 *              sectionStatusReference="email_modes" [sectionStatusCode]="savedMode()">…</ef-card>
 *     <ef-card efSection="sender" titleKey="email_settings_card_sender"
 *              [sectionStatusKey]="'email_settings_source_' + source()">…</ef-card>
 *     <ef-change-history efSection="history" sectionLabelKey="audit_history_title" … />
 *   </div>
 * </ef-section-nav>
 * ```
 *
 * Layout (from `EfViewportService`): desktop (≥1280px) puts the list in a
 * sticky column at the inline end of the content; tablet and phone put it in
 * a sticky, horizontally scrolling chip bar welded under the toolbar, the
 * active chip kept in view. The sections should read as one column: two
 * side by side share a scroll position and the highlight becomes arbitrary.
 *
 * Scroll container: the closest `.ef-app-main__content` (the shell's
 * scroller), else the nearest scrolling ancestor, else the viewport. The
 * offset is measured from the sticky element matching `stickySelector`
 * inside it (the detail toolbar by default), so a title never lands under it.
 * The scroll logic is `EfScrollSpy`, shared with `ef-page-outline`; this
 * component draws the column or the chip strip and the section states.
 */
@Component({
    selector: 'ef-section-nav',
    standalone: true,
    imports: [TranslateModule],
    templateUrl: './ef-section-nav.component.html',
    styleUrl: './ef-section-nav.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'ef-section-nav',
        '[class.ef-section-nav--rail]': "mode() === 'rail'",
        '[class.ef-section-nav--bar]': "mode() === 'bar'",
        '[class.ef-section-nav--phone]': 'viewport.isMobile()',
        '[style.--ef-section-nav-top.px]': 'stickyTop()',
    },
})
export class EfSectionNavComponent {
    protected readonly viewport = inject(EfViewportService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly document = inject(DOCUMENT);
    private readonly destroyRef = inject(DestroyRef);
    private readonly refData = inject<ScreenReferenceDataService | null>(SCREEN_REF_DATA_SERVICE, { optional: true });

    /** Translation key of the nav's accessible name (and its heading in the desktop column). */
    readonly ariaLabelKey = input<string>('section_nav_label');
    /** Keep the URL fragment on the active section (`#delivery`), so a link opens on it. */
    readonly updateUrl = input(false, { transform: booleanAttribute });
    /** Breathing room (px) between the sticky chrome and a section scrolled into place. */
    readonly offset = input(12);
    /** The sticky chrome a section must clear, looked up inside the scroll container. */
    readonly stickySelector = input('.detail-toolbar');

    /** Emits the id of the section that became active (by scroll or click). */
    readonly activeChange = output<string>();

    readonly sections = contentChildren(EfSectionDirective, { descendants: true });

    readonly mode = computed<EfSectionNavMode>(() => (this.viewport.isDesktop() ? 'rail' : 'bar'));

    readonly items = computed<EfSectionNavItem[]>(() =>
        this.sections().map((s) => ({
            id: s.id(),
            domId: s.domId(),
            labelKey: s.resolvedLabelKey(),
            icon: s.sectionIcon(),
            status: this.statusOf(s),
        })),
    );

    private readonly list = viewChild<ElementRef<HTMLElement>>('list');
    private readonly bar = viewChild<ElementRef<HTMLElement>>('nav');
    private readonly end = viewChild<ElementRef<HTMLElement>>('end');

    private readonly spy = new EfScrollSpy(this.host, this.document, {
        offset: () => this.offset(),
        stickySelector: () => this.stickySelector(),
        extraHead: () => (this.mode() === 'bar' ? (this.bar()?.nativeElement.offsetHeight ?? 0) : 0),
        updateUrl: () => this.updateUrl(),
        endElement: () => this.end()?.nativeElement,
        onActiveChange: (id) => this.activeChange.emit(id),
    });

    /** Id of the highlighted section. */
    readonly active = this.spy.active;

    /** CSS `top` (px) that pins the nav right under the sticky chrome. */
    protected readonly stickyTop = this.spy.stickyTop;

    constructor() {
        afterNextRender(() => this.spy.connect());

        // New or removed sections (an @if, a @for) are observed as they come.
        effect(() => {
            const list = this.sections();
            untracked(() => this.spy.setTargets(list.map((s) => ({ id: s.id(), element: s.element }))));
        });

        // On the chip bar, the active chip stays in view.
        effect(() => {
            const id = this.active();
            const mode = this.mode();
            if (id && mode === 'bar') untracked(() => this.revealChip(id));
        });

        this.destroyRef.onDestroy(() => this.spy.destroy());
    }

    /** Scrolls to a section and highlights it at once; the scrollspy waits until the scroll ends. */
    go(id: string): void {
        this.spy.go(id);
    }

    /** Re-reads which section is being read. Called by the observers. */
    recompute(): void {
        this.spy.recompute();
    }

    protected isActive(id: string): boolean {
        return this.active() === id;
    }

    /** Status tone as a colour: the status-chip foreground, so chips and nav tell one story. */
    protected colorVar(color: EfStatusColor): string {
        switch (color) {
            case 'neutral':
                return 'var(--text-mute)';
            case 'tenant':
                return 'var(--tenant-500)';
            case 'module':
                return 'var(--module, var(--ink-active))';
            default:
                return `var(--st-${color}-fg)`;
        }
    }

    /** Keeps the active chip inside the strip, by scrolling the strip only (never the page). */
    private revealChip(id: string): void {
        const strip = this.list()?.nativeElement;
        const chip = Array.from(strip?.querySelectorAll<HTMLElement>('[data-section]') ?? []).find((c) => c.dataset['section'] === id);
        if (!strip || !chip || typeof strip.scrollBy !== 'function') return;
        const s = strip.getBoundingClientRect();
        const c = chip.getBoundingClientRect();
        const pad = 16;
        const behavior: ScrollBehavior = reducedMotion(this.document) ? 'auto' : 'smooth';
        // Rect deltas are direction-agnostic, so this holds in RTL whatever scrollLeft's sign.
        if (c.left < s.left + pad) strip.scrollBy({ left: c.left - s.left - pad, behavior });
        else if (c.right > s.right - pad) strip.scrollBy({ left: c.right - s.right + pad, behavior });
    }

    private statusOf(s: EfSectionDirective): EfSectionNavStatus | null {
        const forced = resolveEfStatusColor(s.sectionStatusColor() ?? '');
        const reference = s.sectionStatusReference();
        const code = s.sectionStatusCode();
        if (reference && code) {
            const entry = this.refData
                ?.getReference(reference)()
                .find((item: EfStatusReferenceItem) => item?.code === code);
            return {
                key: entry?.labelKey || undefined,
                text: entry?.label || (entry?.labelKey ? undefined : code),
                color: forced ?? resolveEfStatusColor(entry?.metadata?.color) ?? resolveEfStatusColor(code) ?? 'neutral',
            };
        }
        const key = s.sectionStatusKey();
        if (key) return { key, params: s.sectionStatusParams(), color: forced ?? 'neutral' };
        return null;
    }
}
