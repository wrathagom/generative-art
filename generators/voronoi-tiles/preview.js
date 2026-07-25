// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('voronoi-tiles', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#f97316', '#0ea5e9', '#e11d48', '#22c55e', '#a855f7'];
        const seeds = [];
        const seedCount = 20;
        for (let i = 0; i < seedCount; i++) {
            seeds.push({ x: random() * width, y: random() * height });
        }
        const tileSize = 12;
        for (let x = 0; x < width; x += tileSize) {
            for (let y = 0; y < height; y += tileSize) {
                let nearest = 0;
                let dist = Infinity;
                for (let i = 0; i < seeds.length; i++) {
                    const dx = seeds[i].x - (x + tileSize / 2);
                    const dy = seeds[i].y - (y + tileSize / 2);
                    const d = dx * dx + dy * dy;
                    if (d < dist) {
                        dist = d;
                        nearest = i;
                    }
                }
                ctx.fillStyle = palette[nearest % palette.length];
                ctx.fillRect(x, y, tileSize, tileSize);
            }
        }
    },
});
