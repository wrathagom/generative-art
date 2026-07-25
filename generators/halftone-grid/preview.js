// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('halftone-grid', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#f9a8d4', '#facc15', '#38bdf8', '#a78bfa', '#34d399'];
        const spacing = 20;
        const centerX = width / 2;
        const centerY = height / 2;
        const maxDistance = Math.hypot(centerX, centerY);

        for (let x = spacing / 2; x < width; x += spacing) {
            for (let y = spacing / 2; y < height; y += spacing) {
                const distance = Math.hypot(x - centerX, y - centerY);
                const value = Math.max(0, 1 - distance / maxDistance);
                const radius = 2 + value * 8;
                const color = palette[Math.floor(value * (palette.length - 1))];
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fillStyle = color;
                ctx.fill();
            }
        }
    },
});
