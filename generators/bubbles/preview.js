// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('bubbles', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0b0f1a';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#ff6b6b', '#feca57', '#54a0ff', '#5f27cd', '#1dd1a1'];
        const bubbleCount = 18;
        for (let i = 0; i < bubbleCount; i++) {
            const radius = randint(Math.floor(width / 18), Math.floor(width / 7));
            const cx = randint(radius, width - radius);
            const cy = randint(radius, height - radius);
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fillStyle = palette[randint(0, palette.length - 1)];
            ctx.globalAlpha = 0.65;
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    },

    // Feeds the gallery's randomised favicon.
    favicon(ctx, size) {
        const palette = ['#ff6b6b', '#feca57', '#54a0ff', '#5f27cd', '#1dd1a1'];
        ctx.fillStyle = '#0b0f1a';
        ctx.fillRect(0, 0, size, size);

        const bubbleCount = 12;
        for (let i = 0; i < bubbleCount; i++) {
            const radius = randint(Math.floor(size / 12), Math.floor(size / 4));
            const cx = randint(radius, size - radius);
            const cy = randint(radius, size - radius);
            ctx.beginPath();
            ctx.arc(cx, cy, radius, 0, Math.PI * 2);
            ctx.fillStyle = palette[randint(0, palette.length - 1)];
            ctx.globalAlpha = 0.7;
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    },
});
