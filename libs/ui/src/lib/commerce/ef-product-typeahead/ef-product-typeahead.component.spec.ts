import { Component, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EfProductTypeaheadComponent } from './ef-product-typeahead.component';
import { ProductTypeaheadSelection } from './ef-product-typeahead.component.types';

@Component({
  standalone: true,
  imports: [EfProductTypeaheadComponent],
  template: `<ef-product-typeahead
    [products]="products"
    productKeyField="id"
    (productSelect)="picked = $event" />`,
})
class HostComponent {
  @ViewChild(EfProductTypeaheadComponent) ta!: EfProductTypeaheadComponent;
  products: Record<string, unknown>[] = [
    {
      id: 'p1',
      displayName: 'Style Good Girl',
      reference: '021',
      variants: [
        { variantId: 'v1', title: '30 ml', price: 22.2, isActive: true },
        { variantId: 'v2', title: '50 ml', price: 34, isActive: true },
      ],
    },
    {
      id: 'p2',
      displayName: 'Bleu de Chanel',
      reference: '100',
      variants: [{ variantId: 'v3', title: '50 ml', price: 40, isActive: true }],
    },
  ];
  picked: unknown = null;
}

describe('EfProductTypeaheadComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent, TranslateModule.forRoot()],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('returns no rows for queries shorter than 2 chars', () => {
    host.ta.query.set('g');
    expect(host.ta.rows().length).toBe(0);
  });

  it('filters products by normalized display name', () => {
    host.ta.query.set('good');
    const rows = host.ta.rows();
    expect(rows.length).toBe(1);
    expect(rows[0].label).toBe('Style Good Girl');
  });

  describe('beyond the display name', () => {
    const renamed = {
      id: 'p9',
      displayName: '[PF] STYLE LONDON',
      title: { fr: 'CHÈVREFEUILLE TIARÉ', ar: 'زهر العسل' },
      productCode: 'PRD1045',
      searchAliases: ['style london', 'london'],
      variants: [
        { variantId: 'a', title: '30ML', sku: 'PRD0682', price: 22.2, isActive: true },
        { variantId: 'b', title: '50ML', sku: 'PRD0683', price: 32.3, isActive: true },
      ],
    };

    beforeEach(() => {
      host.products = [...host.products, renamed];
      fixture.detectChanges();
    });

    it('still matches the display name, with no hint', () => {
      host.ta.query.set('style london');
      const row = host.ta.rows().find((r) => r.product === renamed)!;
      expect(row.hint).toBeUndefined();
    });

    it('matches the shop title, accent-insensitive, and says so under the label', () => {
      host.ta.query.set('chevrefeuille');
      const rows = host.ta.rows();
      expect(rows.map((r) => r.label)).toEqual(['[PF] STYLE LONDON']);
      expect(rows[0].hint!.map((s) => s.text).join('')).toBe('CHÈVREFEUILLE TIARÉ');
      expect(rows[0].hint!.find((s) => s.mark)!.text).toBe('CHÈVREFEUILLE');
    });

    it('never matches a product code or a size SKU, so "060" brings up no PRD060x', () => {
      for (const q of ['prd1045', 'PRD0683', '0682', '068']) {
        host.ta.query.set(q);
        expect(host.ta.rows().map((r) => r.label), q).toEqual([]);
      }
      const f = TestBed.createComponent(EfProductTypeaheadComponent);
      f.componentRef.setInput('products', host.products);
      f.componentRef.setInput('showVariants', false);
      f.componentInstance.query.set('PRD0682');
      expect(f.componentInstance.rows()).toEqual([]);
    });

    it('still finds the number that is part of the name', () => {
      const f = TestBed.createComponent(EfProductTypeaheadComponent);
      f.componentRef.setInput('products', [
        { id: 'p10', displayName: '[PF] 060 - STYLE GUCCI GUILTY FEMME', productCode: 'PRD0599', variants: [] },
        { id: 'p11', displayName: '[PF] 039 - STYLE ACQUA DI GIO', productCode: 'PRD0601', variants: [] },
      ]);
      f.componentInstance.query.set('060');
      expect(f.componentInstance.rows().map((r) => r.label)).toEqual(['[PF] 060 - STYLE GUCCI GUILTY FEMME']);
    });

    it('matches a search alias (an original name)', () => {
      const f = TestBed.createComponent(EfProductTypeaheadComponent);
      f.componentRef.setInput('products', [{ ...renamed, searchAliases: ['hudson valley'] }]);
      f.componentInstance.query.set('hudson');
      expect(f.componentInstance.rows()[0].hint!.map((s) => s.text).join('')).toBe('hudson valley');
    });

    describe('with a rowCaption', () => {
      const staff = (p: Record<string, unknown>, v?: Record<string, unknown>) =>
        p['id'] === 'p9' ? `[PF] 040 - STYLE THE ONE${v ? ` (${v['title']})` : ''}` : null;
      const make = (expand: boolean) => {
        const f = TestBed.createComponent(EfProductTypeaheadComponent);
        f.componentRef.setInput('products', [{ ...renamed, displayName: 'Nº 040 - PÊCHE LYS' }]);
        f.componentRef.setInput('rowCaption', staff);
        f.componentRef.setInput('showVariants', !expand);
        return f.componentInstance;
      };

      it('shows the caption under every row, the variant in it in expanded mode', () => {
        const ta = make(true);
        ta.query.set('040');
        expect(ta.rows().map((r) => r.label)).toEqual(['Nº 040 - PÊCHE LYS - 30ML', 'Nº 040 - PÊCHE LYS - 50ML']);
        expect(ta.rows().map((r) => r.hint!.map((s) => s.text).join(''))).toEqual([
          '[PF] 040 - STYLE THE ONE (30ML)',
          '[PF] 040 - STYLE THE ONE (50ML)',
        ]);
      });

      it('finds a row by its caption and marks the match there', () => {
        const ta = make(false);
        ta.query.set('the one');
        expect(ta.rows().map((r) => r.label)).toEqual(['Nº 040 - PÊCHE LYS']);
        expect(ta.rows()[0].hint!.find((s) => s.mark)!.text).toBe('THE ONE');
      });

      it('shows the caption, not the alias, when an alias matched', () => {
        const ta = make(false);
        ta.query.set('london');
        expect(ta.rows()[0].hint!.map((s) => s.text).join('')).toBe('[PF] 040 - STYLE THE ONE');
      });
    });

    it('renders the hint line only when the label did not match', () => {
      const f = TestBed.createComponent(EfProductTypeaheadComponent);
      f.componentRef.setInput('products', host.products);
      f.componentRef.setInput('locale', 'en-US'); // registered in the test env
      f.componentInstance.query.set('chevrefeuille');
      f.componentInstance.open.set(true);
      f.detectChanges();
      expect(f.nativeElement.querySelectorAll('[data-match-hint]').length).toBe(1);
      f.componentInstance.query.set('style london');
      f.detectChanges();
      expect(f.nativeElement.querySelectorAll('[data-match-hint]').length).toBe(0);
    });
  });

  it('builds highlight segments around the match', () => {
    const segs = host.ta.buildSegments('Style Good Girl', 'good');
    expect(segs).toEqual([
      { text: 'Style ', mark: false },
      { text: 'Good', mark: true },
      { text: ' Girl', mark: false },
    ]);
  });

  it('clamps the highlight to row bounds', () => {
    host.ta.query.set('good'); // exactly 1 matching row
    host.ta.highlightedIndex.set(0);
    host.ta.moveHighlight(1);
    expect(host.ta.highlightedIndex()).toBe(0);
    host.ta.moveHighlight(-1);
    expect(host.ta.highlightedIndex()).toBe(0);
  });

  it('emits select on Enter, keeps the picked label visible, closes the menu', () => {
    host.ta.query.set('good');
    host.ta.open.set(true);
    host.ta.highlightedIndex.set(0);
    host.ta.selectHighlighted();
    expect(host.picked).toEqual({
      product: host.products[0],
      variant: host.products[0]['variants']![0],
      unitPrice: 22.2,
    });
    expect(host.ta.open()).toBe(false);
    // The field retains the picked product (fill-then-add flow); it is not cleared.
    expect(host.ta.query()).toBe('Style Good Girl');
  });

  it('reset() clears the field after the consumer adds the line', () => {
    host.ta.query.set('good');
    host.ta.selectHighlighted();
    expect(host.ta.query()).toBe('Style Good Girl');
    host.ta.reset();
    expect(host.ta.query()).toBe('');
    expect(host.ta.open()).toBe(false);
  });

  it('selecting a variant chip changes the active variant, price, and payload', () => {
    host.ta.query.set('good');
    const row = host.ta.rows()[0];
    expect(host.ta.priceOf(row)).toBe(22.2); // default variant 0 (30 ml)

    host.ta.setActiveVariant(row, 1); // 50 ml
    const row2 = host.ta.rows()[0];
    expect(host.ta.priceOf(row2)).toBe(34);

    host.ta.selectRow(row2);
    expect(host.picked).toEqual({
      product: host.products[0],
      variant: host.products[0]['variants']![1],
      unitPrice: 34,
    });
  });

  it('renders variant chips by default (showVariants=true)', () => {
    const f = TestBed.createComponent(EfProductTypeaheadComponent);
    f.componentRef.setInput('products', host.products);
    f.componentRef.setInput('productKeyField', 'id');
    f.componentRef.setInput('locale', 'en-US'); // registered in the test env
    f.componentInstance.query.set('good');
    f.componentInstance.open.set(true);
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.qa-chip').length).toBe(2);
  });

  it('expands one row per variant when [showVariants]="false" (V1 mode)', () => {
    const f = TestBed.createComponent(EfProductTypeaheadComponent);
    f.componentRef.setInput('products', host.products);
    f.componentRef.setInput('productKeyField', 'id');
    f.componentRef.setInput('locale', 'en-US'); // registered in the test env
    f.componentRef.setInput('showVariants', false);
    const ta = f.componentInstance;
    ta.query.set('good');
    ta.open.set(true);
    f.detectChanges();

    // No chips — each variant is its own row instead.
    expect(f.nativeElement.querySelectorAll('.qa-chip').length).toBe(0);

    const rows = ta.rows();
    expect(rows.length).toBe(2); // Good Girl × {30 ml, 50 ml}
    expect(rows.map((r) => r.label)).toEqual([
      'Style Good Girl - 30 ml',
      'Style Good Girl - 50 ml',
    ]);
    // Each row carries its own variant + price.
    expect(ta.priceOf(rows[0])).toBe(22.2);
    expect(ta.priceOf(rows[1])).toBe(34);

    // Selecting the 50 ml row emits that variant + its price.
    let picked: ProductTypeaheadSelection | null = null;
    ta.productSelect.subscribe((p) => (picked = p));
    ta.selectRow(rows[1]);
    expect(picked!.variant).toEqual(host.products[0]['variants']![1]);
    expect(picked!.unitPrice).toBe(34);
  });

  it('falls back to product unitPrice when a product has no variants', () => {
    // Create the component directly to avoid NG0100 from host re-binding in zoneless Vitest
    const f = TestBed.createComponent(EfProductTypeaheadComponent);
    f.componentRef.setInput('products', [
      { id: 'p3', displayName: 'Sac Cadeau', unitPrice: 5, variants: [] },
    ]);
    f.componentRef.setInput('productKeyField', 'id');
    f.detectChanges();
    const ta = f.componentInstance;
    ta.query.set('sac');
    const row = ta.rows()[0];
    expect(ta.variantOf(row)).toBeNull();
    expect(ta.priceOf(row)).toBe(5);
  });
});
