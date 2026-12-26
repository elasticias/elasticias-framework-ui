import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EfViewportService } from '@elasticias/core';
import { EfButtonComponent } from '../ef-button/ef-button.component';
import { EfDetailToolbarComponent } from './ef-detail-toolbar.component';
import { EfDetailToolbarAction } from './ef-detail-toolbar.types';

/**
 * `tooltipKey` on a custom action: the enabled button's hover hint on
 * desktop, a `title` on a wrapper when the button is disabled (PrimeNG shows
 * no tooltip there), and the fallback disabled reason in the phone menu.
 * Without the key, nothing changes.
 */
describe('EfDetailToolbarComponent action tooltips', () => {
  async function make(mobile: boolean, actions: EfDetailToolbarAction[], inputs: Record<string, unknown> = {}) {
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
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('fr', {
      act_label: 'Libellé',
      act_hint: 'Astuce',
      act_reason: 'Raison',
    });
    translate.use('fr');
    const fixture: ComponentFixture<EfDetailToolbarComponent> = TestBed.createComponent(EfDetailToolbarComponent);
    fixture.componentRef.setInput('customActions', actions);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, cmp: fixture.componentInstance };
  }

  const customButton = (fixture: ComponentFixture<EfDetailToolbarComponent>) =>
    fixture.debugElement.queryAll(By.directive(EfButtonComponent))[0].componentInstance as EfButtonComponent;

  it('gives an enabled inline action its tooltipKey as the hover tooltip', async () => {
    const { fixture, el } = await make(false, [{ id: 'a', labelKey: 'act_label', tooltipKey: 'act_hint' }]);
    const btn = customButton(fixture);
    expect(btn.tooltipKey).toBe('act_hint');
    expect(btn.effectiveTooltipKey).toBe('act_hint');
    expect(el.querySelector('.action-reason')).toBeNull();
  });

  it('puts the tooltipKey in a title around a disabled inline action with no reason', async () => {
    const { el } = await make(false, [{ id: 'a', labelKey: 'act_label', tooltipKey: 'act_hint', disabled: true }]);
    const wrap = el.querySelector('.right > .action-reason');
    expect(wrap?.getAttribute('title')).toBe('Astuce');
    expect(wrap?.querySelector('button')?.disabled).toBe(true);
  });

  it('prefers disabledReasonKey over tooltipKey for the disabled title', async () => {
    const { el } = await make(false, [
      { id: 'a', labelKey: 'act_label', tooltipKey: 'act_hint', disabled: true, disabledReasonKey: 'act_reason' },
    ]);
    expect(el.querySelector('.action-reason')?.getAttribute('title')).toBe('Raison');
  });

  it('falls back to tooltipKey as the disabled reason in the phone overflow menu', async () => {
    const { cmp } = await make(
      true,
      [
        { id: 'a', labelKey: 'act_label', tooltipKey: 'act_hint', disabled: true },
        { id: 'b', labelKey: 'b', tooltipKey: 'act_hint', disabled: true, disabledReasonKey: 'act_reason' },
        { id: 'c', labelKey: 'c', tooltipKey: 'act_hint' },
        { id: 'd', labelKey: 'd' },
      ],
    );
    expect(cmp.overflowing()).toBe(true);
    const reasons = cmp.overflowItems().filter((i) => !i.separator).map((i) => i.reasonKey);
    expect(reasons).toEqual(['act_hint', 'act_reason', undefined, undefined]);
  });

  it('changes nothing for an action without tooltipKey', async () => {
    const { fixture, el, cmp } = await make(false, [
      { id: 'a', labelKey: 'act_label', disabled: true, disabledReasonKey: 'act_reason' },
    ]);
    const btn = customButton(fixture);
    expect(btn.tooltipKey).toBeUndefined();
    expect(btn.effectiveTooltipKey).toBe('act_label');
    expect(el.querySelector('.action-reason')).toBeNull();
    expect(el.querySelector('.right > ef-button')).not.toBeNull();
    expect(cmp.disabledTitleKey({ disabled: true, disabledReasonKey: 'act_reason' })).toBeUndefined();

    const phone = await make(true, [
      { id: 'a', labelKey: 'a', disabled: true, disabledReasonKey: 'act_reason' },
      { id: 'b', labelKey: 'b', disabled: true },
      { id: 'c', labelKey: 'c' },
      { id: 'd', labelKey: 'd' },
    ]);
    const reasons = phone.cmp.overflowItems().filter((i) => !i.separator).map((i) => i.reasonKey);
    expect(reasons).toEqual(['act_reason', undefined, undefined, undefined]);
  });
});
