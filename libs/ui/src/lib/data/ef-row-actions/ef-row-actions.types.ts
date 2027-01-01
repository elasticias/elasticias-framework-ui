import { Permissions } from '@elasticias/types';

/**
 * Declarative row-action item consumed by `ef-row-actions`.
 *
 * The component renders a native Comptoir-styled popup (no PrimeNG
 * Menu) so the design — kbd hint, danger tone, divider, ink-active
 * trigger when open — matches the prototype 1:1.
 *
 * Use `command` for actions, `separator: true` for a divider line.
 */
export interface EfRowAction {
    /** Stable identifier for trackBy / tests. */
    id?: string;

    /** Translation key — preferred. */
    labelKey?: string;
    /** Direct label — used only when `labelKey` is empty. */
    label?: string;

    /** PrimeIcons class (e.g. `'pi pi-pencil'`). */
    icon?: string;

    /** Optional keyboard-shortcut hint shown right-aligned (e.g. `'↵'`, `'E'`, `'⌘D'`). */
    kbd?: string;

    /** Tone: `'danger'` styles destructive items in the cancelled palette. */
    severity?: 'default' | 'danger';

    /** Render a divider in this slot — all other fields ignored. */
    separator?: boolean;

    /** Disable without removing. The item stays focusable and is exposed
     *  as `aria-disabled`, so a keyboard user can land on it and read why. */
    disabled?: boolean;

    /** Translation key saying why the item is disabled. Shown under the
     *  label, as its tooltip, and as its `aria-describedby`. */
    reasonKey?: string;

    /**
     * Hide the item explicitly. Combined with `permission` and any
     * caller-supplied filter; defaults to `true` (visible).
     */
    visible?: boolean;

    /**
     * If set, the item is hidden unless the bound `ScreenContext`
     * grants this permission, or every permission in the array (e.g.
     * Duplicate needs `[Duplicate, Create]`, since a duplicate is saved
     * through create). Items with no `permission` always show.
     */
    permission?: Permissions | ReadonlyArray<Permissions>;

    /** Knowledge-base anchor, written as `data-kb` on the menu item the user
     *  clicks, so a staff guide can point a screenshot at it. No visual effect. */
    kb?: string;

    /** Click handler. The container handles closing the popup. */
    command?: () => void;
}
