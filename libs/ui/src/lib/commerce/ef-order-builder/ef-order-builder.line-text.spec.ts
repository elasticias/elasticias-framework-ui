import { TestBed, ComponentFixture } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TranslateModule } from '@ngx-translate/core';
import { EfOrderBuilderComponent } from './ef-order-builder.component';
import { OrderEntityHelper, OrderLineItem } from './ef-order-builder.component.types';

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

const LINE = { id: 'l1', productId: 124, productDescription: 'Nº 124 - MIEL GARDÉNIA - 30ML' } as OrderLineItem;

describe('ef-order-builder line name and caption', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  it('defaults_to_the_description_and_no_caption', () => {
    const c = build().componentInstance;
    expect(c.articleName(LINE)).toBe('Nº 124 - MIEL GARDÉNIA - 30ML');
    expect(c.articleCaption(LINE)).toBeNull();
  });

  it('reads_lineName_and_lineCaption_without_touching_the_line', () => {
    const c = build({
      lineName: () => '[PF] 124 - MIEL GARDENIA (30ml)',
      lineCaption: (l: OrderLineItem) => l.productDescription,
    }).componentInstance;
    expect(c.articleName(LINE)).toBe('[PF] 124 - MIEL GARDENIA (30ml)');
    expect(c.articleCaption(LINE)).toBe('Nº 124 - MIEL GARDÉNIA - 30ML');
    expect(LINE.productDescription).toBe('Nº 124 - MIEL GARDÉNIA - 30ML');
  });

  it('falls_back_to_the_description_when_lineName_gives_nothing', () => {
    const c = build({ lineName: () => '  ', lineCaption: () => 'Boutique' }).componentInstance;
    expect(c.articleName(LINE)).toBe('Nº 124 - MIEL GARDÉNIA - 30ML');
    expect(c.articleCaption(LINE)).toBe('Boutique');
  });

  it('hides_a_caption_that_repeats_the_name', () => {
    const c = build({ lineCaption: (l: OrderLineItem) => l.productDescription }).componentInstance;
    expect(c.articleCaption(LINE)).toBeNull();
  });
});
