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

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { bumpWeight, clampHeight, createControlPoints };
}
