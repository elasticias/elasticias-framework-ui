import { Permissions } from '@elasticias/types';

/**
 * Declarative custom action consumed by `ef-detail-toolbar`'s
 * `[customActions]` input AND produced by
 * `AbstractDetailScreenV2.getCustomActions()`.
 *
 * Lives in `@elasticias/screens` so the abstract can return arrays
 * of these without a circular dep on `@elasticias/ui`. ef-detail-
 * toolbar consumes the same type via re-export from
 * `@elasticias/ui/.../ef-detail-toolbar.types`.
 *
 * Custom actions render in the toolbar's right group, before the
 * standard `print | duplicate | delete | save` row, separated by
 * a `|` divider when both groups are present.
 */
export interface EfDetailToolbarAction {
    /** Stable identifier for trackBy / tests. */
    id?: string;

    /** Translation key — preferred. */
    labelKey?: string;
    /** Direct label fallback when `labelKey` is empty. */
    label?: string;

    /** PrimeIcons class (e.g. `'pi pi-eye'`). */
    icon?: string;

    /**
     * Visual tone:
     * - `'ghost'`   (default) — outlined paper-alt button
     * - `'primary'`           — ink-active fill
     * - `'tenant'`            — tenant accent fill (use for the
     *                           screen's principal action)
     * - `'danger'`            — ghost styling tinted with
     *                           `--st-cancelled-fg`
     */
    severity?: 'ghost' | 'primary' | 'tenant' | 'danger';

    /**
     * Hide the action regardless of the permission check. Useful for
     * conditional visibility tied to entity state (e.g. only show
     * "Approve" when `entity.status === 'pending'`). Default `true`.
     */
    visible?: boolean;

    /** Disable without removing. */
    disabled?: boolean;

    /** Translation key saying why the action is disabled; shown in the
     *  phone overflow menu under the label and as its description. */
    disabledReasonKey?: string;

    /**
     * Translation key for a hover hint, translated by the toolbar. On desktop
     * and tablet the enabled button shows it as its tooltip (in place of the
     * label). A disabled button gets no tooltip from PrimeNG, so the toolbar
     * puts `disabledReasonKey ?? tooltipKey` in a `title` on a wrapper around
     * it; in the phone overflow menu the same text is the disabled reason.
     * Absent, the toolbar behaves as it did before the key existed.
     */
    tooltipKey?: string;

    /**
     * If set, the action is hidden unless the bound `ScreenContext`
     * grants this permission. Actions with no `permission` always
     * show (subject to `visible`).
     */
    permission?: Permissions;

    /**
     * The action changes the record (approve, cancel, complete, ...).
     * Hidden when the screen cannot write it in its current mode, read from
     * the bound `ScreenContext.canWrite` (set by `AbstractDetailScreenV2`).
     * Independent of `permission`: when both are set, both must pass. A
     * context with no write state (no `canWrite`) leaves the action shown.
     */
    requiresWrite?: boolean;

    /**
     * On a phone, when the actions overflow into the menu, this one stays
     * inline beside Save (a screen's next step, which should never be one
     * tap deeper). Filtering by `visible`, `permission` and `requiresWrite`
     * still applies first. Ignored on tablet and desktop, which never
     * overflow. Keep it to one action: each one kept takes row width.
     */
    keepInView?: boolean;

    /**
     * Knowledge-base anchor for staff guides: rendered as `data-kb` on the
     * element the user clicks (the visible button, or the phone overflow
     * menu item when the action moves there), so a guide screenshot can
     * point at it. No visual effect; absent, no attribute.
     */
    kb?: string;

    /** Click handler. */
    command?: () => void;
}
