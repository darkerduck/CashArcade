/* Sixfold Renderer: neon vector kaleidoscope, deterministic stained-glass petals, ghost threat warnings. Read-only on game state. */
(function (root) {
    'use strict';

    const WIDTH = 640;
    const HEIGHT = 640;
    const CENTER = 320;
    const TAU = Math.PI * 2;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

    const BLAST_SPEED = 900; // Same as engine.js

    const PALETTES = Object.freeze({
        dark: Object.freeze({
            outerBg: '#050816',
            discInner: '#101a3c',
            discOuter: '#070b1c',
            pattern: '#7aaeff',
            player: '#ffffff',
            playerCore: '#ffffff',
            copy: '#7fe9ff',
            copyFill: 'rgba(127, 233, 255, 0.30)',
            light: '#d9fff9',
            ring: '#ffcf73',
            drift: '#ff5a5f',
            seek: '#ff9a3d',
            gem: '#ff8fc7',
            shard: '#ff8fc7',
            sweep: '#ff4778',
            sweepCore: '#ffe3ea',
            twin: '#ffb09c',
            mirror: '#beebff',
            mirrorRgb: '190, 235, 255',
            charge: '#57f1e3',
            chargeFull: '#ffcf73',
            petals: Object.freeze(['#7a6bff', '#3fa9ff', '#c65bff']),
            rimTrack: 'rgba(120, 170, 210, 0.30)',
            ghostRgb: '255, 134, 134',
            dangerRing: '#ff5a5f',
            blastRgb: '255, 240, 200',
            blastCoreRgb: '255, 207, 115',
            mergeSilk: '#a4f7ff',
            healText: '#57f1e3',
            killText: '#ffffff',
            hurtFlash: '#ff425e',
        }),
        light: Object.freeze({
            outerBg: '#dce8f3',
            discInner: '#f4f9ff',
            discOuter: '#dfeaf6',
            pattern: '#3d6f95',
            player: '#0b2a45',
            playerCore: '#0b2a45',
            copy: '#007f9a',
            copyFill: 'rgba(0, 127, 154, 0.24)',
            light: '#00726c',
            ring: '#8a5a00',
            drift: '#c4163a',
            seek: '#a84600',
            gem: '#a3236b',
            shard: '#a3236b',
            sweep: '#b3123f',
            sweepCore: '#ffffff',
            twin: '#8a3f1f',
            mirror: '#3d6f95',
            mirrorRgb: '61, 111, 149',
            charge: '#007f80',
            chargeFull: '#8a5a00',
            petals: Object.freeze(['#5b4bd6', '#1d74c4', '#9334c9']),
            rimTrack: 'rgba(61, 111, 149, 0.24)',
            ghostRgb: '196, 22, 58',
            dangerRing: '#c4163a',
            blastRgb: '0, 127, 128',
            blastCoreRgb: '138, 90, 0',
            mergeSilk: '#007f9a',
            healText: '#007f80',
            killText: '#0b2a45',
            hurtFlash: '#c4163a',
        }),
    });

    function drawEllipseSafe(ctx, cx, cy, rx, ry, rot) {
        if (rx <= 0 || ry <= 0) return;
        if (typeof ctx.ellipse === 'function') {
            ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU);
            return;
        }
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(rx, ry);
        ctx.arc(0, 0, 1, 0, TAU);
        ctx.restore();
    }

    function setDashSafe(ctx, pattern) {
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash(pattern);
    }

    function drawPolygon(ctx, cx, cy, r, sides, angle = 0) {
        for (let i = 0; i <= sides; i++) {
            const a = angle + (TAU * i) / sides;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
    }

    /* Deterministic stained-glass petal renderer: purely derived from (flowers, theme). */
    function drawFlower(ctx, flower, index, pal, isDark, alphaMul = 1, widthMul = 1) {
        const color = pal.petals[index % pal.petals.length];
        const count = Math.max(1, flower.charge | 0);
        const len = flower.radius * 0.62;
        const rx = len * 0.5;
        const ry = len / 6;
        ctx.save();
        ctx.globalCompositeOperation = isDark ? 'screen' : 'source-over';
        ctx.globalAlpha = (flower.core ? (isDark ? 0.75 : 0.72) : (isDark ? 0.65 : 0.56)) * alphaMul;
        ctx.strokeStyle = color;
        ctx.lineWidth = (flower.core ? 1.45 : 1.15) * widthMul;
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;

        for (const q of flower.points) {
            const base = Math.atan2(q.y, q.x);
            for (let i = 0; i < count; i++) {
                const a = base + (TAU * i) / count;
                const ex = q.x + Math.cos(a) * rx;
                const ey = q.y + Math.sin(a) * rx;
                ctx.beginPath();
                drawEllipseSafe(ctx, ex, ey, rx, ry, a);
                ctx.stroke();
            }
            if (flower.core) {
                ctx.beginPath();
                ctx.arc(q.x, q.y, Math.max(4, len * 0.14), 0, TAU);
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    function renderFlowers(ctx, flowers, theme = 'dark', alphaMul = 1, widthMul = 1) {
        const isDark = theme !== 'light';
        const pal = isDark ? PALETTES.dark : PALETTES.light;
        for (let i = 0; i < flowers.length; i++) {
            drawFlower(ctx, flowers[i], i, pal, isDark, alphaMul, widthMul);
        }
    }

    function noiseColor(kind, pal) {
        if (kind === 'seek') return pal.seek;
        if (kind === 'gem') return pal.gem;
        if (kind === 'shard') return pal.shard;
        if (kind === 'sweep') return pal.sweep;
        if (kind === 'twin') return pal.twin;
        return pal.drift;
    }

    /* Noise drawers dispatched by kind (distinct shapes even in grayscale). */
    const NOISE_DRAWERS = {
        drift(ctx, n, game, pal, isDark, reduced) {
            const spin = reduced ? 0.35 : game.time * 1.4 + n.id;
            const r = n.r + 1;
            const d = n.r * 0.46;
            ctx.save();
            ctx.strokeStyle = pal.drift;
            ctx.fillStyle = isDark ? 'rgba(255, 90, 95, 0.16)' : 'rgba(196, 22, 58, 0.12)';
            ctx.lineWidth = 2.4;
            ctx.shadowColor = isDark ? pal.drift : 'transparent';
            ctx.shadowBlur = isDark ? 10 : 0;
            ctx.beginPath();
            drawPolygon(ctx, n.x, n.y, r, 4, spin);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(n.x - d, n.y + d);
            ctx.lineTo(n.x + d, n.y - d);
            ctx.stroke();
            ctx.restore();
        },
        seek(ctx, n, game, pal, isDark) {
            let heading = Math.atan2(n.vy, n.vx);
            if (!Number.isFinite(heading) || (n.vx === 0 && n.vy === 0)) {
                heading = Math.atan2(-n.y, -n.x);
            }
            const r = n.r + 2.2;
            ctx.save();
            ctx.strokeStyle = pal.seek;
            ctx.fillStyle = isDark ? 'rgba(255, 154, 61, 0.18)' : 'rgba(168, 70, 0, 0.12)';
            ctx.lineWidth = 2.4;
            ctx.shadowColor = isDark ? pal.seek : 'transparent';
            ctx.shadowBlur = isDark ? 10 : 0;
            ctx.beginPath();
            drawPolygon(ctx, n.x, n.y, r, 3, heading);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(n.x, n.y, 3.2, 0, TAU);
            ctx.fillStyle = pal.seek;
            ctx.fill();
            ctx.restore();
        },
        gem(ctx, n, game, pal, isDark, reduced) {
            const spin = reduced ? 0.3 : game.time * 0.55 + n.id;
            const r = n.r + 1;
            ctx.save();
            ctx.strokeStyle = pal.gem;
            ctx.fillStyle = isDark ? 'rgba(255, 143, 199, 0.16)' : 'rgba(163, 35, 107, 0.12)';
            ctx.lineWidth = 2.4;
            ctx.shadowColor = isDark ? pal.gem : 'transparent';
            ctx.shadowBlur = isDark ? 10 : 0;
            ctx.beginPath();
            drawPolygon(ctx, n.x, n.y, r, 6, spin);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            for (let i = 0; i < 3; i++) {
                const a = spin + (TAU * i) / 3;
                ctx.moveTo(n.x, n.y);
                ctx.lineTo(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r);
            }
            ctx.stroke();
            ctx.restore();
        },
        shard(ctx, n, game, pal, isDark) {
            let heading = Math.atan2(n.vy, n.vx);
            if (!Number.isFinite(heading) || (n.vx === 0 && n.vy === 0)) heading = 0;
            const r = n.r + 2;
            ctx.save();
            if (n.warn > 0) ctx.globalAlpha *= 0.45;
            ctx.strokeStyle = pal.shard;
            ctx.fillStyle = isDark ? 'rgba(255, 143, 199, 0.22)' : 'rgba(163, 35, 107, 0.15)';
            ctx.lineWidth = 2.1;
            ctx.shadowColor = isDark ? pal.shard : 'transparent';
            ctx.shadowBlur = isDark ? 8 : 0;
            ctx.beginPath();
            drawPolygon(ctx, n.x, n.y, r, 3, heading);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        },
        sweep(ctx, n, game, pal, isDark) {
            const dir = Math.sign(n.w) || 1;
            const ca = Math.cos(n.a);
            const sa = Math.sin(n.a);
            const x0 = ca * n.r0;
            const y0 = sa * n.r0;
            const x1 = ca * n.r1;
            const y1 = sa * n.r1;

            ctx.save();
            if (n.warn > 0) {
                const mid = (n.r0 + n.r1) * 0.5;
                const end = n.a + dir * 0.35;
                const px = Math.cos(end) * mid;
                const py = Math.sin(end) * mid;
                const tipDir = end + dir * (Math.PI / 2);

                ctx.strokeStyle = pal.sweep;
                ctx.shadowColor = isDark ? pal.sweep : 'transparent';
                ctx.shadowBlur = isDark ? 8 : 0;
                ctx.lineWidth = 2.8;
                setDashSafe(ctx, [10, 7]);
                ctx.beginPath();
                ctx.moveTo(x0, y0);
                ctx.lineTo(x1, y1);
                ctx.stroke();

                setDashSafe(ctx, []);
                ctx.lineWidth = 2.1;
                ctx.beginPath();
                ctx.arc(0, 0, mid, n.a, end, dir < 0);
                for (const wing of [2.5, -2.5]) {
                    ctx.moveTo(px, py);
                    ctx.lineTo(px + Math.cos(tipDir + wing) * 11, py + Math.sin(tipDir + wing) * 11);
                }
                ctx.stroke();
                ctx.restore();
                return;
            }

            const lifeFade = clamp((n.life ?? 1) / 0.5, 0, 1);
            const baseAlpha = ctx.globalAlpha * lifeFade;

            // Trailing fan behind the beam (<= 6 slices, ~0.27 rad, NO shadowBlur)
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.fillStyle = pal.sweep;
            for (let i = 1; i <= 6; i++) {
                const aStart = n.a - dir * i * 0.045;
                const aEnd = aStart + dir * 0.045;
                const lo = Math.min(aStart, aEnd);
                const hi = Math.max(aStart, aEnd);
                ctx.globalAlpha = baseAlpha * 0.19 * (1 - i / 7);
                ctx.beginPath();
                ctx.arc(0, 0, n.r1, lo, hi);
                ctx.arc(0, 0, n.r0, hi, lo, true);
                ctx.closePath();
                ctx.fill();
            }

            // Main solid beam (width = n.r * 2) + 2px bright core
            ctx.globalAlpha = baseAlpha;
            ctx.lineCap = 'round';
            ctx.strokeStyle = pal.sweep;
            ctx.lineWidth = n.r * 2;
            ctx.shadowColor = isDark ? pal.sweep : 'transparent';
            ctx.shadowBlur = isDark ? 14 : 0;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();

            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.strokeStyle = pal.sweepCore;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
            ctx.restore();
        },
        twin(ctx, n, game, pal, isDark) {
            // Almond eye whose long axis is perpendicular to the radial vector (origin -> twin)
            const a = Math.atan2(n.y, n.x);
            const cs = Math.cos(a);
            const sn = Math.sin(a);
            const w = n.r + 4.5;
            const at = (u, v) => [n.x + cs * u - sn * v, n.y + sn * u + cs * v];
            const [topX, topY] = at(0, -w);
            const [botX, botY] = at(0, w);
            const [outX, outY] = at(w * 0.95, 0);
            const [inX, inY] = at(-w * 0.95, 0);
            const [p0X, p0Y] = at(-4.5, 0);
            const [p1X, p1Y] = at(4.5, 0);

            ctx.save();
            ctx.strokeStyle = pal.twin;
            ctx.fillStyle = isDark ? 'rgba(255, 176, 156, 0.16)' : 'rgba(138, 63, 31, 0.12)';
            ctx.lineWidth = 2.4;
            ctx.shadowColor = isDark ? pal.twin : 'transparent';
            ctx.shadowBlur = isDark ? 10 : 0;
            ctx.beginPath();
            ctx.moveTo(topX, topY);
            if (typeof ctx.quadraticCurveTo === 'function') {
                ctx.quadraticCurveTo(outX, outY, botX, botY);
                ctx.quadraticCurveTo(inX, inY, topX, topY);
            } else {
                ctx.lineTo(outX, outY);
                ctx.lineTo(botX, botY);
                ctx.lineTo(inX, inY);
                ctx.closePath();
            }
            ctx.fill();
            ctx.stroke();

            // Short slit pupil perpendicular to the almond long axis
            ctx.beginPath();
            ctx.moveTo(p0X, p0Y);
            ctx.lineTo(p1X, p1Y);
            ctx.stroke();
            ctx.restore();
        },
        default(ctx, n, game, pal, isDark) {
            ctx.save();
            ctx.strokeStyle = pal.drift;
            ctx.lineWidth = 2.2;
            ctx.shadowColor = isDark ? pal.drift : 'transparent';
            ctx.shadowBlur = isDark ? 8 : 0;
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.r, 0, TAU);
            ctx.stroke();
            ctx.restore();
        },
    };

    class Renderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas?.getContext?.('2d') || null;
            this.theme = 'dark';
            this.reducedMotion = false;
            this.patternAngle = 0;
            this.clearElapsed = 0;
            this.wasCleared = false;
            this.silks = [];
            this.grabStreaks = [];
            this.fx = root.CashArcadeFX?.createFx({ maxParticles: 360, maxPopups: 24, maxShake: 12 }) || null;
            this.artCanvas = null;
            this.artCtx = null;
            this.artTheme = null;
            this.artRatio = 0;
            this.artCount = -1;
            this.artFirstRef = null;
            this.artLastRef = null;
            this.oldArtCanvas = null;
            this.oldArtCtx = null;
            this.oldArtKey = null;
            this.transition = null;
            this.bouquetCanvas = null;
            this.bouquetCtx = null;
            this.bouquetGame = null;
            this.bouquetKey = null;
            this.bouquetItems = [];
            this.bouquetShown = 0;
            this.bouquetElapsed = 0;
            this.bouquetDone = false;
            this.bouquetActive = false;
            this.discGrad = null;
            this.discGradCtx = null;
            this.discGradKey = '';
            this.sprites = new Map();
            this.spriteKey = '';
        }

        ensureDiscGradient(ctx, pal, cacheKey, R) {
            if (this.discGrad && this.discGradCtx === ctx && this.discGradKey === cacheKey) {
                return this.discGrad;
            }
            const bg = typeof ctx.createRadialGradient === 'function'
                ? ctx.createRadialGradient(0, 0, 18, 0, 0, R)
                : null;
            if (bg && typeof bg.addColorStop === 'function') {
                bg.addColorStop(0, pal.discInner);
                bg.addColorStop(1, pal.discOuter);
                this.discGrad = bg;
                this.discGradCtx = ctx;
                this.discGradKey = cacheKey;
                return bg;
            }
            this.discGrad = null;
            this.discGradCtx = null;
            this.discGradKey = '';
            return null;
        }

        getSprite(key, extent, blur, ratio, isDark, drawFn) {
            const doc = root.document;
            if (!doc?.createElement) return null;
            const hit = this.sprites.get(key);
            if (hit) return hit;
            if (this.sprites.size >= 64) this.sprites.clear();
            const padBlur = isDark ? blur * 2.5 : 0;
            const logicalHalf = Math.ceil(extent + padBlur + 2);
            const px = Math.max(2, Math.ceil(logicalHalf * 2 * ratio));
            const size = px / ratio;
            const half = size * 0.5;
            const c = doc.createElement('canvas');
            c.width = px;
            c.height = px;
            const sc = c.getContext?.('2d');
            if (!sc || typeof sc.setTransform !== 'function') return null;
            sc.setTransform(ratio, 0, 0, ratio, half * ratio, half * ratio);
            drawFn(sc);
            const entry = { canvas: c, size, half };
            this.sprites.set(key, entry);
            return entry;
        }

        setTheme(theme) {
            this.theme = theme === 'light' ? 'light' : 'dark';
        }

        resetBouquet() {
            this.bouquetGame = null;
            this.bouquetKey = null;
            this.bouquetItems = [];
            this.bouquetShown = 0;
            this.bouquetElapsed = 0;
            this.bouquetDone = false;
            this.bouquetActive = false;
        }

        reset() {
            this.clearElapsed = 0;
            this.wasCleared = false;
            this.silks.length = 0;
            this.grabStreaks.length = 0;
            this.artCount = -1;
            this.artFirstRef = null;
            this.artLastRef = null;
            this.oldArtKey = null;
            this.transition = null;
            this.resetBouquet();
            this.fx?.clear();
        }

        get busy() {
            return Boolean(
                this.fx?.busy
                || this.silks.length > 0
                || this.grabStreaks.length > 0
                || (this.wasCleared && this.clearElapsed < 0.7)
                || (this.bouquetActive && !this.bouquetDone)
            );
        }

        popupSize(baseSize) {
            const cssWidth = this.canvas?.clientWidth || this.canvas?.getBoundingClientRect?.().width || WIDTH;
            const boost = clamp(cssWidth > 0 ? WIDTH / cssWidth : 1, 1, 2);
            return Math.max(Math.round(baseSize * (1 + (boost - 1) * 0.65)), Math.ceil(12 * boost));
        }

        event(ev, game) {
            if (!ev) return;
            const isDark = this.theme !== 'light';
            const pal = isDark ? PALETTES.dark : PALETTES.light;
            const fx = this.fx;

            if (ev.type === 'start') {
                this.clearElapsed = 0;
                this.wasCleared = false;
                this.silks.length = 0;
                this.grabStreaks.length = 0;
                this.transition = null;
                this.resetBouquet();
                return;
            }

            if (ev.type === 'bloom') {
                this.artCount = -1;
                this.artFirstRef = null;
                this.artLastRef = null;
                this.oldArtKey = null;
                for (const n of ev.swept || []) {
                    fx?.burst(CENTER + n.x, CENTER + n.y, {
                        kind: 'shard',
                        color: noiseColor(n.kind, pal),
                        count: n.kind === 'sweep' ? 8 : 6,
                        speed: 170,
                        life: 0.40,
                        size: 2.1,
                    });
                }
                if (!this.reducedMotion) {
                    const done = ev.done || null;
                    this.transition = {
                        done,
                        from: Math.max(1, ev.from || done?.mirrors || 1),
                        mirrors: Math.max(1, ev.mirrors || game?.level?.mirrors || 1),
                        oldAxis: (done?.axis ?? Math.PI / 2) + (done?.turn ?? 0),
                    };
                } else {
                    this.transition = null;
                }
                return;
            }

            if (ev.type === 'grab') {
                const copy = game?.copies?.[ev.copy];
                if (copy) {
                    this.grabStreaks.push({
                        x0: ev.x, y0: ev.y,
                        x1: copy.x, y1: copy.y,
                        color: ev.ring ? pal.ring : pal.light,
                        life: 0.20, max: 0.20,
                    });
                }
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    color: ev.ring ? pal.ring : pal.light,
                    count: 6, speed: 120, life: 0.28, size: 2.0,
                });
                return;
            }

            if (ev.type === 'full') {
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    kind: 'ring', color: pal.chargeFull, size: 46, life: 0.42,
                });
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    color: pal.chargeFull, count: 14, speed: 170, life: 0.45, size: 2.4,
                });
                return;
            }

            if (ev.type === 'merge' && game) {
                const copies = game.copies;
                if (copies.length > 1) {
                    const pairs = [];
                    if (ev.level === 2) {
                        for (let i = 0; i < copies.length; i++) {
                            pairs.push([copies[i].x, copies[i].y, 0, 0]);
                        }
                    } else {
                        for (let i = 0; i < copies.length; i++) {
                            let best = -1, bestD = Infinity;
                            for (let j = i + 1; j < copies.length; j++) {
                                const d = Math.hypot(copies[i].x - copies[j].x, copies[i].y - copies[j].y);
                                if (d < bestD) { bestD = d; best = j; }
                            }
                            if (best >= 0 && bestD < 52) {
                                pairs.push([copies[i].x, copies[i].y, copies[best].x, copies[best].y]);
                            }
                        }
                    }
                    if (pairs.length) {
                        this.silks.push({ pairs, core: ev.level === 2, life: 0.22, max: 0.22 });
                    }
                }
                return;
            }

            if (ev.type === 'blast') {
                const power = ev.core ? 0.58 + ev.charge * 0.032 : 0.28 + ev.charge * 0.025;
                fx?.shake(clamp(power, 0.25, 0.95));
                const color = ev.core ? pal.chargeFull : pal.charge;
                for (const q of ev.points || []) {
                    fx?.burst(CENTER + q.x, CENTER + q.y, {
                        color,
                        count: ev.core ? 26 : 14,
                        speed: ev.core ? 270 : 195,
                        life: ev.core ? 0.62 : 0.46,
                        size: ev.core ? 2.8 : 2.2,
                    });
                }
                const head = ev.points?.[0] || { x: 0, y: 0 };
                fx?.popup(CENTER + clamp(head.x, -225, 225), CENTER + head.y - 18,
                    ev.core ? `全員合體 ×${ev.charge}` : `合體 ×${ev.charge}`,
                    { color: ev.core ? pal.chargeFull : pal.charge, size: this.popupSize(ev.core ? 21 : 16), life: 0.9, rise: 34 }
                );
                return;
            }

            if (ev.type === 'split') {
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    kind: 'shard', color: pal.gem,
                    count: 14, speed: 225, life: 0.48, size: 2.3,
                });
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    kind: 'ring', color: pal.gem, size: 32, life: 0.34,
                });
                return;
            }

            if (ev.type === 'kill') {
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    kind: 'shard', color: noiseColor(ev.kind, pal),
                    count: ev.kind === 'twin' ? 7 : 10, speed: 210, life: 0.45, size: 2.3,
                });
                fx?.popup(CENTER + ev.x, CENTER + ev.y, `+${ev.gain}`, {
                    color: pal.killText, size: this.popupSize(14), life: 0.72, rise: 30,
                });
                return;
            }

            if (ev.type === 'heal' && game) {
                fx?.burst(CENTER + game.p.x, CENTER + game.p.y, {
                    kind: 'ring', color: pal.healText, size: 42, life: 0.48,
                });
                fx?.popup(CENTER + game.p.x, CENTER + game.p.y + 30, '生命 +1', {
                    color: pal.healText, size: this.popupSize(15), life: 0.95, rise: 26,
                });
                return;
            }

            if (ev.type === 'hurt') {
                fx?.shake(0.68);
                fx?.flash(pal.hurtFlash, 0.28, 0.22);
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    kind: 'shard', color: pal.drift, count: 20, speed: 250, life: 0.55, size: 2.8,
                });
                return;
            }

            if (ev.type === 'cleared') {
                this.wasCleared = true;
                this.clearElapsed = this.reducedMotion ? 1 : 0;
                fx?.burst(CENTER, CENTER, { kind: 'ring', color: pal.chargeFull, size: 260, life: 0.75 });
                return;
            }

            if (ev.type === 'lost') {
                fx?.shake(0.82);
                fx?.flash(pal.hurtFlash, 0.34, 0.30);
                fx?.burst(CENTER + ev.x, CENTER + ev.y, {
                    kind: 'shard', color: pal.drift, count: 28, speed: 290, life: 0.72, size: 3.1,
                });
            }
        }

        ensureArtLayer(flowers, theme, ratio) {
            const doc = root.document;
            if (!doc?.createElement || typeof this.ctx?.drawImage !== 'function') return false;
            const px = Math.round(WIDTH * ratio);
            if (!this.artCanvas || this.artCanvas.width !== px || this.artCanvas.height !== px) {
                const c = doc.createElement('canvas');
                c.width = px;
                c.height = px;
                const c2 = c.getContext?.('2d');
                if (!c2 || typeof c2.save !== 'function') return false;
                this.artCanvas = c;
                this.artCtx = c2;
                this.artCount = -1;
            }
            const firstRef = flowers.length ? flowers[0] : null;
            const lastRef = flowers.length ? flowers[flowers.length - 1] : null;
            const samePrefix = this.artTheme === theme
                && this.artRatio === ratio
                && this.artCount >= 0
                && flowers.length >= this.artCount
                && (this.artCount === 0 || (flowers[0] === this.artFirstRef && flowers[this.artCount - 1] === this.artLastRef));

            if (samePrefix && flowers.length === this.artCount) return true;

            const isDark = theme !== 'light';
            const pal = isDark ? PALETTES.dark : PALETTES.light;
            const ax = this.artCtx;
            let startIdx = 0;

            if (samePrefix) {
                startIdx = this.artCount;
            } else {
                ax.setTransform(1, 0, 0, 1, 0, 0);
                ax.clearRect(0, 0, px, px);
                startIdx = 0;
            }

            ax.save();
            ax.setTransform(ratio, 0, 0, ratio, CENTER * ratio, CENTER * ratio);
            for (let i = startIdx; i < flowers.length; i++) {
                drawFlower(ax, flowers[i], i, pal, isDark);
            }
            ax.restore();

            this.artTheme = theme;
            this.artRatio = ratio;
            this.artCount = flowers.length;
            this.artFirstRef = firstRef;
            this.artLastRef = lastRef;
            return true;
        }

        ensureOldArtLayer(prints, theme, ratio) {
            const doc = root.document;
            if (!doc?.createElement || typeof this.ctx?.drawImage !== 'function') return false;
            const px = Math.round(WIDTH * ratio);
            if (!this.oldArtCanvas || this.oldArtCanvas.width !== px || this.oldArtCanvas.height !== px) {
                const c = doc.createElement('canvas');
                c.width = px;
                c.height = px;
                const c2 = c.getContext?.('2d');
                if (!c2 || typeof c2.save !== 'function') return false;
                this.oldArtCanvas = c;
                this.oldArtCtx = c2;
                this.oldArtKey = null;
            }
            const key = `${theme}:${ratio}:${prints.length}`;
            if (this.oldArtKey === key && this.oldArtPrints === prints) return true;
            const isDark = theme !== 'light';
            const pal = isDark ? PALETTES.dark : PALETTES.light;
            const ax = this.oldArtCtx;
            ax.setTransform(1, 0, 0, 1, 0, 0);
            ax.clearRect(0, 0, px, px);
            ax.save();
            ax.setTransform(ratio, 0, 0, ratio, CENTER * ratio, CENTER * ratio);
            for (let i = 0; i < prints.length; i++) {
                drawFlower(ax, prints[i], i, pal, isDark);
            }
            ax.restore();
            this.oldArtKey = key;
            this.oldArtPrints = prints;
            return true;
        }

        renderBouquetLayer(ctx, game, pal, theme, ratio, reduced, dt, R) {
            this.bouquetActive = true;
            const B = root.SixfoldBouquet;
            const key = `${game.level.seed}:${game.count}:${game.flowers.length}:${game.time.toFixed(3)}:${theme}:${ratio}`;
            const doc = root.document;
            const canCache = Boolean(doc?.createElement && typeof ctx.drawImage === 'function');
            const px = Math.round(WIDTH * ratio);

            if (this.bouquetGame !== game || this.bouquetKey !== key || (canCache && (!this.bouquetCanvas || this.bouquetCanvas.width !== px || this.bouquetCanvas.height !== px))) {
                this.bouquetGame = game;
                this.bouquetKey = key;
                this.bouquetItems = B ? B.arrange(B.pickFlowers(game)) : [];
                this.bouquetShown = 0;
                this.bouquetElapsed = reduced ? 1.5 : 0;
                this.bouquetDone = this.bouquetItems.length === 0;
                if (canCache) {
                    if (!this.bouquetCanvas || this.bouquetCanvas.width !== px || this.bouquetCanvas.height !== px) {
                        const c = doc.createElement('canvas');
                        c.width = px;
                        c.height = px;
                        const c2 = c.getContext?.('2d');
                        if (c2 && typeof c2.save === 'function') {
                            this.bouquetCanvas = c;
                            this.bouquetCtx = c2;
                        } else {
                            this.bouquetCanvas = null;
                            this.bouquetCtx = null;
                        }
                    }
                    if (this.bouquetCtx) {
                        this.bouquetCtx.setTransform(1, 0, 0, 1, 0, 0);
                        this.bouquetCtx.clearRect(0, 0, px, px);
                    }
                }
            } else if (!this.bouquetDone) {
                this.bouquetElapsed = reduced ? 1.5 : Math.min(1.5, this.bouquetElapsed + dt);
            }

            const total = this.bouquetItems.length;
            const target = total === 0
                ? 0
                : (reduced || this.bouquetElapsed >= 1.5 || total === 1)
                    ? total
                    : Math.min(total, Math.floor((this.bouquetElapsed / 1.5) * (total - 1)) + 1);
            const discRadius = R - 10;

            if (canCache && this.bouquetCanvas && this.bouquetCtx) {
                if (target > this.bouquetShown && B?.drawMiniFlower) {
                    const bx = this.bouquetCtx;
                    bx.save();
                    bx.setTransform(ratio, 0, 0, ratio, CENTER * ratio, CENTER * ratio);
                    for (let i = this.bouquetShown; i < target; i++) {
                        const { flower, slot } = this.bouquetItems[i];
                        B.drawMiniFlower(bx, flower, slot.x * discRadius, slot.y * discRadius, slot.r * discRadius, pal, theme);
                    }
                    bx.restore();
                    this.bouquetShown = target;
                }
                if (this.bouquetShown > 0) {
                    ctx.drawImage(this.bouquetCanvas, -CENTER, -CENTER, WIDTH, HEIGHT);
                }
            } else {
                this.bouquetShown = target;
                if (target > 0 && B?.drawBouquet) {
                    B.drawBouquet(ctx, game, 0, 0, discRadius, target, theme);
                }
            }

            if (this.bouquetShown >= total) this.bouquetDone = true;
        }

        computeTransitionCopies(copies, game, tr, trT, E) {
            const out = copies.map(c => ({ x: c.x, y: c.y, isNew: false }));
            if (!tr || trT >= 0.5 || copies.length <= 1) return out;
            const oldPts = E.images(tr.from, tr.oldAxis).map(im => E.apply(im, game.p.x, game.p.y));
            const matched = new Map();
            const used = new Set([0]);
            for (let j = 1; j < oldPts.length; j++) {
                let bestIdx = -1;
                let bestD = Infinity;
                for (let i = 1; i < copies.length; i++) {
                    if (used.has(i)) continue;
                    const d = Math.hypot(copies[i].x - oldPts[j].x, copies[i].y - oldPts[j].y);
                    if (d < bestD) { bestD = d; bestIdx = i; }
                }
                if (bestIdx >= 0) {
                    used.add(bestIdx);
                    matched.set(bestIdx, oldPts[j]);
                }
            }
            const slideK = 1 - Math.pow(1 - clamp(trT / 0.5, 0, 1), 3);
            const shiftK = 1 - Math.pow(1 - clamp(trT / 0.35, 0, 1), 3);
            for (let i = 1; i < copies.length; i++) {
                if (matched.has(i)) {
                    const src = matched.get(i);
                    out[i] = {
                        x: src.x + (copies[i].x - src.x) * shiftK,
                        y: src.y + (copies[i].y - src.y) * shiftK,
                        isNew: false,
                    };
                } else {
                    out[i] = {
                        x: game.p.x + (copies[i].x - game.p.x) * slideK,
                        y: game.p.y + (copies[i].y - game.p.y) * slideK,
                        isNew: true,
                    };
                }
            }
            return out;
        }

        drawKaleidoscopePattern(ctx, game, pal, isDark, R) {
            const E = root.SixfoldEngine;
            const mirrors = game.level.mirrors;
            const imgs = E?.images ? E.images(mirrors, game.axis) : game.images;
            const spin = this.reducedMotion ? 0 : this.patternAngle;
            const halfWedge = Math.PI / (mirrors * 2);

            ctx.save();
            ctx.strokeStyle = pal.pattern;
            ctx.lineWidth = 1;
            ctx.globalAlpha = isDark ? 0.085 : 0.095; // strictly <= 12%

            for (const img of imgs) {
                const m = img.m;
                ctx.save();
                ctx.transform(m[0], m[2], m[1], m[3], 0, 0);
                if (spin) ctx.rotate(spin);
                ctx.beginPath();
                // Single fundamental wedge motif replicated across all 2m symmetries
                ctx.arc(0, 0, R * 0.34, 0, halfWedge);
                ctx.moveTo(Math.cos(halfWedge * 0.5) * R * 0.34, Math.sin(halfWedge * 0.5) * R * 0.34);
                ctx.lineTo(Math.cos(0) * R * 0.64, Math.sin(0) * R * 0.64);
                ctx.lineTo(Math.cos(halfWedge) * R * 0.88, Math.sin(halfWedge) * R * 0.88);
                ctx.moveTo(Math.cos(0) * R * 0.64, Math.sin(0) * R * 0.64);
                ctx.arc(0, 0, R * 0.64, 0, halfWedge);
                ctx.stroke();
                ctx.restore();
            }
            ctx.restore();
        }

        placeCoachLabel(x, y, text, fontSize, bodyR, R) {
            const chars = Math.max(1, [...String(text)].length);
            const hw = fontSize * (0.55 * chars + 0.08);
            const hh = fontSize * 0.58;
            const gap = bodyR + 14 + hh;
            const limit = R - 8;
            const fits = (lx, ly) => Math.hypot(Math.abs(lx) + hw, Math.abs(ly) + hh) <= limit;

            if (fits(x, y - gap)) return { x, y: y - gap };
            if (fits(x, y + gap)) return { x, y: y + gap };

            const r = Math.hypot(x, y);
            let lx = r > 1 ? x - (x / r) * (gap + hw * 0.45) : 0;
            let ly = r > 1 ? y - (y / r) * (gap + hh * 0.45) : -gap;
            if (!fits(lx, ly)) {
                const maxR = Math.max(0, limit - Math.hypot(hw, hh));
                const lr = Math.hypot(lx, ly);
                if (lr > maxR && lr > 0) {
                    lx *= maxR / lr;
                    ly *= maxR / lr;
                }
            }
            return { x: lx, y: ly };
        }

        drawCoachBlast(ctx, game, coach, pal, isDark, reduced, clearFade, R, lineReach, E) {
            const pulse = reduced ? 0.65 : clamp(Number.isFinite(coach.pulse) ? coach.pulse : 0.65, 0, 1);
            const axis = Number.isFinite(coach.targets?.axis) ? coach.targets.axis : game.axis;
            const mirrors = Math.max(1, Number(coach.targets?.mirrors) || game.level?.mirrors || 1);
            const player = coach.targets?.player || game.copies?.[0] || null;
            const copies = Array.isArray(coach.targets?.copies) ? coach.targets.copies : (game.copies ? game.copies.slice(1) : []);

            ctx.save();
            // Brightened mirror line (dimmer than player/lights, drawn underneath them)
            ctx.strokeStyle = pal.charge;
            ctx.lineWidth = 2.6 + pulse * 1.4;
            ctx.globalAlpha = (0.22 + 0.28 * pulse) * clearFade;
            ctx.shadowColor = isDark ? pal.charge : 'transparent';
            ctx.shadowBlur = isDark ? (6 + pulse * 6) : 0;
            for (let i = 0; i < mirrors; i++) {
                const a = axis + (Math.PI * i) / mirrors;
                const cx = Math.cos(a) * lineReach;
                const cy = Math.sin(a) * lineReach;
                ctx.beginPath();
                ctx.moveTo(-cx, -cy);
                ctx.lineTo(cx, cy);
                ctx.stroke();
            }

            // Arrows from player and each copy pointing toward the nearest mirror line
            const pts = player ? [player, ...copies] : copies;
            ctx.lineWidth = 1.9;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.globalAlpha = (0.24 + 0.28 * pulse) * clearFade;
            ctx.shadowBlur = isDark ? 4 : 0;
            for (const pt of pts) {
                if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
                let bestD = Infinity;
                let fx = 0;
                let fy = 0;
                for (let i = 0; i < mirrors; i++) {
                    const a = axis + (Math.PI * i) / mirrors;
                    const ux = Math.cos(a);
                    const uy = Math.sin(a);
                    const t = pt.x * ux + pt.y * uy;
                    const mx = ux * t;
                    const my = uy * t;
                    const d = Math.hypot(mx - pt.x, my - pt.y);
                    if (d < bestD) {
                        bestD = d;
                        fx = mx;
                        fy = my;
                    }
                }
                if (!(bestD > 26)) continue;
                const nx = (fx - pt.x) / bestD;
                const ny = (fy - pt.y) / bestD;
                const startDist = Math.min(E.BODY + 16, bestD * 0.35);
                const endDist = Math.max(startDist + 8, bestD - 10);
                if (endDist > bestD - 3) continue;
                const x0 = pt.x + nx * startDist;
                const y0 = pt.y + ny * startDist;
                const x1 = pt.x + nx * endDist;
                const y1 = pt.y + ny * endDist;
                const head = 7;

                ctx.beginPath();
                ctx.moveTo(x0, y0);
                ctx.lineTo(x1, y1);
                ctx.moveTo(x1 - nx * head - ny * head * 0.65, y1 - ny * head + nx * head * 0.65);
                ctx.lineTo(x1, y1);
                ctx.lineTo(x1 - nx * head + ny * head * 0.65, y1 - ny * head - nx * head * 0.65);
                ctx.stroke();
            }
            ctx.restore();
        }

        drawCoachGatherHalos(ctx, coach, pal, reduced, clearFade) {
            const lights = Array.isArray(coach.targets?.lights) ? coach.targets.lights : [];
            if (!lights.length) return;
            const pulse = reduced ? 0.65 : clamp(Number.isFinite(coach.pulse) ? coach.pulse : 0.65, 0, 1);

            ctx.save();
            ctx.lineWidth = 1.6;
            ctx.globalAlpha = (0.22 + 0.28 * pulse) * clearFade;
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            for (const l of lights) {
                if (!l || !Number.isFinite(l.x) || !Number.isFinite(l.y)) continue;
                ctx.strokeStyle = l.ring ? pal.ring : pal.charge;
                const r = (l.ring ? 15.5 : 14) + pulse * 4;
                ctx.beginPath();
                ctx.arc(l.x, l.y, r, 0, TAU);
                ctx.stroke();
            }
            ctx.restore();
        }

        drawCoachNoiseRings(ctx, game, coach, pal, reduced, clearFade, R, E) {
            const list = Array.isArray(coach.targets?.noise) ? coach.targets.noise : (Array.isArray(game.noise) ? game.noise : []);
            if (!list.length) return;
            const pulse = reduced ? 0.65 : clamp(Number.isFinite(coach.pulse) ? coach.pulse : 0.65, 0, 1);

            ctx.save();
            ctx.strokeStyle = pal.dangerRing;
            ctx.lineWidth = 1.8;
            ctx.globalAlpha = (0.28 + 0.26 * pulse) * clearFade;
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            setDashSafe(ctx, [5, 4]);
            for (const n of list) {
                if (!n || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
                let cx = n.x;
                let cy = n.y;
                let rad = (Number.isFinite(n.r) ? n.r : 13) + 10 + pulse * 3.5;
                if (n.warn > 0 && n.kind !== 'sweep' && n.kind !== 'shard') {
                    const k = clamp(1 - n.warn / E.WARN, 0, 1);
                    const dist = Math.hypot(n.x, n.y) || 1;
                    const s = Math.min(1, (R - 14) / dist);
                    cx = n.x * s;
                    cy = n.y * s;
                    rad = (26 - 14 * k) + 8 + pulse * 3;
                }
                ctx.beginPath();
                ctx.arc(cx, cy, rad, 0, TAU);
                ctx.stroke();
            }
            setDashSafe(ctx, []);
            ctx.restore();
        }

        drawCoachMoveLabels(ctx, game, coach, pal, clearFade, R, E) {
            if (typeof ctx.fillText !== 'function') return;
            const player = coach.targets?.player || game.copies?.[0] || null;
            const copies = Array.isArray(coach.targets?.copies) ? coach.targets.copies : (game.copies ? game.copies.slice(1) : []);
            const fontSize = this.popupSize(12);

            ctx.save();
            ctx.font = `700 ${fontSize}px system-ui, -apple-system, "PingFang TC", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 0.72 * clearFade;

            if (player && Number.isFinite(player.x) && Number.isFinite(player.y)) {
                const pos = this.placeCoachLabel(player.x, player.y, '你', fontSize, E.BODY, R);
                ctx.fillStyle = pal.player;
                ctx.fillText('你', pos.x, pos.y);
            }
            for (const c of copies) {
                if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
                const pos = this.placeCoachLabel(c.x, c.y, '分身', fontSize, E.BODY, R);
                ctx.fillStyle = pal.copy;
                ctx.fillText('分身', pos.x, pos.y);
            }
            ctx.restore();
        }

        render(game, options = {}) {
            const ctx = this.ctx;
            if (!ctx || !game) return;
            const E = root.SixfoldEngine;
            const R = E.R;
            const theme = options.theme === 'light' ? 'light' : (options.theme === 'dark' ? 'dark' : this.theme);
            this.theme = theme;
            const isDark = theme !== 'light';
            const pal = isDark ? PALETTES.dark : PALETTES.light;
            const reduced = Boolean(options.reducedMotion);
            this.reducedMotion = reduced;
            const dt = Number.isFinite(options.dt) && options.dt > 0 ? Math.min(options.dt, 0.05) : 0;
            const coach = options.coach && options.coach.visible ? options.coach : null;

            if (this.fx) {
                this.fx.setReduced(reduced);
                this.fx.update(dt);
            }

            if (!reduced && game.state === 'running') {
                this.patternAngle = (this.patternAngle + dt * 0.055) % TAU;
            }

            if (game.state === 'cleared') {
                this.wasCleared = true;
                this.clearElapsed = reduced ? 1 : Math.min(2, this.clearElapsed + dt);
            } else if (this.wasCleared) {
                this.wasCleared = false;
                this.clearElapsed = 0;
            }

            for (const s of this.silks) s.life -= dt;
            this.silks = this.silks.filter(s => s.life > 0);
            for (const g of this.grabStreaks) g.life -= dt;
            this.grabStreaks = this.grabStreaks.filter(g => g.life > 0);

            const ratio = root.CashArcadeFX?.fitCanvas
                ? root.CashArcadeFX.fitCanvas(this.canvas, WIDTH, HEIGHT, 2)
                : 1;
            const sKey = `${theme}:${ratio}:${this.canvas?.width || 0}x${this.canvas?.height || 0}`;
            if (this.spriteKey !== sKey) {
                this.sprites.clear();
                this.spriteKey = sKey;
            }
            const canSprites = Boolean(root.document?.createElement && typeof ctx.drawImage === 'function');
            const shake = this.fx ? this.fx.offset() : { x: 0, y: 0 };
            const originX = CENTER + shake.x;
            const originY = CENTER + shake.y;

            ctx.save();
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            ctx.clearRect(0, 0, WIDTH, HEIGHT);
            ctx.fillStyle = pal.outerBg;
            ctx.fillRect(0, 0, WIDTH, HEIGHT);

            ctx.save();
            ctx.translate(originX, originY);

            // Clip everything inside the kaleidoscope disc (Layers 1..8)
            ctx.save();
            ctx.beginPath();
            ctx.arc(0, 0, R, 0, TAU);
            ctx.clip();

            // Layer 1: Disc base + subtle kaleidoscope pattern
            const bg = this.ensureDiscGradient(ctx, pal, `${sKey}:${R}`, R);
            ctx.fillStyle = bg || pal.discOuter;
            ctx.fillRect(-R, -R, R * 2, R * 2);

            const isBouquet = Boolean(game.level?.endless && game.state === 'lost');
            if (isBouquet) {
                this.transition = null;
                this.renderBouquetLayer(ctx, game, pal, theme, ratio, reduced, dt, R);

                if (this.fx) {
                    ctx.save();
                    ctx.translate(-CENTER, -CENTER);
                    this.fx.draw(ctx, WIDTH, HEIGHT);
                    ctx.restore();
                }

                ctx.restore(); // end disc clip

                const rimR = R + 10;
                ctx.save();
                ctx.strokeStyle = pal.rimTrack;
                ctx.lineWidth = 5;
                ctx.beginPath();
                ctx.arc(0, 0, rimR, 0, TAU);
                ctx.stroke();

                if ((game.count || 0) > 0) {
                    ctx.strokeStyle = pal.chargeFull;
                    ctx.lineWidth = 5.2;
                    ctx.shadowColor = isDark ? pal.chargeFull : 'transparent';
                    ctx.shadowBlur = isDark ? 14 : 0;
                    ctx.beginPath();
                    ctx.arc(0, 0, rimR, 0, TAU);
                    ctx.stroke();
                } else if (game.progress > 0) {
                    ctx.strokeStyle = pal.charge;
                    ctx.lineWidth = 5.2;
                    ctx.lineCap = 'round';
                    ctx.shadowColor = isDark ? pal.charge : 'transparent';
                    ctx.shadowBlur = isDark ? 14 : 0;
                    ctx.beginPath();
                    ctx.arc(0, 0, rimR, -Math.PI / 2, -Math.PI / 2 + TAU * game.progress);
                    ctx.stroke();
                }
                ctx.restore();

                ctx.restore(); // end centered + shake transform
                ctx.restore(); // end root save
                return;
            }

            this.bouquetActive = false;
            const changeDur = root.SixfoldEndless?.CHANGE || 1.8;
            if (reduced || !(game.changing > 0)) this.transition = null;
            const tr = this.transition;
            const trT = tr ? clamp((1 - game.changing) * changeDur, 0, changeDur) : 0;

            this.drawKaleidoscopePattern(ctx, game, pal, isDark, R);

            // Transition: blooming & fading previous flower (100% brightness -> scale ~1.12 -> fade out)
            if (tr?.done?.prints?.length && trT < 1.35) {
                const brightK = clamp(trT / 0.25, 0, 1);
                const fadeK = clamp((trT - 0.25) / 1.1, 0, 1);
                const easeOut = 1 - Math.pow(1 - clamp(trT / 1.35, 0, 1), 3);
                const oldScale = 1 + 0.12 * easeOut;
                const oldAlpha = trT < 0.25 ? (0.38 + 0.62 * brightK) : (1 - fadeK * fadeK);
                if (oldAlpha > 0.01) {
                    ctx.save();
                    ctx.scale(oldScale, oldScale);
                    if (tr.done.turn) ctx.rotate(tr.done.turn);
                    if (this.ensureOldArtLayer(tr.done.prints, theme, ratio)) {
                        ctx.globalAlpha = oldAlpha;
                        ctx.drawImage(this.oldArtCanvas, -CENTER, -CENTER, WIDTH, HEIGHT);
                    } else {
                        renderFlowers(ctx, tr.done.prints, theme, oldAlpha);
                    }
                    ctx.restore();
                }
            }

            // Layer 2: Stained-glass flower window (38% while playing, 0.6s -> 100% on clear; rotates with game.turn)
            const flowerAlpha = game.state === 'cleared'
                ? (reduced ? 1 : 0.38 + 0.62 * clamp(this.clearElapsed / 0.6, 0, 1))
                : 0.38;
            if (game.flowers.length > 0) {
                ctx.save();
                if (game.turn) ctx.rotate(game.turn);
                if (this.ensureArtLayer(game.flowers, theme, ratio)) {
                    ctx.globalAlpha = flowerAlpha;
                    ctx.drawImage(this.artCanvas, -CENTER, -CENTER, WIDTH, HEIGHT);
                } else {
                    renderFlowers(ctx, game.flowers, theme, flowerAlpha);
                }
                ctx.restore();
            }

            // Layer 3: Mirror lines & center core circle (read game.axis dynamically every frame)
            if (tr && trT < 0.4) {
                const oldMirrorAlpha = (1 - trT / 0.4) * (isDark ? 0.52 : 0.48);
                ctx.save();
                ctx.strokeStyle = `rgba(${pal.mirrorRgb}, ${oldMirrorAlpha.toFixed(3)})`;
                ctx.lineWidth = 1.6;
                for (let i = 0; i < tr.from; i++) {
                    const a = tr.oldAxis + (Math.PI * i) / tr.from;
                    const cx = Math.cos(a) * R;
                    const cy = Math.sin(a) * R;
                    ctx.beginPath();
                    ctx.moveTo(-cx, -cy);
                    ctx.lineTo(cx, cy);
                    ctx.stroke();
                }
                ctx.restore();
            }

            const charged = game.charge >= E.MIN_CHARGE;
            const fullCharge = game.charge >= E.MAX_CHARGE;
            const nearMirror = clamp(1 - game.mirrorDistance() / 68, 0, 1);
            const mirrorAlpha = fullCharge
                ? (isDark ? 0.72 + nearMirror * 0.26 : 0.78 + nearMirror * 0.20)
                : charged
                    ? (isDark ? 0.28 + nearMirror * 0.64 : 0.34 + nearMirror * 0.56)
                    : (isDark ? 0.20 + nearMirror * 0.14 : 0.26 + nearMirror * 0.14);
            const mirrorColor = fullCharge ? pal.chargeFull : `rgba(${pal.mirrorRgb}, ${mirrorAlpha.toFixed(3)})`;
            const mirrorWidth = (fullCharge ? 1.9 : 1.2) + (charged ? nearMirror * 1.3 : nearMirror * 0.4);
            const mirrorGrow = tr ? 1 - Math.pow(1 - clamp(trT / 0.45, 0, 1), 3) : 1;
            const lineReach = R * mirrorGrow;

            ctx.save();
            ctx.strokeStyle = mirrorColor;
            ctx.lineWidth = mirrorWidth;
            ctx.shadowColor = isDark ? (fullCharge ? pal.chargeFull : pal.mirror) : 'transparent';
            ctx.shadowBlur = isDark ? (fullCharge ? 16 : 6 + (charged ? nearMirror * 12 : 0)) : 0;
            ctx.globalAlpha = fullCharge ? (0.72 + nearMirror * 0.28) : 1;
            const spinDir = game.level.spin ? Math.sign(game.level.spin) : 0;
            for (let i = 0; i < game.level.mirrors; i++) {
                const a = game.axis + (Math.PI * i) / game.level.mirrors;
                const cx = Math.cos(a) * lineReach;
                const cy = Math.sin(a) * lineReach;
                ctx.beginPath();
                ctx.moveTo(-cx, -cy);
                ctx.lineTo(cx, cy);
                ctx.stroke();
            }
            // Spinning mirror cues: batch all non-overlapping directional triangles at r = 288 into one fill
            if (spinDir && lineReach >= 288) {
                ctx.fillStyle = fullCharge ? pal.chargeFull : pal.mirror;
                ctx.beginPath();
                for (let i = 0; i < game.level.mirrors; i++) {
                    const a = game.axis + (Math.PI * i) / game.level.mirrors;
                    for (const endA of [a, a + Math.PI]) {
                        const tx = Math.cos(endA) * 288;
                        const ty = Math.sin(endA) * 288;
                        const tan = endA + spinDir * (Math.PI / 2);
                        const rx = Math.cos(endA);
                        const ry = Math.sin(endA);
                        const ux = Math.cos(tan);
                        const uy = Math.sin(tan);
                        ctx.moveTo(tx + ux * 5, ty + uy * 5);
                        ctx.lineTo(tx - ux * 3.5 + rx * 4, ty - uy * 3.5 + ry * 4);
                        ctx.lineTo(tx - ux * 3.5 - rx * 4, ty - uy * 3.5 - ry * 4);
                        ctx.closePath();
                    }
                }
                ctx.fill();
            }
            if (game.level.mirrors > 1 && mirrorGrow > 0.05) {
                const nearCore = clamp(1 - Math.hypot(game.p.x, game.p.y) / (E.CORE * 3.2), 0, 1);
                ctx.lineWidth = 1.4 + (charged ? nearCore * 1.4 : 0);
                ctx.strokeStyle = fullCharge ? pal.chargeFull : `rgba(${pal.mirrorRgb}, ${(0.42 + (charged ? nearCore * 0.48 : 0)).toFixed(3)})`;
                ctx.beginPath();
                ctx.arc(0, 0, E.CORE * mirrorGrow, 0, TAU);
                ctx.stroke();
            }
            ctx.restore();

            const clearFade = game.state === 'cleared'
                ? (reduced ? 0 : clamp(1 - this.clearElapsed / 0.55, 0, 1))
                : 1;

            if (coach && (coach.step === 'blast' || coach.marker === 'blast') && clearFade > 0.01) {
                this.drawCoachBlast(ctx, game, coach, pal, isDark, reduced, clearFade, R, lineReach, E);
            }
            if (coach && coach.step === 'gather' && clearFade > 0.01) {
                this.drawCoachGatherHalos(ctx, coach, pal, reduced, clearFade);
            }

            // Layer 4: Lights & rings
            if (clearFade > 0.01 && game.lights.length > 0) {
                const lightSprite = canSprites ? this.getSprite('light', 9.0, 10, ratio, isDark, sc => {
                    sc.strokeStyle = pal.light;
                    sc.lineWidth = 2.0;
                    sc.shadowColor = isDark ? pal.light : 'transparent';
                    sc.shadowBlur = isDark ? 10 : 0;
                    sc.beginPath();
                    drawPolygon(sc, 0, 0, 7.0, 4, 0);
                    sc.closePath();
                    sc.stroke();
                }) : null;
                const ringSprite = canSprites ? this.getSprite('ring', 10.4, 10, ratio, isDark, sc => {
                    sc.strokeStyle = pal.ring;
                    sc.fillStyle = pal.ring;
                    sc.lineWidth = 2.2;
                    sc.shadowColor = isDark ? pal.ring : 'transparent';
                    sc.shadowBlur = isDark ? 10 : 0;
                    sc.beginPath();
                    drawPolygon(sc, 0, 0, 8.2, 4, 0);
                    sc.closePath();
                    sc.stroke();
                    sc.beginPath();
                    sc.arc(0, 0, 2.3, 0, TAU);
                    sc.fill();
                }) : null;

                ctx.save();
                for (const l of game.lights) {
                    const fadeEnd = clamp(l.life / 2, 0, 1);
                    const age = E.LIGHT_LIFE - l.life;
                    const ringIntro = l.ring > 0 && !reduced ? clamp(age / 0.36, 0, 1) : 1;
                    const scale = l.ring > 0 ? (0.25 + 0.75 * ringIntro) : 1;
                    const pulse = reduced ? 1 : 1 + Math.sin(game.time * 6 + l.id) * 0.11;
                    ctx.globalAlpha = (0.26 + 0.74 * fadeEnd) * ringIntro * clearFade;

                    const sp = l.ring ? ringSprite : lightSprite;
                    if (sp) {
                        const s = scale * pulse;
                        ctx.drawImage(sp.canvas, l.x - sp.half * s, l.y - sp.half * s, sp.size * s, sp.size * s);
                        continue;
                    }

                    const r = (l.ring ? 8.2 : 7.0) * scale * pulse;
                    const col = l.ring ? pal.ring : pal.light;
                    ctx.strokeStyle = col;
                    ctx.fillStyle = col;
                    ctx.lineWidth = l.ring ? 2.2 : 2.0;
                    ctx.shadowColor = isDark ? col : 'transparent';
                    ctx.shadowBlur = isDark ? 10 : 0;
                    ctx.beginPath();
                    drawPolygon(ctx, l.x, l.y, r, 4, 0);
                    ctx.closePath();
                    ctx.stroke();
                    if (l.ring) {
                        ctx.beginPath();
                        ctx.arc(l.x, l.y, Math.max(1.5, 2.3 * scale), 0, TAU);
                        ctx.fill();
                    }
                }
                ctx.restore();
            }

            if (coach && coach.step === 'noise' && clearFade > 0.01) {
                this.drawCoachNoiseRings(ctx, game, coach, pal, reduced, clearFade, R, E);
            }

            // Layer 5: Noise & entry warnings (dispatched by kind; sweep & shard never use contracting rings)
            if (clearFade > 0.01 && game.noise.length > 0) {
                const useNoiseSprites = canSprites && typeof ctx.setTransform === 'function';
                let transformed = false;
                const resetBaseTransform = () => {
                    if (transformed) {
                        ctx.setTransform(ratio, 0, 0, ratio, originX * ratio, originY * ratio);
                        transformed = false;
                    }
                };
                const drawRotatedSprite = (sp, x, y, angle) => {
                    const cs = Math.cos(angle) * ratio;
                    const sn = Math.sin(angle) * ratio;
                    ctx.setTransform(cs, sn, -sn, cs, (originX + x) * ratio, (originY + y) * ratio);
                    ctx.drawImage(sp.canvas, -sp.half, -sp.half, sp.size, sp.size);
                    transformed = true;
                };

                ctx.save();
                for (const n of game.noise) {
                    if (n.warn > 0 && n.kind !== 'sweep' && n.kind !== 'shard') {
                        resetBaseTransform();
                        const k = clamp(1 - n.warn / E.WARN, 0, 1);
                        const dist = Math.hypot(n.x, n.y) || 1;
                        const s = Math.min(1, (R - 14) / dist);
                        const warnCol = noiseColor(n.kind, pal);
                        ctx.globalAlpha = (0.35 + 0.65 * k) * clearFade;
                        ctx.strokeStyle = warnCol;
                        ctx.lineWidth = 2.0;
                        ctx.shadowColor = isDark ? warnCol : 'transparent';
                        ctx.shadowBlur = isDark ? 8 : 0;
                        ctx.beginPath();
                        ctx.arc(n.x * s, n.y * s, 26 - 14 * k, 0, TAU);
                        ctx.stroke();
                        ctx.shadowColor = 'transparent';
                        ctx.shadowBlur = 0;
                        continue;
                    }

                    if (useNoiseSprites) {
                        if (n.kind === 'drift') {
                            const r = n.r + 1;
                            const d = n.r * 0.46;
                            const sq = this.getSprite(`driftSq:${n.r}`, r + 2.4, 10, ratio, isDark, sc => {
                                sc.strokeStyle = pal.drift;
                                sc.fillStyle = isDark ? 'rgba(255, 90, 95, 0.16)' : 'rgba(196, 22, 58, 0.12)';
                                sc.lineWidth = 2.4;
                                sc.shadowColor = isDark ? pal.drift : 'transparent';
                                sc.shadowBlur = isDark ? 10 : 0;
                                sc.beginPath();
                                drawPolygon(sc, 0, 0, r, 4, 0);
                                sc.closePath();
                                sc.fill();
                                sc.stroke();
                            });
                            const slash = this.getSprite(`driftSlash:${n.r}`, d * Math.SQRT2 + 2.4, 10, ratio, isDark, sc => {
                                sc.strokeStyle = pal.drift;
                                sc.lineWidth = 2.4;
                                sc.shadowColor = isDark ? pal.drift : 'transparent';
                                sc.shadowBlur = isDark ? 10 : 0;
                                sc.beginPath();
                                sc.moveTo(-d, d);
                                sc.lineTo(d, -d);
                                sc.stroke();
                            });
                            if (sq && slash) {
                                const spin = reduced ? 0.35 : game.time * 1.4 + n.id;
                                ctx.globalAlpha = clearFade;
                                drawRotatedSprite(sq, n.x, n.y, spin);
                                resetBaseTransform();
                                ctx.drawImage(slash.canvas, n.x - slash.half, n.y - slash.half, slash.size, slash.size);
                                continue;
                            }
                        } else if (n.kind === 'seek') {
                            const r = n.r + 2.2;
                            const sp = this.getSprite(`seek:${n.r}`, r + 2.4, 10, ratio, isDark, sc => {
                                sc.strokeStyle = pal.seek;
                                sc.fillStyle = isDark ? 'rgba(255, 154, 61, 0.18)' : 'rgba(168, 70, 0, 0.12)';
                                sc.lineWidth = 2.4;
                                sc.shadowColor = isDark ? pal.seek : 'transparent';
                                sc.shadowBlur = isDark ? 10 : 0;
                                sc.beginPath();
                                drawPolygon(sc, 0, 0, r, 3, 0);
                                sc.closePath();
                                sc.fill();
                                sc.stroke();
                                sc.beginPath();
                                sc.arc(0, 0, 3.2, 0, TAU);
                                sc.fillStyle = pal.seek;
                                sc.fill();
                            });
                            if (sp) {
                                let heading = Math.atan2(n.vy, n.vx);
                                if (!Number.isFinite(heading) || (n.vx === 0 && n.vy === 0)) heading = Math.atan2(-n.y, -n.x);
                                ctx.globalAlpha = clearFade;
                                drawRotatedSprite(sp, n.x, n.y, heading);
                                continue;
                            }
                        } else if (n.kind === 'gem') {
                            const r = n.r + 1;
                            const sp = this.getSprite(`gem:${n.r}`, r + 2.4, 10, ratio, isDark, sc => {
                                sc.strokeStyle = pal.gem;
                                sc.fillStyle = isDark ? 'rgba(255, 143, 199, 0.16)' : 'rgba(163, 35, 107, 0.12)';
                                sc.lineWidth = 2.4;
                                sc.shadowColor = isDark ? pal.gem : 'transparent';
                                sc.shadowBlur = isDark ? 10 : 0;
                                sc.beginPath();
                                drawPolygon(sc, 0, 0, r, 6, 0);
                                sc.closePath();
                                sc.fill();
                                sc.stroke();
                                sc.beginPath();
                                for (let i = 0; i < 3; i++) {
                                    const a = (TAU * i) / 3;
                                    sc.moveTo(0, 0);
                                    sc.lineTo(Math.cos(a) * r, Math.sin(a) * r);
                                }
                                sc.stroke();
                            });
                            if (sp) {
                                const spin = reduced ? 0.3 : game.time * 0.55 + n.id;
                                ctx.globalAlpha = clearFade;
                                drawRotatedSprite(sp, n.x, n.y, spin);
                                continue;
                            }
                        } else if (n.kind === 'shard') {
                            const r = n.r + 2;
                            const sp = this.getSprite(`shard:${n.r}`, r + 2.1, 8, ratio, isDark, sc => {
                                sc.strokeStyle = pal.shard;
                                sc.fillStyle = isDark ? 'rgba(255, 143, 199, 0.22)' : 'rgba(163, 35, 107, 0.15)';
                                sc.lineWidth = 2.1;
                                sc.shadowColor = isDark ? pal.shard : 'transparent';
                                sc.shadowBlur = isDark ? 8 : 0;
                                sc.beginPath();
                                drawPolygon(sc, 0, 0, r, 3, 0);
                                sc.closePath();
                                sc.fill();
                                sc.stroke();
                            });
                            if (sp) {
                                let heading = Math.atan2(n.vy, n.vx);
                                if (!Number.isFinite(heading) || (n.vx === 0 && n.vy === 0)) heading = 0;
                                ctx.globalAlpha = clearFade * (n.warn > 0 ? 0.45 : 1);
                                drawRotatedSprite(sp, n.x, n.y, heading);
                                continue;
                            }
                        } else if (n.kind === 'twin') {
                            const w = n.r + 4.5;
                            const sp = this.getSprite(`twin:${n.r}`, w + 2.4, 10, ratio, isDark, sc => {
                                sc.strokeStyle = pal.twin;
                                sc.fillStyle = isDark ? 'rgba(255, 176, 156, 0.16)' : 'rgba(138, 63, 31, 0.12)';
                                sc.lineWidth = 2.4;
                                sc.shadowColor = isDark ? pal.twin : 'transparent';
                                sc.shadowBlur = isDark ? 10 : 0;
                                sc.beginPath();
                                sc.moveTo(0, -w);
                                if (typeof sc.quadraticCurveTo === 'function') {
                                    sc.quadraticCurveTo(w * 0.95, 0, 0, w);
                                    sc.quadraticCurveTo(-w * 0.95, 0, 0, -w);
                                } else {
                                    sc.lineTo(w * 0.95, 0);
                                    sc.lineTo(0, w);
                                    sc.lineTo(-w * 0.95, 0);
                                    sc.closePath();
                                }
                                sc.fill();
                                sc.stroke();
                                sc.beginPath();
                                sc.moveTo(-4.5, 0);
                                sc.lineTo(4.5, 0);
                                sc.stroke();
                            });
                            if (sp) {
                                ctx.globalAlpha = clearFade;
                                drawRotatedSprite(sp, n.x, n.y, Math.atan2(n.y, n.x));
                                continue;
                            }
                        }
                    }

                    resetBaseTransform();
                    ctx.globalAlpha = clearFade;
                    const drawer = NOISE_DRAWERS[n.kind] || NOISE_DRAWERS.default;
                    drawer(ctx, n, game, pal, isDark, reduced);
                }
                ctx.restore();
            }

            // Layer 6: Ghost warnings (dashed hollow circle or dashed sweep segment, NO fill, NO glow)
            const ghosts = game.ghosts();
            const threatenedCopies = new Set();
            if (clearFade > 0.01 && ghosts.length > 0) {
                ctx.save();
                ctx.shadowColor = 'transparent';
                ctx.shadowBlur = 0;
                setDashSafe(ctx, [5, 4]);
                for (const q of ghosts) {
                    const near = clamp(q.near, 0, 1);
                    if (near > 0.6) threatenedCopies.add(q.copy);
                    ctx.strokeStyle = `rgba(${pal.ghostRgb}, ${(0.25 + near * 0.75).toFixed(3)})`;
                    ctx.lineWidth = 1.7 + near * 0.8;
                    ctx.beginPath();
                    if (q.kind === 'sweep') {
                        ctx.moveTo(q.x1, q.y1);
                        ctx.lineTo(q.x2, q.y2);
                    } else {
                        ctx.arc(q.x, q.y, q.r, 0, TAU);
                    }
                    ctx.stroke();
                }
                setDashSafe(ctx, []);
                ctx.restore();
            }

            // Layer 7: Merge light silks, grab streaks, blast rings, particles & popups
            for (const s of this.silks) {
                const t = clamp(s.life / s.max, 0, 1);
                ctx.save();
                ctx.globalAlpha = t * 0.85;
                ctx.strokeStyle = s.core ? pal.chargeFull : pal.mergeSilk;
                ctx.lineWidth = s.core ? 2.4 : 1.8;
                ctx.shadowColor = isDark ? (s.core ? pal.chargeFull : pal.mergeSilk) : 'transparent';
                ctx.shadowBlur = isDark ? 10 : 0;
                ctx.beginPath();
                for (const [x0, y0, x1, y1] of s.pairs) {
                    ctx.moveTo(x0, y0);
                    ctx.lineTo(x1, y1);
                }
                ctx.stroke();
                ctx.restore();
            }

            if (this.grabStreaks.length > 0) {
                ctx.save();
                ctx.lineWidth = 2.0;
                for (const g of this.grabStreaks) {
                    const t = clamp(g.life / g.max, 0, 1);
                    const headX = g.x1 + (g.x0 - g.x1) * t;
                    const headY = g.y1 + (g.y0 - g.y1) * t;
                    ctx.globalAlpha = t * 0.9;
                    ctx.strokeStyle = g.color;
                    ctx.beginPath();
                    ctx.moveTo(headX, headY);
                    ctx.lineTo(g.x1, g.y1);
                    ctx.stroke();
                }
                ctx.restore();
            }

            // The engine stops the moment a stage is cleared, so finish the last blast here.
            const grown = game.state === 'cleared' ? this.clearElapsed * BLAST_SPEED : 0;
            for (const b of game.blasts) {
                const r = b.r + grown;
                if (r >= b.max) continue;
                const k = clamp(1 - r / Math.max(1, b.max), 0, 1);
                const rgb = b.burst.core ? pal.blastCoreRgb : pal.blastRgb;
                ctx.save();
                ctx.strokeStyle = `rgba(${rgb}, ${(0.32 + k * 0.68).toFixed(3)})`;
                ctx.lineWidth = (b.burst.core ? 4.2 : 3.0) + 6.5 * k;
                ctx.shadowColor = isDark ? `rgb(${rgb})` : 'transparent';
                ctx.shadowBlur = isDark ? (b.burst.core ? 24 : 16) : 0;
                ctx.beginPath();
                ctx.arc(b.x, b.y, Math.max(1, r), 0, TAU);
                ctx.stroke();
                ctx.restore();
            }

            // Layer 8: Copies (draw copies first, player [0] LAST; fade out on clear; slide new copies on bloom)
            if (clearFade > 0.01) {
                const rawCopies = game.copies;
                const copies = tr && trT < 0.5 ? this.computeTransitionCopies(rawCopies, game, tr, trT, E) : rawCopies;
                const blinkHide = !reduced && game.invuln > 0.36 && !tr && (Math.floor(game.time * 18) % 2 === 1);
                const segStep = TAU / E.MAX_CHARGE;
                const segGap = 0.09;
                const arcColor = fullCharge ? pal.chargeFull : pal.charge;

                if (tr && trT < 0.5) {
                    const silkAlpha = (1 - clamp(trT / 0.5, 0, 1)) * 0.72 * clearFade;
                    if (silkAlpha > 0.02) {
                        ctx.save();
                        ctx.globalAlpha = silkAlpha;
                        ctx.strokeStyle = pal.mergeSilk;
                        ctx.lineWidth = 1.8;
                        ctx.shadowColor = isDark ? pal.mergeSilk : 'transparent';
                        ctx.shadowBlur = isDark ? 8 : 0;
                        ctx.beginPath();
                        for (let i = 1; i < copies.length; i++) {
                            if (!copies[i].isNew) continue;
                            ctx.moveTo(game.p.x, game.p.y);
                            ctx.lineTo(copies[i].x, copies[i].y);
                        }
                        ctx.stroke();
                        ctx.restore();
                    }
                }

                const playerSprite = canSprites ? this.getSprite('player', E.BODY + 3.7, 14, ratio, isDark, sc => {
                    sc.fillStyle = pal.playerCore;
                    sc.beginPath();
                    sc.arc(0, 0, E.BODY * 0.74, 0, TAU);
                    sc.fill();
                    sc.strokeStyle = pal.player;
                    sc.lineWidth = 2.5;
                    sc.shadowColor = isDark ? pal.player : 'transparent';
                    sc.shadowBlur = isDark ? 14 : 0;
                    sc.beginPath();
                    sc.arc(0, 0, E.BODY + 1.2, 0, TAU);
                    sc.stroke();
                }) : null;
                const copySprite = canSprites ? this.getSprite('copy', E.BODY + 2.5, 10, ratio, isDark, sc => {
                    sc.fillStyle = pal.copyFill;
                    sc.beginPath();
                    sc.arc(0, 0, E.BODY * 0.58, 0, TAU);
                    sc.fill();
                    sc.strokeStyle = pal.copy;
                    sc.lineWidth = 1.9;
                    sc.shadowColor = isDark ? pal.copy : 'transparent';
                    sc.shadowBlur = isDark ? 10 : 0;
                    sc.beginPath();
                    sc.arc(0, 0, E.BODY + 0.6, 0, TAU);
                    sc.stroke();
                }) : null;
                const dangerSprite = canSprites && threatenedCopies.size > 0 ? this.getSprite('danger', E.BODY + 13.4, 10, ratio, isDark, sc => {
                    sc.strokeStyle = pal.dangerRing;
                    sc.lineWidth = 2.4;
                    sc.shadowColor = isDark ? pal.dangerRing : 'transparent';
                    sc.shadowBlur = isDark ? 10 : 0;
                    sc.beginPath();
                    sc.arc(0, 0, E.BODY + 11, 0, TAU);
                    sc.stroke();
                }) : null;
                const chargeCount = clamp(Math.floor(game.charge), 0, E.MAX_CHARGE);
                const chargeSprite = canSprites && chargeCount > 0
                    ? this.getSprite(`charge:${chargeCount}`, E.BODY + 6 + (fullCharge ? 3.2 : 2.7), fullCharge ? 14 : 8, ratio, isDark, sc => {
                        sc.strokeStyle = arcColor;
                        sc.lineWidth = fullCharge ? 3.2 : 2.7;
                        sc.shadowColor = isDark ? arcColor : 'transparent';
                        sc.shadowBlur = isDark ? (fullCharge ? 14 : 8) : 0;
                        const arcR = E.BODY + 6;
                        for (let seg = 0; seg < chargeCount; seg++) {
                            const a0 = -Math.PI / 2 + seg * segStep + segGap * 0.5;
                            const a1 = -Math.PI / 2 + (seg + 1) * segStep - segGap * 0.5;
                            sc.beginPath();
                            sc.arc(0, 0, arcR, a0, a1);
                            sc.stroke();
                        }
                    })
                    : null;

                const copyAlpha = (blinkHide ? 0.32 : 1) * clearFade;
                const dangerPulse = threatenedCopies.size > 0
                    ? (reduced ? 1 : (0.55 + 0.45 * Math.sin(game.time * 26)))
                    : 0;

                ctx.save();
                for (let i = copies.length - 1; i >= 0; i--) {
                    const c0 = copies[i];
                    const isPlayer = i === 0;

                    // Threatened copy alert ring (ghost.near > 0.6)
                    if (!isPlayer && threatenedCopies.has(i)) {
                        ctx.globalAlpha = (0.5 + 0.5 * dangerPulse) * clearFade;
                        if (dangerSprite) {
                            ctx.drawImage(dangerSprite.canvas, c0.x - dangerSprite.half, c0.y - dangerSprite.half, dangerSprite.size, dangerSprite.size);
                        } else {
                            ctx.strokeStyle = pal.dangerRing;
                            ctx.lineWidth = 2.4;
                            ctx.shadowColor = isDark ? pal.dangerRing : 'transparent';
                            ctx.shadowBlur = isDark ? 10 : 0;
                            ctx.beginPath();
                            ctx.arc(c0.x, c0.y, E.BODY + 11, 0, TAU);
                            ctx.stroke();
                            ctx.shadowColor = 'transparent';
                            ctx.shadowBlur = 0;
                        }
                    }

                    // Reduced-motion calm invulnerability ring
                    if (reduced && game.invuln > 0.36) {
                        ctx.globalAlpha = 0.45 * clearFade;
                        ctx.strokeStyle = pal.mirror;
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.arc(c0.x, c0.y, E.BODY + 10, 0, TAU);
                        ctx.stroke();
                    }

                    // Body
                    ctx.globalAlpha = copyAlpha;
                    const bodySp = isPlayer ? playerSprite : copySprite;
                    if (bodySp) {
                        ctx.drawImage(bodySp.canvas, c0.x - bodySp.half, c0.y - bodySp.half, bodySp.size, bodySp.size);
                    } else {
                        ctx.fillStyle = isPlayer ? pal.playerCore : pal.copyFill;
                        ctx.beginPath();
                        ctx.arc(c0.x, c0.y, isPlayer ? E.BODY * 0.74 : E.BODY * 0.58, 0, TAU);
                        ctx.fill();

                        ctx.strokeStyle = isPlayer ? pal.player : pal.copy;
                        ctx.lineWidth = isPlayer ? 2.5 : 1.9;
                        ctx.shadowColor = isDark ? (isPlayer ? pal.player : pal.copy) : 'transparent';
                        ctx.shadowBlur = isDark ? (isPlayer ? 14 : 10) : 0;
                        ctx.beginPath();
                        ctx.arc(c0.x, c0.y, E.BODY + (isPlayer ? 1.2 : 0.6), 0, TAU);
                        ctx.stroke();
                        ctx.shadowColor = 'transparent';
                        ctx.shadowBlur = 0;
                    }

                    // 12-segment charge arc around each copy
                    if (chargeCount > 0) {
                        if (chargeSprite) {
                            ctx.drawImage(chargeSprite.canvas, c0.x - chargeSprite.half, c0.y - chargeSprite.half, chargeSprite.size, chargeSprite.size);
                        } else {
                            ctx.strokeStyle = arcColor;
                            ctx.lineWidth = fullCharge ? 3.2 : 2.7;
                            ctx.shadowColor = isDark ? arcColor : 'transparent';
                            ctx.shadowBlur = isDark ? (fullCharge ? 14 : 8) : 0;
                            const arcR = E.BODY + 6;
                            ctx.beginPath();
                            for (let seg = 0; seg < chargeCount; seg++) {
                                const a0 = -Math.PI / 2 + seg * segStep + segGap * 0.5;
                                const a1 = -Math.PI / 2 + (seg + 1) * segStep - segGap * 0.5;
                                ctx.moveTo(c0.x + Math.cos(a0) * arcR, c0.y + Math.sin(a0) * arcR);
                                ctx.arc(c0.x, c0.y, arcR, a0, a1);
                            }
                            ctx.stroke();
                            ctx.shadowColor = 'transparent';
                            ctx.shadowBlur = 0;
                        }
                    }
                }
                ctx.restore();
            }

            if (coach && coach.step === 'move' && clearFade > 0.01) {
                this.drawCoachMoveLabels(ctx, game, coach, pal, clearFade, R, E);
            }

            // Lost state gentle dim over disc
            if (game.state === 'lost') {
                ctx.fillStyle = isDark ? 'rgba(5, 8, 22, 0.36)' : 'rgba(18, 36, 56, 0.16)';
                ctx.fillRect(-R, -R, R * 2, R * 2);
            }

            // Draw CashArcadeFX particles, popups & flashes clipped inside the disc
            if (this.fx) {
                ctx.save();
                ctx.translate(-CENTER, -CENTER);
                this.fx.draw(ctx, WIDTH, HEIGHT);
                ctx.restore();
            }

            ctx.restore(); // end disc clip

            // Layer 9: Outer bloom progress ring (clockwise from 12 o'clock)
            const rimR = R + 10;
            ctx.save();
            ctx.strokeStyle = pal.rimTrack;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(0, 0, rimR, 0, TAU);
            ctx.stroke();

            if (game.progress > 0) {
                const progColor = game.state === 'cleared' ? pal.chargeFull : pal.charge;
                ctx.strokeStyle = progColor;
                ctx.lineWidth = 5.2;
                ctx.lineCap = 'round';
                ctx.shadowColor = isDark ? progColor : 'transparent';
                ctx.shadowBlur = isDark ? 14 : 0;
                ctx.beginPath();
                ctx.arc(0, 0, rimR, -Math.PI / 2, -Math.PI / 2 + TAU * game.progress);
                ctx.stroke();
            }
            ctx.restore();

            ctx.restore(); // end centered + shake transform
            ctx.restore(); // end root save
        }
    }

    /* 1200x1200 keepsake stained-glass PNG card (Section 7). Read-only on game, never touches main canvas or neon-glow. */
    function drawCard(canvas, game) {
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

        const pal = PALETTES.dark;
        const fmtNum = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = pal.outerBg;
        ctx.fillRect(0, 0, CARD, CARD);

        // Disc backdrop, mirror lines, and 100% stained-glass petals clipped inside disc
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

        ctx.save();
        ctx.translate(CX, CY);
        ctx.scale(SCALE, SCALE);
        if (game.turn) ctx.rotate(game.turn);

        // Mirror lines: 1px on card, alpha 0.22, rotated together with flowers
        ctx.save();
        ctx.strokeStyle = pal.mirror;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1 / SCALE;
        const mirrors = game.level?.mirrors || 1;
        const baseAxis = Number.isFinite(game.level?.axis) ? game.level.axis : Math.PI / 2;
        for (let i = 0; i < mirrors; i++) {
            const a = baseAxis + (Math.PI * i) / mirrors;
            ctx.beginPath();
            ctx.moveTo(-Math.cos(a) * 300, -Math.sin(a) * 300);
            ctx.lineTo(Math.cos(a) * 300, Math.sin(a) * 300);
            ctx.stroke();
        }
        ctx.restore();

        if (Array.isArray(game.flowers) && game.flowers.length > 0) {
            renderFlowers(ctx, game.flowers, 'dark');
        }
        ctx.restore();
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

        // Bottom-left caption: level name (44px bold) + time & score (24px)
        const name = game.level?.name || '鏡花六影';
        const sec = Number.isFinite(game.time) ? game.time.toFixed(1) : '0.0';
        const scoreStr = fmtNum(game.score);
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#eef6ff';
        ctx.font = '700 44px system-ui, -apple-system, "PingFang TC", sans-serif';
        ctx.fillText(name, 64, 1106);
        ctx.fillStyle = '#93afc9';
        ctx.font = '600 24px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.fillText(`${sec} 秒 · ${scoreStr} 分`, 64, 1146);

        // Bottom-right caption: 3 stars (40px) + brand line (22px)
        const earned = clamp(Number(game.stars) || 0, 0, 3);
        const starsText = '★'.repeat(earned) + '☆'.repeat(3 - earned);
        ctx.textAlign = 'right';
        ctx.fillStyle = pal.chargeFull;
        ctx.font = '700 40px system-ui, -apple-system, sans-serif';
        ctx.fillText(starsText, CARD - 64, 1106);
        ctx.fillStyle = '#93afc9';
        ctx.font = '600 22px ui-monospace, SFMono-Regular, Consolas, monospace';
        ctx.fillText('鏡花六影 SIXFOLD · CashArcade', CARD - 64, 1146);
        ctx.restore();

        ctx.restore();
        return true;
    }

    const api = Object.freeze({ Renderer, WIDTH, HEIGHT, CENTER, PALETTES, drawFlower, renderFlowers, drawCard });
    root.SixfoldRenderer = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
