(() => {
    'use strict';
    const W = 800, H = 800, HIT = 655;
    const DARK_COLORS = ['#51efd7', '#fa78d1'];
    const LIGHT_COLORS = ['#00887e', '#c0308c'];
    const LANE_RGB = ['81,239,215', '250,120,209'];
    const TAU = Math.PI * 2;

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
            this.lastSize = 0;
            this.fx = globalThis.CashArcadeFX?.createFx({ maxParticles: 340, maxShake: 8 }) ?? null;
            this.glowLane = [0, 0];
            this.miss = [0, 0];
            this.lights = [];
            this.heat = 0;
            this.last = 0;
        }
        get busy() {
            return Boolean(this.fx?.busy) || this.glowLane[0] > 0 || this.glowLane[1] > 0 || this.miss[0] > 0 || this.miss[1] > 0 || this.lights.length > 0;
        }
        addLight(x, y, rgb, radius, alpha, life) {
            this.lights.push({ x, y, rgb, radius, alpha, life, max: life });
            if (this.lights.length > 16) this.lights.shift();
        }
        // Hit rewards: lane bursts, perfect stars, gate flashes and combo milestones. No hit-stop: the chart follows the music clock.
        event(e, game) {
            if (e.type === 'judgement') {
                const lane = e.lane === 1 ? 1 : 0, p = this.point(lane, 0), color = DARK_COLORS[lane];
                if (e.result === 'miss') {
                    this.miss[lane] = 1;
                    this.addLight(p.x, HIT, '255,79,122', 120, 0.45, 0.28);
                    this.fx?.shake(.12);
                    return;
                }
                this.glowLane[lane] = 1;
                this.addLight(p.x, HIT, e.result === 'perfect' ? '255,240,185' : LANE_RGB[lane], e.result === 'perfect' ? 165 : 120, e.result === 'perfect' ? 0.65 : 0.48, 0.30);
                const fx = this.fx;
                if (!fx) return;
                fx.burst(p.x, HIT, { color, count: e.result === 'perfect' ? 20 : 11, speed: e.result === 'perfect' ? 440 : 320, angle: -Math.PI / 2, spread: 1.65, life: .48, size: 2.3 });
                fx.burst(p.x, HIT, { kind: 'ring', color: e.result === 'perfect' ? '#fff6c8' : color, size: e.result === 'perfect' ? 132 : 86, life: .36 });
                if (e.result === 'perfect') fx.burst(p.x, HIT, { kind: 'shard', color: '#ffe9a6', count: 8, speed: 280, angle: -Math.PI / 2, spread: 2.2, life: .52 });
                const combo = game?.combo || 0;
                if (combo > 0 && combo % 25 === 0) {
                    fx.popup(400, 536, combo + ' COMBO!', { color: '#ffe9a6', size: 32, life: 1.1, rise: 32 });
                    fx.flash(game.track.color, .11, .25);
                    fx.shake(.18);
                }
            }
            if (e.type === 'gate' && this.fx) {
                this.addLight(400, HIT, '255,206,121', 260, 0.72, 0.42);
                this.fx.flash('#ffce79', .15, .24);
                this.fx.shake(.22);
                for (const lane of [0, 1]) {
                    const p = this.point(lane, 0);
                    this.fx.burst(p.x, HIT, { color: '#ffce79', count: 14, speed: 400, angle: -Math.PI / 2, spread: 1.85, life: .52 });
                    this.fx.burst(p.x, HIT, { kind: 'ring', color: '#ffce79', size: 120, life: .38 });
                }
                this.fx.popup(400, 595, 'GATE', { color: '#ffce79', size: 24 });
            }
            if (e.type === 'empty') { this.miss[e.lane === 1 ? 1 : 0] = .7; }
            if (e.type === 'finish' && this.fx) {
                this.fx.banner('TRACK COMPLETE', game?.track?.name ?? '', { color: game?.track?.color ?? '#a2fff0', duration: 1.6 });
            }
        }
        point(lane, delta, speed = 2.4) {
            const progress = Math.max(-.1, Math.min(1.2, 1 - delta / speed));
            const depth = Math.pow(Math.max(0, progress), 1.55);
            return { x: 400 + (lane ? 1 : -1) * (40 + 120 * depth), y: 110 + 545 * depth, width: 40 + 95 * depth, depth };
        }
        line(x1, y1, x2, y2, color, width = 1) {
            const c = this.ctx;
            c.strokeStyle = color; c.lineWidth = width;
            c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
        }
        text(text, x, y, size = 12, color = '#d3eafa', align = 'center') {
            const c = this.ctx;
            c.fillStyle = color;
            c.font = `${size >= 22 ? 800 : 600} ${size}px ui-monospace, monospace`;
            c.textAlign = align;
            c.fillText(text, x, y);
        }
        bar(lane, delta, color, thin = false, light = false) {
            const c = this.ctx, p = this.point(lane, delta);
            const h = thin ? 6 : 9;
            // Fast layered optical glow halo instead of expensive shadowBlur
            if (!thin && !light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                radialGlow(c, p.x, p.y, p.width * 0.65, color + '36');
                c.restore();
            }
            c.beginPath();
            c.moveTo(p.x - p.width / 2, p.y - h);
            c.lineTo(p.x + p.width / 2, p.y - h);
            c.lineTo(p.x + p.width / 2 + 4, p.y + h);
            c.lineTo(p.x - p.width / 2 - 4, p.y + h);
            c.closePath();
            const grad = c.createLinearGradient(p.x, p.y - h, p.x, p.y + h);
            grad.addColorStop(0, thin ? color : '#ffffff');
            grad.addColorStop(0.28, color);
            grad.addColorStop(1, light ? color : color + 'cc');
            c.fillStyle = grad;
            c.fill();
            c.strokeStyle = color + '55';
            c.lineWidth = thin ? 2 : 5;
            c.stroke();
            if (!thin) {
                c.fillStyle = '#f4ffff';
                c.fillRect(p.x - p.width * .32, p.y - 2, p.width * .64, 3.5);
            }
        }
        render(game, { time = game.time, theme = 'dark', reducedMotion = false, calibration = null, countdown = 0 } = {}) {
            const c = this.ctx, light = theme === 'light';
            const colors = light ? LIGHT_COLORS : DARK_COLORS;
            const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
            const width = Math.min(1600, Math.round((this.canvas.clientWidth || 800) * dpr));
            if (width !== this.lastSize) { this.canvas.width = width; this.canvas.height = width; this.lastSize = width; }
            c.setTransform(this.canvas.width / W, 0, 0, this.canvas.height / H, 0, 0);

            const now = globalThis.performance?.now?.() ?? 0;
            const dt = this.last ? Math.min(.1, Math.max(0, (now - this.last) / 1000)) : 0;
            this.last = now;
            this.fx?.setReduced(reducedMotion);
            this.fx?.update(dt);
            for (const k of [0, 1]) {
                this.glowLane[k] = Math.max(0, this.glowLane[k] - dt * 4);
                this.miss[k] = Math.max(0, this.miss[k] - dt * 3);
            }
            for (let i = this.lights.length - 1; i >= 0; i--) {
                this.lights[i].life -= dt;
                if (this.lights[i].life <= 0) this.lights.splice(i, 1);
            }
            this.heat += ((Math.min(1, (game.combo || 0) / 60)) - this.heat) * Math.min(1, dt * 3);

            // Synthwave nocturnal sky backdrop (kept cleanly below bloom threshold)
            const gradient = c.createLinearGradient(0, 0, 0, H);
            if (light) {
                gradient.addColorStop(0, '#dbe9f6');
                gradient.addColorStop(.42, '#eaf3fb');
                gradient.addColorStop(1, '#d2e4f2');
            } else {
                gradient.addColorStop(0, '#070a1c');
                gradient.addColorStop(.32, '#0c1330');
                gradient.addColorStop(.55, '#07172a');
                gradient.addColorStop(1, '#040a16');
            }
            c.fillStyle = gradient;
            c.fillRect(0, 0, W, H);

            const beat = time * game.track.bpm / 60;
            const phase = ((beat % 1) + 1) % 1;
            const pulse = reducedMotion ? .13 : 1 - phase;
            const live = !reducedMotion && game.state === 'running';
            const kick = live ? Math.pow(1 - phase, 3) : 0;
            const bar = Math.floor(beat);

            // Beat-reactive volumetric horizon aurora / synthwave sun glow
            if (!light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                const glowAlpha = 0.14 + kick * (0.09 + this.heat * 0.08) + this.heat * 0.06;
                radialGlow(c, 400, 128, 320, `rgba(64, 196, 214, ${glowAlpha.toFixed(3)})`, `rgba(170, 62, 186, ${(glowAlpha * 0.45).toFixed(3)})`);
                radialGlow(c, 190, 260, 220, 'rgba(42, 168, 178, 0.09)');
                radialGlow(c, 610, 260, 220, 'rgba(204, 68, 168, 0.09)');
                c.restore();
            }

            // Starfield with subtle cross-glint hero stars
            for (let i = 0; i < 52; i++) {
                const x = ((i * 211.7 + time * (4 + i % 3 * 3)) % 800 + 800) % 800;
                const y = (i * 97) % 175 + 8;
                const tw = live ? .25 + .42 * Math.abs(Math.sin(time * 1.8 + i)) : .32;
                c.fillStyle = light ? '#4e6f92' : '#d6eeff';
                c.globalAlpha = light ? tw * 0.45 : tw;
                const sz = i % 7 === 0 ? 2 : 1.1;
                c.fillRect(x, y, sz, sz);
                if (!light && i % 13 === 0) {
                    c.strokeStyle = '#d6eeff';
                    c.lineWidth = 0.7;
                    c.beginPath();
                    c.moveTo(x - 4, y + 1); c.lineTo(x + 6, y + 1);
                    c.moveTo(x + 1, y - 4); c.lineTo(x + 1, y + 6);
                    c.stroke();
                }
            }
            c.globalAlpha = 1;

            // Beat-reactive layered cyberpunk skyline
            for (let i = 0; i < 24; i++) {
                const x = (i * 137) % 800, y = 78 + (i * 43) % 112, w = 16 + i % 5 * 7;
                c.fillStyle = light ? (i % 2 ? '#bed2e3' : '#b2c8dc') : (i % 2 ? '#151c3d' : '#102438');
                c.fillRect(x, y, w, 330 - y);
                this.line(x, y, x, y + 54, colors[i % 2] + (live && (bar + i) % 4 === 0 ? '99' : '2c'), 1.2);
                if (!light && i % 5 === 0) {
                    c.fillStyle = colors[i % 2];
                    c.fillRect(x + 2, y - 4, w - 4, 2.5);
                }
                for (let r = 0; r < 6; r++) for (let k = 0; k + 3 < w; k += 7) {
                    const on = ((i * 7 + r * 3 + k + (live ? bar : 0)) % 5) === 0;
                    if (on) {
                        c.fillStyle = colors[(i + r) % 2] + (live ? Math.round(48 + kick * 96).toString(16).padStart(2, '0') : '38');
                        c.fillRect(x + k + 2, y + 12 + r * 14, 3, 5);
                    }
                }
            }

            // Modern horizon spectrum equalizer bars with bright peak caps
            for (let i = 0; i < 32; i++) {
                const v = live ? (.25 + .75 * Math.abs(Math.sin(i * 1.7 + bar * 2.3 + phase * 1.4))) * (.35 + kick * .65) * (.62 + this.heat * .62) : .20;
                const h = 8 + v * 46;
                const bx = 20 + i * 24.4;
                const col = colors[i % 2];
                c.fillStyle = col + (light ? '44' : '4c');
                c.fillRect(bx, 102 - h, 14, h);
                c.fillStyle = light ? col : '#eaffff';
                c.fillRect(bx, 102 - h - 2, 14, 2.5);
            }

            // Subtle perspective horizon lines
            c.save();
            c.globalAlpha = light ? .16 : (.14 + kick * .08);
            for (let i = 0; i < 12; i++) {
                const y = 104 + i * 49;
                this.line(0, y, 800, y, light ? '#6f92b2' : '#4a769c', 1);
            }
            c.restore();

            c.save();
            this.fx?.apply(c);

            // Perspective dual rhythm lanes + volumetric hit-beam light columns
            for (let lane = 0; lane < 2; lane++) {
                const top = this.point(lane, 2.4), bottom = this.point(lane, -.3);
                const laneGrad = c.createLinearGradient(0, 105, 0, 790);
                if (this.miss[lane] > 0) {
                    const a = (0.14 + this.miss[lane] * 0.28).toFixed(2);
                    laneGrad.addColorStop(0, `rgba(255,79,122,${a})`);
                    laneGrad.addColorStop(1, `rgba(255,79,122,${(Number(a) * 0.5).toFixed(2)})`);
                } else if (light) {
                    laneGrad.addColorStop(0, lane ? 'rgba(192,48,140,0.06)' : 'rgba(0,136,126,0.06)');
                    laneGrad.addColorStop(1, lane ? 'rgba(192,48,140,0.14)' : 'rgba(0,136,126,0.14)');
                } else {
                    laneGrad.addColorStop(0, lane ? 'rgba(72,26,68,0.18)' : 'rgba(16,66,72,0.18)');
                    laneGrad.addColorStop(1, lane ? 'rgba(92,34,86,0.34)' : 'rgba(20,88,92,0.34)');
                }
                c.fillStyle = laneGrad;
                c.beginPath();
                c.moveTo(top.x - 26, 105); c.lineTo(top.x + 26, 105);
                c.lineTo(bottom.x + bottom.width / 2 + 18, 790); c.lineTo(bottom.x - bottom.width / 2 - 18, 790);
                c.closePath(); c.fill();

                // Neon lane side rails with outer halo + crisp inner tube
                const edgeHex = Math.round(115 + this.heat * 110 + this.glowLane[lane] * 30).toString(16).padStart(2, '0');
                const edge = colors[lane] + edgeHex;
                const halo = colors[lane] + '38';
                this.line(top.x - 26, 105, bottom.x - bottom.width / 2 - 18, 790, halo, 7);
                this.line(top.x + 26, 105, bottom.x + bottom.width / 2 + 18, 790, halo, 7);
                this.line(top.x - 26, 105, bottom.x - bottom.width / 2 - 18, 790, edge, 2 + this.heat * 1.4);
                this.line(top.x + 26, 105, bottom.x + bottom.width / 2 + 18, 790, edge, 2 + this.heat * 1.4);

                // Volumetric energy column shooting up the lane on hit / active hold
                const colEnergy = Math.max(this.glowLane[lane], game.held[lane] ? 0.42 : 0);
                if (colEnergy > 0) {
                    const p = this.point(lane, 0);
                    c.save();
                    if (!light) c.globalCompositeOperation = 'lighter';
                    const colGrad = c.createLinearGradient(0, HIT, 0, HIT - 460 * colEnergy);
                    colGrad.addColorStop(0, `rgba(${LANE_RGB[lane]}, ${(colEnergy * 0.42).toFixed(3)})`);
                    colGrad.addColorStop(1, `rgba(${LANE_RGB[lane]}, 0)`);
                    c.fillStyle = colGrad;
                    c.beginPath();
                    c.moveTo(p.x - p.width * .52, HIT);
                    c.lineTo(p.x + p.width * .52, HIT);
                    c.lineTo(top.x + 12, HIT - 460 * colEnergy);
                    c.lineTo(top.x - 12, HIT - 460 * colEnergy);
                    c.closePath();
                    c.fill();
                    c.restore();
                }
            }

            // Dynamic transient hit point-lights
            if (!light && this.lights.length) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                for (const l of this.lights) {
                    const t = Math.max(0, l.life / l.max);
                    const r = l.radius * (1.2 - 0.2 * t);
                    radialGlow(c, l.x, l.y, r, `rgba(${l.rgb}, ${(l.alpha * t * t).toFixed(3)})`);
                }
                c.restore();
            }

            this.text('P U L S E   S W I T C H', 400, 44, 12, light ? '#3f627e' : '#8cb0cc');
            this.text(game.track.subtitle, 400, 72, 10, light ? colors[0] : game.track.color);

            // Perspective beat grid lines
            for (let b = Math.ceil(beat - .5); b < beat + 2.4 * game.track.bpm / 60; b++) {
                const at = b * 60 / game.track.bpm - time;
                const p0 = this.point(0, at), p1 = this.point(1, at);
                if (p0.y < 105 || p0.y > 760) continue;
                const strong = b % 4 === 0;
                this.line(p0.x - p0.width / 2, p0.y, p1.x + p1.width / 2, p1.y,
                    light ? (strong ? '#3a628044' : '#3a62801a') : (strong ? '#c2e4ff45' : '#b5d4ec18'), strong ? 2 : 1);
            }

            // Luminous Notes, Hold Beams & Golden Double-Rail Gates
            const visible = game.notes.filter(n => n.status !== 'done' && n.end - time > -.25 && n.time - time < 2.6).sort((a, b) => b.time - a.time);
            for (const n of visible) {
                const color = n.kind === 'gate' ? (light ? '#b87606' : '#ffce79') : colors[n.lane];
                const head = n.status === 'holding' ? 0 : n.time - time;
                if (n.kind === 'hold') {
                    const bottom = this.point(n.lane, head), top = this.point(n.lane, n.end - time);
                    const holdGrad = c.createLinearGradient(0, top.y, 0, bottom.y);
                    holdGrad.addColorStop(0, color + '55');
                    holdGrad.addColorStop(1, n.status === 'holding' ? color + 'd8' : color + '8c');
                    c.fillStyle = holdGrad;
                    c.beginPath();
                    c.moveTo(top.x - top.width * .24, top.y); c.lineTo(top.x + top.width * .24, top.y);
                    c.lineTo(bottom.x + bottom.width * .24, bottom.y); c.lineTo(bottom.x - bottom.width * .24, bottom.y);
                    c.closePath(); c.fill();
                    // Glowing core spine inside hold ribbon
                    this.line(top.x, top.y, bottom.x, bottom.y, n.status === 'holding' ? '#ffffffcc' : color + 'aa', n.status === 'holding' ? 3.5 : 1.8);
                    this.bar(n.lane, n.end - time, color, true, light);
                    this.text('放', top.x, top.y - 16, 11, light ? '#132e42' : '#f1f9ff');
                    if (n.status === 'holding') {
                        const charge = Math.max(0, Math.min(1, (time - n.time) / (n.end - n.time)));
                        this.text('CHARGE ' + Math.round(charge * 100) + '%', bottom.x, bottom.y + 45, 12, color);
                    }
                }
                if (n.time - time > -.3 || n.status === 'holding') this.bar(n.lane, head, color, false, light);
                if (n.kind === 'gate' && n.lane === 0) {
                    const a = this.point(0, n.time - time), b = this.point(1, n.time - time);
                    if (!light) {
                        c.save(); c.globalCompositeOperation = 'lighter';
                        radialGlow(c, 400, a.y, 56, 'rgba(255,206,121,0.34)');
                        c.restore();
                    }
                    this.line(a.x, a.y, b.x, b.y, '#ffce7955', 7);
                    this.line(a.x, a.y, b.x, b.y, color, 2.5);
                    this.text('◆', 400, a.y + 6, 18, color);
                }
            }

            // Modern Neon Hit-Line Receptors
            for (let lane = 0; lane < 2; lane++) {
                const p = this.point(lane, 0), active = game.held[lane], flare = this.glowLane[lane];
                const col = colors[lane];
                if (!light && (active || flare > 0.1)) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    radialGlow(c, p.x, HIT, 86, `rgba(${LANE_RGB[lane]}, ${(active ? 0.42 : flare * 0.48).toFixed(3)})`);
                    c.restore();
                }
                c.fillStyle = active || flare > .3 ? col + (light ? '44' : '72') : (light ? '#dceaf5' : '#0f2238');
                c.strokeStyle = col + '44'; c.lineWidth = active ? 8 : 5;
                c.beginPath(); c.roundRect(p.x - p.width * .58, HIT - 20, p.width * 1.16, 40, 10); c.fill(); c.stroke();
                c.strokeStyle = col; c.lineWidth = active ? 3.5 : 2;
                c.beginPath(); c.roundRect(p.x - p.width * .58, HIT - 20, p.width * 1.16, 40, 10); c.stroke();
                this.line(p.x - p.width * .44, HIT, p.x + p.width * .44, HIT, light ? '#ffffff' : '#f4ffff', 3.2);
                if (!reducedMotion) {
                    c.strokeStyle = col + Math.round(pulse * 75).toString(16).padStart(2, '0');
                    c.lineWidth = 2;
                    c.beginPath(); c.arc(p.x, HIT, 30 + (1 - pulse) * 34, 0, TAU); c.stroke();
                }
                this.text(lane ? 'J / →' : 'F / ←', p.x, 742, 16, col);
            }

            this.text('H I T   L I N E', 400, 698, 9, light ? '#4a6882' : '#85a2b8');
            this.fx?.draw(c, W, H);
            c.restore();

            // Judgement & Combo HUD inside stage
            if (game.last && time - game.last.time < .65 && game.state === 'running') {
                const labels = { perfect: 'PERFECT', good: 'GREAT', ok: 'GOOD', miss: 'MISS', empty: '空拍' };
                const jColor = light
                    ? { perfect: '#007f78', good: '#1e66b8', ok: '#a86b08', miss: '#c03060', empty: '#516c84' }[game.last.result]
                    : { perfect: '#a2fff0', good: '#a7caff', ok: '#ffd986', miss: '#ff769c', empty: '#9ab3c9' }[game.last.result];
                this.text(labels[game.last.result], 400, 368, 32, jColor);
                if (Number.isFinite(game.last.delta) && game.last.result !== 'miss') {
                    this.text(Math.abs(game.last.delta) < .015 ? 'JUST IN TIME' : (game.last.delta < 0 ? 'EARLY ' : 'LATE ') + Math.round(Math.abs(game.last.delta) * 1000) + ' ms',
                        400, 398, 11, light ? '#46627c' : '#adc2d7');
                }
            }
            if (game.combo >= 3) {
                const bump = live ? 1 + kick * .09 : 1;
                this.text(String(game.combo).padStart(3, '0'), 400, 466, Math.round(44 * bump),
                    this.heat > .6 ? (light ? '#a66d06' : '#ffe9a6') : (light ? '#132e42' : '#eef8ff'));
                this.text('C O M B O', 400, 489, 9, light ? '#4a6882' : '#8da6bd');
            }
            if (countdown > 0 && game.state === 'running') {
                this.text(String(Math.min(time < 0 ? 4 : 2, Math.ceil(countdown / (60 / game.track.bpm)))), 400, 269, 64, light ? '#132e42' : '#f4ffff');
                this.text(time < 0 ? '跟著拍點，準備出發' : '按回長音軌道，準備接續', 400, 305, 13, light ? '#3f627e' : '#b7d6ea');
            }

            // Full-stage Calibration Overlay
            if (calibration) {
                c.fillStyle = light ? 'rgba(240,247,255,0.92)' : 'rgba(8,18,38,0.92)';
                c.fillRect(70, 140, 660, 450);
                const amount = ((calibration.position % 1) + 1) % 1, r = 45 + (1 - amount) * 26;
                c.strokeStyle = colors[0]; c.lineWidth = 4;
                c.beginPath(); c.arc(400, 315, r, 0, TAU); c.stroke();
                this.text('跟著聲音點拍', 400, 208, 27, light ? '#132e42' : '#e8f6ff');
                this.text(calibration.count + ' / 12', 400, 324, 24, colors[0]);
                this.text('先聽 3 拍，再按任一軌或空白鍵', 400, 435, 15, light ? '#46627c' : '#a8c4da');
                this.text('不要追著光圈，專心聽每個節拍', 400, 468, 13, light ? '#58748e' : '#91aac1');
            }

            // Bottom song progress laser bar
            const progress = Math.max(0, Math.min(1, time / game.chart.duration));
            c.fillStyle = light ? '#3a526033' : '#3a526055';
            c.fillRect(0, 795, 800, 5);
            c.fillStyle = light ? colors[0] : game.track.color;
            c.fillRect(0, 795, 800 * progress, 5);

            // Subtle retro-modern CRT scanlines + corner tactical brackets
            if (!reducedMotion && !light) globalThis.CashArcadeFX?.crt(c, W, H, .045);
            const br = 20;
            c.strokeStyle = light ? '#007b78aa' : '#63eed8bb';
            c.lineWidth = 2.2;
            c.beginPath();
            c.moveTo(2, br); c.lineTo(2, 2); c.lineTo(br, 2);
            c.moveTo(W - br, 2); c.lineTo(W - 2, 2); c.lineTo(W - 2, br);
            c.moveTo(2, H - br); c.lineTo(2, H - 2); c.lineTo(br, H - 2);
            c.moveTo(W - br, H - 2); c.lineTo(W - 2, H - 2); c.lineTo(W - 2, H - br);
            c.stroke();
        }
    }
    globalThis.PulseRenderer = { Renderer };
})();
