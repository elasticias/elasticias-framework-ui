import { Directive, ElementRef, computed, inject, input } from '@angular/core';
import { EfCardComponent } from '../ef-card/ef-card.component';

/**
 * Marks one section of a long page for `<ef-page-outline>`. Put it on the
 * section's outer element (an `ef-card`, a guide step, a plain wrapper):
 *
 * ```html
 * <ef-card efOutlineSection="rules" titleKey="carrier_rules_title">…</ef-card>
 * <article efOutlineSection="step-2" [outlineLabel]="step.title" outlineLevel="2">…</article>
 * ```
 *
 * The outline item reads `outlineLabel` (text already resolved, for guide
 * content that comes from data), else the translation of `outlineLabelKey`,
 * else the host ef-card's `titleKey`. `outlineLevel` 2 indents the item.
 *
 * The host gets the DOM id `ef-outline-<id>` (prefixed so it never collides
 * with a control's name or id) and `tabindex="-1"`, so focus can follow a
 * pick in the outline.
 */
@Directive({
    selector: '[efOutlineSection]',
    standalone: true,
    host: {
        '[attr.id]': 'domId()',
        '[attr.data-ef-outline-section]': 'id()',
        tabindex: '-1',
        class: 'ef-outline-section',
    },
})
export class EfOutlineSectionDirective {
    /** Stable section id, unique on the page; also the URL fragment. */
    readonly id = input.required<string>({ alias: 'efOutlineSection' });
    /** Translation key of the outline item. Defaults to the host ef-card's `titleKey`. */
    readonly outlineLabelKey = input<string>('');
    /** Already translated label; wins over `outlineLabelKey`. */
    readonly outlineLabel = input<string | null | undefined>('');
    /** 1 for a section, 2 for a sub-section (indented). */
    readonly outlineLevel = input<1 | 2, 1 | 2 | '1' | '2' | number | string>(1, {
        transform: (v) => (Number(v) === 2 ? 2 : 1),
    });

    /** The section element the outline scrolls to and observes. */
    readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    private readonly card = inject(EfCardComponent, { optional: true, self: true });

    readonly domId = computed(() => `ef-outline-${this.id()}`);
    readonly resolvedLabelKey = computed(() => this.outlineLabelKey() || this.card?.titleKey() || this.id());
}
