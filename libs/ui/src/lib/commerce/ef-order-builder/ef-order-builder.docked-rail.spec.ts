import { TestBed, ComponentFixture } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TranslateModule } from '@ngx-translate/core';
import { compile } from 'sass';
import postcss, { AtRule, Rule } from 'postcss';
import { resolve } from 'node:path';
import { EfOrderBuilderComponent, OB_ARTICLE_MIN_WIDTH } from './ef-order-builder.component';
import { OrderEntityHelper } from './ef-order-builder.component.types';

/**
 * The docked rail fits a desktop from 1280px with the side nav open: the rail takes a bounded track
 * (300 to 340px) instead of a third, and the lines table keeps the article column at least
 * OB_ARTICLE_MIN_WIDTH wide, scrolling inside its own container when the column is too narrow.
 * jsdom lays nothing out, so the CSS half reads the compiled stylesheet; the pixels are in the ERP
 * screenshots of the brief 2 E follow-up.
 */
const css = postcss.parse(compile(resolve(__dirname, 'ef-order-builder.component.scss')).css);

const media = (r: Rule) => {
  const m: string[] = [];
  for (let p = r.parent; p && p.type !== 'root'; p = p.parent) {
    if (p.type === 'atrule' && (p as AtRule).name === 'media') m.push((p as AtRule).params);
  }
  return m.join(' and ');
};

function declsOf(match: (selector: string) => boolean, prop: string): { media: string; value: string }[] {
  const out: { media: string; value: string }[] = [];
  css.walkRules((r) => {
    if (!r.selectors.some(match)) return;
    r.walkDecls(prop, (d) => {
      if (d.parent === r) out.push({ media: media(r), value: d.value });
    });
  });
  return out;
}

function build(inputs: Record<string, unknown> = {}): ComponentFixture<EfOrderBuilderComponent> {
  const fixture = TestBed.createComponent(EfOrderBuilderComponent);
  fixture.componentRef.setInput('order', OrderEntityHelper.createEmpty('order'));
  fixture.componentRef.setInput('products', []);
  fixture.componentRef.setInput('customers', []);
  for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  return fixture;
}

registerLocaleData(localeFr);

describe('ef-order-builder docked rail', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [EfOrderBuilderComponent, TranslateModule.forRoot()] }).compileComponents();
  });

  it('docks the rail in a bounded track on a desktop, never a third of the builder', () => {
    const grid = declsOf((s) => /\.ob-grid$/.test(s) && !/ob-collapsed/.test(s), 'grid-template-columns');
    const desktop = grid.filter((g) => g.media === '(min-width: 1280px)').map((g) => g.value);
    expect(desktop).toEqual(['minmax(0, 1fr) clamp(300px, 26%, 340px)']);
    expect(grid.some((g) => g.value.includes('2fr'))).toBe(false);
  });

  it('keeps the article column usable on a desktop: the lines table has a minimum width and scrolls in its own box', () => {
    const min = declsOf((s) => /ef-data-card \.tbl$/.test(s), 'min-width');
    expect(min).toEqual([{ media: '(min-width: 1280px)', value: 'var(--ob-lines-min-width)' }]);
  });

  it('sums the fixed columns, the drag handle and the article minimum, as the host variable', () => {
    const fixture = build({ config: { enableDiscount: true, enableTax: false } });
    const c = fixture.componentInstance;
    // price 132 + qty 116 + discount 116 + subtotal 136 + delete 56, the drag handle 28, the article 200.
    expect(c.linesMinWidth()).toBe(132 + 116 + 116 + 136 + 56 + 28 + OB_ARTICLE_MIN_WIDTH);
    expect((fixture.nativeElement as HTMLElement).style.getPropertyValue('--ob-lines-min-width')).toBe(`${c.linesMinWidth()}px`);

    fixture.componentRef.setInput('readonly', true);
    fixture.detectChanges();
    // Read-only: no drag handle, no delete column.
    expect(c.linesMinWidth()).toBe(c.lineColumns().reduce((n, col) => n + (parseInt(col.width ?? '0', 10) || 0), 0) + OB_ARTICLE_MIN_WIDTH);
  });

  it('says the docked rail fits a desktop, for hosts that used to gate it on width', () => {
    expect(build().componentInstance.dockedRailFits).toBe(true);
  });
});
