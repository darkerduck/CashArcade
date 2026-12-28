/* Afterglow: Neon Vector 2D Canvas renderer. Read-only with respect to game state; safe on minimal mock contexts. */
(function (root) {
    'use strict';

    const engineMod = root.AfterglowEngine || (typeof require === 'function' ? require('./engine.js') : null);
    const W = engineMod?.W ?? 420;
    const VIEW_H = engineMod?.VIEW_H ?? 680;
    const WALL = engineMod?.WALL ?? 14;
    const R = engineMod?.R ?? 10;
    const SIGN_H = engineMod?.SIGN_H ?? 24;
    const GLOW = engineMod?.GLOW ?? 1.2;
    const RING_MIN = engineMod?.RING_MIN ?? 76;
    const MAX_CHARGE = engineMod?.MAX_CHARGE ?? 3;
    const FLICKER_WARN_START = 0.32;
    const FLICKER_OUT_START = 0.42;
    const TAU = Math.PI * 2;
    const CULL_PAD = 40;
    const PIP_OFFSETS = Object.freeze([
        Object.freeze([-10, 17]),
        Object.freeze([0, 20]),
        Object.freeze([10, 17]),
    ]);

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    const DARK = Object.freeze({
        skyTop: '#040814',
        skyMid: '#091229',
        skyBot: '#131836',
        cityFar: '#0b1429',
        cityNear: '#0f1b36',
        windowA: 'rgba(110, 210, 255, 0.14)',
        windowB: 'rgba(255, 198, 130, 0.12)',
        wallBg: '#091124',
        wallEdge: 'rgba(87, 241, 227, 0.28)',
        tick: 'rgba(130, 178, 212, 0.24)',
        junction: 'rgba(87, 241, 227, 0.12)',
        groundFill: '#0e2239',
        groundLine: '#57f1e3',
        goalLine: '#ffd875',
        goalGlow: 'rgba(255, 216, 117, 0.28)',
        darkPlainStroke: 'rgba(116, 174, 206, 0.48)',
        darkPlainFill: 'rgba(16, 30, 54, 0.36)',
        darkPlainGlyph: 'rgba(116, 174, 206, 0.36)',
        litPlainFill: 'rgba(18, 72, 92, 0.88)',
        litPlainTube: '#57f1e3',
        litPlainCore: '#e8ffff',
        darkDangerStroke: 'rgba(224, 102, 134, 0.56)',
        darkDangerFill: 'rgba(48, 16, 30, 0.36)',
        darkDangerStripe: 'rgba(224, 102, 134, 0.30)',
        litDangerFill: 'rgba(110, 20, 48, 0.90)',
        litDangerTube: '#ff4d7a',
        litDangerCore: '#ffe4ec',
        darkArrowStroke: 'rgba(255, 200, 87, 0.56)',
        darkArrowFill: 'rgba(56, 38, 12, 0.36)',
        darkArrowGlyph: 'rgba(255, 200, 87, 0.62)',
        litArrowFill: 'rgba(98, 64, 14, 0.88)',
        litArrowTube: '#ffc857',
        litArrowCore: '#fff6dc',
        darkFlickerStroke: 'rgba(230, 168, 255, 0.54)',
        darkFlickerFill: 'rgba(44, 20, 62, 0.36)',
        darkFlickerGlyph: 'rgba(230, 168, 255, 0.48)',
        litFlickerFill: 'rgba(72, 30, 102, 0.88)',
        litFlickerTube: '#e6a8ff',
        litFlickerCore: '#fcf0ff',
        darkToggleStroke: 'rgba(125, 255, 155, 0.52)',
        darkToggleFill: 'rgba(14, 44, 28, 0.36)',
        darkToggleText: 'rgba(162, 245, 184, 0.78)',
        litToggleFill: 'rgba(16, 82, 46, 0.90)',
        litToggleTube: '#7dff9b',
        litToggleCore: '#ebfff0',
        toggleOpenInk: '#06210f',
        darkTransStroke: 'rgba(127, 176, 255, 0.56)',
        darkTransFill: 'rgba(16, 34, 68, 0.34)',
        darkTransGlyph: 'rgba(127, 176, 255, 0.54)',
        litTransFill: 'rgba(22, 58, 114, 0.88)',
        litTransTube: '#7fb0ff',
        litTransCore: '#eef5ff',
        moth: '#ffe9c2',
        mothDot: '#fff6df',
        film: '#ffe394',
        filmFill: 'rgba(30, 22, 10, 0.78)',
        popupPerfect: '#8ef7ff',
        popupFilm: '#ffe394',
        tapRing: '#6cf3ff',
        tapFill: 'rgba(87, 241, 227, 0.10)',
        holdRing: '#ffcf73',
        holdFill: 'rgba(255, 207, 115, 0.11)',
        sparkCore: '#ffffff',
        sparkMid: '#ffe29a',
        sparkOuter: '#57f1e3',
        dawnCrest: '#fff0c8',
        dawnTop: '#ff9666',
        dawnMid: '#ff5d85',
        dawnBot: '#6e1d4a',
    });

    const LIGHT = Object.freeze({
        skyTop: '#d7e6f5',
        skyMid: '#e8f1fa',
        skyBot: '#f5eae2',
        cityFar: '#c6d8ea',
        cityNear: '#b7cde2',
        windowA: 'rgba(255, 255, 255, 0.48)',
        windowB: 'rgba(12, 110, 138, 0.16)',
        wallBg: '#bfd2e4',
        wallEdge: 'rgba(0, 125, 146, 0.38)',
        tick: 'rgba(48, 86, 114, 0.28)',
        junction: 'rgba(0, 125, 146, 0.14)',
        groundFill: '#b5cada',
        groundLine: '#007d92',
        goalLine: '#b87400',
        goalGlow: 'rgba(184, 116, 0, 0.16)',
        darkPlainStroke: 'rgba(44, 88, 116, 0.54)',
        darkPlainFill: 'rgba(255, 255, 255, 0.42)',
        darkPlainGlyph: 'rgba(44, 88, 116, 0.44)',
        litPlainFill: 'rgba(0, 135, 132, 0.20)',
        litPlainTube: '#007f80',
        litPlainCore: '#004d54',
        darkDangerStroke: 'rgba(182, 42, 78, 0.58)',
        darkDangerFill: 'rgba(255, 232, 238, 0.48)',
        darkDangerStripe: 'rgba(182, 42, 78, 0.30)',
        litDangerFill: 'rgba(204, 34, 78, 0.22)',
        litDangerTube: '#c81e52',
        litDangerCore: '#7f0c32',
        darkArrowStroke: 'rgba(122, 73, 0, 0.58)',
        darkArrowFill: 'rgba(255, 245, 224, 0.52)',
        darkArrowGlyph: 'rgba(122, 73, 0, 0.68)',
        litArrowFill: 'rgba(122, 73, 0, 0.18)',
        litArrowTube: '#7a4900',
        litArrowCore: '#5c3600',
        darkFlickerStroke: 'rgba(125, 43, 166, 0.58)',
        darkFlickerFill: 'rgba(248, 236, 255, 0.50)',
        darkFlickerGlyph: 'rgba(125, 43, 166, 0.58)',
        litFlickerFill: 'rgba(125, 43, 166, 0.18)',
        litFlickerTube: '#7d2ba6',
        litFlickerCore: '#521472',
        darkToggleStroke: 'rgba(18, 90, 48, 0.58)',
        darkToggleFill: 'rgba(235, 250, 240, 0.52)',
        darkToggleText: '#125a30',
        litToggleFill: 'rgba(18, 90, 48, 0.18)',
        litToggleTube: '#125a30',
        litToggleCore: '#0b4222',
        darkTransStroke: 'rgba(26, 79, 159, 0.60)',
        darkTransFill: 'rgba(232, 241, 255, 0.52)',
        darkTransGlyph: 'rgba(26, 79, 159, 0.62)',
        litTransFill: 'rgba(26, 79, 159, 0.20)',
        litTransTube: '#1a4f9f',
        litTransCore: '#10356e',
        moth: '#6b4a1c',
        mothDot: '#8a5d1c',
        film: '#6e4e00',
        filmFill: 'rgba(255, 249, 230, 0.82)',
        popupPerfect: '#005b66',
        popupFilm: '#6e4e00',
        tapRing: '#00819c',
        tapFill: 'rgba(0, 129, 156, 0.10)',
        holdRing: '#b86800',
        holdFill: 'rgba(184, 104, 0, 0.10)',
        sparkCore: '#ffffff',
        sparkMid: '#ffae33',
        sparkOuter: '#00819c',
        dawnCrest: '#fff4d6',
        dawnTop: '#f57e4c',
        dawnMid: '#df4a72',
        dawnBot: '#8b2450',
    });

    const SKY_STOPS_DARK = [[0, DARK.skyTop], [0.58, DARK.skyMid], [1, DARK.skyBot]];
    const SKY_STOPS_LIGHT = [[0, LIGHT.skyTop], [0.58, LIGHT.skyMid], [1, LIGHT.skyBot]];
    const GOAL_STOPS_DARK = [[0, 'rgba(255, 216, 117, 0)'], [1, DARK.goalGlow]];
    const DAWN_STOPS_DARK = [[0, DARK.dawnTop], [0.35, DARK.dawnMid], [1, DARK.dawnBot]];
    const DAWN_STOPS_LIGHT = [[0, LIGHT.dawnTop], [0.35, LIGHT.dawnMid], [1, LIGHT.dawnBot]];
    const DAWN_CREST_STOPS = [[0, 'rgba(255, 178, 120, 0)'], [1, 'rgba(255, 224, 168, 0.55)']];

    // Deterministic continuous cityscape silhouettes (no modulo wrap; smoothly recede as spark climbs)
    const BUILDINGS_FAR = [
        [20, 44, 380], [72, 56, 470], [138, 48, 410], [198, 62, 520],
        [272, 50, 440], [332, 64, 495],
    ];
    const BUILDINGS_NEAR = [
        [14, 38, 280], [64, 46, 360], [160, 42, 315], [228, 52, 405],
        [308, 44, 340], [362, 44, 295],
    ];

    const LIGHT_RGB = Object.freeze({
        plain: '87,241,227',
        danger: '255,82,126',
        arrow: '255,200,87',
        flicker: '230,168,255',
        toggle: '125,255,155',
        transformer: '127,176,255',
    });

    const LIGHT_SPARK_COLOR = Object.freeze({
        plain: '#8ef7ff',
        danger: '#ff688f',
        arrow: '#ffc857',
        flicker: '#e6a8ff',
        toggle: '#7dff9b',
        transformer: '#7fb0ff',
    });

    function safeRadialGlow(c, x, y, r, inner, mid = null) {
        if (!(r > 0)) return;
        const g = c.createRadialGradient?.(x, y, 0, x, y, r);
        if (!g || typeof g.addColorStop !== 'function') return;
        g.addColorStop(0, inner);
        if (mid) g.addColorStop(0.45, mid);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
    }

    function safeLinearGrad(c, x0, y0, x1, y1, stops, fallback) {
        const g = c.createLinearGradient?.(x0, y0, x1, y1);
        if (!g || typeof g.addColorStop !== 'function') return fallback;
        for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
        return g;
    }

    function roundedRect(c, x, y, w, h, r = 5) {
        c.beginPath();
        if (typeof c.roundRect === 'function') {
            c.roundRect(x, y, w, h, r);
        } else {
            const rr = Math.min(r, w / 2, h / 2);
            c.moveTo(x + rr, y);
            c.lineTo(x + w - rr, y);
            c.lineTo(x + w, y + rr);
            c.lineTo(x + w, y + h - rr);
            c.lineTo(x + w - rr, y + h);
            c.lineTo(x + rr, y + h);
            c.lineTo(x, y + h - rr);
            c.lineTo(x, y + rr);
            c.closePath();
        }
    }

    class Renderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.cameraY = 0;
            this.anchorY = 0;
            this.emptyFlash = 0;
            this.clock = 0;
            this.last = 0;
            this.theme = 'dark';
            // Fixed ring buffer of spark positions to avoid per-frame allocations
            this.trailX = new Float32Array(10);
            this.trailY = new Float32Array(10);
            this.trailLen = 0;
            this.lights = [];
            const FX = root.CashArcadeFX;
            this.worldFx = FX?.createFx({ maxParticles: 260 }) ?? null;
            this.screenFx = FX?.createFx({ maxShake: 10 }) ?? null;
        }

        get busy() {
            return Boolean(this.worldFx?.busy || this.screenFx?.busy || this.lights.length || this.emptyFlash > 0);
        }

        timeScale() {
            return this.screenFx?.timeScale?.() ?? 1;
        }

        setTheme(theme) {
            this.theme = theme === 'light' ? 'light' : 'dark';
        }

        reset() {
            this.cameraY = 0;
            this.anchorY = 0;
            this.emptyFlash = 0;
            this.trailLen = 0;
            this.lights.length = 0;
            this.worldFx?.clear();
            this.screenFx?.clear();
        }

        addLight(x, y, rgb, radius, alpha, life) {
            this.lights.push({ x, y, rgb, radius, alpha, life, max: life });
            if (this.lights.length > 16) this.lights.shift();
        }

        event(ev, game = null) {
            if (!ev) return;
            const wx = ev.x ?? W / 2;
            const wy = ev.y ?? 0;
            // Convert world point to virtual y-down space for worldFx (negated worldY)
            const fy = -wy;
            const w = this.worldFx, s = this.screenFx;
            const p = this.theme === 'light' ? LIGHT : DARK;

            if (ev.type === 'land') {
                this.anchorY = Math.max(0, (ev.y ?? R) - R);
                const isPerfect = Boolean(ev.perfect);
                const ringSize = isPerfect ? 48 : 32;
                this.addLight(wx, wy, isPerfect ? '255,228,136' : '110,245,255', isPerfect ? 96 : 75, isPerfect ? 0.46 : 0.36, 0.26);
                w?.burst(wx, fy, { kind: 'spark', color: isPerfect ? '#ffe394' : '#84f6ff', count: isPerfect ? 14 : 10, speed: isPerfect ? 190 : 165, life: 0.34, size: 2, angle: -Math.PI / 2, spread: Math.PI * 0.9, gravity: 280 });
                w?.burst(wx, fy, { kind: 'ring', color: isPerfect ? '#ffe394' : '#57f1e3', size: ringSize, life: isPerfect ? 0.30 : 0.24 });

                if (isPerfect) {
                    const label = ev.combo >= 2 ? `完美 ×${ev.combo}` : '完美';
                    w?.popup(wx, fy - 18, label, { color: p.popupPerfect, size: 15, life: 0.6, rise: 34 });
                }
                if (ev.kind === 'arrow') {
                    const dir = ev.dir || game?.signs?.[ev.signId]?.dir || 'up';
                    const angle = dir === 'left' ? Math.PI : dir === 'right' ? 0 : -Math.PI / 2;
                    w?.burst(wx, fy, { kind: 'spark', color: '#ffc857', count: 12, speed: 250, life: 0.40, size: 2.2, angle, spread: 0.55, gravity: 120 });
                }
            } else if (ev.type === 'film') {
                this.addLight(wx, wy, '255,227,148', 130, 0.52, 0.38);
                w?.burst(wx, fy, { kind: 'spark', color: '#ffe394', count: 16, speed: 210, life: 0.48, size: 2.2 });
                w?.burst(wx, fy, { kind: 'ring', color: '#ffe394', size: 46, life: 0.34 });
                w?.popup(wx, fy - 16, game?.level?.endless ? '日出推遠' : `底片 ${ev.count ?? 1}/3`, { color: p.popupFilm, size: 15, life: 0.72, rise: 36 });
            } else if (ev.type === 'unlight') {
                w?.burst(wx, fy, { kind: 'ring', color: '#9eb4c8', size: 36, life: 0.26 });
                w?.burst(wx, fy, { kind: 'spark', color: '#9eb4c8', count: 5, speed: 95, life: 0.28, size: 1.8 });
            } else if (ev.type === 'moth') {
                w?.burst(wx, fy, { kind: 'spark', color: '#ffe9c2', count: 4, speed: 68, life: 0.26, size: 1.5 });
            } else if (ev.type === 'empty') {
                this.emptyFlash = 0.24;
                w?.burst(wx, fy, { kind: 'spark', color: '#8eaac4', count: 5, speed: 70, life: 0.22, size: 1.5 });
            } else if (ev.type === 'bump') {
                this.addLight(wx, wy, '255,190,115', 90, 0.44, 0.26);
                w?.burst(wx, fy, { kind: 'spark', color: '#ffcb80', count: 12, speed: 190, life: 0.36, size: 2.2, angle: Math.PI / 2, spread: Math.PI * 0.85 });
                s?.shake(0.28);
            } else if (ev.type === 'light') {
                const rgb = LIGHT_RGB[ev.kind] || LIGHT_RGB.plain;
                const sparkColor = LIGHT_SPARK_COLOR[ev.kind] || LIGHT_SPARK_COLOR.plain;
                this.addLight(wx, wy, rgb, 110, 0.42, 0.32);
                w?.burst(wx, fy, { kind: 'spark', color: sparkColor, count: 7, speed: 120, life: 0.30, size: 1.8 });
            } else if (ev.type === 'hurt') {
                this.addLight(wx, wy, '255,70,104', 170, 0.72, 0.50);
                w?.burst(wx, fy, { kind: 'shard', color: '#ff527e', count: 18, speed: 260, life: 0.58, size: 2.4 });
                w?.burst(wx, fy, { kind: 'ring', color: '#ff4d7a', size: 84, life: 0.40 });
                s?.flash('#ff3e6b', 0.30, 0.26);
                s?.shake(0.58);
                s?.hitStop(0.06);
            } else if (ev.type === 'cleared') {
                this.addLight(wx, wy, '255,216,117', 240, 0.80, 0.90);
                w?.burst(wx, fy, { kind: 'spark', color: '#ffe394', count: 28, speed: 290, life: 0.85, size: 2.5 });
                w?.burst(wx, fy, { kind: 'ring', color: '#57f1e3', size: 160, life: 0.65 });
                s?.flash('#ffe6a0', 0.16, 0.30);
            } else if (ev.type === 'lost') {
                this.addLight(wx, wy, '255,112,92', 190, 0.68, 0.65);
                w?.burst(wx, fy, { kind: 'shard', color: '#ff8a6b', count: 22, speed: 240, life: 0.72, size: 2.4 });
                s?.flash('#ff5c5c', 0.26, 0.32);
                s?.shake(0.52);
            }
        }

        _drawGlyph(c, kind, glyph, cx, cy, color, lineWidth) {
            c.save();
            c.strokeStyle = color;
            c.fillStyle = color;
            c.lineWidth = lineWidth;
            c.lineCap = 'round';
            c.lineJoin = 'round';
            if (kind === 'danger') {
                c.beginPath();
                c.moveTo(cx, cy - 5.5);
                c.lineTo(cx + 6.5, cy);
                c.lineTo(cx, cy + 5.5);
                c.lineTo(cx - 6.5, cy);
                c.closePath();
                c.stroke();
                c.beginPath();
                c.arc(cx, cy, 1.8, 0, TAU);
                c.fill();
            } else if (glyph === 'circle') {
                c.beginPath();
                c.arc(cx, cy, 5.5, 0, TAU);
                c.stroke();
                c.beginPath();
                c.arc(cx, cy, 2, 0, TAU);
                c.fill();
            } else if (glyph === 'moon') {
                c.beginPath();
                c.arc(cx, cy, 5.6, 0.35 * Math.PI, 1.75 * Math.PI, false);
                c.arc(cx + 2.6, cy - 1.1, 4.4, 1.55 * Math.PI, 0.52 * Math.PI, true);
                c.closePath();
                c.stroke();
            } else if (glyph === 'cup') {
                c.beginPath();
                c.moveTo(cx - 5.5, cy - 4);
                c.lineTo(cx - 4, cy + 4);
                c.lineTo(cx + 4, cy + 4);
                c.lineTo(cx + 5.5, cy - 4);
                c.closePath();
                c.stroke();
                c.beginPath();
                c.arc(cx + 5.5, cy - 0.5, 2.5, -Math.PI / 2, Math.PI / 2);
                c.stroke();
            } else {
                c.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = i * Math.PI / 4 - Math.PI / 2;
                    const rad = i % 2 === 0 ? 6.2 : 2.3;
                    const px = cx + Math.cos(a) * rad;
                    const py = cy + Math.sin(a) * rad;
                    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
                }
                c.closePath();
                c.stroke();
            }
            c.restore();
        }

        _drawDangerPattern(c, x, y, w, h, stripeColor, barbColor, alpha) {
            c.save();
            c.globalAlpha = alpha;
            c.strokeStyle = stripeColor;
            c.lineWidth = 1.6;
            c.beginPath();
            const step = 14;
            for (let sx = x + 6; sx < x + w - 4; sx += step) {
                const x1 = sx;
                const x2 = Math.min(x + w - 3, sx + 9);
                const dy = (x2 - x1) / 9 * (h - 6);
                c.moveTo(x1, y + h - 3);
                c.lineTo(x2, y + h - 3 - dy);
            }
            c.stroke();

            // Corner triangular barbs (clear shape cue for grayscale/color-blind readability)
            c.fillStyle = barbColor;
            const b = 5;
            c.beginPath();
            c.moveTo(x + 4, y); c.lineTo(x + 4 + b, y - b); c.lineTo(x + 4 + b * 2, y);
            c.moveTo(x + w - 4, y); c.lineTo(x + w - 4 - b, y - b); c.lineTo(x + w - 4 - b * 2, y);
            c.moveTo(x + 4, y + h); c.lineTo(x + 4 + b, y + h + b); c.lineTo(x + 4 + b * 2, y + h);
            c.moveTo(x + w - 4, y + h); c.lineTo(x + w - 4 - b, y + h + b); c.lineTo(x + w - 4 - b * 2, y + h);
            c.closePath();
            c.fill();
            c.restore();
        }

        // Arrow chevrons fill the entire sign face; direction is legible both dark and lit.
        _drawArrowChevrons(c, sx, topY, sw, sh, dir, color, lit, reduced) {
            const cy = topY + sh / 2;
            c.save();
            roundedRect(c, sx + 2, topY + 2, sw - 4, sh - 4, 3);
            c.clip?.();
            c.strokeStyle = color;
            c.lineWidth = lit ? 2.0 : 1.5;
            c.lineCap = 'round';
            c.lineJoin = 'round';
            c.beginPath();
            if (dir === 'up') {
                const colStep = 20;
                const rowStep = 12;
                const shift = lit && !reduced ? (this.clock * 40) % rowStep : 0;
                const startX = sx + ((sw % colStep) / 2) + colStep * 0.5;
                for (let x = startX; x < sx + sw - 4; x += colStep) {
                    for (let y = topY + 4 - shift; y <= topY + sh + rowStep; y += rowStep) {
                        c.moveTo(x - 6, y + 3.5);
                        c.lineTo(x, y - 3.5);
                        c.lineTo(x + 6, y + 3.5);
                    }
                }
            } else {
                const step = 15;
                const flow = lit && !reduced ? (this.clock * 40) % step : 0;
                const offset = dir === 'left' ? -flow : flow;
                const sgn = dir === 'left' ? -1 : 1;
                for (let x = sx - step + offset; x <= sx + sw + step; x += step) {
                    c.moveTo(x - sgn * 4.5, cy - 5.5);
                    c.lineTo(x + sgn * 3.5, cy);
                    c.lineTo(x - sgn * 4.5, cy + 5.5);
                }
            }
            c.stroke();
            c.restore();
        }

        // Flicker tube outline with explicit gaps on left and right ends + broken center filament.
        _strokeFlickerFrame(c, sx, topY, sw, sh) {
            const r = 5;
            const cy = topY + sh / 2;
            const gap = 4.5;
            c.beginPath();
            // Top half: left side up -> top rail -> right side down to gap
            c.moveTo(sx, cy - gap);
            c.lineTo(sx, topY + r);
            c.lineTo(sx + r, topY);
            c.lineTo(sx + sw - r, topY);
            c.lineTo(sx + sw, topY + r);
            c.lineTo(sx + sw, cy - gap);
            // Bottom half: right side from gap down -> bottom rail -> left side up to gap
            c.moveTo(sx + sw, cy + gap);
            c.lineTo(sx + sw, topY + sh - r);
            c.lineTo(sx + sw - r, topY + sh);
            c.lineTo(sx + r, topY + sh);
            c.lineTo(sx, topY + sh - r);
            c.lineTo(sx, cy + gap);
            c.stroke();
        }

        _drawBrokenFilament(c, cx, cy, color, lineWidth) {
            c.save();
            c.strokeStyle = color;
            c.lineWidth = lineWidth;
            c.lineCap = 'round';
            c.lineJoin = 'round';
            c.beginPath();
            // Left broken filament segment
            c.moveTo(cx - 14, cy);
            c.lineTo(cx - 9, cy - 4.5);
            c.lineTo(cx - 5, cy + 4);
            c.lineTo(cx - 2.2, cy - 1.5);
            // Small open break in center, then right filament segment
            c.moveTo(cx + 2.2, cy + 1.5);
            c.lineTo(cx + 5, cy - 4);
            c.lineTo(cx + 9, cy + 4.5);
            c.lineTo(cx + 14, cy);
            c.stroke();
            // Tiny contact sparks at the break tips
            c.fillStyle = color;
            c.beginPath();
            c.arc(cx - 2, cy - 1.5, 1.3, 0, TAU);
            c.arc(cx + 2, cy + 1.5, 1.3, 0, TAU);
            c.fill();
            c.restore();
        }

        // Transformer: thick 3.5px top beam, short left/right corner legs, NO bottom line (pass-through from below).
        _drawTransformerSign(c, sx, topY, sw, sh, p, lit, fade, light) {
            const cx = sx + sw / 2, cy = topY + sh / 2;
            c.save();
            if (lit && !light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                safeRadialGlow(c, cx, cy, Math.max(sw * 0.56, 56), `rgba(127, 176, 255, ${(0.24 * fade).toFixed(3)})`);
                c.restore();
            }

            c.globalAlpha = lit ? fade : 1;
            // Open-bottom translucent body fill (no bottom border!)
            c.fillStyle = lit ? p.litTransFill : p.darkTransFill;
            c.fillRect(sx, topY + 2, sw, sh - 2);

            const tube = lit ? p.litTransTube : p.darkTransStroke;
            const glyphColor = lit ? p.litTransCore : p.darkTransGlyph;

            // Left & right side rails + short feet extending below corners (NO line across bottom!)
            c.strokeStyle = tube;
            c.lineWidth = lit ? 2.2 : 1.5;
            if (!lit) c.setLineDash([5, 3]);
            c.beginPath();
            // Left vertical + short foot
            c.moveTo(sx, topY + 2);
            c.lineTo(sx, topY + sh + 4);
            c.moveTo(sx - 2, topY + sh + 4);
            c.lineTo(sx + 7, topY + sh + 4);
            // Right vertical + short foot
            c.moveTo(sx + sw, topY + 2);
            c.lineTo(sx + sw, topY + sh + 4);
            c.moveTo(sx + sw - 7, topY + sh + 4);
            c.lineTo(sx + sw + 2, topY + sh + 4);
            c.stroke();
            c.setLineDash([]);

            // Top solid thick landing rail (3.5px)
            if (lit) {
                c.strokeStyle = tube;
                c.lineWidth = 6.5;
                c.globalAlpha = fade * (light ? 0.24 : 0.38);
                c.beginPath();
                c.moveTo(sx, topY + 1.5);
                c.lineTo(sx + sw, topY + 1.5);
                c.stroke();
                c.globalAlpha = fade;
            }
            c.strokeStyle = tube;
            c.lineWidth = 3.5;
            if (!lit) c.setLineDash([7, 4]);
            c.beginPath();
            c.moveTo(sx, topY + 1.5);
            c.lineTo(sx + sw, topY + 1.5);
            c.stroke();
            c.setLineDash([]);

            if (lit) {
                c.strokeStyle = p.litTransCore;
                c.lineWidth = 1.1;
                c.beginPath();
                c.moveTo(sx + 4, topY + 1.5);
                c.lineTo(sx + sw - 4, topY + 1.5);
                c.stroke();
            }

            // Center lightning bolt
            c.fillStyle = glyphColor;
            c.strokeStyle = glyphColor;
            c.lineWidth = 1.2;
            c.lineJoin = 'round';
            c.beginPath();
            c.moveTo(cx + 2, cy - 6.5);
            c.lineTo(cx - 4.5, cy + 0.5);
            c.lineTo(cx + 0.3, cy + 0.5);
            c.lineTo(cx - 2, cy + 6.8);
            c.lineTo(cx + 4.8, cy - 0.8);
            c.lineTo(cx, cy - 0.8);
            c.closePath();
            c.fill();
            c.restore();
        }

        _drawSign(c, sign, topY, p, light, reduced, solid) {
            const sx = sign.x, sw = sign.w, sh = SIGN_H;
            const cx = sx + sw / 2, cy = topY + sh / 2;
            const kind = sign.kind;
            const lit = sign.glow > 0;

            // Transformer uses its own open-bottom silhouette
            if (kind === 'transformer') {
                // Slow 2s breathing glow (±10%) when lit; static when reducedMotion
                const fade = lit ? (reduced ? 1 : 0.9 + 0.1 * Math.sin(this.clock * Math.PI + sign.id)) : 1;
                this._drawTransformerSign(c, sx, topY, sw, sh, p, lit, fade, light);
                return;
            }

            // Flicker power-outage state (glow > 0 but isSolid === false): dashed 0.35 alpha, no glow halo
            const flickerOut = kind === 'flicker' && lit && !solid;
            if (!lit || flickerOut) {
                c.save();
                if (flickerOut) c.globalAlpha = 0.35;
                if (kind === 'flicker') {
                    roundedRect(c, sx, topY, sw, sh, 5);
                    c.fillStyle = p.darkFlickerFill;
                    c.fill();
                    c.strokeStyle = p.darkFlickerStroke;
                    c.lineWidth = 1.5;
                    c.setLineDash([6, 4]);
                    this._strokeFlickerFrame(c, sx, topY, sw, sh);
                    c.setLineDash([]);
                    this._drawBrokenFilament(c, cx, cy, p.darkFlickerGlyph, 1.4);
                } else {
                    roundedRect(c, sx, topY, sw, sh, 5);
                    c.fillStyle = kind === 'danger' ? p.darkDangerFill
                        : kind === 'arrow' ? p.darkArrowFill
                        : kind === 'toggle' ? p.darkToggleFill
                        : p.darkPlainFill;
                    c.fill();
                    c.strokeStyle = kind === 'danger' ? p.darkDangerStroke
                        : kind === 'arrow' ? p.darkArrowStroke
                        : kind === 'toggle' ? p.darkToggleStroke
                        : p.darkPlainStroke;
                    c.lineWidth = 1.4;
                    c.setLineDash([6, 4]);
                    c.stroke();
                    c.setLineDash([]);
                    if (kind === 'danger') {
                        this._drawDangerPattern(c, sx, topY, sw, sh, p.darkDangerStripe, p.darkDangerStroke, 0.85);
                        this._drawGlyph(c, kind, sign.glyph, cx, cy, p.darkDangerStroke, 1.3);
                    } else if (kind === 'arrow') {
                        this._drawArrowChevrons(c, sx, topY, sw, sh, sign.dir || 'up', p.darkArrowGlyph, false, reduced);
                    } else if (kind === 'toggle') {
                        c.fillStyle = p.darkToggleText;
                        c.font = '700 11px ui-monospace, SFMono-Regular, Consolas, monospace';
                        c.textAlign = 'center';
                        c.textBaseline = 'middle';
                        c.fillText?.('CLOSED', cx, cy + 0.5);
                    } else {
                        this._drawGlyph(c, kind, sign.glyph, cx, cy, p.darkPlainGlyph, 1.3);
                    }
                }
                c.restore();
                return;
            }

            // Lit sign fade calculation:
            // - toggle never fades
            // - flicker drops to 0.6 during 0.1s pre-outage warning (age 0.32..0.42)
            // - timed signs in last 0.3s use low-frequency (< 3 Hz) gentle pulse in [0.75, 1]
            let fade = 1;
            if (kind === 'flicker') {
                const age = GLOW - sign.glow;
                if (age >= FLICKER_WARN_START && age < FLICKER_OUT_START) {
                    fade = 0.6;
                } else if (sign.glow < 0.3) {
                    const k = clamp(sign.glow / 0.3, 0, 1);
                    const pulse = reduced ? 1 : (0.875 + 0.125 * Math.sin(this.clock * 15 + sign.id * 2.1));
                    fade = (0.35 + 0.65 * k) * pulse;
                }
            } else if (kind !== 'toggle' && sign.glow < 0.3) {
                const k = clamp(sign.glow / 0.3, 0, 1);
                const pulse = reduced ? 1 : (0.875 + 0.125 * Math.sin(this.clock * 15 + sign.id * 2.1));
                fade = (0.35 + 0.65 * k) * pulse;
            }

            const tube = kind === 'danger' ? p.litDangerTube
                : kind === 'arrow' ? p.litArrowTube
                : kind === 'flicker' ? p.litFlickerTube
                : kind === 'toggle' ? p.litToggleTube
                : p.litPlainTube;
            const core = kind === 'danger' ? p.litDangerCore
                : kind === 'arrow' ? p.litArrowCore
                : kind === 'flicker' ? p.litFlickerCore
                : kind === 'toggle' ? p.litToggleCore
                : p.litPlainCore;
            const fill = kind === 'danger' ? p.litDangerFill
                : kind === 'arrow' ? p.litArrowFill
                : kind === 'flicker' ? p.litFlickerFill
                : kind === 'toggle' ? p.litToggleFill
                : p.litPlainFill;
            const rgb = LIGHT_RGB[kind] || LIGHT_RGB.plain;

            c.save();
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                safeRadialGlow(c, cx, cy, Math.max(sw * 0.56, 56), `rgba(${rgb}, ${(0.25 * fade).toFixed(3)})`);
                c.restore();
            }

            c.globalAlpha = fade;
            roundedRect(c, sx, topY, sw, sh, 5);
            c.fillStyle = fill;
            c.fill();

            if (kind === 'flicker') {
                c.strokeStyle = tube;
                c.lineWidth = 4.2;
                c.globalAlpha = fade * (light ? 0.26 : 0.42);
                this._strokeFlickerFrame(c, sx, topY, sw, sh);
                c.globalAlpha = fade;
                c.lineWidth = 2.1;
                this._strokeFlickerFrame(c, sx, topY, sw, sh);
                this._drawBrokenFilament(c, cx, cy, core, 1.7);
            } else {
                c.strokeStyle = tube;
                c.lineWidth = 4.2;
                c.globalAlpha = fade * (light ? 0.26 : 0.42);
                c.stroke();

                c.globalAlpha = fade;
                c.lineWidth = 2.1;
                c.stroke();

                // Inner specular top rail (kept off full-face chevrons so arrows stay crisp)
                if (kind !== 'arrow') {
                    c.strokeStyle = light ? 'rgba(255, 255, 255, 0.65)' : core;
                    c.lineWidth = 1.0;
                    c.beginPath();
                    c.moveTo(sx + 6, topY + 3);
                    c.lineTo(sx + sw - 6, topY + 3);
                    c.stroke();
                }

                if (kind === 'danger') {
                    this._drawDangerPattern(c, sx, topY, sw, sh, light ? 'rgba(182, 42, 78, 0.45)' : 'rgba(255, 196, 212, 0.52)', tube, fade);
                    this._drawGlyph(c, kind, sign.glyph, cx, cy, core, 1.6);
                } else if (kind === 'arrow') {
                    this._drawArrowChevrons(c, sx, topY, sw, sh, sign.dir || 'up', core, true, reduced);
                } else if (kind === 'toggle') {
                    if (!light) {
                        roundedRect(c, cx - 19, cy - 7, 38, 14, 3);
                        c.fillStyle = tube;
                        c.fill();
                        c.fillStyle = p.toggleOpenInk;
                    } else {
                        c.fillStyle = core;
                    }
                    c.font = '700 11px ui-monospace, SFMono-Regular, Consolas, monospace';
                    c.textAlign = 'center';
                    c.textBaseline = 'middle';
                    c.fillText?.('OPEN', cx, cy + 0.5);
                } else {
                    this._drawGlyph(c, kind, sign.glyph, cx, cy, core, 1.6);
                }
            }
            c.restore();
        }

        _drawFilms(c, game, toY, p, light, reduced) {
            const films = game.level.films;
            if (!films || !films.length) return;
            const collected = game.films || [];
            c.save();
            for (let i = 0; i < films.length; i++) {
                if (collected.includes(i)) continue;
                const f = films[i];
                const baseY = toY(f.y);
                if (baseY < -CULL_PAD || baseY > VIEW_H + CULL_PAD) continue;
                const bob = reduced ? 0 : Math.sin(this.clock * 2.6 + i * 1.9) * 3;
                const fx = f.x;
                const fy = baseY + bob;

                if (!light) {
                    c.save();
                    c.globalCompositeOperation = 'lighter';
                    safeRadialGlow(c, fx, fy, 22, 'rgba(255, 227, 148, 0.26)');
                    c.restore();
                }

                // 18 x 14 film frame
                c.fillStyle = p.filmFill;
                c.fillRect(fx - 9, fy - 7, 18, 14);
                c.strokeStyle = p.film;
                c.lineWidth = 1.6;
                c.strokeRect(fx - 9, fy - 7, 18, 14);

                // 3 sprocket holes on left & right edges
                c.fillStyle = p.film;
                for (let h = 0; h < 3; h++) {
                    const hy = fy - 5 + h * 4;
                    c.fillRect(fx - 7.5, hy, 2, 2);
                    c.fillRect(fx + 5.5, hy, 2, 2);
                }

                // Center diamond
                c.beginPath();
                c.moveTo(fx, fy - 3.6);
                c.lineTo(fx + 3.6, fy);
                c.lineTo(fx, fy + 3.6);
                c.lineTo(fx - 3.6, fy);
                c.closePath();
                c.fill();
            }
            c.restore();
        }

        _drawMoths(c, game, toY, p, light, reduced) {
            const moths = game.moths;
            if (!moths || !moths.length) return;
            c.save();
            for (let k = 0; k < moths.length; k++) {
                const m = moths[k];
                const mx = m.x;
                const my = toY(m.y);
                if (my < -CULL_PAD || my > VIEW_H + CULL_PAD) continue;
                const perched = m.perch >= 0;
                const wingW = reduced ? 8
                    : perched ? 4
                    : (3 + 5 * (0.5 + 0.5 * Math.sin(this.clock * TAU * 8 + k * 1.3)));

                // Perched light-draining motes rising from the sign
                if (perched && !reduced) {
                    c.fillStyle = p.mothDot;
                    for (let d = 0; d < 3; d++) {
                        const t = (this.clock * 1.4 + k * 0.37 + d * 0.33) % 1;
                        const dx = mx + (d - 1) * 6 + Math.sin(t * TAU + d) * 2;
                        const dy = my + 3 - t * 22;
                        c.globalAlpha = (1 - t) * 0.85;
                        c.beginPath();
                        c.arc(dx, dy, 1.5, 0, TAU);
                        c.fill();
                    }
                    c.globalAlpha = 1;
                }

                // Two triangular wings + round body (~10px tall), constant brightness
                c.fillStyle = p.moth;
                c.beginPath();
                // Left wing
                c.moveTo(mx, my);
                c.lineTo(mx - wingW, my - 4.8);
                c.lineTo(mx - wingW * 0.72, my + 4.2);
                c.closePath();
                // Right wing
                c.moveTo(mx, my);
                c.lineTo(mx + wingW, my - 4.8);
                c.lineTo(mx + wingW * 0.72, my + 4.2);
                c.closePath();
                c.fill();

                c.fillStyle = light ? p.moth : p.mothDot;
                c.beginPath();
                c.arc(mx, my, 2.2, 0, TAU);
                c.fill();
            }
            c.restore();
        }

        render(game, options = {}) {
            const c = this.ctx;
            if (!c || !game) return;
            const light = options.theme === 'light';
            this.theme = light ? 'light' : 'dark';
            const reduced = Boolean(options.reducedMotion);
            const p = light ? LIGHT : DARK;

            const now = root.performance?.now?.() ?? 0;
            const dt = options.dt ?? (this.last ? clamp((now - this.last) / 1000, 0, 0.05) : 0);
            this.last = now;
            this.clock += dt;

            this.worldFx?.setReduced(reduced);
            this.screenFx?.setReduced(reduced);
            this.worldFx?.update(dt);
            this.screenFx?.update(dt);
            if (this.emptyFlash > 0) this.emptyFlash = Math.max(0, this.emptyFlash - dt);
            for (let i = this.lights.length - 1; i >= 0; i--) {
                this.lights[i].life -= dt;
                if (this.lights[i].life <= 0) this.lights.splice(i, 1);
            }

            // Crisp HiDPI backing resolution capped at 2x
            const dpr = Math.min(2, Number(root.devicePixelRatio) || 1);
            const rect = this.canvas.getBoundingClientRect?.();
            const cssH = rect?.height || VIEW_H;
            const targetRatio = clamp(Math.max(dpr, (cssH / VIEW_H) * dpr), 1, 2);
            const bw = Math.round(W * targetRatio), bh = Math.round(VIEW_H * targetRatio);
            if (typeof this.canvas.getBoundingClientRect === 'function' && (this.canvas.width !== bw || this.canvas.height !== bh)) {
                this.canvas.width = bw;
                this.canvas.height = bh;
            }
            const ratio = this.canvas.width ? this.canvas.width / W : 1;
            c.setTransform?.(ratio, 0, 0, ratio, 0, 0);

            // A3 & C1: Anchor camera to last landing height; smooth even in reducedMotion (never teleport on landing).
            if (game.state === 'ready' && game.time === 0) this.anchorY = 0;
            const maxCam = Math.max(0, game.level.goal - VIEW_H * 0.68);
            const fallingBelow = game.player.y < this.anchorY - 10;
            const rawTarget = fallingBelow
                ? (game.player.y - VIEW_H * 0.40)
                : Math.max(this.anchorY + 90 - VIEW_H * 0.40, game.player.y - VIEW_H * 0.72);
            const targetCam = clamp(rawTarget, 0, maxCam);
            if (game.state === 'ready' || game.time === 0) {
                this.cameraY = targetCam;
            } else {
                const rate = fallingBelow ? 10 : 6;
                const k = 1 - Math.exp(-dt * rate);
                this.cameraY += (targetCam - this.cameraY) * k;
            }
            const toY = worldY => VIEW_H - (worldY - this.cameraY);

            // Track spark ribbon trail in fixed Float32Arrays (zero per-frame allocations)
            if (game.state === 'running' && !reduced) {
                if (this.trailLen < 10) {
                    this.trailX[this.trailLen] = game.player.x;
                    this.trailY[this.trailLen] = game.player.y;
                    this.trailLen++;
                } else {
                    for (let i = 1; i < 10; i++) {
                        this.trailX[i - 1] = this.trailX[i];
                        this.trailY[i - 1] = this.trailY[i];
                    }
                    this.trailX[9] = game.player.x;
                    this.trailY[9] = game.player.y;
                }
            } else if (game.state === 'ready' || reduced) {
                this.trailLen = 0;
            }

            c.save();
            this.screenFx?.apply(c);

            // 1. Pre-dawn sky backdrop
            c.fillStyle = safeLinearGrad(c, 0, 0, 0, VIEW_H, light ? SKY_STOPS_LIGHT : SKY_STOPS_DARK, p.skyMid);
            c.fillRect(0, 0, W, VIEW_H);

            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                safeRadialGlow(c, W * 0.28, VIEW_H * 0.24, 190, 'rgba(32, 132, 172, 0.11)');
                safeRadialGlow(c, W * 0.76, VIEW_H * 0.62, 210, 'rgba(136, 58, 178, 0.10)');
                c.restore();
            }

            // 2. Continuous parallax nocturnal skyline silhouettes
            const farShift = this.cameraY * 0.08;
            for (let idx = 0; idx < BUILDINGS_FAR.length; idx++) {
                const b = BUILDINGS_FAR[idx];
                const bx = b[0], bw2 = b[1], bh2 = b[2];
                const topY = VIEW_H - bh2 + farShift;
                if (topY >= VIEW_H + 10) continue;
                c.fillStyle = p.cityFar;
                c.fillRect(bx, topY, bw2, VIEW_H - topY + 20);
                c.fillStyle = p.windowA;
                for (let r = 0; ; r++) {
                    const wy = topY + 14 + r * 18;
                    if (wy > VIEW_H - 6) break;
                    for (let col = 0; ; col++) {
                        const wx = bx + 7 + col * 12;
                        if (wx + 5 > bx + bw2 - 5) break;
                        if (((col * 7 + r * 11 + idx * 5) % 4) !== 0) c.fillRect(wx, wy, 5, 7);
                    }
                }
            }
            const nearShift = this.cameraY * 0.14;
            for (let idx = 0; idx < BUILDINGS_NEAR.length; idx++) {
                const b = BUILDINGS_NEAR[idx];
                const bx = b[0], bw2 = b[1], bh2 = b[2];
                const topY = VIEW_H - bh2 + nearShift;
                if (topY >= VIEW_H + 10) continue;
                c.fillStyle = p.cityNear;
                c.fillRect(bx, topY, bw2, VIEW_H - topY + 20);
                c.fillStyle = p.windowB;
                for (let r = 0; ; r++) {
                    const wy = topY + 16 + r * 20;
                    if (wy > VIEW_H - 6) break;
                    if (((idx * 5 + r * 7) % 3) === 0) c.fillRect(bx + 8, wy, bw2 - 16, 3);
                }
            }

            // 3. Elevation grid hairlines & left/right structural shaft walls
            const minLayer = Math.max(1, Math.floor(this.cameraY / 100));
            const maxLayer = Math.ceil((this.cameraY + VIEW_H) / 100);
            for (let layer = minLayer; layer <= maxLayer; layer++) {
                const wy = layer * 100;
                const sy = toY(wy);
                const isJunction = wy % 500 === 0;
                c.strokeStyle = isJunction ? p.junction : p.tick;
                c.lineWidth = isJunction ? 1.2 : 1;
                if (isJunction) {
                    c.beginPath();
                    c.moveTo(WALL, sy);
                    c.lineTo(W - WALL, sy);
                    c.stroke();
                } else {
                    c.beginPath();
                    c.moveTo(WALL, sy); c.lineTo(WALL + 6, sy);
                    c.moveTo(W - WALL, sy); c.lineTo(W - WALL - 6, sy);
                    c.stroke();
                }
            }

            c.fillStyle = p.wallBg;
            c.fillRect(0, 0, WALL, VIEW_H);
            c.fillRect(W - WALL, 0, WALL, VIEW_H);
            c.strokeStyle = p.wallEdge;
            c.lineWidth = 1.5;
            c.beginPath();
            c.moveTo(WALL, 0); c.lineTo(WALL, VIEW_H);
            c.moveTo(W - WALL, 0); c.lineTo(W - WALL, VIEW_H);
            c.stroke();

            // 4. Rooftop Goal Line
            const goalY = toY(game.level.goal);
            if (goalY > -80 && goalY < VIEW_H + 80) {
                c.save();
                if (!light) {
                    c.globalCompositeOperation = 'lighter';
                    c.fillStyle = safeLinearGrad(c, 0, goalY - 70, 0, goalY, GOAL_STOPS_DARK, p.goalGlow);
                    c.fillRect(WALL, goalY - 70, W - WALL * 2, 70);
                    c.globalCompositeOperation = 'source-over';
                }
                c.strokeStyle = p.goalLine;
                c.lineWidth = 2.5;
                c.setLineDash([10, 6]);
                c.beginPath();
                c.moveTo(WALL + 2, goalY);
                c.lineTo(W - WALL - 2, goalY);
                c.stroke();
                c.setLineDash([]);
                c.fillStyle = p.goalLine;
                c.fillRect(WALL + 2, goalY - 14, 4, 14);
                c.fillRect(W - WALL - 6, goalY - 14, 4, 14);
                c.restore();
            }

            // 5. Ground ledge (y = 0)
            const groundY = toY(0);
            if (groundY < VIEW_H + 40) {
                c.fillStyle = p.groundFill;
                c.fillRect(WALL, groundY, W - WALL * 2, VIEW_H - groundY + 40);
                if (!light) {
                    c.save();
                    c.globalCompositeOperation = 'lighter';
                    safeRadialGlow(c, W / 2, groundY, 130, 'rgba(87, 241, 227, 0.18)');
                    c.restore();
                }
                c.strokeStyle = p.groundLine;
                c.lineWidth = 2.5;
                c.beginPath();
                c.moveTo(WALL, groundY);
                c.lineTo(W - WALL, groundY);
                c.stroke();
            }

            // 6. Transient dynamic point lights (dark theme)
            if (!light && this.lights.length) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                for (let i = 0; i < this.lights.length; i++) {
                    const l = this.lights[i];
                    const t = clamp(l.life / l.max, 0, 1);
                    const ly = toY(l.y);
                    if (ly < -l.radius || ly > VIEW_H + l.radius) continue;
                    safeRadialGlow(c, l.x, ly, l.radius * (1.15 - 0.15 * t), `rgba(${l.rgb}, ${(l.alpha * t * t).toFixed(3)})`);
                }
                c.restore();
            }

            // 7. Neon Signs (all 6 kinds; culled outside +-40px viewport margin)
            const checkSolid = typeof game.isSolid === 'function';
            for (let i = 0; i < game.signs.length; i++) {
                const sign = game.signs[i];
                const topY = toY(sign.y);
                const botY = topY + SIGN_H;
                if (botY < -CULL_PAD || topY > VIEW_H + CULL_PAD) continue;
                const solid = checkSolid ? game.isSolid(sign) : (sign.glow > 0 && sign.kind !== 'danger');
                this._drawSign(c, sign, topY, p, light, reduced, solid);
            }

            // 7b. Collectible Films & 7c. Moths (drawn after signs, before spark)
            this._drawFilms(c, game, toY, p, light, reduced);
            this._drawMoths(c, game, toY, p, light, reduced);

            // 8. Pulse Ring (Tap = downward semicircle; Hold = full 360° circle)
            if (game.ring && game.ring.r > 1) {
                const ring = game.ring;
                const rx = ring.x, ry = toY(ring.y), rr = ring.r;
                c.save();
                if (!ring.full) {
                    c.fillStyle = p.tapFill;
                    c.beginPath();
                    c.moveTo(rx - rr, ry);
                    c.arc(rx, ry, rr, 0, Math.PI, false);
                    c.closePath();
                    c.fill();

                    c.strokeStyle = p.tapRing;
                    c.globalAlpha = 0.45;
                    c.lineWidth = 1.2;
                    c.setLineDash([5, 4]);
                    c.beginPath();
                    c.moveTo(rx - rr, ry);
                    c.lineTo(rx + rr, ry);
                    c.stroke();
                    c.setLineDash([]);

                    c.globalAlpha = light ? 0.30 : 0.42;
                    c.strokeStyle = p.tapRing;
                    c.lineWidth = 6;
                    c.beginPath();
                    c.arc(rx, ry, rr, 0, Math.PI, false);
                    c.stroke();

                    c.globalAlpha = 0.95;
                    c.lineWidth = 2.2;
                    c.beginPath();
                    c.arc(rx, ry, rr, 0, Math.PI, false);
                    c.stroke();
                } else {
                    c.fillStyle = p.holdFill;
                    c.beginPath();
                    c.arc(rx, ry, rr, 0, TAU);
                    c.fill();

                    c.strokeStyle = p.tapRing;
                    c.globalAlpha = 0.26;
                    c.lineWidth = 1;
                    c.setLineDash([4, 5]);
                    c.beginPath();
                    c.arc(rx, ry, RING_MIN, 0, TAU);
                    c.stroke();
                    c.setLineDash([]);

                    c.strokeStyle = p.holdRing;
                    c.globalAlpha = light ? 0.30 : 0.40;
                    c.lineWidth = 7;
                    c.beginPath();
                    c.arc(rx, ry, rr, 0, TAU);
                    c.stroke();

                    c.globalAlpha = 0.96;
                    c.lineWidth = 2.4;
                    c.beginPath();
                    c.arc(rx, ry, rr, 0, TAU);
                    c.stroke();
                }
                c.restore();
            }

            // 9. Spark (Player) + motion trail + invulnerability halo
            const px = game.player.x, py = toY(game.player.y);
            if (this.trailLen > 1) {
                c.save();
                c.lineCap = 'round';
                c.strokeStyle = p.sparkOuter;
                for (let i = 1; i < this.trailLen; i++) {
                    const t = i / this.trailLen;
                    c.globalAlpha = t * (light ? 0.28 : 0.36);
                    c.lineWidth = R * 1.15 * t;
                    c.beginPath();
                    c.moveTo(this.trailX[i - 1], toY(this.trailY[i - 1]));
                    c.lineTo(this.trailX[i], toY(this.trailY[i]));
                    c.stroke();
                }
                c.restore();
            }

            c.save();
            const blink = game.player.invuln > 0 && !reduced && Math.sin(this.clock * 15) < 0;
            if (blink) c.globalAlpha = 0.45;
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                safeRadialGlow(c, px, py, 36, 'rgba(255, 226, 154, 0.45)', 'rgba(87, 241, 227, 0.16)');
                c.restore();
            }

            const stretch = reduced ? 1 : clamp(1 + Math.abs(game.player.vy) / 2600, 1, 1.18);
            c.translate(px, py);
            c.scale(1 / stretch, stretch);

            c.strokeStyle = p.sparkOuter;
            c.lineWidth = 2;
            c.beginPath();
            c.arc(0, 0, R, 0, TAU);
            c.stroke();

            c.fillStyle = p.sparkMid;
            c.beginPath();
            c.arc(0, 0, R - 1.5, 0, TAU);
            c.fill();

            c.fillStyle = p.sparkCore;
            c.beginPath();
            c.moveTo(0, -6.5);
            c.lineTo(5.5, 0);
            c.lineTo(0, 6.5);
            c.lineTo(-5.5, 0);
            c.closePath();
            c.fill();

            if (game.player.invuln > 0) {
                c.strokeStyle = p.litDangerCore;
                c.lineWidth = 1.6;
                c.setLineDash([4, 3]);
                c.beginPath();
                c.arc(0, 0, R + 6, 0, TAU);
                c.stroke();
                c.setLineDash([]);
            }
            c.restore();

            // A1: 3 pulse charge pips anchored around the spark
            const charge = Number.isFinite(game.charge) ? clamp(game.charge, 0, MAX_CHARGE) : MAX_CHARGE;
            c.save();
            const flickerDim = this.emptyFlash > 0 && (reduced || Math.sin(this.clock * 16) > 0);
            for (let i = 0; i < MAX_CHARGE; i++) {
                const dx = px + PIP_OFFSETS[i][0], dy = py + PIP_OFFSETS[i][1];
                if (i < charge) {
                    c.fillStyle = p.sparkOuter;
                    c.globalAlpha = light ? 0.92 : 0.95;
                    c.beginPath();
                    c.arc(dx, dy, 2.7, 0, TAU);
                    c.fill();
                    c.fillStyle = p.sparkCore;
                    c.beginPath();
                    c.arc(dx, dy, 1.2, 0, TAU);
                    c.fill();
                } else {
                    c.strokeStyle = flickerDim ? p.litDangerTube : p.darkPlainStroke;
                    c.globalAlpha = flickerDim ? 0.92 : (light ? 0.55 : 0.48);
                    c.lineWidth = flickerDim ? 1.5 : 1.1;
                    c.beginPath();
                    c.arc(dx, dy, 2.3, 0, TAU);
                    c.stroke();
                }
            }
            c.restore();

            // 10. World-space FX particles & popups (offset to camera)
            if (this.worldFx) {
                c.save();
                c.translate(0, VIEW_H + this.cameraY);
                this.worldFx.draw(c, W, VIEW_H);
                c.restore();
            }

            // 11. Rising Dawn
            const dawnDist = game.player.y - R - game.dawn;
            if (dawnDist < 260 && game.state !== 'cleared') {
                const urgency = clamp(1 - dawnDist / 260, 0, 1);
                c.save();
                const g = c.createLinearGradient?.(0, VIEW_H - 96, 0, VIEW_H);
                if (g && typeof g.addColorStop === 'function') {
                    g.addColorStop(0, 'rgba(255, 118, 86, 0)');
                    g.addColorStop(1, `rgba(255, 112, 92, ${(urgency * (light ? 0.30 : 0.42)).toFixed(3)})`);
                    c.fillStyle = g;
                } else {
                    c.fillStyle = 'rgba(255, 112, 92, 0.18)';
                }
                c.fillRect(0, VIEW_H - 96, W, 96);
                c.restore();
            }

            const dawnY = toY(game.dawn);
            if (dawnY < VIEW_H + 6) {
                const topClip = Math.max(0, dawnY);
                c.save();
                c.fillStyle = safeLinearGrad(c, 0, dawnY, 0, VIEW_H + 40, light ? DAWN_STOPS_LIGHT : DAWN_STOPS_DARK, p.dawnMid);
                c.globalAlpha = light ? 0.84 : 0.90;
                c.fillRect(0, topClip, W, VIEW_H - topClip + 40);

                c.globalAlpha = 1;
                if (!light) {
                    c.save();
                    c.globalCompositeOperation = 'lighter';
                    c.fillStyle = safeLinearGrad(c, 0, dawnY - 26, 0, dawnY + 6, DAWN_CREST_STOPS, 'rgba(255, 210, 150, 0.25)');
                    c.fillRect(0, dawnY - 26, W, 32);
                    c.restore();
                }
                c.strokeStyle = p.dawnCrest;
                c.lineWidth = 2.6;
                c.beginPath();
                c.moveTo(0, dawnY);
                c.lineTo(W, dawnY);
                c.stroke();
                c.restore();
            }

            // 12. Screen-space FX (flashes)
            this.screenFx?.draw(c, W, VIEW_H);

            c.restore();

            if (!light && !reduced) root.CashArcadeFX?.crt(c, W, VIEW_H, 0.04);
        }
    }

    const api = Object.freeze({ Renderer, W, VIEW_H });
    root.AfterglowRenderer = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
