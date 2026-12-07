import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { EF_BUSINESS_TIME_ZONE } from '@elasticias/core';
import { EfDatepickerAdvancedComponent } from './ef-datepicker-advanced.component';
import type { EfDateRange } from './ef-datepicker-advanced.types';

/**
 * The lib's vite config pins the specs to America/Toronto, which is what the
 * spring-forward cases need (2:30 on 14 Mar 2027 does not exist there).
 */
describe('EfDatepickerAdvancedComponent business day, DST gap and field hint', () => {
  let fixture: ComponentFixture<EfDatepickerAdvancedComponent>;
  let comp: EfDatepickerAdvancedComponent;

  const panel = () => document.body.querySelector('.dp__panel') as HTMLElement | null;

  async function setup(opts: { zone?: string; mode?: 'field' | 'filter'; at?: Date } = {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(opts.at ?? new Date(2026, 10, 2));
    await TestBed.configureTestingModule({
      imports: [EfDatepickerAdvancedComponent, TranslateModule.forRoot()],
      providers: opts.zone ? [{ provide: EF_BUSINESS_TIME_ZONE, useValue: opts.zone }] : [],
    }).compileComponents();
    fixture = TestBed.createComponent(EfDatepickerAdvancedComponent);
    comp = fixture.componentInstance;
    if (opts.mode === 'field') {
      fixture.componentRef.setInput('mode', 'field');
      fixture.componentRef.setInput('selectionMode', 'single');
      fixture.componentRef.setInput('showTime', true);
      fixture.componentRef.setInput('valueFormat', 'local-datetime');
    }
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
  });

  describe('business-day presets', () => {
    // 02:00Z on 6 Dec: 21:00 on 5 Dec in Toronto, 03:00 on 6 Dec in Casablanca.
    const AT = new Date('2026-12-06T02:00:00Z');

    function pickToday(): EfDateRange | undefined {
      let emitted: EfDateRange | undefined;
      comp.rangeChange.subscribe((r) => (emitted = r));
      (fixture.nativeElement.querySelector('.dp__trigger') as HTMLButtonElement).click();
      fixture.detectChanges();
      (panel()!.querySelectorAll('.dp__preset:not(.muted)')[0] as HTMLButtonElement).click();
      fixture.detectChanges();
      return emitted;
    }

    it('"today" is the shop day when the app provides a business zone', async () => {
      await setup({ zone: 'Africa/Casablanca', at: AT });
      const r = pickToday();
      expect(r?.presetKey).toBe('today');
      expect(r?.start).toEqual(new Date(2026, 11, 6));
      expect(r?.end).toEqual(new Date(2026, 11, 6));
    });

    it('"today" stays the browser day when no zone is provided', async () => {
      await setup({ at: AT });
      const r = pickToday();
      expect(r?.start).toEqual(new Date(2026, 11, 5));
    });
  });

  describe('local-datetime inside a spring-forward gap', () => {
    beforeEach(() => setup({ mode: 'field' }));

    it('treats a wall time that does not exist as invalid instead of showing 03:30', () => {
      comp.writeValue('2027-03-14T02:30');
      fixture.detectChanges();
      expect(comp.hasFieldValue()).toBe(false);
    });

    it('still accepts the minutes either side of the gap and an ambiguous fall-back time', () => {
      for (const v of ['2027-03-14T01:59', '2027-03-14T03:00', '2026-11-01T01:30', '2027-03-13T02:30']) {
        comp.writeValue(v);
        fixture.detectChanges();
        expect(comp.hasFieldValue()).toBe(true);
      }
    });
  });

  describe('hint in field mode', () => {
    beforeEach(() => setup({ mode: 'field' }));

    const hint = () => fixture.nativeElement.querySelector('.ef-field-hint') as HTMLElement | null;
    const trigger = () => fixture.nativeElement.querySelector('.dp__field-trigger') as HTMLButtonElement;

    it('draws nothing when no hint is passed', () => {
      expect(hint()).toBeNull();
      expect(trigger().getAttribute('aria-describedby')).toBeNull();
    });

    it('draws the translated hintKey under the field and describes the trigger with it', () => {
      TestBed.inject(TranslateService).setTranslation('fr', { shop_time_hint: 'Heure du magasin' });
      TestBed.inject(TranslateService).use('fr');
      fixture.componentRef.setInput('hintKey', 'shop_time_hint');
      fixture.detectChanges();
      expect(hint()?.textContent?.trim()).toBe('Heure du magasin');
      expect(trigger().getAttribute('aria-describedby')).toContain(hint()!.id);
    });

    it('draws the plain hint text too', () => {
      fixture.componentRef.setInput('hint', 'Heure locale');
      fixture.detectChanges();
      expect(hint()?.textContent?.trim()).toBe('Heure locale');
    });
  });
});
