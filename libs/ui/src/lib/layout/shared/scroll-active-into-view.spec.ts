import { scrollActiveIntoView } from './scroll-active-into-view';

function rect(top: number, height: number): DOMRect {
    return { top, bottom: top + height, height, left: 0, right: 200, width: 200, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

function list(itemTop: number, boxHeight = 400) {
    const box = document.createElement('div');
    const item = document.createElement('a');
    item.className = 'x is-active';
    box.appendChild(item);
    box.getBoundingClientRect = () => rect(100, boxHeight);
    item.getBoundingClientRect = () => rect(itemTop, 34);
    const scrollTo = vi.fn();
    box.scrollTo = scrollTo as unknown as typeof box.scrollTo;
    return { box, scrollTo };
}

describe('scrollActiveIntoView', () => {
    it('centres an entry that sits below the fold, in the scroller only', () => {
        const { box, scrollTo } = list(900);
        expect(scrollActiveIntoView(box, '.is-active', 'auto')).toBe(true);
        // 900 - 100 from the top of the box, minus half of (400 - 34).
        expect(scrollTo).toHaveBeenCalledWith({ top: 617, behavior: 'auto' });
    });

    it('leaves the list alone when the entry is already visible', () => {
        const { box, scrollTo } = list(200);
        expect(scrollActiveIntoView(box, '.is-active', 'smooth')).toBe(true);
        expect(scrollTo).not.toHaveBeenCalled();
    });

    it('reports nothing done while the scroller is not laid out, or nothing is selected', () => {
        const folded = list(900, 0);
        expect(scrollActiveIntoView(folded.box, '.is-active', 'auto')).toBe(false);
        expect(folded.scrollTo).not.toHaveBeenCalled();
        expect(scrollActiveIntoView(list(900).box, '.nothing', 'auto')).toBe(false);
        expect(scrollActiveIntoView(null, '.is-active', 'auto')).toBe(false);
    });
});
