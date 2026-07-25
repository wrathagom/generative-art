# Contour Map Generator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `contour-map` generator that renders topographic contour maps from scattered control points, with filled bands, SVG export that matches the canvas exactly, and a seamlessly looping animation.

**Architecture:** Pure geometry (height field, marching squares, path linking) lives in two dependency-free modules that are unit tested in Node. `main.js` is glue: it reads the form, drives the pipeline, and renders to canvas and SVG from one shared array of closed paths. Rendering correctness is verified in a real browser, not unit tested.

**Tech Stack:** Vanilla HTML/CSS/JS (no build step), Vitest for the pure modules, existing `assets/js/utils.js` helpers for palette/seed/share/export.

**Spec:** `docs/superpowers/specs/2026-07-24-contour-map-generator-design.md`

---

## Working agreement

- Branch: `contour-map-generator` (already checked out).
- Commit after every task.
- The repo has **no build step and must keep working from `file://`**. Modules are
  classic scripts that define globals; a tail guard also exports them for Node:

  ```javascript
  if (typeof module !== 'undefined' && module.exports) {
      module.exports = { /* ... */ };
  }
  ```

  In a browser `module` is undefined, so the guard is skipped and the functions
  stay global. This pattern is verified working with Vitest 4.
- Pure functions take an `rng` argument rather than calling the global `random()`,
  so they are testable in Node where `utils.js` is absent.

## File structure

| File | Responsibility |
|---|---|
| `package.json` | Dev-only test tooling. Not shipped. |
| `tests/contour-map/field.test.js` | Unit tests for the height field |
| `tests/contour-map/contours.test.js` | Unit tests for marching squares + linking |
| `generators/contour-map/field.js` | Control points, bump falloff, field sampling, levels |
| `generators/contour-map/contours.js` | Marching squares, segment linking, coordinate transform |
| `generators/contour-map/main.js` | Form reading, render to canvas, SVG build, exports, animation |
| `generators/contour-map/index.html` | Controls + canvas |
| `generators/contour-map/preview.js` | Compact standalone gallery-card sketch |
| `generators/contour-map/preview.css` | Card placeholder styling |
| `generators/manifest.js` | One new entry |

**Note on `preview.js`:** it does **not** import `field.js`/`contours.js`. The gallery
injects only `preview.js` and `preview.css` per card. Every existing generator's
preview is a simplified standalone reimplementation, and this one follows that
convention. (The spec's wording "reuses the same algorithm at reduced settings" is
corrected by Task 12.)

---

### Task 1: Test harness

**Files:**
- Create: `package.json`
- Create: `tests/contour-map/field.test.js`
- Create: `generators/contour-map/field.js`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "generative-art",
  "private": true,
  "description": "Dev-only tooling. The site itself has no build step and ships as static files.",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "vitest": "^4.1.6"
  }
}
```

- [ ] **Step 2: Install**

Run: `npm install`
Expected: creates `node_modules/` and `package-lock.json`. `node_modules/` is already in `.gitignore`.

- [ ] **Step 3: Write the failing test**

Create `tests/contour-map/field.test.js`:

```javascript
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
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `../../generators/contour-map/field.js`.

- [ ] **Step 5: Create `generators/contour-map/field.js`**

```javascript
// =============================================================================
// CONTOUR MAP - HEIGHT FIELD
// =============================================================================
//
// Pure geometry. No DOM, no globals from utils.js - every source of randomness
// arrives as an `rng` argument so this file can be unit tested under Node.

// Falloff weight for a bump, where u = 1 - distance/radius (1 at centre, 0 at rim).
function bumpWeight(u, falloff) {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    if (falloff === 'linear') return u;
    if (falloff === 'sharp') return u * u;
    return u * u * (3 - 2 * u); // smoothstep
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { bumpWeight };
}
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm test`
Expected: PASS, 5 tests.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tests generators/contour-map/field.js
git commit -m "Add test harness and contour map bump falloff"
```

---

### Task 2: Height clamping and control points

**Files:**
- Modify: `generators/contour-map/field.js`
- Modify: `tests/contour-map/field.test.js`

- [ ] **Step 1: Write the failing tests**

Append to `tests/contour-map/field.test.js`:

```javascript
import { clampHeight, createControlPoints } from '../../generators/contour-map/field.js';

// Deterministic stand-in for utils.js `random()`.
function makeRng(values) {
    let i = 0;
    return () => values[i++ % values.length];
}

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

    it('produces a count within the configured range', () => {
        const points = createControlPoints(config, makeRng([0.5]));
        expect(points).toHaveLength(4);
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

    it('is deterministic for the same rng sequence', () => {
        const a = createControlPoints(config, makeRng([0.3, 0.6, 0.9]));
        const b = createControlPoints(config, makeRng([0.3, 0.6, 0.9]));
        expect(a).toEqual(b);
    });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — `clampHeight is not a function`.

- [ ] **Step 3: Implement**

Add to `generators/contour-map/field.js`, above the export guard:

```javascript
// A bump's steepest gradient scales with |height| / radius. Cap the height so no
// bump exceeds maxSlope, leaving position and radius untouched.
function clampHeight(height, radius, maxSlope) {
    const limit = maxSlope * radius;
    const magnitude = Math.min(Math.abs(height), limit);
    return height < 0 ? -magnitude : magnitude;
}

function lerp(min, max, u) {
    return min + (max - min) * u;
}

function createControlPoints(config, rng) {
    const {
        width, height, minPoints, maxPoints,
        minHeight, maxHeight, minRadius, maxRadius,
        maxSlope, polarity,
    } = config;

    const span = Math.max(0, maxPoints - minPoints);
    const count = minPoints + Math.floor(rng() * (span + 1));
    const points = [];

    for (let i = 0; i < count; i++) {
        const radius = lerp(minRadius, maxRadius, rng());
        let baseHeight = lerp(minHeight, maxHeight, rng());
        if (polarity === 'both' && rng() < 0.5) baseHeight = -baseHeight;

        points.push({
            x: rng() * width,
            y: rng() * height,
            radius,
            baseHeight: clampHeight(baseHeight, radius, maxSlope),
            phase: rng() * Math.PI * 2,
            harmonic: 1 + Math.floor(rng() * 3), // integer => shared period => seamless loop
        });
    }

    return points;
}
```

Update the export guard to:

```javascript
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { bumpWeight, clampHeight, createControlPoints };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add tests generators/contour-map/field.js
git commit -m "Add contour map control point generation with slope clamping"
```

---

### Task 3: Field grid sampling

**Files:**
- Modify: `generators/contour-map/field.js`
- Modify: `tests/contour-map/field.test.js`

The grid is sampled one cell **beyond** the canvas on every side. Grid index `i`
maps to canvas x = `(i - 1) * cell`, so `i = 1` is x = 0.

- [ ] **Step 1: Write the failing tests**

Append to `tests/contour-map/field.test.js`:

```javascript
import { createFieldGrid, sampleField, fieldRange, applyMargin } from '../../generators/contour-map/field.js';

describe('createFieldGrid', () => {
    it('adds a one-cell margin ring on every side', () => {
        const grid = createFieldGrid(100, 100, 10);
        // 11 sample points across 100px at 10px spacing, plus 2 margin columns.
        expect(grid.cols).toBe(13);
        expect(grid.rows).toBe(13);
        expect(grid.values).toHaveLength(13 * 13);
    });

    it('places grid index 1 at canvas origin', () => {
        const grid = createFieldGrid(100, 100, 10);
        expect(grid.cell).toBe(10);
    });
});

describe('sampleField', () => {
    const options = { falloff: 'linear', animate: false };

    it('puts the maximum at the centre of a single bump', () => {
        const grid = createFieldGrid(100, 100, 10);
        const points = [{ x: 50, y: 50, radius: 40, baseHeight: 10, phase: 0, harmonic: 1 }];
        sampleField(grid, points, options);
        const at = (x, y) => grid.values[(y / 10 + 1) * grid.cols + (x / 10 + 1)];
        expect(at(50, 50)).toBeCloseTo(10);
        expect(at(50, 50)).toBeGreaterThan(at(70, 50));
    });

    it('contributes nothing beyond a bump radius', () => {
        const grid = createFieldGrid(100, 100, 10);
        const points = [{ x: 10, y: 10, radius: 20, baseHeight: 10, phase: 0, harmonic: 1 }];
        sampleField(grid, points, options);
        const at = (x, y) => grid.values[(y / 10 + 1) * grid.cols + (x / 10 + 1)];
        expect(at(90, 90)).toBe(0);
    });

    it('sums overlapping bumps', () => {
        const grid = createFieldGrid(100, 100, 10);
        const shared = { radius: 100, baseHeight: 10, phase: 0, harmonic: 1 };
        const one = createFieldGrid(100, 100, 10);
        sampleField(one, [{ ...shared, x: 50, y: 50 }], options);
        sampleField(grid, [{ ...shared, x: 50, y: 50 }, { ...shared, x: 50, y: 50 }], options);
        const idx = (50 / 10 + 1) * grid.cols + (50 / 10 + 1);
        expect(grid.values[idx]).toBeCloseTo(one.values[idx] * 2);
    });

    it('clears previous values on each call', () => {
        const grid = createFieldGrid(100, 100, 10);
        const p = [{ x: 50, y: 50, radius: 40, baseHeight: 10, phase: 0, harmonic: 1 }];
        sampleField(grid, p, options);
        sampleField(grid, p, options);
        const idx = (50 / 10 + 1) * grid.cols + (50 / 10 + 1);
        expect(grid.values[idx]).toBeCloseTo(10);
    });
});

describe('fieldRange', () => {
    it('ignores the margin ring', () => {
        const grid = createFieldGrid(100, 100, 10);
        grid.values.fill(5);
        grid.values[0] = -999; // margin corner
        expect(fieldRange(grid)).toEqual({ min: 5, max: 5 });
    });
});

describe('applyMargin', () => {
    it('writes the sentinel into every edge cell only', () => {
        const grid = createFieldGrid(100, 100, 10);
        grid.values.fill(5);
        applyMargin(grid, -100);
        expect(grid.values[0]).toBe(-100);
        expect(grid.values[grid.cols - 1]).toBe(-100);
        expect(grid.values[grid.values.length - 1]).toBe(-100);
        expect(grid.values[grid.cols + 1]).toBe(5); // interior untouched
    });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — `createFieldGrid is not a function`.

- [ ] **Step 3: Implement**

Add to `generators/contour-map/field.js`:

```javascript
// Height of a point at animation time t. Integer harmonics mean every point
// shares the loopSeconds period, so the whole animation loops seamlessly.
function heightAtTime(point, t, loopSeconds, amplitude) {
    const angle = (point.harmonic * 2 * Math.PI * t) / loopSeconds + point.phase;
    return point.baseHeight * (1 + amplitude * Math.sin(angle));
}

// Grid covers the canvas plus one cell of margin on each side. Index i sits at
// canvas x = (i - 1) * cell, so i = 1 is x = 0.
function createFieldGrid(width, height, cell) {
    const cols = Math.ceil(width / cell) + 3;
    const rows = Math.ceil(height / cell) + 3;
    return { cols, rows, cell, values: new Float32Array(cols * rows) };
}

// Accumulate every bump into only the cells its radius covers. This culling is
// what keeps animation affordable; the resulting field is identical to sampling
// every cell against every point.
function sampleField(grid, points, options) {
    const { cols, rows, cell, values } = grid;
    const { falloff, animate, t = 0, loopSeconds = 1, amplitude = 0 } = options;
    values.fill(0);

    for (const point of points) {
        const h = animate ? heightAtTime(point, t, loopSeconds, amplitude) : point.baseHeight;
        if (h === 0) continue;

        const i0 = Math.max(0, Math.floor((point.x - point.radius) / cell) + 1);
        const i1 = Math.min(cols - 1, Math.ceil((point.x + point.radius) / cell) + 1);
        const j0 = Math.max(0, Math.floor((point.y - point.radius) / cell) + 1);
        const j1 = Math.min(rows - 1, Math.ceil((point.y + point.radius) / cell) + 1);

        for (let j = j0; j <= j1; j++) {
            const y = (j - 1) * cell;
            const rowOffset = j * cols;
            for (let i = i0; i <= i1; i++) {
                const x = (i - 1) * cell;
                const dx = x - point.x;
                const dy = y - point.y;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d >= point.radius) continue;
                values[rowOffset + i] += h * bumpWeight(1 - d / point.radius, falloff);
            }
        }
    }
}

// Range over the interior only - the margin ring holds a sentinel, not terrain.
function fieldRange(grid) {
    const { cols, rows, values } = grid;
    let min = Infinity;
    let max = -Infinity;
    for (let j = 1; j < rows - 1; j++) {
        for (let i = 1; i < cols - 1; i++) {
            const v = values[j * cols + i];
            if (v < min) min = v;
            if (v > max) max = v;
        }
    }
    return { min, max };
}

// Force the outer ring below every threshold so contours close off-canvas.
function applyMargin(grid, marginValue) {
    const { cols, rows, values } = grid;
    for (let i = 0; i < cols; i++) {
        values[i] = marginValue;
        values[(rows - 1) * cols + i] = marginValue;
    }
    for (let j = 0; j < rows; j++) {
        values[j * cols] = marginValue;
        values[j * cols + cols - 1] = marginValue;
    }
}
```

Update the export guard:

```javascript
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        bumpWeight, clampHeight, createControlPoints, heightAtTime,
        createFieldGrid, sampleField, fieldRange, applyMargin,
    };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: PASS, all field tests green.

- [ ] **Step 5: Commit**

```bash
git add tests generators/contour-map/field.js
git commit -m "Add contour map field sampling with spatial culling"
```

---

### Task 4: Level thresholds

**Files:**
- Modify: `generators/contour-map/field.js`
- Modify: `tests/contour-map/field.test.js`

- [ ] **Step 1: Write the failing test**

Append to `tests/contour-map/field.test.js`:

```javascript
import { computeLevels } from '../../generators/contour-map/field.js';

describe('computeLevels', () => {
    it('returns one fewer threshold than bands', () => {
        expect(computeLevels(0, 100, 4)).toHaveLength(3);
    });

    it('spaces thresholds evenly across the range', () => {
        expect(computeLevels(0, 100, 4)).toEqual([25, 50, 75]);
    });

    it('handles a negative range', () => {
        expect(computeLevels(-100, 100, 2)).toEqual([0]);
    });

    it('returns no thresholds for a single band', () => {
        expect(computeLevels(0, 100, 1)).toEqual([]);
    });

    it('returns no thresholds for a flat field', () => {
        expect(computeLevels(5, 5, 4)).toEqual([]);
    });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — `computeLevels is not a function`.

- [ ] **Step 3: Implement**

Add to `generators/contour-map/field.js`:

```javascript
// levelCount bands need levelCount-1 interior thresholds. A flat field has no
// contours at all, so return none rather than a stack of coincident lines.
function computeLevels(min, max, levelCount) {
    if (!(max > min) || levelCount < 2) return [];
    const levels = [];
    for (let k = 1; k < levelCount; k++) {
        levels.push(min + ((max - min) * k) / levelCount);
    }
    return levels;
}
```

Add `computeLevels` to the export guard.

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests generators/contour-map/field.js
git commit -m "Add contour map level threshold computation"
```

---

### Task 5: Marching squares

**Files:**
- Create: `generators/contour-map/contours.js`
- Create: `tests/contour-map/contours.test.js`

Corner bit values for cell `(i, j)`: `tl=8, tr=4, br=2, bl=1`, set when the corner
is `>=` the threshold. Segments are emitted so the interior (above threshold) is
always on the **left** of travel, giving consistent winding.

- [ ] **Step 1: Write the failing tests**

Create `tests/contour-map/contours.test.js`:

```javascript
import { describe, it, expect } from 'vitest';
import { marchingSquares } from '../../generators/contour-map/contours.js';

// 2x2 grid = exactly one cell. Corner order in `values` is row-major:
// [tl, tr, bl, br]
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
        // Crossings sit halfway along the top and left edges.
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
        // tl=1, tr=0 with threshold 0.75 puts the crossing a quarter along the top.
        const segments = marchingSquares(oneCell(1, 0, 0, 0), 0.75);
        expect(segments[0].x2).toBeCloseTo(0.25);
    });

    it('emits two segments for an ambiguous saddle', () => {
        // tr and bl above, tl and br below.
        expect(marchingSquares(oneCell(0, 1, 1, 0), 0.5)).toHaveLength(2);
    });

    it('resolves the saddle using the centre average', () => {
        // Centre average is 0.5+ so the high corners connect through the middle.
        const connected = marchingSquares(oneCell(0, 1, 1, 0.9), 0.5);
        const separated = marchingSquares(oneCell(0, 1, 1, 0), 0.5);
        expect(connected).toHaveLength(2);
        expect(separated).toHaveLength(2);
        // The two resolutions must differ, otherwise the centre test is ignored.
        expect(connected[0]).not.toEqual(separated[0]);
    });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — cannot resolve `contours.js`.

- [ ] **Step 3: Implement**

Create `generators/contour-map/contours.js`:

```javascript
// =============================================================================
// CONTOUR MAP - CONTOUR EXTRACTION
// =============================================================================
//
// Marching squares over a scalar grid, then segment linking into closed loops.
// Pure geometry, unit tested under Node. Coordinates are in GRID units; callers
// convert to canvas pixels with gridLoopsToCanvas().

// Edge identifiers.
const TOP = 0;
const RIGHT = 1;
const BOTTOM = 2;
const LEFT = 3;

// Segment tables, indexed by the 4-bit corner mask (tl=8, tr=4, br=2, bl=1).
// Each entry lists [from, to] edge pairs, oriented so the above-threshold side
// is on the left of travel. Cases 5 and 10 are ambiguous and handled separately.
const CASES = {
    1: [[BOTTOM, LEFT]],
    2: [[RIGHT, BOTTOM]],
    3: [[RIGHT, LEFT]],
    4: [[TOP, RIGHT]],
    6: [[TOP, BOTTOM]],
    7: [[TOP, LEFT]],
    8: [[LEFT, TOP]],
    9: [[BOTTOM, TOP]],
    11: [[RIGHT, TOP]],
    12: [[LEFT, RIGHT]],
    13: [[BOTTOM, RIGHT]],
    14: [[LEFT, BOTTOM]],
};

// Where the contour crosses a given edge, by linear interpolation.
function edgePoint(edge, i, j, tl, tr, br, bl, threshold) {
    const cross = (a, b) => (threshold - a) / (b - a);
    if (edge === TOP) return { x: i + cross(tl, tr), y: j };
    if (edge === RIGHT) return { x: i + 1, y: j + cross(tr, br) };
    if (edge === BOTTOM) return { x: i + cross(bl, br), y: j + 1 };
    return { x: i, y: j + cross(tl, bl) }; // LEFT
}

function marchingSquares(grid, threshold) {
    const { cols, rows, values } = grid;
    const segments = [];

    for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
            const tl = values[j * cols + i];
            const tr = values[j * cols + i + 1];
            const bl = values[(j + 1) * cols + i];
            const br = values[(j + 1) * cols + i + 1];

            const mask =
                (tl >= threshold ? 8 : 0) |
                (tr >= threshold ? 4 : 0) |
                (br >= threshold ? 2 : 0) |
                (bl >= threshold ? 1 : 0);

            if (mask === 0 || mask === 15) continue;

            let pairs;
            if (mask === 5 || mask === 10) {
                // Ambiguous saddle: the centre average decides which pair of
                // corners the contour separates.
                const centreAbove = (tl + tr + br + bl) / 4 >= threshold;
                if (mask === 5) {
                    pairs = centreAbove
                        ? [[TOP, LEFT], [BOTTOM, RIGHT]]
                        : [[TOP, RIGHT], [BOTTOM, LEFT]];
                } else {
                    pairs = centreAbove
                        ? [[RIGHT, TOP], [LEFT, BOTTOM]]
                        : [[LEFT, TOP], [RIGHT, BOTTOM]];
                }
            } else {
                pairs = CASES[mask];
            }

            for (const [from, to] of pairs) {
                const a = edgePoint(from, i, j, tl, tr, br, bl, threshold);
                const b = edgePoint(to, i, j, tl, tr, br, bl, threshold);
                segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
            }
        }
    }

    return segments;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { marchingSquares };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tests/contour-map/contours.test.js generators/contour-map/contours.js
git commit -m "Add marching squares contour extraction"
```

---

### Task 6: Segment linking into closed loops

**Files:**
- Modify: `generators/contour-map/contours.js`
- Modify: `tests/contour-map/contours.test.js`

This is the highest-risk part of the generator: if endpoints that should coincide
fail to match, fills develop gaps.

- [ ] **Step 1: Write the failing tests**

Append to `tests/contour-map/contours.test.js`:

```javascript
import { linkSegments, traceContours, gridLoopsToCanvas } from '../../generators/contour-map/contours.js';
import { createFieldGrid, sampleField, applyMargin } from '../../generators/contour-map/field.js';

describe('linkSegments', () => {
    it('links a square into one closed loop', () => {
        const segments = [
            { x1: 0, y1: 0, x2: 1, y2: 0 },
            { x1: 1, y1: 0, x2: 1, y2: 1 },
            { x1: 1, y1: 1, x2: 0, y2: 1 },
            { x1: 0, y1: 1, x2: 0, y2: 0 },
        ];
        const loops = linkSegments(segments);
        expect(loops).toHaveLength(1);
        expect(loops[0]).toHaveLength(4);
    });

    it('keeps two disjoint squares separate', () => {
        const square = (ox) => [
            { x1: ox, y1: 0, x2: ox + 1, y2: 0 },
            { x1: ox + 1, y1: 0, x2: ox + 1, y2: 1 },
            { x1: ox + 1, y1: 1, x2: ox, y2: 1 },
            { x1: ox, y1: 1, x2: ox, y2: 0 },
        ];
        expect(linkSegments([...square(0), ...square(10)])).toHaveLength(2);
    });

    it('tolerates tiny floating point drift between endpoints', () => {
        const segments = [
            { x1: 0, y1: 0, x2: 1, y2: 0 },
            { x1: 1 + 1e-12, y1: 0, x2: 1, y2: 1 },
            { x1: 1, y1: 1, x2: 0, y2: 1 },
            { x1: 0, y1: 1, x2: 0, y2: 0 },
        ];
        expect(linkSegments(segments)).toHaveLength(1);
    });

    it('discards degenerate runs of fewer than three points', () => {
        expect(linkSegments([{ x1: 0, y1: 0, x2: 1, y2: 1 }])).toHaveLength(0);
    });

    it('returns nothing for no segments', () => {
        expect(linkSegments([])).toHaveLength(0);
    });
});

describe('traceContours', () => {
    it('closes every loop for a single centred peak', () => {
        const grid = createFieldGrid(200, 200, 10);
        sampleField(grid, [{ x: 100, y: 100, radius: 80, baseHeight: 100, phase: 0, harmonic: 1 }], {
            falloff: 'smooth', animate: false,
        });
        applyMargin(grid, -1000);
        const loops = traceContours(grid, 50);
        expect(loops.length).toBeGreaterThan(0);
        // A closed loop encircles the peak, so it must span more than one cell.
        expect(loops[0].length).toBeGreaterThan(4);
    });
});

describe('gridLoopsToCanvas', () => {
    it('shifts grid index 1 to canvas origin', () => {
        const loops = [[{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }]];
        const out = gridLoopsToCanvas(loops, 10);
        expect(out[0][0]).toEqual({ x: 0, y: 0 });
        expect(out[0][1]).toEqual({ x: 10, y: 0 });
    });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — `linkSegments is not a function`.

- [ ] **Step 3: Implement**

Add to `generators/contour-map/contours.js`:

```javascript
// Endpoints of adjacent cells are computed from the same pair of corner values,
// so they usually match bitwise. Quantising anyway costs nothing and protects
// against drift - a mismatch here shows up as a gap in a filled band.
const LINK_EPSILON = 1e-9;

function key(x, y) {
    return `${Math.round(x / LINK_EPSILON)},${Math.round(y / LINK_EPSILON)}`;
}

// Join segments end-to-start into closed loops.
function linkSegments(segments) {
    const starts = new Map();
    segments.forEach((segment, index) => {
        const k = key(segment.x1, segment.y1);
        if (!starts.has(k)) starts.set(k, []);
        starts.get(k).push(index);
    });

    const used = new Array(segments.length).fill(false);
    const loops = [];

    for (let start = 0; start < segments.length; start++) {
        if (used[start]) continue;

        const loop = [];
        let index = start;

        while (index !== undefined && !used[index]) {
            used[index] = true;
            const segment = segments[index];
            loop.push({ x: segment.x1, y: segment.y1 });

            const candidates = starts.get(key(segment.x2, segment.y2)) || [];
            index = candidates.find((candidate) => !used[candidate]);
        }

        if (loop.length >= 3) loops.push(loop);
    }

    return loops;
}

function traceContours(grid, threshold) {
    return linkSegments(marchingSquares(grid, threshold));
}

// Grid index 1 sits at canvas 0, so subtract the margin cell before scaling.
function gridLoopsToCanvas(loops, cell) {
    return loops.map((loop) => loop.map(({ x, y }) => ({ x: (x - 1) * cell, y: (y - 1) * cell })));
}
```

Update the export guard:

```javascript
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { marchingSquares, linkSegments, traceContours, gridLoopsToCanvas };
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: PASS, all contour tests green.

- [ ] **Step 5: Commit**

```bash
git add tests/contour-map/contours.test.js generators/contour-map/contours.js
git commit -m "Add contour segment linking into closed loops"
```

---

### Task 7: Generator page markup

**Files:**
- Create: `generators/contour-map/index.html`

Copy `generators/joy-division/index.html` and adapt. It already carries the
correct `../../` paths, theme toggle, colour inputs, and Coolors modal.

- [ ] **Step 1: Create the page**

Copy the structure of `generators/joy-division/index.html`, changing:

- `<title>` to `Contour Map Generator`
- heading to `Contour Map Generator`, subtitle to
  `Trace topographic contours across a landscape of drifting peaks`
- the generator-specific control group to the fields below
- the script tags at the end of `<body>` to:

```html
<script src="../../assets/js/utils.js"></script>
<script src="field.js"></script>
<script src="contours.js"></script>
<script src="main.js"></script>
<script src="https://cdn.counter.dev/script.js" data-id="af667829-e0c0-4f79-a071-b16af6abfd49" data-utcoffset="-5"></script>
```

Controls to include, using the same markup pattern as the existing generators
(`<label>` + `<input>`/`<select>` + `<small>` hint):

| Id | Element | Default |
|---|---|---|
| `minPoints` | `input[type=number]` | 6 |
| `maxPoints` | `input[type=number]` | 14 |
| `minHeight` | `input[type=number]` | 40 |
| `maxHeight` | `input[type=number]` | 100 |
| `minRadius` | `input[type=number]` | 200 |
| `maxRadius` | `input[type=number]` | 600 |
| `falloff` | `select` | `smooth` (`smooth`/`linear`/`sharp`) |
| `maxSlope` | `input[type=number]` step 0.1 | 0.5 |
| `polarity` | `select` | `peaks` (`peaks`/`both`) |
| `levelCount` | `input[type=number]` | 14 |
| `lineWeight` | `input[type=number]` | 2 |
| `lineColorMode` | `select` | `single` (`none`/`single`/`palette`) |
| `bandFillMode` | `select` | `solid` (`none`/`solid`/`gradient`/`random`) |
| `fieldResolution` | `input[type=number]` | 4 |
| `animationMode` | `select` | `none` (`none`/`breathe`) |
| `animationAmplitude` | `input[type=number]` step 0.1 | 0.5 |
| `loopSeconds` | `input[type=number]` | 6 |
| `exportDuration` | `input[type=number]` | 6 |

Required buttons (ids must match, `utils.js` binds them):
`generateButton`, `downloadPngButton`, `downloadSvgButton`, `downloadGifButton`,
`recordWebmButton`, `toggleButton`, `shareButton`, plus `#shareFeedback`,
`#colorInputs`, `#coolorsModal`, and `<canvas id="canvas">`.

- [ ] **Step 2: Verify it loads**

```bash
npx --yes http-server . -p 8877 -c-1 &
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:8877/generators/contour-map/
```
Expected: `200`

- [ ] **Step 3: Commit**

```bash
git add generators/contour-map/index.html
git commit -m "Add contour map generator page markup"
```

---

### Task 8: Static render

**Files:**
- Create: `generators/contour-map/main.js`

- [ ] **Step 1: Write `main.js`**

```javascript
let currentSeed = null;
let controlPoints = [];
let levelRange = { min: 0, max: 1 };
let bandColors = [];
let animationHandle = null;
let animationStart = 0;
let animating = false;

const FORM_INPUT_IDS = [
    'displayWidth', 'displayHeight',
    'minPoints', 'maxPoints', 'minHeight', 'maxHeight',
    'minRadius', 'maxRadius', 'falloff', 'maxSlope', 'polarity',
    'levelCount', 'lineWeight', 'lineColorMode', 'bandFillMode',
    'fieldResolution', 'animationMode', 'animationAmplitude',
    'loopSeconds', 'exportDuration',
];

function readSettings() {
    const num = (id) => parseFloat(document.getElementById(id).value);
    const str = (id) => document.getElementById(id).value;
    return {
        width: num('displayWidth'), height: num('displayHeight'),
        minPoints: num('minPoints'), maxPoints: num('maxPoints'),
        minHeight: num('minHeight'), maxHeight: num('maxHeight'),
        minRadius: num('minRadius'), maxRadius: num('maxRadius'),
        falloff: str('falloff'), maxSlope: num('maxSlope'), polarity: str('polarity'),
        levelCount: Math.max(1, Math.round(num('levelCount'))),
        lineWeight: num('lineWeight'), lineColorMode: str('lineColorMode'),
        bandFillMode: str('bandFillMode'),
        fieldResolution: Math.max(1, Math.round(num('fieldResolution'))),
        animationMode: str('animationMode'),
        animationAmplitude: num('animationAmplitude'),
        loopSeconds: Math.max(0.1, num('loopSeconds')),
    };
}

// Build the field for a given time and return closed loops in canvas pixels,
// one entry per threshold. Both renderers consume exactly this.
function buildContours(settings, t) {
    const grid = createFieldGrid(settings.width, settings.height, settings.fieldResolution);
    sampleField(grid, controlPoints, {
        falloff: settings.falloff,
        animate: settings.animationMode !== 'none',
        t,
        loopSeconds: settings.loopSeconds,
        amplitude: settings.animationAmplitude,
    });

    const span = levelRange.max - levelRange.min;
    applyMargin(grid, levelRange.min - Math.abs(span) - 1);

    const levels = computeLevels(levelRange.min, levelRange.max, settings.levelCount);
    return levels.map((threshold) =>
        gridLoopsToCanvas(traceContours(grid, threshold), settings.fieldResolution)
    );
}

function bandColorAt(index, palette) {
    return bandColors.length ? bandColors[index % bandColors.length] : palette[index % palette.length];
}

function loopsToPath2D(loops) {
    const path = new Path2D();
    for (const loop of loops) {
        if (!loop.length) continue;
        path.moveTo(loop[0].x, loop[0].y);
        for (let i = 1; i < loop.length; i++) path.lineTo(loop[i].x, loop[i].y);
        path.closePath();
    }
    return path;
}

function renderCanvas(ctx, settings, palette, contoursByLevel) {
    const { width, height, bandFillMode, lineColorMode } = settings;
    ctx.clearRect(0, 0, width, height);

    if (bandFillMode !== 'none') {
        // Band 0 underlies everything; each higher level paints over it, so
        // nesting and islands resolve by paint order alone.
        ctx.fillStyle = bandFillFor(ctx, 0, settings, palette);
        ctx.fillRect(0, 0, width, height);

        contoursByLevel.forEach((loops, index) => {
            ctx.fillStyle = bandFillFor(ctx, index + 1, settings, palette);
            // Even-odd keeps basins inside peaks correctly hollow.
            ctx.fill(loopsToPath2D(loops), 'evenodd');
        });
    }

    if (lineColorMode !== 'none') {
        ctx.lineWidth = settings.lineWeight;
        ctx.lineJoin = 'round';
        contoursByLevel.forEach((loops, index) => {
            ctx.strokeStyle = lineColorMode === 'palette'
                ? palette[index % palette.length]
                : palette[0];
            ctx.stroke(loopsToPath2D(loops));
        });
    }
}

function bandFillFor(ctx, index, settings, palette) {
    const color = bandColorAt(index, palette);
    if (settings.bandFillMode !== 'gradient') return color;
    const next = bandColorAt(index + 1, palette);
    const gradient = ctx.createLinearGradient(0, 0, 0, settings.height);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, next);
    return gradient;
}

function generateArt(seed = null) {
    stopAnimation();
    currentSeed = seed !== null ? seed : generateSeed();
    seedRng(currentSeed);

    const settings = readSettings();
    const palette = getColorScheme();

    controlPoints = createControlPoints(settings, random);

    // Range and band colours are fixed at generate time. Recomputing either per
    // frame would make the contours pump and `random` fills strobe.
    const probe = createFieldGrid(settings.width, settings.height, settings.fieldResolution);
    sampleField(probe, controlPoints, { falloff: settings.falloff, animate: false });
    levelRange = fieldRange(probe);

    bandColors = [];
    for (let i = 0; i <= settings.levelCount; i++) {
        bandColors.push(settings.bandFillMode === 'random'
            ? palette[randint(0, palette.length - 1)]
            : palette[i % palette.length]);
    }

    const canvas = document.getElementById('canvas');
    canvas.width = settings.width;
    canvas.height = settings.height;

    renderCanvas(canvas.getContext('2d'), settings, palette, buildContours(settings, 0));
    setFaviconFromCanvas(canvas);

    if (settings.animationMode !== 'none') startAnimation();
}
```

- [ ] **Step 2: Verify in a browser**

```bash
npx --yes http-server . -p 8877 -c-1 &
```
Open `http://127.0.0.1:8877/generators/contour-map/`.
Expected: contour map renders, zero console errors, Generate produces a new map.

- [ ] **Step 3: Commit**

```bash
git add generators/contour-map/main.js
git commit -m "Add contour map field pipeline and canvas rendering"
```

---

### Task 9: SVG export

**Files:**
- Modify: `generators/contour-map/main.js`

- [ ] **Step 1: Add SVG building**

```javascript
function loopsToPathData(loops) {
    return loops
        .map((loop) => {
            if (!loop.length) return '';
            const head = `M ${loop[0].x.toFixed(2)} ${loop[0].y.toFixed(2)}`;
            const rest = loop.slice(1)
                .map((p) => `L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
                .join(' ');
            return `${head} ${rest} Z`;
        })
        .filter(Boolean)
        .join(' ');
}

// Built from the same loop arrays as the canvas, in the same order, with the
// same fill rule - that shared origin is what keeps SVG and canvas identical.
function buildSvg(settings, palette, contoursByLevel) {
    const { width, height, bandFillMode, lineColorMode } = settings;
    const defs = [];
    const body = [];

    const fillRef = (index) => {
        const color = bandColorAt(index, palette);
        if (bandFillMode !== 'gradient') return color;
        const id = `bandGradient${index}`;
        defs.push(
            `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="${height}" gradientUnits="userSpaceOnUse">` +
            `<stop offset="0" stop-color="${color}"/>` +
            `<stop offset="1" stop-color="${bandColorAt(index + 1, palette)}"/>` +
            `</linearGradient>`
        );
        return `url(#${id})`;
    };

    if (bandFillMode !== 'none') {
        body.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${fillRef(0)}"/>`);
        contoursByLevel.forEach((loops, index) => {
            const d = loopsToPathData(loops);
            if (d) body.push(`<path d="${d}" fill="${fillRef(index + 1)}" fill-rule="evenodd"/>`);
        });
    }

    if (lineColorMode !== 'none') {
        contoursByLevel.forEach((loops, index) => {
            const d = loopsToPathData(loops);
            if (!d) return;
            const stroke = lineColorMode === 'palette'
                ? palette[index % palette.length]
                : palette[0];
            body.push(
                `<path d="${d}" fill="none" stroke="${stroke}" ` +
                `stroke-width="${settings.lineWeight}" stroke-linejoin="round"/>`
            );
        });
    }

    return `<?xml version="1.0" encoding="utf-8" ?>\n` +
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
        `viewBox="0 0 ${width} ${height}">\n` +
        (defs.length ? `<defs>${defs.join('')}</defs>\n` : '') +
        `${body.join('\n')}\n</svg>`;
}

function downloadArt() {
    downloadCanvasAsPng(document.getElementById('canvas'), 'contour-map-art.png');
}

function downloadSVG() {
    const settings = readSettings();
    const palette = getColorScheme();
    downloadSvgContent(buildSvg(settings, palette, buildContours(settings, 0)), 'contour-map-art.svg');
}

function handleShare() {
    shareArt(FORM_INPUT_IDS, currentSeed);
}
```

- [ ] **Step 2: Verify parity**

Generate, then download both PNG and SVG. Open the SVG in a browser beside the
canvas. Expected: identical band boundaries and line positions. Repeat with
`bandFillMode = gradient` and with `polarity = both` (which exercises even-odd
holes).

- [ ] **Step 3: Commit**

```bash
git add generators/contour-map/main.js
git commit -m "Add contour map SVG export matching the canvas"
```

---

### Task 10: Animation and exports

**Files:**
- Modify: `generators/contour-map/main.js`

- [ ] **Step 1: Add the animation loop and bindings**

```javascript
function drawFrame(t) {
    const settings = readSettings();
    const palette = getColorScheme();
    const canvas = document.getElementById('canvas');
    renderCanvas(canvas.getContext('2d'), settings, palette, buildContours(settings, t));
}

function startAnimation() {
    if (animating) return;
    animating = true;
    animationStart = performance.now();

    const step = (now) => {
        if (!animating) return;
        drawFrame((now - animationStart) / 1000);
        animationHandle = requestAnimationFrame(step);
    };

    animationHandle = requestAnimationFrame(step);
    const button = document.getElementById('toggleButton');
    if (button) button.textContent = 'Pause';
}

function stopAnimation() {
    animating = false;
    if (animationHandle) cancelAnimationFrame(animationHandle);
    animationHandle = null;
    const button = document.getElementById('toggleButton');
    if (button) button.textContent = 'Play';
}

function toggleAnimation() {
    if (animating) stopAnimation();
    else startAnimation();
}

function downloadGif() {
    const settings = readSettings();
    exportGif({
        canvas: document.getElementById('canvas'),
        filename: 'contour-map-art.gif',
        fps: 20,
        buttonId: 'downloadGifButton',
        durationMs: getExportDurationMs(settings.loopSeconds * 1000, 15000),
    });
}

function downloadWebm() {
    const settings = readSettings();
    recordWebm({
        canvas: document.getElementById('canvas'),
        filename: 'contour-map-art.webm',
        fps: 30,
        durationMs: getExportDurationMs(settings.loopSeconds * 1000, 15000),
        buttonId: 'recordWebmButton',
    });
}

function bindControls() {
    document.getElementById('generateButton').addEventListener('click', () => generateArt());
    document.getElementById('downloadPngButton').addEventListener('click', downloadArt);
    document.getElementById('downloadSvgButton').addEventListener('click', downloadSVG);
    document.getElementById('downloadGifButton').addEventListener('click', downloadGif);
    document.getElementById('recordWebmButton').addEventListener('click', downloadWebm);
    document.getElementById('toggleButton').addEventListener('click', toggleAnimation);
    document.getElementById('shareButton').addEventListener('click', handleShare);
}

window.addEventListener('load', () => {
    initGenerator({
        formInputIds: FORM_INPUT_IDS,
        generateFn: generateArt,
        downloadFns: { png: downloadArt, svg: downloadSVG, gif: downloadGif, webm: downloadWebm },
        extraBindings: bindControls,
    });
});
```

- [ ] **Step 2: Verify the loop**

Set `animationMode = breathe`, generate, and confirm terrain breathes smoothly.
Export a GIF and confirm it loops without a visible jump.

- [ ] **Step 3: Commit**

```bash
git add generators/contour-map/main.js
git commit -m "Add contour map animation and GIF/WebM export"
```

---

### Task 11: Gallery card

**Files:**
- Create: `generators/contour-map/preview.css`
- Create: `generators/contour-map/preview.js`
- Modify: `generators/manifest.js`

- [ ] **Step 1: Create `preview.css`**

```css
/* Placeholder styling shown behind the preview canvas while it paints. */
[data-preview="contour-map"] {
    background: linear-gradient(160deg, #0b1020 0%, #12233b 60%, #1e3a5f 100%);
}
```

- [ ] **Step 2: Create `preview.js`**

Standalone and compact - the gallery injects only this file, so it cannot call
into `field.js` or `contours.js`. Every other generator's preview works the same
way.

```javascript
// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('contour-map', {
    preview(ctx, width, height) {
        const palette = ['#0b1020', '#14324f', '#1d5b7a', '#2a8f9e', '#7fd4c1', '#e8f6ef'];
        const points = [];
        for (let i = 0; i < 5; i++) {
            points.push({
                x: random() * width,
                y: random() * height,
                r: (0.35 + random() * 0.4) * width,
                h: 40 + random() * 60,
            });
        }

        const cell = 6;
        const cols = Math.ceil(width / cell) + 1;
        const rows = Math.ceil(height / cell) + 1;
        const field = new Float32Array(cols * rows);
        let max = 0;

        for (let j = 0; j < rows; j++) {
            for (let i = 0; i < cols; i++) {
                let sum = 0;
                for (const p of points) {
                    const dx = i * cell - p.x;
                    const dy = j * cell - p.y;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d >= p.r) continue;
                    const u = 1 - d / p.r;
                    sum += p.h * u * u * (3 - 2 * u);
                }
                field[j * cols + i] = sum;
                if (sum > max) max = sum;
            }
        }

        const levels = 9;
        ctx.fillStyle = palette[0];
        ctx.fillRect(0, 0, width, height);

        // Cheap banding: fill each cell by its quantised level, then outline.
        for (let j = 0; j < rows - 1; j++) {
            for (let i = 0; i < cols - 1; i++) {
                const band = Math.floor((field[j * cols + i] / (max || 1)) * levels);
                ctx.fillStyle = palette[Math.min(palette.length - 1, band)];
                ctx.fillRect(i * cell, j * cell, cell + 1, cell + 1);
            }
        }

        ctx.strokeStyle = 'rgba(232, 246, 239, 0.55)';
        ctx.lineWidth = 1;
        for (let k = 1; k < levels; k++) {
            const threshold = (max / levels) * k;
            ctx.beginPath();
            for (let j = 0; j < rows - 1; j++) {
                for (let i = 0; i < cols - 1; i++) {
                    const a = field[j * cols + i];
                    const b = field[j * cols + i + 1];
                    const c = field[(j + 1) * cols + i];
                    if ((a >= threshold) !== (b >= threshold)) {
                        ctx.moveTo(i * cell + cell / 2, j * cell);
                        ctx.lineTo(i * cell + cell / 2, j * cell + cell);
                    }
                    if ((a >= threshold) !== (c >= threshold)) {
                        ctx.moveTo(i * cell, j * cell + cell / 2);
                        ctx.lineTo(i * cell + cell, j * cell + cell / 2);
                    }
                }
            }
            ctx.stroke();
        }
    },
});
```

- [ ] **Step 3: Register in the manifest**

Add to the end of the `GENERATORS` array in `generators/manifest.js`:

```javascript
    {
        id: 'contour-map',
        title: 'Contour Map',
        description: 'Trace topographic contours across a landscape of drifting peaks',
    },
```

- [ ] **Step 4: Verify the card**

Open `http://127.0.0.1:8877/`, scroll to the bottom.
Expected: 12 cards, the new one paints a contour sketch, links to
`generators/contour-map/`, zero console errors.

- [ ] **Step 5: Commit**

```bash
git add generators/contour-map/preview.js generators/contour-map/preview.css generators/manifest.js
git commit -m "Add contour map gallery card"
```

---

### Task 12: Documentation

**Files:**
- Modify: `AGENTS.md`
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-07-24-contour-map-generator-design.md`

- [ ] **Step 1: Document the test harness in `AGENTS.md`**

Add after the "Project Structure" tree:

```markdown
### Tests

Pure geometry modules are unit tested under Node with Vitest:

```
npm install
npm test
```

Tests live in `tests/<generator-id>/`. Only dependency-free logic is tested this
way; rendering is verified in a browser. A tested module keeps working in the
browser by ending with an export guard:

```javascript
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { /* ... */ };
}
```

`module` is undefined in a browser, so the guard is skipped and the functions
stay global. This keeps the no-build-step and `file://` guarantees intact.
```

Also add to the Conventions list:

```markdown
- **Testable geometry**: Pure functions take an `rng` argument rather than calling
  the global `random()`, so they can be tested without `utils.js`
```

- [ ] **Step 2: Correct the spec's preview note**

In the spec's "Gallery preview" section, replace the claim that the preview
"reuses the same algorithm at reduced settings" with:

```markdown
`preview.js` is a compact standalone sketch. The gallery injects only
`preview.js` and `preview.css` per card, so it cannot call into `field.js` or
`contours.js` - every existing generator's preview is a simplified
reimplementation and this one follows suit.
```

- [ ] **Step 3: Note the test tooling in `README.md`**

Add under "Layout":

```markdown
Pure geometry modules have unit tests: `npm install && npm test`. The site itself
still has no build step and ships as static files.
```

- [ ] **Step 4: Commit**

```bash
git add AGENTS.md README.md docs/superpowers/specs
git commit -m "Document the test harness and correct the preview note"
```

---

### Task 13: Full verification

**Files:** none modified unless a defect is found.

- [ ] **Step 1: Unit tests**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 2: Serve and sweep**

```bash
npx --yes http-server . -p 8877 -c-1 &
for p in "" "generators/contour-map/" "generators/contour-map/field.js" \
         "generators/contour-map/contours.js" "generators/contour-map/main.js" \
         "generators/contour-map/preview.js" "generators/contour-map/preview.css"; do
  printf "%-45s %s\n" "/$p" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8877/$p")"
done
```
Expected: every path returns `200`.

- [ ] **Step 3: Browser checks**

On `http://127.0.0.1:8877/generators/contour-map/`, confirm:

- Zero console errors on load.
- Generate produces a new map each time; the same seed reproduces the same map.
- All four `bandFillMode` values render: `none`, `solid`, `gradient`, `random`.
- All three `lineColorMode` values render: `none`, `single`, `palette`.
- `polarity = both` produces visible basins, and SVG holes stay hollow.
- `fieldResolution` at 1 and at 16 both render without gaps in the fills.
- Share copies a URL; pasting it restores every control and the same artwork.
- PNG, SVG, GIF, and WebM all download; the GIF loops without a jump.
- `?autodownload=png` triggers a download.

- [ ] **Step 4: Gallery check**

On `http://127.0.0.1:8877/`, confirm 12 cards, the new card paints, zero console
errors, and the other 11 cards still render.

- [ ] **Step 5: Clean up and commit any fixes**

```bash
rm -rf .playwright-mcp
git status --short
```
Expected: clean, or only intentional fixes to commit.

---

## Self-review notes

Checked against the spec:

| Spec section | Task |
|---|---|
| File layout | 7, 8, 11 |
| Control points | 2 |
| Height field, falloff, max slope, culling | 1, 2, 3 |
| Levels, fixed range | 4, 8 |
| Marching squares, saddles | 5 |
| Edge closure via margin ring | 3 (`applyMargin`), 8 |
| Path linking | 6 |
| Band paint order, even-odd | 8 |
| Band fill modes, fixed band colours | 8 |
| Line colour modes | 8 |
| SVG parity | 9 |
| Animation, seamless loop | 3 (`heightAtTime`), 10 |
| Controls | 7 |
| Exports | 9, 10 |
| Gallery preview | 11 |
| Performance | 3 |
| Verification | 13 |

Deviation from the spec, corrected in Task 12: the preview is a standalone
sketch rather than a reduced-settings reuse of the real pipeline, because the
gallery injects only `preview.js` per card.

Outstanding item for the vendored deploy, carried from the spec: `docs` is not in
`VENDORED_SCAFFOLDING` in the Astro site's `astro.config.mjs`, so `docs/` would
be published once the submodule pointer is bumped. Not addressed by this plan -
it is a change in the other repo.
