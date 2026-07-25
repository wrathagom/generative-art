// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('diagonal-lines', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = Math.max(1, Math.floor(width / 120));

        const grid = 12;
        const cellW = width / grid;
        const cellH = height / grid;
        for (let x = 0; x < grid; x++) {
            for (let y = 0; y < grid; y++) {
                const x1 = x * cellW;
                const y1 = y * cellH;
                const x2 = x1 + cellW;
                const y2 = y1 + cellH;
                ctx.beginPath();
                if (random() > 0.5) {
                    ctx.moveTo(x1, y2);
                    ctx.lineTo(x2, y1);
                } else {
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                }
                ctx.stroke();
            }
        }
    },

    // Feeds the gallery's randomised favicon.
    favicon(ctx, size) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = Math.max(1, Math.floor(size / 24));

        const grid = 7;
        const cell = size / grid;
        for (let x = 0; x < grid; x++) {
            for (let y = 0; y < grid; y++) {
                const x1 = x * cell;
                const y1 = y * cell;
                const x2 = x1 + cell;
                const y2 = y1 + cell;
                ctx.beginPath();
                if (random() > 0.5) {
                    ctx.moveTo(x1, y2);
                    ctx.lineTo(x2, y1);
                } else {
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                }
                ctx.stroke();
            }
        }
    },
});
