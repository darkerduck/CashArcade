/* Sixfold bouquet「萬花圖」: pure circle-packing layout, disc rendering, and 1200x1200 PNG keepsake export. */
(function (root) {
    'use strict';

    const TAU = Math.PI * 2;
    const MAX_FLOWERS = 13;
    const SHRINK = 0.94;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const fmtNum = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

    function getRenderer() {
        if (root.SixfoldRenderer) return root.SixfoldRenderer;
        if (typeof require === 'function') return require('./renderer.js');
        return null;
    }

    /* Pure layout for n mini-discs inside a unit circle (radius = 1).
       Outer ring runs clockwise from 12 o'clock; for 7..13, index n-1 is the center circle. */
    function layout(n) {
        const count = Math.floor(Number(n) || 0);
        if (count <= 0) return [];
        if (count === 1) return [{ x: 0, y: 0, r: SHRINK }];

        if (count <= 6) {
            const sn = Math.sin(Math.PI / count);
            const s = sn / (1 + sn);
            const orbit = 1 - s;
            const r = s * SHRINK;
            const out = [];
            for (let i = 0; i < count; i++) {
                const a = -Math.PI / 2 + (TAU * i) / count;
                out.push({ x: Math.cos(a) * orbit, y: Math.sin(a) * orbit, r });
            }
            return out;
        }

        const outer = count - 1;
        const sn = Math.sin(Math.PI / outer);
        const s = sn / (1 + sn);
        const orbit = 1 - s;
        const rOuter = s * SHRINK;
        const rCenter = Math.max(0.05, 1 - 2 * s) * SHRINK;
        const out = [];
        for (let i = 0; i < outer; i++) {
            const a = -Math.PI / 2 + (TAU * i) / outer;
            out.push({ x: Math.cos(a) * orbit, y: Math.sin(a) * orbit, r: rOuter });
        }
        out.push({ x: 0, y: 0, r: rCenter });
        return out;
    }

    /* Pick up to 13 flowers in chronological order. If fewer than 13 finished and current has prints, append current. */
    function pickFlowers(game) {
        if (!game) return [];
        const garden = Array.isArray(game.garden) ? game.garden : [];
        const items = garden.slice(-MAX_FLOWERS).map((f, idx) => ({
            prints: Array.isArray(f.prints) ? f.prints : [],
            mirrors: f.mirrors || 1,
            axis: Number.isFinite(f.axis) ? f.axis : Math.PI / 2,
            turn: Number.isFinite(f.turn) ? f.turn : 0,
            time: f.time || 0,
            progress: 1,
            complete: true,
            order: idx,
        }));
        if (items.length < MAX_FLOWERS && Array.isArray(game.current?.prints) && game.current.prints.length > 0) {
            const cur = game.current;
            items.push({
                prints: cur.prints,
                mirrors: cur.mirrors || 1,
                axis: Number.isFinite(cur.axis) ? cur.axis : Math.PI / 2,
                turn: Number.isFinite(cur.turn) ? cur.turn : 0,
                time: cur.time || 0,
                progress: clamp(Number(cur.progress) || 0, 0, 1),
                complete: false,
                order: items.length,
            });
        }
        return items;
    }

    /* Map picked flowers onto layout slots: for 7..13, place the last finished flower in the center slot. */
    function arrange(items) {
        const n = items.length;
        if (!n) return [];
        const slots = layout(n);
        if (n <= 6) {
            return items.map((flower, i) => ({ flower, slot: slots[i], order: i }));
        }
        let centerIdx = -1;
        for (let i = n - 1; i >= 0; i--) {
            if (items[i].complete) { centerIdx = i; break; }
        }
        if (centerIdx < 0) centerIdx = n - 1;

        const placed = [];
        let outerSlot = 0;
        for (let i = 0; i < n; i++) {
            if (i === centerIdx) {
                placed.push({ flower: items[i], slot: slots[n - 1], order: i });
            } else {
                placed.push({ flower: items[i], slot: slots[outerSlot++], order: i });
            }
        }
        return placed;
    }

    /* Draw a single miniature flower disc at (cx, cy) with radius discR. */
    function drawMiniFlower(ctx, flower, cx, cy, discR, pal, theme = 'dark') {
        if (!ctx || !flower || discR <= 0) return;
        const RAPI = getRenderer();
        const isDark = theme !== 'light';
        const palette = pal || (isDark ? RAPI?.PALETTES?.dark : RAPI?.PALETTES?.light) || {
            discInner: '#101a3c',
            discOuter: '#070b1c',
            mirror: '#beebff',
            charge: '#57f1e3',
            chargeFull: '#ffcf73',
            rimTrack: 'rgba(120, 170, 210, 0.30)',
        };
        const scale = discR / 300;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, discR, 0, TAU);
        ctx.clip();

        const bg = typeof ctx.createRadialGradient === 'function'
            ? ctx.createRadialGradient(cx, cy, Math.max(2, discR * 0.08), cx, cy, discR)
            : null;
        if (bg && typeof bg.addColorStop === 'function') {
            bg.addColorStop(0, palette.discInner);
            bg.addColorStop(1, palette.discOuter);
            ctx.fillStyle = bg;
        } else {
            ctx.fillStyle = palette.discOuter;
        }
        ctx.fillRect(cx - discR, cy - discR, discR * 2, discR * 2);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);
        if (flower.turn) ctx.rotate(flower.turn);

        // Mirror lines clipped inside mini disc
        ctx.save();
        ctx.strokeStyle = palette.mirror;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = Math.max(0.8, 1 / Math.max(0.05, scale));
        const mirrors = Math.max(1, flower.mirrors || 1);
        const baseAxis = Number.isFinite(flower.axis) ? flower.axis : Math.PI / 2;
        for (let i = 0; i < mirrors; i++) {
            const a = baseAxis + (Math.PI * i) / mirrors;
            ctx.beginPath();
            ctx.moveTo(-Math.cos(a) * 300, -Math.sin(a) * 300);
            ctx.lineTo(Math.cos(a) * 300, Math.sin(a) * 300);
            ctx.stroke();
        }
        ctx.restore();

        if (flower.prints?.length && RAPI?.renderFlowers) {
            const widthMul = clamp(0.9 / Math.max(0.12, scale), 1, 3.2);
            RAPI.renderFlowers(ctx, flower.prints, theme, 1, widthMul);
        }
        ctx.restore();
        ctx.restore(); // end mini-disc clip

        // Outer rim: full gold if finished, cyan progress arc if unfinished
        ctx.save();
        const rimW = Math.max(1.6, Math.min(3.5, discR * 0.022));
        if (flower.complete) {
            ctx.strokeStyle = palette.chargeFull;
            ctx.lineWidth = rimW;
            ctx.beginPath();
            ctx.arc(cx, cy, discR, 0, TAU);
            ctx.stroke();
        } else {
            ctx.strokeStyle = palette.rimTrack;
            ctx.lineWidth = rimW;
            ctx.beginPath();
            ctx.arc(cx, cy, discR, 0, TAU);
            ctx.stroke();
            if (flower.progress > 0) {
                ctx.strokeStyle = palette.charge;
                ctx.lineWidth = rimW * 1.15;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.arc(cx, cy, discR, -Math.PI / 2, -Math.PI / 2 + TAU * flower.progress);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    function drawBouquet(ctx, game, cx, cy, radius, limit = Infinity, theme = 'dark') {
        if (!ctx || !game) return 0;
        const RAPI = getRenderer();
        const pal = theme === 'light' ? RAPI?.PALETTES?.light : RAPI?.PALETTES?.dark;
        const items = pickFlowers(game);
        const placed = arrange(items);
        const maxCount = Math.min(placed.length, Math.max(0, Math.floor(limit)));
        for (let i = 0; i < maxCount; i++) {
            const { flower, slot } = placed[i];
            drawMiniFlower(ctx, flower, cx + slot.x * radius, cy + slot.y * radius, slot.r * radius, pal, theme);
        }
        return maxCount;
    }

    /* 1200x1200 keepsake PNG for Endless mode (Section 6.3). Read-only on game. */
    function drawBouquetCard(canvas, game) {
        if (!canvas || !game) return false;
        const CARD = 1200;
        const CX = 600;
        const CY = 550;
        const SCALE = 1.6;
        const DISC_R = 300 * SCALE;
        const RIM_R = 304 * SCALE;
        if (canvas.width !== CARD) canvas.width = CARD;
        if (canvas.height !== CARD) canvas.height = CARD;
        const ctx = canvas.getContext?.('2d');
        if (!ctx) return false;

        const RAPI = getRenderer();
        const pal = RAPI?.PALETTES?.dark || {
            outerBg: '#050816',
            discInner: '#101a3c',
            discOuter: '#070b1c',
            chargeFull: '#ffcf73',
        };

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = pal.outerBg;
        ctx.fillRect(0, 0, CARD, CARD);

        // Main disc backdrop + packed flowers
        ctx.save();
        ctx.beginPath();
        ctx.arc(CX, CY, DISC_R, 0, TAU);
        ctx.clip();

        const bg = typeof ctx.createRadialGradient === 'function'
            ? ctx.createRadialGradient(CX, CY, 24, CX, CY, DISC_R)
            : null;
        if (bg && typeof bg.addColorStop === 'function') {
            bg.addColorStop(0, pal.discInner);
            bg.addColorStop(1, pal.discOuter);
            ctx.fillStyle = bg;
        } else {
            ctx.fillStyle = pal.discOuter;
        }
        ctx.fillRect(CX - DISC_R, CY - DISC_R, DISC_R * 2, DISC_R * 2);

        drawBouquet(ctx, game, CX, CY, DISC_R - 12, MAX_FLOWERS);
        ctx.restore(); // end disc clip

        // Golden outer rim (radius 304 * 1.6, chargeFull with glow)
        ctx.save();
        ctx.strokeStyle = pal.chargeFull;
        ctx.lineWidth = 4;
        ctx.shadowColor = pal.chargeFull;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(CX, CY, RIM_R, 0, TAU);
        ctx.stroke();
        ctx.restore();

        // Bottom-left caption: "無盡萬花 N 朵" + stats (plus note when count > 13)
        const count = Math.max(0, Math.floor(Number(game.count) || 0));
        const sec = Number.isFinite(game.time) ? game.time.toFixed(1) : '0.0';
        const scoreStr = fmtNum(game.score);
        const subLine = count > MAX_FLOWERS
            ? `${sec} 秒 · ${scoreStr} 分 · 只畫出最後 ${MAX_FLOWERS} 朵`
            : `${sec} 秒 · ${scoreStr} 分`;

        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#eef6ff';
        ctx.font = '700 44px system-ui, -apple-system, "PingFang TC", sans-serif';
        ctx.fillText(`無盡萬花 ${count} 朵`, 64, 1106);
        ctx.fillStyle = '#93afc9';
        ctx.font = '600 24px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.fillText(subLine, 64, 1146);

        // Bottom-right caption: brand text only (no stars)
        ctx.textAlign = 'right';
        ctx.fillStyle = '#93afc9';
        ctx.font = '600 22px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.fillText('鏡花六影 SIXFOLD · CashArcade', CARD - 64, 1146);
        ctx.restore();

        ctx.restore();
        return true;
    }

    const api = Object.freeze({ MAX_FLOWERS, SHRINK, layout, pickFlowers, arrange, drawMiniFlower, drawBouquet, drawBouquetCard });
    root.SixfoldBouquet = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
