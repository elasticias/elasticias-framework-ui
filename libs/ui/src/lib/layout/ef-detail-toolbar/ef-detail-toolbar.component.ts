import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule, NgTemplateOutlet } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { ScreenContext } from '@elasticias/screens';
import { Permissions } from '@elasticias/types';
import { EfButtonComponent } from '../ef-button/ef-button.component';
import { EfRowActionsComponent } from '../../data/ef-row-actions/ef-row-actions.component';
import { EfRowAction } from '../../data/ef-row-actions/ef-row-actions.types';
import { EfDetailToolbarAction } from './ef-detail-toolbar.types';

/**
 * Sticky detail-screen toolbar. Two slots and an optional declarative
 * action API:
 *
 * - default       — entity identity (ref / name / status chip / meta).
 * - `[customActions]` input — declarative array of EfDetailToolbarAction;
 *                             rendered at the start of the right group,
 *                             before the standard actions.
 * - `[actions]` slot — full-template escape hatch (rendered after
 *                      `[customActions]`, before the separator).
 * - Standard actions — Print, Duplicate, Delete, Save (in that order),
 *                      shown via `[showPrintAction]` / `[showDuplicateAction]`
 *                      / `[showDeleteAction]` / `[showSaveAction]` and
 *                      gated by `[context]`'s permissions.
 *
 * Layout: `…identity (left) | …customActions  [actions]  | print  duplicate  delete  save…`
 *
 * ```html
 * <ef-detail-toolbar
 *   [customActions]="screenActions()"
 *   [context]="context"
 *   [showPrintAction]="editionState()"
 *   [showDuplicateAction]="editionState()"
 *   [showDeleteAction]="editionState()"
 *   [saving]="loading()"
 *   [saveLabelKey]="editionState() ? 'common_save' : 'common_create'"
 *   (print)="print()"
 *   (duplicate)="duplicate()"
 *   (delete)="delete()"
 *   (save)="save()"
 * >
 *   <span class="ref">{{ ref() }}</span>
 *   <ef-status-chip referenceKey="…" [code]="status()" />
 * </ef-detail-toolbar>
 * ```
 *
 * Phone overflow: on the mobile tier, when the visible actions (custom and
 * standard, Save included) outnumber `[overflowAfter]`, Save and any custom
 * action flagged `keepInView` stay in view and every other action moves
 * into a kebab menu (`ef-row-actions`, so it is
 * a `role="menu"` with Escape, outside-click and RTL placement). The split
 * happens after permission and `requiresWrite` filtering, so a hidden action
 * is hidden in the menu too. The projected `[actions]` slot is not moved.
 * Buttons are 48px on a coarse pointer (see `.detail-toolbar` in patterns).
 *
 * Tablet and desktop reflow: the identity has a basis
 * (`--detail-toolbar-identity-min`, 22rem), so when it and the actions
 * cannot share a row the actions wrap below it, rather than squeezing the
 * identity until its notices are cut.
 *
 * Custom actions can declare `permission` and `visible` like
 * `EfRowAction`. With `[context]` bound, the toolbar filters them
 * against `ScreenContext.isGranted()` automatically.
 *
 * Save and actions flagged `requiresWrite` follow `context.canWrite`,
 * which `AbstractDetailScreenV2` sets from its own `canWrite()` (Edit on
 * an existing record, Create on a new one or a duplicate). Binding
 * `[context]="context"` is all a screen does; it does not pass
 * `[showSaveAction]` for permissions. Without a context, or with one that
 * carries no `canWrite`, Save behaves as `[showSaveAction]` alone says.
 *
 * Back to the list: when the context carries `backToList` (set by
 * `AbstractDetailScreenV2` on a screen whose URL holds `/details`), a quiet
 * arrow opens the identity, before the projected title, and calls it. A
 * singleton screen has no list and gets no arrow. It stays in view on a
 * phone, where the breadcrumb is hidden, and never moves into the overflow
 * menu. `[backLabelKey]` names the list it returns to
 * (`common_back_to_list` by default); `[showBackAction]="false"` hides it.
 */
@Component({
  selector: 'ef-detail-toolbar',
  standalone: true,
  imports: [CommonModule, NgTemplateOutlet, TranslateModule, EfButtonComponent, EfRowActionsComponent],
  templateUrl: './ef-detail-toolbar.component.html',
  host: { class: 'detail-toolbar' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EfDetailToolbarComponent {
  /* ── Inputs ─────────────────────────────────────────────────── */

  /** Custom screen-specific actions, rendered before the standard
   *  set in the right group. Each one gets the same permission /
   *  visibility filtering used by EfRowAction. */
  readonly customActions = input<ReadonlyArray<EfDetailToolbarAction>>([]);

  /** Optional ScreenContext — when present, custom actions with a
   *  `permission` field and standard actions Print / Duplicate /
   *  Delete are filtered against `context.isGranted(...)`. */
  readonly context = input<ScreenContext | undefined>(undefined);

  /** Render the standard Print action (left of the standard group). */
  readonly showPrintAction = input(false, { transform: booleanAttribute });

  /** Render the standard Duplicate action. */
  readonly showDuplicateAction = input(false, { transform: booleanAttribute });

  /** Render the standard Delete action (danger-tinted). */
  readonly showDeleteAction = input(false, { transform: booleanAttribute });

  /** Render the standard Save action (rightmost, tenant-styled). */
  readonly showSaveAction = input(true, { transform: booleanAttribute });

  /** Disable Save while a save round-trip is in flight. */
  readonly saving = input(false, { transform: booleanAttribute });

  /** i18n key for the Save button label. Screens typically pass
   *  `'common_create'` in create mode and `'common_save'` in edit. */
  readonly saveLabelKey = input<string>('common_save');

  /** Most actions (Save included) kept inline on a phone; more than this
   *  moves all but Save into the overflow menu. Desktop and tablet never
   *  overflow. */
  readonly overflowAfter = input(3, { transform: (v: number | string) => Number(v) });

  /** Render the back arrow to the list when the context offers one
   *  (`context.backToList`). */
  readonly showBackAction = input(true, { transform: booleanAttribute });

  /** i18n key naming the back arrow (its accessible name and tooltip),
   *  e.g. `'carriers_back_to_list'` for "Retour aux transporteurs". */
  readonly backLabelKey = input<string>('common_back_to_list');

  private readonly viewport = inject(EfViewportService);

  /* ── Outputs ────────────────────────────────────────────────── */

  /** Fired when a `customActions` button is clicked. The toast
   *  service or screen handler should consume `id`. The `command`
   *  callback on the action is also invoked. */
  readonly customAction = output<EfDetailToolbarAction>();

  readonly print = output<void>();
  readonly duplicate = output<void>();
  readonly delete = output<void>();
  readonly save = output<void>();

  /* ── Computed visibility ────────────────────────────────────── */

  /** Custom actions after permission + `visible` filtering. */
  readonly visibleCustomActions = computed<
    ReadonlyArray<EfDetailToolbarAction>
  >(() => {
    const ctx = this.context();
    const canWrite = this.canWrite();
    return this.customActions().filter((a) =>
      this.isCustomVisible(a, ctx, canWrite),
    );
  });

  /** The back arrow shows: a list to go back to, and not switched off. */
  readonly showBack = computed(
    () => this.showBackAction() && !!this.context()?.backToList,
  );

  readonly canPrint = computed(() =>
    this.checkStandard(this.showPrintAction(), Permissions.Print),
  );
  readonly canDuplicate = computed(() =>
    this.checkStandard(this.showDuplicateAction(), Permissions.Duplicate),
  );
  readonly canDelete = computed(() =>
    this.checkStandard(this.showDeleteAction(), Permissions.Delete),
  );
  /** The bound screen's write state; `true` when unknown (no context,
   *  or a context no detail abstract has stamped), which keeps the
   *  toolbar's behaviour for those callers what it always was. */
  readonly canWrite = computed(
    () => this.context()?.canWrite?.() ?? true,
  );

  readonly canSave = computed(
    () => this.showSaveAction() && this.canWrite(),
  );

  readonly hasStandardActions = computed(
    () =>
      this.canPrint() ||
      this.canDuplicate() ||
      this.canDelete() ||
      this.canSave(),
  );
  readonly hasCustomActions = computed(
    () => this.visibleCustomActions().length > 0,
  );

  /** The phone is showing the overflow menu instead of inline buttons. */
  readonly overflowing = computed(() => {
    if (!this.viewport.isMobile()) return false;
    const total =
      this.visibleCustomActions().length +
      [this.canPrint(), this.canDuplicate(), this.canDelete(), this.canSave()].filter(Boolean).length;
    return total > this.overflowAfter();
  });

  /** Visible custom actions that stay inline on a phone even when the rest overflow. */
  readonly keptInView = computed<ReadonlyArray<EfDetailToolbarAction>>(() =>
    this.visibleCustomActions().filter((a) => a.keepInView),
  );

  /** Everything but Save and the keepInView actions, as menu items, in toolbar order. */
  readonly overflowItems = computed<ReadonlyArray<EfRowAction>>(() => {
    const items: EfRowAction[] = this.visibleCustomActions().filter((a) => !a.keepInView).map((a, i) => ({
      id: `custom-${a.id ?? i}`,
      labelKey: a.labelKey,
      label: a.label,
      icon: a.icon,
      disabled: !!a.disabled,
      reasonKey: a.disabled ? (a.disabledReasonKey ?? a.tooltipKey) : undefined,
      severity: a.severity === 'danger' ? 'danger' : 'default',
      kb: a.kb,
      command: () => this.onCustomClick(a),
    }));
    const standard: EfRowAction[] = [];
    if (this.canPrint())
      standard.push({ id: 'toolbar-print', labelKey: 'common_print', icon: 'pi pi-print', command: () => this.print.emit() });
    if (this.canDuplicate())
      standard.push({ id: 'toolbar-duplicate', labelKey: 'common_duplicate', icon: 'pi pi-clone', command: () => this.duplicate.emit() });
    if (this.canDelete())
      standard.push({ id: 'toolbar-delete', labelKey: 'common_delete', icon: 'pi pi-trash', severity: 'danger', command: () => this.delete.emit() });
    if (items.length && standard.length) items.push({ separator: true });
    return [...items, ...standard];
  });

  /** Whether the `|` separator should render — both groups present. */
  readonly showSeparator = computed(
    () => this.hasCustomActions() && this.hasStandardActions(),
  );

  /* ── Wrap of the standard group ─────────────────────────────── */

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  /** The standard group (separator, Print … Save) starts a row of its own,
   *  below the custom actions: its leading separator would separate nothing. */
  readonly standardWrapped = signal(false);

  constructor() {
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const right = this.host.nativeElement.querySelector('.right');
      if (!right) return;
      const observer = new ResizeObserver(() => this.measureWrap());
      observer.observe(right);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  /** Compares the standard group's row with the first item of the right
   *  group. Public for specs: jsdom lays nothing out. */
  measureWrap(): void {
    const right = this.host.nativeElement.querySelector('.right');
    const std = right?.querySelector(':scope > .std');
    const first = right?.firstElementChild;
    const wrapped =
      !!std && !!first && first !== std && std.getBoundingClientRect().top > first.getBoundingClientRect().top + 1;
    if (wrapped !== this.standardWrapped()) this.standardWrapped.set(wrapped);
  }

  /* ── Click bridge ───────────────────────────────────────────── */

  onBack(): void {
    this.context()?.backToList?.();
  }

  onCustomClick(action: EfDetailToolbarAction): void {
    if (action.disabled) return;
    action.command?.();
    this.customAction.emit(action);
  }

  /** Key of the `title` on the wrapper around a disabled inline action:
   *  PrimeNG shows no tooltip on a disabled button, so the reason would
   *  otherwise be lost on desktop. Only for actions that declare a
   *  `tooltipKey`, so screens that never set one render as before. */
  disabledTitleKey(action: EfDetailToolbarAction): string | undefined {
    if (!action.disabled || !action.tooltipKey) return undefined;
    return action.disabledReasonKey ?? action.tooltipKey;
  }

  /* ── Internals ──────────────────────────────────────────────── */

  private isCustomVisible(
    action: EfDetailToolbarAction,
    ctx: ScreenContext | undefined,
    canWrite: boolean,
  ): boolean {
    if (action.visible === false) return false;
    if (action.requiresWrite && !canWrite) return false;
    if (action.permission && ctx && !ctx.isGranted(action.permission))
      return false;
    return true;
  }

  /** Standard action visibility: `show*Action` flag AND permission
   *  granted by `context` (or no context bound). */
  private checkStandard(
    flag: boolean,
    perm:
      | Permissions.Duplicate
      | Permissions.Print
      | Permissions.Delete,
  ): boolean {
    if (!flag) return false;
    const ctx = this.context();
    if (!ctx) return true;
    switch (perm) {
      case Permissions.Print:
        return ctx.hasPrintPermission;
      case Permissions.Duplicate:
        // A duplicate is saved through create, and duplicate() refuses
        // without Create; showing it on Duplicate alone gave a dead button.
        return ctx.hasDuplicatePermission && ctx.hasCreatePermission;
      case Permissions.Delete:
        return ctx.hasDeletePermission;
    }
  }

  /** Stable trackBy across renders. */
  trackByAction = (i: number, a: EfDetailToolbarAction): unknown =>
    a.id ?? a.labelKey ?? a.label ?? i;
}
