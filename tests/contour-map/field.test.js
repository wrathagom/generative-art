import { describe, it, expect } from 'vitest';
import { bumpWeight } from '../../generators/contour-map/field.js';
import { clampHeight, createControlPoints } from '../../generators/contour-map/field.js';
import {
    heightAtTime, createFieldGrid, sampleField, fieldRange, applyMargin, computeLevels,
} from '../../generators/contour-map/field.js';

// Deterministic stand-in for utils.js `random()`.
function makeRng(values) {
    let i = 0;
    return () => values[i++ % values.length];
}

describe('bumpWeight', () => {
    it('is 0 at the rim and 1 at the centre for every falloff', () => {
        for (const falloff of ['smooth', 'linear', 'sharp']) {
            expect(bumpWeight(0, falloff)).toBe(0);
            expect(bumpWeight(1, falloff)).toBe(1);
        }
    });

    it('treats linear as the identity', () => {
        expect(bumpWeight(0.5, 'linear')).toBeCloseTo(0.5);
    });

    it('makes smooth fall off faster than linear near the rim', () => {
        expect(bumpWeight(0.25, 'smooth')).toBeLessThan(bumpWeight(0.25, 'linear'));
    });

    it('makes sharp fall off faster than linear away from the centre', () => {
        expect(bumpWeight(0.25, 'sharp')).toBeLessThan(bumpWeight(0.25, 'linear'));
    });

    it('clamps out-of-range u to 0', () => {
        expect(bumpWeight(-0.5, 'smooth')).toBe(0);
    });

    it('clamps u above 1 to 1', () => {
        expect(bumpWeight(1.5, 'sharp')).toBe(1);
        expect(bumpWeight(1.5, 'smooth')).toBe(1);
    });
});

describe('clampHeight', () => {
    it('leaves a gentle bump untouched', () => {
        expect(clampHeight(50, 200, 0.5)).toBe(50);
    });

    it('clamps a bump steeper than maxSlope', () => {
        expect(clampHeight(500, 200, 0.5)).toBe(100);
    });

    it('preserves sign when clamping a basin', () => {
        expect(clampHeight(-500, 200, 0.5)).toBe(-100);
    });
});

describe('createControlPoints', () => {
    const config = {
        width: 1000, height: 800,
        minPoints: 4, maxPoints: 4,
        minHeight: 40, maxHeight: 100,
        minRadius: 200, maxRadius: 600,
        maxSlope: 10, polarity: 'peaks',
    };

    it('produces exactly minPoints when the range is fixed', () => {
        const points = createControlPoints(config, makeRng([0.5]));
        expect(points).toHaveLength(4);
    });

    it('spans the full count range as rng varies', () => {
        const range = { ...config, minPoints: 2, maxPoints: 6 };
        expect(createControlPoints(range, makeRng([0]))).toHaveLength(2);
        expect(createControlPoints(range, makeRng([0.5]))).toHaveLength(4);
        expect(createControlPoints(range, makeRng([0.99]))).toHaveLength(6);
    });

    it('keeps every point inside the canvas', () => {
        const points = createControlPoints(config, makeRng([0.1, 0.9, 0.3, 0.7, 0.5]));
        for (const p of points) {
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThanOrEqual(config.width);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeLessThanOrEqual(config.height);
        }
    });

    it('scales point coordinates to the canvas dimensions', () => {
        const single = { ...config, minPoints: 1, maxPoints: 1 };
        const [point] = createControlPoints(single, makeRng([0.5]));
        expect(point.x).toBeCloseTo(config.width * 0.5);
        expect(point.y).toBeCloseTo(config.height * 0.5);
    });

    it('gives every point a positive height when polarity is peaks', () => {
        const points = createControlPoints(config, makeRng([0.2, 0.4, 0.6, 0.8]));
        for (const p of points) expect(p.baseHeight).toBeGreaterThan(0);
    });

    it('produces at least one basin when polarity is both', () => {
        const points = createControlPoints(
            { ...config, minPoints: 20, maxPoints: 20, polarity: 'both' },
            makeRng([0.9, 0.1, 0.5, 0.3, 0.7])
        );
        expect(points.some((p) => p.baseHeight < 0)).toBe(true);
    });

    it('assigns an integer harmonic so the animation can loop', () => {
        const points = createControlPoints(config, makeRng([0.5]));
        for (const p of points) {
            expect(Number.isInteger(p.harmonic)).toBe(true);
            expect(p.harmonic).toBeGreaterThanOrEqual(1);
            expect(p.phase).toBeGreaterThanOrEqual(0);
            expect(p.phase).toBeLessThan(Math.PI * 2);
        }
    });

    it('spans harmonics 1 to 3', () => {
        const single = { ...config, minPoints: 1, maxPoints: 1 };
        expect(createControlPoints(single, makeRng([0]))[0].harmonic).toBe(1);
        expect(createControlPoints(single, makeRng([0.99]))[0].harmonic).toBe(3);
    });

    it('is deterministic for the same rng sequence', () => {
        const a = createControlPoints(config, makeRng([0.3, 0.6, 0.9]));
        const b = createControlPoints(config, makeRng([0.3, 0.6, 0.9]));
        expect(a).toEqual(b);
    });
});

const POINT = (over) => ({ x: 0, y: 0, radius: 40, baseHeight: 10, phase: 0, harmonic: 1, ...over });

describe('heightAtTime', () => {
    const point = POINT({ baseHeight: 100, phase: 0, harmonic: 1 });

    it('returns the base height when amplitude is 0', () => {
        expect(heightAtTime(point, 2.5, 6, 0)).toBeCloseTo(100);
    });

    it('actually varies across the period', () => {
        const samples = [0, 1.5, 3, 4.5].map((t) => heightAtTime(point, t, 6, 0.5));
        expect(new Set(samples.map((v) => v.toFixed(4))).size).toBeGreaterThan(1);
    });

    it('repeats exactly after one loop period for every integer harmonic', () => {
        const loop = 6;
        for (const harmonic of [1, 2, 3]) {
            const p = POINT({ baseHeight: 100, phase: 1.1, harmonic });
            expect(heightAtTime(p, 0.9, loop, 0.5)).toBeCloseTo(heightAtTime(p, 0.9 + loop, loop, 0.5));
        }
    });

    it('separates points that differ only in phase', () => {
        const a = POINT({ baseHeight: 100, phase: 0, harmonic: 1 });
        const b = POINT({ baseHeight: 100, phase: Math.PI, harmonic: 1 });
        expect(heightAtTime(a, 1, 6, 0.5)).not.toBeCloseTo(heightAtTime(b, 1, 6, 0.5));
    });
});

describe('createFieldGrid', () => {
    // Non-square on purpose: a cols/rows swap is invisible on a square grid.
    it('adds a one-cell margin ring on every side', () => {
        const grid = createFieldGrid(100, 50, 10);
        expect(grid.cols).toBe(13); // ceil(100/10) + 3
        expect(grid.rows).toBe(8);  // ceil(50/10) + 3
        expect(grid.values).toHaveLength(13 * 8);
    });

    it('retains the cell size', () => {
        expect(createFieldGrid(100, 50, 10).cell).toBe(10);
    });
});

describe('sampleField', () => {
    const options = { falloff: 'linear', animate: false };
    const grid100 = () => createFieldGrid(100, 100, 10);
    // Index 1 is canvas 0, so canvas (x, y) lives at grid index (y/10 + 1, x/10 + 1).
    const at = (grid, x, y) => grid.values[(y / 10 + 1) * grid.cols + (x / 10 + 1)];

    it('places a bump peak at its canvas position', () => {
        const grid = grid100();
        sampleField(grid, [POINT({ x: 50, y: 50 })], options);
        expect(at(grid, 50, 50)).toBeCloseTo(10);
        expect(at(grid, 50, 50)).toBeGreaterThan(at(grid, 70, 50));
    });

    it('offsets the grid so index 1 maps to the canvas origin', () => {
        const grid = grid100();
        sampleField(grid, [POINT({ x: 0, y: 0, radius: 15 })], options);
        expect(grid.values[1 * grid.cols + 1]).toBeCloseTo(10);
        expect(grid.values[0]).toBe(0); // margin ring untouched by sampling
    });

    it('contributes nothing beyond a bump radius', () => {
        const grid = grid100();
        sampleField(grid, [POINT({ x: 10, y: 10, radius: 20 })], options);
        expect(at(grid, 90, 90)).toBe(0);
        // Guards against a no-op sampleField satisfying the assertion above.
        expect(at(grid, 10, 10)).toBeGreaterThan(0);
    });

    it('samples bumps whose radius extends past the canvas edge', () => {
        const grid = grid100();
        sampleField(grid, [POINT({ x: 0, y: 0, radius: 60 })], options);
        expect(at(grid, 0, 0)).toBeCloseTo(10);
        expect(at(grid, 30, 0)).toBeGreaterThan(0);
    });

    it('sums overlapping bumps', () => {
        const shared = { radius: 100, baseHeight: 10, phase: 0, harmonic: 1 };
        const one = grid100();
        sampleField(one, [{ ...shared, x: 50, y: 50 }], options);
        const two = grid100();
        sampleField(two, [{ ...shared, x: 50, y: 50 }, { ...shared, x: 50, y: 50 }], options);
        expect(at(two, 50, 50)).toBeCloseTo(at(one, 50, 50) * 2);
    });

    it('clears previous values on each call', () => {
        const grid = grid100();
        const points = [POINT({ x: 50, y: 50 })];
        sampleField(grid, points, options);
        sampleField(grid, points, options);
        expect(at(grid, 50, 50)).toBeCloseTo(10);
    });

    it('uses animated heights only when animate is true', () => {
        const point = POINT({ x: 50, y: 50, baseHeight: 10, phase: Math.PI / 2, harmonic: 1 });
        const still = grid100();
        sampleField(still, [point], { falloff: 'linear', animate: false, t: 2, loopSeconds: 6, amplitude: 0.5 });
        const moved = grid100();
        sampleField(moved, [point], { falloff: 'linear', animate: true, t: 2, loopSeconds: 6, amplitude: 0.5 });
        expect(at(still, 50, 50)).toBeCloseTo(10);
        expect(at(moved, 50, 50)).not.toBeCloseTo(10);
    });
});

describe('fieldRange', () => {
    it('ignores the whole margin ring, not just a corner', () => {
        const grid = createFieldGrid(100, 50, 10);
        grid.values.fill(5);
        applyMargin(grid, -999);
        expect(fieldRange(grid)).toEqual({ min: 5, max: 5 });
    });

    it('reports the true interior spread', () => {
        const grid = createFieldGrid(100, 50, 10);
        grid.values.fill(5);
        grid.values[2 * grid.cols + 2] = 11;
        grid.values[3 * grid.cols + 3] = -4;
        applyMargin(grid, 9999); // ring far above the interior max, so exclusion is load-bearing
        expect(fieldRange(grid)).toEqual({ min: -4, max: 11 });
    });
});

describe('applyMargin', () => {
    it('writes the sentinel into every edge cell including mid-edges', () => {
        const grid = createFieldGrid(100, 50, 10);
        grid.values.fill(5);
        applyMargin(grid, -100);
        const midCol = Math.floor(grid.cols / 2);
        const midRowStart = Math.floor(grid.rows / 2) * grid.cols;
        expect(grid.values[midCol]).toBe(-100);                                 // top edge
        expect(grid.values[(grid.rows - 1) * grid.cols + midCol]).toBe(-100);   // bottom edge
        expect(grid.values[midRowStart]).toBe(-100);                            // left edge
        expect(grid.values[midRowStart + grid.cols - 1]).toBe(-100);            // right edge
        expect(grid.values[0]).toBe(-100);                                      // corner
    });

    it('leaves the interior untouched', () => {
        const grid = createFieldGrid(100, 50, 10);
        grid.values.fill(5);
        applyMargin(grid, -100);
        expect(grid.values[grid.cols + 1]).toBe(5);
        expect(grid.values[2 * grid.cols + 2]).toBe(5);
    });
});

describe('computeLevels', () => {
    it('returns one fewer threshold than bands', () => {
        expect(computeLevels(0, 100, 4)).toHaveLength(3);
    });

    it('spaces thresholds evenly across the range', () => {
        expect(computeLevels(0, 100, 4)).toEqual([25, 50, 75]);
    });

    // Asymmetric on purpose: a midpoint-only bug passes a symmetric range.
    it('handles a range spanning negative to positive', () => {
        expect(computeLevels(-100, 300, 4)).toEqual([0, 100, 200]);
    });

    it('returns thresholds in ascending order', () => {
        const levels = computeLevels(-40, 60, 8);
        expect(levels).toEqual([...levels].sort((a, b) => a - b));
    });

    // Thresholds equal to min or max would produce degenerate contours.
    it('keeps every threshold strictly inside the range', () => {
        const levels = computeLevels(-40, 60, 8);
        expect(levels).toHaveLength(7);
        for (const level of levels) {
            expect(level).toBeGreaterThan(-40);
            expect(level).toBeLessThan(60);
        }
    });

    it('returns no thresholds for a single band', () => {
        expect(computeLevels(0, 100, 1)).toEqual([]);
    });

    it('returns no thresholds for a flat field', () => {
        expect(computeLevels(5, 5, 4)).toEqual([]);
    });

    it('returns no thresholds for an inverted range', () => {
        expect(computeLevels(100, 0, 4)).toEqual([]);
    });

    it('returns no thresholds for a non-positive band count', () => {
        expect(computeLevels(0, 100, 0)).toEqual([]);
    });
});
