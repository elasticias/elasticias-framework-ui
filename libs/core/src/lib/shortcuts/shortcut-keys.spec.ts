import { comboFromEvent, isTypingTarget, normaliseKeys, unreachableShiftSymbol } from './shortcut-keys';

function event(init: Partial<{
    code: string;
    key: string;
    metaKey: boolean;
    ctrlKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
}>) {
    return {
        code: '',
        key: '',
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        ...init,
    };
}

describe('comboFromEvent', () => {
    it('reads mod from Meta on macOS', () => {
        const combo = comboFromEvent(event({ code: 'KeyD', key: 'd', metaKey: true }), true);
        expect(combo).toBe('mod+d');
    });

    it('does not read mod from Ctrl on macOS', () => {
        const combo = comboFromEvent(event({ code: 'KeyD', key: 'd', ctrlKey: true }), true);
        expect(combo).toBe('d');
    });

    it('reads mod from Ctrl everywhere else', () => {
        const combo = comboFromEvent(event({ code: 'KeyD', key: 'd', ctrlKey: true }), false);
        expect(combo).toBe('mod+d');
    });

    it('does not read mod from Meta off macOS', () => {
        const combo = comboFromEvent(event({ code: 'KeyD', key: 'd', metaKey: true }), false);
        expect(combo).toBe('d');
    });

    /*
     * A symbol is matched by the character it prints, not by its physical
     * key: on a French AZERTY keyboard, most staff's, `?` is Shift plus the
     * key US calls M, and `/` is Shift plus the key US calls Period. Shift is
     * part of producing the symbol, so it is not part of the combo.
     */
    describe('symbols follow the printed character', () => {
        it('QWERTY Shift+Slash is "?"', () => {
            expect(comboFromEvent(event({ code: 'Slash', key: '?', shiftKey: true }), false)).toBe('?');
        });

        it('AZERTY Shift+KeyM (prints "?") is "?", not shift+m', () => {
            expect(comboFromEvent(event({ code: 'KeyM', key: '?', shiftKey: true }), false)).toBe('?');
        });

        it('AZERTY Shift+Period (prints "/") is "/", not "?" and not shift+/', () => {
            expect(comboFromEvent(event({ code: 'Period', key: '/', shiftKey: true }), false)).toBe('/');
        });

        it('QWERTY Ctrl+Slash is mod+/', () => {
            expect(comboFromEvent(event({ code: 'Slash', key: '/', ctrlKey: true }), false)).toBe('mod+/');
        });

        it('AZERTY Ctrl+Shift+Period (prints "/") is mod+/', () => {
            expect(comboFromEvent(event({ code: 'Period', key: '/', ctrlKey: true, shiftKey: true }), false)).toBe('mod+/');
        });

        it('CSA (Canadian French) Shift+Digit6 (prints "?") is "?"', () => {
            expect(comboFromEvent(event({ code: 'Digit6', key: '?', shiftKey: true }), false)).toBe('?');
        });

        it('QWERTZ Ctrl+Shift+Digit7 (prints "/") is mod+/', () => {
            expect(comboFromEvent(event({ code: 'Digit7', key: '/', ctrlKey: true, shiftKey: true }), false)).toBe('mod+/');
        });

        it('macOS AZERTY Cmd+Shift+Period (prints "/") is mod+/', () => {
            expect(comboFromEvent(event({ code: 'Period', key: '/', metaKey: true, shiftKey: true }), true)).toBe('mod+/');
        });
    });

    describe('letters, digits and Alt stay on the physical key', () => {
        it('an AZERTY letter resolves by code, as before (KeyQ printing "a" is q)', () => {
            expect(comboFromEvent(event({ code: 'KeyQ', key: 'a' }), false)).toBe('q');
            expect(comboFromEvent(event({ code: 'KeyD', key: 'D', shiftKey: true }), false)).toBe('shift+d');
        });

        it('an unshifted AZERTY KeyM (prints ",") stays m, and mod+m', () => {
            expect(comboFromEvent(event({ code: 'KeyM', key: ',' }), false)).toBe('m');
            expect(comboFromEvent(event({ code: 'KeyM', key: ',', ctrlKey: true }), false)).toBe('mod+m');
        });

        it('an Arabic combining mark typed with Shift on a letter key stays shift+<code letter>', () => {
            // Arabic layout: Shift+KeyQ types fatha (U+064E), Shift+KeyW tanwin fath (U+064B).
            expect(comboFromEvent(event({ code: 'KeyQ', key: '\u064E', shiftKey: true }), false)).toBe('shift+q');
            expect(comboFromEvent(event({ code: 'KeyW', key: '\u064B', shiftKey: true }), false)).toBe('shift+w');
        });

        it('an AZERTY digit key resolves by code whatever it prints (Digit1 printing "&" is 1)', () => {
            expect(comboFromEvent(event({ code: 'Digit1', key: '&' }), false)).toBe('1');
            expect(comboFromEvent(event({ code: 'Digit1', key: '1', shiftKey: true }), false)).toBe('shift+1');
        });

        it('Alt combos are unchanged: the physical key, Shift kept', () => {
            expect(comboFromEvent(event({ code: 'Slash', key: '÷', altKey: true }), false)).toBe('alt+/');
            expect(comboFromEvent(event({ code: 'KeyM', key: '¿', altKey: true, shiftKey: true }), false)).toBe('shift+alt+m');
        });

        it('named keys are unchanged (Space prints a blank)', () => {
            expect(comboFromEvent(event({ code: 'Space', key: ' ' }), false)).toBe('space');
            expect(comboFromEvent(event({ code: 'Enter', key: 'Enter', ctrlKey: true }), false)).toBe('mod+enter');
        });
    });
});

describe('normaliseKeys', () => {
    it('orders modifiers the same way regardless of input order', () => {
        expect(normaliseKeys('shift+mod+x')).toBe(normaliseKeys('mod+shift+x'));
    });

    it('reads shift+/ as "?", so registrations written for the US key still match', () => {
        expect(normaliseKeys('shift+/')).toBe('?');
        expect(normaliseKeys('mod+shift+/')).toBe('mod+?');
        expect(normaliseKeys('?')).toBe('?');
        expect(normaliseKeys('mod+/')).toBe('mod+/');
    });
});

describe('unreachableShiftSymbol', () => {
    it('flags shift with a single symbol, which the dispatcher never produces', () => {
        expect(unreachableShiftSymbol('shift+=')).toBe(true);
        expect(unreachableShiftSymbol('mod+shift+,')).toBe(true);
    });

    it('does not flag the rewritten shift+/, letters, digits, named keys or Alt combos', () => {
        expect(unreachableShiftSymbol('shift+/')).toBe(false);
        expect(unreachableShiftSymbol('shift+d')).toBe(false);
        expect(unreachableShiftSymbol('shift+1')).toBe(false);
        expect(unreachableShiftSymbol('shift+enter')).toBe(false);
        expect(unreachableShiftSymbol('shift+alt+,')).toBe(false);
        expect(unreachableShiftSymbol('?')).toBe(false);
    });
});

describe('isTypingTarget', () => {
    it('is true for an input', () => {
        expect(isTypingTarget(document.createElement('input'))).toBe(true);
    });

    it('is true for a textarea', () => {
        expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    });

    it('is true for a select', () => {
        expect(isTypingTarget(document.createElement('select'))).toBe(true);
    });

    it('is falsy for a plain button', () => {
        // jsdom does not implement `isContentEditable` at all (it reads
        // `undefined` even for a non-editable element), so this checks
        // `toBeFalsy` rather than a strict `toBe(false)`. See the note in
        // ef-shortcut.service.spec.ts on the same limitation.
        expect(isTypingTarget(document.createElement('button'))).toBeFalsy();
    });

    it('is false for the document itself', () => {
        expect(isTypingTarget(document)).toBe(false);
    });
});
