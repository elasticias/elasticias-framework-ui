import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { ScreenContext } from '@elasticias/screens';
import { Permissions } from '@elasticias/types';
import { EfDetailToolbarComponent } from './ef-detail-toolbar.component';
import { EfDetailToolbarAction } from './ef-detail-toolbar.types';

/**
 * The back arrow to the list. AbstractDetailScreenV2 puts `backToList` on the
 * context of a screen that has a list; the toolbar draws the arrow at its very
 * start from that alone, so no screen places one by hand. On a phone the
 * breadcrumb is hidden and this arrow is the only way back, so it never moves
 * into the overflow menu.
 */
describe('EfDetailToolbarComponent back to the list', () => {
  function ctx(backToList?: () => void): ScreenContext {
    const c = new ScreenContext('DETAIL', undefined, undefined, undefined, undefined, [
      Permissions.Read,
      Permissions.Delete,
    ]);
    c.canWrite = signal(true);
    c.backToList = backToList;
    return c;
  }

  async function make(inputs: Record<string, unknown>, mobile = false) {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [EfDetailToolbarComponent, TranslateModule.forRoot()],
      providers: [
        {
          provide: EfViewportService,
          useValue: {
            current: signal(mobile ? 'mobile' : 'desktop'),
            isMobile: signal(mobile),
            isTablet: signal(false),
            isDesktop: signal(!mobile),
          },
        },
      ],
    }).compileComponents();
    const fixture: ComponentFixture<EfDetailToolbarComponent> = TestBed.createComponent(EfDetailToolbarComponent);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const back = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-test="detail-back"]');

  it('draws the arrow first in the identity, before the projected title, and calls backToList', async () => {
    const backToList = vi.fn();
    const { el } = await make({ context: ctx(backToList) });
    const arrow = back(el)!;
    expect(arrow).not.toBeNull();
    expect(el.querySelector('.left')!.firstElementChild).toBe(arrow);
    expect(arrow.querySelector('.pi-arrow-left')).not.toBeNull();
    arrow.querySelector<HTMLButtonElement>('button')!.click();
    expect(backToList).toHaveBeenCalledTimes(1);
  });

  it('names the button with common_back_to_list by default, or with backLabelKey', async () => {
    const byDefault = await make({ context: ctx(() => undefined) });
    expect(back(byDefault.el)!.querySelector('button')!.getAttribute('aria-label')).toBe('common_back_to_list');
    const custom = await make({ context: ctx(() => undefined), backLabelKey: 'carriers_back_to_list' });
    expect(back(custom.el)!.querySelector('button')!.getAttribute('aria-label')).toBe('carriers_back_to_list');
  });

  it('draws no arrow without a context', async () => {
    const { el } = await make({});
    expect(back(el)).toBeNull();
  });

  it('draws no arrow when the context has no list to go back to', async () => {
    const { el } = await make({ context: ctx(undefined) });
    expect(back(el)).toBeNull();
  });

  it('draws no arrow with showBackAction set to false', async () => {
    const { el } = await make({ context: ctx(() => undefined), showBackAction: false });
    expect(back(el)).toBeNull();
  });

  it('keeps the arrow in view on a phone while the other actions overflow', async () => {
    const actions: EfDetailToolbarAction[] = [
      { id: 'activate', labelKey: 'activate' },
      { id: 'archive', labelKey: 'archive' },
      { id: 'preview', labelKey: 'preview' },
    ];
    const { el, fixture } = await make(
      { context: ctx(() => undefined), customActions: actions, showDeleteAction: true },
      true,
    );
    expect(fixture.componentInstance.overflowing()).toBe(true);
    expect(back(el)).not.toBeNull();
    expect(back(el)!.closest('.left')).not.toBeNull();
    expect(fixture.componentInstance.overflowItems().some((i) => i.labelKey === 'common_back_to_list')).toBe(false);
  });

  it('does not count the arrow against overflowAfter', async () => {
    const { fixture } = await make(
      { context: ctx(() => undefined), customActions: [{ id: 'a', labelKey: 'a' }, { id: 'b', labelKey: 'b' }] },
      true,
    );
    // Two custom actions + Save = 3, the default limit: no overflow.
    expect(fixture.componentInstance.overflowing()).toBe(false);
  });
});
