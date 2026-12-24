(() => {
    'use strict';
    const { size, rocks } = NeonAsteroidsData;
    const TAU = Math.PI * 2;
    const icons = { spread: 'Ｓ', laser: 'Ｌ', escort: '◇', shield: '⬡', repair: '+' };

    const themes = [
        {
            label: 'SECTOR 01 // MINERAL BELT',
            glowA: '36, 134, 214',
            glowB: '132, 68, 224',
            glowC: '24, 198, 226',
            rock: '#b99cff',
            rockVein: '#5ceaff',
            rockLight: '#28234c',
            rockDark: '#100e22',
            grid: '92, 234, 255'
        },
        {
            label: 'SECTOR 02 // GRAVITY NEBULA',
            glowA: '116, 56, 212',
            glowB: '204, 64, 158',
            glowC: '72, 168, 255',
            rock: '#c39dff',
            rockVein: '#f28dff',
            rockLight: '#312054',
            rockDark: '#140c28',
            grid: '182, 140, 255'
        },
        {
            label: 'SECTOR 03 // FLEET GRAVEYARD',
            glowA: '154, 48, 108',
            glowB: '216, 98, 54',
            glowC: '122, 74, 214',
            rock: '#f0a2c6',
            rockVein: '#ffb978',
            rockLight: '#3c1e38',
            rockDark: '#190b1a',
            grid: '242, 142, 184'
        }
    ];

    const starColors = ['#dff6ff', '#bfe8ff', '#e4d6ff', '#fff0d2', '#9fe7ff'];
    const stars = Array.from({ length: 185 }, (_, i) => ({
        x: (i * 191.39 + i * i * 7.337) % size,
        y: (i * 67.77 + i * i * 0.79) % size,
        r: i % 19 === 0 ? 2.1 : i % 7 === 0 ? 1.4 : 0.75,
        alpha: 0.22 + (i % 7) * 0.10,
        hero: i % 23 === 0,
        twinkle: (i % 13) * 0.47,
        color: starColors[i % starColors.length]
    }));

    const dust = Array.from({ length: 84 }, (_, i) => ({
        x: (i * 97.13 + i * i * 3.71) % size,
        y: (i * 151.7 + i * i * 1.93) % size,
        r: i % 9 === 0 ? 2.0 : 1.15,
        depth: 0.45 + (i % 5) * 0.20,
        tint: i % 3 === 0 ? '#7ef4ff' : i % 3 === 1 ? '#c8a8ff' : '#eef8ff'
    }));

    const ROCK_SHAKE = { large: 0.28, medium: 0.14, small: 0.065 };
    const ROCK_SHARDS = { large: 18, medium: 12, small: 7 };

    function ring(c, x, y, r, color, width = 1) {
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.lineWidth = width;
        c.strokeStyle = color;
        c.stroke();
    }

    function polygon(c, points, fill, stroke, width = 2) {
        c.beginPath();
        c.moveTo(points[0][0], points[0][1]);
        for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
        c.closePath();
        if (fill) { c.fillStyle = fill; c.fill(); }
        if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
    }

    function glowDot(c, x, y, radius, rgbaInner, rgbaMid = null) {
        const g = c.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, rgbaInner);
        if (rgbaMid) g.addColorStop(0.42, rgbaMid);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }

    function copies(c, obj, radius, paint) {
        const xs = [obj.x], ys = [obj.y];
        if (obj.x < radius) xs.push(obj.x + size);
        if (obj.x > size - radius) xs.push(obj.x - size);
        if (obj.y < radius) ys.push(obj.y + size);
        if (obj.y > size - radius) ys.push(obj.y - size);
        for (const x of xs) for (const y of ys) {
            c.save();
            c.translate(x, y);
            paint(c);
            c.restore();
        }
    }

    class Renderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d', { alpha: false });
            this.back = document.createElement('canvas');
            this.back.width = this.back.height = size;
            this.particles = [];
            this.rings = [];
            this.lights = [];
            this.trail = [];
            this.muzzle = 0;
            this.muzzleWeapon = 'pulse';
            this.fx = globalThis.CashArcadeFX?.createFx({ maxParticles: 480 }) ?? null;
            this.flashes = new Map();
            this.lowMotion = false;
            this.shake = 0;
            this.clock = 0;
            this.level = 0;
        }
        get reduced() { return this.lowMotion; }
        set reduced(value) { this.lowMotion = Boolean(value); this.fx?.setReduced(this.lowMotion); }
        timeScale() { return this.fx?.timeScale() ?? 1; }
        reset() {
            this.particles.length = this.rings.length = this.lights.length = this.trail.length = 0;
            this.shake = 0;
            this.muzzle = 0;
            this.flashes.clear();
            this.fx?.clear();
            this.level = 0;
        }
        addLight(x, y, rgb, radius, alpha, life) {
            if (this.lowMotion) life *= 0.5;
            this.lights.push({ x, y, rgb, radius, alpha, life, max: life });
            if (this.lights.length > 22) this.lights.shift();
        }
        consume(events) {
            const fx = this.fx;
            for (const event of events) {
                const { type, x, y } = event;
                if (type === 'hit' && event.id !== undefined) this.flashes.set(event.id, 0.10);
                if (type === 'fire') {
                    this.muzzle = 0.09;
                    this.muzzleWeapon = event.weapon ?? 'pulse';
                    const rgb = event.weapon === 'laser' ? '210,140,255' : event.weapon === 'spread' ? '110,248,255' : '92,234,255';
                    this.addLight(x, y, rgb, event.weapon === 'laser' ? 92 : 64, 0.42, 0.14);
                    if (fx && !this.lowMotion) {
                        fx.burst(x, y, { kind: 'spark', color: event.weapon === 'laser' ? '#e5b8ff' : '#b8fbff', count: 3, speed: 150, life: 0.16, size: 1.5 });
                    }
                    continue;
                }
                if (type === 'hostile') {
                    this.addLight(x, y, '255,146,88', 56, 0.34, 0.16);
                    continue;
                }
                if (type === 'deflect') {
                    this.addLight(x, y, '220,150,255', 66, 0.45, 0.22);
                    if (fx) {
                        fx.burst(x, y, { kind: 'spark', color: '#e8baff', count: 7, speed: 210, life: 0.24, size: 1.8 });
                        fx.burst(x, y, { kind: 'ring', color: '#ed8ee9', size: 32, life: 0.24 });
                    }
                    continue;
                }
                if (type === 'overload') {
                    this.addLight(x, y, '255,96,178', 220, 0.65, 0.75);
                    if (fx) {
                        fx.burst(x, y, { kind: 'ring', color: '#ff88cc', size: 220, life: 0.65 });
                        fx.flash('#ff5aa8', 0.24, 0.28);
                        fx.shake(0.55);
                    }
                    continue;
                }
                if (!fx) continue;
                if (type === 'shatter') {
                    const kind = event.rock ?? 'medium', r = event.radius ?? 16;
                    this.addLight(x, y, '196,144,255', 75 + r * 3.4, 0.52, 0.36);
                    fx.burst(x, y, { kind: 'shard', color: '#e2c4ff', count: ROCK_SHARDS[kind] ?? 10, speed: 135 + r * 4.4, life: 0.74, size: 1.7 + r * 0.08 });
                    fx.burst(x, y, { kind: 'spark', color: '#9cf8ff', count: kind === 'large' ? 14 : 9, speed: 280, life: 0.44 });
                    fx.burst(x, y, { kind: 'ring', color: '#c9a3ff', size: r * 2.6, life: 0.42 });
                    if (kind === 'large') fx.burst(x, y, { kind: 'ring', color: '#7eeeff', size: r * 1.7, life: 0.26 });
                    if (event.points) fx.popup(x, y - r * 0.6, '+' + event.points, { color: '#efe2ff', size: kind === 'large' ? 18 : 14 });
                    fx.shake(ROCK_SHAKE[kind] ?? 0.1);
                    if (kind === 'large') fx.hitStop(0.045);
                } else if (type === 'destroy') {
                    this.addLight(x, y, '255,168,108', 136, 0.62, 0.44);
                    fx.burst(x, y, { kind: 'spark', color: '#ffc288', count: 22, speed: 340, life: 0.58 });
                    fx.burst(x, y, { kind: 'shard', color: '#ff9676', count: 10, speed: 210, life: 0.65 });
                    fx.burst(x, y, { kind: 'ring', color: '#ffd9a3', size: 68, life: 0.46 });
                    fx.burst(x, y, { kind: 'ring', color: '#ffffff', size: 36, life: 0.22 });
                    if (event.points) fx.popup(x, y - 18, '+' + event.points, { color: '#ffe0b2', size: 16 });
                    fx.shake(0.2); fx.hitStop(0.035);
                } else if (type === 'hit') {
                    this.addLight(x, y, '168,248,255', 46, 0.36, 0.14);
                    fx.burst(x, y, { kind: 'spark', color: '#d8fbff', count: 5, speed: 200, life: 0.24, size: 1.8 });
                } else if (type === 'hurt') {
                    this.addLight(x, y, '255,88,116', 150, 0.68, 0.42);
                    fx.burst(x, y, { kind: 'spark', color: '#ff8f7a', count: 18, speed: 280, life: 0.48 });
                    fx.burst(x, y, { kind: 'ring', color: '#ff6d86', size: 84, life: 0.38 });
                    fx.flash('#ff4d6a', 0.24, 0.24); fx.shake(0.45); fx.hitStop(0.07);
                } else if (type === 'shipDown') {
                    this.addLight(x, y, '124,244,255', 220, 0.80, 0.85);
                    fx.burst(x, y, { kind: 'shard', color: '#8df4ff', count: 26, speed: 280, life: 1.05 });
                    fx.burst(x, y, { kind: 'spark', color: '#ffffff', count: 24, speed: 360, life: 0.72 });
                    fx.burst(x, y, { kind: 'ring', color: '#8df4ff', size: 165, life: 0.72 });
                    fx.flash('#ffffff', 0.32, 0.32); fx.shake(0.82); fx.slowMotion(0.7, 0.3);
                } else if (type === 'partDown') {
                    this.addLight(x, y, '255,204,118', 190, 0.74, 0.62);
                    fx.burst(x, y, { kind: 'spark', color: '#ffd180', count: 30, speed: 380, life: 0.72 });
                    fx.burst(x, y, { kind: 'ring', color: '#ffd180', size: 136, life: 0.56 });
                    fx.burst(x, y, { kind: 'ring', color: '#ffffff', size: 70, life: 0.28 });
                    fx.shake(0.42); fx.hitStop(0.06);
                } else if (type === 'bossDown') {
                    this.addLight(x, y, '255,220,168', 320, 0.90, 1.15);
                    fx.burst(x, y, { kind: 'shard', color: '#ed8ee9', count: 44, speed: 400, life: 1.35 });
                    fx.burst(x, y, { kind: 'spark', color: '#ffe0a0', count: 56, speed: 480, life: 1.05 });
                    fx.burst(x, y, { kind: 'ring', color: '#ffffff', size: 340, life: 1.0 });
                    fx.burst(x, y, { kind: 'ring', color: '#7ef4ff', size: 220, life: 0.7 });
                    fx.flash('#ffffff', 0.42, 0.45); fx.shake(1); fx.hitStop(0.12); fx.slowMotion(0.9, 0.35);
                } else if (type === 'swallowed') {
                    this.addLight(x, y, '255,156,92', 140, 0.65, 0.52);
                    fx.burst(x, y, { kind: 'spark', color: '#ffb47b', count: 20, speed: 150, life: 0.62 });
                } else if (type === 'pickup') {
                    this.addLight(x, y, '255,222,126', 120, 0.58, 0.40);
                    fx.burst(x, y, { kind: 'ring', color: '#ffe399', size: 68, life: 0.42 });
                    fx.burst(x, y, { kind: 'spark', color: '#fff2be', count: 10, speed: 180, life: 0.38 });
                    fx.popup(x, y - 26, { spread: 'SPREAD', laser: 'LASER', escort: 'ESCORT', shield: 'SHIELD', repair: 'REPAIR' }[event.item] ?? 'POWER', { color: '#ffe399', size: 14 });
                } else if (type === 'shield') {
                    this.addLight(x, y, '112,240,255', 135, 0.65, 0.42);
                    fx.burst(x, y, { kind: 'ring', color: '#7eeaff', size: 84, life: 0.44 });
                    fx.burst(x, y, { kind: 'spark', color: '#b4f8ff', count: 12, speed: 240, life: 0.34 });
                } else if (type === 'spawn') {
                    this.addLight(x, y, '185,156,255', 74, 0.38, 0.32);
                    fx.burst(x, y, { kind: 'ring', color: '#b9a4ff', size: 46, life: 0.36 });
                } else if (type === 'boss') {
                    this.addLight(360, 190, '255,168,108', 240, 0.65, 0.90);
                    fx.banner('WARNING', 'FLAGSHIP INBOUND', { color: '#ffb06e', duration: 1.6 });
                    fx.shake(0.32);
                }
            }
        }
        update(dt) {
            this.clock += dt;
            if (this.muzzle > 0) this.muzzle = Math.max(0, this.muzzle - dt);
            this.fx?.update(dt);
            for (const [id, left] of this.flashes) {
                if (left - dt <= 0) this.flashes.delete(id);
                else this.flashes.set(id, left - dt);
            }
            for (let i = this.lights.length - 1; i >= 0; i--) {
                this.lights[i].life -= dt;
                if (this.lights[i].life <= 0) this.lights.splice(i, 1);
            }
            for (let i = this.trail.length - 1; i >= 0; i--) {
                this.trail[i].life -= dt;
                if (this.trail[i].life <= 0) this.trail.splice(i, 1);
            }
        }
        background(sector, light) {
            const key = sector + ':' + light;
            if (key === this.backKey) return;
            this.backKey = key;
            const c = this.back.getContext('2d'), palette = themes[sector];
            const scale = this.back.width / size;
            c.setTransform(scale, 0, 0, scale, 0, 0);

            // Base space canvas
            const base = c.createRadialGradient(360, 320, 40, 360, 360, 560);
            if (light) {
                base.addColorStop(0, '#eef5ff');
                base.addColorStop(0.55, '#e2ecf9');
                base.addColorStop(1, '#d3e2f4');
            } else {
                base.addColorStop(0, '#0d1936');
                base.addColorStop(0.55, '#070e22');
                base.addColorStop(1, '#040713');
            }
            c.fillStyle = base;
            c.fillRect(0, 0, size, size);

            // Volumetric multi-pocket nebula clouds (kept safely below bloom threshold for silky backdrop)
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                glowDot(c, 420, 210, 380, `rgba(${palette.glowA}, 0.21)`, `rgba(${palette.glowA}, 0.07)`);
                glowDot(c, 195, 515, 330, `rgba(${palette.glowB}, 0.19)`, `rgba(${palette.glowB}, 0.06)`);
                glowDot(c, 580, 540, 260, `rgba(${palette.glowC}, 0.12)`, `rgba(${palette.glowC}, 0.03)`);
                // Soft elliptical cosmic haze (no rectangular clip edge)
                c.translate(360, 360);
                c.rotate(sector === 1 ? -0.45 : sector === 2 ? 0.35 : -0.62);
                c.scale(1.65, 0.58);
                glowDot(c, 0, 0, 260, `rgba(${palette.glowA}, 0.11)`, `rgba(${palette.glowB}, 0.04)`);
                c.restore();
            } else {
                glowDot(c, 410, 220, 360, `rgba(${palette.glowA}, 0.11)`);
                glowDot(c, 210, 510, 300, `rgba(${palette.glowB}, 0.09)`);
            }

            // Sector holographic tactical grid with subtle node dots
            const gridAlpha = light ? 0.10 : 0.075;
            c.strokeStyle = `rgba(${palette.grid}, ${gridAlpha})`;
            c.lineWidth = 1;
            c.beginPath();
            if (sector === 0) {
                for (let i = 60; i < size; i += 60) {
                    c.moveTo(i, 0); c.lineTo(i, size);
                    c.moveTo(0, i); c.lineTo(size, i);
                }
                c.stroke();
                c.fillStyle = `rgba(${palette.grid}, ${light ? 0.22 : 0.20})`;
                for (let x = 60; x < size; x += 120) {
                    for (let y = 60; y < size; y += 120) c.fillRect(x - 1, y - 1, 2, 2);
                }
            } else if (sector === 1) {
                c.save();
                c.translate(360, 340);
                for (let i = 1; i <= 7; i++) {
                    c.beginPath();
                    c.ellipse(0, 0, i * 68, i * 42, -0.36, 0, TAU);
                    c.stroke();
                }
                c.restore();
            } else {
                c.setLineDash([6, 14]);
                for (let i = 60; i <= 660; i += 60) {
                    c.moveTo(i, 0); c.lineTo(i, size);
                    c.moveTo(0, i); c.lineTo(size, i);
                }
                c.stroke();
                c.setLineDash([]);
            }

            // Deep starfield + bright star cross-glints
            for (const star of stars) {
                c.globalAlpha = light ? star.alpha * 0.55 : star.alpha;
                c.fillStyle = light ? '#46588c' : star.color;
                c.beginPath();
                c.arc(star.x, star.y, star.r * 0.65, 0, TAU);
                c.fill();
                if (star.hero && !light) {
                    c.globalAlpha = star.alpha * 0.7;
                    c.strokeStyle = star.color;
                    c.lineWidth = 0.8;
                    const len = 5.5;
                    c.beginPath();
                    c.moveTo(star.x - len, star.y); c.lineTo(star.x + len, star.y);
                    c.moveTo(star.x, star.y - len); c.lineTo(star.x, star.y + len);
                    c.stroke();
                }
            }
            c.globalAlpha = 1;

            // Subtle sector callsign
            c.font = '600 11px ui-monospace, SFMono-Regular, Consolas, monospace';
            c.fillStyle = light ? 'rgba(34, 62, 102, 0.55)' : 'rgba(170, 214, 245, 0.45)';
            c.fillText(palette.label, 18, 26);
        }
        ambience(game, light) {
            const c = this.ctx, p = game.player, t = this.lowMotion ? 0 : this.clock;
            const palette = themes[game.data.sector];
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                for (const [ox, oy, r, speed, rgb] of [
                    [185, 510, 250, 0.05, palette.glowB],
                    [555, 175, 220, -0.04, palette.glowA],
                    [360, 360, 190, 0.03, palette.glowC]
                ]) {
                    const x = ox + Math.sin(t * speed * 6) * 44;
                    const y = oy + Math.cos(t * speed * 5) * 34;
                    glowDot(c, x, y, r, `rgba(${rgb}, 0.11)`, `rgba(${rgb}, 0.03)`);
                }
                // Subtle star twinkle on hero stars
                if (!this.lowMotion) {
                    for (const star of stars) {
                        if (!star.hero) continue;
                        const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + star.twinkle));
                        glowDot(c, star.x, star.y, 7.5 * pulse, `rgba(210, 242, 255, ${0.22 * pulse})`);
                    }
                }
                c.restore();
            }

            // Parallax space dust with faint velocity streak at high ship speed
            const shiftX = (p.x - size / 2) * 0.055 + p.vx * 0.024;
            const shiftY = (p.y - size / 2) * 0.055 + p.vy * 0.024;
            const speed = Math.hypot(p.vx, p.vy);
            for (const d of dust) {
                c.globalAlpha = (light ? 0.32 : 0.52) * d.depth;
                const x = ((d.x - shiftX * d.depth * 3.2) % size + size) % size;
                const y = ((d.y - shiftY * d.depth * 3.2) % size + size) % size;
                if (!this.lowMotion && speed > 130) {
                    c.strokeStyle = light ? '#4b5a94' : d.tint;
                    c.lineWidth = d.r * 0.7;
                    c.beginPath();
                    c.moveTo(x, y);
                    c.lineTo(x + p.vx * 0.012 * d.depth, y + p.vy * 0.012 * d.depth);
                    c.stroke();
                } else {
                    c.fillStyle = light ? '#4b5a94' : d.tint;
                    c.fillRect(x, y, d.r, d.r);
                }
            }
            c.globalAlpha = 1;
        }
        drawLights(game, light) {
            if (light) return;
            const c = this.ctx;
            c.save();
            c.globalCompositeOperation = 'lighter';
            // Continuous soft illumination under the player ship
            if (game.player.hull > 0) {
                const p = game.player;
                copies(c, p, 95, ctx => {
                    glowDot(ctx, 0, 0, p.thrust ? 92 : 68, p.thrust ? 'rgba(92,234,255,0.22)' : 'rgba(92,234,255,0.13)', 'rgba(140,112,255,0.06)');
                });
            }
            // Continuous ambient glow around loot orbs
            for (const item of game.loot) {
                copies(c, item, 55, ctx => {
                    glowDot(ctx, 0, 0, 52, 'rgba(255,216,108,0.22)', 'rgba(255,190,70,0.05)');
                });
            }
            // Dynamic transient combat lights (muzzle flash, hits, shatter, explosions)
            for (const l of this.lights) {
                const t = Math.max(0, l.life / l.max);
                const r = l.radius * (1.25 - 0.25 * t);
                const a = l.alpha * t * t;
                copies(c, l, r, ctx => {
                    glowDot(ctx, 0, 0, r, `rgba(${l.rgb}, ${a.toFixed(3)})`, `rgba(${l.rgb}, ${(a * 0.32).toFixed(3)})`);
                });
            }
            c.restore();
        }
        drawTrail(game, light) {
            if (this.lowMotion || this.trail.length < 2) return;
            const c = this.ctx;
            c.save();
            if (!light) c.globalCompositeOperation = 'lighter';
            c.lineCap = 'round';
            for (let i = 1; i < this.trail.length; i++) {
                const a = this.trail[i - 1], b = this.trail[i];
                if (Math.hypot(b.x - a.x, b.y - a.y) > 80) continue;
                const t = Math.max(0, b.life / b.max);
                const width = (b.thrust ? 9 : 4.5) * t;
                c.strokeStyle = light
                    ? `rgba(0, 128, 165, ${(0.28 * t).toFixed(3)})`
                    : (b.thrust ? `rgba(146, 118, 255, ${(0.42 * t).toFixed(3)})` : `rgba(92, 234, 255, ${(0.22 * t).toFixed(3)})`);
                c.lineWidth = width;
                c.beginPath();
                c.moveTo(a.x, a.y);
                c.lineTo(b.x, b.y);
                c.stroke();

                if (b.thrust) {
                    c.strokeStyle = light ? `rgba(0, 160, 195, ${(0.45 * t).toFixed(3)})` : `rgba(180, 252, 255, ${(0.62 * t).toFixed(3)})`;
                    c.lineWidth = Math.max(1, width * 0.38);
                    c.beginPath();
                    c.moveTo(a.x, a.y);
                    c.lineTo(b.x, b.y);
                    c.stroke();
                }
            }
            c.restore();
        }
        field(field, time, light) {
            const color = field.lethal ? (light ? '#b24112' : '#ff9f5a') : (light ? '#623ec2' : '#b798ff');
            const rgb = field.lethal ? '255, 134, 62' : '168, 128, 255';
            const dark = light ? '#261a42' : '#03040a';
            const spin = this.reduced ? 0 : time;
            copies(this.ctx, field, field.range + 16, c => {
                // Gravitational lensing wash
                if (!light) {
                    c.save();
                    c.globalCompositeOperation = 'lighter';
                    glowDot(c, 0, 0, field.range * 1.1, `rgba(${rgb}, ${field.lethal ? 0.24 : 0.16})`, `rgba(${rgb}, 0.05)`);
                    c.restore();
                } else {
                    glowDot(c, 0, 0, field.range, `rgba(${rgb}, 0.14)`);
                }

                // Outer gravity boundary
                c.setLineDash([6, 10]);
                ring(c, 0, 0, field.range, color + '99', 1.4);
                c.setLineDash([]);

                // Rotating accretion arcs
                for (let i = 1; i <= 4; i++) {
                    const radius = field.core + (field.range - field.core) * (i * 0.21);
                    const speed = (field.lethal ? 1.15 : 0.72) * (1.4 - i * 0.18);
                    const start = spin * speed + i * 1.5;
                    c.beginPath();
                    c.arc(0, 0, radius, start, start + 2.1);
                    c.strokeStyle = `rgba(${rgb}, ${(0.55 - i * 0.08).toFixed(2)})`;
                    c.lineWidth = field.lethal ? 2.2 : 1.3;
                    c.stroke();
                }

                // Orbiting pulled motes
                if (!this.reduced) {
                    c.fillStyle = field.lethal ? '#ffd6a4' : '#e0d2ff';
                    for (let m = 0; m < 6; m++) {
                        const phase = ((time * 0.35 + m / 6) % 1);
                        const dist = field.range * (1 - phase) + (field.core + 6) * phase;
                        const ang = m * 1.047 + time * (1.2 + phase * 2.4);
                        c.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
                        c.beginPath();
                        c.arc(Math.cos(ang) * dist, Math.sin(ang) * dist, 1.8, 0, TAU);
                        c.fill();
                    }
                    c.globalAlpha = 1;
                }

                if (field.lethal) {
                    // Photon ring & event horizon
                    if (!light) {
                        c.save();
                        c.globalCompositeOperation = 'lighter';
                        glowDot(c, 0, 0, field.core * 2.4, 'rgba(255,156,74,0.52)', 'rgba(255,90,42,0.14)');
                        c.restore();
                    }
                    c.beginPath();
                    c.arc(0, 0, field.core, 0, TAU);
                    c.fillStyle = dark;
                    c.fill();
                    ring(c, 0, 0, field.core + 1.5, '#fff0d6', 2.4);
                    ring(c, 0, 0, field.core + 5, color + 'cc', 2.2);
                    c.textAlign = 'center';
                    c.font = 'bold 13px system-ui, sans-serif';
                    c.fillStyle = color;
                    c.fillText('致命核心', 0, -field.core - 13);
                } else {
                    ring(c, 0, 0, 9, color, 2);
                    c.beginPath();
                    c.arc(0, 0, 3.5, 0, TAU);
                    c.fillStyle = light ? color : '#efe4ff';
                    c.fill();
                }
            });
        }
        drawRock(enemy, palette, light) {
            const flash = this.flashes.has(enemy.id);
            const color = light ? '#6a4294' : palette.rock;
            const vein = light ? '#007c9e' : palette.rockVein;
            copies(this.ctx, enemy, enemy.radius + 10, c => {
                c.rotate(enemy.angle);
                const r = enemy.radius;
                const corners = Array.from({ length: 11 }, (_, i) => {
                    const angle = i / 11 * TAU;
                    const edge = r * (0.78 + ((i * 13 + enemy.id * 7) % 11) * 0.024);
                    return [Math.cos(angle) * edge, Math.sin(angle) * edge];
                });

                // 3D directional lighting fill (lit rim -> deep core shadow)
                let fill;
                if (flash) {
                    fill = '#ffffff';
                } else {
                    const grad = c.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.08, 0, 0, r * 1.15);
                    if (light) {
                        grad.addColorStop(0, '#efe6fb');
                        grad.addColorStop(0.6, '#d0bce8');
                        grad.addColorStop(1, '#ae94cf');
                    } else {
                        grad.addColorStop(0, palette.rockLight);
                        grad.addColorStop(0.55, '#191430');
                        grad.addColorStop(1, palette.rockDark);
                    }
                    fill = grad;
                }
                polygon(c, corners, fill);

                // Lit top-left crystalline facet sheen
                polygon(c, [
                    [-r * 0.56, -r * 0.36],
                    [r * 0.24, -r * 0.54],
                    [r * 0.06, -r * 0.02],
                    [-r * 0.32, r * 0.08]
                ], light ? 'rgba(255,255,255,0.34)' : color + '2c');

                // Glowing inner crystal facet web
                c.beginPath();
                corners.forEach(([x, y], i) => i ? c.lineTo(x * 0.58, y * 0.58) : c.moveTo(x * 0.58, y * 0.58));
                c.closePath();
                c.strokeStyle = color + '48';
                c.lineWidth = 1;
                c.stroke();

                c.beginPath();
                for (let i = 0; i < 11; i += 2) {
                    c.moveTo(corners[i][0] * 0.58, corners[i][1] * 0.58);
                    c.lineTo(corners[i][0] * 0.94, corners[i][1] * 0.94);
                }
                c.strokeStyle = color + '66';
                c.stroke();

                // Luminous mineral vein accent inside large/medium asteroids
                if (r >= 16) {
                    const pulse = this.lowMotion ? 0.7 : 0.55 + Math.sin(this.clock * 3.2 + enemy.id) * 0.25;
                    c.beginPath();
                    c.moveTo(-r * 0.32, -r * 0.14);
                    c.lineTo(0, r * 0.08);
                    c.lineTo(r * 0.36, -r * 0.18);
                    c.strokeStyle = vein;
                    c.globalAlpha = pulse * (light ? 0.55 : 0.72);
                    c.lineWidth = 1.6;
                    c.stroke();
                    c.globalAlpha = 1;
                }

                // Molten damage fissures when damaged
                if (enemy.maxHp && enemy.hp < enemy.maxHp) {
                    const damage = 1 - enemy.hp / enemy.maxHp;
                    c.beginPath();
                    c.moveTo(0, 0);
                    c.lineTo(r * 0.32, -r * 0.24 * damage);
                    c.lineTo(r * 0.74 * damage + r * 0.18, -r * 0.04);
                    c.moveTo(0, 0);
                    c.lineTo(-r * 0.28, r * 0.48 * damage + r * 0.12);
                    c.strokeStyle = light ? '#b53a6e' : '#ff9cf0';
                    c.lineWidth = 2.8;
                    c.globalAlpha = 0.45;
                    c.stroke();
                    c.strokeStyle = '#ffffff';
                    c.lineWidth = 1.2;
                    c.globalAlpha = 0.9;
                    c.stroke();
                    c.globalAlpha = 1;
                }

                // Outer neon halo + crisp rim + bright top-left specular arc
                c.beginPath();
                c.moveTo(corners[0][0], corners[0][1]);
                for (let i = 1; i < corners.length; i++) c.lineTo(corners[i][0], corners[i][1]);
                c.closePath();
                c.strokeStyle = color + '38';
                c.lineWidth = 7;
                c.stroke();
                c.strokeStyle = flash ? '#ffffff' : color;
                c.lineWidth = 2;
                c.stroke();

                if (enemy.grace) {
                    c.setLineDash([3, 4]);
                    ring(c, 0, 0, r + 4, color, 1);
                    c.setLineDash([]);
                }
            });
        }
        ship(obj, angle, light, kind, thrust = false) {
            const player = kind === 'player' || kind === 'escort';
            const color = player ? (light ? '#00638d' : '#6ef4ff') : (light ? '#a63850' : '#ff8c78');
            const accent = player ? (light ? '#6838c7' : '#b88cff') : (light ? '#c95c1e' : '#ffd285');
            const flash = this.flashes.has(obj.id);
            const scale = (obj.radius / 12) * (kind === 'player' ? 1.26 : 1.12);

            copies(this.ctx, obj, thrust ? 110 : 72, c => {
                c.rotate(angle);
                c.scale(scale, scale);

                // Volumetric multi-stage plasma afterburner
                if (thrust) {
                    const flicker = this.lowMotion ? 1 : 0.84 + Math.sin(this.clock * 68) * 0.18;
                    if (!light) {
                        c.save();
                        c.globalCompositeOperation = 'lighter';
                        glowDot(c, -22, 0, 32 * flicker, 'rgba(130, 198, 255, 0.55)', 'rgba(164, 98, 255, 0.22)');
                        c.restore();
                    }
                    const flame = c.createLinearGradient(-48 * flicker, 0, -9, 0);
                    flame.addColorStop(0, 'rgba(173, 106, 255, 0)');
                    flame.addColorStop(0.45, 'rgba(159, 104, 255, 0.85)');
                    flame.addColorStop(0.82, 'rgba(110, 244, 255, 0.95)');
                    flame.addColorStop(1, '#ffffff');
                    polygon(c, [[-10, -5.8], [-48 * flicker, 0], [-10, 5.8]], flame);
                    polygon(c, [[-10, -2.6], [-29 * flicker, 0], [-10, 2.6]], '#ffffffeb');
                } else if (player && !light) {
                    // Subtle idle engine pilot glow
                    c.save();
                    c.globalCompositeOperation = 'lighter';
                    glowDot(c, -12, 0, 12, 'rgba(110, 244, 255, 0.35)');
                    c.restore();
                }

                if (obj.invulnerable > 0 && !this.lowMotion) {
                    c.globalAlpha = 0.52 + Math.sin(this.clock * 30) * 0.32;
                }

                const bulky = kind === 'gunship' || kind === 'frigate' || kind === 'transport';
                const points = bulky
                    ? [[15, -7], [9, -11.5], [-10, -11.5], [-14.5, -5.5], [-14.5, 5.5], [-10, 11.5], [9, 11.5], [15, 7]]
                    : [[20, 0], [3, -5.5], [-9, -12.5], [-14.5, -7], [-8.5, 0], [-14.5, 7], [-9, 12.5], [3, 5.5]];

                // Metallic gradient hull shading
                let hullFill;
                if (flash) {
                    hullFill = '#ffffff';
                } else {
                    const g = c.createLinearGradient(-14, -12, 18, 12);
                    if (light) {
                        g.addColorStop(0, player ? '#d5f7fc' : '#fde2db');
                        g.addColorStop(1, player ? '#8edae8' : '#ebb3a8');
                    } else {
                        g.addColorStop(0, player ? '#184e68' : '#4a1c36');
                        g.addColorStop(0.55, player ? '#0b2638' : '#261026');
                        g.addColorStop(1, player ? '#071524' : '#140917');
                    }
                    hullFill = g;
                }
                polygon(c, points, hullFill);

                // Soft outer neon rim + crisp specular contour
                c.beginPath();
                c.moveTo(points[0][0], points[0][1]);
                for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
                c.closePath();
                c.strokeStyle = color + '48';
                c.lineWidth = 5.5;
                c.stroke();
                c.strokeStyle = color;
                c.lineWidth = 1.9;
                c.stroke();

                // Inner beveled hull trim
                c.beginPath();
                points.forEach(([x, y], i) => i ? c.lineTo(x * 0.62, y * 0.62) : c.moveTo(x * 0.62, y * 0.62));
                c.closePath();
                c.strokeStyle = color + '85';
                c.lineWidth = 1;
                c.stroke();

                // Glowing canopy / reactor core
                polygon(c, [[9, 0], [-5.5, -3.2], [-5.5, 3.2]], color);
                c.beginPath();
                c.arc(4.5, 0, 2.3, 0, TAU);
                c.fillStyle = '#ffffff';
                c.fill();

                // Wingtip neon accent dots
                c.fillStyle = accent;
                c.beginPath();
                c.arc(-10, -10.5, 1.4, 0, TAU);
                c.arc(-10, 10.5, 1.4, 0, TAU);
                c.fill();

                if (bulky) {
                    c.fillStyle = accent;
                    c.fillRect(-8.5, -8, 3, 16);
                }

                // Muzzle flash starburst on player nose
                if (kind === 'player' && this.muzzle > 0) {
                    const mt = this.muzzle / 0.09;
                    const mColor = this.muzzleWeapon === 'laser' ? '#e7b8ff' : '#d2fcff';
                    c.save();
                    if (!light) c.globalCompositeOperation = 'lighter';
                    glowDot(c, 22, 0, 16 * mt + 6, 'rgba(255,255,255,0.9)', this.muzzleWeapon === 'laser' ? 'rgba(206,134,255,0.55)' : 'rgba(92,234,255,0.55)');
                    c.strokeStyle = mColor;
                    c.lineWidth = 1.6;
                    c.beginPath();
                    c.moveTo(19, 0); c.lineTo(24 + 10 * mt, 0);
                    c.moveTo(22, -6 * mt); c.lineTo(22, 6 * mt);
                    c.stroke();
                    c.restore();
                }

                // Energy Shield Dome
                if (obj.shield) {
                    const pulse = this.lowMotion ? 0 : Math.sin(this.clock * 6) * 1.4;
                    const sr = 24 + pulse;
                    const dome = c.createRadialGradient(0, 0, sr * 0.35, 0, 0, sr);
                    dome.addColorStop(0, 'rgba(110, 244, 255, 0)');
                    dome.addColorStop(0.75, light ? 'rgba(0, 130, 165, 0.10)' : 'rgba(110, 244, 255, 0.14)');
                    dome.addColorStop(1, light ? 'rgba(0, 130, 165, 0.36)' : 'rgba(140, 248, 255, 0.45)');
                    c.beginPath();
                    c.arc(0, 0, sr, 0, TAU);
                    c.fillStyle = dome;
                    c.fill();
                    ring(c, 0, 0, sr, light ? '#007c9e' : '#82f2ff', 1.7);
                    // Rotating shield highlight arcs
                    const spin = this.lowMotion ? 0 : this.clock * 2.4;
                    c.strokeStyle = '#ffffffcc';
                    c.lineWidth = 1.6;
                    for (let a = 0; a < 2; a++) {
                        c.beginPath();
                        c.arc(0, 0, sr + 2.5, spin + a * Math.PI, spin + a * Math.PI + 0.9);
                        c.stroke();
                    }
                }

                // Fading tactical nose laser guide
                if (kind === 'player') {
                    const guide = c.createLinearGradient(22, 0, 44, 0);
                    guide.addColorStop(0, color + 'cc');
                    guide.addColorStop(1, color + '00');
                    c.beginPath();
                    c.moveTo(22, 0);
                    c.lineTo(44, 0);
                    c.strokeStyle = guide;
                    c.lineWidth = 1.5;
                    c.stroke();
                }
            });
        }
        boss(game, light) {
            const b = game.boss, c = this.ctx;
            const outer = light ? '#9e3e6a' : '#f28ef0';
            const outline = b.kind === 3
                ? [[-117, 8], [-83, -30], [-38, -48], [0, -67], [38, -48], [83, -30], [117, 8], [77, 42], [0, 74], [-77, 42]]
                : [[-86, 6], [-66, -35], [-17, -57], [17, -57], [66, -35], [86, 6], [60, 39], [0, 58], [-60, 39]];

            if (!b.core.dead) {
                copies(c, b, 138, ctx => {
                    // Ambient dreadnought reactor glow
                    if (!light) {
                        ctx.save();
                        ctx.globalCompositeOperation = 'lighter';
                        glowDot(ctx, 0, 0, b.kind === 3 ? 165 : 135,
                            game.overload ? 'rgba(255, 84, 150, 0.30)' : 'rgba(220, 102, 235, 0.22)',
                            'rgba(116, 64, 210, 0.06)');
                        ctx.restore();
                    }
                    // Metallic gradient armor body
                    const armor = ctx.createLinearGradient(0, -68, 0, 74);
                    if (light) {
                        armor.addColorStop(0, '#f4dcf7');
                        armor.addColorStop(1, '#cfaad9');
                    } else {
                        armor.addColorStop(0, '#3a285c');
                        armor.addColorStop(0.5, '#22183c');
                        armor.addColorStop(1, '#130d24');
                    }
                    polygon(ctx, outline, armor, outer, 2.8);
                    // Outer neon halo stroke
                    ctx.beginPath();
                    ctx.moveTo(outline[0][0], outline[0][1]);
                    for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i][0], outline[i][1]);
                    ctx.closePath();
                    ctx.strokeStyle = outer + '44';
                    ctx.lineWidth = 8;
                    ctx.stroke();

                    // Inner armored deck plate
                    polygon(ctx, [[-75, 5], [0, -45], [75, 5], [0, 54]], light ? '#d7bee8' : '#35224c', outer + '9a', 1.6);

                    if (b.kind === 2) {
                        const spin = this.lowMotion ? 0 : this.clock * 1.1;
                        ring(ctx, 0, 0, 67, outer + 'aa', 2);
                        ctx.save();
                        ctx.rotate(spin);
                        ctx.setLineDash([12, 16]);
                        ring(ctx, 0, 0, 58, '#8df4ff99', 1.8);
                        ctx.setLineDash([]);
                        ctx.restore();
                    }
                });

                // Energy conduits linking active parts to the central core
                for (const part of b.parts) {
                    if (part.dead) continue;
                    const dx = part.x - b.core.x, dy = part.y - b.core.y;
                    if (Math.hypot(dx, dy) > 220) continue;
                    c.save();
                    if (!light) c.globalCompositeOperation = 'lighter';
                    c.strokeStyle = game.locked(part) ? outer + '55' : '#ffd18075';
                    c.lineWidth = 3;
                    c.beginPath();
                    c.moveTo(b.core.x, b.core.y);
                    c.lineTo(part.x, part.y);
                    c.stroke();
                    c.restore();
                }
            }

            // Dramatic plasma telegraph beam with focus glow
            if (b.tell && !b.core.dead) {
                copies(c, b.tell.source, size / 2, ctx => {
                    ctx.rotate(b.tell.angle);
                    const r = b.tell.source.radius;
                    if (!light) {
                        ctx.save();
                        ctx.globalCompositeOperation = 'lighter';
                        glowDot(ctx, r + 4, 0, 28, 'rgba(255, 186, 108, 0.72)');
                        ctx.restore();
                    }
                    ctx.strokeStyle = 'rgba(255, 176, 110, 0.35)';
                    ctx.lineWidth = 6;
                    ctx.beginPath();
                    ctx.moveTo(r, 0); ctx.lineTo(310, 0);
                    ctx.stroke();
                    ctx.strokeStyle = '#ffd59c';
                    ctx.lineWidth = 1.8;
                    ctx.setLineDash([8, 6]);
                    ctx.beginPath();
                    ctx.moveTo(r, 0); ctx.lineTo(310, 0);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    if (b.tell.pull) ring(ctx, 145, 0, 130, '#ffb06eaa', 1.6);
                });
            }

            for (const part of [...b.parts, b.core]) {
                if (part.dead) continue;
                const locked = game.locked(part);
                const flash = this.flashes.has(part.id);
                const color = flash ? '#ffffff' : locked ? outer : (light ? '#b1471f' : '#ffd180');
                copies(c, part, part.radius + 20, ctx => {
                    if (!locked && !light) {
                        ctx.save();
                        ctx.globalCompositeOperation = 'lighter';
                        glowDot(ctx, 0, 0, part.radius * 1.9,
                            part.role === 'core' && game.overload ? 'rgba(255,96,158,0.52)' : 'rgba(255,204,116,0.36)');
                        ctx.restore();
                    }
                    if (part.role === 'guard') {
                        polygon(ctx, [[0, -23], [21, 0], [0, 17], [-21, 0]], light ? '#f3cbcb' : '#3a224a', color, 2.2);
                    } else {
                        const rad = part.role === 'core' ? part.radius * 0.76 : part.radius;
                        const fill = ctx.createRadialGradient(0, 0, 2, 0, 0, rad);
                        fill.addColorStop(0, locked ? (light ? '#e4c7eb' : '#4a2e66') : (light ? '#ffe5b8' : '#fff3d4'));
                        fill.addColorStop(0.55, locked ? (light ? '#c9a6d6' : '#2a1a3d') : (light ? '#d47c38' : '#ff9f4d'));
                        fill.addColorStop(1, locked ? '#1a1128' : '#421c18');
                        ctx.beginPath();
                        ctx.arc(0, 0, rad, 0, TAU);
                        ctx.fillStyle = fill;
                        ctx.fill();
                        ring(ctx, 0, 0, rad, color, locked ? 1.8 : 3);
                    }
                    if (locked) {
                        ctx.setLineDash([4, 5]);
                        ring(ctx, 0, 0, part.radius + 4, color, 1.5);
                        ctx.setLineDash([]);
                        ctx.fillStyle = color;
                        ctx.fillRect(-4, -4, 8, 8);
                    } else {
                        const w = part.radius * 2;
                        ctx.fillStyle = light ? 'rgba(16,32,51,0.22)' : 'rgba(6,12,26,0.75)';
                        ctx.fillRect(-part.radius, part.radius + 7, w, 4);
                        ctx.fillStyle = color;
                        ctx.fillRect(-part.radius, part.radius + 7, w * Math.max(0, part.hp / part.maxHp), 4);
                    }
                });
            }
        }
        draw(game, theme = 'dark') {
            const c = this.ctx, light = theme === 'light', palette = themes[game.data.sector], p = game.player;
            const color = light ? '#075a78' : '#8ef4ff';

            // Crisp backing resolution tailored to enlarged widescreen displays (capped at 2x)
            const dpr = Number(globalThis.devicePixelRatio) || 1;
            const cssSize = this.canvas.getBoundingClientRect?.().width || size;
            const targetRatio = Math.max(1, Math.min(2, Math.max(dpr, (cssSize / size) * dpr)));
            const backing = Math.round(size * targetRatio);
            if (this.canvas.width !== backing || this.canvas.height !== backing) {
                this.canvas.width = this.canvas.height = backing;
            }
            const ratio = this.canvas.width / size;
            if (this.back.width !== this.canvas.width) {
                this.back.width = this.back.height = this.canvas.width;
                this.backKey = null;
            }

            // Record smooth plasma trail behind the player ship
            if (p.hull > 0 && game.mode === 'running' && !this.lowMotion) {
                const backX = p.x - Math.cos(p.angle) * 14;
                const backY = p.y - Math.sin(p.angle) * 14;
                const last = this.trail[this.trail.length - 1];
                if (!last || Math.hypot(backX - last.x, backY - last.y) > 2.5) {
                    this.trail.push({ x: backX, y: backY, thrust: p.thrust, life: p.thrust ? 0.30 : 0.16, max: p.thrust ? 0.30 : 0.16 });
                    if (this.trail.length > 26) this.trail.shift();
                }
            }

            this.background(game.data.sector, light);
            c.setTransform(1, 0, 0, 1, 0, 0);
            c.drawImage(this.back, 0, 0, this.canvas.width, this.canvas.height);
            c.setTransform(ratio, 0, 0, ratio, 0, 0);

            if (this.level !== game.level && game.mode === 'running') {
                this.level = game.level;
                this.fx?.banner(`SECTOR ${String(game.level).padStart(2, '0')}`, game.data.name, { color: light ? '#075a78' : '#8ef4ff' });
            }

            this.ambience(game, light);
            c.save();
            this.fx?.apply(c);

            // Dynamic lighting pass beneath entities
            this.drawLights(game, light);

            for (const field of game.fields) this.field(field, game.time, light);

            // Warp-in warnings
            for (const warning of game.warnings) copies(c, warning, 32, ctx => {
                const t = Math.max(0, Math.min(1, warning.ttl / 0.8));
                const warn = light ? '#ad441e' : '#ffb06e';
                if (!light) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    glowDot(ctx, 0, 0, 26 + t * 14, 'rgba(255, 176, 110, 0.30)');
                    ctx.restore();
                }
                ctx.setLineDash([5, 4]);
                ring(ctx, 0, 0, 12 + t * 18, warn, 2);
                ctx.setLineDash([]);
                ctx.rotate(this.lowMotion ? 0 : this.clock * 4.5);
                for (let i = 0; i < 4; i++) {
                    ctx.rotate(TAU / 4);
                    ctx.beginPath();
                    ctx.moveTo(18 + t * 10, 0); ctx.lineTo(25 + t * 10, 0);
                    ctx.strokeStyle = warn; ctx.lineWidth = 2; ctx.stroke();
                }
                polygon(ctx, [[0, -7], [6, 5], [-6, 5]], '#fbb47748', warn);
            });

            if (game.boss) this.boss(game, light);
            else if (game.data.boss && !game.practice) {
                ring(c, 360, 190, 96, '#ffb06eaa', 2);
                c.fillStyle = light ? '#953d1a' : '#ffbd89';
                c.font = '600 15px system-ui, sans-serif';
                c.textAlign = 'center';
                c.fillText('旗艦進入中', 360, 190);
                c.textAlign = 'start';
            }

            for (const enemy of game.enemies) {
                if (rocks.includes(enemy.type)) this.drawRock(enemy, palette, light);
                else this.ship(enemy, enemy.angle, light, enemy.type);
            }

            // Radiant Loot Orbs
            for (const item of game.loot) copies(c, item, 30, ctx => {
                const gold = light ? '#824d04' : '#ffdf7e';
                const bob = this.lowMotion ? 0 : Math.sin(this.clock * 4.5 + item.x) * 2.2;
                ctx.translate(0, bob);
                ctx.globalAlpha = item.ttl < 3 ? 0.5 + Math.sin(this.clock * 14) * 0.32 : 1;
                const core = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
                core.addColorStop(0, light ? 'rgba(255,230,150,0.45)' : 'rgba(255,234,158,0.34)');
                core.addColorStop(1, 'rgba(255,212,108,0)');
                ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fillStyle = core; ctx.fill();
                ring(ctx, 0, 0, 15, gold, 2);
                ring(ctx, 0, 0, 19.5, gold + '48', 2.8);
                ctx.font = 'bold 16px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = light ? gold : '#fff7d4';
                ctx.fillText(icons[item.type], 0, 1);
            });

            // High-Energy Plasma Bolts & Lasers
            for (const bullet of game.projectiles) copies(c, bullet, 36, ctx => {
                ctx.rotate(Math.atan2(bullet.vy, bullet.vx));
                const isLaser = bullet.type === 'laser';
                const isHostile = bullet.hostile;
                const tint = isHostile ? (light ? '#c44026' : '#ff8c5a') : isLaser ? (light ? '#6f32b7' : '#d59eff') : color;
                const tail = isLaser ? -30 : isHostile ? -11 : -18;

                if (!light) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'lighter';
                    glowDot(ctx, 1, 0, isLaser ? 18 : isHostile ? 13 : 14,
                        isHostile ? 'rgba(255,134,82,0.58)' : isLaser ? 'rgba(210,138,255,0.62)' : 'rgba(112,244,255,0.55)');
                    ctx.restore();
                }

                ctx.lineCap = 'round';
                ctx.strokeStyle = tint + '55';
                ctx.lineWidth = isLaser ? 11 : isHostile ? 7 : 7;
                ctx.beginPath(); ctx.moveTo(tail, 0); ctx.lineTo(4, 0); ctx.stroke();

                ctx.strokeStyle = tint;
                ctx.lineWidth = isLaser ? 4 : 2.6;
                ctx.beginPath(); ctx.moveTo(tail * 0.82, 0); ctx.lineTo(4, 0); ctx.stroke();

                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(3, 0, isLaser ? 2.4 : isHostile ? 2.1 : 1.7, 0, TAU);
                ctx.fill();
            });

            // Plasma engine trail + player + escorts
            this.drawTrail(game, light);
            if (p.hull > 0) {
                const speed = Math.hypot(p.vx, p.vy);
                if (p.thrust && this.fx && !this.lowMotion) {
                    const back = p.angle + Math.PI;
                    this.fx.burst(p.x + Math.cos(back) * 16, p.y + Math.sin(back) * 16, {
                        kind: 'spark', color: '#c496ff', count: 3, speed: 185, life: 0.30, angle: back, spread: 0.45, size: 2
                    });
                }
                if (speed > 12) copies(c, p, 100, ctx => {
                    ctx.rotate(Math.atan2(p.vy, p.vx));
                    const reach = 25 + speed * 0.14;
                    ctx.beginPath(); ctx.moveTo(19, 0); ctx.lineTo(reach, 0);
                    ctx.setLineDash([4, 4]);
                    ctx.strokeStyle = light ? '#60469e' : '#c8b0ff';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    ctx.setLineDash([]);
                    polygon(ctx, [[reach + 5, 0], [reach - 3, -4], [reach - 3, 4]], light ? '#60469e' : '#d2beff');
                });
                for (let i = 0; i < p.escorts; i++) this.ship(game.escort(i), p.angle, light, 'escort');
                this.ship(p, p.angle, light, 'player', p.thrust);
            }

            this.fx?.draw(c, size, size);
            c.restore();

            // Subtle retro-modern CRT scanline + optical vignette + holographic corner brackets
            if (!light) globalThis.CashArcadeFX?.crt(c, size, size, 0.055);

            const edge = light ? '#38607a' : '#74ecff70';
            c.strokeStyle = edge;
            c.lineWidth = 1.5;
            c.strokeRect(1, 1, size - 2, size - 2);

            // Corner tactical brackets for modern arcade cockpit precision
            const br = 18;
            c.strokeStyle = light ? '#007896' : '#74ecffcc';
            c.lineWidth = 2.2;
            c.beginPath();
            c.moveTo(2, br); c.lineTo(2, 2); c.lineTo(br, 2);
            c.moveTo(size - br, 2); c.lineTo(size - 2, 2); c.lineTo(size - 2, br);
            c.moveTo(2, size - br); c.lineTo(2, size - 2); c.lineTo(br, size - 2);
            c.moveTo(size - br, size - 2); c.lineTo(size - 2, size - 2); c.lineTo(size - 2, size - br);
            c.stroke();
        }
    }
    globalThis.NeonAsteroidsRenderer = Renderer;
})();
