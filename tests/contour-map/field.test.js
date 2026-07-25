import { describe, it, expect } from 'vitest';
import { bumpWeight } from '../../generators/contour-map/field.js';
import { clampHeight, createControlPoints } from '../../generators/contour-map/field.js';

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
