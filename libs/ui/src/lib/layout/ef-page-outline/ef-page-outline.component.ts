import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    Injector,
    afterEveryRender,
    afterNextRender,
    booleanAttribute,
    computed,
    contentChildren,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { EfBottomSheetComponent } from '../ef-bottom-sheet/ef-bottom-sheet.component';
import { EfScrollSpy, EfScrollSpyTarget } from '../ef-scroll-spy/ef-scroll-spy';
import { EfOutlineSectionDirective } from './ef-outline-section.directive';

/** One outline entry, when the screen builds the list itself (`[items]`). */
export interface EfOutlineItem {
    id: string;
    /** Already translated text; wins over `labelKey`. */
    label?: string;
    labelKey?: string;
    level?: 1 | 2;
}

/** How the outline renders: a sticky column beside the content (desktop) or a sticky bar plus a sheet. */
export type EfPageOutlineMode = 'rail' | 'bar';

interface EfOutlineEntry {
    id: string;
    domId: string;
    label: string | null;
    labelKey: string;
    level: 1 | 2;
}

/**
 * The "Dans cette page" outline of a long page: a pale card listing its
 * sections, the one being read marked by a bar, with optional ticks for
 * sections done and an optional progress header (a label, the count and
 * a `progressbar` the label names). Same scrollspy engine as
 * `ef-section-nav` (`EfScrollSpy`); this is its outline face.
 *
 * ```html
 * <ef-page-outline [completed]="doneIds()" [progress]="{ done: 3, total: 8 }" updateUrl>
 *   <article efOutlineSection="summary" outlineLabelKey="guide_summary">…</article>
 *   <article efOutlineSection="step-1" [outlineLabel]="step.title">…</article>
 * </ef-page-outline>
 * ```
 *
 * Or give `[items]` when the list comes from data; each item then follows
 * the element whose id is `ef-outline-<item.id>`.
 *
 * Layout (from `EfViewportService`): desktop (≥1280px) puts the card in a
 * sticky 240 to 264px column at the inline end; tablet and phone show a
 * sticky bar under the toolbar (the section being read, and the progress)
 * that opens the list in an `ef-bottom-sheet` with 48px rows.
 */
@Component({
    selector: 'ef-page-outline',
    standalone: true,
    imports: [TranslateModule, NgTemplateOutlet, EfBottomSheetComponent],
    templateUrl: './ef-page-outline.component.html',
    styleUrl: './ef-page-outline.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'ef-page-outline',
        '[class.ef-page-outline--rail]': "mode() === 'rail'",
        '[class.ef-page-outline--bar]': "mode() === 'bar'",
        '[class.ef-page-outline--phone]': 'viewport.isMobile()',
        '[class.ef-page-outline--compact]': 'compact()',
        '[style.--ef-page-outline-top.px]': 'spy.stickyTop()',
    },
})
export class EfPageOutlineComponent {
    private static nextId = 0;

    protected readonly viewport = inject(EfViewportService);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly document = inject(DOCUMENT);
    private readonly injector = inject(Injector);

    /** Translation key of the title and of the nav's accessible name. */
    readonly titleKey = input<string>('page_outline_title');
    /** The sections, when the screen builds the list itself; else the `efOutlineSection` children. */
    readonly items = input<readonly EfOutlineItem[] | null>(null);
    /** Ids of the sections done; null shows no ticks. */
    readonly completed = input<ReadonlySet<string> | null>(null);
    /** Shows the progress header ("Votre progression", "3 sur 8"); null shows none. */
    readonly progress = input<{ done: number; total: number } | null>(null);
    /** Translation key of the visible label above the progress count, which also names the progress bar. */
    readonly progressLabelKey = input<string>('page_outline_progress_label');
    /** 26px rows, for dense detail screens. */
    readonly compact = input(false, { transform: booleanAttribute });
    /** Keep the URL fragment on the active section (`#rules`), so a link opens on it. */
    readonly updateUrl = input(false, { transform: booleanAttribute });
    /** The sticky chrome a section must clear, looked up inside the scroll container. */
    readonly stickySelector = input('.detail-toolbar');
    /** Breathing room (px) between the sticky chrome and a section scrolled into place. */
    readonly offset = input(12);

    /** Emits the id of the section that became active (by scroll or pick). */
    readonly activeChange = output<string>();

    readonly sections = contentChildren(EfOutlineSectionDirective, { descendants: true });

    readonly mode = computed<EfPageOutlineMode>(() => (this.viewport.isDesktop() ? 'rail' : 'bar'));

    readonly entries = computed<EfOutlineEntry[]>(() => {
        const items = this.items();
        if (items) {
            return items.map((i) => ({
                id: i.id,
                domId: `ef-outline-${i.id}`,
                label: i.label || null,
                labelKey: i.labelKey || i.id,
                level: i.level === 2 ? 2 : 1,
            }));
        }
        return this.sections().map((s) => ({
            id: s.id(),
            domId: s.domId(),
            label: s.outlineLabel() || null,
            labelKey: s.resolvedLabelKey(),
            level: s.outlineLevel(),
        }));
    });

    /** The entry being read, or the first one before any scroll. */
    protected readonly current = computed(() => {
        const list = this.entries();
        const id = this.spy.active();
        return list.find((e) => e.id === id) ?? list[0] ?? null;
    });

    protected readonly percent = computed(() => {
        const p = this.progress();
        if (!p || !p.total) return 0;
        return Math.min(100, Math.max(0, (p.done / p.total) * 100));
    });

    /** Id of the progress label, unique per outline (the sheet's copy adds `-sheet`). */
    protected readonly progressLabelId = `ef-page-outline-progress-${EfPageOutlineComponent.nextId++}`;

    protected readonly sheetOpen = signal(false);

    private readonly barButton = viewChild<ElementRef<HTMLElement>>('bar');
    private readonly sheetPanel = viewChild<ElementRef<HTMLElement>>('sheetPanel');
    private readonly end = viewChild<ElementRef<HTMLElement>>('end');

    protected readonly spy = new EfScrollSpy(this.host, this.document, {
        offset: () => this.offset(),
        stickySelector: () => this.stickySelector(),
        extraHead: () => (this.mode() === 'bar' ? (this.barButton()?.nativeElement.offsetHeight ?? 0) : 0),
        updateUrl: () => this.updateUrl(),
        endElement: () => this.end()?.nativeElement,
        onActiveChange: (id) => this.activeChange.emit(id),
    });

    /** Id of the section being read. */
    readonly active = this.spy.active;

    private targets: readonly EfScrollSpyTarget[] = [];

    constructor() {
        afterNextRender(() => this.spy.connect());

        // Sections from the content or found by id: re-read after each render,
        // handed to the spy only when the set changes (an @if, a @for, data).
        afterEveryRender({ read: () => this.syncTargets() });

        inject(DestroyRef).onDestroy(() => this.spy.destroy());
    }

    /** Scrolls to a section and highlights it at once; the scrollspy waits until the scroll ends. */
    go(id: string): void {
        this.spy.go(id);
    }

    protected isActive(id: string): boolean {
        return this.spy.active() === id;
    }

    protected isDone(id: string): boolean {
        return this.completed()?.has(id) ?? false;
    }

    protected pick(event: Event, id: string): void {
        event.preventDefault();
        if (this.sheetOpen()) this.sheetOpen.set(false);
        this.go(id);
    }

    protected openSheet(): void {
        this.sheetOpen.set(true);
        // Focus moves into the sheet, on the item being read.
        afterNextRender(
            () => {
                const panel = this.sheetPanel()?.nativeElement;
                const target = panel?.querySelector<HTMLElement>('a[aria-current]') ?? panel?.querySelector<HTMLElement>('a');
                target?.focus();
            },
            { injector: this.injector },
        );
    }

    /** Escape or the backdrop closed the sheet: focus goes back to the bar. */
    protected onSheetChange(open: boolean): void {
        this.sheetOpen.set(open);
        if (!open) this.barButton()?.nativeElement.focus();
    }

    private syncTargets(): void {
        const isItems = !!this.items();
        const directives = this.sections();
        const next: EfScrollSpyTarget[] = [];
        for (const e of this.entries()) {
            const element = isItems
                ? this.document.getElementById(e.domId)
                : (directives.find((d) => d.id() === e.id)?.element ?? null);
            if (element) next.push({ id: e.id, element });
        }
        const same = next.length === this.targets.length && next.every((t, i) => t.id === this.targets[i].id && t.element === this.targets[i].element);
        if (same) return;
        this.targets = next;
        this.spy.setTargets(next);
    }
}
