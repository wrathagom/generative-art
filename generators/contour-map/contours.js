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

// Endpoints of adjacent cells are computed from the same pair of corner values,
// so they usually match bitwise. Quantising anyway costs nothing and protects
// against drift - a mismatch here shows up as a gap in a filled band.
const LINK_EPSILON = 1e-9;

function key(x, y) {
    return `${Math.round(x / LINK_EPSILON)},${Math.round(y / LINK_EPSILON)}`;
}

// Join segments end-to-start into closed loops.
//
// INVARIANT: each point must be the start of at most one segment. Marching
// squares satisfies this for any threshold that no large contiguous run of
// cells sits exactly on, and computeLevels() never emits the field's min or
// max, so it holds for every threshold this generator produces today.
//
// If that ever breaks, the candidate pick below becomes arbitrary and chains
// mis-pair: measured on a forced collision, 13 of 19 chains fell below the
// three-point floor and 16 of 40 segments were silently dropped - geometry
// disappears rather than merely reordering. The realistic way to trip it is an
// explicit contour at exactly 0, since untouched field cells are exactly 0.
// Adding such a level means teaching this function to disambiguate (pick the
// candidate that best continues the chain) rather than taking the first.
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

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { marchingSquares, linkSegments, traceContours, gridLoopsToCanvas };
}
