/**
 * Bring a navigation list's selected entry into view inside its own scroller.
 *
 * Not `Element.scrollIntoView()`: that also scrolls every scrollable ancestor,
 * the page included, so opening a screen could shift the content beside the
 * menu. This moves only `container`, and only when the entry is not already
 * fully visible, so a click on an entry the user can see never moves the list.
 * The entry lands in the middle of the scroller, which leaves its neighbours
 * visible on both sides.
 *
 * Returns false when there is nothing to do yet (no container, no selected
 * entry, or a container with no width or height, such as a folded panel), so the
 * caller can keep treating the next attempt as the first paint.
 */
export function scrollActiveIntoView(
    container: HTMLElement | null | undefined,
    selector: string,
    behavior: ScrollBehavior,
): boolean {
    if (!container) return false;
    const item = container.querySelector<HTMLElement>(selector);
    if (!item) return false;

    const box = container.getBoundingClientRect();
    // A folded side panel keeps its height but goes to width 0.
    if (box.height === 0 || box.width === 0) return false;
    const rect = item.getBoundingClientRect();

    const margin = 8;
    if (rect.top >= box.top + margin && rect.bottom <= box.bottom - margin) return true;

    const top = Math.max(0, container.scrollTop + (rect.top - box.top) - (box.height - rect.height) / 2);
    if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top, behavior });
    } else {
        container.scrollTop = top;
    }
    return true;
}

/** Smooth unless the user asked the system for reduced motion. */
export function navScrollBehavior(): ScrollBehavior {
    const reduce =
        typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    return reduce ? 'auto' : 'smooth';
}
