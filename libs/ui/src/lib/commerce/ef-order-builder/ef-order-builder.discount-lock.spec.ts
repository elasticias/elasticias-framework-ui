import { TestBed, ComponentFixture } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TranslateModule } from '@ngx-translate/core';
import { EfOrderBuilderComponent } from './ef-order-builder.component';
import { OrderEntityHelper, OrderLineItem } from './ef-order-builder.component.types';

registerLocaleData(localeFr);

const line = (id: string, discount: number): OrderLineItem => ({
  id,
  productId: id,
  productDescription: id.toUpperCase(),
  productUnitPrice: 70,
  quantity: 5,
  discount,
  grossAmount: 350,
});

const lockPromo = (l: OrderLineItem) => (l.id === 'promo' ? 'Prix promo 60,00 MAD' : null);

describe('ef-order-builder locked line discount', () => {
  let fixture: ComponentFixture<EfOrderBuilderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  function build(inputs: Record<string, unknown> = {}): EfOrderBuilderComponent {
    fixture = TestBed.createComponent(EfOrderBuilderComponent);
    fixture.componentRef.setInput('order', {
      ...OrderEntityHelper.createEmpty('order'),
      orderLines: [line('promo', 0), line('plain', 10)],
    });
    fixture.componentRef.setInput('products', []);
    fixture.componentRef.setInput('customers', []);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  const cells = () =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.ln-val, [data-test="line-discount-locked"]'),
    ).filter((e) => /%|promo/i.test(e.textContent ?? ''));

  it('shows the text in place of the percent, with nothing to click or focus', () => {
    const c = build({ lineDiscountLocked: lockPromo });
    const [promo] = cells();
    expect(promo.textContent?.trim()).toBe('Prix promo 60,00 MAD');
    expect(promo.tagName).toBe('SPAN');
    expect(promo.tabIndex).toBe(-1);
    promo.click();
    promo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(c.editingCell()).toBeNull();
    c.startEditCell(c.orderLines()[0], 'discount');
    expect(c.editingCell()).toBeNull();
  });

  it('leaves the other cells of a locked line, and the other lines, as they are', () => {
    const c = build({ lineDiscountLocked: lockPromo });
    c.startEditCell(c.orderLines()[0], 'qty');
    expect(c.editingCell()).toEqual({ id: 'promo', field: 'qty' });
    const plain = cells().find((e) => e.textContent?.includes('10 %'))!;
    expect(plain.tagName).toBe('BUTTON');
    plain.click();
    expect(c.editingCell()).toEqual({ id: 'plain', field: 'discount' });
  });

  it('a lock that comes while the percent is being typed waits for the cell to close', () => {
    const c = build();
    c.startEditCell(c.orderLines()[0], 'discount');
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('ef-inputnumber[suffix=" %"] input') as HTMLInputElement;
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.componentRef.setInput('lineDiscountLocked', lockPromo);
    fixture.detectChanges();
    expect(c.editingCell()).toEqual({ id: 'promo', field: 'discount' });
    expect(fixture.nativeElement.querySelector('ef-inputnumber[suffix=" %"] input')).toBe(input);
    input.value = '25';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(c.editingCell()).toBeNull();
    expect(c.orderLines()[0].discount).toBe(25);
    expect(cells()[0].textContent?.trim()).toBe('Prix promo 60,00 MAD');
  });

  it('shows the text on a read-only order too', () => {
    build({ lineDiscountLocked: lockPromo, readonly: true });
    expect(cells()[0].textContent?.trim()).toBe('Prix promo 60,00 MAD');
  });

  it('changes nothing without the input, or when it gives no text', () => {
    for (const inputs of [{}, { lineDiscountLocked: () => null }]) {
      const c = build(inputs);
      expect(fixture.nativeElement.querySelector('[data-test="line-discount-locked"]')).toBeNull();
      expect(cells().every((e) => e.tagName === 'BUTTON')).toBe(true);
      c.startEditCell(c.orderLines()[0], 'discount');
      expect(c.editingCell()).toEqual({ id: 'promo', field: 'discount' });
    }
  });
});
