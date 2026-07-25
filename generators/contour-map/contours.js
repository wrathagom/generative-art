// =============================================================================
// CONTOUR MAP - CONTOUR EXTRACTION
// =============================================================================
//
// Marching squares over a scalar grid. Pure geometry, unit tested under Node.
// Coordinates are in GRID units; Task 6 adds the conversion to canvas pixels.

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
