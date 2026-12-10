import {
    AfterContentInit,
    ChangeDetectionStrategy,
    Component,
    ContentChildren,
    HostListener,
    QueryList,
    TemplateRef,
    booleanAttribute,
    computed,
    inject,
    LOCALE_ID,
    input,
    output,
    signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import {
    SCREEN_REF_DATA_SERVICE,
    ScreenContext,
    ScreenReferenceDataService,
} from '@elasticias/screens';
import { Permissions } from '@elasticias/types';
import { EF_BUSINESS_TIME_ZONE, EF_PREFERENCE_STORE, EfViewportService, formatBusinessInstant, efTablePrefsKey, formatShortcut } from '@elasticias/core';
import {
    EF_DATA_CARD_MOBILE_LAYOUT,
    EfDataCardMobileLayout,
} from './ef-data-card.mobile';
import { EfPagerComponent } from '../ef-pager/ef-pager.component';
import { EfStatusChipComponent } from '../../feedback/ef-status-chip/ef-status-chip.component';
import { EfSkeletonComponent } from '../../feedback/ef-skeleton/ef-skeleton.component';
import { EfRowActionsComponent } from '../ef-row-actions/ef-row-actions.component';
import { EfRowAction } from '../ef-row-actions/ef-row-actions.types';
import { EfOverflowTooltipDirective } from './ef-overflow-tooltip.directive';
import { EfTooltipDirective } from '../../overlays/ef-tooltip.directive';
import {
    EfColumnHeaderTemplateDirective,
    EfColumnTemplateDirective,
} from './ef-column-template.directive';
import {
    EfDataCardColumn,
    EfDataCardExportRequest,
    EfDataCardSort,
    EfDataCardSortDirection,
} from './ef-data-card.types';

/** Action identifier emitted by `ef-data-card`'s auto row-actions cell. */
export type EfDataCardRowAction = 'view' | 'edit' | 'duplicate' | 'delete';

/** What `[rowActionState]` answers for one action on one row: `'hidden'`
 *  leaves it out of the menu, `'disabled'` (or `{ state: 'disabled', reasonKey }`, which also says why, announced
 *  and shown under the item) shows it greyed and inert, and
 *  `null` / `undefined` leaves it as it is. */
export type EfDataCardRowActionState =
    | 'hidden'
    | 'disabled'
    | { state: 'disabled'; reasonKey?: string }
    | null
    | undefined;

/** Row height presets offered by the Density control. */
export type EfTableDensity = 'compact' | 'default' | 'comfortable';

/**
 * Comptoir data card — column-driven `.tbl-wrap` with header (count
 * info + actions) and integrated pager.
 *
 * Two consumer surfaces:
 * 1. **Columns + rows + templates** (preferred): declare columns in
 *    TS as `EfDataCardColumn[]`, project body / header templates via
 *    `*efColumnTemplate` / `*efColumnHeaderTemplate` for cells that
 *    need rich HTML. Built-in cell renderers handle text / number /
 *    money / date / datetime / boolean / mono / chip / reference.
 * 2. **`tbl-head-info` / `tbl-head-actions` slots**: still projected
 *    so the consumer can render the count text + density / columns /
 *    view-toggle buttons next to the table header.
 * 3. **`[loading]` is not optional.** Bind the screen's own loading
 *    signal: without it the card can't tell "still fetching" from
 *    "nothing to fetch" and greets a waiting user with the empty
 *    state. While loading with no rows yet it shimmers `ef-skeleton`
 *    rows (table and mobile list alike) and flags `aria-busy`.
 * 4. **Bind `(retry)` wherever you bind `[errorMsg]`.** An empty result
 *    set that came from a failed request renders the error state, not
 *    the empty one, and its "try again" button is the way out. The card
 *    doesn't know the query, so the screen re-runs it.
 *
 * ```html
 * <ef-data-card
 *   [columns]="cols"
 *   [rows]="orders()"
 *   [pageNumber]="criteria().pagination.pageNumber"
 *   [pageSize]="criteria().pagination.pageSize"
 *   [totalCount]="totalCount()"
 *   [loading]="loading()"
 *   [sort]="currentSort()"
 *   (pageChange)="setPage($event)"
 *   (sortChange)="setSort($event.field, $event.direction)"
 *   trackByField="id"
 * >
 *   <span tbl-head-info>…count…</span>
 *
 *   <ng-template efColumnTemplate="status" let-row>
 *     <span class="chip" [class]="'chip chip-' + row.status">…</span>
 *   </ng-template>
 * </ef-data-card>
 * ```
 */
@Component({
    selector: 'ef-data-card',
    standalone: true,
    imports: [
        CommonModule,
        TranslateModule,
        EfPagerComponent,
        EfStatusChipComponent,
        EfSkeletonComponent,
        EfRowActionsComponent,
        EfOverflowTooltipDirective,
        EfTooltipDirective,
    ],
    templateUrl: './ef-data-card.component.html',
    styleUrl: './ef-data-card.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EfDataCardComponent<TRow = any> implements AfterContentInit {
    /* ── Mobile presentation ─────────────────────────────────────
         Under 768px a table stops being readable: six columns on a
         390px screen either overflow or squeeze to nothing. The rows
         become a list instead, driven by the same column config —
         each column declares (or is given) a role. */

    private readonly viewport = inject(EfViewportService);
    private readonly prefs = inject(EF_PREFERENCE_STORE);
    private readonly configuredMobileLayout = inject(EF_DATA_CARD_MOBILE_LAYOUT, { optional: true });

    readonly isMobile = this.viewport.isMobile;

    /** Per-screen override of the app-wide default. */
    readonly mobileLayout = input<EfDataCardMobileLayout | null>(null);

    protected readonly effectiveMobileLayout = computed<EfDataCardMobileLayout>(
        () => this.mobileLayout() ?? this.configuredMobileLayout ?? 'row',
    );

    /** Rows currently showing their detail, keyed the same way as trackByRow. */
    private readonly expandedRows = signal<ReadonlySet<unknown>>(new Set());

    protected isExpanded(row: unknown, index: number): boolean {
        return this.expandedRows().has(this.rowKey(row, index));
    }

    /**
     * The row head is the expander, but the actions menu lives inside it.
     * Filtering here rather than stopping propagation on a wrapper keeps the
     * wrapper a plain span — a click handler on one would need a keyboard
     * equivalent and a tabindex to be usable, which a decorative box should
     * not have.
     */
    protected onRowHeadActivate(row: TRow, index: number, event: Event): void {
        const target = event.target as HTMLElement | null;
        if (target?.closest('.mrow__actions, .mrow__disclosure')) return;
        if (this.rowNavigable() && this.isRowDisabled(row)) {
            event.preventDefault();
            return;
        }

        // A phone has no double-click, so before this the head could only ever
        // expand: the record itself was reachable only through the row-actions
        // menu. Where the screen wires navigation, the head now opens the row
        // and the chevron beside it owns expansion — the chevron was already
        // drawn, just decorative. Where it does not, the head keeps expanding.
        if (this.rowNavigable()) {
            event.preventDefault();
            this.rowDoubleClick.emit(row);
            return;
        }
        if (!this.canExpand()) return;
        this.toggleExpanded(row, index);
    }

    /** The chevron owns expansion once the head is busy navigating. */
    protected onDisclosureToggle(row: unknown, index: number, event: Event): void {
        event.stopPropagation();
        this.toggleExpanded(row, index);
    }

    protected toggleExpanded(row: unknown, index: number): void {
        const key = this.rowKey(row, index);
        const next = new Set(this.expandedRows());
        if (!next.delete(key)) next.add(key);
        this.expandedRows.set(next);
    }

    private rowKey(row: unknown, index: number): unknown {
        const id = (row as Record<string, unknown> | null)?.['id'];
        return id ?? index;
    }

    /**
     * Columns that carry data on mobile, in role order. Structural columns
     * (select, actions) are handled by the row chrome, not as fields.
     */
    private readonly mobileColumns = computed(() =>
        this.effectiveColumns().filter(c => c.id !== 'select' && c.id !== 'actions'),
    );

    /**
     * The role a column plays on mobile. An explicit `mobile` wins; otherwise
     * it is derived so every existing screen gets a sensible list without
     * touching its column definitions: the first text-ish column is what you
     * scan for, a status chip is a badge, money and dates sit on the muted
     * line, and the rest waits behind the expander.
     */
    protected roleOf(col: { id: string; mobile?: string; type?: string }): string {
        if (col.mobile) return col.mobile;
        if (col.type === 'status' || col.type === 'chip') return 'status';
        if (col.id === this.derivedPrimaryId()) return 'primary';
        if (col.type === 'money' || col.type === 'date' || col.type === 'datetime') return 'secondary';
        return 'detail';
    }

    private readonly derivedPrimaryId = computed(() => {
        const cols = this.mobileColumns();
        // Screens already mark the row's identity column `cellClass: 'strong'`
        // so it reads as the row's title in the table — that is a better
        // signal than position. Products, for one, leads with an external
        // reference that is usually blank; its title is second.
        const strong = cols.find(c => (c.cellClass ?? '').split(/\s+/).includes('strong'));
        if (strong) return strong.id;
        const textish = cols.find(c => !c.type || c.type === 'text' || c.type === 'mono');
        return (textish ?? cols[0])?.id ?? '';
    });

    protected readonly primaryColumn = computed(() =>
        this.mobileColumns().find(c => this.roleOf(c) === 'primary'),
    );

    protected readonly statusColumn = computed(() =>
        this.mobileColumns().find(c => this.roleOf(c) === 'status'),
    );

    protected readonly secondaryColumns = computed(() =>
        this.mobileColumns().filter(c => this.roleOf(c) === 'secondary'),
    );

    /**
     * Fields shown once a row opens. The primary column is excluded: the
     * header already carries it, and repeating it is the first thing you
     * notice. Status is excluded for the same reason.
     */
    protected readonly detailColumns = computed(() =>
        this.mobileColumns().filter(c => {
            const role = this.roleOf(c);
            return role === 'detail' || role === 'secondary';
        }),
    );

    /** How many fields a card shows before "view more". */
    private static readonly CARD_PREVIEW_FIELDS = 4;

    /** Fields a collapsed card shows. A row shows none until it opens. */
    protected readonly cardPreviewColumns = computed(() =>
        this.detailColumns().slice(0, EfDataCardComponent.CARD_PREVIEW_FIELDS),
    );

    protected readonly hasDetail = computed(() => this.detailColumns().length > 0);

    /** Whether the screen wired an open-the-record action to this table. */
    protected readonly rowNavigable = computed(() => this.rowDoubleClickable());

    /** Only worth a toggle when opening actually reveals something. */
    protected readonly hasMoreThanPreview = computed(
        () => this.detailColumns().length > EfDataCardComponent.CARD_PREVIEW_FIELDS,
    );

    /**
     * Whether opening a row shows anything it does not already show. A row
     * shows no detail collapsed, so any detail is worth it; a card already
     * shows its preview, so only fields past it are.
     */
    protected readonly canExpand = computed(() =>
        this.effectiveMobileLayout() === 'card' ? this.hasMoreThanPreview() : this.hasDetail(),
    );

    /**
     * The head is a control when it either opens the row or expands it. A
     * card whose every field is already on show is neither, and announcing it
     * as an expander would promise a screen reader something that never comes.
     */
    protected readonly headIsControl = computed(() => this.rowNavigable() || this.canExpand());

    /** Fields visible for a row right now, given layout and open state. */
    protected visibleDetail(row: unknown, index: number): ReadonlyArray<{ id: string }> {
        const open = this.isExpanded(row, index);
        if (this.effectiveMobileLayout() === 'card') {
            return open ? this.detailColumns() : this.cardPreviewColumns();
        }
        return open ? this.detailColumns() : [];
    }

    private readonly refDataService = inject<ScreenReferenceDataService | null>(
        SCREEN_REF_DATA_SERVICE,
        { optional: true },
    );

    /* ── Data inputs ────────────────────────────────────────────── */

    readonly columns = input<ReadonlyArray<EfDataCardColumn>>([]);
    readonly rows = input<ReadonlyArray<TRow>>([]);

    /** Field path on each row used as the trackBy key. */
    readonly trackByField = input<string>('id');

    /* ── Pagination ─────────────────────────────────────────────── */

    readonly pageNumber = input<number>(1);
    readonly pageSize = input<number>(25);
    readonly totalCount = input<number>(0);
    readonly pageSizeOptions = input<ReadonlyArray<number>>([10, 25, 50, 100]);
    readonly hidePager = input(false, { transform: booleanAttribute });

    /* ── Sorting ────────────────────────────────────────────────── */

    /** Currently active sort. Header click toggles asc / desc. */
    readonly sort = input<EfDataCardSort | undefined>(undefined);

    /* ── State ──────────────────────────────────────────────────── */

    /**
     * First load and every refresh. While true with no rows yet, the body
     * shimmers `ef-skeleton` placeholders instead of the empty state — a
     * list that is still loading must never say "nothing here yet". A
     * refresh that already has rows (paging, sorting, filtering) keeps
     * them on screen rather than blanking the table; either way the row
     * container is flagged `aria-busy`, as `ef-card` does.
     */
    readonly loading = input(false, { transform: booleanAttribute });
    /**
     * Empty string = no error. Non-empty triggers the error chip in
     * `tbl-head` and, when the request came back with nothing, the error
     * state in the body.
     *
     * It is the *trigger*, not the copy: screens set it from
     * `err?.message`, which is whatever the HTTP layer threw. Neither the
     * chip nor the body state prints it — both word themselves from
     * translated keys, so a failed list never shows an operator a status
     * line or an exception string. The raw value is kept on the chip's
     * `data-error` attribute, which devtools can read and no reader can
     * see.
     */
    readonly errorMsg = input<string>('');
    readonly loadingKey = input<string>('common_loading_msg');

    /**
     * Placeholder rows drawn while the first load is in flight. The page
     * size is what the operator is about to get, so it sets the height —
     * clamped so a 100-per-page list doesn't shimmer a full screen of
     * bars, and a 5-per-page one still reads as a list.
     */
    readonly skeletonLines = computed(() => {
        const count = Math.min(Math.max(this.pageSize() || 0, 3), 10);
        return Array.from({ length: count }, (_, i) => i);
    });

    /** First load: nothing to show yet, so the rows are placeholders. */
    readonly showSkeleton = computed(() => this.loading() && this.rows().length === 0);

    /**
     * The request failed and brought nothing back. Without this the body
     * falls through to the empty state and tells the operator, calmly and
     * in the product's own voice, that they have no clients — a false
     * statement about their data that they may go on to act on.
     *
     * Third in the chain, after the skeleton and before the empty state:
     * a retry that is already in flight shows progress, not the error it
     * is busy clearing. Rows already on screen stay there and keep the
     * head chip as the failure signal, the way a failed refresh should.
     */
    readonly showError = computed(
        () => !this.loading() && !!this.errorMsg() && this.rows().length === 0,
    );

    /* ── Row interactions ──────────────────────────────────────── */

    /**
     * When `true`, double-clicking anywhere on a `<tr>` emits the row
     * via `rowDoubleClick` and the body rows render with
     * `cursor: pointer`. Consumers typically wire the output to
     * `navigateToDetails(row.id)` from {@link AbstractSearchScreenV2}.
     *
     * Double-clicks that originate inside an interactive child
     * (checkbox, button, link, form control) are ignored — those keep
     * their native behaviour (toggle selection, run an action, …).
     */
    readonly rowDoubleClickable = input(false, { transform: booleanAttribute });

    /**
     * Turns an activatable row into a toggle button (APG button pattern):
     * the row, already `role="button"` under `[rowDoubleClickable]`, gets
     * `aria-pressed` from this function, on the desktop `<tr>` and on the
     * phone row head alike. Enter and Space both activate. For a
     * multi-select picker whose rows are the selection.
     *
     * `aria-pressed` rather than `aria-selected`: selection belongs to a
     * grid or listbox, which own arrow-key focus management this table does
     * not have, and `aria-selected` is not allowed on a button. Unset, no
     * attribute is written.
     */
    readonly rowPressed = input<((row: TRow) => boolean) | null>(null);

    /**
     * A row that is shown but cannot be activated (a product already in the
     * collection): `.is-disabled` dims it, `aria-disabled` says so, and
     * click, Enter and Space are ignored. It stays focusable, so a screen
     * reader user can still find it and hear why nothing happens.
     */
    readonly rowDisabled = input<((row: TRow) => boolean) | null>(null);

    protected pressedAttr(row: TRow): 'true' | 'false' | null {
        const fn = this.rowPressed();
        if (!fn || !this.rowDoubleClickable()) return null;
        return fn(row) ? 'true' : 'false';
    }

    protected isRowDisabled(row: TRow): boolean {
        return !!this.rowDisabled()?.(row);
    }

    /* ── Auto row-actions cell ─────────────────────────────────────
       When `[hasActionsColumn]` is set, ef-data-card appends a 48px
       `actions` column at the right edge with a built-in
       `<ef-row-actions>` per row. The standard four CRUD actions are
       wired via the show* flags; emitted commands flip back through
       `(rowAction)`. Permission filtering happens through the bound
       `[rowActionsContext]` (a ScreenContext).

       Consumers that want a custom actions cell can keep declaring
       their own `'actions'` column + projected template — the
       built-in cell only auto-appears when this flag is on AND no
       column with id 'actions' is already declared. */

    readonly hasActionsColumn = input(false, { transform: booleanAttribute });
    readonly rowActionsContext = input<ScreenContext | undefined>(undefined);

    readonly showViewAction = input(true, { transform: booleanAttribute });
    readonly showEditAction = input(true, { transform: booleanAttribute });
    readonly showDuplicateAction = input(true, { transform: booleanAttribute });
    readonly showDeleteAction = input(true, { transform: booleanAttribute });

    /**
     * Per-row visibility of the built-in row actions, e.g. no Delete on a
     * row that is not a draft:
     *
     * ```ts
     * rowActionState = (action, row) =>
     *   action === 'delete' && row.status !== 'draft' ? 'hidden' : null;
     * ```
     *
     * Applied on top of the `show*Action` flags and the permission filter,
     * on desktop rows and phone cards alike. A row whose actions are all
     * hidden gets a disabled trigger. Unset, every row keeps every action.
     */
    readonly rowActionState = input<((action: EfDataCardRowAction, row: TRow) => EfDataCardRowActionState) | null>(null);

    /* ── Table tools (density / column picker) ──────────────────── */

    /** Render the Density control in the head row. */
    readonly showDensityControl = input(false, { transform: booleanAttribute });

    /** Render the Columns picker in the head row. */
    readonly showColumnPicker = input(false, { transform: booleanAttribute });

    /**
     * Render the Export control beside Density and Columns. It sits here
     * rather than in the page toolbar because it acts on the result set,
     * the way density and the column picker do -- the toolbar is for
     * page-level actions like creating a record.
     */
    readonly showExportControl = input(false, { transform: booleanAttribute });

    /**
     * True while the host is assembling the file. A full export pages the
     * server and can run for seconds, so the control has to say it is
     * working rather than look idle and ignore further clicks.
     */
    readonly exporting = input(false, { transform: booleanAttribute });

    /**
     * Screen context used to gate Export. Falls back to
     * `rowActionsContext`, which every list screen already supplies, so
     * moving Export out of `ef-search-toolbar` does not quietly drop the
     * permission check that lived there.
     */
    readonly screenContext = input<ScreenContext | undefined>(undefined);

    /**
     * Mirrors `ef-search-toolbar`'s rule exactly: hidden unless asked for,
     * and with a context present it obeys `hasExportPermission`. No
     * context means no permission model is in play, so it renders.
     */
    readonly canExport = computed(() => {
        if (!this.showExportControl()) return false;
        const ctx = this.screenContext() ?? this.rowActionsContext();
        return ctx ? ctx.hasExportPermission : true;
    });

    /**
     * The active free-text query, used only to word the empty state. When
     * this is set, zero rows means "nothing matched what you typed" and the
     * user is offered a way back; when it is empty, zero rows means the
     * collection itself is empty, which is a different message.
     */
    readonly searchTerm = input<string>('');

    /**
     * Stable key used to remember density and hidden columns for this
     * table, through `EF_PREFERENCE_STORE`. They are read defensively: a
     * store that throws or holds nothing falls back to the defaults
     * (`defaultDensity`, and each column's `defaultHidden`).
     */
    readonly tableKey = input<string>('');

    /* ── Outputs ────────────────────────────────────────────────── */

    readonly pageChange = output<number>();
    readonly pageSizeChange = output<number>();
    readonly sortChange = output<EfDataCardSort>();
    readonly rowDoubleClick = output<TRow>();

    /** Emitted by the auto row-actions cell — `{ action, row }`. */
    readonly rowAction = output<{ action: EfDataCardRowAction; row: TRow }>();

    /**
     * Export the current result set. The card holds the columns but not the
     * query, so the host screen fetches the rows and writes the file.
     */
    readonly exportRequest = output<EfDataCardExportRequest>();

    /** Raised by the empty state's "clear search" action. */
    readonly clearSearch = output<void>();

    /**
     * Raised by the error state's "try again" button. The card knows the
     * request failed but not what the request was, so the screen re-runs
     * it — typically `(retry)="search()"` on a list screen. Unbound, the
     * button is a dead control, so bind it wherever `[errorMsg]` is bound.
     */
    readonly retry = output<void>();

    /* ── Content children ──────────────────────────────────────── */

    @ContentChildren(EfColumnTemplateDirective)
    private readonly bodyTemplates!: QueryList<EfColumnTemplateDirective>;

    @ContentChildren(EfColumnHeaderTemplateDirective)
    private readonly headerTemplates!: QueryList<EfColumnHeaderTemplateDirective>;

    private readonly bodyTemplateMap = signal<Map<string, TemplateRef<unknown>>>(new Map());
    private readonly headerTemplateMap = signal<Map<string, TemplateRef<unknown>>>(new Map());

    ngAfterContentInit(): void {
        // Seed from the input first so a saved preference below still wins.
        this.density.set(this.defaultDensity());
        this.loadPreferences();
        this.bodyTemplateMap.set(toMap(this.bodyTemplates));
        this.headerTemplateMap.set(toMap(this.headerTemplates));
        this.bodyTemplates.changes.subscribe(() =>
            this.bodyTemplateMap.set(toMap(this.bodyTemplates)),
        );
        this.headerTemplates.changes.subscribe(() =>
            this.headerTemplateMap.set(toMap(this.headerTemplates)),
        );
    }

    /* ── Computed views ─────────────────────────────────────────── */

    /** Columns enriched with effective alignment / sortField defaults
     *  + the auto `'actions'` column when `[hasActionsColumn]` is on
     *  and the consumer hasn't declared one already. */
    readonly effectiveColumns = computed<ReadonlyArray<EfDataCardColumn>>(() => {
        const hidden = this.hiddenColumnIds();
        const declared = this.columns()
            .filter(col => !hidden.includes(col.id))
            .map(col => ({
                ...col,
                type: col.type ?? 'text',
                align:
                    col.align ??
                    (col.type === 'number' || col.type === 'money' ? 'end' : 'start'),
                sortField: col.sortField ?? col.field ?? col.id,
            }));

        if (!this.hasActionsColumn()) return declared;
        if (declared.some(c => c.id === 'actions')) return declared;
        return [...declared, { id: 'actions', width: '48px' } as EfDataCardColumn];
    });

    /** Items array for the auto row-actions cell. Rebuilt per call so
     *  the ef-row-actions component receives a fresh closure per row.
     *  Visibility is filtered later by ef-row-actions against
     *  `rowActionsContext` (ScreenContext.isGranted).
     *
     *  `kbd` is rendered through `formatShortcut()`, not a literal glyph:
     *  `ef-row-actions` binds these same keys for real while the row's
     *  menu is open, and a hardcoded `'⌘D'` would lie to a Windows user. */
    defaultRowActions(row: TRow): ReadonlyArray<EfRowAction> {
        const items: EfRowAction[] = [];
        const state = this.rowActionState();
        const stateOf = (action: EfDataCardRowAction) => state?.(action, row);
        const isDisabled = (action: EfDataCardRowAction) => {
            const st = stateOf(action);
            return st === 'disabled' || (typeof st === 'object' && st?.state === 'disabled');
        };
        const reasonOf = (action: EfDataCardRowAction) => {
            const st = stateOf(action);
            return typeof st === 'object' && st?.state === 'disabled' ? st.reasonKey : undefined;
        };
        const emit = (action: EfDataCardRowAction) => () => {
            if (isDisabled(action)) return;
            this.rowAction.emit({ action, row });
        };

        if (this.showViewAction() && stateOf('view') !== 'hidden') {
            items.push({
                id: 'view',
                labelKey: 'common_view',
                icon: 'pi pi-eye',
                kbd: formatShortcut('enter'),
                permission: Permissions.Read,
                disabled: isDisabled('view'),
                reasonKey: reasonOf('view'),
                command: emit('view'),
            });
        }
        if (this.showEditAction() && stateOf('edit') !== 'hidden') {
            items.push({
                id: 'edit',
                labelKey: 'common_edit',
                icon: 'pi pi-pencil',
                kbd: formatShortcut('e'),
                permission: Permissions.Edit,
                disabled: isDisabled('edit'),
                reasonKey: reasonOf('edit'),
                command: emit('edit'),
            });
        }
        if (this.showDuplicateAction() && stateOf('duplicate') !== 'hidden') {
            items.push({
                id: 'duplicate',
                labelKey: 'common_duplicate',
                icon: 'pi pi-copy',
                kbd: formatShortcut('mod+d'),
                // Saved through create: without Create the row would open
                // a duplicate form the user cannot save. Hiding the item
                // also disarms mod+d, which only runs visible items.
                permission: [Permissions.Duplicate, Permissions.Create],
                disabled: isDisabled('duplicate'),
                reasonKey: reasonOf('duplicate'),
                command: emit('duplicate'),
            });
        }
        if (this.showDeleteAction() && stateOf('delete') !== 'hidden') {
            if (items.length > 0) items.push({ separator: true });
            items.push({
                id: 'delete',
                labelKey: 'common_delete',
                icon: 'pi pi-trash',
                kbd: '⌫',
                severity: 'danger',
                permission: Permissions.Delete,
                disabled: isDisabled('delete'),
                reasonKey: reasonOf('delete'),
                command: emit('delete'),
            });
        }

        return items;
    }

    /* ── Cell helpers (used in template) ───────────────────────── */

    bodyTemplate(columnId: string): TemplateRef<unknown> | undefined {
        return this.bodyTemplateMap().get(columnId);
    }

    headerTemplate(columnId: string): TemplateRef<unknown> | undefined {
        return this.headerTemplateMap().get(columnId);
    }

    /** Pluck `column.field` (or `column.id`) from a row, dotted-path safe. */
    cellValue(row: TRow, col: EfDataCardColumn): unknown {
        const path = col.field ?? col.id;
        if (!path) return undefined;
        return path.split('.').reduce<any>((obj, key) => (obj == null ? obj : obj[key]), row);
    }

    /**
     * Whether a cell has anything to show. The mobile secondary line joins its
     * parts with a "·" drawn before every part but the first, so an empty part
     * left a dangling separator; skipping it keeps separators between present
     * values only. A column with a custom body template is always present (the
     * template decides what to render); a boolean always renders a glyph.
     */
    hasCellContent(row: TRow, col: EfDataCardColumn): boolean {
        if (this.bodyTemplate(col.id) || col.type === 'boolean') return true;
        const v = this.cellValue(row, col);
        return v !== null && v !== undefined && !(typeof v === 'string' && v.trim() === '');
    }

    headerAlignClass(col: EfDataCardColumn): string {
        if (col.align === 'end') return 'num';
        return '';
    }

    cellAlignClass(col: EfDataCardColumn): string {
        const align = col.align ?? (col.type === 'number' || col.type === 'money' ? 'end' : 'start');
        const classes: string[] = [];
        if (align === 'end') classes.push('num');
        if (col.cellClass) classes.push(col.cellClass);
        return classes.join(' ');
    }

    /** Sort indicator: '↑' / '↓' / '' for the given column. */
    sortIndicator(col: EfDataCardColumn): string {
        const s = this.sort();
        if (!s) return '';
        const field = col.sortField ?? col.field ?? col.id;
        if (s.field !== field) return '';
        return s.direction === 'asc' ? '↑' : '↓';
    }

    /**
     * Resolve a reference cell — looks up the row's value in
     * `referenceKey`, finds the entry where
     * `entry[referenceValueField] === value`, returns
     * `entry[referenceLabelField]`. Falls back to the raw value when
     * no match is found.
     */
    resolveReference(value: unknown, col: EfDataCardColumn): string {
        if (value == null) return '';
        if (!this.refDataService || !col.referenceKey) return String(value);

        const list = this.refDataService.getReference(col.referenceKey)();
        const valueField = col.referenceValueField || 'code';
        const labelField = col.referenceLabelField || 'label';
        const match = list.find((item: any) => item?.[valueField] === value);
        if (!match) return String(value);
        return String(match[labelField] ?? value);
    }

    /** Build an Angular DigitInfo string from min/max fraction-digit hints. */
    private readonly businessZone = inject(EF_BUSINESS_TIME_ZONE, { optional: true }) ?? undefined;
    private readonly localeId = inject(LOCALE_ID);

    /** Date / datetime cell text, on the business clock when the app provides a zone. */
    formatInstant(value: unknown, col: EfDataCardColumn, fallbackFormat: string): string | null {
        return formatBusinessInstant(
            value as string | number | Date | null | undefined,
            col.locale || this.localeId,
            { format: col.dateFormat || fallbackFormat, dateOnly: col.dateOnly },
            this.businessZone,
        );
    }

    numberFormat(col: EfDataCardColumn): string {
        const min = col.minFractionDigits ?? 2;
        const max = col.maxFractionDigits ?? 2;
        return `1.${min}-${max}`;
    }

    /* ── Table tools state ──────────────────────────────────────── */

    /** Which tools panel is open, if any. */
    readonly openTool = signal<'density' | 'columns' | null>(null);

    /**
     * Density this table starts at.
     *
     * A viewer's own choice, restored from storage via `tableKey`, still wins;
     * this only moves the starting point for a table whose rows are meant to be
     * scanned in bulk (an order's lines, say) rather than read one at a time.
     */
    readonly defaultDensity = input<EfTableDensity>('default');

    /**
     * Let the viewer drag rows into a new order. Off by default: reordering
     * only means something where the row order is itself data the user owns
     * (an order's lines), not on a list whose order comes from a sort.
     *
     * Adds a leading handle column; the row is only draggable by that handle,
     * so selecting text in a cell still works.
     */
    readonly reorderable = input(false, { transform: booleanAttribute });

    /** The moved row's original and new index, once the drag settles. */
    readonly rowReorder = output<{ from: number; to: number }>();

    /** Index being dragged, and the index it would land on. */
    readonly dragFrom = signal<number | null>(null);
    readonly dragTo = signal<number | null>(null);

    onDragPointerDown(index: number, ev: PointerEvent): void {
        if (!this.reorderable()) return;
        // Stops the gesture turning into a text selection or a native drag.
        ev.preventDefault();
        (ev.target as HTMLElement).setPointerCapture?.(ev.pointerId);
        this.dragFrom.set(index);
        this.dragTo.set(index);
    }

    onDragPointerMove(ev: PointerEvent): void {
        if (this.dragFrom() === null) return;
        // Pointer capture keeps events on the handle, so the row under the
        // cursor has to be resolved by hit-testing rather than by event target.
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const tr = (under as HTMLElement | null)?.closest('tbody tr');
        const body = tr?.parentElement;
        if (!tr || !body) return;
        const idx = Array.prototype.indexOf.call(body.children, tr);
        if (idx >= 0) this.dragTo.set(idx);
    }

    onDragPointerUp(): void {
        const from = this.dragFrom();
        const to = this.dragTo();
        this.dragFrom.set(null);
        this.dragTo.set(null);
        if (from === null || to === null || from === to) return;
        this.rowReorder.emit({ from, to });
    }

    /**
     * Keyboard equivalent of the drag. A handle that only answers to a pointer
     * puts the row order out of reach of anyone not using a mouse, so the same
     * move is on the arrow keys while the handle has focus.
     */
    onDragKeydown(index: number, ev: KeyboardEvent): void {
        if (!this.reorderable()) return;
        const delta = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0;
        if (!delta) return;
        const to = index + delta;
        if (to < 0 || to >= this.rows().length) return;
        ev.preventDefault();
        this.rowReorder.emit({ from: index, to });
    }

    /**
     * Honour the declared column widths exactly instead of treating them as
     * hints.
     *
     * The default `table-layout: auto` sizes a column to its content, so a
     * cell whose content is wider than the declared width simply wins. On the
     * order builder that meant clicking into a 116px discount cell swapped in
     * an editor whose input carries an intrinsic 200px, the column jumped to
     * 271px, and the article column lost the difference — every row re-flowed
     * mid-edit. With fixed layout the declared widths hold and the columns
     * that declare none share what is left.
     *
     * Opt-in: a table whose columns are all content-sized still wants `auto`.
     */
    readonly fixedLayout = input(false, { transform: booleanAttribute });

    /** Row density. Applied as a class on `.tbl-wrap`. */
    readonly density = signal<EfTableDensity>('default');

    /**
     * The viewer's own column choice: from the saved preferences, or from
     * the Columns picker. `null` until there is one, so the columns'
     * `defaultHidden` flags decide.
     */
    private readonly chosenHiddenColumnIds = signal<ReadonlyArray<string> | null>(null);

    /** Columns hidden until the viewer says otherwise. Only ones the
     *  picker lists, so a default can always be undone. */
    private readonly defaultHiddenColumnIds = computed<ReadonlyArray<string>>(() =>
        this.hideableColumns().filter(c => c.defaultHidden).map(c => c.id),
    );

    /** Column ids hidden right now: the viewer's choice, else the defaults. */
    readonly hiddenColumnIds = computed<ReadonlyArray<string>>(
        () => this.chosenHiddenColumnIds() ?? this.defaultHiddenColumnIds(),
    );

    readonly densityOptions: ReadonlyArray<{
        value: EfTableDensity;
        labelKey: string;
        icon: string;
    }> = [
        { value: 'compact', labelKey: 'common_density_compact', icon: 'pi-align-justify' },
        { value: 'default', labelKey: 'common_density_default', icon: 'pi-bars' },
        { value: 'comfortable', labelKey: 'common_density_comfortable', icon: 'pi-list' },
    ];

    /** Columns the viewer may hide -- structural ones stay put, since
     *  hiding the selection checkbox or the row-actions cell would strand
     *  the bulk bar and the per-row menu with no way back. */
    readonly hideableColumns = computed(() =>
        // Derived from the DECLARED columns, not `effectiveColumns` --
        // that one already drops hidden columns, so a hidden column would
        // vanish from its own picker and could never be restored.
        this.columns().filter(
            c => c.id !== 'select' && c.id !== 'actions' && c.hideable !== false,
        ),
    );

    toggleTool(tool: 'density' | 'columns'): void {
        this.openTool.update(cur => (cur === tool ? null : tool));
    }

    /**
     * Hand the host screen what it needs to write the file: the columns
     * the viewer can actually see, in the order they see them, plus a
     * resolver for their values. `select` and `actions` are chrome, never
     * data, so they are dropped.
     *
     * The on-screen rows are deliberately not sent. They were, as a
     * "fallback for hosts that do not fetch", and no host ever read them
     * — a published contract carrying a field nobody consumes is a
     * promise to keep supporting it.
     */
    requestExport(): void {
        this.exportRequest.emit({
            columns: this.effectiveColumns().filter(
                c => c.id !== 'select' && c.id !== 'actions',
            ) as EfDataCardColumn[],
            resolveCell: (row, col) => this.exportCellValue(row as TRow, col),
        });
    }

    /**
     * Cell value as it belongs in a file rather than on screen.
     *
     * Numbers and dates stay raw, because a spreadsheet wants a number it
     * can total and a date it can sort. Reference and status columns do
     * not: their stored value is an id or a code, and a column of
     * `71d4431cd16141338ffcf635` tells the reader nothing. Those resolve
     * through the same lookup the table renders with, so the file says
     * what the screen said.
     */
    private exportCellValue(row: TRow, col: EfDataCardColumn): unknown {
        if (col.exportValue) return col.exportValue(row) ?? '';

        const raw = this.cellValue(row, col);
        if (raw === null || raw === undefined) return '';

        if (col.type === 'reference' || col.type === 'status') {
            return this.resolveReference(raw, col);
        }

        // `Date.toString()` would write "Sat Sep 05 2026 08:02:57 GMT-0400
        // (Eastern Daylight Time)" into the cell, which no spreadsheet parses
        // and no reader wants. ISO 8601 sorts correctly and is unambiguous
        // about the zone.
        if (raw instanceof Date) return raw.toISOString();

        return raw;
    }

    setDensity(value: EfTableDensity): void {
        this.density.set(value);
        this.openTool.set(null);
        this.savePreferences();
    }

    isColumnHidden(id: string): boolean {
        return this.hiddenColumnIds().includes(id);
    }

    toggleColumn(id: string): void {
        const ids = this.hiddenColumnIds();
        this.chosenHiddenColumnIds.set(
            ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id],
        );
        this.savePreferences();
    }

    /** "Show all columns": every column, the `defaultHidden` ones included. */
    resetColumns(): void {
        this.chosenHiddenColumnIds.set([]);
        this.savePreferences();
    }

    /** Close an open panel on an outside click or Escape. */
    @HostListener('document:click', ['$event'])
    onDocumentClick(event: MouseEvent): void {
        if (!this.openTool()) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('.tbl-tools')) return;
        this.openTool.set(null);
    }

    @HostListener('document:keydown.escape')
    onEscape(): void {
        this.openTool.set(null);
    }

    private storageKey(): string | null {
        const key = this.tableKey();
        return key ? efTablePrefsKey(key) : null;
    }

    private loadPreferences(): void {
        const key = this.storageKey();
        if (!key) return;
        try {
            const raw = this.prefs.get(key);
            if (!raw) return;
            const saved = JSON.parse(raw) as {
                density?: EfTableDensity;
                hiddenColumnIds?: string[];
            } | null;
            if (!saved) return;
            if (saved.density) this.density.set(saved.density);
            if (Array.isArray(saved.hiddenColumnIds))
                this.chosenHiddenColumnIds.set(saved.hiddenColumnIds);
        } catch {
            // Storage can throw outright (blocked site data, previews) --
            // the defaults are a perfectly good table.
        }
    }

    private savePreferences(): void {
        const key = this.storageKey();
        if (!key) return;
        try {
            this.prefs.set(key, JSON.stringify({
                density: this.density(),
                hiddenColumnIds: this.hiddenColumnIds(),
            }));
        } catch {
            // Preferences are a convenience; losing them must never break
            // the table.
        }
    }

    /**
     * Children that own their own click. Opening the row on top of them would
     * run two things from one gesture.
     */
    /**
     * Cells that exist for a control of their own rather than for the row's
     * content: the drag handle, the select box, the actions menu. The
     * component already treats `select` and `actions` as structural when it
     * decides what is a data column; a click belongs to the cell's own job.
     *
     * Guarding only the control itself was not enough. A select cell is wider
     * than its checkbox, so a click in the padding beside it fell through to
     * the row and opened the record — throwing away a multi-select that was
     * still being built, from a miss of about 20px.
     */
    private static readonly STRUCTURAL_CELL =
        'td.tbl-drag, td[data-col="select"], td[data-col="actions"]';

    private isStructuralCell(target: EventTarget | null): boolean {
        return !!(target as HTMLElement | null)?.closest(
            EfDataCardComponent.STRUCTURAL_CELL,
        );
    }

    private static readonly INTERACTIVE_CHILD =
        'button, a, input, select, textarea, label, [role="button"], [role="menu"], [role="menuitem"]';

    /**
     * Bounded by the row on purpose. The row itself is given `role="button"`
     * when it is openable, so an unbounded `closest()` matches the row as its
     * own ancestor and suppresses every click on it — the interaction looks
     * wired and does nothing. Only a control *inside* the row counts.
     */
    private isInteractiveTarget(target: EventTarget | null, boundary: EventTarget | null): boolean {
        const row = boundary as HTMLElement | null;
        const hit = (target as HTMLElement | null)?.closest(
            EfDataCardComponent.INTERACTIVE_CHILD,
        );
        return !!hit && hit !== row && !!row?.contains(hit);
    }

    /**
     * A drag that selects text ends in a click. Opening the row on that click
     * throws the selection away at the instant it was made, which is worse
     * than not opening, because the work is lost rather than merely delayed.
     */
    private hasTextSelection(): boolean {
        const sel = typeof window === 'undefined' ? null : window.getSelection();
        return !!sel && !sel.isCollapsed;
    }

    /**
     * Open a row with one click.
     *
     * This used to take two. The tell was not the pointer but the keyboard:
     * Enter on a focused row already opened it with a single press, because a
     * keyboard cannot produce a double-click at all. So the component was
     * already committed to single activation and only the mouse was asking
     * twice — and the row paints `cursor: pointer` the whole time, which says
     * a click does something.
     *
     * The output is still named `rowDoubleClick` so the twelve screens bound
     * to it keep working untouched. The name is now wrong; renaming it is a
     * breaking change to a published component and belongs in its own commit.
     */
    onRowClick(row: TRow, event: MouseEvent): void {
        if (!this.rowDoubleClickable()) return;
        if (this.isRowDisabled(row)) return;
        if (this.isStructuralCell(event.target)) return;
        if (this.isInteractiveTarget(event.target, event.currentTarget)) return;
        if (this.hasTextSelection()) return;
        this.rowDoubleClick.emit(row);
    }

    /**
     * `aria-sort` for the header cell: the only thing that tells a screen
     * reader which column is ordered and which way. The arrow glyph is
     * decorative and marked aria-hidden, so without this the sort state
     * was invisible to assistive technology.
     */
    ariaSort(col: EfDataCardColumn): 'ascending' | 'descending' | 'none' | null {
        if (!col.sortable) return null;
        const s = this.sort();
        const field = col.sortField ?? col.field ?? col.id;
        if (!s || s.field !== field) return 'none';
        return s.direction === 'asc' ? 'ascending' : 'descending';
    }

    /**
     * Open a row from the keyboard. Desktop opening is a double-click,
     * which no keyboard can produce, so Enter on a focused row was the
     * only missing half of the interaction.
     */
    onRowKeydown(row: TRow, event: Event): void {
        if (!this.rowDoubleClickable()) return;
        if (this.isRowDisabled(row)) return;
        event.preventDefault();
        this.rowDoubleClick.emit(row);
    }

    /**
     * Space activates a button as Enter does (APG). Only when the row itself
     * has focus: Space on a checkbox or button inside the row is theirs.
     * preventDefault keeps the page (or a dialog body) from scrolling.
     */
    onRowSpace(row: TRow, event: Event): void {
        if (event.target !== event.currentTarget) return;
        this.onRowKeydown(row, event);
    }

    onHeaderClick(col: EfDataCardColumn): void {
        if (!col.sortable) return;
        const field = col.sortField ?? col.field ?? col.id;
        const current = this.sort();
        const direction: EfDataCardSortDirection =
            current?.field === field
                ? current.direction === 'desc' ? 'asc' : 'desc'
                : col.firstSortDirection ?? 'desc';
        this.sortChange.emit({ field, direction });
    }

    trackByRow = (_: number, row: TRow): unknown => {
        const f = this.trackByField();
        return f ? (row as any)?.[f] : row;
    };

    trackByColumn = (_: number, col: EfDataCardColumn): string => col.id;
}

function toMap<T extends { columnId: string; templateRef: TemplateRef<unknown> }>(
    list: QueryList<T>,
): Map<string, TemplateRef<unknown>> {
    const m = new Map<string, TemplateRef<unknown>>();
    list.forEach(d => m.set(d.columnId, d.templateRef));
    return m;
}
