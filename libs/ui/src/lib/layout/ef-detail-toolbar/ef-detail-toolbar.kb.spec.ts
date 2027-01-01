import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { EfSearchToolbarComponent } from '../ef-search-toolbar/ef-search-toolbar.component';
import { EfDetailToolbarComponent } from './ef-detail-toolbar.component';
import { EfDetailToolbarAction } from './ef-detail-toolbar.types';

/**
 * The staff knowledge base points its screenshots at an action through
 * `kb`, drawn as `data-kb` on the element the user clicks: the visible
 * button, or the menu item once a phone moves the action into the overflow
 * menu. No `kb`, no attribute.
 */
describe('toolbar actions carry their knowledge-base anchor (kb)', () => {
  function viewport(mobile: boolean) {
    return {
      provide: EfViewportService,
      useValue: {
        current: signal(mobile ? 'mobile' : 'desktop'),
        isMobile: signal(mobile),
        isTablet: signal(false),
        isDesktop: signal(!mobile),
      },
    };
  }

  async function detail(mobile: boolean, actions: EfDetailToolbarAction[]) {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [EfDetailToolbarComponent, TranslateModule.forRoot()],
      providers: [viewport(mobile)],
    }).compileComponents();
    const fixture = TestBed.createComponent(EfDetailToolbarComponent);
    fixture.componentRef.setInput('customActions', actions);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  /** The clickable element named by a kb anchor, and how many carry it. */
  const anchored = (el: HTMLElement, kb: string) => Array.from(el.querySelectorAll(`[data-kb="${kb}"]`));

  it('renders data-kb on the clicked button of an action with kb, none without', async () => {
    const { el } = await detail(false, [
      { id: 'ship', labelKey: 'ship', kb: 'order-ship' },
      { id: 'print-label', labelKey: 'print_label' },
    ]);
    const hits = anchored(el, 'order-ship');
    expect(hits.length).toBe(1);
    expect(hits[0].tagName).toBe('BUTTON');
    expect(hits[0].textContent?.trim()).toBe('ship');
    expect(el.querySelectorAll('[data-kb]').length).toBe(1);
  });

  it('on a phone, the overflow menu item and the keepInView button carry data-kb', async () => {
    const { fixture, el } = await detail(true, [
      { id: 'next', labelKey: 'next', kb: 'order-next', keepInView: true },
      { id: 'a', labelKey: 'a', kb: 'order-archive' },
      { id: 'b', labelKey: 'b' },
      { id: 'c', labelKey: 'c' },
    ]);
    const inline = anchored(el, 'order-next');
    expect(inline.length).toBe(1);
    expect(inline[0].tagName).toBe('BUTTON');
    el.querySelector<HTMLButtonElement>('.row-actions__trigger')?.click();
    fixture.detectChanges();
    const item = anchored(el, 'order-archive');
    expect(item.length).toBe(1);
    expect(item[0].classList).toContain('row-actions__item');
    expect(el.querySelectorAll('.row-actions__item[data-kb]').length).toBe(1);
  });

  it('ef-search-toolbar actions carry data-kb too', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({ imports: [EfSearchToolbarComponent, TranslateModule.forRoot()] }).compileComponents();
    const fixture = TestBed.createComponent(EfSearchToolbarComponent);
    fixture.componentRef.setInput('customActions', [{ id: 'imp', labelKey: 'import', kb: 'clients-import' }, { id: 'x', labelKey: 'x' }]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const hits = anchored(el, 'clients-import');
    expect(hits.length).toBe(1);
    expect(hits[0].tagName).toBe('BUTTON');
    expect(el.querySelectorAll('[data-kb]').length).toBe(1);
  });
});
