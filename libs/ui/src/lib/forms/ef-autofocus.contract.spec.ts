import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { EfDatepickerComponent } from './ef-datepicker/ef-datepicker.component';
import { EfInputNumberComponent } from './ef-inputnumber/ef-inputnumber.component';
import { EfMultiSelectComponent } from './ef-multi-select/ef-multi-select.component';
import { EfPasswordComponent } from './ef-password/ef-password.component';
import { EfRadioComponent } from './ef-radio/ef-radio.component';
import { EfSelectComponent } from './ef-select/ef-select.component';
import { EfToggleSwitchComponent } from './ef-toggleswitch/ef-toggleswitch.component';

/**
 * PrimeNG's AutoFocus directive removes the `autofocus` attribute only when its
 * value is exactly `false`. Most PrimeNG form controls declare `autofocus` with
 * no initialiser, so an unbound control arrives as `undefined` and gets
 * `autofocus="true"` written on its input. The browser then focuses the first
 * such input on render and scrolls the page to it: a guide quiz with an
 * ef-radio far down the page opened 2,473px down. No wrapper may leave the flag
 * unbound, so no rendered element may carry the attribute.
 */
const OPTIONS = [
  { label: 'A', value: 'a' },
  { label: 'B', value: 'b' },
];

@Component({
  standalone: true,
  imports: [
    FormsModule,
    EfRadioComponent,
    EfSelectComponent,
    EfMultiSelectComponent,
    EfDatepickerComponent,
    EfPasswordComponent,
    EfToggleSwitchComponent,
    EfInputNumberComponent,
  ],
  template: `
    <ef-radio name="radio" [options]="options" optionValue="value" />
    <ef-select name="select" [options]="options" optionValue="value" />
    <ef-select name="selectMany" [options]="options" optionValue="value" [multiple]="true" />
    <ef-multi-select name="multi" [options]="options" optionValue="value" />
    <ef-datepicker name="date" />
    <ef-password name="password" />
    <ef-toggleswitch name="toggle" />
    <ef-inputnumber name="number" variant="primeng" />
  `,
})
class AllControlsHost {
  options = OPTIONS;
}

describe('ef-* form controls never claim autofocus', () => {
  const render = async () => {
    await TestBed.configureTestingModule({
      imports: [AllControlsHost, TranslateModule.forRoot()],
    }).compileComponents();
    const fixture = TestBed.createComponent(AllControlsHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const offenders = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('[autofocus]')).map(
      (el) => `${el.closest('ef-radio, ef-select, ef-multi-select, ef-datepicker, ef-password, ef-toggleswitch, ef-inputnumber')?.tagName.toLowerCase()} > ${el.tagName.toLowerCase()}`,
    );

  it('renders every wrapped PrimeNG control', async () => {
    const root = await render();
    expect(root.querySelectorAll('p-radiobutton').length).toBe(OPTIONS.length);
    for (const tag of ['p-select', 'p-multiselect', 'p-datepicker', 'p-password', 'p-toggleswitch', 'p-inputnumber']) {
      expect(root.querySelector(tag)).not.toBeNull();
    }
  });

  it('leaves no autofocus attribute on any rendered element', async () => {
    const root = await render();
    expect(offenders(root)).toEqual([]);
  });

  it('keeps ef-radio options unfocused on render', async () => {
    const root = await render();
    const radioInputs = Array.from(root.querySelectorAll('ef-radio input'));
    expect(radioInputs.length).toBe(OPTIONS.length);
    for (const input of radioInputs) expect(input.hasAttribute('autofocus')).toBe(false);
  });
});
