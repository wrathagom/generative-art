// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('code-rain', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#04110b';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#22c55e';
        const columns = 12;
        const colWidth = width / columns;
        ctx.font = `${Math.max(10, Math.floor(width / 26))}px monospace`;
        for (let c = 0; c < columns; c++) {
            const x = c * colWidth + colWidth / 3;
            const glyphCount = randint(6, 10);
            for (let g = 0; g < glyphCount; g++) {
                const y = randint(10, height - 10);
                ctx.fillStyle = g === glyphCount - 1 ? '#ccff90' : '#22c55e';
                ctx.fillText(random() > 0.5 ? '0' : '1', x, y);
            }
        }
    },

    // Feeds the gallery's randomised favicon.
    favicon(ctx, size) {
        ctx.fillStyle = '#04110b';
        ctx.fillRect(0, 0, size, size);

        const columns = 6;
        const colWidth = size / columns;
        for (let c = 0; c < columns; c++) {
            const x = c * colWidth + colWidth / 4;
            const blockCount = randint(3, 6);
            for (let b = 0; b < blockCount; b++) {
                const y = randint(0, size - Math.floor(colWidth));
                const width = Math.max(2, Math.floor(colWidth / 2));
                const height = Math.max(3, Math.floor(colWidth * 0.8));
                ctx.fillStyle = b === blockCount - 1 ? '#ccff90' : '#22c55e';
                ctx.fillRect(x, y, width, height);
            }
        }
    },
});
