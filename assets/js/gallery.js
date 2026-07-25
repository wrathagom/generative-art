// =============================================================================
// GALLERY
// =============================================================================
//
// Builds the landing page from GENERATORS (generators/manifest.js). Each card's
// preview code and styling live in that generator's own directory and are
// fetched only when the card approaches the viewport, so the page cost stays
// flat as the number of generators grows.

// Populated by generators/<id>/preview.js as those files load.
const generatorPreviews = new Map();
const pendingPreviewCards = new Map();
const requestedAssets = new Set();

// Called by each generators/<id>/preview.js at load time.
function registerGeneratorPreview(id, hooks) {
    generatorPreviews.set(id, hooks);

    const card = pendingPreviewCards.get(id);
    if (card) {
        pendingPreviewCards.delete(id);
        drawPreview(card, id);
    }

    scheduleFaviconPick();
}

function generatorAsset(id, file) {
    // assetUrl() resolves against assets/js/, where utils.js lives.
    return assetUrl(`../../generators/${id}/${file}`);
}

function injectOnce(url, kind) {
    if (requestedAssets.has(url)) return;
    requestedAssets.add(url);

    if (kind === 'css') {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = url;
        document.head.appendChild(link);
        return;
    }

    const script = document.createElement('script');
    script.src = url;
    script.async = false;
    document.head.appendChild(script);
}

// =============================================================================
// PREVIEW RENDERING
// =============================================================================

function setupPreviewCanvas(canvas) {
    const container = canvas.closest('.card-preview');
    if (!container) return null;

    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    canvas.width = width;
    canvas.height = height;
    return { width, height };
}

function drawPreview(card, id) {
    const hooks = generatorPreviews.get(id);
    const canvas = card.querySelector('canvas');
    if (!hooks || !canvas || typeof hooks.preview !== 'function') return;

    const size = setupPreviewCanvas(canvas);
    if (!size) return;

    hooks.preview(canvas.getContext('2d'), size.width, size.height);
}

// Pull in a card's preview assets; draw immediately if they already arrived.
function loadPreview(card) {
    const id = card.getAttribute('data-preview');
    if (!id) return;

    if (generatorPreviews.has(id)) {
        drawPreview(card, id);
        return;
    }

    pendingPreviewCards.set(id, card);
    injectOnce(generatorAsset(id, 'preview.css'), 'css');
    injectOnce(generatorAsset(id, 'preview.js'), 'js');
}

// =============================================================================
// FAVICON
// =============================================================================

// Favicon art comes from whichever previews have loaded, so the pick is
// deferred a tick to let the first batch register and widen the choice.
let faviconPicked = false;
let faviconPending = false;

function scheduleFaviconPick() {
    if (faviconPicked || faviconPending) return;
    faviconPending = true;

    setTimeout(() => {
        faviconPending = false;

        const candidates = [...generatorPreviews.values()].filter(
            (hooks) => typeof hooks.favicon === 'function'
        );
        if (candidates.length === 0) return;

        faviconPicked = true;
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;

        candidates[randint(0, candidates.length - 1)].favicon(canvas.getContext('2d'), size);
        setFaviconFromCanvas(canvas);
    }, 0);
}

// =============================================================================
// CARD CONSTRUCTION
// =============================================================================

function buildCard(generator) {
    const card = document.createElement('a');
    card.className = 'art-card';
    card.href = `generators/${generator.id}/`;

    const preview = document.createElement('div');
    preview.className = 'card-preview';
    preview.setAttribute('data-preview', generator.id);

    const canvas = document.createElement('canvas');
    canvas.className = 'preview-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    preview.appendChild(canvas);

    const heading = document.createElement('h2');
    heading.textContent = generator.title;

    const blurb = document.createElement('p');
    blurb.textContent = generator.description;

    card.append(preview, heading, blurb);
    return card;
}

function renderGallery() {
    const gallery = document.querySelector('.gallery');
    if (!gallery || typeof GENERATORS === 'undefined') return;

    const cards = GENERATORS.map(buildCard);
    gallery.append(...cards);

    const previews = cards.map((card) => card.querySelector('.card-preview'));

    if (!('IntersectionObserver' in window)) {
        previews.forEach(loadPreview);
        return;
    }

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                observer.unobserve(entry.target);
                loadPreview(entry.target);
            });
        },
        { rootMargin: '200px' }
    );

    previews.forEach((preview) => observer.observe(preview));
}

document.addEventListener('DOMContentLoaded', renderGallery);
