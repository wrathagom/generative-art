// =============================================================================
// CONTOUR MAP - HEIGHT FIELD
// =============================================================================
//
// Pure geometry. No DOM, no globals from utils.js - every source of randomness
// arrives as an `rng` argument so this file can be unit tested under Node.

// Falloff weight for a bump, where u = 1 - distance/radius (1 at centre, 0 at rim).
// Accepts falloff 'linear' or 'sharp'; any other value (including the default
// 'smooth') uses the smoothstep curve.
function bumpWeight(u, falloff) {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    if (falloff === 'linear') return u;
    if (falloff === 'sharp') return u * u;
    return u * u * (3 - 2 * u); // smoothstep
}

// A bump's steepest gradient scales with |height| / radius. Cap the height to keep
// terrain roughly within maxSlope, leaving position and radius untouched. This is a
// tuning control, not an exact bound: the falloff curve scales the true peak gradient
// (smoothstep by 1.5x, sharp by 2x).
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

        // Clamp to the interior [1, cols-2] / [1, rows-2] - the margin ring is
        // written only by applyMargin, never by sampling.
        const i0 = Math.max(1, Math.floor((point.x - point.radius) / cell) + 1);
        const i1 = Math.min(cols - 2, Math.ceil((point.x + point.radius) / cell) + 1);
        const j0 = Math.max(1, Math.floor((point.y - point.radius) / cell) + 1);
        const j1 = Math.min(rows - 2, Math.ceil((point.y + point.radius) / cell) + 1);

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

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        bumpWeight, clampHeight, createControlPoints, heightAtTime,
        createFieldGrid, sampleField, fieldRange, applyMargin, computeLevels,
    };
}
