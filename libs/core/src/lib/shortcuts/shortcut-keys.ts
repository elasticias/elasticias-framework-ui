/**
 * Key-combo parsing shared by `EfShortcutService` (matching a keydown event
 * against the registry) and `formatShortcut` (rendering a registration for
 * display). Kept internal to the shortcuts folder: neither export is part
 * of the public `@elasticias/core` surface.
 */

/** Fixed order modifiers are stored and compared in, so `'shift+mod+x'`
 *  and `'mod+shift+x'` normalise to the same string. */
const MODIFIER_ORDER = ['mod', 'shift', 'alt'] as const;

/**
 * Physical-key `KeyboardEvent.code` values mapped to the token used in a
 * `keys` string, for named keys and for Alt combos (where `key` is a
 * platform-specific character). Symbols otherwise follow the character
 * printed: see `symbolKey`.
 */
const CODE_KEYS: Record<string, string> = {
    Enter: 'enter',
    Escape: 'escape',
    Space: 'space',
    Backspace: 'backspace',
    Tab: 'tab',
    Slash: '/',
};

/** Normalises a `keys` registration string into a canonical, comparable
 *  form: lowercase tokens, modifiers first in a fixed order. `+` is the
 *  separator, so a shortcut on the `+` character itself cannot be registered. */
export function normaliseKeys(raw: string): string {
    const tokens = raw
        .toLowerCase()
        .split('+')
        .map(token => token.trim())
        .filter(Boolean);
    let modifierTokens: string[] = MODIFIER_ORDER.filter(modifier => tokens.includes(modifier));
    let rest = tokens.filter(token => !(MODIFIER_ORDER as readonly string[]).includes(token));
    // `shift+/` is the US way to write `?`; a symbol is matched by what it
    // prints, so the registration reads as the character the event carries.
    if (modifierTokens.includes('shift') && !modifierTokens.includes('alt') && rest.length === 1 && rest[0] === '/') {
        modifierTokens = modifierTokens.filter(modifier => modifier !== 'shift');
        rest = ['?'];
    }
    return [...modifierTokens, ...rest].join('+');
}

interface KeyEventLike {
    code: string;
    key: string;
    metaKey: boolean;
    ctrlKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
}

/** Letters (with their combining marks, such as Arabic harakat), digits and whitespace: never a symbol. */
const NOT_A_SYMBOL = /[\p{L}\p{M}\p{N}\s]/u;

/** True for a single printed character that is not a letter, mark, digit or blank. */
function isSymbolChar(key: string): boolean {
    return [...key].length === 1 && !NOT_A_SYMBOL.test(key);
}

/**
 * The printed symbol when the event types one, else null. A symbol's
 * physical key differs between layouts (`?` is Shift+Slash on US QWERTY,
 * Shift plus the US M key on French AZERTY and Shift+6 on Canadian CSA;
 * `/` is Shift plus the US Period key on AZERTY and Shift+7 on German
 * QWERTZ), so a symbol is matched by the character itself.
 *
 * Letter and digit-row keys (`Key*`, `Digit*`) stay on the physical key
 * unless Shift is held, so `mod+m` and `1` are the same key on every layout
 * even where that key prints a symbol unshifted (AZERTY `,` on KeyM, `&` on
 * Digit1). With Shift, what they print decides: a symbol is taken as
 * printed, a letter or digit falls back to the physical key (AZERTY
 * Shift+Digit1 prints `1` and stays `shift+1`). Under Alt, `key` is
 * whatever the platform composes (`÷`, `¿`), so Alt combos stay on `code`.
 */
function symbolKey(event: KeyEventLike): string | null {
    if (event.altKey) return null;
    const key = event.key ?? '';
    if (!isSymbolChar(key)) return null;
    const code = event.code ?? '';
    if (!event.shiftKey && (code.startsWith('Key') || code.startsWith('Digit'))) return null;
    return key;
}

/**
 * True for a registration the dispatcher can never produce: Shift with a
 * single symbol. Shift is dropped from a typed symbol, so `shift+=` never
 * matches; the registration should be the printed character (`+` excepted,
 * see `normaliseKeys`). `shift+/` is rewritten to `?` and is fine.
 */
export function unreachableShiftSymbol(raw: string): boolean {
    const tokens = normaliseKeys(raw).split('+');
    const key = tokens[tokens.length - 1];
    return tokens.includes('shift') && !tokens.includes('alt') && isSymbolChar(key) && !/^[a-z0-9]$/.test(key);
}

/** The canonical key token for an event, independent of Shift. `KeyD`
 *  is `'d'` whether or not Shift was held; a symbol is what it prints. */
function keyToken(event: KeyEventLike): string {
    const symbol = symbolKey(event);
    if (symbol) return symbol;
    if (CODE_KEYS[event.code]) return CODE_KEYS[event.code];
    if (event.code?.startsWith('Key')) return event.code.slice(3).toLowerCase();
    if (event.code?.startsWith('Digit')) return event.code.slice(5);
    return event.key.toLowerCase();
}

/**
 * Builds the normalised combo a keydown event represents, e.g. `'mod+d'`.
 * `isMac` decides which physical modifier counts as `mod`: Meta on macOS,
 * Control everywhere else.
 */
export function comboFromEvent(event: KeyEventLike, isMac: boolean): string {
    const tokens: string[] = [];
    if (isMac ? event.metaKey : event.ctrlKey) tokens.push('mod');
    // Shift is part of producing a symbol (`?`, or `/` on AZERTY), not of the combo.
    if (event.shiftKey && !symbolKey(event)) tokens.push('shift');
    if (event.altKey) tokens.push('alt');
    tokens.push(keyToken(event));
    return normaliseKeys(tokens.join('+'));
}

/**
 * True while the event target is a place the user is typing: an input, a
 * textarea, a select, or anything `contenteditable`. The dispatcher checks
 * this before anything else. Without it every shortcut key is a reserved
 * word in every text field in the app.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return target.isContentEditable;
}
