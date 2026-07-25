# Generative Art Gallery - Agent Guide

This repo is a static site: open `index.html` in a browser to use it. No build step required.

## Project Structure

Every generator is a self-contained directory. Shared code lives in `assets/`.
The only file that knows about all generators is `generators/manifest.js`.

```
generative-art/
├── index.html                      # Gallery shell (cards are rendered by JS)
├── package.json                    # Dev-only test tooling; the site has no build step
├── assets/
│   ├── css/styles.css              # Shared styles for all pages
│   ├── js/
│   │   ├── utils.js                # Shared utilities (see below)
│   │   └── gallery.js              # Builds the gallery from the manifest
│   └── vendor/                     # Third-party libraries
│       ├── gif.js                  # GIF export library
│       └── gif.worker.js           # GIF worker
│
├── tests/
│   └── <generator-id>/             # Unit tests for that generator's pure modules
│
└── generators/
    ├── manifest.js                 # THE registry - one entry per generator
    └── <generator-id>/
        ├── index.html              # Generator UI page
        ├── main.js                 # Generator logic
        ├── preview.js              # Gallery card preview (+ optional favicon)
        ├── preview.css             # Gallery card placeholder styling
        └── *.js                    # Optional: extra modules owned by this generator
```

A generator may add its own modules beyond `main.js` - `contour-map` splits its
geometry into `field.js` and `contours.js` so both can be unit tested. Load them
before `main.js` in that generator's `index.html`. They stay inside the
generator's directory; nothing shared changes.

URLs follow the directory layout: `/generators/<generator-id>/`.

### Tests

Run `npm install` then `npm test` (Vitest). Tests live in `tests/<generator-id>/`,
one directory per generator that has them.

Only dependency-free pure logic is unit tested this way - functions that take
plain values in and return plain values out, with no DOM, canvas, or `utils.js`
dependency. Rendering, canvas output, and UI wiring are still verified by hand
in a browser per the checklist below.

To keep a tested module working unmodified in the browser, generator files that
have tests end with an export guard:

```javascript
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { /* ... */ };
}
```

In a browser, `module` is undefined, so the guard is skipped and the functions
stay global, exactly as every other generator file expects. In Node under
Vitest, `module.exports` populates and the test file can `require()` it. This
is what lets a module be unit tested without introducing a bundler or a
build step - the no-build-step and `file://` guarantees are unaffected.

### Why it is shaped this way

The gallery loads each card's `preview.js` and `preview.css` only when that card
nears the viewport, so page cost stays flat as generators are added. Adding a
generator touches exactly one shared file (`manifest.js`); `index.html` and
`gallery.js` never need editing.

### Path rules

- Generator pages sit two levels deep, so they reference shared code as
  `../../assets/...`.
- `utils.js` resolves bundled assets against **its own** URL via `assetUrl()`,
  not against the calling page. Anything in `assets/` must be referenced that
  way so it keeps working regardless of page depth.

## Generators

Each generator lives in `generators/<id>/`:

| Generator | Description | Animation | Exports |
|-----------|-------------|-----------|---------|
| flow-field | Particle traces through vector field | Yes (3 modes) | PNG, SVG, GIF, WebM |
| code-rain | Matrix-style falling glyphs | Yes (continuous) | PNG, GIF, WebM |
| bubbles | Bouncing circles with blend modes | Yes (optional) | PNG, SVG |
| joy-division | Wavy lines with zone support | No | PNG, SVG |
| chaotic-lines | Grid of chaotic line patterns | No | PNG, SVG |
| diagonal-lines | Diagonal grid patterns | No | PNG, SVG |
| circle-packing | Circle packing algorithm | No | PNG, SVG |
| halftone-grid | Halftone dot patterns | No | PNG, SVG |
| kaleidoscope | Kaleidoscope patterns | No | PNG, SVG |
| lissajous-weave | Lissajous curve patterns | No | PNG, SVG |
| voronoi-tiles | Voronoi diagram tiles | No | PNG, SVG |
| contour-map | Topographic contours over a scalar field | Yes (breathe) | PNG, SVG, GIF, WebM |

## utils.js - Shared Utilities

The `utils.js` file contains all shared functionality. Generator files should use these instead of implementing their own.

### Random Number Generation
```javascript
seedRng(seed)           // Initialize seeded RNG
clearSeededRng()        // Revert to Math.random
random()                // Get random 0-1 (seeded if set)
randint(min, max)       // Get random integer in range
generateSeed()          // Generate a new random seed
```

### Color Utilities
```javascript
getColorScheme()                    // Get colors from UI inputs
getRandomHexColor()                 // Generate random hex color
parseColorsFromUrl(url)             // Parse Coolors.co URL
```

### Color Input Management
```javascript
createColorInputGroup(colorValue)   // Create color input HTML
addColor(colorValue)                // Add color to palette
removeColor(button)                 // Remove color from palette
setColors(colors, mode)             // Set multiple colors ('add' or 'overwrite')
bindColorInputEvents()              // Bind removal event delegation
```

### Coolors Modal
```javascript
openCoolorsModal()                  // Open import modal
closeCoolorsModal()                 // Close modal
importCoolors(mode)                 // Import from Coolors URL
bindCoolorsModalEvents()            // Bind all modal events
```

### URL Serialization / Sharing
```javascript
serializeFormToParams(inputIds)     // Serialize form to URL params
deserializeParamsToForm(inputIds)   // Restore form from URL params
copyToClipboard(text)               // Copy text to clipboard
shareArt(formInputIds, seed, extra) // Create shareable URL and copy
```

### Download Utilities
```javascript
downloadCanvasAsPng(canvas, filename)   // Download canvas as PNG
downloadSvgContent(svgContent, filename) // Download SVG string
```

### GIF Export
```javascript
loadGifLibrary()                    // Lazy-load gif.js
getExportDurationMs(default, max)   // Get duration from exportDuration input
exportGif({                         // Export animation as GIF
  canvas,
  filename,
  fps,
  buttonId,
  durationMs
})
```

### WebM/Video Export
```javascript
pickRecordingMimeType()             // Get best supported codec
recordWebm({                        // Record animation as WebM
  canvas,
  filename,
  fps,
  durationMs,
  buttonId,
  onStart,
  onStop
})
```

### Other Utilities
```javascript
setFaviconFromCanvas(canvas, size)  // Set favicon from canvas
handleAutoDownload(supportedFormats) // Handle ?autodownload=png param
initGenerator(options)              // Initialize a generator (see below)
```

### Theme Toggle
Automatically initialized on DOMContentLoaded. Uses `[data-theme-toggle]` buttons.

## Creating a New Generator

Pick an id in kebab-case (e.g. `spiral-drift`) and create `generators/spiral-drift/`
containing the four files below. Then add one entry to `generators/manifest.js`.
Do not edit `index.html` or `gallery.js`.

### 1. Create `index.html`

Copy an existing generator's `index.html` as a template. Required elements:
- `<canvas id="canvas">` - The drawing canvas
- `#colorInputs` - Container for color inputs
- `#generateButton`, `#downloadPngButton`, `#shareButton`
- `#coolorsModal` - Import modal (copy from existing)
- Include `../../assets/js/utils.js` before `main.js`

The head and script tags should read:

```html
<link rel="stylesheet" href="../../assets/css/styles.css">
...
<a href="../../" class="back-button">&larr; Back to Gallery</a>
...
<script src="../../assets/js/utils.js"></script>
<script src="main.js"></script>
```

### 2. Create `main.js`

Minimal generator structure:

```javascript
let currentSeed = null;

const FORM_INPUT_IDS = [
    'displayWidth', 'displayHeight', /* your inputs */
];

function generateArt(seed = null) {
    currentSeed = seed !== null ? seed : generateSeed();
    seedRng(currentSeed);

    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');

    // Read settings from form
    const width = parseInt(document.getElementById('displayWidth').value);
    // ...

    // Set canvas size
    canvas.width = width;
    canvas.height = height;

    // Your drawing logic here
    // Use random() and randint() for seeded randomness
    // Use getColorScheme() for colors

    setFaviconFromCanvas(canvas);
}

function downloadArt() {
    downloadCanvasAsPng(document.getElementById('canvas'), 'my-art.png');
}

function downloadSVG() {
    // Build SVG string
    let svgContent = `<?xml version="1.0" ?>...`;
    downloadSvgContent(svgContent, 'my-art.svg');
}

function handleShare() {
    shareArt(FORM_INPUT_IDS, currentSeed);
}

function bindControls() {
    document.getElementById('generateButton').addEventListener('click', () => generateArt());
    document.getElementById('downloadPngButton').addEventListener('click', downloadArt);
    document.getElementById('downloadSvgButton').addEventListener('click', downloadSVG);
    document.getElementById('shareButton').addEventListener('click', handleShare);
}

window.addEventListener('load', () => {
    initGenerator({
        formInputIds: FORM_INPUT_IDS,
        generateFn: generateArt,
        downloadFns: { png: downloadArt, svg: downloadSVG },
        extraBindings: bindControls
    });
});
```

### 3. Create `preview.js`

Draws the gallery card. The gallery injects this file lazily, so it must
register itself rather than expecting to be called:

```javascript
registerGeneratorPreview('spiral-drift', {
    preview(ctx, width, height) {
        // Cheap, representative sketch - runs for every visible card.
        // Seeded helpers (random(), randint()) are available.
    },

    // Optional. Generators that supply one join the gallery's randomised favicon.
    favicon(ctx, size) {
        // ...
    },
});
```

### 4. Create `preview.css`

Placeholder styling shown behind the card canvas. Key it off the data
attribute, not a class:

```css
[data-preview="spiral-drift"] {
    background: linear-gradient(135deg, #0f172a 0%, #111827 100%);
}
```

The gallery always requests this file, so create it even if it only holds a
background - a missing file logs a 404.

### 5. Register it

Add one entry to `generators/manifest.js`. Position in the array controls
position in the gallery:

```javascript
{
    id: 'spiral-drift',
    title: 'Spiral Drift',
    description: 'One-line blurb shown on the gallery card',
},
```

## Adding Animation Support

For animated generators:

1. Add animation controls to HTML:
```html
<select id="animationMode">
    <option value="none">None</option>
    <option value="yourMode">Your Mode</option>
</select>
<input type="number" id="animationSpeed" value="30">
<input type="number" id="exportDuration" value="5">
```

2. Add animation buttons:
```html
<button id="toggleButton">Pause</button>
<button id="downloadGifButton">Download GIF</button>
<button id="recordWebmButton">Record WebM</button>
```

3. In JS, implement animation loop with `requestAnimationFrame`
4. Use `exportGif()` and `recordWebm()` from utils.js

## Conventions

- **Use shared utils**: Always prefer `utils.js` functions over custom implementations
- **Seeded randomness**: Use `seedRng()`, `random()`, `randint()` for reproducible results
- **Event listeners**: Wire via JS, not inline HTML handlers
- **No build step**: Keep it vanilla HTML/CSS/JS
- **Self-contained generators**: A generator's files live in its own directory.
  Resist adding per-generator cases to `gallery.js` or `assets/css/styles.css` -
  that is the pattern this layout exists to avoid
- **One registry**: `generators/manifest.js` is the only shared file a new
  generator should touch
- **ASCII only**: Use ASCII in edits unless Unicode is required
- **SVG export**: Should match the canvas output exactly
- **Testable geometry**: Pure functions take an `rng` argument rather than calling
  the global `random()`, so they can be tested without `utils.js`
- **Mutation-check new tests**: Before trusting a test, confirm it fails when the
  behaviour it claims to check is broken. Several tests written for this repo
  looked correct but could not fail

## Testing

1. Open each generator in browser
2. Click Generate - verify art renders
3. Click Download PNG/SVG - verify downloads
4. Click Share - verify URL copies and works when pasted
5. For animated: test GIF/WebM export

## Auto-download (Headless)

Add `?autodownload=png` (or svg, gif, webm) to URL for programmatic export:
```
generators/flow-field/?seed=12345&autodownload=png
```

## Common Patterns

### Reading form values
```javascript
const width = parseInt(document.getElementById('displayWidth').value);
const opacity = parseFloat(document.getElementById('opacity').value);
const mode = document.getElementById('mode').value;
const enabled = document.getElementById('checkbox').checked;
```

### Getting colors
```javascript
const palette = getColorScheme();
const color = palette[randint(0, palette.length - 1)];
```

### Building SVG
```javascript
let svg = `<?xml version="1.0" encoding="utf-8" ?>\n`;
svg += `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">\n`;
svg += `<rect x="0" y="0" width="${w}" height="${h}" fill="${bg}"/>\n`;
// Add elements...
svg += '</svg>';
downloadSvgContent(svg, 'filename.svg');
```

### Extra share params (like joy-division zones)
```javascript
function handleShare() {
    const extraParams = { customData: btoa(JSON.stringify(data)) };
    shareArt(FORM_INPUT_IDS, currentSeed, extraParams);
}
```
