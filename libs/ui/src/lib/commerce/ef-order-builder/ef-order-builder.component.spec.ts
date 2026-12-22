import { Component } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { TranslateModule } from '@ngx-translate/core';
import { EfOrderBuilderComponent } from './ef-order-builder.component';
import { EfOrderRecipient, OrderEntity, OrderEntityHelper } from './ef-order-builder.component.types';

registerLocaleData(localeFr);

const PRODUCT = {
  id: 'p1',
  displayName: 'Style Good Girl',
  variants: [{ variantId: 'v1', title: '30 ml', price: 22.2, countGroup: '30ML-F' }],
};

function makeOrder(): OrderEntity {
  return OrderEntityHelper.createEmpty('order');
}

function build(overrides?: { readonly?: boolean }): ComponentFixture<EfOrderBuilderComponent> {
  const fixture = TestBed.createComponent(EfOrderBuilderComponent);
  fixture.componentRef.setInput('order', makeOrder());
  fixture.componentRef.setInput('products', [PRODUCT]);
  fixture.componentRef.setInput('customers', [{ customerId: 'c1', companyName: 'ANDALOCY' }]);
  if (overrides?.readonly) fixture.componentRef.setInput('readonly', true);
  fixture.detectChanges();
  return fixture;
}

describe('EfOrderBuilderComponent (logic)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  it('adds a line from a typeahead selection using the active variant + price', () => {
    const fixture = build();
    const c = fixture.componentInstance;
    c.quickAddQuantity.set(3);
    c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 22.2 });
    c.addQuickProduct();

    expect(c.order().orderLines.length).toBe(1);
    const line = c.order().orderLines[0];
    expect(line.productId).toBe('p1');
    expect(line.variantId).toBe('v1');
    expect(line.quantity).toBe(3);
    expect(line.productUnitPrice).toBe(22.2);
    expect(line.countGroup).toBe('30ML-F');
  });

  it('resets quick-add quantity to 1 after adding', () => {
    const fixture = build();
    const c = fixture.componentInstance;
    c.quickAddQuantity.set(5);
    c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 22.2 });
    c.addQuickProduct();
    expect(c.quickAddQuantity()).toBe(1);
  });

  it('does not add when readonly', () => {
    const fixture = build({ readonly: true });
    const c = fixture.componentInstance;
    c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 22.2 });
    c.addQuickProduct();
    expect(c.order().orderLines.length).toBe(0);
  });

  it('groups récap items into columns', () => {
    const fixture = build();
    const c = fixture.componentInstance;

    c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 22.2 });
    c.addQuickProduct();

    fixture.componentRef.setInput('countGroupLabels', [
      { code: '30ML-F', label: '30ML-F', column: 2, sortOrder: 1 },
    ]);
    fixture.detectChanges();

    expect(c.recapColumns().length).toBeGreaterThan(0);
  });

  it('toggles focus mode and rail', () => {
    const fixture = build();
    const c = fixture.componentInstance;

    // Focus mode is the default collapsed view (see [class.ob-collapsed]);
    // toggleFocus() flips it off.
    expect(c.focusMode()).toBe(true);
    c.toggleFocus();
    expect(c.focusMode()).toBe(false);

    c.toggleRail(true);
    expect(c.railOpen()).toBe(true);

    c.toggleRail();
    expect(c.railOpen()).toBe(false);
  });

  it('hasAudit reflects auditEntries', () => {
    const fixture = build();
    const c = fixture.componentInstance;

    expect(c.hasAudit()).toBe(false);

    fixture.componentRef.setInput('auditEntries', [
      { operation: 'created', occurredAt: '2026-06-13T09:13:00Z' },
    ]);
    fixture.detectChanges();

    expect(c.hasAudit()).toBe(true);
  });
});

describe('EfOrderBuilderComponent (render)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  it('renders the builder shell with totals + FAB', () => {
    const fixture = build();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.ob-grid')).toBeTruthy();
    expect(el.querySelector('.ob-totals')).toBeTruthy();
    expect(el.querySelector('.ob-fab')).toBeTruthy();
  });

  it('passes the audit value lists and note formatter to the history', () => {
    const fixture = build();
    fixture.componentRef.setInput('auditEntries', [
      {
        operation: 'status_changed',
        fromStatus: 'Received',
        toStatus: 'Confirmed',
        note: 'order_email_resent:order_confirmed',
      },
    ]);
    fixture.componentRef.setInput('auditValueLists', {
      status: [{ code: 'Received', label: 'Reçue' }],
    });
    fixture.componentRef.setInput('auditNoteFormatter', (n: string) =>
      n.startsWith('order_email_resent:') ? 'Courriel renvoyé' : null,
    );
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).querySelector('ef-change-history')?.textContent ?? '';

    expect(text).toContain('Reçue');
    expect(text).toContain('Courriel renvoyé');
    expect(text).not.toContain('order_email_resent');
  });

  it('hides Historique when no audit entries', () => {
    const fixture = build();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('ef-change-history')).toBeNull();
  });
});

describe('EfOrderBuilderComponent (readonly)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  /** Two lines added while writable, then the builder is made readonly:
   *  the state a Read-only user sees when opening an existing order. */
  function buildWithLinesThenReadonly(): ComponentFixture<EfOrderBuilderComponent> {
    const fixture = build();
    const c = fixture.componentInstance;
    for (let i = 0; i < 2; i++) {
      c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 22.2 });
      c.addQuickProduct();
    }
    fixture.componentRef.setInput('readonly', true);
    fixture.detectChanges();
    return fixture;
  }

  it('hides the quick-add row', () => {
    const el = build({ readonly: true }).nativeElement as HTMLElement;
    expect(el.querySelector('.qa-grid')).toBeNull();
    expect(el.querySelector('ef-product-typeahead')).toBeNull();
  });

  it('drops the remove column', () => {
    const c = buildWithLinesThenReadonly().componentInstance;
    expect(c.lineColumns().some((col) => col.id === 'remove')).toBe(false);
  });

  it('ignores remove, reorder and inline-edit calls', () => {
    const c = buildWithLinesThenReadonly().componentInstance;
    const before = c.order().orderLines.map((l) => l.id);

    c.removeOrderLine(before[0]);
    c.reorderLine({ from: 0, to: 1 });
    c.startEditCell(c.order().orderLines[0], 'qty');
    c.updateCustomer('c1');

    expect(c.order().orderLines.map((l) => l.id)).toEqual(before);
    expect(c.editingCell()).toBeNull();
    expect(c.order().customerId).not.toBe('c1');
  });

  it('renders line values as disabled buttons', () => {
    const el = buildWithLinesThenReadonly().nativeElement as HTMLElement;
    const cells = Array.from(el.querySelectorAll<HTMLButtonElement>('button.ln-val'));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.every((b) => b.disabled)).toBe(true);
  });
});

describe('EfOrderBuilderComponent (delivery amount)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  /** One line of 2 x 25 = 50, an amount exact in binary. */
  function buildWithLine(shippingTotal?: number): ComponentFixture<EfOrderBuilderComponent> {
    const fixture = build();
    if (shippingTotal !== undefined) fixture.componentRef.setInput('shippingTotal', shippingTotal);
    const c = fixture.componentInstance;
    c.quickAddQuantity.set(2);
    c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 25 });
    c.addQuickProduct();
    fixture.detectChanges();
    return fixture;
  }

  it('final total includes shipping', () => {
    const c = buildWithLine(30).componentInstance;
    expect(c.finalTotal()).toBe(80);
  });

  it('a host discount (a checkout promotion) is its own row, after the line discounts, and comes off the total', () => {
    const fixture = buildWithLine(30);
    fixture.componentRef.setInput('discounts', [{ label: 'Remise (CANDYLAND20)', amount: 10 }]);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;

    expect(c.finalTotal()).toBe(70);
    const row = el.querySelector('.ob-totals .row.promotion');
    expect(row!.querySelector('.lbl')!.textContent!.trim()).toBe('Remise (CANDYLAND20)');
    expect(row!.querySelector('.v')!.textContent!.trim()).toBe('−10,00');
    const rows = Array.from(el.querySelectorAll('.ob-totals > .row'));
    // Right after the gross: the line-discount row is 0 here, so it is not shown.
    expect(rows.indexOf(row!)).toBe(1);
    // Gross − line discounts − promotion + tax + fee: the rows add up to the grand total.
    expect(c.grossTotal() - c.discountTotal() - 10 + c.tvaTotal() + c.shippingTotal()).toBe(c.finalTotal());

    const exported = c.exportOrder();
    expect(exported.discountTotal).toBe(10);
    expect(exported.finalTotal).toBe(70);
  });

  it('hides a zero line-discount row when host discounts stand for the discount', () => {
    const fixture = buildWithLine(30);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ob-totals .row.discount.lines')).toBeTruthy();

    fixture.componentRef.setInput('discounts', [{ label: 'Remise (CANDYLAND20)', amount: 10 }]);
    fixture.detectChanges();
    expect(el.querySelector('.ob-totals .row.discount.lines')).toBeNull();
    expect(el.querySelectorAll('.ob-totals .row.promotion').length).toBe(1);
  });

  it('locked lines keep their quantity, price and count but their own discount stays editable', () => {
    const fixture = buildWithLine(30);
    fixture.componentRef.setInput('linesLocked', true);
    fixture.componentRef.setInput('linesLockedKey', 'locked_hint');
    fixture.detectChanges();
    const c = fixture.componentInstance;
    const el = fixture.nativeElement as HTMLElement;
    const line = c.orderLines()[0];

    c.startEditCell(line, 'qty');
    expect(c.isEditingCell(line, 'qty')).toBe(false);
    c.startEditCell(line, 'price');
    expect(c.isEditingCell(line, 'price')).toBe(false);
    c.startEditCell(line, 'discount');
    expect(c.isEditingCell(line, 'discount')).toBe(true);
    c.stopEditCell();

    c.removeOrderLine(line.id);
    expect(c.orderLines().length).toBe(1);
    expect(el.querySelector('.qa-grid')).toBeNull();
    expect(el.querySelector('[data-test="lines-locked"]')!.textContent!.trim()).toBe('locked_hint');
  });

  it('a locked date cannot be opened and says why, while the lines stay editable', () => {
    const fixture = buildWithLine(30);
    const el = fixture.nativeElement as HTMLElement;
    expect((el.querySelector('#ob-date') as HTMLButtonElement).disabled).toBe(false);
    expect(el.querySelector('[data-test="date-locked"]')).toBeNull();

    fixture.componentRef.setInput('dateLocked', true);
    fixture.componentRef.setInput('dateLockedKey', 'date_hint');
    fixture.detectChanges();
    expect((el.querySelector('#ob-date') as HTMLButtonElement).disabled).toBe(true);
    expect(el.querySelector('[data-test="date-locked"]')!.textContent!.trim()).toBe('date_hint');
    expect(el.querySelector('.qa-grid')).toBeTruthy();
  });

  it('no host discount, no promotion row and the total is unchanged', () => {
    const fixture = buildWithLine(30);
    fixture.componentRef.setInput('discounts', [{ label: 'Livraison seule', amount: 0 }]);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.ob-totals .row.promotion')).toBeNull();
    expect(fixture.componentInstance.finalTotal()).toBe(80);
    expect(fixture.componentInstance.exportOrder().finalTotal).toBe(80);
  });

  it('shipping row hidden at 0 and shown at 30', () => {
    const fixture = buildWithLine();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ob-totals .row.shipping')).toBeNull();

    fixture.componentRef.setInput('shippingTotal', 30);
    fixture.detectChanges();
    const row = el.querySelector('.ob-totals .row.shipping');
    expect(row).toBeTruthy();
    expect(row!.querySelector('.lbl')!.textContent!.trim()).toBe('order_builder.shipping');
    expect(row!.querySelector('.v')!.textContent!.trim()).toBe('30,00');

    // Between the tax row and the grand total.
    const rows = Array.from(el.querySelectorAll('.ob-totals > .row'));
    expect(rows.indexOf(row!)).toBe(3);
    expect(rows[4].classList.contains('grand')).toBe(true);
  });

  it('calculateTotals adds shippingTotal', () => {
    const order: OrderEntity = {
      ...OrderEntityHelper.createEmpty('order'),
      orderLines: [{ id: 'l1', productId: 'p1', productUnitPrice: 25, quantity: 2 } as OrderEntity['orderLines'][number]],
      shippingTotal: 30,
    };
    expect(OrderEntityHelper.calculateTotals(order).finalTotal).toBe(80);
    expect(OrderEntityHelper.calculateTotals({ ...order, shippingTotal: undefined }).finalTotal).toBe(50);
  });

  it('exported total equals rail total with shipping', () => {
    const c = buildWithLine(30).componentInstance;
    const exported = c.exportOrder();
    expect(exported.shippingTotal).toBe(30);
    expect(exported.finalTotal).toBe(c.finalTotal());
    expect(c.order().finalTotal).toBe(c.finalTotal());
  });

  it('exports the host fee even when the bound order carries another one', () => {
    const fixture = buildWithLine(30);
    const c = fixture.componentInstance;
    c.order.set({ ...c.order(), shippingTotal: 99 });
    expect(c.exportOrder().shippingTotal).toBe(30);
    expect(c.exportOrder().finalTotal).toBe(80);
  });

  it('rounds the grand total half away from zero like the backend', () => {
    // 10.05 at 50% off is 5.025: the backend's decimal rounds it to 5.03,
    // while the binary product is 5.02499999...
    const fixture = build();
    fixture.componentRef.setInput('shippingTotal', 30);
    const c = fixture.componentInstance;
    c.onTypeaheadSelect({ product: PRODUCT, variant: PRODUCT.variants[0], unitPrice: 10.05 });
    c.addQuickProduct();
    c.order.set({
      ...c.order(),
      orderLines: c.order().orderLines.map((l) => ({ ...l, discount: 50 })),
    });
    fixture.detectChanges();
    expect(c.finalTotal()).toBe(35.03);
    expect(c.exportOrder().finalTotal).toBe(35.03);
    expect(c.order().finalTotal).toBe(35.03);
  });

  it('calculateTotals rounds a midpoint away from zero', () => {
    const order: OrderEntity = {
      ...OrderEntityHelper.createEmpty('order'),
      orderLines: [{ id: 'l1', productId: 'p1', productUnitPrice: 10.05, quantity: 1, discount: 50 } as OrderEntity['orderLines'][number]],
    };
    expect(OrderEntityHelper.calculateTotals(order).finalTotal).toBe(5.03);
    expect(OrderEntityHelper.roundMoney(1.005)).toBe(1.01);
    expect(OrderEntityHelper.roundMoney(-1.005)).toBe(-1.01);
    expect(OrderEntityHelper.roundMoney(322.49999999999994)).toBe(322.5);
  });

  it('leaves shippingTotal unset on a B2B order', () => {
    const fixture = buildWithLine();
    const c = fixture.componentInstance;
    expect('shippingTotal' in c.order()).toBe(false);
    expect('shippingTotal' in c.exportOrder()).toBe(false);
  });

  it('clamps a negative or NaN fee to 0 with a dev warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fixture = buildWithLine(-5);
    const c = fixture.componentInstance;
    expect(c.shippingTotal()).toBe(0);
    expect(c.finalTotal()).toBe(50);
    expect(warn).toHaveBeenCalled();

    fixture.componentRef.setInput('shippingTotal', Number.NaN);
    fixture.detectChanges();
    expect(c.shippingTotal()).toBe(0);
    expect(c.exportOrder().finalTotal).toBe(50);
    expect((fixture.nativeElement as HTMLElement).querySelector('.ob-totals .row.shipping')).toBeNull();
    warn.mockRestore();
  });

  it('keeps a B2B total unchanged when no fee is passed', () => {
    const fixture = buildWithLine();
    const c = fixture.componentInstance;
    expect(c.finalTotal()).toBe(50);
    expect(c.exportOrder().finalTotal).toBe(50);
    expect(c.order().finalTotal).toBe(50);
  });
});

describe('EfOrderBuilderComponent (recipient)', () => {
  const RECIPIENT: EfOrderRecipient = {
    name: 'Salma Bennani',
    phone: '+212 6 12 34 56 78',
    city: 'Casablanca',
    address:
      'Résidence Les Jardins d’Anfa, immeuble 12, appartement 34, angle boulevard Anfa et rue Ibnou Mounir, quartier Racine',
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EfOrderBuilderComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  function buildRecipient(
    recipient: EfOrderRecipient | null,
    defaultCallingCode?: string,
  ): ComponentFixture<EfOrderBuilderComponent> {
    const fixture = TestBed.createComponent(EfOrderBuilderComponent);
    if (defaultCallingCode !== undefined) {
      fixture.componentRef.setInput('defaultCallingCode', defaultCallingCode);
    }
    fixture.componentRef.setInput('order', {
      ...makeOrder(),
      orderLines: [
        { id: 'l1', productId: 'p1', productUnitPrice: 10, quantity: 1, discount: 0, grossAmount: 10 },
      ],
    });
    fixture.componentRef.setInput('products', [PRODUCT]);
    fixture.componentRef.setInput('customers', []);
    fixture.componentRef.setInput('recipient', recipient);
    fixture.detectChanges();
    return fixture;
  }

  it('recipient mode shows the strip and no customer select', () => {
    const fixture = buildRecipient(RECIPIENT);
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('#ob-cust')).toBeNull();
    expect(el.querySelector('ef-select')).toBeNull();
    const strip = el.querySelector('.ob-recipient') as HTMLElement;
    expect(strip).toBeTruthy();
    // A row inside the existing header card, not a card of its own.
    expect(strip.closest('ef-card')?.querySelector('.ob-order-head')).toBeTruthy();
    expect(el.querySelectorAll('ef-card .ob-recipient').length).toBe(1);
    expect(strip.querySelector('.ob-recipient-name')?.textContent?.trim()).toBe('Salma Bennani');
    const tel = strip.querySelector('a.ob-recipient-phone') as HTMLAnchorElement;
    expect(tel.getAttribute('href')).toBe('tel:+212612345678');
    expect(tel.textContent?.trim()).toBe('+212 6 12 34 56 78');
    expect(strip.querySelector('.ob-recipient-city')?.textContent?.trim()).toBe('Casablanca');
    expect(strip.querySelector('.ob-recipient-address')?.textContent?.trim()).toBe(RECIPIENT.address);
  });

  it('recipient phone dials a national number in E.164 with the default calling code', () => {
    const fixture = buildRecipient({ name: 'Salma Bennani', phone: '06 12 34 56 78' }, '212');
    const tel = (fixture.nativeElement as HTMLElement).querySelector('a.ob-recipient-phone') as HTMLAnchorElement;
    expect(tel.getAttribute('href')).toBe('tel:+212612345678');
    // The number reads as the shopper typed it.
    expect(tel.textContent?.trim()).toBe('06 12 34 56 78');
  });

  it('recipient phone keeps an international number whatever the default', () => {
    const fixture = buildRecipient({ name: 'Salma Bennani', phone: '0033 6 12 34 56 78' }, '212');
    const tel = (fixture.nativeElement as HTMLElement).querySelector('a.ob-recipient-phone') as HTMLAnchorElement;
    expect(tel.getAttribute('href')).toBe('tel:+33612345678');
  });

  it('recipient phone dials a national number as is without a default calling code', () => {
    const fixture = buildRecipient({ name: 'Salma Bennani', phone: '06 12 34 56 78' });
    const tel = (fixture.nativeElement as HTMLElement).querySelector('a.ob-recipient-phone') as HTMLAnchorElement;
    expect(tel.getAttribute('href')).toBe('tel:0612345678');
  });

  it('recipient mode leaves out the parts it does not have', () => {
    const fixture = buildRecipient({ name: 'Salma Bennani', phone: null, city: '', address: null });
    const strip = (fixture.nativeElement as HTMLElement).querySelector('.ob-recipient') as HTMLElement;
    expect(strip.querySelector('.ob-recipient-phone')).toBeNull();
    expect(strip.querySelector('.ob-recipient-city')).toBeNull();
    expect(strip.querySelector('.ob-recipient-address')).toBeNull();
  });

  it('recipient mode validates without a customer', () => {
    const c = buildRecipient(RECIPIENT).componentInstance;
    expect(c.order().customerId).toBeFalsy();
    expect(c.validate().errors['customerId']).toBeUndefined();
    expect(c.validate().isValid).toBe(true);
    expect(c.isValid()).toBe(true);
  });

  it('recipient mode still applies every other rule', () => {
    const fixture = buildRecipient(RECIPIENT);
    fixture.componentInstance.order.update((o) => ({ ...o, orderLines: [] }));
    const result = fixture.componentInstance.validate();
    expect(result.errors['customerId']).toBeUndefined();
    expect(result.errors['orderLines']).toBeDefined();
    expect(result.isValid).toBe(false);
  });

  it('without a recipient the customer select stays and is required', () => {
    const fixture = buildRecipient(null);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ob-recipient')).toBeNull();
    expect(el.querySelector('ef-select')).toBeTruthy();
    expect(fixture.componentInstance.validate().errors['customerId']).toBeDefined();
  });

  it('recipient strip truncates a long address at 390 px', () => {
    const fixture = buildRecipient(RECIPIENT);
    const el = fixture.nativeElement as HTMLElement;
    const strip = el.querySelector('.ob-recipient') as HTMLElement;
    expect(getComputedStyle(strip).minWidth).toMatch(/^0(px)?$/);
    for (const part of ['.ob-recipient-name', '.ob-recipient-phone', '.ob-recipient-city', '.ob-recipient-address']) {
      const line = strip.querySelector(part) as HTMLElement;
      const style = getComputedStyle(line);
      expect(style.whiteSpace, part).toBe('nowrap');
      expect(style.overflow, part).toBe('hidden');
      expect(style.textOverflow, part).toBe('ellipsis');
      expect(style.minWidth, part).toMatch(/^0(px)?$/);
    }
    // The full address stays reachable when the line is cut.
    expect(strip.querySelector('.ob-recipient-address')?.getAttribute('title')).toBe(RECIPIENT.address);
  });
});

@Component({
  standalone: true,
  imports: [EfOrderBuilderComponent],
  template: `
    <ef-order-builder [order]="order" [products]="[]" [customers]="[]" [auditEntries]="audit">
      <section obRail class="host-rail-card">notes</section>
      <section class="host-unslotted">not in the rail</section>
    </ef-order-builder>
  `,
})
class RailHostComponent {
  order = makeOrder();
  audit = [{ operation: 'updated', occurredAt: new Date().toISOString(), changes: [] }];
}

describe('EfOrderBuilderComponent (rail slot)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RailHostComponent, TranslateModule.forRoot()],
    }).compileComponents();
  });

  it('projects [obRail] content into the rail between the totals and the history', () => {
    const fixture = TestBed.createComponent(RailHostComponent);
    fixture.detectChanges();
    const rail = (fixture.nativeElement as HTMLElement).querySelector('.ob-rail') as HTMLElement;
    const card = rail.querySelector('.host-rail-card') as HTMLElement;
    expect(card).toBeTruthy();

    const children = Array.from(rail.children);
    const totals = children.findIndex((c) => c.querySelector('.ob-totals'));
    const history = children.findIndex((c) => c.tagName.toLowerCase() === 'ef-change-history');
    const slotted = children.indexOf(card);
    expect(totals).toBeGreaterThanOrEqual(0);
    expect(history).toBeGreaterThan(slotted);
    expect(slotted).toBeGreaterThan(totals);

    // Content without the attribute is not projected anywhere.
    expect((fixture.nativeElement as HTMLElement).querySelector('.host-unslotted')).toBeNull();
  });
});
