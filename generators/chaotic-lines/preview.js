// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('chaotic-lines', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, width, height);

        const palette = ['#f97316', '#38bdf8', '#f43f5e', '#a855f7', '#eab308'];
        const grid = 10;
        const cellW = width / grid;
        const cellH = height / grid;
        ctx.lineWidth = Math.max(1, Math.floor(width / 180));
        ctx.globalAlpha = 0.75;

        for (let x = 0; x < grid; x++) {
            for (let y = 0; y < grid; y++) {
                const startX = x * cellW;
                const startY = y * cellH;
                const endX = startX + cellW;
                const endY = startY + cellH;
                const lineCount = randint(2, 5);
                for (let i = 0; i < lineCount; i++) {
                    ctx.strokeStyle = palette[randint(0, palette.length - 1)];
                    ctx.beginPath();
                    if (random() > 0.5) {
                        ctx.moveTo(startX, startY + random() * cellH);
                        ctx.lineTo(endX, startY + random() * cellH);
                    } else {
                        ctx.moveTo(startX + random() * cellW, startY);
                        ctx.lineTo(startX + random() * cellW, endY);
                    }
                    ctx.stroke();
                }
            }
        }
        ctx.globalAlpha = 1;
    },

    // Feeds the gallery's randomised favicon.
    favicon(ctx, size) {
        const palette = ['#f97316', '#38bdf8', '#f43f5e', '#a855f7', '#eab308'];
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, size, size);

        const grid = 6;
        const cell = size / grid;
        const lineWidth = Math.max(1, Math.floor(size / 36));
        ctx.lineWidth = lineWidth;
        ctx.globalAlpha = 0.9;

        for (let x = 0; x < grid; x++) {
            for (let y = 0; y < grid; y++) {
                const startX = x * cell;
                const startY = y * cell;
                const endX = startX + cell;
                const endY = startY + cell;
                const lineCount = randint(1, 3);

                for (let i = 0; i < lineCount; i++) {
                    const color = palette[randint(0, palette.length - 1)];
                    ctx.strokeStyle = color;
                    ctx.beginPath();
                    if (random() > 0.5) {
                        ctx.moveTo(startX, startY + random() * cell);
                        ctx.lineTo(endX, startY + random() * cell);
                    } else {
                        ctx.moveTo(startX + random() * cell, startY);
                        ctx.lineTo(startX + random() * cell, endY);
                    }
                    ctx.stroke();
                }
            }
        }

        ctx.globalAlpha = 1;
    },
});
