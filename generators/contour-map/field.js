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

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { bumpWeight };
}
