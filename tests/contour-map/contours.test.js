import { describe, it, expect } from 'vitest';
import { marchingSquares } from '../../generators/contour-map/contours.js';

// A 2x2 grid is exactly one cell. `values` is row-major: [tl, tr, bl, br].
function oneCell(tl, tr, bl, br) {
    return { cols: 2, rows: 2, cell: 1, values: Float32Array.from([tl, tr, bl, br]) };
}

describe('marchingSquares', () => {
    it('emits nothing when every corner is below the threshold', () => {
        expect(marchingSquares(oneCell(0, 0, 0, 0), 0.5)).toHaveLength(0);
    });

    it('emits nothing when every corner is above the threshold', () => {
        expect(marchingSquares(oneCell(1, 1, 1, 1), 0.5)).toHaveLength(0);
    });

    it('cuts a corner when one corner is above', () => {
        const segments = marchingSquares(oneCell(1, 0, 0, 0), 0.5);
        expect(segments).toHaveLength(1);
        // Crossings sit halfway along the left and top edges.
        const [s] = segments;
        expect(s.x1).toBeCloseTo(0);
        expect(s.y1).toBeCloseTo(0.5);
        expect(s.x2).toBeCloseTo(0.5);
        expect(s.y2).toBeCloseTo(0);
    });

    it('splits the cell when the top half is above', () => {
        const segments = marchingSquares(oneCell(1, 1, 0, 0), 0.5);
        expect(segments).toHaveLength(1);
        const [s] = segments;
        expect(s.y1).toBeCloseTo(0.5);
        expect(s.y2).toBeCloseTo(0.5);
    });

    it('interpolates the crossing position from corner values', () => {
        // tl=1, tr=0 at threshold 0.75 puts the top crossing a quarter along.
        const segments = marchingSquares(oneCell(1, 0, 0, 0), 0.75);
        expect(segments[0].x2).toBeCloseTo(0.25);
    });

    // Exhaustive table check: a typo'd or missing CASES entry shows up here.
    it('emits the right segment count for every corner mask', () => {
        for (let mask = 0; mask < 16; mask++) {
            const tl = mask & 8 ? 1 : 0;
            const tr = mask & 4 ? 1 : 0;
            const br = mask & 2 ? 1 : 0;
            const bl = mask & 1 ? 1 : 0;
            const expected = mask === 0 || mask === 15 ? 0 : mask === 5 || mask === 10 ? 2 : 1;
            expect(marchingSquares(oneCell(tl, tr, bl, br), 0.5)).toHaveLength(expected);
        }
    });

    it('emits two segments for both saddle orientations', () => {
        expect(marchingSquares(oneCell(0, 1, 1, 0), 0.5)).toHaveLength(2); // mask 5
        expect(marchingSquares(oneCell(1, 0, 0, 1), 0.5)).toHaveLength(2); // mask 10
    });

    // The two saddle resolutions differ in TOPOLOGY, which is the whole point.
    it('connects the high corners when the saddle centre is above the threshold', () => {
        // tl=0, tr=1, bl=1, br=0 -> mask 5, centre average 0.5 => connected.
        const segments = marchingSquares(oneCell(0, 1, 1, 0), 0.5);
        expect(segments).toHaveLength(2);
        // The contour isolates the two LOW corners, so the segment leaving the
        // top edge terminates on the left edge, cutting off tl.
        const fromTop = segments.find((s) => s.y1 === 0);
        expect(fromTop).toBeDefined();
        expect(fromTop.x2).toBeCloseTo(0);
    });

    it('separates the high corners when the saddle centre is below the threshold', () => {
        // Same mask 5, but centre average 0.45 => separated.
        const segments = marchingSquares(oneCell(0, 0.9, 0.9, 0), 0.5);
        expect(segments).toHaveLength(2);
        // Now the contour isolates the two HIGH corners, so the top segment
        // terminates on the right edge, enclosing tr.
        const fromTop = segments.find((s) => s.y1 === 0);
        expect(fromTop).toBeDefined();
        expect(fromTop.x2).toBeCloseTo(1);
    });

    it('keeps every endpoint on a cell edge', () => {
        const segments = marchingSquares(oneCell(0.9, 0.2, 0.3, 0.8), 0.5);
        expect(segments.length).toBeGreaterThan(0);
        for (const s of segments) {
            for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) {
                const onVertical = x === 0 || x === 1;
                const onHorizontal = y === 0 || y === 1;
                expect(onVertical || onHorizontal).toBe(true);
            }
        }
    });
});
