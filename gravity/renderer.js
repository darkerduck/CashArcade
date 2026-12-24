(function (root) {
    'use strict';
    const { H, CEILING, FLOOR, platformAt, laserState } = root.GravityCourier;
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const TAU = Math.PI * 2;
    const SIGNS = ['#ff618f', '#57edff', '#ffcf73', '#b98cff'];
    const SIGN_RGB = ['255,97,143', '87,237,255', '255,207,115', '185,140,255'];

    // Safe radial glow helper: renders volumetric point light on real Canvas 2D and no-ops safely in minimal mock contexts.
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
            this.width = 1000;
            this.effects = [];
            this.lights = [];
            const FX = root.CashArcadeFX;
            // World effects scroll with the camera; screen effects (shake, flash, banner) do not.
            this.world = FX?.createFx({ maxParticles: 360 }) ?? null;
            this.screen = FX?.createFx({ maxShake: 10 }) ?? null;
            this.flipAt = -1;
            this.clock = 0;
            this.last = 0;
        }
        get busy() { return Boolean(this.world?.busy || this.screen?.busy || this.lights.length); }
        addLight(x, y, rgb, radius, alpha, life) {
            this.lights.push({ x, y, rgb, radius, alpha, life, max: life });
            if (this.lights.length > 18) this.lights.shift();
        }
        event(event, time) {
            if (['shard', 'flip', 'death', 'delivery'].includes(event.type)) this.effects.push({ ...event, born: time });
            const w = this.world, s = this.screen, p = this.colors || { cyan: '#57edff', pink: '#ff618f', gold: '#ffcf73' };
            if (event.type === 'flip') {
                this.flipAt = this.clock;
                this.addLight(event.x || 0, event.y || H / 2, '97,238,255', 110, 0.50, 0.28);
            } else if (event.type === 'shard') {
                this.addLight(event.x || 0, event.y || H / 2, '255,212,118', 165, 0.72, 0.48);
            } else if (event.type === 'death') {
                this.addLight(event.x || 0, event.y || H / 2, '255,88,136', 230, 0.85, 0.72);
            } else if (event.type === 'delivery') {
                this.addLight(event.x || 0, event.y || H / 2, '104,242,255', 280, 0.85, 0.90);
            }
            if (!w || !s) return;
            if (event.type === 'flip') {
                w.burst(event.x, event.y, { kind: 'spark', color: p.cyan, count: 10, speed: 200, life: .32, size: 2 });
                w.burst(event.x, event.y, { kind: 'ring', color: p.cyan, size: 42, life: .24 });
            } else if (event.type === 'shard') {
                w.burst(event.x, event.y, { kind: 'ring', color: p.gold, size: 80, life: .46 });
                w.burst(event.x, event.y, { kind: 'ring', color: '#ffffff', size: 40, life: .24 });
                w.burst(event.x, event.y, { kind: 'spark', color: p.gold, count: 18, speed: 280, life: .52 });
                w.popup(event.x, event.y - 30, 'BOOST!', { color: p.gold, size: 16 });
                s.flash(p.gold, .11, .16); s.shake(.13);
            } else if (event.type === 'death') {
                w.burst(event.x, event.y, { kind: 'shard', color: p.pink, count: 30, speed: 360, life: 1, size: 2.6 });
                w.burst(event.x, event.y, { kind: 'spark', color: '#ffffff', count: 20, speed: 440, life: .55 });
                w.burst(event.x, event.y, { kind: 'ring', color: p.pink, size: 165, life: .62 });
                s.flash('#ff3d6a', .32, .36); s.shake(.85);
            } else if (event.type === 'delivery') {
                w.burst(event.x || 0, event.y || H / 2, { kind: 'ring', color: p.cyan, size: 280, life: .9 });
                w.burst(event.x || 0, event.y || H / 2, { kind: 'spark', color: p.gold, count: 24, speed: 300, life: .75 });
                s.banner('DELIVERED', `${'★'.repeat(event.stars || 1)}${'☆'.repeat(3 - (event.stars || 1))}`, { color: p.cyan, duration: 1.4 });
            } else if (event.type === 'start') {
                s.banner(this.levelName || 'ROUTE START', this.zone || '', { color: p.cyan, duration: 1 });
            }
        }
        render(game, options = {}) {
            const c = this.ctx, light = options.theme === 'light', reduced = options.reducedMotion;
            const now = root.performance?.now?.() ?? 0, dt = options.dt ?? (this.last ? clamp((now - this.last) / 1000, 0, .05) : 0);
            this.last = now; this.clock += dt;
            this.world?.setReduced(reduced); this.screen?.setReduced(reduced);
            this.world?.update(dt); this.screen?.update(dt);
            for (let i = this.lights.length - 1; i >= 0; i--) {
                this.lights[i].life -= dt;
                if (this.lights[i].life <= 0) this.lights.splice(i, 1);
            }
            this.levelName = game.level.name; this.zone = game.level.zone;
            const rect = this.canvas.getBoundingClientRect();
            const dpr = Math.min(root.devicePixelRatio || 1, 2);
            const width = clamp(Math.round((rect.width || 1000) / (rect.height || 600) * H), 600, 1100);
            const ratio = clamp(Math.max(dpr, ((rect.height || H) / H) * dpr), 1, 2);
            this.width = width;
            if (this.canvas.width !== Math.round(width * ratio) || this.canvas.height !== Math.round(H * ratio)) {
                this.canvas.width = Math.round(width * ratio);
                this.canvas.height = Math.round(H * ratio);
            }
            c.setTransform(ratio, 0, 0, ratio, 0, 0);
            const camera = clamp(game.player.x - width * .25, 0, game.level.length - width);
            const time = reduced ? 0 : game.time;
            this.colors = {
                cyan: light ? '#007b99' : '#57edff',
                pink: light ? '#c03071' : '#ff618f',
                gold: light ? '#966014' : '#ffcf73',
                text: light ? '#244961' : '#8ca6c2',
                rail: light ? '#bed0df' : '#13233c',
                ink: light ? '#e7f1f8' : '#091425'
            };
            const p = this.colors;

            c.save();
            this.screen?.apply(c);

            // Nocturnal cyberpunk atmosphere backdrop (kept below bloom threshold for smooth silk sky)
            const bg = c.createLinearGradient(0, 0, 0, H);
            if (light) {
                bg.addColorStop(0, '#cfe2f0');
                bg.addColorStop(0.55, '#e8f2f9');
                bg.addColorStop(1, '#bdd6e8');
            } else {
                bg.addColorStop(0, '#030816');
                bg.addColorStop(0.45, '#0c1029');
                bg.addColorStop(0.78, '#131636');
                bg.addColorStop(1, '#061526');
            }
            c.fillStyle = bg;
            c.fillRect(-20, -20, width + 40, H + 40);

            // Soft volumetric horizon city-glow pockets & upper sky stars
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                radialGlow(c, width * 0.25, H * 0.68, 300, 'rgba(32, 128, 198, 0.16)', 'rgba(26, 72, 162, 0.05)');
                radialGlow(c, width * 0.78, H * 0.56, 280, 'rgba(164, 52, 146, 0.15)', 'rgba(98, 44, 166, 0.04)');
                c.restore();
                c.fillStyle = '#cbeeff';
                for (let s = 0; s < 36; s++) {
                    const sx = ((s * 173.7 - camera * 0.04) % width + width) % width;
                    const sy = CEILING + 10 + (s * 47.3) % 185;
                    c.globalAlpha = 0.18 + (s % 5) * 0.09;
                    c.fillRect(sx, sy, s % 7 === 0 ? 1.8 : 1.1, s % 7 === 0 ? 1.8 : 1.1);
                }
                c.globalAlpha = 1;
            }

            this.skyline(c, width, camera, light, time);
            this.midground(c, width, camera, light, time);
            this.rails(c, width, camera, light, time);
            if (!reduced && !light && game.state === 'running') this.speedLines(c, width, game);

            c.save();
            c.translate(-camera, 0);

            // Dynamic world point-light pass (courier aura, shards, active lasers, flip/boost flashes)
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                if (game.state !== 'lost') {
                    const boost = game.boost > 0;
                    radialGlow(c, game.player.x, game.player.y, boost ? 145 : 95,
                        boost ? 'rgba(255,207,115,0.28)' : 'rgba(87,237,255,0.22)',
                        boost ? 'rgba(255,154,68,0.08)' : 'rgba(130,118,255,0.06)');
                }
                for (const l of this.lights) {
                    const t = Math.max(0, l.life / l.max);
                    const r = l.radius * (1.22 - 0.22 * t);
                    const a = l.alpha * t * t;
                    radialGlow(c, l.x, l.y, r, `rgba(${l.rgb}, ${a.toFixed(3)})`, `rgba(${l.rgb}, ${(a * 0.3).toFixed(3)})`);
                }
                c.restore();
            }

            // Direction lane chevrons
            for (let x = 330; x < game.level.length - 300; x += 600) {
                if (x < camera - 60 || x > camera + width + 60) continue;
                c.strokeStyle = p.cyan + '44';
                c.lineWidth = 2;
                for (let i = 0; i < 3; i++) {
                    c.beginPath();
                    c.moveTo(x + i * 14, 295); c.lineTo(x + 7 + i * 14, 302); c.lineTo(x + i * 14, 309);
                    c.stroke();
                }
            }

            for (const item of game.level.platforms) { if (item.x + item.w < camera - 20 || item.x > camera + width + 20) continue; this.platform(c, platformAt(item, game.time), light, time); }
            for (const item of game.level.spikes) { if (item.x + item.w < camera - 20 || item.x > camera + width + 20) continue; this.spikes(c, item, light, time); }
            for (const item of game.level.lasers) { if (item.x < camera - 40 || item.x > camera + width + 40) continue; this.laser(c, item, laserState(item, game.time), game.time, reduced, light); }
            game.level.shards.forEach((item, index) => { if (!game.collected.includes(index) && item.x > camera - 45 && item.x < camera + width + 45) this.shard(c, item, time + index, light); });
            this.gate(c, game.level.length - 100, time, game.state === 'delivered', light);

            // Silky continuous glowing plasma ribbon trail
            if (!reduced && game.trail.length > 1) {
                c.save();
                if (!light) c.globalCompositeOperation = 'lighter';
                c.lineCap = 'round';
                for (let i = 1; i < game.trail.length; i++) {
                    const a = game.trail[i - 1], b = game.trail[i];
                    const t = i / game.trail.length;
                    const boost = game.boost > 0;
                    c.strokeStyle = boost ? p.gold : p.cyan;
                    c.globalAlpha = t * (boost ? 0.42 : 0.28);
                    c.lineWidth = 3 + t * (boost ? 14 : 10);
                    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
                    c.strokeStyle = boost ? '#fff4d2' : '#d2fcff';
                    c.globalAlpha = t * (boost ? 0.72 : 0.46);
                    c.lineWidth = 1.2 + t * 3.5;
                    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
                }
                c.restore();
            }

            if (game.state !== 'lost') this.courier(c, game.player, game.boost, time, light, reduced);

            this.effects = this.effects.filter(e => game.time - e.born < .65);
            if (!this.world && !reduced) for (const effect of this.effects) {
                const age = game.time - effect.born, color = effect.type === 'death' ? p.pink : effect.type === 'shard' ? p.gold : p.cyan;
                c.globalAlpha = Math.max(0, 1 - age / .65); c.fillStyle = color;
                for (let i = 0; i < 10; i++) {
                    const angle = i * 2.399, distance = 10 + age * (40 + i * 8);
                    c.fillRect((effect.x || game.player.x) + Math.cos(angle) * distance, (effect.y || game.player.y) + Math.sin(angle) * distance, 3, 3);
                }
                c.globalAlpha = 1;
            }
            this.world?.draw(c, width, H);
            c.restore();

            this.foreground(c, width, camera, light, time, reduced);

            // Embedded navigational telemetry
            c.fillStyle = p.text; c.font = '600 10px ui-monospace, monospace'; c.textAlign = 'left'; c.fillText(game.level.zone, 22, 33);
            c.textAlign = 'right'; c.fillText('CORE ' + (game.state === 'delivered' ? 'DELIVERED' : 'SECURED') + '  /  ' + Math.round(game.progress * 100) + '%', width - 22, 33);
            if (game.state === 'running') {
                c.textAlign = 'left'; c.fillStyle = game.boost > 0 ? p.gold : p.cyan; c.font = '600 11px sans-serif';
                c.fillText(game.boost > 0 ? '超速配送 +' : game.player.gravity > 0 ? '↓ 重力向下' : '↑ 重力向上', 22, 580);
            }
            c.textAlign = 'right'; c.fillStyle = p.text; c.font = '10px sans-serif';
            c.fillText('目的地 ' + Math.max(0, Math.round((game.level.length - 100 - game.player.x) / 10)) + ' m', width - 22, 580);
            c.textAlign = 'left';

            this.screen?.draw(c, width, H);
            c.restore();

            if (!light) root.CashArcadeFX?.crt(c, width, H, .045);
        }
        // Far skyline: layered megastructures, twinkling windows, and glowing rooftop neon signs with ambient halos.
        skyline(c, width, camera, light, time) {
            // Very distant misty megastructure silhouettes
            c.fillStyle = light ? '#c7d9e8' : '#091126';
            for (let i = -1; i < 12; i++) {
                const base = i + Math.floor(camera * .09 / 160);
                const x = i * 160 - (camera * .09) % 160;
                const h = 150 + ((base + 41) * 53 % 170 + 170) % 170;
                c.fillRect(x, FLOOR - h, 118, h);
            }
            // Closer detailed skyline towers
            for (let i = -2; i < 18; i++) {
                const base = i + Math.floor(camera * .18 / 110);
                const x = i * 110 - (camera * .18) % 110;
                const height = 80 + ((base + 24) * 71 % 150 + 150) % 150;
                const top = FLOOR - height;
                const towerGrad = c.createLinearGradient(0, top, 0, FLOOR);
                if (light) {
                    towerGrad.addColorStop(0, '#c0d2e2');
                    towerGrad.addColorStop(1, '#adc3d7');
                } else {
                    towerGrad.addColorStop(0, '#162242');
                    towerGrad.addColorStop(1, '#0b1227');
                }
                c.fillStyle = towerGrad;
                c.fillRect(x, top, 75, height);
                c.fillStyle = light ? '#aabfd3' : '#1b2848';
                c.fillRect(x + 45, top - 28, 15, 28);
                c.strokeStyle = light ? '#9db6cc' : '#2c406d';
                c.lineWidth = 1;
                c.strokeRect(x + .5, top + .5, 74, height);

                // Vertical neon architectural accent strip on select towers
                if (!light && ((base % 3) + 3) % 3 === 0) {
                    const accentIdx = ((base % 4) + 4) % 4;
                    c.fillStyle = SIGNS[accentIdx] + '66';
                    c.fillRect(x + 3, top + 6, 2, height - 18);
                }

                for (let row = 0; row < 5; row++) for (const col of [10, 30, 52]) {
                    const seed = (base * 31 + row * 7 + col) % 11;
                    const lit = seed < 4 && (light || Math.sin(time * .7 + seed * 3 + base) > -.6);
                    c.fillStyle = lit ? (light ? '#7d9cc0' : seed % 2 ? '#ffd98a77' : '#7ee8ff77') : (light ? '#a7b7cf' : '#1b2544');
                    c.fillRect(x + col, top + 12 + row * 29, 7, 12);
                }
                if (!light && ((base % 4) + 4) % 4 === 1) {
                    const idx = ((base >> 2) % 4 + 4) % 4;
                    const color = SIGNS[idx];
                    c.save();
                    c.globalCompositeOperation = 'lighter';
                    radialGlow(c, x + 24, top - 11, 46, `rgba(${SIGN_RGB[idx]}, 0.24)`);
                    c.restore();
                    c.fillStyle = color + '44'; c.fillRect(x + 4, top - 16, 40, 10);
                    c.fillStyle = color; c.fillRect(x + 8, top - 13, 32, 4);
                }
            }
        }
        // Midground: holographic grid, elevated maglev with animated passing light-trains, and support conduits.
        midground(c, width, camera, light, time) {
            const p = this.colors;
            c.globalAlpha = light ? .16 : .075; c.strokeStyle = p.cyan; c.lineWidth = 1;
            for (let x = -(camera * .45) % 100; x < width; x += 100) { c.beginPath(); c.moveTo(x, CEILING); c.lineTo(x, FLOOR); c.stroke(); }
            for (let y = 120; y < FLOOR; y += 70) { c.beginPath(); c.moveTo(0, y); c.lineTo(width, y); c.stroke(); }
            c.globalAlpha = 1;

            const trackY = 372;
            c.fillStyle = light ? '#a8c0d4' : '#0c192e'; c.fillRect(0, trackY, width, 9);
            c.fillStyle = light ? '#6d8fae' : '#57edff66'; c.fillRect(0, trackY, width, 2);

            // Distant speeding maglev light streak
            if (!light) {
                const trainX = ((time * 240 - camera * 0.5) % (width + 260) + (width + 260)) % (width + 260) - 130;
                const tg = c.createLinearGradient(trainX - 80, trackY, trainX + 40, trackY);
                tg.addColorStop(0, 'rgba(87,237,255,0)');
                tg.addColorStop(0.7, 'rgba(87,237,255,0.65)');
                tg.addColorStop(1, '#ffffff');
                c.fillStyle = tg;
                c.fillRect(trainX - 80, trackY - 3, 120, 3);
            }

            for (let x = -(camera * .5) % 160; x < width; x += 160) {
                c.fillStyle = light ? '#b5c9da' : '#0d1a30'; c.fillRect(x, trackY + 9, 10, FLOOR - trackY - 9);
                c.fillStyle = light ? '#8fb0c9' : '#ff618f88'; c.fillRect(x + 3, trackY + 14, 4, 4);
            }
            for (let i = -1; i < 5; i++) {
                const x = i * 390 - (camera * .6) % 390;
                c.strokeStyle = light ? '#9cb7cd55' : '#24354e88';
                c.lineWidth = 9;
                c.beginPath();
                c.moveTo(x, CEILING); c.lineTo(x, 150); c.lineTo(x + 50, 200); c.lineTo(x + 50, 400); c.lineTo(x, 450); c.lineTo(x, FLOOR);
                c.stroke();
            }
        }
        // Foreground pillars + subtle neon rain/data-motes for modern city depth.
        foreground(c, width, camera, light, time, reduced) {
            const p = this.colors;
            for (let x = -(camera * 1.35) % 820 + 600; x < width + 60; x += 820) {
                c.fillStyle = light ? '#9db4c855' : '#02060dc8'; c.fillRect(x, 0, 26, H);
                c.fillStyle = p.cyan + (light ? '55' : '77'); c.fillRect(x + 24, 0, 2, H);
            }
            if (!light && !reduced) {
                c.strokeStyle = 'rgba(130, 232, 255, 0.14)';
                c.lineWidth = 1;
                c.beginPath();
                for (let i = 0; i < 18; i++) {
                    const rx = ((i * 97 - camera * 0.9 - time * 140) % width + width) % width;
                    const ry = ((i * 63 + time * 420) % (FLOOR - CEILING)) + CEILING;
                    c.moveTo(rx, ry);
                    c.lineTo(rx - 4, ry + 14);
                }
                c.stroke();
            }
        }
        speedLines(c, width, game) {
            const fast = game.boost > 0, n = fast ? 18 : 8, color = fast ? this.colors.gold : this.colors.cyan;
            c.save(); c.globalCompositeOperation = 'lighter';
            for (let i = 0; i < n; i++) {
                const y = CEILING + 20 + ((i * 137 + Math.floor(game.time * 7) * 53) % (FLOOR - CEILING - 40));
                const x = width - ((game.time * (fast ? 1600 : 900) + i * 211) % (width + 300));
                c.globalAlpha = fast ? .38 : .16; c.strokeStyle = color; c.lineWidth = fast ? 2 : 1.5;
                c.beginPath(); c.moveTo(x, y); c.lineTo(x + (fast ? 150 : 85), y); c.stroke();
            }
            c.restore();
        }
        rails(c, width, camera, light, time) {
            const p = this.colors;
            c.fillStyle = p.rail; c.fillRect(0, 41, width, 19); c.fillRect(0, FLOOR, width, 19);
            // Soft vertical glow bleeding off ceiling & floor neon rails
            if (!light) {
                const topGlow = c.createLinearGradient(0, CEILING, 0, CEILING + 28);
                topGlow.addColorStop(0, 'rgba(87, 237, 255, 0.22)');
                topGlow.addColorStop(1, 'rgba(87, 237, 255, 0)');
                c.fillStyle = topGlow; c.fillRect(0, CEILING, width, 28);
                const botGlow = c.createLinearGradient(0, FLOOR, 0, FLOOR - 28);
                botGlow.addColorStop(0, 'rgba(87, 237, 255, 0.22)');
                botGlow.addColorStop(1, 'rgba(87, 237, 255, 0)');
                c.fillStyle = botGlow; c.fillRect(0, FLOOR - 28, width, 28);
            }
            c.strokeStyle = p.cyan + '48'; c.lineWidth = 7;
            c.beginPath(); c.moveTo(0, CEILING); c.lineTo(width, CEILING); c.moveTo(0, FLOOR); c.lineTo(width, FLOOR); c.stroke();
            c.strokeStyle = p.cyan; c.lineWidth = 2;
            c.beginPath(); c.moveTo(0, CEILING); c.lineTo(width, CEILING); c.moveTo(0, FLOOR); c.lineTo(width, FLOOR); c.stroke();
            for (let x = -(camera % 48); x < width; x += 48) {
                const pulse = !light && Math.floor((x + camera) / 48 + time * 4) % 9 === 0;
                c.fillStyle = pulse ? '#aef8ff' : (light ? '#90afc5' : '#38506c');
                c.fillRect(x + 9, 48, 22, 4); c.fillRect(x + 9, 548, 22, 4);
            }
            c.fillStyle = light ? '#8ca8c144' : '#030d19aa'; c.fillRect(0, CEILING + 3, width, 6); c.fillRect(0, FLOOR - 9, width, 6);
        }
        spikes(c, item, light, time) {
            const p = this.colors, down = item.side === 'top';
            if (!light) {
                c.save(); c.globalCompositeOperation = 'lighter';
                radialGlow(c, item.x + item.w / 2, item.y + item.h / 2, Math.max(48, item.w * 0.65), 'rgba(255, 84, 134, 0.24)');
                c.restore();
            }
            c.fillStyle = p.pink + (light ? '14' : '1c'); c.fillRect(item.x, item.y, item.w, item.h);
            const n = Math.max(3, Math.round(item.w / 30)), base = down ? item.y : item.y + item.h, tip = down ? item.y + item.h : item.y;
            c.beginPath(); c.moveTo(item.x, base);
            for (let i = 0; i < n; i++) { c.lineTo(item.x + (i + .5) * item.w / n, tip); c.lineTo(item.x + (i + 1) * item.w / n, base); }
            c.closePath();
            const fill = c.createLinearGradient(0, base, 0, tip);
            fill.addColorStop(0, light ? '#943654' : '#8a224f');
            fill.addColorStop(0.65, light ? '#c86184' : '#3a102b');
            fill.addColorStop(1, light ? '#e888a8' : '#ffb8d0');
            c.fillStyle = fill; c.fill();
            c.strokeStyle = p.pink + '4a'; c.lineWidth = 6.5; c.stroke();
            c.strokeStyle = p.pink; c.lineWidth = 2; c.stroke();
            c.fillStyle = light ? '#c7d5e2' : '#1b0d1c'; c.fillRect(item.x - 4, down ? base : base - 8, item.w + 8, 8);
            c.fillStyle = p.pink; c.fillRect(item.x - 4, down ? base + 6 : base - 8, item.w + 8, 2);
            const lights = Math.max(3, Math.floor(item.w / 24));
            for (let i = 0; i < lights; i++) {
                const on = Math.floor(time * 6 + i) % lights === 0;
                c.fillStyle = on ? '#ffffff' : p.pink + '88';
                c.fillRect(item.x + 6 + i * (item.w - 12) / Math.max(1, lights - 1) - 2, down ? base + 2 : base - 5, 4, 3);
            }
            c.globalAlpha = .65; c.font = '700 8px ui-monospace, monospace'; c.textAlign = 'center'; c.fillStyle = p.pink;
            c.fillText('危 險', item.x + item.w / 2, down ? base + 19 : base - 12); c.textAlign = 'left'; c.globalAlpha = 1;
        }
        platform(c, item, light, time) {
            const p = this.colors;
            const body = c.createLinearGradient(item.x, item.y, item.x, item.y + item.h);
            if (light) { body.addColorStop(0, '#9bd0e0'); body.addColorStop(1, '#689eb2'); }
            else { body.addColorStop(0, '#185074'); body.addColorStop(1, '#092238'); }
            c.fillStyle = body; c.fillRect(item.x, item.y, item.w, item.h);
            c.strokeStyle = p.cyan + '48'; c.lineWidth = 6.5; c.strokeRect(item.x, item.y, item.w, item.h);
            c.strokeStyle = p.cyan; c.lineWidth = 2; c.strokeRect(item.x, item.y, item.w, item.h);
            // Bright top deck light-strip
            c.fillStyle = light ? '#eafaff' : '#d0fcff';
            c.fillRect(item.x + 2, item.y + 1, item.w - 4, 2);
            c.fillStyle = p.cyan; for (let x = item.x + 12; x < item.x + item.w - 8; x += 28) c.fillRect(x, item.y + 8, 12, 3);
            // Hover thrusters with radial ion plasma glow
            for (const x of [item.x + 18, item.x + item.w - 18]) {
                const flame = 7 + Math.sin(time * 30 + x) * 2.5;
                if (!light) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    radialGlow(c, x, item.y + item.h + 4, 22, 'rgba(87, 237, 255, 0.45)');
                    c.restore();
                }
                c.fillStyle = p.cyan + '88'; c.beginPath(); c.moveTo(x - 5, item.y + item.h); c.lineTo(x, item.y + item.h + flame); c.lineTo(x + 5, item.y + item.h); c.fill();
            }
            c.strokeStyle = p.cyan + '55'; c.setLineDash([3, 6]); c.beginPath(); c.moveTo(item.x + item.w / 2, item.y - 33); c.lineTo(item.x + item.w / 2, item.y + item.h + 33); c.stroke(); c.setLineDash([]);
            c.fillStyle = p.cyan; c.beginPath(); c.moveTo(item.x + item.w / 2 - 4, item.y - 23); c.lineTo(item.x + item.w / 2, item.y - 29); c.lineTo(item.x + item.w / 2 + 4, item.y - 23); c.fill();
        }
        laser(c, item, state, time, reduced, light) {
            const p = this.colors, active = state === 'active', warning = state === 'warning';
            const color = active ? p.pink : warning ? p.gold : p.text;
            c.save(); c.strokeStyle = color; c.fillStyle = color;
            if (active) {
                const jitter = reduced ? 0 : Math.sin(time * 90) * 1.5;
                if (!light) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    radialGlow(c, item.x + 5, item.y + item.h / 2, Math.max(54, item.h * 0.42), 'rgba(255, 76, 132, 0.34)');
                    c.restore();
                }
                c.globalAlpha = .20; c.fillRect(item.x - 15, item.y, 40, item.h);
                c.globalAlpha = .42; c.lineWidth = 18;
                c.beginPath(); c.moveTo(item.x + 5 + jitter, item.y); c.lineTo(item.x + 5 - jitter, item.y + item.h); c.stroke();
                c.globalAlpha = 1; c.lineWidth = 5.5;
                c.beginPath(); c.moveTo(item.x + 5, item.y); c.lineTo(item.x + 5, item.y + item.h); c.stroke();
                c.strokeStyle = '#ffffff'; c.lineWidth = 2;
            } else {
                c.globalAlpha = warning ? .92 : .24;
                c.lineWidth = warning ? 2.2 : 1;
                c.setLineDash(warning ? [7, 6] : [2, 8]);
            }
            c.beginPath(); c.moveTo(item.x + 5, item.y); c.lineTo(item.x + 5, item.y + item.h); c.stroke();
            c.setLineDash([]); c.globalAlpha = 1;
            for (const y of [item.y, item.y + item.h]) {
                c.fillStyle = p.rail; c.fillRect(item.x - 7, y - 8, 24, 16);
                c.strokeStyle = color; c.lineWidth = 2; c.strokeRect(item.x - 7, y - 8, 24, 16);
                c.fillStyle = active ? '#ffffff' : color; c.fillRect(item.x - 1, y - 3, 12, 6);
            }
            const phase = ((time + item.phase) % item.period) / item.period;
            c.strokeStyle = color; c.lineWidth = 2.2;
            c.beginPath(); c.arc(item.x + 5, item.y + item.h / 2, 18, -Math.PI / 2, -Math.PI / 2 + phase * TAU); c.stroke();
            c.restore();
        }
        shard(c, item, time, light) {
            c.save(); c.translate(item.x, item.y + Math.sin(time * 3) * 3); const p = this.colors;
            if (!light) {
                c.save(); c.globalCompositeOperation = 'lighter';
                radialGlow(c, 0, 0, 48, 'rgba(255, 212, 118, 0.34)', 'rgba(255, 178, 68, 0.08)');
                c.restore();
            }
            c.strokeStyle = p.gold + '60'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, 0, 24 + Math.sin(time * 4) * 2, 0, TAU); c.stroke();
            c.rotate(time * 1.2); c.strokeStyle = p.gold + '99'; c.setLineDash([4, 6]); c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.stroke(); c.setLineDash([]); c.rotate(-time * 1.2);
            c.rotate(Math.sin(time * 2) * .13);
            const crystal = c.createLinearGradient(-10, -13, 10, 13);
            crystal.addColorStop(0, '#fff7dc');
            crystal.addColorStop(0.5, p.gold);
            crystal.addColorStop(1, light ? '#784808' : '#d68a24');
            c.fillStyle = crystal;
            c.beginPath(); c.moveTo(0, -14); c.lineTo(11, 0); c.lineTo(0, 14); c.lineTo(-11, 0); c.closePath(); c.fill();
            c.strokeStyle = p.gold + '55'; c.lineWidth = 6; c.stroke();
            c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(-6, 0); c.stroke();
            c.restore();
        }
        gate(c, x, time, delivered, light) {
            const p = this.colors; c.save(); c.translate(x, 0);
            if (!light) {
                c.save(); c.globalCompositeOperation = 'lighter';
                radialGlow(c, 0, H / 2, 170, 'rgba(87, 237, 255, 0.28)', 'rgba(130, 198, 255, 0.07)');
                c.restore();
            }
            c.fillStyle = p.cyan + '18'; c.fillRect(-30, CEILING + 10, 60, FLOOR - CEILING - 20);
            for (let i = 0; i < 7; i++) {
                const y = FLOOR - 40 - ((time * 145 + i * 64) % (FLOOR - CEILING - 80));
                c.fillStyle = p.cyan + '44'; c.fillRect(-24, y, 48, 3);
            }
            c.strokeStyle = p.cyan + '50'; c.lineWidth = 16;
            c.beginPath(); c.moveTo(20, CEILING + 28); c.lineTo(-14, CEILING + 28); c.lineTo(-28, CEILING + 42); c.lineTo(-28, FLOOR - 42); c.lineTo(-14, FLOOR - 28); c.lineTo(20, FLOOR - 28); c.stroke();
            c.strokeStyle = p.cyan; c.lineWidth = 5; c.stroke();
            c.strokeStyle = '#ffffffcc'; c.lineWidth = 1.5; c.stroke();
            c.setLineDash([3, 12]); c.lineWidth = 2; c.beginPath(); c.moveTo(9, CEILING + 48); c.lineTo(9, FLOOR - 48); c.stroke(); c.setLineDash([]);
            c.fillStyle = p.cyan; c.font = '700 11px sans-serif'; c.textAlign = 'center'; c.fillText(delivered ? '已送達' : '配送出口', -1, 302);
            c.font = '9px ui-monospace, monospace'; c.fillText('DELIVERY', -1, 320); c.restore();
        }
        courier(c, player, boost, time, light, reduced) {
            const p = this.colors; c.save(); c.translate(player.x, player.y);
            const k = reduced || this.flipAt < 0 ? 1 : clamp((this.clock - this.flipAt) / .14, 0, 1);
            const flipScale = player.gravity * (k < 1 ? Math.cos(Math.PI * (1 - k)) * -1 : 1);
            c.scale(1.16 * (1 + Math.sin(Math.PI * k) * .25), 1.16 * (Math.abs(flipScale) < .2 ? .2 * Math.sign(flipScale || player.gravity) : flipScale));
            const tilt = player.grounded ? 0 : clamp(player.vy / 2000, -.16, .16); c.rotate(tilt);

            // Boost plasma jet
            if (boost > 0) {
                const flicker = reduced ? 0 : Math.sin(time * 68) * 7;
                const jet = c.createLinearGradient(-46 - flicker, 0, -14, 0);
                jet.addColorStop(0, 'rgba(255, 207, 115, 0)');
                jet.addColorStop(0.6, 'rgba(255, 207, 115, 0.85)');
                jet.addColorStop(1, '#ffffff');
                c.fillStyle = jet;
                c.beginPath(); c.moveTo(-15, -6.5); c.lineTo(-46 - flicker, 0); c.lineTo(-15, 6.5); c.closePath(); c.fill();
            }

            c.strokeStyle = p.cyan; c.lineWidth = 3; c.lineCap = 'round';
            const gait = player.grounded && !reduced ? Math.sin(time * 35) * 3 : 0;
            c.beginPath(); c.moveTo(-6, 9); c.lineTo(-7 - gait, 14); c.moveTo(6, 9); c.lineTo(7 + gait, 14); c.stroke();

            // Glowing energy-core parcel backpack
            c.fillStyle = light ? '#8a5a12' : '#2b1c07'; c.fillRect(-19, -9, 10, 15);
            c.strokeStyle = p.gold; c.lineWidth = 1.6; c.strokeRect(-19, -9, 10, 15);
            c.fillStyle = boost > 0 ? '#ffffff' : p.gold; c.fillRect(-16, -5, 4, 7);

            // Metallic gradient helmet & neon rim
            const helm = c.createLinearGradient(-12, -13, 12, 10);
            if (light) { helm.addColorStop(0, '#36688a'); helm.addColorStop(1, '#18374d'); }
            else { helm.addColorStop(0, '#1a4f75'); helm.addColorStop(0.6, '#0c243c'); helm.addColorStop(1, '#071426'); }
            c.fillStyle = helm;
            c.beginPath(); c.roundRect(-12, -13, 24, 23, 8); c.fill();
            c.strokeStyle = p.cyan + '50'; c.lineWidth = 5.5; c.stroke();
            c.strokeStyle = p.cyan; c.lineWidth = 2; c.stroke();

            // Luminous panoramic visor with specular highlight
            c.fillStyle = light ? '#d8f4ff' : '#a6f8ff'; c.beginPath(); c.roundRect(0, -8, 11, 6, 3); c.fill();
            c.fillStyle = '#ffffff'; c.fillRect(5, -7, 4, 2);

            // Antenna beacon
            c.strokeStyle = p.cyan; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-2, -13); c.lineTo(2, -21); c.stroke();
            c.fillStyle = p.gold; c.beginPath(); c.arc(2, -21, 2.8, 0, TAU); c.fill();
            c.fillStyle = '#ffffff'; c.beginPath(); c.arc(2, -21, 1.2, 0, TAU); c.fill();
            c.restore();
        }
    }
    root.GravityCourierRenderer = { Renderer };
    if (typeof module !== 'undefined' && module.exports) module.exports = { Renderer };
})(globalThis);
