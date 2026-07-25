// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('kaleidoscope', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#f97316', '#f43f5e', '#38bdf8', '#a855f7', '#22c55e'];
        const centerX = width / 2;
        const centerY = height / 2;
        const wedgeCount = 10;
        const wedgeAngle = (Math.PI * 2) / wedgeCount;
        const maxRadius = Math.min(width, height) * 0.45;

        ctx.lineWidth = Math.max(1, Math.floor(width / 220));
        ctx.globalAlpha = 0.8;

        for (let i = 0; i < 50; i++) {
            const r1 = Math.sqrt(random()) * maxRadius;
            const r2 = Math.sqrt(random()) * maxRadius;
            const a1 = random() * wedgeAngle;
            const a2 = random() * wedgeAngle;
            const color = palette[randint(0, palette.length - 1)];
            ctx.strokeStyle = color;

            for (let w = 0; w < wedgeCount; w++) {
                const angle = wedgeAngle * w;
                const mirror = w % 2 === 1;
                const cosA = Math.cos(angle);
                const sinA = Math.sin(angle);
                const y1 = mirror ? -Math.sin(a1) * r1 : Math.sin(a1) * r1;
                const y2 = mirror ? -Math.sin(a2) * r2 : Math.sin(a2) * r2;
                const x1 = Math.cos(a1) * r1;
                const x2 = Math.cos(a2) * r2;

                const sx = centerX + x1 * cosA - y1 * sinA;
                const sy = centerY + x1 * sinA + y1 * cosA;
                const ex = centerX + x2 * cosA - y2 * sinA;
                const ey = centerY + x2 * sinA + y2 * cosA;

                ctx.beginPath();
                ctx.moveTo(sx, sy);
                ctx.lineTo(ex, ey);
                ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
    },
});
