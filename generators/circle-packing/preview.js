// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
registerGeneratorPreview('circle-packing', {
    preview(ctx, width, height) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, width, height);
        const palette = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9'];
        const circles = [];
        const maxCircles = 70;
        const maxAttempts = 500;
        const padding = 2;

        const canPlace = (x, y, radius) => {
            if (x - radius - padding < 0 || x + radius + padding > width) return false;
            if (y - radius - padding < 0 || y + radius + padding > height) return false;
            for (const circle of circles) {
                const dx = x - circle.x;
                const dy = y - circle.y;
                const minDist = radius + circle.radius + padding;
                if (dx * dx + dy * dy < minDist * minDist) return false;
            }
            return true;
        };

        for (let attempt = 0; attempt < maxAttempts && circles.length < maxCircles; attempt++) {
            const x = random() * width;
            const y = random() * height;
            if (!canPlace(x, y, 6)) continue;
            let radius = 6;
            while (radius < 30 && canPlace(x, y, radius + 1)) {
                radius += 1;
            }
            circles.push({ x, y, radius, color: palette[randint(0, palette.length - 1)] });
        }

        ctx.globalAlpha = 0.85;
        for (const circle of circles) {
            ctx.beginPath();
            ctx.arc(circle.x, circle.y, circle.radius, 0, Math.PI * 2);
            ctx.fillStyle = circle.color;
            ctx.fill();
            ctx.globalAlpha = 1;
            ctx.lineWidth = 1;
            ctx.strokeStyle = '#111827';
            ctx.stroke();
            ctx.globalAlpha = 0.85;
        }
        ctx.globalAlpha = 1;
    },
});
