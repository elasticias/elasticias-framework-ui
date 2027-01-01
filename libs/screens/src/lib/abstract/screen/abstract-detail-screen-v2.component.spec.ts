import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CacheService, ConfirmDialogService, EfETagStore, ToastService } from '@elasticias/core';
import { Permissions } from '@elasticias/types';
import { StorageUtils } from '@elasticias/utils';
import { AbstractDetailScreenV2 } from './abstract-detail-screen-v2.component';
import { ScreenConfig } from '../../config/screen-config';
import { SCREEN_REF_DATA_SERVICE } from '../../services/screen-reference-data.service';
import { AUDIT_HISTORY_SERVICE } from '../../services/audit-history.service';

class FakeDetailClient {
  get() {
    return of({});
  }
  update() {
    return of({});
  }
  create() {
    return of({});
  }
}

class TestConfig extends ScreenConfig {
  static SCREEN = 'TestDetailItem';
  static SERVICE: any = FakeDetailClient;
}

@Component({ template: '', standalone: true })
class TestDetailScreen extends AbstractDetailScreenV2<{ id: string }> {
  readonly vetoed = signal(false);
  protected override getConfig() {
    return TestConfig;
  }
  protected override recordWritable(): boolean {
    return !this.vetoed();
  }
}

describe('AbstractDetailScreenV2 keyboard shortcut', () => {
  let fixture: ComponentFixture<TestDetailScreen>;
  let screen: TestDetailScreen;

  function fireModS(target: Element): void {
    const isMac = /mac/i.test(navigator.platform ?? '');
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true,
        cancelable: true,
        code: 'KeyS',
        key: 's',
        metaKey: isMac,
        ctrlKey: !isMac,
      }),
    );
  }

  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.clear();
    // The save shortcut is gated on the write grant; a new record needs Create.
    StorageUtils.setSession('CURRENT_USER_GRANTS', {
      TestDetailItem: { permissions: [Permissions.Read, Permissions.Create] },
    });
    await TestBed.configureTestingModule({
      imports: [TestDetailScreen],
      providers: [
        provideRouter([]),
        { provide: FakeDetailClient, useValue: new FakeDetailClient() },
        {
          provide: CacheService,
          useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } },
        },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError() { /* no-op */ } } },
        { provide: ConfirmDialogService, useValue: { confirm() { /* no-op */ } } },
        {
          provide: SCREEN_REF_DATA_SERVICE,
          useValue: {
            getReference: () => signal([]),
            hasReference: () => false,
            loadReferenceKeys: async () => { /* no-op */ },
            loadStaticRefs: async () => { /* no-op */ },
            refreshKeys: async () => { /* no-op */ },
            invalidateKeys: async () => { /* no-op */ },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TestDetailScreen);
    screen = fixture.componentInstance;
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    fixture.nativeElement.remove();
  });

  it('registers mod+s and runs save() even while a form field has focus', () => {
    // Stubbed out: this test is only about the shortcut reaching save(),
    // not about the create/navigate side effects a real save triggers.
    const saveSpy = vi.spyOn(screen, 'save').mockImplementation(() => undefined);

    // Every field in a real detail form is inside the screen: the save
    // shortcut has to reach save() from exactly this state, or the
    // browser's own Save Page dialog opens instead.
    const input = document.createElement('input');
    fixture.nativeElement.appendChild(input);
    input.focus();

    fireModS(input);

    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  it('unregisters its own instance without touching a sibling still alive', () => {
    const second = TestBed.createComponent(TestDetailScreen);
    second.detectChanges();
    document.body.appendChild(second.nativeElement);

    const secondSaveSpy = vi
      .spyOn(second.componentInstance, 'save')
      .mockImplementation(() => undefined);

    fixture.destroy();

    fireModS(document.body);

    expect(secondSaveSpy).toHaveBeenCalledTimes(1);

    second.nativeElement.remove();
  });
});

type Mode = 'new' | 'edit' | 'duplicate';

const fakeRefData = {
  getReference: () => signal([]),
  hasReference: () => false,
  loadReferenceKeys: async () => { /* no-op */ },
  loadStaticRefs: async () => { /* no-op */ },
  refreshKeys: async () => { /* no-op */ },
  invalidateKeys: async () => { /* no-op */ },
};

function routeFor(mode: Mode) {
  const params = mode === 'new' ? {} : { id: '42' };
  const query = mode === 'duplicate' ? { mode: 'duplicate' } : {};
  return {
    paramMap: of(convertToParamMap(params)),
    queryParamMap: of(convertToParamMap(query)),
    snapshot: { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) },
  };
}

describe('AbstractDetailScreenV2 write gating', () => {
  let client: FakeDetailClient;
  let confirmSpy: ReturnType<typeof vi.fn>;

  async function create(
    mode: Mode,
    permissions: Permissions[],
  ): Promise<ComponentFixture<TestDetailScreen>> {
    sessionStorage.clear();
    localStorage.clear();
    StorageUtils.setSession('CURRENT_USER_GRANTS', { TestDetailItem: { permissions } });
    client = new FakeDetailClient();
    confirmSpy = vi.fn();
    await TestBed.configureTestingModule({
      imports: [TestDetailScreen],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: routeFor(mode) },
        { provide: FakeDetailClient, useValue: client },
        {
          provide: CacheService,
          useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } },
        },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError() { /* no-op */ } } },
        { provide: ConfirmDialogService, useValue: { confirm: confirmSpy } },
        { provide: SCREEN_REF_DATA_SERVICE, useValue: fakeRefData },
      ],
    }).compileComponents();
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(TestDetailScreen);
    fixture.detectChanges();
    return fixture;
  }

  const R = [Permissions.Read];
  const RC = [Permissions.Read, Permissions.Create];
  const RE = [Permissions.Read, Permissions.Edit];

  const matrix: Array<[Mode, string, Permissions[], boolean]> = [
    ['new', 'Read', R, false],
    ['new', 'Read+Create', RC, true],
    ['new', 'Read+Edit', RE, false],
    ['edit', 'Read', R, false],
    ['edit', 'Read+Create', RC, false],
    ['edit', 'Read+Edit', RE, true],
    ['duplicate', 'Read', R, false],
    ['duplicate', 'Read+Create', RC, true],
    ['duplicate', 'Read+Edit', RE, false],
  ];

  it.each(matrix)('%s with %s -> canWrite %s', async (mode, _label, perms, expected) => {
    const screen = (await create(mode, perms)).componentInstance;
    expect(screen.canWrite()).toBe(expected);
    expect(screen.readOnlyMode()).toBe(!expected);
  });

  it('is read-only when the grants blob has no entry for the screen', async () => {
    const screen = (await create('new', [])).componentInstance;
    expect(screen.canWrite()).toBe(false);
  });

  it('follows a mode switch on the same instance', async () => {
    const screen = (await create('edit', RE)).componentInstance;
    expect(screen.canWrite()).toBe(true);
    screen.duplicateMode.set(true);
    expect(screen.canWrite()).toBe(false);
  });

  it('lets a screen veto the write of a record whatever the grants, and follows the veto live', async () => {
    const screen = (await create('edit', [Permissions.Read, Permissions.Edit, Permissions.Create])).componentInstance;
    expect(screen.canWrite()).toBe(true);
    screen.vetoed.set(true);
    expect(screen.canWrite()).toBe(false);
    expect(screen.readOnlyMode()).toBe(true);
    expect(screen.context.canWrite?.()).toBe(false);
    screen.vetoed.set(false);
    expect(screen.canWrite()).toBe(true);
  });

  it('exposes canWrite on the ScreenContext for the toolbar', async () => {
    const screen = (await create('new', RC)).componentInstance;
    expect(screen.context.canWrite?.()).toBe(true);
  });

  it('does not save, nor call beforeSave, when it cannot write', async () => {
    const screen = (await create('edit', R)).componentInstance;
    const beforeSave = vi.spyOn(screen as any, 'beforeSave');
    const update = vi.spyOn(client, 'update');
    const createOp = vi.spyOn(client, 'create');
    screen.save();
    expect(beforeSave).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(createOp).not.toHaveBeenCalled();
  });

  it('mod+s does not reach the backend without the write grant', async () => {
    const fixture = await create('new', R);
    const createOp = vi.spyOn(client, 'create');
    document.body.appendChild(fixture.nativeElement);
    const isMac = /mac/i.test(navigator.platform ?? '');
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', {
        bubbles: true, cancelable: true, code: 'KeyS', key: 's', metaKey: isMac, ctrlKey: !isMac,
      }),
    );
    expect(createOp).not.toHaveBeenCalled();
    fixture.nativeElement.remove();
  });

  it('saves when it can write', async () => {
    const screen = (await create('edit', RE)).componentInstance;
    const update = vi.spyOn(client, 'update');
    screen.save();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('creates when it can write a new record', async () => {
    const screen = (await create('new', RC)).componentInstance;
    const createOp = vi.spyOn(client, 'create');
    screen.save();
    expect(createOp).toHaveBeenCalledTimes(1);
  });

  it('does not open the delete confirmation without Delete', async () => {
    const screen = (await create('edit', RE)).componentInstance;
    screen.delete();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('opens the delete confirmation with Delete', async () => {
    const screen = (await create('edit', [Permissions.Read, Permissions.Delete])).componentInstance;
    screen.delete();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('does not navigate to duplicate without Create', async () => {
    const screen = (await create('edit', [Permissions.Read, Permissions.Edit, Permissions.Duplicate]))
      .componentInstance;
    const router = TestBed.inject(Router);
    screen.duplicate();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('navigates to duplicate with Create', async () => {
    const screen = (await create('edit', [Permissions.Read, Permissions.Create])).componentInstance;
    const router = TestBed.inject(Router);
    screen.duplicate();
    expect(router.navigate).toHaveBeenCalledTimes(1);
  });
});

/**
 * An ActivatedRoute that moves the way the real one does: the router sets
 * `snapshot` to the next state first, then pushes queryParams, then params
 * (`advanceActivatedRoute` in @angular/router), each only when it changed.
 */
class SteppedRoute {
  snapshot: { paramMap: ReturnType<typeof convertToParamMap>; queryParamMap: ReturnType<typeof convertToParamMap> };
  private readonly params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  private readonly query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  readonly paramMap;
  readonly queryParamMap;

  constructor(params: Record<string, string>, query: Record<string, string>) {
    this.snapshot = { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) };
    this.params$ = new BehaviorSubject(this.snapshot.paramMap);
    this.query$ = new BehaviorSubject(this.snapshot.queryParamMap);
    this.paramMap = this.params$.asObservable();
    this.queryParamMap = this.query$.asObservable();
  }

  navigate(params: Record<string, string>, query: Record<string, string>): void {
    const prev = this.snapshot;
    this.snapshot = { paramMap: convertToParamMap(params), queryParamMap: convertToParamMap(query) };
    if (JSON.stringify(prev.queryParamMap) !== JSON.stringify(this.snapshot.queryParamMap)) {
      this.query$.next(this.snapshot.queryParamMap);
    }
    if (JSON.stringify(prev.paramMap) !== JSON.stringify(this.snapshot.paramMap)) {
      this.params$.next(this.snapshot.paramMap);
    }
  }
}

/** Every get() stays in flight until the test resolves it, in any order. */
class DeferredDetailClient {
  readonly gets: Array<{ id: string; reply: Subject<any> }> = [];
  get(id: string) {
    const reply = new Subject<any>();
    this.gets.push({ id, reply });
    return reply.asObservable();
  }
  update() { return of({}); }
  create() { return of({}); }

  resolve(index: number, body: any): void {
    this.gets[index].reply.next(body);
    this.gets[index].reply.complete();
  }

  fail(index: number, error: any): void {
    this.gets[index].reply.error(error);
  }
}

class DeferredAuditService {
  readonly gets: Array<{ id: string; reply: Subject<any[]> }> = [];
  get(_entityType: string, id: string) {
    const reply = new Subject<any[]>();
    this.gets.push({ id, reply });
    return reply.asObservable();
  }
  resolve(index: number, entries: any[]): void {
    this.gets[index].reply.next(entries);
    this.gets[index].reply.complete();
  }
}

class AuditedConfig extends ScreenConfig {
  static SCREEN = 'TestDetailItem';
  static SERVICE: any = DeferredDetailClient;
  static AUDIT_ENTITY_TYPE = 'TestItem';
}

@Component({ template: '', standalone: true })
class AuditedDetailScreen extends AbstractDetailScreenV2<{ id: string; name?: string }> {
  protected override getConfig() {
    return AuditedConfig;
  }
}

describe('AbstractDetailScreenV2 route changes on a reused instance', () => {
  let route: SteppedRoute;
  let client: DeferredDetailClient;
  let audit: DeferredAuditService;

  let fixture: ComponentFixture<AuditedDetailScreen>;

  async function open(params: Record<string, string>, query: Record<string, string>) {
    sessionStorage.clear();
    localStorage.clear();
    StorageUtils.setSession('CURRENT_USER_GRANTS', {
      TestDetailItem: { permissions: [Permissions.Read, Permissions.Create, Permissions.Edit] },
    });
    route = new SteppedRoute(params, query);
    client = new DeferredDetailClient();
    audit = new DeferredAuditService();
    await TestBed.configureTestingModule({
      imports: [AuditedDetailScreen],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: route },
        { provide: DeferredDetailClient, useValue: client },
        { provide: AUDIT_HISTORY_SERVICE, useValue: audit },
        {
          provide: CacheService,
          useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } },
        },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError() { /* no-op */ } } },
        { provide: ConfirmDialogService, useValue: { confirm() { /* no-op */ } } },
        { provide: SCREEN_REF_DATA_SERVICE, useValue: fakeRefData },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AuditedDetailScreen);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  // Créer on a duplicate: details/SRC?mode=duplicate -> details/NEW, same
  // route config, so Angular keeps the component and only the route emits.
  it('loads only the new id when a saved duplicate moves to its own record', async () => {
    const screen = await open({ id: 'SRC' }, { mode: 'duplicate' });
    expect(client.gets.map(g => g.id)).toEqual(['SRC']);
    client.resolve(0, { name: 'source' });

    route.navigate({ id: 'NEW' }, {});

    expect(client.gets.map(g => g.id)).toEqual(['SRC', 'NEW']);
    expect(screen.entityId()).toBe('NEW');
    expect(screen.duplicateMode()).toBe(false);
    expect(screen.editionState()).toBe(true);
  });

  it('ends on the new entity when the superseded GET answers last', async () => {
    const screen = await open({ id: 'SRC' }, { mode: 'duplicate' });

    route.navigate({ id: 'NEW' }, {});

    const newIndex = client.gets.findIndex(g => g.id === 'NEW');
    client.resolve(newIndex, { name: 'new' });
    client.gets.forEach((g, i) => {
      if (g.id === 'SRC') client.resolve(i, { name: 'source' });
    });

    expect(screen.entity().name).toBe('new');
    expect(screen.entity().id).toBe('NEW');
    expect(screen.loading()).toBe(false);
  });

  it('keeps the latest loadData() when an earlier one answers after it', async () => {
    const screen = await open({ id: 'A' }, {});

    screen.entityId.set('B');
    screen.loadData();

    client.resolve(1, { name: 'b' });
    client.resolve(0, { name: 'a' });

    expect(screen.entity().name).toBe('b');
    expect(screen.entity().id).toBe('B');
  });

  it('keeps the latest audit history when an earlier one answers after it', async () => {
    const screen = await open({ id: 'A' }, {});
    client.resolve(0, { name: 'a' });

    screen.entityId.set('B');
    screen.loadData();
    client.resolve(1, { name: 'b' });

    expect(audit.gets.map(g => g.id)).toEqual(['A', 'B']);
    audit.resolve(1, [{ id: 'entry-b' }]);
    audit.resolve(0, [{ id: 'entry-a' }]);

    expect(screen.auditEntries()).toEqual([{ id: 'entry-b' }]);
  });

  it('reloads the same record once when duplicate mode is cancelled', async () => {
    const screen = await open({ id: 'SRC' }, { mode: 'duplicate' });

    route.navigate({ id: 'SRC' }, {});

    expect(client.gets.map(g => g.id)).toEqual(['SRC', 'SRC']);
    expect(screen.duplicateMode()).toBe(false);
    expect(screen.editionState()).toBe(true);
  });

  it('reloads once when only an unrelated query param changes', async () => {
    await open({ id: 'A' }, { x: '1' });

    route.navigate({ id: 'A' }, { x: '2' });

    expect(client.gets.map(g => g.id)).toEqual(['A', 'A']);
  });

  it('resets to an empty entity, without a GET, when it moves to /details', async () => {
    const screen = await open({ id: 'SRC' }, {});
    client.resolve(0, { name: 'source' });

    route.navigate({}, {});

    expect(client.gets.length).toBe(1);
    expect(screen.entityId()).toBeNull();
    expect(screen.editionState()).toBe(false);
    expect(screen.entity()).toEqual({});
  });

  it('does not show the previous record\'s history under the next one', async () => {
    const screen = await open({ id: 'SRC' }, {});
    client.resolve(0, { name: 'source' });
    expect(audit.gets.map(g => g.id)).toEqual(['SRC']);

    route.navigate({ id: 'NEW' }, {});
    audit.resolve(0, [{ id: 'entry-src' }]);

    expect(screen.auditEntries()).toEqual([]);
  });

  it('does not leave the previous record on screen when the next one fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const screen = await open({ id: 'SRC' }, {});
    client.resolve(0, { name: 'source' });
    audit.resolve(0, [{ id: 'entry-src' }]);

    route.navigate({ id: 'NEW' }, {});
    client.fail(1, { message: 'boom' });

    expect(screen.entityId()).toBe('NEW');
    expect(screen.entity()).toEqual({});
    expect(screen.auditEntries()).toEqual([]);
    expect(screen.errorMsg()).toBe('boom');
  });

  it('keeps the record on screen when reloading that same record fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const screen = await open({ id: 'SRC' }, {});
    client.resolve(0, { name: 'source' });

    screen.loadData();
    client.fail(1, { message: 'boom' });

    expect(screen.entity().name).toBe('source');
  });

  it('clears the remembered ETags before each of its own loads, so its GET takes the current version', async () => {
    const screen = await open({ id: 'A' }, {});
    const clear = vi.spyOn(TestBed.inject(EfETagStore), 'clear');

    screen.loadData();

    expect(clear).toHaveBeenCalledTimes(1);
    expect(client.gets.length).toBe(2);
  });

  it('clears the remembered ETags when it closes', async () => {
    await open({ id: 'A' }, {});
    const clear = vi.spyOn(TestBed.inject(EfETagStore), 'clear');

    fixture.destroy();

    expect(clear).toHaveBeenCalled();
  });

  it('drops a load still in flight when the screen is destroyed', async () => {
    const screen = await open({ id: 'SRC' }, {});
    const afterLoad = vi.spyOn(screen as any, 'afterLoad');

    fixture.destroy();
    client.resolve(0, { name: 'source' });

    expect(afterLoad).not.toHaveBeenCalled();
    expect(audit.gets).toEqual([]);
  });

  it('drops a history request still in flight when the screen is destroyed', async () => {
    const screen = await open({ id: 'SRC' }, {});
    client.resolve(0, { name: 'source' });

    fixture.destroy();
    audit.resolve(0, [{ id: 'entry-src' }]);

    expect(screen.auditEntries()).toEqual([]);
  });

  it('does not let a GET still in flight fill the empty /details form', async () => {
    const screen = await open({ id: 'SRC' }, {});

    route.navigate({}, {});
    client.resolve(0, { name: 'source' });

    expect(screen.entity()).toEqual({});
    expect(screen.loading()).toBe(false);
  });
});

describe('AbstractDetailScreenV2 stale save', () => {
  let client: FakeDetailClient & { gets: number };
  let confirmSpy: ReturnType<typeof vi.fn>;
  let toastError: ReturnType<typeof vi.fn>;

  class StaleClient {
    gets = 0;
    failWith: unknown = null;
    get() {
      this.gets++;
      return of({});
    }
    update() {
      return throwError(() => this.failWith);
    }
    create() {
      return throwError(() => this.failWith);
    }
  }

  class StaleConfig extends ScreenConfig {
    static SCREEN = 'TestDetailItem';
    static SERVICE: any = StaleClient;
    static STALE_RULE_CODES = ['BR_SO_0123'];
  }

  class DefaultConfig extends ScreenConfig {
    static SCREEN = 'TestDetailItem';
    static SERVICE: any = StaleClient;
  }

  @Component({ template: '', standalone: true })
  class StaleScreen extends AbstractDetailScreenV2<{ id: string }> {
    protected override getConfig() {
      return StaleConfig;
    }
  }

  @Component({ template: '', standalone: true })
  class DefaultStaleScreen extends AbstractDetailScreenV2<{ id: string }> {
    protected override getConfig() {
      return DefaultConfig;
    }
  }

  class SingletonStaleScreen extends AbstractDetailScreenV2<{ id: string }> {
    protected override getConfig() {
      return DefaultConfig;
    }
    override save(): void {
      this.serviceInstance.update(this.entityId(), this.entity()).subscribe({
        error: (err: unknown) => this.handleSaveFailure(err),
      });
    }
  }

  async function create<T extends AbstractDetailScreenV2>(cls: new () => T, mode: 'edit' | 'new' = 'edit') {
    sessionStorage.clear();
    localStorage.clear();
    StorageUtils.setSession('CURRENT_USER_GRANTS', {
      TestDetailItem: { permissions: [Permissions.Read, Permissions.Edit, Permissions.Create] },
    });
    const stale = new StaleClient();
    client = stale as any;
    confirmSpy = vi.fn();
    toastError = vi.fn();
    await TestBed.configureTestingModule({
      imports: [cls],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: routeFor(mode) },
        { provide: StaleClient, useValue: stale },
        {
          provide: CacheService,
          useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } },
        },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError: toastError } },
        { provide: ConfirmDialogService, useValue: { confirm: confirmSpy } },
        { provide: SCREEN_REF_DATA_SERVICE, useValue: fakeRefData },
      ],
    }).compileComponents();
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(cls);
    fixture.detectChanges();
    return { screen: fixture.componentInstance, stale };
  }

  const problem = (status: number, ruleCode?: string) => ({ status, ruleCode, detail: 'x', errors: {} });

  it('offers a reload after a 422 whose rule code is configured, without its own toast', async () => {
    const { screen, stale } = await create(StaleScreen);
    stale.failWith = problem(422, 'BR_SO_0123');
    screen.save();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    const opts = confirmSpy.mock.calls[0][0];
    expect(opts.messageKey).toBe('ef_stale_reload_confirm');
    expect(opts.acceptLabelKey).toBe('ef_stale_reload');
    expect(toastError).not.toHaveBeenCalled();
  });

  it('reloads the record when the user accepts, and keeps the edits when they decline', async () => {
    const { screen, stale } = await create(StaleScreen);
    stale.failWith = problem(422, 'BR_SO_0123');
    const before = stale.gets;
    screen.save();
    confirmSpy.mock.calls[0][0].reject?.();
    expect(stale.gets).toBe(before);
    confirmSpy.mock.calls[0][0].accept();
    expect(stale.gets).toBe(before + 1);
  });

  it('offers a reload for a 412 without any config', async () => {
    const { screen, stale } = await create(DefaultStaleScreen);
    stale.failWith = problem(412, 'BR_FW_0001');
    screen.save();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('offers a reload for a bare 412 too', async () => {
    const { screen, stale } = await create(DefaultStaleScreen);
    stale.failWith = problem(412);
    screen.save();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('offers a reload from a screen that overrides save() and calls handleSaveFailure', async () => {
    const { screen, stale } = await create(SingletonStaleScreen);
    stale.failWith = problem(412, 'BR_FW_0001');
    screen.save();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('offers a reload for a 412 beside a module code', async () => {
    const { screen, stale } = await create(StaleScreen);
    stale.failWith = problem(412, 'BR_FW_0001');
    screen.save();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });

  it('a 409 duplicate is not offered a reload', async () => {
    const { screen, stale } = await create(DefaultStaleScreen);
    stale.failWith = problem(409);
    screen.save();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('a 409 is not stale even when the config lists rule codes', async () => {
    const { screen, stale } = await create(StaleScreen);
    stale.failWith = problem(409);
    screen.save();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('does not treat an unlisted 422 rule code as stale', async () => {
    const { screen, stale } = await create(StaleScreen);
    stale.failWith = problem(422, 'BR_OTHER_0001');
    screen.save();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('does not offer a reload when creating', async () => {
    const { screen, stale } = await create(StaleScreen, 'new');
    stale.failWith = problem(409);
    screen.save();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('reads an NSwag exception shape', async () => {
    const { screen, stale } = await create(StaleScreen);
    stale.failWith = { status: 422, response: JSON.stringify({ ruleCode: 'BR_SO_0123' }) };
    screen.save();
    expect(confirmSpy).toHaveBeenCalledTimes(1);
  });
});

describe('AbstractDetailScreenV2 RELOAD_AFTER_SAVE', () => {
  class ReloadClient {
    gets = 0;
    revision = 1;
    sent: number[] = [];
    updateReturns: (id: string) => unknown = () => undefined;
    get() {
      this.gets++;
      return of({ revision: this.revision });
    }
    update(id: string, e: { revision: number }) {
      this.sent.push(e.revision);
      this.revision++;
      return of(this.updateReturns(id));
    }
    create() {
      return of({});
    }
  }
  class ReloadConfig extends ScreenConfig {
    static SCREEN = 'TestDetailItem';
    static SERVICE: any = ReloadClient;
    static RELOAD_AFTER_SAVE = true;
  }
  class PlainConfig extends ScreenConfig {
    static SCREEN = 'TestDetailItem';
    static SERVICE: any = ReloadClient;
  }
  @Component({ template: '', standalone: true })
  class ReloadScreen extends AbstractDetailScreenV2<any> {
    protected override getConfig() { return ReloadConfig; }
  }
  @Component({ template: '', standalone: true })
  class PlainScreen extends AbstractDetailScreenV2<any> {
    protected override getConfig() { return PlainConfig; }
  }

  async function make(cls: new () => AbstractDetailScreenV2<any>) {
    sessionStorage.clear();
    localStorage.clear();
    StorageUtils.setSession('CURRENT_USER_GRANTS', {
      TestDetailItem: { permissions: [Permissions.Read, Permissions.Edit, Permissions.Create] },
    });
    const client = new ReloadClient();
    await TestBed.configureTestingModule({
      imports: [cls],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: routeFor('edit') },
        { provide: ReloadClient, useValue: client },
        { provide: CacheService, useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } } },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError() { /* no-op */ } } },
        { provide: ConfirmDialogService, useValue: { confirm() { /* no-op */ } } },
        { provide: SCREEN_REF_DATA_SERVICE, useValue: fakeRefData },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(cls);
    fixture.detectChanges();
    return { screen: fixture.componentInstance, client };
  }

  it('save then save sends the fresh revision (reloads with a GET when the response is not the record)', async () => {
    const { screen, client } = await make(ReloadScreen);
    const gets = client.gets;
    screen.save();
    expect(client.gets).toBe(gets + 1);
    screen.save();
    expect(client.sent).toEqual([1, 2]);
  });

  it('uses an update response that is the saved record, without a second GET', async () => {
    const { screen, client } = await make(ReloadScreen);
    const id = screen.entityId();
    client.updateReturns = () => ({ id, revision: 9 });
    const gets = client.gets;
    screen.save();
    expect(client.gets).toBe(gets);
    expect((screen.entity() as any).revision).toBe(9);
  });

  it('leaves the record untouched by default', async () => {
    const { screen, client } = await make(PlainScreen);
    const gets = client.gets;
    screen.save();
    screen.save();
    expect(client.gets).toBe(gets);
    expect(client.sent).toEqual([1, 1]);
  });
});

describe('AbstractDetailScreenV2 audit value lists', () => {
  class ValueListsConfig extends ScreenConfig {
    static SCREEN = 'TestDetailItem';
    static SERVICE: any = FakeDetailClient;
    static AUDIT_VALUE_LISTS: Record<string, string> = { status: 'order_status' };
    static AUDIT_ENTITY_TYPE = 'EmailTemplate';
  }

  @Component({ template: '', standalone: true })
  class ValueListsScreen extends AbstractDetailScreenV2<{ id: string }> {
    protected override getConfig() {
      return ValueListsConfig;
    }
  }

  @Component({ template: '', standalone: true })
  class PlainScreen extends AbstractDetailScreenV2<{ id: string }> {
    protected override getConfig() {
      return TestConfig;
    }
  }

  async function make(cmp: any) {
    sessionStorage.clear();
    localStorage.clear();
    const requested: string[][] = [];
    await TestBed.configureTestingModule({
      imports: [cmp],
      providers: [
        provideRouter([]),
        { provide: FakeDetailClient, useValue: new FakeDetailClient() },
        { provide: ActivatedRoute, useValue: routeFor('new') },
        { provide: CacheService, useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } } },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError() { /* no-op */ } } },
        { provide: ConfirmDialogService, useValue: { confirm() { /* no-op */ } } },
        {
          provide: SCREEN_REF_DATA_SERVICE,
          useValue: {
            ...fakeRefData,
            getReference: (k: string) => signal(k === 'order_status' ? [{ code: 'x', label: 'X' }] : []),
            loadStaticRefs: async (keys: string[]) => { requested.push(keys); },
          },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(cmp);
    fixture.detectChanges();
    return { screen: fixture.componentInstance as any, requested };
  }

  it('resolves the declared lists from the loaded static lists and loads them', async () => {
    const { screen, requested } = await make(ValueListsScreen);
    expect(screen.auditValueLists()).toEqual({ status: [{ code: 'x', label: 'X' }] });
    expect(requested.flat()).toContain('order_status');
  });

  it('is empty when the config declares none', async () => {
    const { screen } = await make(PlainScreen);
    expect(screen.auditValueLists()).toEqual({});
  });

  it('exposes the config AUDIT_ENTITY_TYPE for ef-change-history [entityType]', async () => {
    const { screen } = await make(ValueListsScreen);
    expect(screen.auditEntityType()).toBe('EmailTemplate');
  });

  it('exposes null when the config sets no AUDIT_ENTITY_TYPE', async () => {
    const { screen } = await make(PlainScreen);
    expect(screen.auditEntityType()).toBeNull();
  });
});

@Component({ template: '', standalone: true })
class NoListDetailScreen extends AbstractDetailScreenV2<{ id: string }> {
  protected override getConfig() {
    return TestConfig;
  }
  protected override hasList(): boolean {
    return false;
  }
}

/**
 * The way back to the list lives on the context, so ef-detail-toolbar can
 * draw the arrow on every detail screen. A screen has a list when its URL
 * holds `/details` (the rule navigateBack() follows); a singleton such as a
 * tenant profile has none, and gets no arrow.
 */
describe('AbstractDetailScreenV2 back to the list', () => {
  async function open(
    url: string,
    mode: Mode = 'edit',
    component: typeof TestDetailScreen | typeof NoListDetailScreen = TestDetailScreen,
  ) {
    sessionStorage.clear();
    localStorage.clear();
    StorageUtils.setSession('CURRENT_USER_GRANTS', { TestDetailItem: { permissions: [Permissions.Read] } });
    await TestBed.configureTestingModule({
      imports: [component],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: routeFor(mode) },
        { provide: FakeDetailClient, useValue: new FakeDetailClient() },
        {
          provide: CacheService,
          useValue: { configure() { /* no-op */ }, getCache: () => null, setCache() { /* no-op */ } },
        },
        { provide: ToastService, useValue: { showSuccess() { /* no-op */ }, showError() { /* no-op */ } } },
        { provide: ConfirmDialogService, useValue: { confirm() { /* no-op */ } } },
        { provide: SCREEN_REF_DATA_SERVICE, useValue: fakeRefData },
      ],
    }).compileComponents();
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'url', 'get').mockReturnValue(url);
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    return { fixture, screen: fixture.componentInstance, router };
  }

  it('stamps backToList on a /details URL, and it navigates to the list', async () => {
    const { screen, router } = await open('/sales/orders/details/42');
    expect(screen.context.backToList).toBeTypeOf('function');
    screen.context.backToList!();
    expect(router.navigate).toHaveBeenCalledWith(['/sales/orders']);
  });

  it('stamps it on a new record and on a duplicate too (both stay under /details)', async () => {
    const created = await open('/sales/orders/details', 'new');
    expect(created.screen.context.backToList).toBeTypeOf('function');
    TestBed.resetTestingModule();
    const dup = await open('/sales/orders/details/42?mode=duplicate', 'duplicate');
    expect(dup.screen.context.backToList).toBeTypeOf('function');
  });

  it('leaves it unset on a singleton URL with no /details', async () => {
    const { screen } = await open('/admin/tenant-profile');
    expect(screen.context.backToList).toBeUndefined();
  });

  it('lets a screen opt out by overriding hasList()', async () => {
    const { screen } = await open('/sales/orders/details/42', 'edit', NoListDetailScreen);
    expect(screen.context.backToList).toBeUndefined();
  });

});
