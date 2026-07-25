import { describe, it, expect } from 'vitest';
import { bumpWeight } from '../../generators/contour-map/field.js';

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

    it('makes smooth flatter than linear near the rim', () => {
        expect(bumpWeight(0.25, 'smooth')).toBeLessThan(bumpWeight(0.25, 'linear'));
    });

    it('makes sharp steeper than linear near the rim', () => {
        expect(bumpWeight(0.25, 'sharp')).toBeLessThan(bumpWeight(0.25, 'linear'));
    });

    it('clamps out-of-range u to 0', () => {
        expect(bumpWeight(-0.5, 'smooth')).toBe(0);
    });
});
