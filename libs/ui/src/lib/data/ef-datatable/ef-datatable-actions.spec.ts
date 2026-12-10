import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ScreenContext } from '@elasticias/screens';
import { Permissions } from '@elasticias/types';
import { TranslateModule } from '@ngx-translate/core';
import { EfDatatableComponent } from './ef-datatable.component';
import { EfDatatableActions, EfDatatableColumn } from './ef-datatable.component.types';

function fakeContext(granted: Permissions[]): ScreenContext {
  return { isGranted: (p: Permissions) => granted.includes(p) } as unknown as ScreenContext;
}

const ALL = [Permissions.Read, Permissions.Edit, Permissions.Delete, Permissions.Create];

@Component({
  standalone: true,
  imports: [EfDatatableComponent],
  template: `
    <ef-datatable
      [columns]="columns"
      [actions]="actions()"
      [context]="context()"
      [searchEntity]="searchEntity()"
    />
  `,
})
class TestHostComponent {
  columns: EfDatatableColumn[] = [{ field: 'name', header: 'name' }];
  actions = signal<EfDatatableActions | undefined>({});
  context = signal<ScreenContext | undefined>(fakeContext(ALL));
  searchEntity = signal({
    items: [{ name: 'Row' }],
    totalCount: 1,
    pagination: { pageNumber: 1, pageSize: 10 },
  });
}

describe('EfDatatable — action column flags', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  async function render(actions: EfDatatableActions, granted: Permissions[] = ALL) {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent, TranslateModule.forRoot()],
    }).compileComponents();
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.componentInstance.actions.set(actions);
    fixture.componentInstance.context.set(fakeContext(granted));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function icons(): string[] {
    const bar: HTMLElement | null = fixture.nativeElement.querySelector('tbody ef-datatable-actionbar');
    expect(bar).not.toBeNull();
    return Array.from(bar!.querySelectorAll('ef-button')).map(
      b => (b.querySelector('i, .p-button-icon, [class*="pi-"]')?.className ?? '') as string,
    );
  }

  const has = (list: string[], icon: string) => list.some(c => c.includes(icon));

  for (const position of ['start', 'end'] as const) {
    describe(`position ${position}`, () => {
      it('hides the duplicate button by default', async () => {
        await render({ position });
        const list = icons();
        expect(has(list, 'pi-copy')).toBe(false);
        expect(has(list, 'pi-pencil')).toBe(true);
        expect(has(list, 'pi-trash')).toBe(true);
      });

      it('shows the duplicate button when showDuplicate is true', async () => {
        await render({ position, showDuplicate: true });
        expect(has(icons(), 'pi-copy')).toBe(true);
      });

      it('hides edit and delete when showEdit and showDelete are false', async () => {
        await render({ position, showEdit: false, showDelete: false, showDuplicate: true });
        const list = icons();
        expect(has(list, 'pi-pencil')).toBe(false);
        expect(has(list, 'pi-trash')).toBe(false);
        expect(has(list, 'pi-copy')).toBe(true);
      });

      it('still hides edit and delete without the grants', async () => {
        await render({ position, showEdit: true, showDelete: true }, [Permissions.Read]);
        const list = icons();
        expect(has(list, 'pi-pencil')).toBe(false);
        expect(has(list, 'pi-trash')).toBe(false);
      });
    });
  }
});
