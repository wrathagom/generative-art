// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('flow-field', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#38bdf8', '#f97316', '#f43f5e', '#22c55e', '#eab308'];
        const fieldScale = 0.01;
        const offsetA = random() * Math.PI * 2;
        const offsetB = random() * Math.PI * 2;
        const offsetC = random() * Math.PI * 2;

        const fieldAngle = (x, y) => {
            const nx = x * fieldScale;
            const ny = y * fieldScale;
            const value = Math.sin(nx + offsetA) + Math.cos(ny + offsetB) + Math.sin((nx + ny) * 0.7 + offsetC);
            return value * Math.PI;
        };

        ctx.lineWidth = Math.max(1, Math.floor(width / 240));
        ctx.globalAlpha = 0.65;
        const paths = 120;
        for (let i = 0; i < paths; i++) {
            let x = random() * width;
            let y = random() * height;
            ctx.strokeStyle = palette[randint(0, palette.length - 1)];
            ctx.beginPath();
            ctx.moveTo(x, y);
            for (let s = 0; s < 40; s++) {
                const angle = fieldAngle(x, y);
                x += Math.cos(angle) * 4;
                y += Math.sin(angle) * 4;
                if (x < 0 || x > width || y < 0 || y > height) break;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
    },
});
