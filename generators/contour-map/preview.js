// Card preview for the gallery. Registered by id; the gallery loads this
// file lazily when the card scrolls into view.
//
// Standalone by necessity: the gallery injects only this file, so it cannot
// reach field.js or contours.js. Every generator's preview works this way.
registerGeneratorPreview('contour-map', {
    preview(ctx, width, height) {
        const palette = ['#0b1020', '#14324f', '#1d5b7a', '#2a8f9e', '#7fd4c1', '#e8f6ef'];
        // Radii are a fraction of card width. Keep them well under half, or one
        // peak swallows the card and the result reads as a blob, not a map.
        // The card re-randomises on every page load, so favour draws that fill
        // it: enough points to cover, radii small enough that several peaks stay
        // distinct rather than merging into one blob.
        const points = [];
        for (let i = 0; i < 11; i++) {
            points.push({
                x: random() * width,
                y: random() * height,
                r: (0.18 + random() * 0.2) * width,
                h: 40 + random() * 60,
            });
        }

        const cell = 2;
        const cols = Math.ceil(width / cell) + 1;
        const rows = Math.ceil(height / cell) + 1;
        const field = new Float32Array(cols * rows);
        let max = 0;

        for (let j = 0; j < rows; j++) {
            for (let i = 0; i < cols; i++) {
                let sum = 0;
                for (const p of points) {
                    const dx = i * cell - p.x;
                    const dy = j * cell - p.y;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d >= p.r) continue;
                    const u = 1 - d / p.r;
                    sum += p.h * u * u * (3 - 2 * u);
                }
                field[j * cols + i] = sum;
                if (sum > max) max = sum;
            }
        }

        // One level per palette colour. More levels than colours would clamp,
        // flattening every band above the last colour into one solid region.
        const levels = palette.length;
        ctx.fillStyle = palette[0];
        ctx.fillRect(0, 0, width, height);

        // Cheap banding: fill each cell by its quantised level, then outline.
        for (let j = 0; j < rows - 1; j++) {
            for (let i = 0; i < cols - 1; i++) {
                const band = Math.floor((field[j * cols + i] / (max || 1)) * levels);
                ctx.fillStyle = palette[Math.min(palette.length - 1, band)];
                ctx.fillRect(i * cell, j * cell, cell + 1, cell + 1);
            }
        }

        ctx.strokeStyle = 'rgba(232, 246, 239, 0.55)';
        ctx.lineWidth = 1;
        for (let k = 1; k < levels; k++) {
            const threshold = (max / levels) * k;
            ctx.beginPath();
            for (let j = 0; j < rows - 1; j++) {
                for (let i = 0; i < cols - 1; i++) {
                    const a = field[j * cols + i];
                    const b = field[j * cols + i + 1];
                    const c = field[(j + 1) * cols + i];
                    if ((a >= threshold) !== (b >= threshold)) {
                        ctx.moveTo(i * cell + cell / 2, j * cell);
                        ctx.lineTo(i * cell + cell / 2, j * cell + cell);
                    }
                    if ((a >= threshold) !== (c >= threshold)) {
                        ctx.moveTo(i * cell, j * cell + cell / 2);
                        ctx.lineTo(i * cell + cell, j * cell + cell / 2);
                    }
                }
            }
            ctx.stroke();
        }
    },
});
