import { EfScrollSpy, EfScrollSpyOptions } from './ef-scroll-spy';

/**
 * jsdom has no IntersectionObserver, lays nothing out and has no scrollTo,
 * so the observer is a recorder whose callback the test fires, the target
 * tops are stubbed rects, and the scroller's scrollTo is a spy.
 */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets: Element[] = [];
  disconnected = 0;
  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
  observe(el: Element) { this.targets.push(el); }
  unobserve() { /* unused */ }
  disconnect() { this.targets.length = 0; this.disconnected++; }
  takeRecords() { return []; }
  fire() { this.callback([], this as unknown as IntersectionObserver); }
}

const rect = (top: number) => ({ top, bottom: top + 300, left: 0, right: 800, width: 800, height: 300, x: 0, y: top, toJSON() { return {}; } });

interface SetupLayout {
  /** The scroller's padding-top in px (16 on a phone). */
  padTop?: number;
  /** Height of the sticky toolbar; null renders no toolbar at all. */
  chrome?: number | null;
}

function setup(overrides: Partial<EfScrollSpyOptions> = {}, layout: SetupLayout = {}) {
  const root = document.createElement('div');
  root.className = 'ef-app-main__content';
  if (layout.padTop) root.style.paddingTop = `${layout.padTop}px`;
  const host = document.createElement('div');
  if (layout.chrome !== null) {
    const toolbar = document.createElement('div');
    toolbar.className = 'detail-toolbar';
    // jsdom lays nothing out: offsetHeight is 0 unless stubbed.
    if (layout.chrome) Object.defineProperty(toolbar, 'offsetHeight', { value: layout.chrome, configurable: true });
    root.append(toolbar);
  }
  root.append(host);
  const ids = ['summary', 'steps', 'quiz'];
  const elements = ids.map((id) => {
    const el = document.createElement('section');
    el.id = `ef-outline-${id}`;
    el.tabIndex = -1;
    host.append(el);
    return el;
  });
  const end = document.createElement('div');
  host.append(end);
  document.body.append(root);

  Object.defineProperty(root, 'scrollTop', { value: 100, configurable: true });
  Object.defineProperty(root, 'clientHeight', { value: 600, configurable: true });
  Object.defineProperty(root, 'scrollHeight', { value: 3000, configurable: true });
  const scrollTo = vi.fn();
  root.scrollTo = scrollTo as unknown as typeof root.scrollTo;

  const seen: string[] = [];
  const spy = new EfScrollSpy(host, document, {
    offset: () => 12,
    stickySelector: () => '.detail-toolbar',
    updateUrl: () => false,
    endElement: () => end,
    onActiveChange: (id) => seen.push(id),
    ...overrides,
  });
  spy.setTargets(ids.map((id, i) => ({ id, element: elements[i] })));
  spy.connect();

  const place = (tops: Record<string, number>) => {
    for (const [id, top] of Object.entries(tops)) {
      (document.getElementById(`ef-outline-${id}`) as HTMLElement).getBoundingClientRect = () => rect(top);
    }
  };
  const sectionSpy = () => FakeIntersectionObserver.instances.filter((o) => o.targets.some((t) => t.id.startsWith('ef-outline-'))).at(-1) as FakeIntersectionObserver;
  return { root, spy, scrollTo, place, sectionSpy, seen, end };
}

beforeEach(() => {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
});

describe('EfScrollSpy', () => {
  it('the active target is the last whose top passed the offset', () => {
    const { spy, place, sectionSpy, seen, root } = setup();
    expect(sectionSpy().options?.root).toBe(root);
    place({ summary: -400, steps: 30, quiz: 600 });
    sectionSpy().fire();
    expect(spy.active()).toBe('steps');
    place({ summary: 10, steps: 400, quiz: 900 });
    sectionSpy().fire();
    expect(spy.active()).toBe('summary');
    // The first read at connect saw jsdom's zero rects; then the two scrolls.
    expect(seen.slice(-2)).toEqual(['steps', 'summary']);
  });

  it('the last target wins at the bottom of the scroller', () => {
    const { spy, root, place, sectionSpy } = setup();
    Object.defineProperty(root, 'scrollTop', { value: 500, configurable: true });
    Object.defineProperty(root, 'scrollHeight', { value: 1100, configurable: true });
    place({ summary: -500, steps: -100, quiz: 400 });
    sectionSpy().fire();
    expect(spy.active()).toBe('quiz');
  });

  it('go() locks the spy until scrollend', () => {
    const { spy, root, place, sectionSpy, scrollTo } = setup({ extraHead: () => 40 });
    place({ summary: 0, steps: 500, quiz: 900 });
    spy.go('quiz');
    expect(spy.active()).toBe('quiz');
    // Under the chrome (toolbar 0px in jsdom) + the extra head + the gap.
    expect(scrollTo.mock.calls[0][0]).toMatchObject({ top: 900 + 100 - 40 - 12, behavior: 'smooth' });
    expect(document.activeElement).toBe(document.getElementById('ef-outline-quiz'));

    place({ summary: -300, steps: 20, quiz: 400 });
    sectionSpy().fire();
    expect(spy.active()).toBe('quiz');

    root.dispatchEvent(new Event('scrollend'));
    sectionSpy().fire();
    expect(spy.active()).toBe('steps');
  });

  /*
   * Sticky geometry, measured from the scrollport's top edge. A sticky box
   * with `top: T` in a scroller padded by P pins at P + T; the pinned list
   * (the phone bar, extraHead px tall) therefore ends at P + stickyTop +
   * extraHead. A click lands the section at headOffset (the scrollTo target
   * is the section's offset minus it), which must be `offset` px below
   * that bar, with or without a toolbar.
   */
  describe('sticky top in a padded scroller', () => {
    const PAD = 16;
    const BAR = 40;
    const GAP = 12;
    const SECTION_TOP = 900;
    const SCROLL_TOP = 100;

    function geometry(chrome: number | null) {
      const { spy, place, scrollTo } = setup({ extraHead: () => BAR, offset: () => GAP }, { padTop: PAD, chrome });
      place({ summary: 0, steps: 500, quiz: SECTION_TOP });
      spy.go('quiz');
      const scrolled = scrollTo.mock.calls[0][0].top as number;
      const landing = SECTION_TOP + SCROLL_TOP - scrolled;
      const barBottom = PAD + spy.stickyTop() + BAR;
      return { stickyTop: spy.stickyTop(), landing, barBottom };
    }

    it('with no chrome the list pins flush at the scrollport top (top = -padding)', () => {
      const g = geometry(null);
      expect(g.stickyTop).toBe(-PAD);
      expect(g.barBottom).toBe(BAR);
      // A picked section lands just under the bar, the gap clear of it.
      expect(g.landing - g.barBottom).toBe(GAP);
    });

    it('with a 56px toolbar the list pins right under it', () => {
      const g = geometry(56);
      expect(g.stickyTop).toBe(56 - PAD);
      expect(g.barBottom).toBe(56 + BAR);
      expect(g.landing - g.barBottom).toBe(GAP);
    });

    it('with no padding and no chrome the top is a plain zero', () => {
      const { spy } = setup({}, { chrome: null });
      expect(spy.stickyTop()).toBe(0);
    });
  });

  it('updateUrl writes the fragment without a history entry', () => {
    const { spy, place } = setup({ updateUrl: () => true });
    const before = history.length;
    place({ summary: 0, steps: 500, quiz: 900 });
    spy.go('steps');
    expect(location.hash).toBe('#steps');
    expect(history.length).toBe(before);
  });

  it('destroy disconnects both observers', () => {
    const { spy, end } = setup();
    const sections = FakeIntersectionObserver.instances.filter((o) => o.targets.some((t) => t.id.startsWith('ef-outline-')));
    const endSpy = FakeIntersectionObserver.instances.find((o) => o.targets.includes(end)) as FakeIntersectionObserver;
    expect(endSpy).toBeDefined();
    const live = sections.at(-1) as FakeIntersectionObserver;
    const before = live.disconnected;
    spy.destroy();
    expect(live.disconnected).toBeGreaterThan(before);
    expect(endSpy.disconnected).toBe(1);
  });
});
