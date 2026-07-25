// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('lissajous-weave', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0b1020';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#f43f5e', '#f97316', '#38bdf8', '#a855f7', '#22c55e'];
        const centerX = width / 2;
        const centerY = height / 2;
        const amplitude = Math.min(width, height) * 0.32;
        const layers = 4;
        const points = 260;

        ctx.lineWidth = Math.max(1, Math.floor(width / 220));
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        for (let i = 0; i < layers; i++) {
            const phase = (i * 30 + 40) * (Math.PI / 180);
            ctx.strokeStyle = palette[i % palette.length];
            ctx.beginPath();
            for (let p = 0; p <= points; p++) {
                const t = (p / points) * Math.PI * 2;
                const x = centerX + amplitude * Math.sin(3 * t + phase);
                const y = centerY + amplitude * Math.sin(4 * t);
                if (p === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();
        }
    },
});
