import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EF_BUILD_INFO, EfBuildInfo, EfViewportService } from '@elasticias/core';
import { EfPagerComponent } from '../data/ef-pager/ef-pager.component';
import { EfBuildStampComponent } from './ef-build-stamp/ef-build-stamp.component';
import { EfPillGroupComponent } from './ef-pill-group/ef-pill-group.component';

/**
 * The library no longer draws a "·" (or "•") between the items of a line:
 * side-by-side items sit apart by space, a count after a label is a badge or
 * in parentheses, and a joined text value uses ", ". The product owner asked
 * for it ("· Non assignée · 1 janvier 2027" read as clutter), and a typed dot
 * also lands at the start of a wrapped line and mirrors badly in RTL.
 */
const DOTS = /[\u00b7\u2022]/;

const viewport = {
  current: signal('desktop'),
  isMobile: signal(false),
  isTablet: signal(false),
  isDesktop: signal(true),
};

const BUILD: EfBuildInfo = {
  version: '',
  commit: 'abc1234',
  date: '2027-01-01',
  branch: 'main',
  environment: 'staging',
};

describe('library components render no separator dot', () => {
  it('ef-pager: the range follows the size control with no dot', async () => {
    await TestBed.configureTestingModule({
      imports: [EfPagerComponent, TranslateModule.forRoot()],
      providers: [{ provide: EfViewportService, useValue: viewport }],
    }).compileComponents();
    const fixture = TestBed.createComponent(EfPagerComponent);
    fixture.componentRef.setInput('pageNumber', 1);
    fixture.componentRef.setInput('pageSize', 25);
    fixture.componentRef.setInput('totalCount', 120);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const range = el.querySelector('.size .range');
    expect(range?.textContent?.trim()).toMatch(/^1–25 /);
    expect(el.textContent).not.toMatch(DOTS);
  });

  it('ef-pill-group: the count is a badge after the label, with no dot', () => {
    TestBed.configureTestingModule({ imports: [EfPillGroupComponent, TranslateModule.forRoot()] });
    const fixture = TestBed.createComponent(EfPillGroupComponent);
    fixture.componentRef.setInput('items', [{ value: 'all', labelKey: 'all', count: 12 }]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const count = el.querySelector('.ef-pill__count');
    expect(count?.textContent).toBe('12');
    expect(count?.classList).toContain('count-badge');
    expect(el.querySelector('.ef-pill__sep')).toBeNull();
    expect(el.textContent).not.toMatch(DOTS);
  });

  it('ef-build-stamp: owner and build sit apart, the build text joins with commas', () => {
    TestBed.configureTestingModule({
      imports: [EfBuildStampComponent],
      providers: [{ provide: EF_BUILD_INFO, useValue: BUILD }],
    });
    const fixture = TestBed.createComponent(EfBuildStampComponent);
    fixture.componentRef.setInput('owner', 'Elasticias');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ef-build-stamp__sep')).toBeNull();
    expect(el.querySelector('.ef-build-stamp__build')?.textContent).toBe('staging, abc1234, 2027-01-01');
    expect(el.textContent).not.toMatch(DOTS);
  });
});
