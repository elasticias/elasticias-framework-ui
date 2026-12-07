import {
    AfterViewInit,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    DestroyRef,
    ElementRef,
    EmbeddedViewRef,
    HostListener,
    LOCALE_ID,
    TemplateRef,
    ViewChild,
    ViewContainerRef,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { CommonModule, formatDate } from '@angular/common';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ZIndexUtils } from 'primeng/utils';
import { EF_BUSINESS_TIME_ZONE, EfViewportService, businessToday } from '@elasticias/core';
import { EfLabelComponent } from '../../layout/ef-label/ef-label.component';
import { EfClearButtonComponent } from '../ef-clear-button/ef-clear-button.component';
import { AbstractEfFormControl } from '../abstract-ef-form-control.component';
import {
    EfDatePreset,
    EfDatePresetKey,
    EfDateRange,
} from './ef-datepicker-advanced.types';
import { placeDpPanel } from './ef-datepicker-advanced.placement';

/** Value shape emitted / accepted by the field-mode ControlValueAccessor.
 *  Mirrors PrimeNG's `p-datepicker`: a lone `Date` for single selection,
 *  a `[start, end]` tuple for a range — so `ef-datepicker-advanced` is a
 *  drop-in replacement for the legacy `ef-datepicker` in forms. */
export type EfDateFieldValue = Date | [Date, Date] | null;
/** What the form receives: a Date shape, or with `valueFormat="local-datetime"` wall-time strings. */
export type EfDateFieldOutput = EfDateFieldValue | string | [string, string];

/**
 * Comptoir period selector for smart-bars — a pill trigger ("Date — 30
 * derniers jours v") that opens a popover with a preset list and an
 * optional custom-range view (full month calendar with range band).
 *
 * Replaces the legacy `ef-preset-pill` for date filters and the
 * date-range mini-popover that screens used to roll inline.
 *
 * ```html
 * <ef-datepicker-advanced
 *   [activePreset]="dateFilter().presetKey"
 *   [start]="dateFilter().start"
 *   [end]="dateFilter().end"
 *   triggerLabelKey="filter_date"
 *   (rangeChange)="onDateChange($event)"
 * />
 * ```
 *
 * Built-in presets (computed from `today` at open time):
 * `today`, `this_week`, `this_month`, `last_30_days`, `last_90_days`,
 * `this_quarter`, `this_year`. Override with `[presets]="customList"`
 * if you need a different set. `all_time` (no bounds, emitted as null
 * start and end) is also recognised, and offered first in the default
 * list with `allowAllTime`.
 */
@Component({
    selector: 'ef-datepicker-advanced',
    standalone: true,
    imports: [CommonModule, TranslateModule, EfLabelComponent, EfClearButtonComponent],
    templateUrl: './ef-datepicker-advanced.component.html',
    styleUrl: './ef-datepicker-advanced.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '[class.dp-host--field]': "mode() === 'field'" },
})
export class EfDatepickerAdvancedComponent
    extends AbstractEfFormControl
    implements ControlValueAccessor, AfterViewInit {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly locale = inject(LOCALE_ID);
    private readonly translate = inject(TranslateService);
    private readonly vcr = inject(ViewContainerRef);
    private readonly destroyRef = inject(DestroyRef);
    private readonly cdr = inject(ChangeDetectorRef);
    private readonly viewport = inject(EfViewportService);
    /** The shop's IANA zone, or undefined for the browser zone. */
    private readonly businessZone = inject(EF_BUSINESS_TIME_ZONE, { optional: true }) ?? undefined;

    /** The one picker whose panel is open on the page, if any. A click on
     *  another picker's trigger never reaches the document (the trigger
     *  stops it), so opening a picker closes this one explicitly. */
    private static openPicker: EfDatepickerAdvancedComponent | null = null;

    /**
     * Self-injected form control (present only when the consumer binds
     * `[(ngModel)]` / `formControlName` in field mode). We register as its
     * `valueAccessor` manually — same pattern as `ef-datepicker` — so no
     * `NG_VALUE_ACCESSOR` provider is needed and there's no circular DI.
     * `null` in filter mode (the output-only smart-bar usage).
     */
    readonly ngControl = inject(NgControl, { self: true, optional: true });

    /** Always-present wrapper — the anchor for portal positioning (the
     *  trigger itself lives behind an `@if`, so we anchor to the host box). */
    @ViewChild('anchorEl', { static: true })
    private anchorEl!: ElementRef<HTMLElement>;

    /** Panel template — instantiated and attached to <body> on open. */
    @ViewChild('panelTpl', { static: true })
    private panelTpl!: TemplateRef<unknown>;

    /** Active embedded view + its root node, while the panel is open. */
    private panelView: EmbeddedViewRef<unknown> | null = null;
    private panelRoot: HTMLElement | null = null;
    /** Every root node the panel template rendered (the sheet backdrop too). */
    private portalNodes: HTMLElement[] = [];
    private repositionListener: ((event: Event) => void) | null = null;
    private resizeObserver: ResizeObserver | null = null;
    private repositionFrame = 0;

    /** Phone width (EfViewportService, <= 767px): the panel opens as a
     *  full-width bottom sheet with 48px targets instead of a popover. */
    readonly sheet = computed(() => this.viewport.isMobile());

    /** The dialog's accessible name: the field's own label in field mode
     *  (the panel no longer repeats it as a visible title), else the
     *  trigger label. */
    readonly panelLabelKey = computed(() =>
        this.mode() === 'field' && this.labelKey() ? this.labelKey() : this.triggerLabelKey(),
    );
    readonly panelLabel = computed(() =>
        this.mode() === 'field' && !this.labelKey() && this.label() ? this.label() : this.triggerLabel(),
    );

    constructor() {
        super();
        // Register as our own NgControl's value accessor (field mode only).
        if (this.ngControl) this.ngControl.valueAccessor = this;

        // React to `open` toggling: attach / detach the body-portaled panel.
        effect(() => {
            if (this.open()) this.attachPortal();
            else this.detachPortal();
        });

        // Crossing the phone breakpoint while open would leave a popover
        // styled as a sheet, or the reverse. Close rather than morph.
        let wasSheet = this.sheet();
        effect(() => {
            const isSheet = this.sheet();
            if (isSheet !== wasSheet && this.open()) this.close();
            wasSheet = isSheet;
        });

        // Last-line cleanup if the host is destroyed while the panel is open
        // (route change, *ngIf collapse, …) — orphan DOM is the worst.
        this.destroyRef.onDestroy(() => this.detachPortal());
    }

    ngAfterViewInit(): void {
        // Field-mode validation display (`showRequired` / `isInvalid` /
        // `serverErrors`) reads NgControl state through plain getters. We're
        // OnPush + signal-driven, so a parent flipping touched/validity —
        // notably `form.markAllAsTouched()` on submit, which emits no value or
        // status change — wouldn't re-render this component and the error /
        // red border would go stale. Mirror the control's events (Angular 18+
        // `AbstractControl.events`: value, status, touched, pristine) into
        // change detection. No-op in filter mode (no NgControl).
        this.ngControl?.control?.events
            ?.pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.cdr.markForCheck());
    }

    /* ── Inputs ─────────────────────────────────────────────────── */

    /** Trigger left-side label (translation key). Default: `'filter_date'`. */
    readonly triggerLabelKey = input<string>('filter_date');
    /** Direct label fallback when `triggerLabelKey` is empty. */
    readonly triggerLabel = input<string>('');

    /**
     * Override the default preset list. The component ships sensible
     * defaults for `today`, `this_week`, `this_month`, `last_30_days`,
     * `last_90_days`, `this_quarter`, `this_year` — pass anything to
     * replace them outright (e.g. include a `last_year` preset).
     */
    readonly presets = input<ReadonlyArray<EfDatePreset> | undefined>(undefined);

    /** Currently active preset key (controlled). */
    readonly activePreset = input<EfDatePresetKey | undefined>(undefined);

    /** Currently selected start (controlled — pairs with `activePreset`). */
    readonly start = input<Date | null | undefined>(undefined);
    /** Currently selected end. */
    readonly end = input<Date | null | undefined>(undefined);

    /* `disabled` inherited from AbstractEfFormControl (effective = isDisabled). */

    /** Show a `'Personnalisé…'` row that opens the calendar view. */
    readonly allowCustomRange = input(true, { transform: booleanAttribute });

    /**
     * Offer an `all_time` row ("Toute la période") at the top of the
     * default preset list. Picking it emits `start: null, end: null`.
     * Off by default because a report screen needs a bounded period;
     * list screens whose search treats null dates as "no filter" turn
     * it on so the user can get back to the unfiltered list. Ignored
     * when `[presets]` is supplied.
     */
    readonly allowAllTime = input(false, { transform: booleanAttribute });

    /* ── Field mode (form control) ──────────────────────────────────
       `'filter'` (default) is the existing smart-bar period selector:
       preset list + custom range, output-only via `rangeChange`.
       `'field'` turns the component into a Comptoir-styled form control
       (ControlValueAccessor) that replaces the legacy `ef-datepicker`:
       no presets, opens straight to the calendar, and binds with
       `[(ngModel)]` / `formControlName`. */

    /** Component behaviour: smart-bar filter vs. form field. */
    readonly mode = input<'filter' | 'field'>('filter');

    /** Field mode only — pick a single date or a `[start, end]` range. */
    readonly selectionMode = input<'single' | 'range'>('range');

    /** Field mode trigger appearance: a labelled field box (default) or
     *  the rounded pill used by filter mode. */
    readonly variant = input<'field' | 'pill'>('field');

    /**
     * Field mode only — also pick a time (24h `HH:mm`, free minutes).
     * Single: the calendar no longer commits on day-click; a time field +
     * Apply appear. Range: an `HH:mm` field sits under each of Du / Au.
     * The committed value is a `Date` with hours/minutes set (not
     * start-of-day) and the trigger renders `DD/MM/YYYY HH:mm`.
     */
    readonly showTime = input(false, { transform: booleanAttribute });

    /**
     * Field mode only: the value shape the form sees.
     * - `'date'` (default): a `Date` (or `[start, end]`).
     * - `'local-datetime'`: wall time as a `yyyy-MM-ddTHH:mm` string (or a
     *   pair), read and written from the date's local components, never
     *   through UTC. For times that belong to another zone than the
     *   browser's (a shop's opening time, an offer's start), where the
     *   server converts and the browser must not. A string in any other
     *   shape (seconds, `Z`, an offset) is ignored rather than guessed.
     */
    readonly valueFormat = input<'date' | 'local-datetime'>('date');

    /* label / labelKey / placeholder / placeholderKey / ariaLabel / ariaLabelKey
       / required / inputId / name / errors (+ resolvedExternalErrors) all
       inherited from AbstractEfFormControl. */

    /* ── Outputs ────────────────────────────────────────────────── */

    /** Emitted whenever a preset or applied custom range changes. */
    readonly rangeChange = output<EfDateRange>();
    /** Forwarded when the popover opens / closes (mirrors ef-row-actions). */
    readonly opened = output<void>();
    readonly closed = output<void>();

    /* ── State ──────────────────────────────────────────────────── */

    readonly open = signal(false);
    readonly view = signal<'presets' | 'custom'>('presets');

    /**
     * Custom view sub-mode: the day grid, the month picker, or the year
     * picker. Clicking the month / year labels in the calendar header
     * drills into the corresponding picker; selecting a cell returns to
     * the day grid.
     */
    readonly calMode = signal<'days' | 'months' | 'years'>('days');

    /** First year shown in the 12-cell year picker grid. */
    readonly yearWindowStart = signal<number>(this.startOfYearWindow(this.now().getFullYear()));

    /** Custom view: month being displayed (1st of the month, 00:00). */
    readonly visibleMonth = signal<Date>(this.startOfMonth(this.now()));

    /** Custom view: working start/end, before the user clicks Apply. */
    readonly draftStart = signal<Date | null>(null);
    readonly draftEnd = signal<Date | null>(null);

    /** Effective preset list — defaults if none provided. */
    readonly effectivePresets = computed<ReadonlyArray<EfDatePreset>>(
        () =>
            this.presets() ??
            (this.allowAllTime()
                ? [{ key: 'all_time', labelKey: 'date_preset_all_time' }, ...this.defaultPresets]
                : this.defaultPresets),
    );

    /** Current value resolved against today's date. */
    readonly resolvedRange = computed<EfDateRange>(() => {
        const key = this.activePreset() ?? 'last_30_days';
        const explicitStart = this.start();
        const explicitEnd = this.end();
        if (explicitStart && explicitEnd) {
            return this.buildRange(key, explicitStart, explicitEnd);
        }
        return this.computePresetRange(key);
    });

    /** 7×6 grid for the visible month, prev/next-month overflow days included. */
    readonly calendarGrid = computed(() => this.buildMonthGrid(this.visibleMonth()));

    /** Day-of-week labels from CLDR (Mon-first). */
    readonly dowLabels = computed(() => this.buildDowLabels());

    /** Month + year title for the calendar header. */
    readonly monthLabel = computed(() => {
        const d = this.visibleMonth();
        return formatDate(d, 'LLLL', this.locale)
            .replace(/^./, c => c.toUpperCase());
    });
    readonly yearLabel = computed(() => formatDate(this.visibleMonth(), 'yyyy', this.locale));

    /** Range label for the year-picker header, e.g. `2024 – 2035`. */
    readonly yearWindowLabel = computed(() => {
        const start = this.yearWindowStart();
        return `${start} – ${start + 11}`;
    });

    /** 12 abbreviated months for the month picker (Jan…Déc), CLDR-localised. */
    readonly monthCells = computed(() => {
        const visible = this.visibleMonth();
        const today = this.now();
        return Array.from({ length: 12 }, (_, m) => ({
            month: m,
            label: formatDate(new Date(2000, m, 1), 'LLL', this.locale)
                .replace(/^./, c => c.toUpperCase()),
            active: m === visible.getMonth(),
            today: m === today.getMonth() && visible.getFullYear() === today.getFullYear(),
        }));
    });

    /** 12 consecutive years for the year picker, starting at `yearWindowStart`. */
    readonly yearCells = computed(() => {
        const start = this.yearWindowStart();
        const visibleYear = this.visibleMonth().getFullYear();
        const todayYear = this.now().getFullYear();
        return Array.from({ length: 12 }, (_, i) => {
            const year = start + i;
            return { year, active: year === visibleYear, today: year === todayYear };
        });
    });

    /** Live duration in days for the draft range. Mirrors `applyCustomRange`:
     *  a lone start is treated as a single-day range (→ "1 jour"). */
    readonly draftDurationDays = computed(() => {
        const s = this.draftStart();
        if (!s) return 0;
        const e = this.draftEnd() ?? s;
        return Math.round((this.startOfDay(e).getTime() - this.startOfDay(s).getTime()) / 86_400_000) + 1;
    });

    /** Du / Au inputs as DD/MM/YYYY strings (kept in sync with drafts). */
    readonly fromText = computed(() => this.formatDayInput(this.draftStart()));
    readonly toText = computed(() => this.formatDayInput(this.draftEnd()));

    /* ── Field mode: committed value (ControlValueAccessor) ──────────
       The trigger in field mode renders THIS — the committed CVA value —
       not the drafts (mid-selection) nor `resolvedRange()` (filter-only). */

    /** Bumps whenever the language or its translations change, so the
     *  placeholder below re-reads the dictionary. */
    private readonly i18nTick = toSignal(
        merge(this.translate.onLangChange, this.translate.onTranslationChange),
        { initialValue: null },
    );

    /**
     * Placeholder of the typed-date inputs. The parser takes ASCII digits
     * only, day first (`\d` and the keydown filter are [0-9/]), so the hint
     * spells that order in the reader's terms, in Latin letters: `JJ/MM/AAAA`
     * for French, `DD/MM/YYYY` otherwise, Arabic included. An Arabic-word
     * pattern (يوم/شهر/سنة) would lay out right to left, the reverse of the
     * digits the user then types. An app can override it per language with
     * the `date_input_placeholder` key.
     */
    readonly datePlaceholder = computed(() => {
        this.i18nTick();
        const key = 'date_input_placeholder';
        const translated = this.translate.instant(key);
        if (typeof translated === 'string' && translated && translated !== key) return translated;
        return String(this.locale).toLowerCase().startsWith('fr') ? 'JJ/MM/AAAA' : 'DD/MM/YYYY';
    });

    /** Committed value pushed in via `writeValue` / day-pick / Apply. */
    private readonly fieldValue = signal<EfDateFieldValue>(null);

    /* isDisabled (the `[disabled]` input OR form-driven) and updateDisabledState
       are inherited from AbstractEfFormControl. */

    /** Committed start / end derived from `fieldValue`. */
    readonly fieldStart = computed<Date | null>(() => {
        const v = this.fieldValue();
        if (!v) return null;
        return Array.isArray(v) ? v[0] ?? null : v;
    });
    readonly fieldEnd = computed<Date | null>(() => {
        const v = this.fieldValue();
        return v && Array.isArray(v) ? v[1] ?? null : null;
    });

    /** Whether the field currently holds a value (vs. placeholder). */
    readonly hasFieldValue = computed(() => this.fieldStart() != null);

    /** Text rendered in the field-mode trigger (date, +time when enabled). */
    readonly fieldDisplay = computed<string>(() => {
        const s = this.fieldStart();
        if (!s) return '';
        const fmt = this.showTime() ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy';
        const from = formatDate(s, fmt, this.locale);
        if (this.selectionMode() === 'single') return from;
        const e = this.fieldEnd();
        return e ? `${from} — ${formatDate(e, fmt, this.locale)}` : from;
    });

    /* ── Time drafts (field mode + showTime) ────────────────────────
       Tracked separately from the day drafts so the calendar stays
       start-of-day internally; date + time are merged only at commit. */
    readonly draftStartTime = signal<{ h: number; m: number }>({ h: 0, m: 0 });
    readonly draftEndTime = signal<{ h: number; m: number }>({ h: 0, m: 0 });

    /** Du / Au time inputs as `HH:mm` strings (kept in sync with drafts). */
    readonly fromTimeText = computed(() => this.formatTime(this.draftStartTime()));
    readonly toTimeText = computed(() => this.formatTime(this.draftEndTime()));

    private onChange: (value: EfDateFieldOutput) => void = () => { /* noop */ };
    private onTouched: () => void = () => { /* noop */ };

    /* effectiveId / errorsId / _autoId inherited from AbstractEfFormControl. */

    /** Required error is shown once the control is touched. */
    get showRequired(): boolean {
        const ctrl = this.ngControl?.control;
        return !!(ctrl?.hasError('required') && ctrl?.touched);
    }
    /** Backend validation messages stashed under `serverError`. */
    get serverErrors(): string[] | null {
        return this.resolvedExternalErrors() ?? (this.ngControl?.control?.errors?.['serverError'] as string[]) ?? null;
    }
    /** Invalid + interacted — drives the red border on the field box. */
    get isInvalid(): boolean {
        if (this.resolvedExternalErrors()?.length) return true;
        const ctrl = this.ngControl?.control;
        return !!(ctrl?.invalid && (ctrl?.touched || ctrl?.dirty));
    }

    /* ── ControlValueAccessor ───────────────────────────────────── */

    writeValue(value: Date | Date[] | string | string[] | number | null | undefined): void {
        if (this.valueFormat() === 'local-datetime') {
            this.fieldValue.set(this.coerceLocal(value));
            return;
        }
        this.fieldValue.set(this.coerceValue(value as Date | Date[] | string | number | null | undefined));
    }
    registerOnChange(fn: (value: EfDateFieldOutput) => void): void {
        this.onChange = fn;
    }
    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }
    setDisabledState(isDisabled: boolean): void {
        this.updateDisabledState(isDisabled);
    }

    /* ── Clearable (field + single mode only) ───────────────────── *
     * showClear / canClear inherited from AbstractEfFormControl. Only offer
     * the inline clear ✕ for a single-date field with a committed value —
     * range clearing is intentionally left out. */
    protected override get hasValue(): boolean {
        return this.selectionMode() === 'single' && this.hasFieldValue();
    }

    override clearValue(): void {
        this.fieldValue.set(null);
        this.onChange(null);
        this.onTouched();
    }

    /** Normalise whatever a form pushes in to our internal value shape.
     *  Tolerates `null`, `[start, null]`, strings/epochs, and stray
     *  multi-element arrays (keeps the first two). */
    private coerceValue(value: Date | Date[] | string | number | null | undefined): EfDateFieldValue {
        if (value == null) return null;
        if (Array.isArray(value)) {
            const start = this.toDate(value[0]);
            if (!start) return null;
            const end = this.toDate(value[1]);
            return end ? [start, end] : start;
        }
        return this.toDate(value);
    }

    /** `local-datetime` in: `yyyy-MM-ddTHH:mm` built into a Date from its
     *  parts (local time), never through `Date` string parsing. */
    private coerceLocal(value: unknown): EfDateFieldValue {
        if (value == null) return null;
        if (Array.isArray(value)) {
            const start = this.parseLocalDateTime(value[0]);
            if (!start) return null;
            const end = this.parseLocalDateTime(value[1]);
            return end ? [start, end] : start;
        }
        return this.parseLocalDateTime(value);
    }

    /** "Now" for presets and the today marker: the real instant in the browser
     *  zone, or the business-zone calendar day (at 00:00) when the app set one. */
    private now(): Date {
        return this.businessZone ? businessToday(this.businessZone) : new Date();
    }

    private parseLocalDateTime(v: unknown): Date | null {
        if (typeof v !== 'string') return null;
        const m = v.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
        if (!m) return null;
        const [y, mo, d, h, mi] = m.slice(1).map(Number);
        const date = new Date(y, mo - 1, d, h, mi, 0, 0);
        // Reject a rollover (31 Feb, 25:00) instead of showing another day.
        if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
        // A wall time inside a spring-forward gap (02:30 where the clock jumps
        // from 02:00 to 03:00) is moved forward by Date; the time then no longer
        // matches what was written, so refuse it instead of showing 03:30.
        if (date.getHours() !== h || date.getMinutes() !== mi) return null;
        return date;
    }

    /** `local-datetime` out: the Date's local components, zero-padded. */
    private formatLocalDateTime(d: Date): string {
        const p = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    }

    private toOutput(value: Date | [Date, Date]): EfDateFieldOutput {
        if (this.valueFormat() !== 'local-datetime') return value;
        return Array.isArray(value)
            ? [this.formatLocalDateTime(value[0]), this.formatLocalDateTime(value[1])]
            : this.formatLocalDateTime(value);
    }

    private toDate(v: unknown): Date | null {
        // Preserve the time component — `showTime` mode needs it; date-only
        // paths re-normalise to start-of-day when they seed the calendar and
        // when they commit, so nothing leaks the stray time.
        if (v == null) return null;
        if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
        if (typeof v === 'string' || typeof v === 'number') {
            const d = new Date(v);
            return isNaN(d.getTime()) ? null : d;
        }
        return null;
    }

    /** Commit a field-mode value: update internal state, notify the form,
     *  and close the popover. `single` → `Date`, `range` → `[start, end]`. */
    private commitField(value: Date | [Date, Date]): void {
        this.fieldValue.set(value);
        this.onChange(this.toOutput(value));
        this.close(true);
    }

    /** Merge a day with a draft time. Returns start-of-day when `showTime`
     *  is off, so date-only commits stay time-free. */
    private composeDateTime(day: Date, time: { h: number; m: number }): Date {
        const base = this.startOfDay(day);
        if (this.showTime()) base.setHours(time.h, time.m, 0, 0);
        return base;
    }

    /** Format a draft time as zero-padded `HH:mm`. */
    private formatTime(t: { h: number; m: number }): string {
        return `${String(t.h).padStart(2, '0')}:${String(t.m).padStart(2, '0')}`;
    }

    /** Parse `H:mm` … `HH:mm` (24h) → `{h, m}`, or null when out of range. */
    private parseTimeInput(raw: string): { h: number; m: number } | null {
        const m = raw.trim().match(/^(\d{1,2}):(\d{1,2})$/);
        if (!m) return null;
        const h = +m[1];
        const min = +m[2];
        if (h > 23 || min > 59) return null;
        return { h, m: min };
    }

    /** Allow only digits and `:` while typing a time; Enter commits via blur. */
    onTimeKeydown(event: KeyboardEvent, el: HTMLInputElement): void {
        if (event.key === 'Enter') {
            el.blur();
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key.length > 1) return;
        if (!/[0-9:]/.test(event.key)) event.preventDefault();
    }

    /** Commit a typed `HH:mm` value to the start or end draft time. */
    commitTimeInput(which: 'start' | 'end', el: HTMLInputElement): void {
        const parsed = this.parseTimeInput(el.value);
        if (!parsed) {
            el.value = which === 'start' ? this.fromTimeText() : this.toTimeText();
            return;
        }
        if (which === 'start') this.draftStartTime.set(parsed);
        else this.draftEndTime.set(parsed);
        el.value = which === 'start' ? this.fromTimeText() : this.toTimeText();
    }

    /* ── Trigger / popover ──────────────────────────────────────── */

    toggle(event: MouseEvent): void {
        event.stopPropagation();
        if (this.isDisabled()) return;
        this.open.update(v => !v);
        if (this.open()) {
            const previous = EfDatepickerAdvancedComponent.openPicker;
            if (previous && previous !== this) previous.close();
            EfDatepickerAdvancedComponent.openPicker = this;
            this.calMode.set('days');
            if (this.mode() === 'field') {
                // No presets in field mode — open straight to the calendar.
                this.view.set('custom');
                this.seedDraftFromValue();
                const anchor = this.draftStart() ?? this.now();
                this.visibleMonth.set(this.startOfMonth(anchor));
            } else if (this.activePreset() === 'custom') {
                // The active range was hand-picked, so the preset list has
                // nothing selected to show. Reopen where it was chosen, with
                // the calendar already sitting on those dates.
                this.openCustomView();
            } else {
                this.view.set('presets');
                this.seedDraftFromValue();
            }
            this.opened.emit();
        } else {
            this.onTouched();
            this.closed.emit();
        }
    }

    /**
     * Close the panel. `returnFocus` puts focus back on the trigger; Escape
     * and a commit pass it, so a keyboard user is not dropped on <body>
     * when the panel's DOM goes. An outside click or another picker opening
     * does not, since the user has just put focus somewhere else.
     */
    close(returnFocus = false): void {
        if (!this.open()) return;
        this.open.set(false);
        if (EfDatepickerAdvancedComponent.openPicker === this) EfDatepickerAdvancedComponent.openPicker = null;
        this.onTouched();
        this.closed.emit();
        if (returnFocus) this.focusTrigger();
    }

    /** The trigger sits behind an `@if` (field box or pill), so find it now. */
    private focusTrigger(): void {
        this.host.nativeElement
            .querySelector<HTMLButtonElement>('.dp__field-trigger, .dp__trigger')
            ?.focus();
    }

    @HostListener('document:click', ['$event'])
    onDocumentClick(event: MouseEvent): void {
        if (!this.open()) return;
        const target = event.target as Node | null;
        if (!target) return;
        // Trigger sits inside the host element …
        if (this.host.nativeElement.contains(target)) return;
        // … the panel is portaled to <body>, so check it separately.
        if (this.panelRoot && this.panelRoot.contains(target)) return;
        this.close();
    }

    /** The phone sheet is aria-modal, so Tab wraps inside it instead of
     *  reaching the page behind the backdrop. */
    @HostListener('document:keydown', ['$event'])
    onTab(event: KeyboardEvent): void {
        if (event.key !== 'Tab') return;
        const root = this.panelRoot;
        if (!this.open() || !this.sheet() || !root) return;
        const items = Array.from(
            root.querySelectorAll<HTMLElement>('button, input, select, textarea, [href], [tabindex]'),
        ).filter(el => !el.hasAttribute('disabled') && el.tabIndex >= 0 && !el.closest('.dp__view:not(.active)'));
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (!root.contains(active)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && active === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
        }
    }

    @HostListener('document:keydown.escape')
    onEscape(): void {
        if (!this.open()) return;
        // Drill back out one level at a time: year/month picker → day grid
        // → presets → closed.
        if (this.view() === 'custom' && this.calMode() !== 'days') {
            this.calMode.set('days');
            return;
        }
        // Field mode has no preset view to drill back to — Escape closes.
        if (this.view() === 'custom' && this.mode() !== 'field') {
            this.backToPresets();
            return;
        }
        this.close(true);
    }

    /* ── Preset actions ─────────────────────────────────────────── */

    selectPreset(preset: EfDatePreset): void {
        if (preset.key === 'custom') {
            this.openCustomView();
            return;
        }
        const range = this.computePresetRange(preset.key);
        this.rangeChange.emit(range);
        this.close(true);
    }

    isActivePreset(key: EfDatePresetKey): boolean {
        return (this.activePreset() ?? 'last_30_days') === key;
    }

    presetHint(preset: EfDatePreset): string {
        if (preset.hintFn) return preset.hintFn(this.now());
        return this.builtInHint(preset.key);
    }

    /* ── Custom view ────────────────────────────────────────────── */

    openCustomView(): void {
        this.view.set('custom');
        this.calMode.set('days');
        this.seedDraftFromValue();
        const anchor = this.draftStart() ?? this.now();
        this.visibleMonth.set(this.startOfMonth(anchor));
    }

    backToPresets(): void {
        this.view.set('presets');
        this.calMode.set('days');
    }

    /* ── Calendar header navigation (context-aware) ─────────────────
         The same ‹ / › chevrons step by month (day grid), by year
         (month picker), or by 12-year page (year picker). */

    headerPrev(): void {
        this.stepHeader(-1);
    }

    headerNext(): void {
        this.stepHeader(1);
    }

    private stepHeader(dir: 1 | -1): void {
        switch (this.calMode()) {
            case 'days':
                this.visibleMonth.update(d => this.addMonths(d, dir));
                break;
            case 'months':
                this.visibleMonth.update(d => this.addMonths(d, dir * 12));
                break;
            case 'years':
                this.yearWindowStart.update(y => y + dir * 12);
                break;
        }
    }

    /* ── Month / year pickers ───────────────────────────────────── */

    /** Open the month picker (triggered by clicking the month label). */
    openMonthPicker(): void {
        this.calMode.set('months');
    }

    /** Open the year picker (triggered by clicking the year label). */
    openYearPicker(): void {
        this.yearWindowStart.set(this.startOfYearWindow(this.visibleMonth().getFullYear()));
        this.calMode.set('years');
    }

    /** Pick a month → jump the day grid to it. */
    selectMonth(month: number): void {
        this.visibleMonth.update(d => new Date(d.getFullYear(), month, 1));
        this.calMode.set('days');
    }

    /** Pick a year → keep the current month, return to the day grid. */
    selectYear(year: number): void {
        this.visibleMonth.update(d => new Date(year, d.getMonth(), 1));
        this.calMode.set('days');
    }

    /* ── Editable Du / Au inputs ────────────────────────────────────
         The text inputs are no longer read-only — the user can type a
         `JJ/MM/AAAA` date. We commit on blur / Enter: a valid date updates
         the matching draft (auto-swapping if end precedes start) and moves
         the calendar to it; an invalid one reverts the field to canonical. */

    /** Allow only digits and `/` for printable keys; Enter commits via blur. */
    onDateKeydown(event: KeyboardEvent, el: HTMLInputElement): void {
        if (event.key === 'Enter') {
            el.blur();
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        // Multi-char keys (Backspace, ArrowLeft, Tab, Delete, …) pass through.
        if (event.key.length > 1) return;
        if (!/[0-9/]/.test(event.key)) event.preventDefault();
    }

    /** Commit a typed `JJ/MM/AAAA` value to the start or end draft. */
    commitDateInput(which: 'start' | 'end', el: HTMLInputElement): void {
        const parsed = this.parseDayInput(el.value);
        if (!parsed) {
            // Invalid → restore the canonical text for this field.
            el.value = which === 'start' ? this.fromText() : this.toText();
            return;
        }

        if (which === 'start') {
            this.draftStart.set(parsed);
            const end = this.draftEnd();
            // New start after the existing end → drop the now-invalid end.
            if (end && parsed.getTime() > end.getTime()) this.draftEnd.set(null);
        } else {
            const start = this.draftStart();
            if (start && parsed.getTime() < start.getTime()) {
                // End before start → swap so the range stays ordered.
                this.draftStart.set(parsed);
                this.draftEnd.set(start);
            } else {
                this.draftEnd.set(parsed);
            }
        }

        this.visibleMonth.set(this.startOfMonth(parsed));
        // Re-sync to canonical (zero-padded) regardless of how it was typed.
        el.value = which === 'start' ? this.fromText() : this.toText();
    }

    /* ── Portal (panel rendered as a child of <body>) ─────────────
       The panel is appended to <body>, so no ancestor's overflow (a card,
       a table scroller, the shell's content area) can clip it, and it is
       fixed to the viewport, so it can never extend the page. PrimeNG's
       ZIndexUtils gives it the next overlay layer: a picker opened inside
       a dialog (1101 and up) paints above that dialog. The CDK overlay
       container sits at a flat 1000, below every PrimeNG dialog, and the
       CDK is not a dependency of this library. */

    private attachPortal(): void {
        if (this.panelView || !this.panelTpl) return;

        this.panelView = this.vcr.createEmbeddedView(this.panelTpl);
        this.panelView.detectChanges();

        this.portalNodes = this.panelView.rootNodes.filter(
            (n: Node): n is HTMLElement => n instanceof HTMLElement,
        );
        const root = this.portalNodes.find(n => n.classList.contains('dp__panel'));
        if (!root) return;

        this.panelRoot = root;
        // The panel leaves the host's subtree, so it would lose a `dir` set
        // on an ancestor below <html>; carry the direction across.
        root.setAttribute('dir', this.isRtl() ? 'rtl' : 'ltr');
        for (const node of this.portalNodes) {
            document.body.appendChild(node);
            ZIndexUtils.set('overlay', node, 1000);
        }

        // The sheet is pinned to the bottom edge by CSS; only the popover
        // follows its trigger. On a phone the on-screen keyboard fires
        // resize and scroll, which must not move or close the sheet.
        if (this.sheet()) {
            this.focusIntoSheet(root);
            return;
        }

        this.positionPanel();
        this.repositionListener = (event: Event) => {
            // A scroll inside the panel itself does not move the trigger.
            if (event.type === 'scroll' && event.target instanceof Node && root.contains(event.target)) return;
            this.schedulePosition();
        };
        document.addEventListener('scroll', this.repositionListener, { capture: true, passive: true });
        window.addEventListener('resize', this.repositionListener, { passive: true });
        // The content changes height (day grid ↔ month grid, a time row):
        // re-decide the side so the taller view still fits.
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => this.schedulePosition());
            this.resizeObserver.observe(root);
        }
    }

    private detachPortal(): void {
        if (this.repositionListener) {
            document.removeEventListener('scroll', this.repositionListener, { capture: true });
            window.removeEventListener('resize', this.repositionListener);
            this.repositionListener = null;
        }
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        if (this.repositionFrame) {
            cancelAnimationFrame(this.repositionFrame);
            this.repositionFrame = 0;
        }
        for (const node of this.portalNodes) {
            ZIndexUtils.clear(node);
            node.parentNode?.removeChild(node);
        }
        this.portalNodes = [];
        this.panelRoot = null;
        if (this.panelView) {
            this.panelView.destroy();
            this.panelView = null;
        }
        if (EfDatepickerAdvancedComponent.openPicker === this) EfDatepickerAdvancedComponent.openPicker = null;
    }

    /** The sheet is modal and sits at the end of <body>, far from the
     *  trigger in tab order, so focus moves into it: the picked day, else
     *  today, else the first day of the month. A day, not the date input,
     *  which would raise the on-screen keyboard over the calendar. */
    private focusIntoSheet(root: HTMLElement): void {
        const day =
            root.querySelector<HTMLButtonElement>('.dp__view.active .dp__cal-day.range-start') ??
            root.querySelector<HTMLButtonElement>('.dp__view.active .dp__cal-day.today') ??
            root.querySelector<HTMLButtonElement>('.dp__view.active .dp__cal-day:not(.out)') ??
            root.querySelector<HTMLButtonElement>('.dp__view.active button');
        day?.focus();
    }

    private schedulePosition(): void {
        if (this.repositionFrame) return;
        this.repositionFrame = requestAnimationFrame(() => {
            this.repositionFrame = 0;
            this.positionPanel();
        });
    }

    /** Place the popover against the trigger (see `placeDpPanel`). Sizes
     *  come from offsetWidth / scrollHeight, not getBoundingClientRect:
     *  the entry animation scales the panel, and scrollHeight still tells
     *  the natural height once a previous placement capped it. */
    private positionPanel(): void {
        const panel = this.panelRoot;
        if (!panel || this.sheet()) return;
        const anchor = this.triggerRect();
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = document.documentElement.clientHeight || window.innerHeight;
        const place = placeDpPanel({
            anchor,
            panel: { width: panel.offsetWidth || 340, height: panel.scrollHeight || 0 },
            viewport: { width: vw, height: vh },
            rtl: this.isRtl(),
        });
        const px = (n: number | null) => (n == null ? 'auto' : `${n}px`);
        // All four physical sides, so no logical inset from a stylesheet
        // can pull the panel across in a right-to-left page.
        Object.assign(panel.style, {
            position: 'fixed',
            top: px(place.top),
            bottom: px(place.bottom),
            left: px(place.left),
            right: 'auto',
            maxHeight: px(place.maxHeight),
        });
        panel.dataset['side'] = place.side;
    }

    /** The trigger button's box, not the wrapper's: the wrapper also holds
     *  the label above and the error text below. */
    private triggerRect(): DOMRect {
        const trigger = this.host.nativeElement.querySelector<HTMLElement>('.dp__field-trigger, .dp__trigger');
        return (trigger ?? this.anchorEl.nativeElement).getBoundingClientRect();
    }

    /** The nearest `dir` wins (the app sets it on <html>); computed style covers a page without one. */
    private isRtl(): boolean {
        const el = this.host.nativeElement;
        const dir = el.closest('[dir]')?.getAttribute('dir');
        if (dir) return dir.toLowerCase() === 'rtl';
        return getComputedStyle(el).direction === 'rtl';
    }

    /** Click handling: 1st click sets start, 2nd click sets end (or swap).
     *  Field single-date mode short-circuits — one click commits & closes. */
    selectDay(day: Date): void {
        if (this.mode() === 'field' && this.selectionMode() === 'single') {
            const picked = this.startOfDay(day);
            this.draftStart.set(picked);
            this.draftEnd.set(null);
            // With a time field, wait for Apply so the user can set the time.
            if (this.showTime()) return;
            this.commitField(picked);
            return;
        }

        const start = this.draftStart();
        const end = this.draftEnd();

        // Reset → set start; or already-have-both → start over
        if (!start || (start && end)) {
            this.draftStart.set(this.startOfDay(day));
            this.draftEnd.set(null);
            return;
        }

        // Have only start → set end (with auto-swap if before start)
        const picked = this.startOfDay(day);
        if (picked.getTime() < start.getTime()) {
            this.draftStart.set(picked);
            this.draftEnd.set(start);
        } else {
            this.draftEnd.set(picked);
        }
    }

    applyCustomRange(): void {
        const s = this.draftStart();
        const e = this.draftEnd() ?? s;
        if (!s || !e) return;
        if (this.mode() === 'field') {
            // Commit as a form value (single → Date, range → [start, end]),
            // merging the draft time(s) when `showTime` is on.
            this.commitField(
                this.selectionMode() === 'single'
                    ? this.composeDateTime(s, this.draftStartTime())
                    : [
                          this.composeDateTime(s, this.draftStartTime()),
                          this.composeDateTime(e, this.draftEndTime()),
                      ],
            );
            return;
        }
        this.rangeChange.emit(this.buildRange('custom', s, e));
        this.close(true);
    }

    /** Field single-date mode: commit a typed `JJ/MM/AAAA` value & close.
     *  With `showTime`, only update the draft — Apply commits date + time. */
    commitSingleInput(el: HTMLInputElement): void {
        const parsed = this.parseDayInput(el.value);
        if (!parsed) {
            el.value = this.fromText();
            return;
        }
        this.draftStart.set(parsed);
        this.draftEnd.set(null);
        this.visibleMonth.set(this.startOfMonth(parsed));
        if (this.showTime()) {
            el.value = this.fromText();
            return;
        }
        this.commitField(parsed);
    }

    /* ── Internals ──────────────────────────────────────────────── */

    /** Default preset list — built-in semantics, all keys recognised. */
    private readonly defaultPresets: ReadonlyArray<EfDatePreset> = [
        { key: 'today',         labelKey: 'date_preset_today' },
        { key: 'this_week',     labelKey: 'date_preset_this_week' },
        { key: 'this_month',    labelKey: 'date_preset_this_month' },
        { key: 'last_30_days',  labelKey: 'date_preset_last_30_days' },
        { key: 'last_90_days',  labelKey: 'date_preset_last_90_days' },
        { key: 'this_quarter',  labelKey: 'date_preset_this_quarter' },
        { key: 'this_year',     labelKey: 'date_preset_this_year' },
    ];

    private seedDraftFromValue(): void {
        if (this.mode() === 'field') {
            // Seed the calendar (day) + time drafts from the committed value.
            const s = this.fieldStart();
            const e = this.fieldEnd();
            this.draftStart.set(s ? this.startOfDay(s) : null);
            this.draftEnd.set(e ? this.startOfDay(e) : null);
            this.draftStartTime.set(s ? { h: s.getHours(), m: s.getMinutes() } : { h: 0, m: 0 });
            this.draftEndTime.set(e ? { h: e.getHours(), m: e.getMinutes() } : { h: 0, m: 0 });
            return;
        }
        const range = this.resolvedRange();
        // An open range has nothing to seed; the calendar opens on today.
        this.draftStart.set(range.start ? this.startOfDay(range.start) : null);
        this.draftEnd.set(range.end ? this.startOfDay(range.end) : null);
    }

    /** Compute the date range for a preset key. */
    private computePresetRange(key: EfDatePresetKey): EfDateRange {
        const today = this.now();
        const preset = this.effectivePresets().find(p => p.key === key);
        const { start, end } = preset?.compute
            ? preset.compute(today)
            : this.builtInRange(key, today);
        return this.buildRange(key, start, end);
    }

    /** Assemble an EfDateRange — exposes `labelKey` (for the trigger
     *  to render via `| translate`) and a literal `label` fallback. */
    private buildRange(key: EfDatePresetKey, start: Date | null, end: Date | null): EfDateRange {
        if (key === 'custom' && start && end) {
            const sameYear = start.getFullYear() === end.getFullYear();
            const fmt = sameYear ? 'd MMM' : 'd MMM yyyy';
            return {
                start, end,
                presetKey: 'custom',
                label: `${formatDate(start, fmt, this.locale)} — ${formatDate(end, fmt, this.locale)}`,
            };
        }
        const preset = this.effectivePresets().find(p => p.key === key);
        return {
            start, end,
            presetKey: key,
            // A built-in key keeps its label when the list on show does not
            // carry it (e.g. `all_time` restored on a picker without the row).
            labelKey: preset?.labelKey ?? (EfDatepickerAdvancedComponent.BUILT_IN_KEYS.has(key) ? `date_preset_${key}` : undefined),
            label: preset?.label ?? this.builtInHint(key),
        };
    }

    private static readonly BUILT_IN_KEYS: ReadonlySet<string> = new Set([
        'all_time', 'today', 'this_week', 'this_month', 'last_30_days',
        'last_90_days', 'this_quarter', 'this_year',
    ]);

    private builtInRange(key: EfDatePresetKey, today: Date): { start: Date | null; end: Date | null } {
        const t = this.startOfDay(today);
        switch (key) {
            case 'all_time':
                return { start: null, end: null };
            case 'today':
                return { start: t, end: t };
            case 'this_week': {
                const dow = (t.getDay() + 6) % 7;       // Monday = 0
                const start = this.addDays(t, -dow);
                return { start, end: t };
            }
            case 'this_month':
                return { start: this.startOfMonth(t), end: t };
            case 'last_30_days':
                return { start: this.addDays(t, -29), end: t };
            case 'last_90_days':
                return { start: this.addDays(t, -89), end: t };
            case 'this_quarter': {
                const q = Math.floor(t.getMonth() / 3);
                const start = new Date(t.getFullYear(), q * 3, 1);
                return { start, end: t };
            }
            case 'this_year':
                return { start: new Date(t.getFullYear(), 0, 1), end: t };
            default:
                // Unknown key falls back to today.
                return { start: t, end: t };
        }
    }

    private builtInHint(key: EfDatePresetKey): string {
        const today = this.now();
        const r = this.builtInRange(key, today);
        if (!r.start || !r.end) return '';
        switch (key) {
            case 'today':
                return formatDate(today, 'd MMM', this.locale);
            case 'this_week':
            case 'this_month':
                // Was `${n} j` — the French abbreviation for "jours",
                // hardcoded, so an English reader saw "6 j" and an Arabic
                // one saw it reversed to "j 6".
                return this.translate.instant('date_hint_days', {
                    count: this.daysBetween(r.start, r.end),
                });
            case 'last_30_days':
            case 'last_90_days':
                return `${formatDate(r.start, 'd MMM', this.locale)} — ${formatDate(r.end, 'd MMM', this.locale)}`;
            case 'this_quarter':
                // Was `T${n}` — French "Trimestre".
                return this.translate.instant('date_hint_quarter', {
                    quarter: Math.floor(today.getMonth() / 3) + 1,
                });
            case 'this_year':
                return formatDate(today, 'yyyy', this.locale);
            default:
                return '';
        }
    }

    /** 6 weeks × 7 days. Each cell carries its date + flags. */
    private buildMonthGrid(month: Date): ReadonlyArray<{
        date: Date;
        day: number;
        out: boolean;
        today: boolean;
        inRange: boolean;
        rangeStart: boolean;
        rangeEnd: boolean;
    }> {
        const startOfMonth = this.startOfMonth(month);
        const offset = (startOfMonth.getDay() + 6) % 7; // Mon-first
        const gridStart = this.addDays(startOfMonth, -offset);
        const today = this.startOfDay(this.now());
        const ds = this.draftStart();
        const de = this.draftEnd();

        return Array.from({ length: 42 }, (_, i) => {
            const date = this.addDays(gridStart, i);
            const out = date.getMonth() !== month.getMonth();
            const t = this.startOfDay(date);
            const sameDay = (a: Date | null, b: Date) =>
                !!a && a.getTime() === b.getTime();

            const inBand = ds && de && t.getTime() > ds.getTime() && t.getTime() < de.getTime();
            return {
                date: t,
                day: date.getDate(),
                out,
                today: t.getTime() === today.getTime(),
                inRange: !!inBand,
                rangeStart: sameDay(ds, t),
                rangeEnd: sameDay(de, t),
            };
        });
    }

    private buildDowLabels(): ReadonlyArray<string> {
        // Build a Monday → Sunday list from CLDR's narrow weekday name.
        // CLDR puts Sunday at index 0; we want Mon first.
        const monday = new Date(2024, 0, 1); // 2024-01-01 is a Monday
        return Array.from({ length: 7 }, (_, i) =>
            formatDate(this.addDays(monday, i), 'EEEEE', this.locale).slice(0, 2)
                .replace(/^./, c => c.toUpperCase()),
        );
    }

    /* ── Date math (no library; everything local-time) ──────────── */

    private startOfDay(d: Date): Date {
        return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }

    private startOfMonth(d: Date): Date {
        return new Date(d.getFullYear(), d.getMonth(), 1);
    }

    private addDays(d: Date, n: number): Date {
        const out = new Date(d);
        out.setDate(out.getDate() + n);
        return this.startOfDay(out);
    }

    private addMonths(d: Date, n: number): Date {
        return new Date(d.getFullYear(), d.getMonth() + n, 1);
    }

    private daysBetween(a: Date, b: Date): number {
        return Math.round((this.startOfDay(b).getTime() - this.startOfDay(a).getTime()) / 86_400_000) + 1;
    }

    private formatDayInput(d: Date | null | undefined): string {
        if (!d) return '';
        return formatDate(d, 'dd/MM/yyyy', this.locale);
    }

    /** Parse a `J/M/AAAA`…`JJ/MM/AAAA` string to a start-of-day Date, or
     *  null when malformed or out of range (e.g. `31/02/2026`). */
    private parseDayInput(raw: string): Date | null {
        const m = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (!m) return null;
        const day = +m[1];
        const month = +m[2];
        const year = +m[3];
        if (month < 1 || month > 12 || day < 1 || day > 31) return null;
        const d = new Date(year, month - 1, day);
        // Reject calendar overflow — JS rolls 31/02 into March.
        if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
            return null;
        }
        return this.startOfDay(d);
    }

    /** First year of the 12-cell window containing `year` (e.g. 2026 → 2016). */
    private startOfYearWindow(year: number): number {
        // -4 anchors the current year roughly in the second row of the grid.
        return year - ((year - 4) % 12 + 12) % 12;
    }

    /** Stable trackBy across renders. */
    trackByPreset = (_: number, p: EfDatePreset): string => p.key;
    trackByDay = (_: number, day: { date: Date }): number => day.date.getTime();
    trackByDow = (_: number, label: string): string => label;
}
