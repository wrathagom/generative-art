# Contour Map Generator - Design

Date: 2026-07-24
Status: Approved, ready for implementation planning

## Goal

A new generator that renders topographic contour maps. Scattered control points
each carry a height; the terrain between them is interpolated into a scalar
field; contour lines are extracted at evenly spaced levels. Lines can be drawn
on their own or over filled bands. Animating the control point heights makes the
terrain breathe, with contours rippling outward.

This is the first generator in the set built on a scalar field, and the first
with genuinely nested closed regions.

## Non-goals

- Fractal or noise-based terrain detail. Terrain comes only from the summed
  control points.
- Textured or noisy band fills. The unified path model (below) cannot express
  them in SVG, and SVG parity is a hard requirement.
- Contour labels, hillshading, 3D projection.
- Terrain that reads as geographically realistic. The target is graphic, not
  cartographic.

## File layout

Standard generator layout. No shared file is touched except one manifest entry.

```
generators/contour-map/
├── index.html    controls + canvas
├── main.js       field -> contours -> render -> export
├── preview.js    gallery card preview
└── preview.css   card placeholder styling
```

Plus one entry in `generators/manifest.js`:

```javascript
{
    id: 'contour-map',
    title: 'Contour Map',
    description: 'Trace topographic contours across a landscape of drifting peaks',
},
```

URL: `/generators/contour-map/`

## Pipeline

```
seed ──> control points ──> height field ──> marching squares ──> closed paths
                                 ▲                                     │
                                 │                        ┌────────────┴────────────┐
                            time (anim)                   ▼                         ▼
                                                    canvas render              SVG render
                                                  (PNG / GIF / WebM)             (SVG)
```

Canvas and SVG render from the **same** array of closed paths. That shared
origin is what makes SVG export match the canvas exactly.

## Stage 1: Control points

Count is chosen by the seeded RNG between `minPoints` and `maxPoints`, so "a
random number of points" stays reproducible from the seed.

Each point carries:

| Field | Source |
|---|---|
| `x`, `y` | uniform over the canvas |
| `baseHeight` | uniform in `[minHeight, maxHeight]`; sign per `polarity` |
| `radius` | uniform in `[minRadius, maxRadius]` |
| `phase` | uniform in `[0, 2π)` - animation only |
| `harmonic` | integer in `[1, 3]` - animation only |

With `polarity = peaks`, all heights are positive. With `polarity = both`, each
point's sign is chosen at random, producing basins alongside peaks.

## Stage 2: Height field

Each point contributes a radial bump that falls to zero at its radius. Bumps sum.

For point `i` at distance `d` from the sample position, with `u = 1 - d / rᵢ`:

| Falloff | Weight |
|---|---|
| `smooth` | `u² · (3 − 2u)` (smoothstep) |
| `linear` | `u` |
| `sharp` | `u²` |

```
contribution = hᵢ · weight        (zero when d ≥ rᵢ)
h(x, y)      = Σ contribution
```

**Max slope.** A bump's steepest gradient scales with `|h| / r`. Before
sampling, each point's height is clamped:

```
effectiveHeight = sign(h) · min(|h|, maxSlope · r)
```

This makes `maxSlope` a direct limit on terrain steepness while leaving point
positions and radii untouched.

**Sampling grid.** The field is sampled on a grid with spacing
`fieldResolution` (in canvas pixels), covering the canvas **plus one cell of
margin on every side** - see edge closure below.

**Spatial culling.** Each point is accumulated only into the grid cells its
radius actually covers, not into every cell. This is the difference between
`gridCells × pointCount` work per frame and something proportional to the summed
bump areas, and it is what makes animation viable. It is an optimisation only -
the resulting field is identical.

## Stage 3: Levels

Thresholds are evenly spaced across the field's value range:

```
threshold(k) = min + (max − min) · k / levelCount        k = 1 .. levelCount−1
```

giving `levelCount` bands.

**The range is computed once, when the artwork is generated, and then held
fixed for the entire animation.** Recomputing per frame would make the whole
contour set pump in and out as the field's extremes shifted, which reads as a
glitch rather than as motion.

## Stage 4: Marching squares

Standard 16-case marching squares over the sampled grid, one pass per threshold.
Each cell compares its four corners against the threshold and emits zero, one,
or two segments, with endpoints placed by linear interpolation along the cell
edges. The ambiguous saddle cases (5 and 10) are resolved using the average of
the four corner values.

### Edge closure

Contours that leave the canvas produce open polylines, and open polylines cannot
be filled. Rather than walk the canvas border stitching exit points to entry
points, the field is sampled one cell beyond the canvas on every side and that
outer ring is forced below the lowest threshold.

Every contour therefore closes on its own, and every closure happens outside the
visible canvas where it is clipped away. The visible result is identical to
border-stitching, with substantially less code that can go wrong.

### Path linking

Segments from a single threshold are joined into closed loops by matching
endpoints through a spatial hash keyed on rounded coordinates. Output per
threshold is an array of closed loops, each an array of `{x, y}`.

## Stage 5: Rendering

### Bands

Bands are painted low to high, exploiting paint order so that nesting resolves
itself:

1. Fill the whole canvas with band colour 0.
2. For `k = 1 .. levelCount−1`, fill the loops at `threshold(k)` with band
   colour `k`.

Each level's region is painted over the one below it, so islands and nested
peaks come out right without computing polygon containment.

**Fill rule: even-odd.** With `polarity = both`, a basin inside a peak appears
as a hole - a separate loop inside an enclosing loop. Non-zero winding would
fill that hole; even-odd leaves it correctly empty. This applies to both
renderers: `ctx.fill(path, 'evenodd')` and `fill-rule="evenodd"` in SVG.

### Band fill modes

| Mode | Behaviour |
|---|---|
| `none` | No fill; lines only, transparent background |
| `solid` | Band `k` takes palette colour `k` (cycling) |
| `gradient` | Band `k` filled with a vertical linear gradient from palette colour `k` to colour `k+1`, both cycling, spanning the full canvas height |
| `random` | Band `k` takes a random palette colour, drawn from the seeded RNG |

`random` means a random palette colour per band, not a noisy texture - textured
fills cannot round-trip through SVG under this model.

**Band colours are assigned once at generate time and then held fixed**, exactly
like the level range. Re-drawing them per frame would make `random` mode flicker
on every frame of an animation instead of holding a stable palette while the
terrain moves beneath it.

Gradients span the full canvas rather than each band's bounding box, so the
canvas and SVG gradients are trivially identical.

### Lines

| Mode | Behaviour |
|---|---|
| `none` | No contour lines; bands only |
| `single` | All lines take palette colour 0 |
| `palette` | Line at level `k` takes palette colour `k` (cycling) |

Lines are stroked at `lineWeight` after all bands are filled.

### SVG parity

The canvas renderer builds `Path2D` objects and the SVG renderer builds `d`
strings, both from the same loop coordinate arrays, in the same order, with the
same fill rule. Any future change to geometry automatically applies to both.

## Animation

Mode `breathe`. Each point's height oscillates around its base:

```
h(i, t) = effectiveHeight(i) · (1 + animationAmplitude · sin(harmonic(i) · 2π · t / loopSeconds + phase(i)))
```

Because every `harmonic` is a positive integer, all points share a common period
of `loopSeconds`, so the animation is seamless. `exportDuration` defaults to
`loopSeconds` so GIF and WebM exports loop perfectly.

Only the field and contours are recomputed per frame; control point positions,
radii, phases, and the level range are all fixed at generate time.

## Controls

Shared basics (`displayWidth`, `displayHeight`, palette, seed, share) follow the
existing generators.

| Id | Type | Default | Notes |
|---|---|---|---|
| `minPoints` | number | 6 | |
| `maxPoints` | number | 14 | |
| `minHeight` | number | 40 | |
| `maxHeight` | number | 100 | |
| `minRadius` | number | 200 | canvas px |
| `maxRadius` | number | 600 | canvas px |
| `falloff` | select | `smooth` | `smooth` / `linear` / `sharp` |
| `maxSlope` | number | 0.5 | height units per px |
| `polarity` | select | `peaks` | `peaks` / `both` |
| `levelCount` | number | 14 | |
| `lineWeight` | number | 2 | px |
| `lineColorMode` | select | `single` | `none` / `single` / `palette` |
| `bandFillMode` | select | `solid` | `none` / `solid` / `gradient` / `random` |
| `fieldResolution` | number | 4 | px per grid cell |
| `animationMode` | select | `none` | `none` / `breathe` |
| `animationAmplitude` | number | 0.5 | fraction of base height |
| `loopSeconds` | number | 6 | |
| `exportDuration` | number | 6 | seconds |

All of the above go in `FORM_INPUT_IDS` so they serialise into share URLs.

## Exports

PNG, SVG, GIF, and WebM, all through the existing `utils.js` helpers
(`downloadCanvasAsPng`, `downloadSvgContent`, `exportGif`, `recordWebm`).
`?autodownload=png|svg|gif|webm` works via `handleAutoDownload`.

## Gallery preview

`preview.js` registers a `preview(ctx, width, height)` that draws a small
contour map directly - a handful of points, a coarse grid, a fixed level count.
`preview.js` is a compact standalone sketch. The gallery injects only
`preview.js` and `preview.css` per card, so it cannot call into `field.js` or
`contours.js` - every generator's preview is a simplified reimplementation and
this one follows suit. It must stay cheap because it runs for every visible card.

No `favicon` hook initially; the generator page still sets its own favicon from
the canvas via `setFaviconFromCanvas`.

`preview.css` supplies a dark placeholder background behind the canvas, keyed on
`[data-preview="contour-map"]`.

## Performance

| Concern | Mitigation |
|---|---|
| Field cost per frame | Spatial culling; only cells within each bump's radius are touched |
| Marching squares cost | `levelCount × gridCells` per frame; `fieldResolution` is the lever |
| Animation smoothness | A coarser `fieldResolution` is expected while animating |
| Allocation churn | Field stored in a reused `Float32Array`, not reallocated per frame |

## Risks

1. **Path linking robustness.** Floating-point endpoints that should coincide
   may not match exactly. Mitigated by rounding coordinates to a fixed epsilon
   before hashing. This is the most likely source of visual glitches (gaps in
   fills), and the first place to look if bands render wrong.
2. **Animation frame cost.** If 14 levels at 4px proves too slow, the honest fix
   is a coarser default resolution while animating, not dropping levels.
3. **Even-odd correctness with basins.** Needs explicit testing with
   `polarity = both`; peaks-only will not exercise it.

## Verification

Beyond the standard checklist in `AGENTS.md`:

- Gallery card renders and paints; no console errors on the gallery or the
  generator page.
- Generate, then Download PNG and SVG; open the SVG and confirm it matches the
  canvas, including band fills, gradients, and holes under `polarity = both`.
- Share URL round-trips: every control restores from the query string.
- GIF and WebM export, and the GIF loops without a visible jump.
- All four band fill modes and all three line colour modes render.
- `fieldResolution` extremes (1px, 16px) do not break path linking.

## Note for the vendored deploy

The Astro site prunes vendored repo scaffolding by filename at the vendored
root: `.git`, `.gitignore`, `.cdinfo`, `AGENTS.md`, `CLAUDE.md`, `README.md`,
`docker-compose.yml`, `screenshot.png`. A `docs/` directory is **not** on that
list, so this spec would be published at `/generative-art/docs/...` once the
submodule pointer is bumped. Add `docs` to `VENDORED_SCAFFOLDING` in
`astro.config.mjs` at that time.
