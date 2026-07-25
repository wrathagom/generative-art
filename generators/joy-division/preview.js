// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('joy-division', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = Math.max(1, Math.floor(width / 220));

        const lines = 10;
        for (let i = 0; i < lines; i++) {
            const y = (i + 1) * (height / (lines + 2));
            ctx.beginPath();
            ctx.moveTo(0, y);
            const waveCount = 6;
            for (let w = 0; w <= waveCount; w++) {
                const x = (w / waveCount) * width;
                const amplitude = (random() * 0.6 + 0.2) * (height / 12);
                const direction = w % 2 === 0 ? 1 : -1;
                ctx.quadraticCurveTo(x + width / (waveCount * 2), y + amplitude * direction, x + width / waveCount, y);
            }
            ctx.stroke();
        }
    },

    // Feeds the gallery's randomised favicon.
    favicon(ctx, size) {
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(0, 0, size, size);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = Math.max(1, Math.floor(size / 40));

        const lines = 8;
        for (let i = 0; i < lines; i++) {
            const y = (i + 1) * (size / (lines + 1));
            ctx.beginPath();
            ctx.moveTo(0, y);
            const waveCount = 4;
            for (let w = 0; w <= waveCount; w++) {
                const x = (w / waveCount) * size;
                const amplitude = (random() * 0.4 + 0.2) * (size / 10);
                const direction = w % 2 === 0 ? 1 : -1;
                ctx.quadraticCurveTo(x + size / (waveCount * 2), y + amplitude * direction, x + size / waveCount, y);
            }
            ctx.stroke();
        }
    },
});
