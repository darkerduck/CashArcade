(() => {
    'use strict';
    const { WIDTH, HEIGHT, DIRS } = PrismStack;
    const W = 368, H = 620;
    const DARK = {
        background: '#060c18',
        a: '#091f34',
        b: '#170d2c',
        grid: '#18344a',
        gridDot: 'rgba(87, 241, 227, 0.24)',
        tileTop: '#163854',
        tileBot: '#091928',
        bevelHi: '#347fa0',
        bevelLo: '#040e18',
        edge: '#245873',
        pipe: '#57f1e3',
        halo: 'rgba(87, 241, 227, 0.26)',
        active: '#ffeb89',
        activeHalo: 'rgba(255, 235, 137, 0.38)',
        fiber: '#f0ffff',
        center: '#e6fffd',
        text: '#86b7ca',
        frame: '#57f1e3',
        bolt: '#ff9ad5',
        trace: 'rgba(87, 241, 227, 0.38)'
    };
    const LIGHT = {
        background: '#e5eff5',
        a: '#f3fbff',
        b: '#e6e5f4',
        grid: '#c6d8e3',
        gridDot: 'rgba(0, 135, 120, 0.22)',
        tileTop: '#ffffff',
        tileBot: '#e4f0f7',
        bevelHi: '#ffffff',
        bevelLo: '#b3c9d8',
        edge: '#96b5c8',
        pipe: '#008778',
        halo: 'rgba(0, 135, 120, 0.18)',
        active: '#9c5a00',
        activeHalo: 'rgba(156, 90, 0, 0.24)',
        fiber: '#ffffff',
        center: '#0e4c5e',
        text: '#35596c',
        frame: '#4f8ea6',
        bolt: '#a8467f',
        trace: 'rgba(122, 169, 189, 0.45)'
    };

    const outBack = t => { const x = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.70158 * x ** 3 + 1.70158 * x ** 2; };

    function radialGlow(c, x, y, r, inner, mid = null) {
        if (!(r > 0)) return;
        const g = c.createRadialGradient?.(x, y, 0, x, y, r);
        if (!g || typeof g.addColorStop !== 'function') return;
        g.addColorStop(0, inner);
        if (mid) g.addColorStop(0.45, mid);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
    }

    class Renderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.palette = DARK;
            this.fx = globalThis.CashArcadeFX?.createFx({ maxParticles: 320 }) ?? null;
            this.lights = [];
            this.vis = null;
            this.pieceRef = null;
            this.last = 0;
            this.clock = 0;
            this.prevBoard = null;
            this.prevClearing = [];
            this.fall = null;
            this.fallAge = 0;
            this.clearAge = 0;
        }
        get busy() { return Boolean(this.fx?.busy || this.lights.length || this.fall); }
        addLight(x, y, rgb, radius, alpha, life) {
            this.lights.push({ x, y, rgb, radius, alpha, life, max: life });
            if (this.lights.length > 18) this.lights.shift();
        }
        // Jewel-like 3D beveled optical circuit tile. Calls c.arc() exactly once per tile.
        tile(x, y, mask, size, alpha = 1, glow = false, reducedMotion = false, lit = 1, light = false) {
            const c = this.ctx, p = this.palette;
            c.save();
            if (alpha !== 1) c.globalAlpha = alpha;
            c.translate(x, y);

            // Soft additive radial illumination around active / igniting tiles in dark theme
            if (glow && !light && !reducedMotion && alpha === 1) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                radialGlow(c, size / 2, size / 2, size * 0.92, 'rgba(255, 235, 137, 0.24)', 'rgba(87, 241, 227, 0.08)');
                c.restore();
            }

            // Directional metallic-glass tile body
            const tileGrad = c.createLinearGradient(2, 2, size - 2, size - 2);
            tileGrad.addColorStop(0, p.tileTop);
            tileGrad.addColorStop(1, p.tileBot);
            c.fillStyle = tileGrad;
            c.fillRect(2, 2, size - 4, size - 4);

            // Crisp chamfered bevel edges
            c.fillStyle = p.bevelHi;
            c.fillRect(2, 2, size - 4, 2);
            c.fillRect(2, 2, 2, size - 4);
            c.fillStyle = p.bevelLo;
            c.fillRect(2, size - 4, size - 4, 2);
            c.fillRect(size - 4, 2, 2, size - 4);

            c.strokeStyle = glow ? p.active : p.edge;
            c.lineWidth = glow ? 1.4 : 1;
            c.strokeRect(2.5, 2.5, size - 5, size - 5);

            // Multi-layer optical fiber plasma conduits (bloom + tube + white core)
            c.lineCap = 'round';
            const core = glow ? p.active : p.pipe;
            const halo = glow ? p.activeHalo : p.halo;
            const layers = [
                [Math.max(8, size * .32), halo],
                [Math.max(3.2, size * .13) * lit, core],
                [Math.max(1.2, size * .045), glow ? '#ffffff' : p.fiber]
            ];
            for (const [width, color] of layers) {
                c.strokeStyle = color;
                c.lineWidth = width;
                for (const [dx, dy, bit] of DIRS) {
                    if (mask & bit) {
                        c.beginPath();
                        c.moveTo(size / 2, size / 2);
                        c.lineTo(size / 2 + dx * size / 2, size / 2 + dy * size / 2);
                        c.stroke();
                    }
                }
            }

            // Central optical junction hub (exactly one c.arc call per tile)
            c.fillStyle = glow ? '#ffffff' : p.center;
            c.beginPath();
            c.arc(size / 2, size / 2, size * .10, 0, Math.PI * 2);
            c.fill();

            c.strokeStyle = core;
            c.lineWidth = 1.3;
            c.strokeRect(size * .33, size * .33, size * .34, size * .34);

            c.restore();
        }
        // Track board changes between frames to drive spawn tweening, clear bursts and eased collapse.
        observe(game, size, ox, oy, dt, reducedMotion) {
            const fx = this.fx, p = this.palette;
            if (game.piece !== this.pieceRef) {
                this.pieceRef = game.piece;
                this.vis = game.piece ? { x: game.piece.x, y: game.piece.y } : null;
            } else if (game.piece && this.vis) {
                const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 30);
                this.vis.x += (game.piece.x - this.vis.x) * k;
                this.vis.y += (game.piece.y - this.vis.y) * k;
                if (Math.abs(this.vis.x - game.piece.x) < .01) this.vis.x = game.piece.x;
                if (Math.abs(this.vis.y - game.piece.y) < .01) this.vis.y = game.piece.y;
            }
            const clearing = game.clearing;
            if (clearing.length && !this.prevClearing.length) {
                this.clearAge = 0;
                const cx = clearing.reduce((s, [x]) => s + ox + (x + .5) * size, 0) / clearing.length;
                const cy = clearing.reduce((s, [, y]) => s + oy + (y + .5) * size, 0) / clearing.length;
                this.addLight(cx, cy, '255,235,137', 190, 0.72, 0.52);
                if (fx) {
                    fx.popup(W / 2, H / 2 - 42, '+' + clearing.length * clearing.length * 25 * game.chain, { color: p.active, size: 19 });
                    fx.burst(cx, cy, { kind: 'ring', color: p.active, size: 120, life: .44 });
                    fx.shake(Math.min(.5, .14 + clearing.length * .02));
                    fx.flash(p.pipe, .09, .20);
                }
            }
            if (!clearing.length && this.prevClearing.length && this.prevBoard) {
                const gone = new Set(this.prevClearing.map(([x, y]) => y * WIDTH + x));
                for (const [x, y] of this.prevClearing) {
                    const px = ox + (x + .5) * size, py = oy + (y + .5) * size;
                    fx?.burst(px, py, { kind: 'shard', color: p.active, count: 5, speed: 170, life: .58, size: 1.9 });
                    fx?.burst(px, py, { kind: 'spark', color: p.pipe, count: 4, speed: 210, life: .40, size: 1.5 });
                }
                this.fall = Array.from({ length: HEIGHT }, () => new Array(WIDTH).fill(0));
                for (let x = 0; x < WIDTH; x++) {
                    const old = [];
                    for (let y = HEIGHT - 1; y >= 0; y--) if (this.prevBoard[y][x] && !gone.has(y * WIDTH + x)) old.push(y);
                    let row = HEIGHT - 1;
                    for (const from of old) { this.fall[row][x] = row - from; row--; }
                }
                this.fallAge = 0;
            }
            this.prevClearing = clearing.slice();
            this.prevBoard = game.board.map(row => row.slice());
            this.clearAge += dt;
            this.fallAge += dt;
            if (this.fall && this.fallAge > .26) this.fall = null;
        }
        render(game, reducedMotion = false, light = false) {
            this.palette = light ? LIGHT : DARK;
            const now = globalThis.performance?.now?.() ?? 0;
            const dt = this.last ? Math.min(.05, Math.max(0, (now - this.last) / 1000)) : 0;
            this.last = now; this.clock += dt;

            // Crisp HiDPI backing resolution scaled for enlarged widescreen portrait display (capped at 2x)
            const dpr = Math.min(2, Number(globalThis.devicePixelRatio) || 1);
            const cssH = this.canvas.getBoundingClientRect?.().height || H;
            const targetRatio = Math.max(1, Math.min(2, Math.max(dpr, (cssH / H) * dpr)));
            const bw = Math.round(W * targetRatio), bh = Math.round(H * targetRatio);
            if (this.canvas && typeof this.canvas.getBoundingClientRect === 'function' && (this.canvas.width !== bw || this.canvas.height !== bh)) {
                this.canvas.width = bw;
                this.canvas.height = bh;
            }
            const ratio = this.canvas.width ? this.canvas.width / W : (globalThis.CashArcadeFX?.fitCanvas(this.canvas, W, H) ?? 1);

            const c = this.ctx, p = this.palette, w = W, h = H;
            if (typeof c.setTransform === 'function') c.setTransform(ratio, 0, 0, ratio, 0, 0);
            this.fx?.setReduced(reducedMotion);
            this.fx?.update(dt);
            for (let i = this.lights.length - 1; i >= 0; i--) {
                this.lights[i].life -= dt;
                if (this.lights[i].life <= 0) this.lights.splice(i, 1);
            }

            const size = Math.min((w - 48) / WIDTH, (h - 60) / HEIGHT);
            const ox = (w - WIDTH * size) / 2, oy = 28;
            this.observe(game, size, ox, oy, dt, reducedMotion);

            c.fillStyle = p.background;
            c.fillRect(0, 0, w, h);

            c.save();
            this.fx?.apply(c);

            // Cabinet optical frame: glowing outer bezel, corner bolts & deep motherboard gradient
            c.fillStyle = light ? 'rgba(79,142,166,0.18)' : 'rgba(87,241,227,0.16)';
            c.fillRect(ox - 14, oy - 14, WIDTH * size + 28, HEIGHT * size + 28);
            c.fillStyle = p.background;
            c.fillRect(ox - 11, oy - 11, WIDTH * size + 22, HEIGHT * size + 22);
            c.strokeStyle = p.frame;
            c.lineWidth = 2;
            c.strokeRect(ox - 9, oy - 9, WIDTH * size + 18, HEIGHT * size + 18);

            // Corner LED bolts
            for (const [bx, by] of [
                [ox - 9, oy - 9], [ox + WIDTH * size + 9, oy - 9],
                [ox - 9, oy + HEIGHT * size + 9], [ox + WIDTH * size + 9, oy + HEIGHT * size + 9]
            ]) {
                if (!light && !reducedMotion) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    radialGlow(c, bx, by, 18, 'rgba(255, 154, 213, 0.42)');
                    c.restore();
                }
                c.fillStyle = p.bolt;
                c.fillRect(bx - 3, by - 3, 6, 6);
            }

            const gradient = c.createLinearGradient(0, 0, w, h);
            gradient.addColorStop(0, p.a);
            gradient.addColorStop(1, p.b);
            c.fillStyle = gradient;
            c.fillRect(ox - 8, oy - 8, WIDTH * size + 16, HEIGHT * size + 16);

            // Soft volumetric ambient board glow in dark theme
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                radialGlow(c, w * 0.5, h * 0.38, 220, 'rgba(46, 178, 198, 0.14)', 'rgba(136, 72, 214, 0.05)');
                radialGlow(c, w * 0.5, h * 0.78, 190, 'rgba(168, 72, 186, 0.11)');
                c.restore();
            }

            // Live optical circuit pulses racing down board bus columns
            if (!reducedMotion) {
                for (let x = 0; x < WIDTH; x++) {
                    const y = (this.clock * (42 + x * 9) + x * 97) % (HEIGHT * size);
                    const tx = ox + (x + .5) * size;
                    c.fillStyle = p.trace;
                    c.fillRect(tx - 1, oy + y, 2, size * .85);
                    if (!light) {
                        c.fillStyle = '#d8fffb';
                        c.fillRect(tx - 1.5, oy + y + size * .78, 3, 3);
                    }
                }
            }

            // Transient circuit-ignition dynamic point lights
            if (!light && this.lights.length) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                for (const l of this.lights) {
                    const t = Math.max(0, l.life / l.max);
                    radialGlow(c, l.x, l.y, l.radius * (1.2 - 0.2 * t), `rgba(${l.rgb}, ${(l.alpha * t * t).toFixed(3)})`);
                }
                c.restore();
            }

            // Board grid + subtle junction nodes + placed tiles
            const clearing = game.clearing, order = new Map(clearing.map(([x, y], i) => [y * WIDTH + x, i]));
            const run = reducedMotion ? clearing.length : Math.ceil(clearing.length * Math.min(1, this.clearAge / .2));
            const ease = this.fall && !reducedMotion ? 1 - Math.min(1, this.fallAge / .26) ** 2 : 0;

            for (let y = 0; y < HEIGHT; y++) {
                for (let x = 0; x < WIDTH; x++) {
                    const cx = ox + x * size, cy = oy + y * size;
                    c.strokeStyle = p.grid;
                    c.lineWidth = .6;
                    c.strokeRect(cx, cy, size, size);
                    c.fillStyle = p.gridDot;
                    c.fillRect(cx - 1, cy - 1, 2, 2);

                    const mask = game.board[y][x], index = order.get(y * WIDTH + x), clear = index !== undefined;
                    const lit = clear && index < run;
                    const offset = this.fall ? this.fall[y][x] * ease : 0;
                    if (mask) this.tile(cx, oy + (y - offset) * size, mask, size, 1, lit, reducedMotion, lit && !reducedMotion ? 1.32 : 1, light);
                }
            }

            // Active falling piece & holographic ghost landing preview
            if (game.piece) {
                const ghost = game.ghost(), vx = this.vis ? this.vis.x : game.piece.x, vy = this.vis ? this.vis.y : game.piece.y;
                if (ghost && ghost.y !== game.piece.y) {
                    for (const cell of ghost.cells) {
                        this.tile(ox + (ghost.x + cell.x) * size, oy + (ghost.y + cell.y) * size, cell.mask, size, .28, false, reducedMotion, 1, light);
                    }
                }
                for (const cell of game.piece.cells) {
                    this.tile(ox + (vx + cell.x) * size, oy + (vy + cell.y) * size, cell.mask, size, 1, true, reducedMotion, 1.15, light);
                }
            }

            this.fx?.draw(c, w, h);
            c.restore();

            c.fillStyle = p.text;
            c.font = '600 10px ui-monospace, monospace';
            c.textAlign = 'center';
            c.fillText('CONNECT · CLOSE · CASCADE', w / 2, h - 11);

            if (game.clearTime > 0) {
                const pop = reducedMotion ? 1 : outBack(this.clearAge / .25);
                if (!light && !reducedMotion) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    radialGlow(c, w / 2, h / 2 - 6, 130, 'rgba(255, 235, 137, 0.36)');
                    c.restore();
                }
                c.fillStyle = p.active;
                c.font = `bold ${Math.round(28 * pop)}px ui-monospace, monospace`;
                c.fillText('CIRCUIT ×' + game.chain, w / 2, h / 2);
            }

            if (!light && !reducedMotion) globalThis.CashArcadeFX?.crt(c, w, h, .045);
        }
        preview(canvas, masks) {
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            if (!masks) return;
            const old = this.ctx;
            this.ctx = ctx;
            try {
                masks.forEach((mask, i) => this.tile(i * 32 + 8, 8, mask, 32, 1, false, true, 1, this.palette === LIGHT));
            } finally {
                this.ctx = old;
            }
        }
    }
    globalThis.PrismRenderer = Object.freeze({ Renderer });
})();
