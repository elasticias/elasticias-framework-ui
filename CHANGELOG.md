## 1.0.84 (2027-01-01)

### Added

- `ScreenContext.backToList`. `AbstractDetailScreenV2` sets it to `navigateBack()` when the URL holds `/details`, through a new protected, overridable `hasList()`. Singleton screens get none.
- `ef-detail-toolbar` draws a back arrow to the list at the start of the identity whenever the bound context has `backToList`. New inputs `backLabelKey` (default `common_back_to_list`) and `showBackAction` (default true). The arrow stays in view on a phone (never in the overflow menu, not counted by `overflowAfter`), mirrors in RTL, and uses the 48px touch tier on a phone. Apps add the `common_back_to_list` key; a screen that placed its own arrow inside the toolbar removes it or passes `[showBackAction]="false"`.

## 1.0.83 (2027-01-01)

### Added

- `EfModule.placement?: 'main' | 'footer'`. `ef-module-rail` draws a `'footer'` module at the foot of the rail, above the `[rail-footer]` controls (the side-panel toggle), outside the group order and its dividers. For a module that serves every screen, such as Help. The phone sheet lists it like any other module.

## 1.0.82 (2027-01-01)

### Added

- `EfModuleId` gains `'help'`, with its accent token `--m-help` (#007a5a, the knowledge-base teal, 5.34:1 on white) and the `[data-module="help"]` rule. It is not in the default `EF_MODULES` list; an app that wants a Help module declares it in its own registry.

### Fixed

- `ef-radio` and `ef-multi-select` no longer put `autofocus` on their inputs. PrimeNG leaves its `autofocus` input undefined and its AutoFocus directive only removes the attribute for an exact `false`, so every option input carried `autofocus="true"` and the browser focused the first one on render and scrolled the page to it (a guide opened at its quiz, a list's filter took focus). Both wrappers now bind `[autofocus]="false"`; a spec checks no rendered element has the attribute.
- Library components no longer draw a middle dot "·" between items: side-by-side facts are spaced by layout (ef-order-builder, ef-product-typeahead, ef-change-history, ef-data-card inline parts, ef-pager, ef-build-stamp, ef-page-outline kicker, ef-pill-group), counts read "Label (4)", text joined in code uses a comma, and a tooltip's keyboard shortcut sits in parentheses. List bullets in rich text and masked values are unchanged.

## 1.0.81 (2027-01-01)

### Added

- Knowledge-base anchors: optional `kb?: string` on `EfDetailToolbarAction` (so also `EfSearchToolbarAction`, its alias) and on `EfRowAction`, and a `kb` input on `ef-button`. It renders as `data-kb` on the element the user clicks: the action's `<button>` in `ef-detail-toolbar` and `ef-search-toolbar` (including a phone `keepInView` action), the menu item when a phone moves the action into the overflow menu, and the `<button>` inside `ef-button` in both variants (the PrimeNG variant through p-button's `pt.root`). No visual change; without `kb`, no attribute. The toolbars' standard Save, Print, Duplicate and Delete buttons take no `kb` yet: out of scope for this change.
- `ef-page-outline`: `progressLabelKey` (default `page_outline_progress_label`), a visible label at the start of the progress line, before the count ("Votre progression · 3 sur 8"), shown only with `[progress]`. The track is now a `progressbar` named by that label, with the count as its value, in the desktop card and in the phone sheet (the track inside the phone bar button stays decorative). Apps add `page_outline_progress_label` to `fr.json` ("Votre progression") and `ar.json` ("تقدّمك").

### Fixed

- Keyboard shortcuts with a symbol now work on French AZERTY and every other layout: a symbol is matched by the character it prints, with the Shift that produces it left out of the combo. `?` fires from Shift+Slash on QWERTY, Shift+`,` on AZERTY (it used to read `shift+m`) and Shift+6 on Canadian CSA; typing `/` on AZERTY no longer triggers a `shift+/` registration; `mod+/` is reachable on AZERTY (Ctrl+Shift+`:`) and German QWERTZ (Ctrl+Shift+7). A `shift+/` registration is read as `?` and still displays as "?". Letter and digit-row keys stay on the physical key when Shift is not held (AZERTY `mod+m`, `1` from the `&` key), and with Shift when they print a letter or digit; Alt combos and letters typed with a combining mark (Arabic harakat) are unchanged. On a US keyboard, Shift+1 now reads as `!` rather than `shift+1`. In dev mode, registering Shift with a single symbol (`shift+=`), which no keystroke produces, logs a warning to write the printed character instead.
- `ef-page-outline` and `ef-section-nav` on a page with no sticky toolbar: the sticky bar now pins flush at the top of the scroller (`EfScrollSpy.stickyTop` cancels the scroller's padding, as it already did under a toolbar), so scrolled content no longer shows in a band above the phone bar, and a picked section lands just under the bar. With no toolbar, the desktop rail now sticks 12px from the scroller's top edge instead of 12px below its padding. Pages with a `.detail-toolbar` are unchanged.

## 1.0.80 (2027-01-01)

### Added

- `ef-page-outline` with `efOutlineSection`: a "Dans cette page" outline that follows the reader (a rail from 1280px, a sticky bar and `ef-bottom-sheet` below), with optional per-section ticks and a progress count.
- `EfScrollSpy`: the scroll tracking `ef-section-nav` used inside itself, now shared with `ef-page-outline`.
- Tokens `--rule-control` (a 3:1 edge for clickable and typeable controls) and `--focus-ring` (one focus ring on every focusable lib control).

### Changed

- Solid colour pass: firmer ink levels, rules and status tints; secondary text and hints now pass AA contrast.
- Status chips keep their tint and gain a thin edge in their own hue.
- `ef-module-side`: near-black items on the white panel, a visible hover, a tighter rhythm.
- `ef-app-shell`: phone menu tiles get an edge and the desktop selected state.
- `ef-section-nav`: `active` is now a read-only signal (no consumer wrote it); its look and inputs are unchanged.

### Fixed

- The phone menu sheet marks the current screen again.
- Long menus (Paramètres) open with the current screen in view, also when a folded panel unfolds.
- Active pills and clear buttons use theme-aware washes instead of fixed greys.

## 1.0.79 (2026-12-26)

### Added

- `EfDetailToolbarAction.tooltipKey`: an i18n key the detail toolbar shows as the action's tooltip on desktop, and as its disabled reason when the action is off. Actions without it are unchanged.
- `ef-order-builder`: `dockedRailFits` tells the host that the docked summary rail fits every desktop width, so it can drop its own width check.

### Changed

- `ef-order-builder`: from 1280px the docked rail takes `clamp(300px, 26%, 340px)` instead of a third of the builder, and the lines table keeps a minimum width (fixed columns, drag handle, a 190px article column) and scrolls inside its own container when its column is narrower. The page never widens. Tablet and phone keep the drawer.

## 1.0.78 (2026-12-22)

### Added

- `ef-order-builder`: `dateLocked` shows the order date but keeps the picker from opening or clearing it, while the lines stay editable, for a date the host has fixed (a website order keeps its checkout moment). `dateLockedKey` names the i18n hint shown under the locked date. Without the inputs nothing changes.

## 1.0.77 (2026-12-20)

### Fixed

- `ef-inputnumber`: `autofocus` now works in the comptoir variant. The HTML attribute is ignored on an input created after the page loads, so a number cell opened in `ef-order-builder` needed a second click before typing. `focus()` now works in both variants.
- `ef-inputnumber`, `ef-input-text`: a disabled field with a prefix, suffix or currency addon is grey like a bare disabled field (`.ef-input-group.is-disabled`). It stayed white before, since the group draws the fill.

## 1.0.76 (2026-12-16)

### Added

- `ef-order-builder`: `lineDiscountLocked` shows a line's discount as text instead of an editable cell, for a line whose price comes from a promotion. A cell that is open when the lock arrives stays open until it is left. Display only: the discount still counts in the totals. Without the input nothing changes.

## 1.0.75 (2026-12-10)

### Fixed

- `ef-datatable`: the `actions` settings `showEdit`, `showDelete` and `showDuplicate` now reach the row action bars, in both the start and end positions. A table no longer shows a Duplicate button nobody handles (`showDuplicate` defaults to off), and a screen can hide Edit or Delete. Permission grants still apply on top.
- `ef-data-card`: on a phone in card layout, a row whose fields all fit the preview (4 or fewer) is no longer a button, a tab stop or an `aria-expanded` expander, since opening it would reveal nothing. Row layout and rows that open the record are unchanged.

## 1.0.74 (2026-12-09)

### Fixed

- `ef-about-dialog`: on a phone, the version of a long package name (for example `Elasticias.Framework.CustomerIdentity.EntityFrameworkCore`) broke one character per line. In the package and server groups the name now takes the flexible column and wraps, and the version stays on one line.

## 1.0.73 (2026-12-08)

### Changed

- `ef-recipient-dialog`: the "Reçue par" pills are drawn in view mode too, so the desk can correct the channel of a saved order while the dialog is editable. A host with no channel to edit (an order that came through the online shop) still hides them with `showReceivedVia`.

## 1.0.72 (2026-12-07)

### Added

- **`icon` and `iconColor` on `EfPillItem`** (`ef-pill-group`): a PrimeIcons class shown before the label, and an optional CSS colour for that glyph only. The label, fill and border keep their design-system colours in every state.
- **`wrap` on `ef-pill-group`** (opt-in, default off): pills wrap onto further lines instead of one scrolling track, each with a light 1px border. The selected pill's border matches its fill, so there is no ring and no size change.
- **`icon` and `iconColor` on `EfOption`** (`ef-recipient-dialog`): passed to the "Reçue par" pills, which now use `wrap`.
- **`--ef-chip-icon-color`** on `ef-status-chip`: the leading icon reads this custom property (default `currentColor`), so a parent can colour the glyph without a new input.

### Fixed

- `ef-data-card` phone rows (≤767px): a secondary part that wrapped started its line with a stray "·", and a wide status chip truncated the reference. Secondary parts now stack with no separator and the reference wraps. Tablet and desktop are unchanged.
- `ef-recipient-dialog`: at desktop width the last "Reçue par" pills were cut off with no scroll cue.

### Needs an app change

None. Every new input is optional and defaults to the 1.0.71 behaviour.

## 1.0.71 (2026-12-07)

### Added

- **`formatBusinessInstant(value, locale, { format, dateOnly }, zone?)`** (`@elasticias/core`): formats a moment like Angular's `DatePipe`, in the business zone. The zone's offset at that instant (DST included) comes from `Intl.DateTimeFormat`, so the usual `DatePipe` formats and locale data apply. No zone, or an unknown one, gives exactly `formatDate` output (the browser zone). A bare `yyyy-MM-dd` string is a day and never shifts; a UTC-midnight day value needs the explicit `dateOnly: true`.
- **`dateOnly`** on `EfDataCardColumn` and `EfDatatableColumn`: set it on a date column holding a calendar day (not a moment) so it reads as that day for every viewer.

### Fixed

- Instants shown by `ef-data-card` (`date` and `datetime` columns, which covers `addDateColumn` and `addDatetimeColumn`), `ef-datatable`, `ef-version-dialog` (start time) and `ef-email-metrics-card` followed the browser zone, so a Quebec viewer and a Casablanca viewer read different times for one instant. They now follow `EF_BUSINESS_TIME_ZONE` when the app provides it; without it the output is unchanged.

### Needs an app change

None. Mark a date column that holds a calendar day with `dateOnly: true`; a column holding a real moment needs nothing.

## 1.0.70 (2026-12-07)

This changelog has no entries for 1.0.60 to 1.0.69, which were tagged without one.

### Added

- **`EF_BUSINESS_TIME_ZONE`** (`@elasticias/core`): optional IANA zone string for the shop's calendar. Default `undefined` means the browser zone, so an app that does not provide it behaves as before. Provide it with `{ provide: EF_BUSINESS_TIME_ZONE, useValue: 'Africa/Casablanca' }`.
- **`businessToday(zone?)`, `businessDaysAgo(n, zone?)`, `toUtcDay(date)`** (`@elasticias/core`): the zone's calendar day at 00:00 in the browser zone, and the re-anchoring of a picked day to UTC midnight.
- **`ef-datepicker-advanced`**: `hint` / `hintKey` / `hintParams` now draw a hint line under the field in field mode.

### Fixed

- "Today" and the relative presets (this week, last 30 days) in `AbstractSearchScreenV2`, `AbstractReportScreenV2` and `ef-datepicker-advanced` follow `EF_BUSINESS_TIME_ZONE` instead of the browser day.
- `AbstractSearchScreenV2` sent the picked range as local midnight, so a browser east of UTC sent 1 Dec as 30 Nov 23:00Z and the range began a day early. The criteria sent to the API (search and export) now carry each picked day as UTC midnight. `criteria()` itself still holds local days, so the chip and the cache are unchanged.
- `ef-datepicker-advanced` with `valueFormat="local-datetime"` showed a wall time inside a spring-forward gap as the next hour; such a value is now treated as invalid.

### Needs an app change

None. An app that wants the shop's day provides `EF_BUSINESS_TIME_ZONE`. A screen that bypasses `AbstractSearchScreenV2.search()` and sends `criteria().start` or `end` itself should pass them through `toUtcDay`.

## 1.0.59 (2026-11-16)

This changelog has no entries for 1.0.52 to 1.0.58, which were tagged without one.

### Added

- **`ef-copy-field`**: a read-only, left-to-right monospace value with a Copy button, for text a person pastes into another system (a redirect URI, a webhook URL). Inputs `value`, `labelKey`, `copiedKey`, `failedKey`, `copyLabelKey`; output `copied`. A copy is announced politely; where the clipboard refuses, the text is selected for a manual copy and `failedKey` is announced. Apps add `ef_copy_action`, `ef_copy_copied` and `ef_copy_failed`.
- **`copyToClipboard`**: public export of the helper behind it.
- **`ef-dialog [mobileFullSheet]`**: opt-in; at 767px or less the dialog opens as a full-height sheet.

### Changed

At 767px or less, for every consumer and with no opt-in (previously only on `pointer: coarse`):

- the close X of **every** `ef-dialog` grows from 32px to 48px, so the dialog header is taller;
- the `ef-confirm-dialog` accept and reject buttons are 48px tall;
- clearable `ef-input-text`, `ef-inputnumber` and `ef-search-input` reserve 44px of trailing padding (13px of inline margin inside a group) so the 48px clear target does not cover the text. Textareas, password fields and date pickers are unchanged.

### Needs an app change

- **`ef-confirm-dialog`** reads the `common_close` i18n key for its close button's accessible name, at every width. An app without it reads the raw key aloud. Add `common_close` to every language file.

## 1.0.51 (2026-11-03)

Bump all five packages together: `@elasticias/ui` uses `EfViewportService` from `@elasticias/core` and the screens' `auditValueLists()`, and the peer ranges (`>=0.0.1`) will not stop npm installing older ones.

### Added

- **`ef-html-preview`**: shows a full HTML document (an email template) in a frame with an empty, fixed `sandbox`: no script, opaque origin, no forms, popups or top navigation. Inputs `html`, `titleKey`, `height` (480). Exports `EF_HTML_PREVIEW_DEFAULT_TITLE_KEY`; apps add `ef_html_preview_title` (fr "Aperçu", ar "معاينة", en "Preview").
- **`insertAtCursor(text)` on `ef-input-text` and `ef-textarea`**: inserts at the caret (replacing a selection), or appends if the field was never focused; emits one change; refuses an insert that would pass `maxlength`; no-op when read-only or disabled.
- **`placeholderParams`, `hintParams`, `labelParams`** on every `ef-*` control built on the shared base (and `labelParams` on `ef-label`): interpolation params for the `*Key` translations.
- **`ef-input-text [dir]`** (`'ltr' | 'rtl' | 'auto'`): direction of the native input only, for IBAN, RIB and phone values on an Arabic screen.
- **`ef-change-history [valueLists]`** (field path to `{ code, label }` items; `status` covers from/to) and **`[noteFormatter]`** (returns text or `null`); type `EfChangeHistoryValueItem`. **`ef-order-builder [auditValueLists]` / `[auditNoteFormatter]`** forward them.
- **`ScreenConfig.AUDIT_VALUE_LISTS`** and **`AbstractDetailScreenV2.auditValueLists()`**: declare the reference list per audited field; the lists load with the screen. Bind `<ef-change-history [entries]="auditEntries()" [valueLists]="auditValueLists()" />`.
- **`ef-password`**: `variant="comptoir"` (the `.ef-input` look, 48px on a coarse pointer, a 40/48px show-hide target); `hintKey` / `hint` / `hintParams` now render a hint linked by `aria-describedby`.
- **`EfProblem.ruleArgs` (`@elasticias/core`)**: `extractProblem` reads the server's `ruleArgs` (string values only).
- **`date_input_placeholder`** (optional key): overrides the datepicker's typed-date placeholder per language.

### Changed

- **`ef-datepicker-advanced` panel** (every picker, no opt-in):
  - fixed to the viewport, flips above or clamps to stay on screen, mirrored in RTL, on PrimeNG's overlay z-layer (paints above an open dialog);
  - opening one picker closes any other;
  - on a phone (≤767px) it opens as a bottom sheet over a backdrop with 48px targets;
  - the phone sheet keeps Tab and Shift+Tab inside itself, and a backdrop tap returns focus to the field;
  - Escape and a commit return focus to the trigger; Escape no longer affects a closed picker;
  - a single-date field no longer repeats "Sélectionner une date" as a panel title (the dialog is named by the field label);
  - the typed-date placeholder follows the locale: `JJ/MM/AAAA` in French, `DD/MM/YYYY` otherwise (Arabic included, Latin digits as the parser expects).
- **`ef-password autocomplete`** now lands on the native `<input>` (it was on the `p-password` host, where browsers ignored it).
- **`ef-password`** writes `aria-describedby` only when the value changes, instead of on every render.
- **`ef-change-history`**: before/after values are isolated (`dir="auto"`) and wrap on a phone instead of being cut; status and change values translate when `valueLists` is given.
- **`ef-data-card`** mobile secondary line: empty parts are skipped, so no dangling "·".
- **Touch targets on a coarse pointer (48px)**: row-actions and menu items, confirm-dialog buttons, the dialog close button, `ef-tabs`.
- **`ef-pdf-preview`** footer wraps into two rows of equal buttons under 768px.
- **RTL**: Latin codes in `.tbl .ref` and the mobile card reference are isolated LTR; the clear ✕ reserves its room by the wrapper's direction, so an LTR value on an Arabic screen no longer runs under it.

### Compatibility

- A property binding `[dir]="x"` on `<ef-input-text>` now feeds the new input instead of setting the host attribute; a static `dir="..."` attribute is unchanged.
- The clear-button padding rule (`.ef-input-wrap:dir(...) .ef-input.has-clear`) outranks app rules that change a clearable comptoir input's leading padding.

## 1.0.50 (2026-11-02)

Bump all five packages together: `@elasticias/ui` needs `@elasticias/utils` 1.0.50 (`PhoneUtils`) and `@elasticias/screens` 1.0.50 (`keepInView`), and the peer ranges (`>=0.0.1`) will not stop npm from installing older ones.

### Breaking

- **`@elasticias/ui` is compiled with `strictNullChecks`, so the published types keep `null` and `undefined`.** In particular:
  - `ef-quantity-stepper` `valueChange` emits `number | null`.
  - `EfButtonComponent.pnSize` is `'small' | 'large' | undefined`.
  - `OrderLineItem.product` may be `null`.
  - Every signal input declared nullable is nullable in the published types.
- **`ef-pill-group` `value` is an input with a `valueChange` output, no longer a `model`.** `[(value)]` still works; `.value.set()` from a parent does not. `valueChange` emits only a picked value, never `null`.
- **`ef-detail-toolbar` wraps Print, Duplicate, Delete and Save, with their separator, in a `.std` group that never wraps inside itself.** App CSS aimed at `.right > .sep` or `.right > :last-child` no longer matches.

### Added

- **`ef-seo-fields`**: SEO title and description per locale, with counters (60/160 advised, 256/512 maximum) and a preview. Exports `EF_SEO_DEFAULT_LOCALES`, `EfSeoLocale` and `EfSeoPatch`. Keys: `ef_seo_fields_*`.
- **`describedByExtra` on every form control**: ids of outside elements, such as a counter, appended to `aria-describedby`.
- **`ef-order-builder`**:
  - `[recipient]` (`EfOrderRecipient`): a read-only recipient strip in place of the customer select, for orders with no client. The `tel:` link uses E.164. Key: `order_builder.recipient`.
  - `[defaultCallingCode]`, used to dial a national number.
  - `[priceList]`, see below.
  - An `[obRail]` content slot for host cards beside the totals.
- **`priceList`** (`'wholesale'` by default, or `'retail'`) on `ef-order-builder`, `ef-product-typeahead` and `ef-product-catalogue`, plus `defaultUnitPrice()` and `EfOrderPriceList`. A Web order starts its lines at the shop price, and its catalogue cards show that same price.
- **`EfDetailToolbarAction.keepInView`**: on a phone, the action stays inline beside Save, with its label, when the rest overflow into the menu.
- **`ef-tabs` `ariaLabelKey`**: names the tablist in the reader's language.
- **`ef-pdf-preview` `defaultCallingCode`**.
- **`PhoneUtils.toE164` (`@elasticias/utils`)**, so no app hand-rolls international numbers.
- **`ScreenConfig.RELOAD_AFTER_SAVE`** (default `false`): refresh the record after an in-place update, so server-owned fields such as a revision stay current.
- **`ScreenConfig.STALE_RULE_CODES`**: a failed update with one of these listed 422 rule codes offers to reload the record. Only the listed codes do; a 409 is never treated as stale. Keys: `ef_stale_reload`, `ef_stale_reload_confirm` and `ef_stale_reload_header`; core has English fallbacks.
- **`AbstractSearchScreenV2.afterSearch(result)`** hook, for screens whose search returns more than a page.

### Changed

- **`ef-detail-toolbar`**:
  - The identity keeps a 22rem basis (`--detail-toolbar-identity-min`), so the actions wrap below it instead of squeezing it. Every existing toolbar therefore wraps earlier at tablet widths (768 to 1100px); this is not opt-in.
  - The new `.std` wrapper changes the DOM, see Breaking.
  - Every inline button has an accessible name, also on a phone where only the icon shows.
  - The separator never dangles at the end of a row, and keeps its width when it hides.
- **`ef-pdf-preview` WhatsApp share**: wa.me receives the international number as digits, so a national number with a calling code, or a `+` number, opens the chat.
- **`.tbl .ref` stays on one line**, and `f-more` has a touch-size target. On a coarse pointer, `.f-pill`, `.f-more` and `.f-clear` are 48px tall.

### Fixed

- A 409 duplicate no longer offers a stale-record reload (4ec2cf1).
- The detail-toolbar separator keeps its width when it hides, and label-only actions get an `aria-label` (81209d8).
- `ef-seo-fields` counters keep their digits in order in right-to-left, and the over-limit counter uses the warning token and is announced as text.

## 1.0.49 (2026-11-02)

### Breaking

- **`EfDataCardComponent.hiddenColumnIds` is now a read-only `computed`** (it was a writable `signal`). It is derived from the viewer's saved choice and the new `defaultHidden` columns. Code that called `.set()` or `.update()` on it stops compiling; change the columns through the Columns picker or the preference store.
- **A disabled `ef-row-actions` item is `aria-disabled="true"`, not native `disabled`.** It stays focusable so a keyboard or screen-reader user can reach it and hear why, and click/Enter do nothing. App CSS written against `.row-actions__item:disabled` or `[disabled]` no longer matches; use `[aria-disabled='true']`.
- **`ef-order-builder` takes the delivery fee only from its new `[shippingTotal]` input.** A `shippingTotal` placed on the bound `order` is ignored and removed; with no fee (B2B, POS) the bound order carries no `shippingTotal` at all. `finalTotal`, on the rail, the bound order and `exportOrder()`, is rounded to the centime half away from zero, as the backend rounds a decimal. `OrderEntityHelper.calculateTotals` rounds the same way and adds `order.shippingTotal`.
- **`@elasticias/ui` declares `rxjs ~7.8.0` as a peer dependency.**

### Added

- **`ef-product-picker`**: a multi-select product picker in a dialog (full screen on a phone). It takes a `search` function (`EfProductPickerQuery` → `EfPage<EfProductPickerItem>`), keeps the selection across pages and searches, and emits the ticked ids in order. Keys: `ef_product_picker_selected` (`{{count}}`), `ef_product_picker_empty`, `ef_product_picker_search_placeholder`, `ef_product_picker_col_reference`, `ef_product_picker_col_title`, `ef_product_picker_col_meta`, plus `common_add`, `common_cancel`, `common_error_load_failed`.
- **`EfPage<T>` (`@elasticias/types`)**: the minimal `{ items, totalCount }` page any paged DTO is assignable to.
- **`ef-file-upload`**: a keyboard and screen-reader accessible file picker that re-checks `accept` and `maxSizeBytes` and emits the `File` (`fileSelected`) or `{ file, reason }` (`fileRejected`), so the app uploads through its NSwag client. Keys: `ef_file_upload_too_large`, `ef_file_upload_wrong_type` (or pass `sizeErrorKey` / `typeErrorKey`). 48px on a coarse pointer.
- **`ef-seo-preview`**: the search-result preview (title, URL, description, cut at 60/160 by default). Key: `ef_seo_preview_label`.
- **`ef-identity-thumb`**: an image or initials thumbnail (`EfIdentityThumbSize`).
- **`hint` / `hintKey` on every form control** that derives from the form-control base. The hint renders under the field and is linked by `aria-describedby`, including on PrimeNG selects.
- **`ef-inputnumber` currency mode on the comptoir variant** (`mode="currency" currency="MAD"`): it formats in the locale with the currency as an addon, parses pasted grouped amounts ("1.500" in a MAD field is 1 500), and builds its formatters once.
- **`ef-datepicker-advanced` `valueFormat="local-datetime"`**: it takes and gives wall time as a local string (`EfDateFieldOutput`). The default `'date'` is unchanged.
- **`ef-data-card`**:
  - `EfDataCardColumn.defaultHidden`: a column starts hidden but stays in the Columns picker. Nothing is saved until the viewer chooses.
  - `EfDataCardColumn.exportValue(row)`: the CSV value for a column, so files show labels, not codes.
  - `[rowPressed]` and `[rowDisabled]`: rows as toggle buttons.
  - `[rowActionState]`: hides or disables a row action per row, with a `reasonKey`.
- **`EfRowAction.reasonKey`** and **`EfDetailToolbarAction.disabledReasonKey`**: say why an action is disabled. The reason shows under the label, as its tooltip, and as its `aria-describedby`.
- **`ef-detail-toolbar` `[overflowAfter]`** (default 3): see Changed.
- **`ef-button ariaLabelKey`**: an accessible name for an icon-only button. In dev mode, an icon-only button with neither a label nor `ariaLabelKey` logs a warning.
- **`ef-badge labelKey`** and **`clickable`**.
- **`ef-status-chip`** accepts the PrimeNG severity vocabulary (`success`, `info`, `warn`/`warning`, `danger`, `secondary`, `contrast`, `primary`), so a reference-data `metadata.color` can drive it directly.
- **`ef-kpi-card` `hintKey` / `hintParams`**: a translated one-line hint under the value.
- **`ef-fieldset variant="plain"`**: a heading-style fieldset for use inside an `ef-card`.
- **`ef-textarea mono`**, for source text, and a **labelled `ef-toggleswitch`** that lays its label beside the switch.
- **`AbstractSearchScreenV2.getDeleteConfirmOptions(id)`** (`EfDeleteConfirmOptions`): a screen can read delete details (an Observable or Promise) before the confirm opens.
- **`isServerReported`, `extractProblem`, `EF_SERVER_REPORTED_STATUSES`, `EfProblem` (`@elasticias/core`)**: tell whether the interceptor has already toasted a server refusal, so a screen does not toast it twice.

### Changed

- **`ef-detail-toolbar` overflows into a menu on a phone.** On the `EfViewportService` mobile tier, when there are more visible actions than `overflowAfter` (Save counted), Save stays inline and the rest move into an `ef-row-actions` kebab. Permission and write filtering apply first. **Every app that uses the toolbar needs `common_actions`.** On a touch phone, toolbar icon buttons are a painted 48px square.
- **Comptoir fields are 48px on a coarse pointer.** A new `--hit-field` token (40px; `--hit-touch` under `pointer: coarse`) sizes inputs, selects, grouped fields and the clear ✕. `--hit-base` is unchanged. A narrow desktop window keeps 40px fields.
- **The detail grid splits into two columns at 1280px** (it was 1100px), where `EfViewportService` desktop starts.
- **`ef-badge` shows a pointer cursor and hover lift only when `clickable`.**
- **`ef-row-actions` follows the menu-button pattern.** Opening moves focus to the first enabled item, the arrow keys move through items, and Escape or a pick returns focus to the trigger. ArrowDown on the trigger opens it.
- **`ef-pill-group` pills reach 48px on a touch phone.**

### Fixed

- **A comptoir dialog is named after its title.** Screen readers used to announce it only as "dialog".
- **`ef-select`**: the chevron follows the text direction, and an unset select shows its placeholder or nothing, never dashes.
- **A picked date and time read left to right in an Arabic form.**
- **`AbstractSearchScreenV2`**: one delete confirm at a time, and none after leaving the screen.
- **CSV export**: the formula guard also covers a leading CR, and quotes cells that hold one.
- **`ef-order-builder`**:
  - The phone summary button and line values reach 48px on touch.
  - The phone reserve no longer counts the home indicator twice.
  - The page reserves room for the floating total.
  - The icon-only remove button has an accessible name (`common_delete`).
- **`ef-data-card`** hides its head strip when nothing renders in it.
- **Grouped fields** have the same height as bare ones on touch, own their box model, and keep a typed grouped amount.

## 1.0.48 (2026-11-01)

### Fixed

- **A field's `dir` no longer flips its label.** `dir="rtl"` on an `ef-input-text` or `ef-textarea` (an Arabic title on a French screen) used to flip the whole control, so its label sat on the right while every other label sat on the left; `dir="ltr"` (a URL or slug on an Arabic screen) did the mirror. The host now keeps the surrounding direction, so the label and error messages follow the page, and only the control part takes the field's `dir`. With `dir="auto"` the native input or textarea takes the direction of its own text. Applies to `ef-input-text`, `ef-textarea`, `ef-inputnumber`, `ef-select`, `ef-multi-select`, `ef-password`, `ef-datepicker` and `ef-datepicker-advanced` (field mode). `dir` stays on the host. Apps can drop any global rule they added for this (ElasticERP had one in `styles.scss`).

## 1.0.47 (2026-10-28)

### Fixed

- **`ef-detail-toolbar` gives its actions their own row on phones.** Below the 767px breakpoint the identity (left slot) now takes the full width and the actions sit on a row beneath it, with the separator hidden and the last action, normally Save, at the far end as on desktop. Sharing one line, a screen with five or six actions, such as a shop order in ElasticERP, left the identity a column about 80px wide at 390px: the reference broke over three lines and the meta beside it was cut to an ellipsis. Every detail screen gets this layout on a phone. Tablet and desktop are unchanged.

## 1.0.46 (2026-10-20)

### Added

- **Idle sign-out, shared across tabs (`EfSessionIdleService`, `@elasticias/core`).** Signs the user out after `timeoutMs` without input (default 30 minutes, set through `EF_SESSION_IDLE_CONFIG`). A sliding server cookie never expires while a tab is open, because a polling app keeps it alive with nobody at the desk, so the check has to run in the browser. The last input is kept in localStorage, so work in one tab keeps every tab alive. Every check reads the wall clock, so a suspended background tab or a sleeping phone signs out on time, not hours late. The app owns the session: `start()` after a confirmed sign-in, `resume()` when restoring one from cache (it returns `false`, and fires once, when that session is already past the limit), `stop()` when it ends. Pair it with the server's `AddElasticiasCookieSession` (Elasticias.Framework 1.0.12) at the same timeout.

- **`ef-session-idle-dialog` (`@elasticias/ui`).** Host it once at the app root. It opens for the last `warningMs` (default one minute) with a countdown, "stay" and "sign out" (through `EF_SESSION`, offered only when the app provides it). Input does not dismiss it, so a mouse moving past cannot close it unread; closing it or "stay" counts as still here, and "stay" in one tab closes it in every tab. Keys the app provides: `session_idle_warning_title`, `session_idle_warning_body` (`{{seconds}}`), `session_idle_stay`, `common_logout`.

- **`EfDialogAction.autofocus`.** An action can take focus when the dialog opens, instead of PrimeNG's first focusable element. Opt-in, because focusing the primary everywhere would put Enter on "delete" in every confirmation.

## 1.0.45 (2026-10-15)

### Fixed

- **Toasts show above an open dialog.** `ef-toast-region` sat at `z-index: 1000`, under PrimeNG's modal mask (1101 for the first dialog), so an error raised by a dialog's save, such as the change-password validation toast, rendered behind the mask, blurred by its `backdrop-filter`, and its close button could not be reached. The region now uses a new `--z-toast` token (100000). PrimeNG adds a whole base (about 1000) each time the layer kind changes, so a select opened in a dialog is already 2102 and a value just above 1100 would not hold. PrimeNG's dialog focus trap only redirects Tab at its own sentinels, so clicking the toast's close button works with the dialog open, and the dialog stays open.

- **Icon-font arrows point the right way in Arabic.** The `ef-datepicker-advanced` back chevron and its previous/next month arrows, and the `ef-toolbar` back button, are PrimeIcons glyphs, which the bidi algorithm never mirrors. Under `dir="rtl"` the previous-month button sits on the right but pointed left, into the calendar. They now flip with `transform: scaleX(-1)` under RTL. The `ef-pager` arrows are unchanged on purpose: `‹ › « »` are Bidi_Mirrored characters, and Chromium and WebKit already draw them mirrored in an RTL pager (previous on the right, pointing right). A `scaleX(-1)` on top would flip them back.

- **The select and multiselect clear ✕ reaches the 48px touch tier.** The `ef-select` / `ef-multiselect` ✕ (`.es-clear`) shared the input ✕'s look but not its coarse-pointer rule, so on a phone or tablet its target was the painted 22px. It now gets the same invisible 48x48 overhang. It reserves only the inline room the target lacks after the trigger's 10px gap, so the target stops at the label's edge and at the caret's, and a tap on the caret still opens the panel. It takes no block margin, so the trigger stays 40px tall with or without a value. The ✕ size and the trigger gap are now custom properties (`--ef-clear-size`, `--es-gap`) that the touch tier reads, instead of literals repeated in both places.

- **The phone row ⋯ trigger has a full 48x48 target.** A staging smoke test on a 390px touch phone measured the trigger's target at 47.75px wide. On coarse pointers its `::after` is now a fixed `--hit-touch` box centred on the trigger (`max(48px, 100%)` each way), not an inset derived from the painted size and border. The trigger is `box-sizing: border-box` and `flex-shrink: 0`, and its 34x28 size is two custom properties (`--ef-row-trigger-w`, `--ef-row-trigger-h`) that the touch margins read. The real cause of the short width was the phone card's chevron: its 48px overlay ended on exactly the pixel where the trigger's began, and hit testing snaps to whole pixels, so the chevron (painted later) took that pixel. The chevron (`.mrow__actions + .mrow__disclosure`) now sits 1px further out. Measured with `elementFromPoint` on a 390px touch viewport: 48.9 x 48.9.

## 1.0.44 (2026-10-13)

### Fixed

- **The row ⋯ trigger and the clear ✕ keep their desktop size on touch screens.** The coarse-pointer tier grew their painted box to 48px, so every list row on a phone or tablet showed a 48px bordered circle. They now draw at 34x28 and 22px, and reach 48px through an invisible `::after` overhang, the pattern the 1.0.43 top bar uses. A margin reserves the same 48x48 footprint as before, so row height, card spacing and input layout are unchanged, and two triggers in adjacent compact rows cannot overlap. In the phone card list the chevron (`.mrow__disclosure`) moves 10.5px further from the trigger on coarse pointers: its 48px overlay used to cover the trigger's trailing 10px, so a tap there expanded the row.

- **The pager fits a phone, and a narrow card.** On a 390px phone the page buttons ran past the card and the card clipped them: "next" and the last page were unreachable (page 5 of the orders list put five of seven buttons out of reach). Two changes:
  - On `EfViewportService` mobile (767px and below), `ef-pager` shows first · previous · "5 sur 20" · next · last instead of the numbered window. Every page the window offered is still one or two taps away. New inputs `firstLabelKey` (default `common_page_first`) and `lastLabelKey` (`common_page_last`) label the new buttons; **apps must add both keys** to their i18n files.
  - `.pager`, `.pager .size` and `.pager .pages` wrap and can shrink (`min-width: 0`). When the lines-per-page block and the page buttons do not fit on one line, the buttons take their own line, at the end. This is what keeps the window inside a narrow card on a tablet, such as a report table with the side panel open. Desktop is unchanged when both halves fit.

- **Page buttons are 48px tall on touch screens.** The coarse-pointer tier set `.pg` to 48px, but the pager's own `.pager .pg { height: 32px }` outranked it, so page buttons were 48px wide and 32px tall on every phone and tablet. The touch rule is now `.pager .pg`, with `min-inline-size` instead of a fixed width so a four-digit page number keeps its padding.

## 1.0.43 (2026-10-13)

Tablet fixes (iPad, Surface). The layout changes were measured in Playwright on 768-1376px touch viewports in Chromium and WebKit. Touch gestures in WebKit, iOS long-press and Safari's toolbar (the dvh change) still need a real device.

### Breaking

- **`EfAppShellComponent.sideCollapsed` is now a read-only `computed` signal** (it was a writable `signal`). Code that called `.set()` on it stops compiling; use `toggleSide()` instead.
- **`EfDataCardComponent.openMenuCount` is removed.** It counted open row menus to lift the card's clip, which row menus no longer need (see Fixed).

### Changed

- **The side panel starts folded on a tablet.** In the `EfViewportService` tablet band (768-1279px), `ef-app-shell` folds the module side by default. An explicit choice stored under `EF_SIDE_COLLAPSED_KEY` (`ef.shell.side-collapsed`) still wins, on every viewport. The default is derived and never written to the preference store, so it follows a rotation or a resize until the user toggles. A store hydrate that removes the key brings the default back. Desktop and phone are unchanged.
  - With a server-backed store (ElasticERP's `ServerPreferenceStore` keeps `sideCollapsed` on the account), one toggle on any device is an explicit choice everywhere: from then on that user never gets the tablet default, and the server cannot drop the key. Test the default with an account that has never toggled.
- **Top-bar actions are plain icons.** `.ef-theme-toggle`, `.ef-app-top__logout` and `.ef-app-top__action` lose their bordered pill: they are now a 40px borderless box (`--hit-base`, `--r-md` radius) with an 18px glyph and a soft hover fill (only where the device can hover, so iOS does not leave it on the last icon tapped), in the style of the phone menu button. On coarse pointers the touch target is a 48px invisible overhang (`::after`, 4px each side) instead of a 48px painted circle. The `ef-app-top` actions slot gap is now 8px, so two lib controls' touch targets meet without overlapping. On coarse pointers the first lib control after app-projected content sits 12px from it, which also clears an app control that overhangs 8px (a 32px avatar with a 48px target). The login header's `ef-theme-toggle` follows, because it shares the class.
- **Top-bar tooltips use `pTooltip` instead of `title`.** The sign-out button and `ef-theme-toggle` show a PrimeNG tooltip on hover and on keyboard focus (`tooltipEvent="both"`), below the control. `ef-theme-toggle` gains a `tooltipPosition` input (default `'bottom'`). The accessible name stays on `aria-label`.
  - On touch, PrimeNG opens the tooltip on `touchstart` and does not cancel the click that follows. The theme switch keeps that (a stray toggle is harmless). **Sign-out does not:** on a screen without hover (`(hover: none)`) its tooltip is disabled, and a click that ends a touch or pen press held for 500ms or more is ignored, so holding it to find out what it does never signs the user out.
  - An app that projects its own `.ef-app-top__action` button should drop `title` and add `pTooltip` + `tooltipPosition="bottom"` + `tooltipEvent="both"` (disable it on `(hover: none)` too if the action is destructive), and drop any `::after` touch overlay of its own: the lib now draws a 4px one on coarse pointers.

### Fixed

- **A wide table scrolls sideways inside its card.** `ef-data-card` puts the desktop table in its own scroller (`.tbl-scroll`: `overflow-x: auto`, `overscroll-behavior-x: contain`) inside `.tbl-wrap`, which stays the clipping shell, so the head and pager do not scroll with the rows. Before, between 768px and the table's natural width, the right-hand columns (totals, row actions) were cut off with no way to reach them. The data card host, `.tbl-wrap` and `.tbl-scroll` all take `min-width: 0`, so the card shrinks instead of widening the page.
- **Row menus are never clipped by the table scroller.** The `ef-row-actions` menu is now `position: fixed`, placed from the trigger's rect (inline end, or inline start with `menuLeft`, mirrored in RTL; flips above when there is no room below). After its entry animation it corrects for a transformed ancestor and keeps itself inside the viewport, and a menu taller than the room on its side scrolls inside itself. A fixed menu does not follow its row, so any scroll outside the menu, or a change of viewport width, closes it (a height-only resize, such as an on-screen keyboard, does not). A row destroyed with its menu open removes its listeners and dispatches the close.
- **The data card keeps its rounded clip while a row menu is open.** `.tbl-wrap.has-open-menu` now follows only the density and columns menus. Counting row menus left the card unclipped for good when a row went while its menu was open.
- **Tablet toolbars keep their labelled buttons.** The coarse-pointer rule that squares `.detail-toolbar` / `.search-toolbar` buttons into 40px icons now applies only at 767px and below, the same breakpoint that hides their labels. On tablets, "Nouvelle commande" and the detail actions no longer spill out of 40px boxes or overlap, and the page no longer pans sideways by the overflow.
- **The shell fits the viewport Safari actually shows.** `ef-app-shell` and `ef-app-shell-mobile` are `height: 100dvh` and `ef-bottom-sheet` is `max-height: 85dvh`, each with a `vh` fallback. On iPadOS and iOS Safari, `vh` is the viewport with the toolbars hidden, so the bottom of the shell (the pager, the last rows, the side panel's footer) could sit under the browser toolbar.

## 1.0.42 (unreleased)

### Breaking

- **`EfDateRange.start` and `end` are now `Date | null`** (`@elasticias/screens`, re-exported by `@elasticias/ui`). The new `all_time` range has no bounds. Code that reads these fields directly under `strictNullChecks` stops compiling. To migrate, null-check them, or type a range that is always bounded as the new `EfBoundedDateRange`. `AbstractReportScreenV2.dateRange()` is already an `EfBoundedDateRange`, so report screens need no change.

### Changed

- **Search screens open on "Toute la période" ("All time") instead of "30 derniers jours".**
  - This changes no results: the 30-day window was only a label and was never sent.
  - The first search and `clear()` now send exactly what the chip shows.
  - Returning to a screen rebuilds the chip from the restored dates. A period the user picked comes back as a fixed custom range, not as the relative preset (a "this month" picked last month restores as last month's dates).
  - A screen whose backend has no date field sets `showDateFilter = false` and drops the picker from its template. The base then never sends dates.
- **The picker's "all time" row is opt-in.** `ef-datepicker-advanced` gains `allowAllTime`, which adds an `all_time` row ("Toute la période") that emits null bounds. List screens should set it. Report screens should not: a report screen that receives an open range falls back to its default period.

### Added

- **Per-column first sort direction.** `EfDataCardColumn.firstSortDirection` (`'asc' | 'desc'`) sets the direction of the first click on a column that is not the current sort. The default stays `'desc'`.
- **Brand colour tokens.** The Crescilio brand colours are in `_comptoir.scss`, each as an on-ink / on-paper pair:
  - `--cr-spring` / `--cr-spring-paper`: ERP;
  - `--cr-sun` / `--cr-sun-paper`: POS;
  - `--cr-violet` / `--cr-violet-paper`: Store;
  - `--cr-critical` / `--cr-critical-paper`: Coral, critical, system only.

### Fixed

- **`ef-toggleswitch` has a larger tap target on touch screens.** On coarse pointers its tap target grows towards 48x48 without changing its look. Inside a table the extra area is capped at the cell's padding (`--tbl-cell-pad-block`), so it never reaches a neighbouring row.

## 0.0.2 (2026-04-01)

This was a version bump only, there were no code changes.