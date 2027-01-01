import { Signal, signal } from '@angular/core';

/** One section the spy follows: its id (also the URL fragment) and its element. */
export interface EfScrollSpyTarget {
    id: string;
    element: HTMLElement;
}

export interface EfScrollSpyOptions {
    /** Breathing room (px) between the sticky chrome and a section scrolled into place. */
    offset: () => number;
    /** The sticky chrome a section must clear, looked up inside the scroll container. */
    stickySelector: () => string;
    /** Extra height pinned above the content (a chip bar, the phone outline bar). */
    extraHead?: () => number;
    /** Keep `#id` in the address, written with `history.replaceState` (no history entry). */
    updateUrl: () => boolean;
    /** A sentinel after the last section: seeing it means the bottom is reached. */
    endElement?: () => HTMLElement | null | undefined;
    /** Called synchronously each time the active id changes. */
    onActiveChange?: (id: string) => void;
}

/** How long a click keeps the scrollspy quiet when the browser never fires `scrollend`. */
const CLICK_LOCK_MS = 1000;
/** How long a URL fragment keeps re-aiming at its section while the screen's data loads. */
const HASH_SETTLE_MS = 3000;

/**
 * The scrollspy engine shared by `ef-section-nav` and `ef-page-outline`.
 * It knows nothing of how the list is drawn: it follows a set of targets
 * inside the host's scroll container and says which one is being read.
 *
 * - The active target is the last whose top has passed the reading line,
 *   just under the sticky chrome; at the bottom of the scroller the last
 *   target wins, however short it is.
 * - `go(id)` scrolls a target under the chrome (instantly under
 *   `prefers-reduced-motion`), highlights it at once, focuses it, and locks
 *   the spy until the scroll ends (`scrollend`, a wheel, a touch, or a 1s
 *   fallback), so the sections it passes never take the highlight.
 * - A URL fragment naming a target is honoured on `connect()`, and keeps
 *   being aimed at for a few seconds while late sections render.
 *
 * Scroll container: the closest `.ef-app-main__content` (the shell's
 * scroller), else the nearest scrolling ancestor, else the viewport.
 *
 * The constructor only stores its arguments; call `connect()` once the host
 * is in the DOM (from `afterNextRender`), and `destroy()` with the host.
 */
export class EfScrollSpy {
    private readonly _active = signal<string | null>(null);
    private readonly _stickyTop = signal(0);

    /** Id of the target being read. */
    readonly active: Signal<string | null> = this._active.asReadonly();
    /** CSS `top` (px) that pins a list right under the sticky chrome. */
    readonly stickyTop: Signal<number> = this._stickyTop.asReadonly();

    private targets: readonly EfScrollSpyTarget[] = [];
    private root: HTMLElement | null = null;
    private chrome: HTMLElement | null = null;
    private spy: IntersectionObserver | null = null;
    private endSpy: IntersectionObserver | null = null;
    private resize: ResizeObserver | null = null;
    private connected = false;
    private destroyed = false;
    private readonly cleanups: (() => void)[] = [];

    /** True while a click-driven scroll runs: passing sections must not take the highlight. */
    private locked = false;
    private unlock: (() => void) | null = null;
    /** Target id from the URL fragment, re-aimed at while the content still moves. */
    private pendingHash: string | null = null;

    constructor(
        private readonly host: HTMLElement,
        private readonly doc: Document,
        private readonly options: EfScrollSpyOptions,
    ) {}

    /** Replaces the followed targets, in document order. New ones are observed at once. */
    setTargets(targets: readonly EfScrollSpyTarget[]): void {
        this.targets = targets;
        if (!this.connected) return;
        this.observeAll();
        if (!this.applyPendingHash()) this.recompute();
    }

    /** Finds the scroller and the chrome, starts observing, and honours the fragment. */
    connect(): void {
        if (this.connected || this.destroyed) return;
        const win = this.doc.defaultView;
        this.root = this.findRoot();
        this.chrome = (this.root ?? this.doc.body).querySelector<HTMLElement>(this.options.stickySelector());
        this.measureChrome();

        if (win && 'ResizeObserver' in win) {
            this.resize = new ResizeObserver(() => {
                this.measureChrome();
                this.createSpy();
                this.applyPendingHash();
            });
            if (this.chrome) this.resize.observe(this.chrome);
            if (this.root) this.resize.observe(this.root);
            this.resize.observe(this.host);
        }

        this.connected = true;
        this.createSpy();
        this.createEndSpy();

        const target = this.root ?? win;
        const release = () => {
            this.pendingHash = null;
        };
        // A user scroll stops re-aiming at the fragment.
        for (const type of ['wheel', 'touchstart', 'keydown'] as const) {
            target?.addEventListener(type, release, { passive: true });
            this.cleanups.push(() => target?.removeEventListener(type, release));
        }

        // A target behind an @if (the history, once data loads) may not exist
        // yet: the fragment waits, and setTargets aims at it when it comes.
        const hash = win?.location.hash.replace(/^#/, '');
        if (hash) {
            this.pendingHash = hash;
            const timer = win?.setTimeout(() => (this.pendingHash = null), HASH_SETTLE_MS);
            this.cleanups.push(() => win?.clearTimeout(timer));
        }
        if (!this.applyPendingHash()) this.recompute();
    }

    /** Scrolls to a target and highlights it at once; the spy waits until the scroll ends. */
    go(id: string): void {
        const target = this.targets.find((t) => t.id === id);
        if (!target) return;
        this.pendingHash = null;
        // Highlight before locking, so the fragment is written for the click.
        this.setActive(id);
        this.lock();
        this.scrollTo(target.element, reducedMotion(this.doc) ? 'auto' : 'smooth');
        target.element.focus({ preventScroll: true });
    }

    /** Re-reads which target is being read. Called by the observers. */
    recompute(): void {
        if (this.locked || this.destroyed) return;
        const list = this.targets;
        if (!list.length) return;
        const m = this.metrics();

        // A short last section never reaches the reading line: at the bottom it is the one read.
        if (m.scrollTop > 0 && m.scrollTop + m.clientHeight >= m.scrollHeight - 2) {
            this.setActive(list[list.length - 1].id);
            return;
        }

        const head = this.headOffset();
        const line = m.top + head + Math.min(120, Math.max(0, m.clientHeight - head) * 0.25);
        let current = list[0].id;
        for (const t of list) {
            if (t.element.getBoundingClientRect().top <= line) current = t.id;
        }
        this.setActive(current);
    }

    /** Disconnects every observer and listener. */
    destroy(): void {
        this.destroyed = true;
        this.spy?.disconnect();
        this.endSpy?.disconnect();
        this.resize?.disconnect();
        this.unlock?.();
        for (const c of this.cleanups.splice(0)) c();
    }

    /* ── Setup ─────────────────────────────────────────────────── */

    private findRoot(): HTMLElement | null {
        const shell = this.host.closest<HTMLElement>('.ef-app-main__content');
        if (shell) return shell;
        const win = this.doc.defaultView;
        for (let el = this.host.parentElement; el && el !== this.doc.body; el = el.parentElement) {
            const overflowY = win?.getComputedStyle(el).overflowY;
            if (overflowY === 'auto' || overflowY === 'scroll') return el;
        }
        return null;
    }

    /** The reading band: a one-pixel line under the sticky chrome; a section crossing it fires. */
    private createSpy(): void {
        const win = this.doc.defaultView;
        if (!this.connected || this.destroyed || !win || !('IntersectionObserver' in win)) return;
        this.spy?.disconnect();
        const m = this.metrics();
        const head = this.headOffset();
        const below = Math.max(0, m.clientHeight - head - 1);
        this.spy = new IntersectionObserver(() => this.recompute(), {
            root: this.root,
            rootMargin: `-${Math.round(head)}px 0px -${Math.round(below)}px 0px`,
            threshold: [0, 1],
        });
        this.observeAll();
    }

    /** The end of the content entering view means the bottom is reached. */
    private createEndSpy(): void {
        const win = this.doc.defaultView;
        const end = this.options.endElement?.();
        if (!win || !end || !('IntersectionObserver' in win)) return;
        this.endSpy = new IntersectionObserver(() => this.recompute(), { root: this.root, threshold: [0, 1] });
        this.endSpy.observe(end);
    }

    private observeAll(): void {
        if (!this.spy) return;
        this.spy.disconnect();
        for (const t of this.targets) this.spy.observe(t.element);
    }

    /* ── Geometry ──────────────────────────────────────────────── */

    private metrics() {
        const win = this.doc.defaultView;
        if (this.root) {
            return {
                top: this.root.getBoundingClientRect().top,
                scrollTop: this.root.scrollTop,
                clientHeight: this.root.clientHeight,
                scrollHeight: this.root.scrollHeight,
            };
        }
        const docEl = this.doc.documentElement;
        return { top: 0, scrollTop: win?.scrollY ?? 0, clientHeight: win?.innerHeight ?? 0, scrollHeight: docEl.scrollHeight };
    }

    /** Height the sticky chrome covers at the top of the scrollport, plus any extra head and the gap. */
    private headOffset(): number {
        const chrome = this.chrome?.offsetHeight ?? 0;
        return chrome + (this.options.extraHead?.() ?? 0) + this.options.offset();
    }

    /**
     * A sticky `top` counts from the scroller's content box, below its padding.
     * The toolbar pins flush at the scrollport top by cancelling the padding
     * (see `.detail-toolbar`) and the list pins under it; with no toolbar the
     * list cancels the padding itself, or scrolled content shows above it.
     */
    private measureChrome(): void {
        const win = this.doc.defaultView;
        const padTop = this.root && win ? parseFloat(win.getComputedStyle(this.root).paddingTop) || 0 : 0;
        const height = Math.max(0, this.chrome?.offsetHeight ?? 0);
        this._stickyTop.set(height - padTop);
    }

    private scrollTo(el: HTMLElement, behavior: ScrollBehavior): void {
        const m = this.metrics();
        const top = Math.max(0, el.getBoundingClientRect().top - m.top + m.scrollTop - this.headOffset());
        const target = this.root ?? this.doc.defaultView;
        if (target && typeof target.scrollTo === 'function') target.scrollTo({ top, behavior });
    }

    /** Aims at the fragment's target if it exists; true when it did. */
    private applyPendingHash(): boolean {
        const id = this.pendingHash;
        if (!id) return false;
        const target = this.targets.find((t) => t.id === id);
        if (!target) return false;
        this.setActive(id);
        this.scrollTo(target.element, 'auto');
        return true;
    }

    /* ── State ─────────────────────────────────────────────────── */

    private setActive(id: string): void {
        if (this._active() === id) return;
        this._active.set(id);
        this.options.onActiveChange?.(id);
        if (this.options.updateUrl() && !this.locked) this.writeHash(id);
    }

    /** Freezes the spy until the click's scroll ends (or the user takes over). */
    private lock(): void {
        this.unlock?.();
        this.locked = true;
        const win = this.doc.defaultView;
        const target: EventTarget | null = this.root ?? win;
        const release = () => {
            this.locked = false;
            win?.clearTimeout(timer);
            for (const type of ['scrollend', 'wheel', 'touchstart'] as const) target?.removeEventListener(type, release);
            this.unlock = null;
            // No recompute here: at the bottom of the page, the clicked target would lose to the last one.
        };
        const timer = win?.setTimeout(release, CLICK_LOCK_MS);
        for (const type of ['scrollend', 'wheel', 'touchstart'] as const) target?.addEventListener(type, release, { passive: true });
        this.unlock = release;
    }

    private writeHash(id: string): void {
        const win = this.doc.defaultView;
        if (!win) return;
        const { pathname, search } = win.location;
        win.history.replaceState(win.history.state, '', `${pathname}${search}#${id}`);
    }
}

/** True when the user asked for less motion. */
export function reducedMotion(doc: Document): boolean {
    const win = doc.defaultView;
    return !!win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
