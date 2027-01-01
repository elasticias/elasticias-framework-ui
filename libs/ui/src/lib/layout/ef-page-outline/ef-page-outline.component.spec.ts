import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compile } from 'sass';
import postcss from 'postcss';
import { EfCardComponent } from '../ef-card/ef-card.component';
import { EfPageOutlineComponent, EfOutlineItem } from './ef-page-outline.component';
import { EfOutlineSectionDirective } from './ef-outline-section.directive';

/**
 * jsdom has no IntersectionObserver, lays nothing out and has no scrollTo,
 * so the observer is a recorder whose callback the test fires, the section
 * tops are stubbed rects, and the scroller's scrollTo is a spy. Sizes and
 * ellipsis cannot be measured here, so those read the compiled stylesheet.
 */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets: Element[] = [];
  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
  observe(el: Element) { this.targets.push(el); }
  unobserve() { /* unused */ }
  disconnect() { this.targets.length = 0; }
  takeRecords() { return []; }
  fire() { this.callback([], this as unknown as IntersectionObserver); }
}

const STEPS = ['summary', 'before', 'prepare', 'check', 'label', 'courier', 'incident', 'quiz'];

@Component({
  standalone: true,
  imports: [EfPageOutlineComponent, EfOutlineSectionDirective, EfCardComponent],
  template: `
    <div class="ef-app-main__content">
      <div class="detail-toolbar">toolbar</div>
      <ef-page-outline [completed]="completed()" [progress]="progress()" [compact]="compact()">
        <ef-card efOutlineSection="summary" titleKey="step_summary"></ef-card>
        <section efOutlineSection="before" outlineLabelKey="step_before"></section>
        <section efOutlineSection="prepare" outlineLabel="1. Préparer la commande"></section>
        <section efOutlineSection="check" [outlineLabel]="longLabel()"></section>
        <section efOutlineSection="label" outlineLabel="3. Imprimer l'étiquette" outlineLevel="2"></section>
        <section efOutlineSection="courier" outlineLabel="4. Laisser le coursier scanner"></section>
        <section efOutlineSection="incident" outlineLabel="Incident et bouton « Vu »"></section>
        <section efOutlineSection="quiz" outlineLabel="Vérifiez vos acquis"></section>
      </ef-page-outline>
    </div>
  `,
})
class Host {
  readonly completed = signal<ReadonlySet<string> | null>(null);
  readonly progress = signal<{ done: number; total: number } | null>(null);
  readonly compact = signal(false);
  readonly longLabel = signal('2. Vérifier le colis');
}

@Component({
  standalone: true,
  imports: [EfPageOutlineComponent],
  template: `
    <div class="ef-app-main__content">
      <div class="detail-toolbar">toolbar</div>
      <ef-page-outline [items]="items">
        <article id="ef-outline-intro">intro</article>
        <article id="ef-outline-steps">steps</article>
      </ef-page-outline>
    </div>
  `,
})
class ItemsHost {
  readonly items: EfOutlineItem[] = [
    { id: 'intro', label: 'Introduction' },
    { id: 'steps', labelKey: 'step_before', level: 2 },
  ];
}

@Component({
  standalone: true,
  imports: [EfPageOutlineComponent, EfOutlineSectionDirective],
  template: `
    <div class="ef-app-main__content">
      <ef-page-outline [progress]="{ done: 2, total: 5 }" progressLabelKey="guide_progress_label">
        <section efOutlineSection="summary" outlineLabel="Résumé"></section>
      </ef-page-outline>
    </div>
  `,
})
class LabelHost {}

function setViewport(width: 'phone' | 'tablet' | 'desktop') {
  const matches = (q: string) =>
    (width === 'phone' && q === '(max-width: 767px)') ||
    (width === 'tablet' && q.includes('min-width: 768px')) ||
    (width === 'desktop' && q === '(min-width: 1280px)');
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: matches(q),
    media: q,
    addEventListener() { /* static */ },
    removeEventListener() { /* static */ },
  }));
}

function setup<T>(host: new () => T, viewport: 'phone' | 'tablet' | 'desktop' = 'desktop') {
  setViewport(viewport);
  TestBed.configureTestingModule({ imports: [host, TranslateModule.forRoot()] });
  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('fr', {
    page_outline_title: 'Dans cette page',
    page_outline_progress: '{{done}} sur {{total}}',
    page_outline_done: 'terminé',
    page_outline_open: 'Ouvrir le sommaire',
    page_outline_progress_label: 'Votre progression',
    guide_progress_label: 'Progression du guide',
    step_summary: 'Résumé',
    step_before: 'Avant de commencer',
  });
  translate.use('fr');

  const fixture = TestBed.createComponent(host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const root = el.querySelector('.ef-app-main__content') as HTMLElement;
  Object.defineProperty(root, 'scrollTop', { value: 100, configurable: true });
  Object.defineProperty(root, 'clientHeight', { value: 600, configurable: true });
  Object.defineProperty(root, 'scrollHeight', { value: 5000, configurable: true });
  const scrollTo = vi.fn();
  root.scrollTo = scrollTo as unknown as typeof root.scrollTo;

  const place = (tops: Record<string, number>) => {
    for (const [id, top] of Object.entries(tops)) {
      const section = el.querySelector(`#ef-outline-${id}`) as HTMLElement;
      section.getBoundingClientRect = () => ({ top, bottom: top + 300, left: 0, right: 800, width: 800, height: 300, x: 0, y: top, toJSON() { return {}; } });
    }
  };
  const spy = () => FakeIntersectionObserver.instances.filter((o) => o.targets.some((t) => t.id.startsWith('ef-outline-'))).at(-1) as FakeIntersectionObserver;
  const links = () => Array.from(el.querySelectorAll<HTMLAnchorElement>('a.ef-page-outline__item'));
  const link = (id: string) => el.querySelector(`a[data-outline="${id}"]`) as HTMLAnchorElement;
  return { fixture, el, root, scrollTo, place, spy, links, link };
}

/** Puts every section below the reading line, then the given one just above it. */
function readAt(place: (t: Record<string, number>) => void, id: string) {
  const tops: Record<string, number> = {};
  const at = STEPS.indexOf(id);
  STEPS.forEach((s, i) => (tops[s] = (i - at) * 400 + 20));
  place(tops);
}

const scssPath = resolve(__dirname, 'ef-page-outline.component.scss');
const css = () => postcss.parse(compile(scssPath).css);
/** The last value of `prop` on a rule whose selector list contains `selector`, outside any media query. */
function decl(selector: string, prop: string): string | undefined {
  let found: string | undefined;
  css().walkRules((r) => {
    if (r.parent?.type !== 'root' || !r.selectors.includes(selector)) return;
    r.walkDecls(prop, (d) => { if (d.parent === r) found = d.value; });
  });
  return found;
}

beforeEach(() => {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe('ef-page-outline', () => {
  it('renders a nav with aria-label and one link per section in document order', () => {
    const { el, links } = setup(Host);
    const navs = el.querySelectorAll('nav');
    expect(navs.length).toBe(1);
    expect(navs[0].getAttribute('aria-label')).toBe('Dans cette page');
    // Before the content in the DOM, so it is reached first.
    expect(navs[0].compareDocumentPosition(el.querySelector('#ef-outline-summary') as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(links().map((a) => a.querySelector('.ef-page-outline__label')?.textContent?.trim())).toEqual([
      'Résumé',
      'Avant de commencer',
      '1. Préparer la commande',
      '2. Vérifier le colis',
      "3. Imprimer l'étiquette",
      '4. Laisser le coursier scanner',
      'Incident et bouton « Vu »',
      'Vérifiez vos acquis',
    ]);
    expect(links().map((a) => a.getAttribute('href'))).toEqual(STEPS.map((s) => `#${s}`));
    expect(links()[4].classList).toContain('is-sub');
  });

  it('aria-current="location" on the active item only', () => {
    const { fixture, place, spy, links, link } = setup(Host);
    readAt(place, 'check');
    spy().fire();
    fixture.detectChanges();
    expect(link('check').getAttribute('aria-current')).toBe('location');
    expect(links().filter((a) => a.hasAttribute('aria-current')).length).toBe(1);
    expect(link('check').classList).toContain('is-active');
  });

  it('a done section has a tick with the text "terminé" and no bar unless active', () => {
    const { fixture, place, spy, link } = setup(Host);
    fixture.componentInstance.completed.set(new Set(['summary', 'before', 'check']));
    readAt(place, 'check');
    spy().fire();
    fixture.detectChanges();
    const tick = link('before').querySelector('.ef-page-outline__tick') as HTMLElement;
    expect(tick).not.toBeNull();
    expect(tick.textContent?.trim()).toBe('terminé');
    expect(link('before').classList).not.toContain('is-active');
    expect(link('check').classList).toContain('is-active');
    expect(link('check').querySelector('.ef-page-outline__tick')).not.toBeNull();
    expect(link('prepare').querySelector('.ef-page-outline__tick')).toBeNull();
  });

  it('progress header reads "3 sur 8"; absent progress renders none', () => {
    const { fixture, el } = setup(Host);
    expect(el.querySelector('.ef-page-outline__progress')).toBeNull();
    fixture.componentInstance.progress.set({ done: 3, total: 8 });
    fixture.detectChanges();
    expect(el.querySelector('.ef-page-outline__progress-text')?.textContent?.trim()).toBe('3 sur 8');
    const fill = el.querySelector('.ef-page-outline__track-fill') as HTMLElement;
    expect(fill.style.inlineSize).toBe('37.5%');
  });

  it('progress has a visible label that names the progress bar', () => {
    const { fixture, el } = setup(Host);
    expect(el.querySelector('.ef-page-outline__progress-label')).toBeNull();
    fixture.componentInstance.progress.set({ done: 3, total: 8 });
    fixture.detectChanges();
    const label = el.querySelector('.ef-page-outline__progress-label') as HTMLElement;
    expect(label?.textContent?.trim()).toBe('Votre progression');
    // Above the count, in reading order.
    const count = el.querySelector('.ef-page-outline__progress-text') as HTMLElement;
    expect(label.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const bar = el.querySelector('.ef-page-outline__progress [role="progressbar"]') as HTMLElement;
    expect(bar).not.toBeNull();
    expect(label.id).toBeTruthy();
    expect(bar.getAttribute('aria-labelledby')).toBe(label.id);
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('8');
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuetext')).toBe('3 sur 8');
    expect(bar.hasAttribute('aria-hidden')).toBe(false);
  });

  it('progressLabelKey replaces the label; each outline gets its own label id', () => {
    const a = setup(LabelHost);
    const label = a.el.querySelector('.ef-page-outline__progress-label') as HTMLElement;
    expect(label.textContent?.trim()).toBe('Progression du guide');
    const second = TestBed.createComponent(LabelHost);
    second.detectChanges();
    const other = (second.nativeElement as HTMLElement).querySelector('.ef-page-outline__progress-label') as HTMLElement;
    expect(other.id).toBeTruthy();
    expect(other.id).not.toBe(label.id);
  });

  it('below 1280px renders the sticky bar and opens ef-bottom-sheet with 48px rows', () => {
    const { fixture, el } = setup(Host, 'tablet');
    fixture.componentInstance.progress.set({ done: 3, total: 8 });
    fixture.detectChanges();
    const host = el.querySelector('ef-page-outline') as HTMLElement;
    expect(host.classList).toContain('ef-page-outline--bar');
    expect(el.querySelector('.ef-page-outline__rail')).toBeNull();
    const bar = el.querySelector('button.ef-page-outline__bar') as HTMLButtonElement;
    // Title and progress are two items apart by space, never a typed dot; a
    // real space between them keeps the button's accessible name readable.
    expect(bar.querySelector('.ef-page-outline__kicker-title')?.textContent).toBe('Dans cette page');
    expect(bar.querySelector('.ef-page-outline__kicker-progress')?.textContent).toBe('3 sur 8');
    expect(bar.textContent).toContain('Dans cette page 3 sur 8');
    expect(bar.textContent).not.toContain('·');
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    const sheet = el.querySelector('ef-bottom-sheet') as HTMLElement;
    expect(sheet.classList).not.toContain('is-open');

    bar.click();
    fixture.detectChanges();
    expect(sheet.classList).toContain('is-open');
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    expect(sheet.querySelectorAll('a.ef-page-outline__item').length).toBe(8);
    // The sheet labels its own progress bar; the one inside the bar button stays decorative.
    const sheetLabel = sheet.querySelector('.ef-page-outline__progress-label') as HTMLElement;
    expect(sheetLabel?.textContent?.trim()).toBe('Votre progression');
    expect(sheet.querySelector('[role="progressbar"]')?.getAttribute('aria-labelledby')).toBe(sheetLabel.id);
    expect(bar.querySelector('[role="progressbar"]')).toBeNull();
    expect(decl('.ef-page-outline__panel--sheet .ef-page-outline__item', 'min-height')).toBe('var(--hit-touch, 48px)');
  });

  it('Enter scrolls and focuses the section', () => {
    const { fixture, el, scrollTo, place, link } = setup(Host);
    place({ summary: 0, before: 400, prepare: 800, check: 1200, label: 1600, courier: 2000, incident: 2400, quiz: 2800 });
    // A native link: Enter activates it as a click does (jsdom does not synthesise that click).
    expect(link('courier').tagName).toBe('A');
    expect(link('courier').hasAttribute('href')).toBe(true);
    link('courier').click();
    fixture.detectChanges();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0]).toMatchObject({ top: 2000 + 100 - 12 });
    expect(document.activeElement).toBe(el.querySelector('#ef-outline-courier'));
    expect(link('courier').getAttribute('aria-current')).toBe('location');
  });

  it('a long label stays on one line with an ellipsis in the bar', () => {
    const { fixture, el, place, spy } = setup(Host, 'phone');
    const long = '2. Vérifier le colis avant de le remettre au coursier ExpressRelais du matin';
    fixture.componentInstance.longLabel.set(long);
    fixture.detectChanges();
    readAt(place, 'check');
    spy().fire();
    fixture.detectChanges();
    expect(el.querySelector('.ef-page-outline__current')?.textContent?.trim()).toBe(long);
    expect(decl('.ef-page-outline__current', 'white-space')).toBe('nowrap');
    expect(decl('.ef-page-outline__current', 'overflow')).toBe('hidden');
    expect(decl('.ef-page-outline__current', 'text-overflow')).toBe('ellipsis');
    expect(decl('.ef-page-outline__bar-text', 'min-width')).toBe('0');
  });

  it('items mode spies elements by id', () => {
    const { fixture, el, spy, place, links, link } = setup(ItemsHost);
    fixture.detectChanges();
    expect(links().map((a) => a.querySelector('.ef-page-outline__label')?.textContent?.trim())).toEqual(['Introduction', 'Avant de commencer']);
    expect(spy().targets).toEqual([el.querySelector('#ef-outline-intro'), el.querySelector('#ef-outline-steps')]);
    place({ intro: -400, steps: 30 });
    spy().fire();
    fixture.detectChanges();
    expect(link('steps').getAttribute('aria-current')).toBe('location');
  });

  it('RTL: the rail uses logical properties', () => {
    const source = readFileSync(scssPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(source).not.toMatch(/(^|[;{\s])([a-z-]*-)?(left|right)(-[a-z-]+)?\s*:/m);
    expect(source).not.toMatch(/\b(left|right)\b/);
    expect(source).toContain('border-inline-start');
  });
});
