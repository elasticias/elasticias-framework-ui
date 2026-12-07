import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { EfPillGroupComponent, EfPillItem } from './ef-pill-group.component';

const ITEMS: EfPillItem[] = [
  { value: 'all', labelKey: 'all' },
  { value: 'draft', labelKey: 'draft' },
];

@Component({
  standalone: true,
  imports: [EfPillGroupComponent],
  template: `<ef-pill-group [items]="items" [(value)]="status" />`,
})
class TwoWayHost {
  items = ITEMS;
  status = signal<string | null>('all');
}

@Component({
  standalone: true,
  imports: [EfPillGroupComponent],
  template: `<ef-pill-group [items]="items" (valueChange)="picked.push($event)" />`,
})
class OutputOnlyHost {
  items = ITEMS;
  picked: string[] = [];
}

@Component({
  standalone: true,
  imports: [EfPillGroupComponent],
  template: `<ef-pill-group [items]="items" [wrap]="wrap" />`,
})
class WrapHost {
  items = ITEMS;
  wrap = true;
}

function setup<T>(host: new () => T) {
  TestBed.configureTestingModule({ imports: [host, TranslateModule.forRoot()] });
  const fixture = TestBed.createComponent(host);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const pill = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('.ef-pill')).find(
      (b) => b.textContent?.includes(label),
    ) as HTMLButtonElement;
  return { fixture, pill };
}

describe('ef-pill-group: selection', () => {
  it('writes the picked value back through [(value)]', () => {
    const { fixture, pill } = setup(TwoWayHost);
    expect(pill('all').getAttribute('aria-selected')).toBe('true');

    pill('draft').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('draft');
    expect(pill('draft').getAttribute('aria-selected')).toBe('true');
  });

  it('follows a value set by the caller', () => {
    const { fixture, pill } = setup(TwoWayHost);
    fixture.componentInstance.status.set('draft');
    fixture.detectChanges();
    expect(pill('draft').getAttribute('aria-selected')).toBe('true');
  });

  it('shows the pick as selected when the caller only listens to valueChange', () => {
    const { fixture, pill } = setup(OutputOnlyHost);

    pill('draft').click();
    fixture.detectChanges();

    expect(fixture.componentInstance.picked).toEqual(['draft']);
    expect(pill('draft').getAttribute('aria-selected')).toBe('true');
  });

  it('does not re-emit when the selected pill is clicked again', () => {
    const { fixture, pill } = setup(OutputOnlyHost);
    pill('draft').click();
    pill('draft').click();
    expect(fixture.componentInstance.picked).toEqual(['draft']);
  });
});

describe('ef-pill-group: icons', () => {
  @Component({
    standalone: true,
    imports: [EfPillGroupComponent],
    template: `<ef-pill-group [items]="items" [value]="'wa'" />`,
  })
  class IconHost {
    items: EfPillItem[] = [
      { value: 'wa', labelKey: 'WhatsApp', icon: 'pi-whatsapp', iconColor: '#25D366' },
      { value: 'none', labelKey: 'Autre' },
    ];
  }

  it('draws the icon before the label when the item has one', () => {
    const { fixture } = setup(IconHost);
    const pills = fixture.nativeElement.querySelectorAll('.ef-pill') as NodeListOf<HTMLElement>;
    const icon = pills[0].querySelector('i.pi.pi-whatsapp') as HTMLElement;
    expect(icon).toBeTruthy();
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.nextElementSibling?.classList.contains('ef-pill__label')).toBe(true);
  });

  it('passes the item iconColor to the icon as a custom property', () => {
    const { fixture } = setup(IconHost);
    const icon = fixture.nativeElement.querySelector('.ef-pill i.pi') as HTMLElement;
    expect(icon.style.getPropertyValue('--ef-pill-icon-color')).toBe('#25D366');
  });

  it('renders no icon element for an item without one', () => {
    const { fixture } = setup(IconHost);
    const pills = fixture.nativeElement.querySelectorAll('.ef-pill') as NodeListOf<HTMLElement>;
    expect(pills[1].querySelector('i')).toBeNull();
  });

  it('scrolls one row by default and wraps only when asked', () => {
    const { fixture } = setup(OutputOnlyHost);
    const track = (fixture.nativeElement as HTMLElement).querySelector('.ef-pill-group__track')!;
    expect(track.classList.contains('is-wrap')).toBe(false);

    TestBed.resetTestingModule();
    const wrapped = setup(WrapHost);
    const wrapTrack = (wrapped.fixture.nativeElement as HTMLElement).querySelector('.ef-pill-group__track')!;
    expect(wrapTrack.classList.contains('is-wrap')).toBe(true);
    // The hairline border rule is scoped to the wrap class, so plain groups are unchanged.
    const rules = Array.from(document.styleSheets).flatMap(sh => Array.from(sh.cssRules)).map(r => r.cssText);
    expect(rules.some(t => t.includes('.is-wrap') && t.includes('.ef-pill') && t.includes('border'))).toBe(true);
  });
});
