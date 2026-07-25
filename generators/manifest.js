// =============================================================================
// GENERATOR REGISTRY
// =============================================================================
//
// The single place a generator is declared. The gallery builds its cards from
// this list, so adding a generator means adding one entry here -- index.html
// and gallery.js stay untouched.
//
// Each entry expects a matching directory:
//
//   generators/<id>/index.html    the generator page
//   generators/<id>/main.js       its logic
//   generators/<id>/preview.js    calls registerGeneratorPreview('<id>', {...})
//   generators/<id>/preview.css   placeholder styling for the gallery card
//
// Order here is the order shown in the gallery.

const GENERATORS = [
    {
        id: 'chaotic-lines',
        title: 'Chaotic Lines',
        description: 'Create stunning abstract art with randomly oriented lines in customizable grids',
    },
    {
        id: 'diagonal-lines',
        title: 'Diagonal Lines',
        description: 'Generate mesmerizing patterns with diagonal lines that form intricate shapes',
    },
    {
        id: 'joy-division',
        title: 'Joy Division Waves',
        description: 'Create iconic wavy line art inspired by the Unknown Pleasures album cover',
    },
    {
        id: 'bubbles',
        title: 'Bubbles',
        description: 'Scatter layered bubbles with size ranges, fills, and overlap modes',
    },
    {
        id: 'code-rain',
        title: 'Code Rain',
        description: 'Create a matrix-style cascade of glowing glyphs',
    },
    {
        id: 'flow-field',
        title: 'Flow Field',
        description: 'Trace particles through a flowing vector field for organic ribbons',
    },
    {
        id: 'voronoi-tiles',
        title: 'Voronoi Tiles',
        description: 'Paint cell neighborhoods around scattered seeds for stained-glass mosaics',
    },
    {
        id: 'circle-packing',
        title: 'Circle Packing',
        description: 'Grow circles until they collide for dense, tactile compositions',
    },
    {
        id: 'halftone-grid',
        title: 'Halftone Grid',
        description: 'Size dots across a grid using noise, waves, or radial falloff',
    },
    {
        id: 'lissajous-weave',
        title: 'Lissajous Weave',
        description: 'Layer parametric loops to build an interlaced weave',
    },
    {
        id: 'kaleidoscope',
        title: 'Kaleidoscope',
        description: 'Mirror radial strokes across wedges for kaleidoscopic bursts',
    },
    {
        id: 'contour-map',
        title: 'Contour Map',
        description: 'Trace topographic contours across a landscape of drifting peaks',
    },
];
