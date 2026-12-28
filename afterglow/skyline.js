/* Afterglow result picture: every 500 units you climbed becomes one building of a night street. Layout is pure data (testable); painting needs a 2D canvas. */
(function (root) {
    'use strict';

    const WIDTH = 1200, HEIGHT = 630, SEGMENT = 500, TOWER_W = 420, MAX_BUILDINGS = 8, SIGN_H = 20;
    const GROUND = 566, MARGIN = 48, GAP = 12;
    const COLORS = Object.freeze({
        plain: ['#57f1e3', '#e8ffff'], danger: ['#ff4d7a', '#ffe4ec'], arrow: ['#ffc857', '#fff6dc'],
        flicker: ['#e6a8ff', '#fcf0ff'], toggle: ['#7dff9b', '#ebfff0'], transformer: ['#7fb0ff', '#eef5ff'],
    });
    const FONT = 'system-ui, -apple-system, "PingFang TC", "Noto Sans TC", sans-serif';
    const hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

    // signs：game.signs；trail：每次落地的 [x, y, perfect]；top：最高高度（世界座標）；cleared：是否登頂。
    function layout({ signs = [], trail = [], top = 0, cleared = false } = {}) {
        const total = Math.max(1, Math.ceil(Math.max(1, top - 20) / SEGMENT));
        const first = Math.max(0, total - MAX_BUILDINGS), count = total - first;
        const w = Math.min(210, (WIDTH - MARGIN * 2 - GAP * (count - 1)) / count), scale = w / TOWER_W, face = SEGMENT * scale;
        const left = (WIDTH - (w * count + GAP * (count - 1))) / 2;
        const lowest = face + 34, highest = Math.max(lowest, Math.min(410, lowest + 46 * (count - 1)));
        const buildings = Array.from({ length: count }, (_, i) => {
            const h = count === 1 ? highest : lowest + (highest - lowest) * (i / (count - 1)) + (i > 0 && i < count - 1 ? (hash(i + first) - 0.5) * 22 : 0);
            return { index: first + i, x: left + i * (w + GAP), y: GROUND - h, w, h, face };
        });
        const place = (x, y) => {
            const b = buildings[Math.min(count - 1, Math.floor(Math.max(0, y - 0.001) / SEGMENT) - first)];
            return b ? { x: b.x + x * scale, y: b.y + b.face - (y - b.index * SEGMENT) * scale, b } : null;
        };
        const items = [];
        for (const s of signs) {
            if (s.y > total * SEGMENT || s.y <= first * SEGMENT) continue;
            const at = place(s.x, s.y);
            if (at) items.push({ x: at.x, y: at.y, w: s.w * scale, h: Math.max(4, SIGN_H * scale), kind: COLORS[s.kind] ? s.kind : 'plain', lit: Boolean(s.everLit) && s.y <= top + 400, at: s.y });
        }
        items.sort((a, b) => a.at - b.at || a.x - b.x);
        const path = [];
        for (const [x, y, perfect] of trail) {
            if (!(y > first * SEGMENT) || y > total * SEGMENT) continue;
            const at = place(x, y);
            if (at) path.push({ x: at.x, y: at.y, building: at.b.index, perfect: Boolean(perfect) });
        }
        return { buildings, items, path, scale, cleared: Boolean(cleared), hidden: first, lit: items.filter(s => s.lit).length };
    }

    function box(c, x, y, w, h, r) {
        const k = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + k, y); c.lineTo(x + w - k, y); c.quadraticCurveTo(x + w, y, x + w, y + k);
        c.lineTo(x + w, y + h - k); c.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
        c.lineTo(x + k, y + h); c.quadraticCurveTo(x, y + h, x, y + h - k);
        c.lineTo(x, y + k); c.quadraticCurveTo(x, y, x + k, y); c.closePath();
    }

    // 底圖：天空、遠景、大樓、未點亮的招牌、文字。
    function backdrop(c, scene, text = {}) {
        const sky = c.createLinearGradient(0, 0, 0, HEIGHT);
        sky.addColorStop(0, '#050a1c'); sky.addColorStop(0.42, '#0f1a42'); sky.addColorStop(0.7, '#3a2a66'); sky.addColorStop(0.9, scene.cleared ? '#a34f78' : '#e07a5f');
        c.fillStyle = sky; c.fillRect(0, 0, WIDTH, HEIGHT);
        const dawn = c.createRadialGradient(WIDTH * 0.8, GROUND, 10, WIDTH * 0.8, GROUND, 760);
        dawn.addColorStop(0, scene.cleared ? 'rgba(255, 178, 120, 0.5)' : 'rgba(255, 214, 130, 0.85)'); dawn.addColorStop(0.45, 'rgba(255, 150, 112, 0.2)'); dawn.addColorStop(1, 'rgba(255, 140, 110, 0)');
        c.fillStyle = dawn; c.fillRect(0, 0, WIDTH, GROUND);
        for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(200, 232, 255, ${(0.25 + hash(i + 300) * 0.55).toFixed(2)})`; const r = hash(i + 500) > 0.86 ? 2 : 1.2; c.fillRect(hash(i) * WIDTH, hash(i + 100) * 330, r, r); }
        for (let i = 0; i < 26; i++) { const w = 34 + hash(i + 40) * 54, h = 36 + hash(i + 60) * 120, x = i * 48 - 20; c.fillStyle = '#1a1a40'; c.fillRect(x, GROUND - h, w, h); }
        for (const b of scene.buildings) {
            const wall = c.createLinearGradient(0, b.y, 0, GROUND);
            wall.addColorStop(0, '#0f1d3d'); wall.addColorStop(1, '#091126');
            c.fillStyle = wall; c.fillRect(b.x, b.y, b.w, GROUND - b.y);
            c.strokeStyle = 'rgba(87, 241, 227, 0.34)'; c.lineWidth = 1.5; c.strokeRect(b.x + 0.75, b.y + 0.75, b.w - 1.5, GROUND - b.y);
            const cols = Math.max(3, Math.floor(b.w / 20)), step = (b.w - 16) / cols;
            for (let row = 0; b.y + 12 + row * 17 < GROUND - 14; row++) for (let col = 0; col < cols; col++) {
                const r = hash(b.index * 71 + row * 13 + col * 3), y = b.y + 12 + row * 17, below = y > b.y + b.face;
                if (r < 0.42) continue;
                c.fillStyle = below && r > 0.8 ? 'rgba(255, 206, 132, 0.62)' : r > 0.72 ? 'rgba(120, 205, 245, 0.17)' : 'rgba(120, 205, 245, 0.08)';
                c.fillRect(b.x + 8 + col * step + step * 0.22, y, step * 0.5, 8);
            }
        }
        for (const s of scene.items) if (!s.lit) { c.strokeStyle = 'rgba(130, 170, 205, 0.34)'; c.lineWidth = 1; box(c, s.x, s.y, s.w, s.h, 2); c.stroke(); }
        const street = c.createLinearGradient(0, GROUND, 0, HEIGHT);
        street.addColorStop(0, '#0a1230'); street.addColorStop(1, '#050a18');
        c.fillStyle = street; c.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);
        c.fillStyle = 'rgba(87, 241, 227, 0.75)'; c.fillRect(0, GROUND, WIDTH, 2);

        c.textBaseline = 'alphabetic'; c.textAlign = 'left';
        c.fillStyle = '#57f1e3'; c.font = `700 19px ${FONT}`; c.fillText(text.kicker || '', MARGIN, 58);
        c.fillStyle = '#f4fbff'; c.font = `800 44px ${FONT}`; c.fillText(text.title || '', MARGIN, 108);
        c.fillStyle = '#ffd875'; c.font = `700 23px ${FONT}`; c.fillText(text.stats || '', MARGIN, 146);
        c.fillStyle = 'rgba(214, 232, 246, 0.86)'; c.font = `600 18px ${FONT}`; c.fillText('餘光登樓 AFTERGLOW', MARGIN, 606);
        c.textAlign = 'right'; c.fillText('CashArcade', WIDTH - MARGIN, 606); c.textAlign = 'left';
    }

    function glowSign(c, s) {
        const [tube, core] = COLORS[s.kind];
        c.save();
        c.shadowColor = tube; c.shadowBlur = 20; c.strokeStyle = tube; c.lineWidth = 3;
        box(c, s.x, s.y, s.w, s.h, 3); c.stroke(); c.stroke();
        c.shadowBlur = 0; c.globalAlpha = 0.3; c.fillStyle = tube; c.fill(); c.globalAlpha = 1;
        c.strokeStyle = core; c.lineWidth = 1; c.stroke();
        // 街道上的倒影
        c.globalAlpha = 0.16; c.fillStyle = tube; c.fillRect(s.x + s.w * 0.1, GROUND + 6 + (s.at % 5) * 9, s.w * 0.8, 3);
        c.restore();
    }

    function arc(c, a, b) {
        c.save();
        c.shadowColor = '#ffe394'; c.shadowBlur = 8; c.strokeStyle = 'rgba(255, 236, 178, 0.72)'; c.lineWidth = 1.8;
        c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo((a.x + b.x) / 2, Math.min(a.y, b.y) - 16, b.x, b.y); c.stroke();
        c.restore();
    }

    // 逐步點亮：progress 0→1 由低到高。只畫新增的部分，所以每一格都很便宜。
    function painter(c, scene, text) {
        let items = 0, steps = 0;
        const lit = scene.items.filter(s => s.lit);
        backdrop(c, scene, text);
        return {
            get done() { return items >= lit.length && steps >= scene.path.length; },
            draw(progress) {
                const t = Math.max(0, Math.min(1, progress));
                for (const end = Math.round(lit.length * t); items < end; items++) glowSign(c, lit[items]);
                for (const end = Math.round(scene.path.length * t); steps < end; steps++) {
                    const a = scene.path[steps - 1], b = scene.path[steps];
                    if (a && a.building === b.building) arc(c, a, b);
                    c.fillStyle = b.perfect ? '#ffe394' : '#dffcff';
                    c.beginPath(); c.arc(b.x, b.y - 2, b.perfect ? 3.4 : 2.2, 0, Math.PI * 2); c.fill();
                }
            },
        };
    }

    const api = Object.freeze({ WIDTH, HEIGHT, MAX_BUILDINGS, layout, painter });
    root.AfterglowSkyline = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
