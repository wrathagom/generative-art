import { describe, it, expect } from 'vitest';
import {
    marchingSquares, linkSegments, traceContours, gridLoopsToCanvas,
} from '../../generators/contour-map/contours.js';
import {
    createFieldGrid, sampleField, applyMargin,
} from '../../generators/contour-map/field.js';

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

    it('places every endpoint exactly on the threshold isoline', () => {
        const bilinear = (tl, tr, bl, br, u, v) =>
            tl * (1 - u) * (1 - v) + tr * u * (1 - v) + bl * (1 - u) * v + br * u * v;

        const [tl, tr, bl, br] = [0.9, 0.2, 0.3, 0.8];
        const segments = marchingSquares(oneCell(tl, tr, bl, br), 0.5);
        expect(segments.length).toBeGreaterThan(0);

        for (const s of segments) {
            for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) {
                expect(bilinear(tl, tr, bl, br, x, y)).toBeCloseTo(0.5);
            }
        }
    });

    // Task 6 links segments end-to-start, so every case must orient consistently:
    // the above-threshold side sits on the left of travel.
    it('orients every unambiguous mask with the high side on the left', () => {
        const CORNERS = { tl: [0, 0], tr: [1, 0], bl: [0, 1], br: [1, 1] };

        for (let mask = 1; mask < 15; mask++) {
            if (mask === 5 || mask === 10) continue; // saddles: covered by the topology tests
            const values = {
                tl: mask & 8 ? 1 : 0,
                tr: mask & 4 ? 1 : 0,
                br: mask & 2 ? 1 : 0,
                bl: mask & 1 ? 1 : 0,
            };
            const [segment] = marchingSquares(
                oneCell(values.tl, values.tr, values.bl, values.br), 0.5
            );
            const dx = segment.x2 - segment.x1;
            const dy = segment.y2 - segment.y1;
            const mx = (segment.x1 + segment.x2) / 2;
            const my = (segment.y1 + segment.y2) / 2;

            for (const [name, [cx, cy]] of Object.entries(CORNERS)) {
                const cross = dx * (cy - my) - dy * (cx - mx);
                if (values[name] >= 0.5) expect(cross).toBeLessThan(0);
                else expect(cross).toBeGreaterThan(0);
            }
        }
    });
});

// Four segments walking a unit square anticlockwise in screen space.
const SQUARE = (ox = 0) => [
    { x1: ox + 0, y1: 0, x2: ox + 1, y2: 0 },
    { x1: ox + 1, y1: 0, x2: ox + 1, y2: 1 },
    { x1: ox + 1, y1: 1, x2: ox + 0, y2: 1 },
    { x1: ox + 0, y1: 1, x2: ox + 0, y2: 0 },
];

describe('linkSegments', () => {
    // Pins traversal ORDER, not just point count: an open 4-point chain would
    // satisfy a length-only assertion.
    it('links a square into one closed loop in traversal order', () => {
        const loops = linkSegments(SQUARE());
        expect(loops).toHaveLength(1);
        expect(loops[0]).toEqual([
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
        ]);
    });

    it('keeps two disjoint squares separate', () => {
        const loops = linkSegments([...SQUARE(0), ...SQUARE(10)]);
        expect(loops).toHaveLength(2);
        for (const loop of loops) expect(loop).toHaveLength(4);
    });

    it('links a square given in scrambled order', () => {
        const [a, b, c, d] = SQUARE();
        const loops = linkSegments([c, a, d, b]);
        expect(loops).toHaveLength(1);
        expect(loops[0]).toHaveLength(4);
    });

    it('tolerates tiny floating point drift between endpoints', () => {
        const segments = SQUARE();
        segments[1].x1 += 1e-12;
        const loops = linkSegments(segments);
        expect(loops).toHaveLength(1);
        // All four segments must be consumed - a mis-tuned epsilon drops one and
        // silently emits a 3-point open chain instead.
        expect(loops[0]).toHaveLength(4);
    });

    it('discards a single segment as degenerate', () => {
        expect(linkSegments([{ x1: 0, y1: 0, x2: 1, y2: 1 }])).toHaveLength(0);
    });

    it('discards a two-segment run as degenerate', () => {
        expect(linkSegments([
            { x1: 0, y1: 0, x2: 1, y2: 0 },
            { x1: 1, y1: 0, x2: 0, y2: 0 },
        ])).toHaveLength(0);
    });

    it('returns nothing for no segments', () => {
        expect(linkSegments([])).toHaveLength(0);
    });

    // Documents a known limitation: an unclosed chain is still emitted. The
    // margin ring is what guarantees this does not happen with real fields.
    it('emits an unclosed chain as a loop', () => {
        const loops = linkSegments([
            { x1: 0, y1: 0, x2: 1, y2: 0 },
            { x1: 1, y1: 0, x2: 2, y2: 0 },
            { x1: 2, y1: 0, x2: 3, y2: 0 },
        ]);
        expect(loops).toHaveLength(1);
        expect(loops[0]).toHaveLength(3);
    });
});

describe('traceContours', () => {
    // Linear falloff puts height 50 at exactly half the radius, so the contour
    // must be a circle of radius 40 about the peak. This checks linking AND the
    // grid-to-canvas conversion against real geometry, not just structure.
    it('traces a circular contour around a radially symmetric peak', () => {
        const grid = createFieldGrid(200, 200, 5);
        sampleField(
            grid,
            [{ x: 100, y: 100, radius: 80, baseHeight: 100, phase: 0, harmonic: 1 }],
            { falloff: 'linear', animate: false }
        );
        applyMargin(grid, -1000);

        const loops = traceContours(grid, 50);
        expect(loops).toHaveLength(1);

        const [ring] = gridLoopsToCanvas(loops, 5);
        expect(ring.length).toBeGreaterThan(20);
        for (const point of ring) {
            const r = Math.hypot(point.x - 100, point.y - 100);
            expect(r).toBeGreaterThan(38);
            expect(r).toBeLessThan(42);
        }
    });

    it('returns nothing for a threshold above the whole field', () => {
        const grid = createFieldGrid(200, 200, 5);
        sampleField(
            grid,
            [{ x: 100, y: 100, radius: 80, baseHeight: 100, phase: 0, harmonic: 1 }],
            { falloff: 'linear', animate: false }
        );
        applyMargin(grid, -1000);
        expect(traceContours(grid, 500)).toHaveLength(0);
    });
});

describe('gridLoopsToCanvas', () => {
    it('shifts grid index 1 to the canvas origin and scales by cell', () => {
        const loops = [[{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 3 }]];
        expect(gridLoopsToCanvas(loops, 10)).toEqual([
            [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }],
        ]);
    });

    it('leaves the input loops untouched', () => {
        const loops = [[{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 3 }]];
        gridLoopsToCanvas(loops, 10);
        expect(loops[0][0]).toEqual({ x: 1, y: 1 });
    });
});
