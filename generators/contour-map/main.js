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

function bandFillFor(ctx, index, settings, palette) {
    const color = bandColorAt(index, palette);
    if (settings.bandFillMode !== 'gradient') return color;
    const next = bandColorAt(index + 1, palette);
    const gradient = ctx.createLinearGradient(0, 0, 0, settings.height);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, next);
    return gradient;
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
    updateToggleButton();
}

function drawFrame(t) {
    const settings = readSettings();
    const palette = getColorScheme();
    const canvas = document.getElementById('canvas');
    renderCanvas(canvas.getContext('2d'), settings, palette, buildContours(settings, t));
}

// The button ships hidden; reveal it only when there is something to pause.
function updateToggleButton() {
    const button = document.getElementById('toggleButton');
    if (!button) return;

    if (readSettings().animationMode === 'none') {
        button.style.display = 'none';
        return;
    }

    button.style.display = 'inline-flex';
    button.textContent = animating ? 'Pause' : 'Play';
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
    updateToggleButton();
}

function stopAnimation() {
    animating = false;
    if (animationHandle) cancelAnimationFrame(animationHandle);
    animationHandle = null;
    updateToggleButton();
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
