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
 *  form: lowercase tokens, modifiers first in a fixed order. */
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

/**
 * The printed symbol when the event types one, else null. A symbol's
 * physical key differs between layouts (`?` is Shift+Slash on US QWERTY,
 * Shift plus the US M key on French AZERTY; `/` is Shift plus the US
 * Period key there), so a symbol is matched by the character itself.
 * Letters and the digit row stay on the physical key (`code`), so `mod+d`
 * and `1` are the same key on every layout, as before. Under Alt, `key` is
 * whatever the platform composes (`÷`, `¿`), so Alt combos stay on `code`.
 */
function symbolKey(event: KeyEventLike): string | null {
    if (event.altKey || event.code?.startsWith('Digit')) return null;
    const key = event.key ?? '';
    if ([...key].length !== 1) return null;
    if (/[\p{L}\p{N}\s]/u.test(key)) return null;
    return key;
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
