import {
    Component,
    DestroyRef,
    Injector,
    OnDestroy, OnInit,
    computed,
    inject,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Location } from '@angular/common';
import { Subscription, distinctUntilChanged, map, merge } from 'rxjs';
import { EfETagStore, EfShortcutService, extractProblem, isServerReported } from '@elasticias/core';
import { AbstractScreenComponent } from './abstract-screen.component';
import { ScreenStateEnum } from '../../config/screen-state.enum';
import { EfDetailToolbarAction } from '../../entities/detail-toolbar-action.entity';
import { ViewModelEntity } from '../../entities/view-model.entity';
import { AUDIT_HISTORY_SERVICE } from '../../services/audit-history.service';

/**
 * The framework's rule code for a save refused because the record changed
 * since it was loaded (ADR-074). Every V2 detail screen offers a reload for
 * it without any config; apps translate the key once.
 */
export const STALE_RECORD_RULE_CODE = 'BR_FW_0001';

/**
 * Signal-first counterpart to {@link AbstractDetailScreenComponent}.
 *
 * Same business mechanism as v1 but signal-based and zoneless-friendly:
 * `entity` / `entityId` / `editionState` / `duplicateMode` / `loading`
 * / `errorMsg` are all writable signals.
 *
 * Routing convention (V2):
 * - `/<resource>/details`         → new (create mode, `editionState=false`)
 * - `/<resource>/details/:id`     → edit mode (loads via `service.get(id)`)
 * - `/<resource>/details/:id?mode=duplicate` → loads then strips id on save
 *
 * The same component handles all three paths — the route param +
 * `mode` query string drives the state. After a successful create
 * (or duplicate-save), the screen navigates to
 * `/<resource>/details/<new-id>` so the user lands in edit mode.
 *
 * Subclasses typically override:
 * - `getConfig()`               — returns ScreenConfig with SERVICE
 * - `beforeSave(): boolean`     — return false to cancel save
 *                                 (default: true)
 * - `afterLoad()`               — post-process loaded entity
 * - `afterSave(result)`         — default invalidates refs + navigates
 *                                 to the new edit URL after create
 * - `onSaveError(errors)`       — surface form-level validation errors
 * - `customizeDuplicatedEntity` — clean fields before duplicating
 *
 * ```ts
 * @Component({ ... })
 * export class FooDetailComponent extends AbstractDetailScreenV2<FooDto> {
 *   override getConfig() { return FooConfig; }
 *
 *   protected override beforeSave(): boolean {
 *     // validate this.entity() shape; return false to cancel
 *     return true;
 *   }
 * }
 * ```
 */

@Component({ template: '', standalone: true })
export abstract class AbstractDetailScreenV2<TItem extends object = any>
    extends AbstractScreenComponent
    implements OnInit
{
    protected readonly screenState = ScreenStateEnum.DETAIL;
    protected readonly injector = inject(Injector);
    protected readonly location = inject(Location);
    private readonly destroyRef = inject(DestroyRef);
    private readonly auditHistoryService = inject(AUDIT_HISTORY_SERVICE, { optional: true });
    private readonly shortcuts = inject(EfShortcutService);
    private readonly etags = inject(EfETagStore, { optional: true });

    /** The in-flight entity / history requests. A newer load drops the
     *  older one, so a slow response for an id the screen has moved off
     *  can never overwrite the record it now shows, and destroying the
     *  screen drops both. */
    private loadSub?: Subscription;
    private auditSub?: Subscription;

    /** Distinguishes this instance's registration from any other detail
     *  screen alive at once (the outgoing and incoming routed component
     *  can briefly coexist), the same convention ef-row-actions uses:
     *  a shared static id would let one instance's disposer unregister
     *  a still-live sibling's entry. */
    private static nextInstanceId = 0;
    private readonly instanceId = AbstractDetailScreenV2.nextInstanceId++;

    protected serviceInstance: any;

    constructor() {
        super();
        // A response landing after the screen is gone would still run
        // afterLoad() and start a history request for a screen nobody sees.
        this.destroyRef.onDestroy(() => {
            this.loadSub?.unsubscribe();
            this.auditSub?.unsubscribe();
            this.etags?.clear();
        });
        // ADR-074: the version this form saves under is the one its own load
        // read. Every load the screen makes (first, reload after a refused save,
        // reload after save, a subclass's override called from anywhere) clears
        // the remembered tags first, so its GET sets the current one; any other
        // GET of the record leaves that tag alone.
        const load = this.loadData;
        this.loadData = (...args: unknown[]) => {
            this.etags?.clear();
            return (load as (...a: unknown[]) => void).apply(this, args);
        };
        // Every detail screen inherits mod+s with no per-screen wiring, and
        // it doubles as the fix for the browser's own Save Page dialog
        // otherwise popping up on top of it.
        this.shortcuts.register({
            id: `abstract-detail-screen-v2.${this.instanceId}.save`,
            keys: 'mod+s',
            labelKey: 'common_save',
            group: 'shortcut_group_screen',
            // Gated here as well as inside save(): a subclass that overrides
            // save() without calling super must still not be reachable from
            // the keyboard by a user who cannot write.
            handler: () => {
                if (this.canWrite()) this.save();
            },
        });
    }

    /**
     * Change-history entries for the loaded record, newest first. Populated
     * automatically when the config sets `AUDIT_ENTITY_TYPE` and an
     * `AUDIT_HISTORY_SERVICE` is provided. Bind it directly:
     * `<ef-change-history [entries]="auditEntries()" />`.
     */
    readonly auditEntries = signal<any[]>([]);

    /**
     * Field path to reference items for `<ef-change-history [valueLists]>`,
     * built from `ScreenConfig.AUDIT_VALUE_LISTS` and the already-loaded static
     * lists. Empty (raw values) when the config does not declare any.
     */
    readonly auditValueLists = computed<Record<string, any[]>>(() => {
        this.grantsVersion();
        const map = this.getConfig()?.AUDIT_VALUE_LISTS;
        const out: Record<string, any[]> = {};
        if (!map || !this.context) return out;
        for (const [field, list] of Object.entries(map) as [string, string][]) {
            out[field] = this.context.ref.get(list)() ?? [];
        }
        return out;
    });

    /**
     * The config's `AUDIT_ENTITY_TYPE` (null when unset), for the entity's own
     * change-history labels:
     * `<ef-change-history [entries]="auditEntries()" [entityType]="auditEntityType()" />`.
     */
    readonly auditEntityType = computed<string | null>(() => this.getConfig()?.AUDIT_ENTITY_TYPE ?? null);

    /** Loaded entity. Empty object when on `/details` (create mode). */
    readonly entity = signal<TItem>(<TItem>{});

    /** PK from the route param, or `null` on `/details` (new). */
    readonly entityId = signal<any>(null);

    /** Edit-mode flag — true when an id is present and we're not duplicating. */
    readonly editionState = signal(false);

    /**
     * When true, the loaded entity is treated as a template — saving
     * runs `service.create()` instead of `service.update()`. Set by
     * the `?mode=duplicate` query param.
     */
    readonly duplicateMode = signal(false);

    /**
     * Bumped every time `processGrants()` (re)reads the user's grants.
     * `context` is a plain object, not a signal, so without this a
     * `canWrite()` read before the grants arrive would memoize `false`
     * and the route subscription re-setting `editionState(false)` to the
     * same value would never invalidate it.
     */
    private readonly grantsVersion = signal(0);

    /**
     * Whether the user may write the record on screen, for the mode it is
     * in: an existing record (edit mode, not duplicating) needs Edit; a new
     * record or a duplicate needs Create. Read is not enough for either,
     * which is how a Read-only user got a fully editable, savable form.
     *
     * Bind its negation on the form container to disable every ef-* control:
     * `<div class="form" [efReadOnly]="readOnlyMode()">`. ef-detail-toolbar
     * reads it through `context.canWrite` to hide Save, so screens pass
     * nothing for that. The backend still enforces the same grants; this is
     * the UI agreeing with it.
     */
    readonly canWrite = computed(() => {
        this.grantsVersion();
        const ctx = this.context;
        if (!ctx) return false;
        const editingExisting = this.editionState() && !this.duplicateMode();
        const granted = editingExisting ? ctx.hasEditPermission : ctx.hasCreatePermission;
        return granted && this.recordWritable();
    });

    /**
     * A record-level veto beside the grants: return false when this record cannot be written from this screen
     * whatever the user's grants (for example a record another screen owns). It is read inside `canWrite`, so any
     * signal it reads is tracked and the screen re-evaluates when it changes. Save, `[efReadOnly]` and the toolbar
     * all follow, since they read `canWrite`.
     */
    protected recordWritable(): boolean {
        return true;
    }

    /** `!canWrite()`, named for the `[efReadOnly]` binding it feeds. */
    readonly readOnlyMode = computed(() => !this.canWrite());

    /** True while service.get / create / update / delete is in flight. */
    readonly loading = signal(false);

    /** Last load / save error message — empty string when none. */
    readonly errorMsg = signal<string | null>(null);

    /**
     * Reactive list of custom actions for `<ef-detail-toolbar>`'s
     * `[customActions]` input — recomputes whenever editionState /
     * duplicateMode flip. Default contents:
     * - Edit mode      → empty (the standard `print | duplicate |
     *                    delete | save` row covers it)
     * - Create mode    → `[Cancel]` — navigates back to the list
     * - Duplicate mode → `[Cancel]` — drops `?mode=duplicate` and
     *                    returns to edit view of the source entity
     *
     * Subclasses override `getCustomActions()` to add screen-specific
     * actions (Approve / Print PDF / Mark as paid / etc.). Call
     * `super.getCustomActions()` to keep the Cancel default.
     */
    readonly customActions = computed<ReadonlyArray<EfDetailToolbarAction>>(
        () => this.getCustomActions(),
    );

    /**
     * Builder for `customActions`. Override per screen to add or
     * replace the defaults. Pure function — reads other signals
     * freely, returns a fresh array each call.
     */
    protected getCustomActions(): EfDetailToolbarAction[] {
        // Edit mode: standard right-side group is enough; let subclass
        // append Preview / Print PDF / etc. by overriding this method.
        if (this.editionState()) return [];

        // Create / duplicate mode: a Cancel button. See cancel().
        return [
            {
                id: 'cancel',
                labelKey: 'common_cancel',
                icon: 'pi pi-times',
                severity: 'ghost',
                command: () => this.cancel(),
            },
        ];
    }

    override ngOnInit(): void {
        super.ngOnInit();
        this.serviceInstance = this.injector.get(this.getConfig()!.SERVICE as any);

        // Reference / static lists for the detail context (different
        // set than the search screen's — `DETAILS_*` not `SEARCH_*`).
        const cfg = this.getConfig();
        if (cfg) {
            const hasDynamicRefs = (cfg.DETAILS_REFERENTIALS_KEYS?.length ?? 0) > 0;
            const staticLists = Array.from(
                new Set([...(cfg.DETAILS_STATIC_LISTS ?? []), ...Object.values(cfg.AUDIT_VALUE_LISTS ?? {})]),
            );
            const hasStaticLists = staticLists.length > 0;
            if (hasDynamicRefs) this.initializeReferenceKeys(cfg.DETAILS_REFERENTIALS_KEYS);
            if (hasStaticLists) this.initializeStaticLists(staticLists);
            if (hasDynamicRefs || hasStaticLists) this.loadReferenceData(cfg.REF_DATA_OPTIONS);
        }

        // Wire route params → load (or reset to empty on /details).
        //
        // One navigation can emit on both maps: the router pushes
        // queryParams first, then params. Combining the two emissions saw
        // a half-updated route on details/SRC?mode=duplicate → details/NEW
        // (the old id without the mode) and loaded SRC on a screen that
        // was moving to NEW. The router sets `snapshot` to the next one
        // before either emits, so each emission reads id and mode together
        // from it, and the second emission of the same navigation (same
        // snapshot object) is dropped. Any navigation that changes params
        // or query still gets a new snapshot, so it still reloads once.
        merge(this.route.paramMap, this.route.queryParamMap)
            .pipe(
                map(() => this.route.snapshot),
                distinctUntilChanged(),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(snapshot => {
                const id = snapshot.paramMap.get('id');
                const isDuplicate = snapshot.queryParamMap.get('mode') === 'duplicate';

                this.entityId.set(id);
                this.duplicateMode.set(isDuplicate);
                this.context.duplicateMode = isDuplicate;
                this.editionState.set(!!id && !isDuplicate);

                if (id) {
                    this.loadData();
                } else {
                    // New mode — reset to a fresh empty entity, no history yet.
                    // A load still in flight for the previous id is dropped.
                    if (this.loadSub && !this.loadSub.closed) {
                        this.loadSub.unsubscribe();
                        this.loading.set(false);
                    }
                    this.auditSub?.unsubscribe();
                    this.entity.set(<TItem>{});
                    this.auditEntries.set([]);
                    this.afterLoad();
                }
            });
    }

    override processGrants(): void {
        // Stamp before super: it ends in detectChanges(), which renders an
        // ef-detail-toolbar bound to this context. A toolbar that first sees
        // the context without canWrite memoizes "unknown" (Save shown) and,
        // the context being the same object, never re-reads it.
        this.context.canWrite = this.canWrite;
        // Same reason: the toolbar reads backToList on that first render.
        // It is not recomputed on later navigations, and needs not be: the
        // ones a reused instance sees (new record → /details/<id>, duplicate
        // → /details/<id>?mode=duplicate) all stay under /details.
        this.context.backToList = this.hasList() ? () => this.navigateBack() : undefined;
        // Bumped before super too, so the render inside it recomputes
        // canWrite from the grants super is about to set rather than from a
        // value memoized on an earlier read.
        this.grantsVersion.update(v => v + 1);
        super.processGrants();
    }

    /**
     * Merge a partial patch into the `entity` signal — the canonical
     * way for form inputs to write back. Spread-immutably so OnPush
     * change detection picks it up.
     *
     * ```html
     * <ef-input-text
     *   variant="comptoir"
     *   [value]="title()"
     *   (valueChangeEvent)="patchEntity({ title: $event })"
     * />
     * ```
     */
    patchEntity(patch: Partial<TItem>): void {
        this.entity.update(current => ({ ...(current as object), ...patch }) as TItem);
    }

    /** Fetch the entity from the backend and populate `entity`. */
    loadData(): void {
        const id = this.entityId();
        if (!id) return;

        this.loading.set(true);
        this.errorMsg.set(null);

        // Moving to another record: the previous one's history must not
        // land under it while this load is in flight.
        const showsAnotherRecord = (this.entity() as any)?.id !== id;
        if (showsAnotherRecord) {
            this.auditSub?.unsubscribe();
            this.auditEntries.set([]);
        }

        this.loadSub?.unsubscribe();
        this.loadSub = this.serviceInstance.get(id).subscribe({
            next: (result: any) => this.applyLoaded(result, id),
            error: (err: any) => {
                console.error('AbstractDetailScreenV2.loadData failed', err);
                this.errorMsg.set(err?.message ?? 'Erreur de chargement');
                this.loading.set(false);
                // Save and the status actions target entityId(). Leaving the
                // previous record on screen would have them act on a record
                // other than the one shown. A failed reload of the same
                // record keeps it: what is shown is still what is targeted.
                if (showsAnotherRecord) {
                    this.entity.set(<TItem>{});
                }
            },
        });
    }

    /** Install a fetched (or save-returned) record as the current entity. */
    private applyLoaded(result: any, id: string): void {
        const vm = new ViewModelEntity(result) as unknown as TItem;
        (vm as any).id = id;
        this.entity.set(vm);
        this.loading.set(false);
        this.afterLoad();
        this.loadAuditHistory();
    }

    /**
     * Persist the entity. Routes to `service.create()` when in new
     * or duplicate mode, `service.update(id, entity)` when editing.
     * Subclass `beforeSave()` can return `false` to cancel.
     *
     * A no-op when `canWrite()` is false, checked before `beforeSave()` so
     * a screen's validation never toasts at a user who could not save
     * anyway.
     */
    save(): void {
        if (!this.canWrite()) return;

        const proceed = this.beforeSave();
        if (proceed === false) return;

        this.clearServerErrors();

        const isCreate = !this.editionState() || this.duplicateMode();
        const payload = this.duplicateMode()
            ? this.prepareEntityForDuplication()
            : this.entity();

        this.loading.set(true);
        const op = isCreate
            ? this.serviceInstance.create(payload)
            : this.serviceInstance.update(this.entityId(), payload);

        op.subscribe({
            next: (response: any) => {
                this.loading.set(false);
                if (response?.errors?.length) {
                    this.handleErrors(response.errors);
                    return;
                }
                this.toastService.showSuccess();
                this.afterSave(response);
            },
            error: (response: any) => {
                this.loading.set(false);
                this.handleSaveFailure(response, isCreate);
            },
        });
    }

    /**
     * What a failed save does: per-field server errors onto the form, and a
     * reload offer when the record changed meanwhile (412, ADR-074). A screen
     * that overrides `save()` (a singleton such as the tenant profile) calls
     * it from its own error callback so it behaves like every other screen.
     */
    protected handleSaveFailure(response: any, isCreate = false): void {
        if (response?.errors) {
            this.setServerErrors(response.errors);
            this.setFormErrors(response.errors);
            this.onSaveError(response.errors);
        }
        if (!isCreate && this.isStaleSave(response)) this.offerStaleReload();
    }

    /**
     * True when a failed save means the record changed since it was loaded:
     * a `412 Precondition Failed` or the framework's `BR_FW_0001` (a record
     * saved with an `If-Match` version, ADR-074), or a rule code in the config's
     * `STALE_RULE_CODES` (a module's own code, e.g. `BR_SO_0123`). A bare
     * 409 is a duplicate (e.g. a slug already taken), not a stale record, so
     * it never offers a reload. Only a refusal
     * the app's interceptor already toasted counts, so the user is never
     * told twice.
     */
    protected isStaleSave(error: unknown): boolean {
        if (!isServerReported(error)) return false;
        const problem = extractProblem(error);
        if (!problem) return false;
        // 412: the If-Match version no longer matches (ADR-074, RFC 9110).
        if (problem.status === 412 || problem.ruleCode === STALE_RECORD_RULE_CODE) return true;
        if (!problem.ruleCode) return false;
        const codes = this.getConfig()?.STALE_RULE_CODES ?? [];
        return codes.includes(problem.ruleCode);
    }

    /**
     * Asks, in an accessible confirm dialog (focus trapped, Escape cancels),
     * whether to reload the record. Accepting discards the unsaved edits,
     * and the message says so. The refusal itself was already toasted.
     * App keys: `ef_stale_reload` (button), `ef_stale_reload_confirm`
     * (message) and optionally `ef_stale_reload_header`.
     */
    protected offerStaleReload(): void {
        this.confirmDialogService.confirm({
            messageKey: 'ef_stale_reload_confirm',
            headerKey: 'ef_stale_reload_header',
            acceptLabelKey: 'ef_stale_reload',
            icon: 'pi pi-refresh',
            accept: () => this.loadData(),
        });
    }

    /**
     * Soft-delete-then-navigate-back. Confirms with the user first.
     */
    /**
     * Name of the record being deleted, so the confirmation can say what
     * it is about to destroy — "Delete ANDALOCY PARFUMS?" rather than
     * "Delete?". Override in the screen; returning `undefined` keeps the
     * generic message, which still reads correctly.
     *
     * ```ts
     * protected override getDeleteConfirmName() {
     *   return this.entity()?.name;
     * }
     * ```
     */
    protected getDeleteConfirmName(): string | undefined {
        return undefined;
    }

    delete(): void {
        if (!this.context?.hasDeletePermission) return;

        const id = this.entityId();
        if (!id) {
            this.recordNotFound();
            return;
        }

        this.confirmDialogService.confirm({
            intent: 'delete',
            name: this.getDeleteConfirmName(),
            accept: () =>
                this.serviceInstance.delete(id).subscribe({
                    next: (result: any) => {
                        if (result?.errors?.length) {
                            this.handleErrors(result.errors);
                        } else {
                            this.toastService.showSuccess();
                            this.navigateBack();
                        }
                    },
                    // The HTTP error interceptor surfaces the message (toast).
                    // Swallow here so a rejected delete (e.g. a 422 business-rule
                    // violation) doesn't bubble up as an unhandled error.
                    error: () => undefined,
                }),
        });
    }

    /** Navigate to `/details/:id?mode=duplicate` so the abstract can
     *  reload the source entity, treat it as a template, and persist
     *  via `service.create()` after the user hits Save.
     *  Without the id, the duplicate route would have nothing to
     *  fetch — `entity` would be empty and the clone-as-template
     *  flow would fall back to creating a blank record.
     *  Needs Create: a duplicate is saved through `service.create()`, so
     *  opening one without Create would only lead to a read-only form. */
    duplicate(): void {
        if (!this.context?.hasCreatePermission) return;

        const id = this.entityId();
        const base = this.detailsBaseUrl();
        if (id == null) {
            // No source record (already on /details with no id) —
            // just open the create form.
            this.router.navigate([base]);
            return;
        }
        this.router.navigate([base, id], {
            queryParams: { mode: 'duplicate' },
        });
    }

    /**
     * Cancel handler for the default toolbar action:
     * - Duplicate mode → drop `?mode=duplicate` and return to
     *   `/details/:id`. The route subscription re-fires and reloads
     *   the source entity, discarding any in-memory edits.
     * - Create mode (no id) → navigate back to the list.
     *
     * Subclasses may override to add a confirm dialog when the form
     * is dirty.
     */
    cancel(): void {
        if (this.duplicateMode() && this.entityId() != null) {
            this.router.navigate([this.detailsBaseUrl(), this.entityId()]);
            return;
        }
        this.navigateBack();
    }

    /**
     * Whether this screen has a list to go back to, which puts the back
     * arrow in ef-detail-toolbar (through `context.backToList`). True when
     * the URL holds `/details`, the rule `navigateBack()` follows; false on
     * a singleton (one document, no list). Override to opt out.
     */
    protected hasList(): boolean {
        return (this.router.url || '').split('?')[0].includes('/details');
    }

    /** Navigate back to the list (strip `/details` and any id). */
    navigateBack(): void {
        const url = (this.router.url || '').split('?')[0];
        const idx = url.indexOf('/details');
        if (idx !== -1) {
            this.router.navigate([url.substring(0, idx)]);
        } else {
            this.location.back();
        }
    }

    /** Subclass print hook — no-op default. */
    print(): void { /* no-op */ }

    /**
     * Load the standardized change-history into `auditEntries` when the config
     * opts in via `AUDIT_ENTITY_TYPE` and an `AUDIT_HISTORY_SERVICE` is provided.
     * Called automatically after a successful `loadData()`. Failures degrade to
     * an empty history rather than blocking the screen.
     */
    protected loadAuditHistory(): void {
        this.auditSub?.unsubscribe();
        this.auditEntries.set([]);

        const entityType = this.getConfig()?.AUDIT_ENTITY_TYPE;
        const id = this.entityId();

        // No service provided, screen not opted in, or no id yet → empty box.
        if (!this.auditHistoryService || !entityType || !id) {
            return;
        }

        // Fully defensive: a missing/misconfigured audit client (no provider,
        // wrong shape, get() throwing, or an HTTP failure) must never break the
        // detail screen — it just leaves the history empty.
        try {
            const result$ = this.auditHistoryService.get(entityType, id);
            if (!result$ || typeof result$.subscribe !== 'function') {
                return;
            }
            this.auditSub = result$.subscribe({
                next: (entries) => this.auditEntries.set(entries ?? []),
                error: () => this.auditEntries.set([]),
            });
        } catch {
            this.auditEntries.set([]);
        }
    }

    /* ── Override hooks ─────────────────────────────────────────── */

    /**
     * Called right before `save()` dispatches to the backend. Return
     * `false` to cancel (e.g., form validation failed). Default: no-op.
     */
    protected beforeSave(): boolean | void {
        return true;
    }

    /** Override to post-process the loaded `entity` (or to refresh
     *  derived signals). Default: no-op. */
    protected afterLoad(): void { /* no-op */ }

    /**
     * Default post-save behaviour:
     * - invalidate / refresh reference data per ScreenConfig
     * - after a CREATE (or duplicate-save), navigate to
     *   `/details/<new-id>` so the user lands in edit mode
     */
    protected afterSave(result: any): void {
        const cfg = this.getConfig();
        if (cfg?.INVALIDATE_KEYS_ON_SAVE) {
            this.invalidateReferences(cfg.INVALIDATE_KEYS_ON_SAVE);
            if (cfg.REFRESH_ON_SAVE) {
                this.refreshReferenceData(cfg.INVALIDATE_KEYS_ON_SAVE);
            }
        }

        const isCreate = !this.editionState() || this.duplicateMode();
        if (isCreate) {
            const newId = typeof result === 'object' ? (result?.id ?? result) : result;
            this.router.navigate([this.detailsBaseUrl(), newId]);
        } else {
            if (cfg?.RELOAD_AFTER_SAVE) {
                // The record carries server-owned state (a concurrency
                // revision): take the fresh copy. An update response that is
                // the saved record itself (same id) is used as is, anything
                // else (void, id, flag) triggers one GET. Both refresh history.
                const id = this.entityId();
                if (result && typeof result === 'object' && String(result.id) === String(id)) {
                    this.applyLoaded(result, id);
                } else {
                    this.loadData();
                }
            } else {
                // Update succeeded in place — refresh the change-history so the new
                // entry shows without a manual reload.
                this.loadAuditHistory();
            }
        }
    }

    /** Override to surface form-level validation errors after a 4xx
     *  response. Default: no-op (errors are already on `serverErrors`). */
    protected onSaveError(_errors: { [key: string]: string[] }): void { /* no-op */ }

    /** Strip id (if present) from the entity before a duplicate save. */
    protected prepareEntityForDuplication(): any {
        const dup = { ...(this.entity() as any) };
        delete dup.id;
        delete dup.Id;
        return this.customizeDuplicatedEntity(dup);
    }

    /** Override to clear additional fields (codes, slugs, refs)
     *  before saving a duplicated entity. */
    protected customizeDuplicatedEntity(entity: any): any {
        return entity;
    }

    /* ── Internals ──────────────────────────────────────────────── */

    /** Resolve the bare `/<resource>/details` base URL — strips a
     *  trailing `:id`, query string, fragment, trailing slash. */
    protected detailsBaseUrl(): string {
        let url = this.router.url || '';
        const q = url.indexOf('?');
        if (q >= 0) url = url.slice(0, q);
        const h = url.indexOf('#');
        if (h >= 0) url = url.slice(0, h);
        // If we're on /…/details/<id>, drop <id>; if on /…/details, leave it.
        const m = url.match(/^(.*?\/details)(?:\/[^/]+)?\/?$/);
        return m ? m[1] : url;
    }

    // AbstractComponent declares `abstract ngOnDestroy()`, so this must exist.
    // There is genuinely nothing to tear down here; removing it would push the
    // requirement onto every consumer component.
    // eslint-disable-next-line @angular-eslint/no-empty-lifecycle-method
    ngOnDestroy(): void {
        // The route subscription is auto-unsubscribed via takeUntilDestroyed.
        // Subclasses can override to release their own resources.
    }
}
