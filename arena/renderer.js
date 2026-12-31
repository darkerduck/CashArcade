(() => {
    'use strict';
    const TAU = Math.PI * 2;
    // Circuit traces per sector: light pulses travel along these in the live layer.
    const TRACES = [
        [0, 1, 2, 3].map(n => { const y = 120 + n * 160; return [[20, y], [100, y], [145, y + 35], [575, y + 35], [620, y], [700, y]]; }),
        [155, 225, 285].map(r => Array.from({ length: 33 }, (_, i) => [360 + Math.cos(i / 32 * TAU) * r, 360 + Math.sin(i / 32 * TAU) * r])),
        Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [[360 + Math.cos(a) * 105, 360 + Math.sin(a) * 105], [360 + Math.cos(a) * 310, 360 + Math.sin(a) * 310]]; }),
    ].map(set => set.map(points => {
        const lengths = [0];
        for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
        return { points, lengths, total: lengths.at(-1) };
    }));

    function along(trace, distance) {
        const d = ((distance % trace.total) + trace.total) % trace.total;
        let i = 1; while (i < trace.lengths.length - 1 && trace.lengths[i] < d) i++;
        const [a, b] = [trace.points[i - 1], trace.points[i]], span = trace.lengths[i] - trace.lengths[i - 1] || 1, t = (d - trace.lengths[i - 1]) / span;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }

    const outBack = t => { const x = Math.min(1, Math.max(0, t)) - 1; return 1 + 2.70158 * x ** 3 + 1.70158 * x ** 2; };

    function radialGlow(c, x, y, r, inner, mid = null) {
        if (!(r > 0)) return;
        const g = c.createRadialGradient(x, y, 0, x, y, r);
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
            const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
            this.fx = globalThis.CashArcadeFX?.createFx({ maxParticles: 340 }) ?? null;
            this.lowMotion = false;
            this.reduced = motion?.matches || false;
            motion?.addEventListener?.('change', e => { this.reduced = e.matches; if (e.matches) { this.ghosts = []; this.shake = 0; } });
            this.flashes = new Map();
            this.born = new Map();
            this.waveShown = 0;
            this.cache = null;
            this.cacheKey = '';
            this.reset();
            this.resize();
        }
        get reduced() { return this.lowMotion; }
        set reduced(value) { this.lowMotion = Boolean(value); this.fx?.setReduced(this.lowMotion); }
        timeScale() { return this.fx?.timeScale() ?? 1; }
        resize() {
            const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
            const cssW = this.canvas.getBoundingClientRect?.().width || 720;
            const d = Math.max(1, Math.min(2, Math.max(dpr, (cssW / 720) * dpr)));
            this.canvas.width = Math.round(720 * d);
            this.canvas.height = Math.round(720 * d);
            this.scale = this.canvas.width / 720;
            this.cacheKey = '';
        }
        reset() {
            this.time = 0;
            this.particles = [];
            this.arcs = [];
            this.rings = [];
            this.ghosts = [];
            this.lights = [];
            this.shake = 0;
            this.flashes?.clear();
            this.born?.clear();
            this.fx?.clear();
            this.waveShown = 0;
        }
        addLight(x, y, rgb, radius, alpha, life) {
            if (this.reduced) life *= 0.5;
            this.lights.push({ x, y, rgb, radius, alpha, life, max: life });
            if (this.lights.length > 18) this.lights.shift();
        }
        consume(events) {
            const fx = this.fx;
            for (const e of events) {
                if (e.type === 'arc') {
                    if (e.ids?.length === 0) continue;
                    this.arcs.push({ points: e.points, life: .17 });
                    if (this.arcs.length > 12) this.arcs.shift();
                    if (e.points?.length) {
                        const head = e.points[0], tip = e.points.at(-1);
                        this.addLight(head.x, head.y, '92,234,255', 86, 0.36, 0.14);
                        this.addLight(tip.x, tip.y, e.points.length > 2 ? '182,140,255' : '92,234,255', 92, 0.42, 0.16);
                    }
                }
                if (e.type === 'ghost' && !this.reduced) {
                    this.ghosts.push({ ...e, life: .28 });
                    if (this.ghosts.length > 40) this.ghosts.shift();
                }
                if (e.type === 'hit' && e.id !== undefined) this.flashes.set(e.id, .09);
                if (['explode', 'shield', 'hurt', 'bossDown', 'kill'].includes(e.type)) {
                    const color = e.type === 'shield' ? '#5ceaff' : e.type === 'hurt' ? '#ff758c' : e.type === 'kill' ? '#ae82ff' : '#ffd46c';
                    const rgb = e.type === 'shield' ? '92,234,255' : e.type === 'hurt' ? '255,102,132' : e.type === 'kill' ? '182,130,255' : '255,212,108';
                    this.addLight(e.x, e.y, rgb, e.type === 'bossDown' ? 280 : e.type === 'explode' ? 175 : 95, e.type === 'bossDown' ? 0.85 : 0.56, e.type === 'bossDown' ? 0.95 : 0.38);
                    this.rings.push({ ...e, color, life: e.type === 'bossDown' ? 1 : .42, total: e.type === 'bossDown' ? 1 : .42, radius: e.radius || (e.type === 'bossDown' ? 160 : 35) });
                    const count = this.reduced ? 4 : e.type === 'bossDown' ? 55 : e.type === 'explode' ? 22 : 9;
                    for (let i = 0; i < count && this.particles.length < 240; i++) {
                        const a = i * 2.39996 + this.time, v = 35 + (i % 7) * 26;
                        this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .35 + i % 5 * .12, color, size: e.type === 'bossDown' ? 8 : 2 + i % 3 });
                    }
                    if (!this.reduced && ['explode', 'hurt', 'bossDown'].includes(e.type)) this.shake = e.type === 'bossDown' ? 7 : 3;
                }
                if (e.type === 'dash') this.addLight(e.x, e.y, '182,140,255', 115, 0.52, 0.28);
                if (!fx) continue;
                if (e.type === 'kill') {
                    const tint = { swarm: '#ff8a9e', charger: '#ff9f6e', shooter: '#ffb36b', guard: '#ffd46c', splitter: '#ff7ad1', shard: '#ff9fb8', boss: '#ffffff' }[e.kind] || '#ff9e9e';
                    fx.burst(e.x, e.y, { kind: 'shard', color: tint, count: e.kind === 'guard' ? 16 : 10, speed: 250, life: .62, size: 2.2 });
                    fx.burst(e.x, e.y, { kind: 'spark', color: '#fff0d8', count: 8, speed: 310, life: .32 });
                    if (e.points) fx.popup(e.x, e.y - 14, '+' + e.points, { color: tint, size: e.kind === 'guard' ? 17 : 14 });
                    fx.shake(e.kind === 'guard' ? .18 : .08);
                } else if (e.type === 'chain' && this.arcs.length) {
                    const last = this.arcs.at(-1).points, end = last.at(-1);
                    fx.popup(end.x, end.y - 30, `CHAIN ×${last.length - 1}`, { color: '#8ff6ff', size: 15 });
                    fx.hitStop(.03);
                } else if (e.type === 'explode') {
                    fx.burst(e.x, e.y, { kind: 'ring', color: '#ffd46c', size: (e.radius || 90) * 1.15, life: .46 });
                    fx.burst(e.x, e.y, { kind: 'ring', color: '#ffffff', size: (e.radius || 90) * 0.55, life: .22 });
                    fx.shake(.24);
                } else if (e.type === 'hurt') {
                    fx.flash('#ff3d63', .24, .24); fx.shake(.5); fx.hitStop(.07);
                } else if (e.type === 'dash') {
                    fx.burst(e.x, e.y, { kind: 'spark', color: '#b68cff', count: 14, speed: 240, life: .36, angle: e.angle + Math.PI, spread: 1.2 });
                    fx.burst(e.x, e.y, { kind: 'ring', color: '#b68cff', size: 54, life: .26 });
                } else if (e.type === 'boss') {
                    fx.banner('WARNING', 'BOSS SIGNAL DETECTED', { color: '#ff8466', duration: 1.6 }); fx.shake(.35);
                } else if (e.type === 'overload') {
                    fx.flash('#ff8466', .16, .26); fx.shake(.32);
                } else if (e.type === 'bossDown') {
                    fx.burst(e.x, e.y, { kind: 'shard', color: '#ffd46c', count: 44, speed: 420, life: 1.25 });
                    fx.burst(e.x, e.y, { kind: 'ring', color: '#ffffff', size: 360, life: 1 });
                    fx.burst(e.x, e.y, { kind: 'ring', color: '#5ceaff', size: 220, life: .65 });
                    fx.flash('#ffffff', .4, .45); fx.shake(1); fx.hitStop(.12); fx.slowMotion(.8, .35);
                } else if (e.type === 'waveClear') {
                    fx.banner('WAVE CLEAR', '選擇強化模組', { color: '#ffd46c', duration: 1.1 });
                } else if (e.type === 'lost') {
                    fx.flash('#ffffff', .3, .4); fx.slowMotion(.8, .3);
                }
            }
            if (this.rings.length > 32) this.rings.splice(0, this.rings.length - 32);
        }
        update(dt) {
            this.time += dt;
            this.shake = Math.max(0, this.shake - dt * 18);
            this.fx?.update(dt);
            for (const list of [this.particles, this.arcs, this.rings, this.ghosts, this.lights]) {
                for (const e of list) {
                    e.life -= dt;
                    if (e.vx !== undefined) { e.x += e.vx * dt; e.y += e.vy * dt; }
                }
            }
            this.particles = this.particles.filter(e => e.life > 0);
            this.arcs = this.arcs.filter(e => e.life > 0);
            this.rings = this.rings.filter(e => e.life > 0);
            this.ghosts = this.ghosts.filter(e => e.life > 0);
            this.lights = this.lights.filter(e => e.life > 0);
            for (const [id, left] of this.flashes) left - dt <= 0 ? this.flashes.delete(id) : this.flashes.set(id, left - dt);
        }
        line(points, color, width = 1) {
            const c = this.ctx;
            c.strokeStyle = color; c.lineWidth = width;
            c.beginPath(); points.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
        }
        glowLine(points, color, width = 2) {
            this.line(points, color + '44', width * 3.4);
            this.line(points, color, width);
        }
        polygon(x, y, r, n, angle, color, fill, width = 2) {
            const c = this.ctx; c.beginPath();
            for (let i = 0; i < n; i++) {
                const a = angle + i * TAU / n;
                i ? c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
            }
            c.closePath();
            if (fill) { c.fillStyle = fill; c.fill(); }
            c.strokeStyle = color + '44'; c.lineWidth = width * 3.2; c.stroke();
            c.strokeStyle = color; c.lineWidth = width; c.stroke();
        }
        circle(x, y, r, color, width = 1) {
            const c = this.ctx;
            c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU);
            c.strokeStyle = color; c.lineWidth = width; c.stroke();
        }
        // Cut metal facets with a dark seam. Low bloom on the body keeps
        // the core, thrusters and weapon distinct at phone scale.
        plate(points, fill, rim, width = 1) {
            const c = this.ctx;
            c.beginPath();
            for (let i = 0; i < points.length; i++) {
                const [x, y] = points[i];
                if (i === 0) c.moveTo(x, y);
                else c.lineTo(x, y);
            }
            c.closePath();
            c.fillStyle = fill; c.fill();
            if (rim) { c.strokeStyle = rim; c.lineWidth = width; c.stroke(); }
        }
        mech(x, y, angle, alpha = 1, flicker = 1) {
            const c = this.ctx;
            c.save(); c.translate(x, y); c.rotate(angle + Math.PI / 2); c.globalAlpha *= alpha;
            c.lineJoin = 'round';
            for (const side of [-1, 1]) {
                c.save(); c.scale(side, 1);
                this.plate([[7,6],[20,5],[17,16],[9,19]], '#0f1833', '#7964bf', 1.5);
                this.plate([[10,14],[16,13],[14,15+13*flicker]], '#a678ff', '#d690ff');
                this.line([[13,14],[13,15+5*flicker]], '#fff2ff', 2.6);
                this.plate([[9,-7],[16,-13],[21,-8],[23,5],[18,10],[8,8]], '#111b42', '#798aff', 1.5);
                this.plate([[11,-5],[16,-11],[19,-8],[21,3],[14,1]], '#3756a4');
                this.line([[13,-7],[16,-11],[21,-4]], '#a4dbff', 2);
                this.line([[19,1],[19,6],[15,8]], this.violet, 2.5);
                this.plate([[4,-10],[5,-22],[10,-19],[10,-6]], '#183764', this.cyan);
                c.restore();
            }
            this.plate([[-5,-9],[-5,-24],[5,-24],[5,-9]], '#243465', '#dbefff');
            this.line([[-4,-23],[4,-23]], this.cyan, 3);
            this.plate([[0,-17],[10,-7],[12,6],[0,15],[-12,6],[-10,-7]], '#081327', this.cyan, 1.6);
            this.plate([[0,-16],[8,-8],[0,-4],[-8,-8]], '#5696e3');
            this.plate([[0,-16],[0,-5],[-8,-8]], '#a7e6ff');
            this.line([[-7,-6],[0,-1],[7,-6]], this.cyan, 3.8);
            this.line([[-6,-6],[0,-2],[6,-6]], '#ffffff', 1.4);
            this.plate([[-4,3],[4,3],[0,10]], this.gold);
            c.restore();
        }
        // These steel panels and recessed rails are painted once per sector.
        deck(sector) {
            const c = this.ctx, hue = [this.cyan, this.violet, '#ff82c4'][sector];
            c.save();
            c.translate(360, 360);
            const dark = this.light ? '#6189a627' : '#01081799';
            const trim = this.light ? '#45709b55' : '#46638660';
            const steel = this.light ? '#e0edf6' : ['#0d2139','#191633','#1b152d'][sector];
            // Recessed central turbine and radial ribs.
            this.circle(0, 0, 132, dark, 17);
            for (const r of [53,62,104,123,141,151]) this.circle(0, 0, r, trim, 1);
            for (let i = 0; i < 48; i++) {
                c.rotate(TAU / 48);
                this.line([[0,125],[0,139]], i % 4 ? trim : hue + '65', i % 4 ? 3 : 5);
                if (i % 6 === 0) {
                    this.plate([[-12,66],[-24,94],[-12,119],[12,119],[24,94],[12,66]], steel, trim);
                    this.line([[-8,109],[8,109]], hue + '42', 3);
                }
            }
            this.polygon(0, 0, 46, [6,3,8][sector], Math.PI/2, hue + '35', dark, 2);
            c.lineWidth = 2;
            for (let side = 0; side < 4; side++) {
                c.rotate(Math.PI / 2);
                this.plate([[-360,-360],[360,-360],[326,-326],[68,-326],[50,-312],[-50,-312],[-68,-326],[-326,-326]], dark, trim);
                this.plate([[-288,-348],[288,-348],[277,-334],[-277,-334]], steel, trim);
                for (let i = -7; i <= 7; i++) {
                    this.line([[i * 34 - 9,-341],[i * 34 + 9,-341]], hue + (i % 3 ? '45' : '9b'), 3);
                }
                for (const sign of [-1,1]) {
                    c.save(); c.scale(sign,1);
                    this.plate([[10,-346],[55,-346],[40,-322],[10,-322]], steel, trim);
                    for (let i=0; i<4; i++) this.line([[16+i*8,-340],[12+i*8,-328]], hue + '75', 3);
                    this.plate([[326,-326],[326,-220],[296,-250],[296,-280],[280,-296],[250,-296],[220,-326]], steel, trim);
                    this.line([[244,-309],[280,-309],[309,-280],[309,-244]], hue + '42', 2);
                    this.line([[88,-310],[189,-310],[221,-278]], trim, 2);
                    for (let i=0; i<3; i++) this.line([[277+i*10,-318],[294+i*10,-301]], hue + '66', 4);
                    c.restore();
                }
            }
            c.restore();
            for (const x of [200,520]) for (const y of [210,500]) {
                this.polygon(x,y,36,6,Math.PI/6,trim,dark,2);
                this.circle(x,y,30,trim,2);
            }
        }
        target(g) {
            const c = this.ctx, p = g.player, target = g.firstTarget();
            const range = target ? Math.hypot(target.x - p.x, target.y - p.y) : 440;
            const color = target?.kind === 'pillar' ? this.gold : this.cyan;
            c.save();
            if (range > 40) {
                const a = [p.x + p.aimX * 30, p.y + p.aimY * 30];
                const b = [p.x + p.aimX * range, p.y + p.aimY * range];
                c.setLineDash([6,7]);
                this.line([a,b], color + (target ? '90' : '46'), target ? 1.6 : 1.2);
                c.setLineDash([]);
                if (!target) this.circle(b[0], b[1], 4, color + '8c', 1.4);
            }
            if (target) {
                c.save(); c.translate(target.x, target.y);
                const size = target.r + (target.kind === 'boss' ? 18 : 10);
                for (let i = 0; i < 4; i++) {
                    c.rotate(Math.PI / 2);
                    this.line([[-6, -size - 4],[0, -size],[6, -size - 4]], color, 2);
                }
                c.restore();
            }
            if (p.recharge > 0) {
                c.beginPath();
                c.arc(p.x,p.y,35,-Math.PI/2, -Math.PI/2 + TAU * (1 - p.recharge / g.stats.cooldown));
                c.strokeStyle = this.violet; c.lineWidth = 3; c.stroke();
            }
            c.restore();
        }
        beamWarning(b) {
            const c = this.ctx;
            c.save(); c.translate(b.x, b.y); c.rotate(b.angle);
            const fill = Math.max(0, Math.min(1, 1 - b.warning / 1.3));
            if (b.warning > 0) {
                c.fillStyle = this.warm + '28'; c.fillRect(0, -b.width, b.length, b.width*2);
                this.line([[0,0],[b.length * fill,0]], this.warm, 4);
                this.line([[0,0],[b.length * fill,0]], '#ffdeb6', 1.3);
            }
            if (b.rotation) {
                const sign = Math.sign(b.rotation), sweep = sign * Math.min(.36, Math.abs(b.rotation) * b.life);
                if (Math.abs(sweep) > .06) {
                    c.beginPath(); c.moveTo(0,0); c.arc(0,0,b.length,0,sweep,sign<0); c.closePath();
                    c.fillStyle = this.warm + '19'; c.fill();
                    for (const radius of [135,235,302]) {
                        const angle = sweep * .8;
                        c.beginPath(); c.arc(0,0,radius,0,angle,sign<0);
                        c.strokeStyle = this.warm; c.lineWidth = 2.5; c.stroke();
                        c.save(); c.rotate(angle); c.translate(radius, 0);
                        this.plate([[-10,-4*sign],[0,14*sign],[10,-4*sign]], this.warm, '#3f111c', 1.5);
                        c.restore();
                    }
                }
            }
            c.restore();
        }
        // Each boss has a different silhouette as well as a different attack.
        bossShell(wave, over) {
            const c = this.ctx;
            const trim = over ? '#ff506b' : this.violet;
            const face = this.light ? '#ecd9f6' : '#352353';
            const metal = this.light ? '#cba4e4' : '#6c5198';
            const shadow = this.light ? '#b0a4d0' : '#0a0d23';
            c.save();
            if (wave === 4) {
                for (let i = 0; i < 12; i++) {
                    c.rotate(TAU/12);
                    this.plate([[33,-16],[52,-14],[63,-2],[52,16],[51,4],[32,13]],face,trim,1.6);
                    this.plate([[52,-14],[63,-2],[52,16],[57,-1]],trim);
                    this.line([[42,-7],[53,-6]],this.warm,2);
                }
            } else if (wave === 8) {
                for (let i = 0; i < 3; i++) {
                    c.rotate(TAU/3);
                    c.beginPath(); c.arc(0,0,54,-.9,.9);
                    c.lineWidth=10; c.strokeStyle=shadow; c.stroke();
                    c.beginPath(); c.arc(0,0,55,-.85,.85);
                    c.lineWidth=3; c.strokeStyle=trim; c.stroke();
                    this.plate([[31,-18],[51,-12],[63,0],[51,12],[31,18]],face,this.warm,1.8);
                    this.polygon(52,0,8,6,0,this.gold,shadow,1.8);
                    this.circle(52,0,3,trim,3);
                }
            } else {
                for (let i = 0; i < 4; i++) {
                    c.rotate(TAU/4);
                    this.plate([[-34,-26],[-32,-47],[-19,-56],[19,-56],[32,-47],[34,-26]],face,trim,2);
                    this.plate([[-26,-29],[-22,-47],[20,-47],[26,-29]],metal,shadow,2);
                    for (const x of [-12,0,12]) this.line([[x,-50],[x,-37]],this.warm,5);
                    this.plate([[27,-34],[35,-49],[49,-35],[34,-27]],shadow,this.gold,1.5);
                }
            }
            c.restore();
        }
        // Static backdrop baked into an offscreen canvas when DOM is available.
        backdrop(g) {
            const sector = g.config.sector, key = `${sector}:${this.light}:${this.scale}`;
            const doc = globalThis.document;
            if (doc?.createElement) {
                if (this.cacheKey !== key) {
                    const layer = this.cache || doc.createElement('canvas');
                    layer.width = Math.round(720 * this.scale);
                    layer.height = Math.round(720 * this.scale);
                    const real = this.ctx;
                    this.ctx = layer.getContext('2d');
                    this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
                    this.paintBackdrop(sector);
                    this.ctx = real;
                    this.cache = layer;
                    this.cacheKey = key;
                }
                this.ctx.drawImage(this.cache, 0, 0, 720, 720);
            } else this.paintBackdrop(sector);
        }
        paintBackdrop(sector) {
            const c = this.ctx;
            c.fillStyle = this.light ? '#eef5fb' : '#050a16';
            c.fillRect(0, 0, 720, 720);

            // Multi-pocket volumetric industrial glow (kept below bloom threshold for smooth silk floor)
            const grad = c.createRadialGradient(360, 320, 20, 360, 360, 520);
            grad.addColorStop(0, this.light ? '#dce8f4' : ['#10203a', '#1b1336', '#1c1230'][sector]);
            grad.addColorStop(1, this.light ? '#f4f8fc' : '#050a16');
            c.fillStyle = grad;
            c.fillRect(0, 0, 720, 720);

            if (!this.light) {
                c.save();
                c.globalCompositeOperation = 'lighter';
                const [rgbA, rgbB] = [
                    ['32,126,184', '110,64,192'],
                    ['122,64,204', '192,62,156'],
                    ['158,52,108', '58,128,196']
                ][sector];
                radialGlow(c, 220, 230, 310, `rgba(${rgbA}, 0.16)`, `rgba(${rgbA}, 0.05)`);
                radialGlow(c, 520, 500, 290, `rgba(${rgbB}, 0.15)`, `rgba(${rgbB}, 0.04)`);
                c.restore();
            }

            // Crisp tactical floor grid with micro-junction nodes
            c.strokeStyle = this.light ? '#d0dfe9' : '#132236';
            c.lineWidth = 1;
            c.beginPath();
            for (let n = 36; n < 720; n += 36) {
                c.moveTo(n, 18); c.lineTo(n, 702);
                c.moveTo(18, n); c.lineTo(702, n);
            }
            c.stroke();

            c.fillStyle = this.light ? 'rgba(0,127,157,0.18)' : 'rgba(92,234,255,0.18)';
            for (let x = 72; x < 700; x += 72) {
                for (let y = 72; y < 700; y += 72) c.fillRect(x - 1, y - 1, 2, 2);
            }

            this.deck(sector);
            c.globalAlpha = .2;
            for (const trace of TRACES[sector]) this.line(trace.points, sector === 1 ? this.violet : this.cyan, 2);
            if (sector === 1) for (const r of [155, 225, 285]) this.polygon(360, 360, r, 6, Math.PI / 6, this.violet, null, 1);
            if (sector === 2) for (const r of [100, 190, 280]) this.polygon(360, 360, r, 8, Math.PI / 8, this.cyan, null, 1);
            c.globalAlpha = 1;

            c.strokeStyle = this.light ? '#8fb0c7' : '#2d4d68';
            c.lineWidth = 2.5;
            c.strokeRect(13, 13, 694, 694);

        }
        // Live layer: energy pulses running the circuit traces + breathing corner brackets.
        ambience(g) {
            const c = this.ctx, sector = g.config.sector, t = this.reduced ? 0 : this.time;
            const color = sector === 1 ? this.violet : this.cyan;
            c.save();
            c.globalCompositeOperation = this.light ? 'source-over' : 'lighter';
            TRACES[sector].forEach((trace, i) => {
                for (const offset of [0, .5]) {
                    const head = t * 72 + i * 97 + offset * trace.total;
                    c.globalAlpha = .3;
                    this.line([along(trace, head), along(trace, head + Math.min(22, trace.total - head % trace.total - .01))], color, 2);
                }
            });
            c.restore();
            const breathe = .58 + Math.sin(t * 2.2) * .28;
            c.globalAlpha = breathe;
            for (const [x, y, sx, sy] of [[13, 13, 1, 1], [707, 13, -1, 1], [13, 707, 1, -1], [707, 707, -1, -1]]) {
                this.glowLine([[x, y + sy * 46], [x, y], [x + sx * 46, y]], this.cyan, 3.5);
            }
            c.globalAlpha = 1;
        }
        drawLights(g) {
            if (this.light) return;
            const c = this.ctx;
            c.save();
            c.globalCompositeOperation = 'lighter';
            // Continuous mech underglow (shifts to intense violet during phase dash)
            const p = g.player;
            radialGlow(c, p.x, p.y, p.dashTime > 0 ? 118 : 82,
                p.dashTime > 0 ? 'rgba(182,140,255,0.34)' : 'rgba(92,234,255,0.22)',
                'rgba(128,112,255,0.06)');
            // Continuous golden energy pillar illumination
            for (const pil of g.pillars) {
                radialGlow(c, pil.x, pil.y, 76, 'rgba(255,212,108,0.24)', 'rgba(255,176,72,0.06)');
            }
            // Continuous boss reactor aura
            if (g.boss && !g.boss.dead) {
                radialGlow(c, g.boss.x, g.boss.y, 165,
                    g.boss.overload ? 'rgba(255,96,118,0.34)' : 'rgba(182,126,255,0.24)',
                    'rgba(255,132,102,0.06)');
            }
            // Transient combat point lights (arcs, explosions, kills, dashes, shields)
            for (const l of this.lights) {
                const t = Math.max(0, l.life / l.max);
                radialGlow(c, l.x, l.y, l.radius * (1.22 - 0.22 * t), `rgba(${l.rgb}, ${(l.alpha * t * t).toFixed(3)})`);
            }
            c.restore();
        }
        enemy(e, angle) {
            const c = this.ctx, flash = !this.reduced && this.flashes.has(e.id), t = this.reduced ? 0 : this.time;
            const first = this.born.get(e.id) ?? (this.born.set(e.id, this.time), this.time);
            const pop = this.reduced ? 1 : outBack((this.time - first) / .28);
            const warm = flash ? '#ffffff' : this.warm;
            let body;
            if (flash) {
                body = '#ffffff';
            } else {
                const eg = c.createRadialGradient(-e.r * 0.28, -e.r * 0.28, 1, 0, 0, e.r * 1.1);
                if (this.light) { eg.addColorStop(0, '#fff2f2'); eg.addColorStop(1, '#f0c8c8'); }
                else { eg.addColorStop(0, '#4c2038'); eg.addColorStop(0.6, '#261224'); eg.addColorStop(1, '#120814'); }
                body = eg;
            }
            c.save(); c.translate(e.x, e.y); c.scale(pop, pop);
            if (e.kind === 'swarm') {
                c.save(); c.rotate(angle);
                this.plate([[-12,-12],[15,0],[-12,12],[-6,0]],body,warm,2);
                this.plate([[-10,-11],[14,0],[-4,-3]], '#e66972');
                this.plate([[-4,-4],[6,0],[-4,4]],this.gold,'#fff3d6');
                c.restore();
                c.globalAlpha = .65 + Math.sin(t * 20 + e.id) * .3;
                this.line([[Math.cos(angle + Math.PI) * e.r, Math.sin(angle + Math.PI) * e.r], [Math.cos(angle + Math.PI) * (e.r + 7), Math.sin(angle + Math.PI) * (e.r + 7)]], this.gold, 2.2);
                c.globalAlpha = 1;
            } else if (e.kind === 'charger') {
                const hot = e.windup > 0;
                this.polygon(0, 0, e.r, 4, angle, hot ? '#ff4d6a' : warm, body);
                for (const side of [-.5, .5]) {
                    const a = angle + side;
                    this.line([[Math.cos(a) * e.r * .8, Math.sin(a) * e.r * .8], [Math.cos(angle) * (e.r + 9), Math.sin(angle) * (e.r + 9)]], hot ? '#ffffff' : warm, 2);
                }
                c.fillStyle = hot ? '#ffffff' : this.gold; c.fillRect(-3, -3, 6, 6);
            } else if (e.kind === 'shooter') {
                this.polygon(0, 0, e.r, 4, Math.PI / 4, warm, body);
                c.rotate(t * 1.6); c.setLineDash([5, 5]); this.circle(0, 0, e.r + 5, warm + 'aa', 1.5); c.setLineDash([]); c.rotate(-t * 1.6);
                this.line([[0, 0], [Math.cos(angle) * (e.r + 8), Math.sin(angle) * (e.r + 8)]], warm, 4);
                this.circle(0, 0, 5, flash ? '#ffffff' : this.gold, 3);
            } else if (e.kind === 'guard') {
                this.polygon(0, 0, e.r, 6, angle, warm, body);
                this.polygon(0, 0, e.r - 8, 6, angle, this.gold);
                c.rotate(t * .9);
                for (let i = 0; i < 3; i++) {
                    c.rotate(TAU / 3);
                    c.beginPath(); c.arc(0, 0, e.r + 7, -.5, .5);
                    c.strokeStyle = this.gold; c.lineWidth = 3; c.stroke();
                }
            } else if (e.kind === 'splitter') {
                this.polygon(0, 0, e.r, 5, angle, warm, body);
                c.rotate(t * 2.4);
                for (const s of [-1, 1]) this.polygon(s * 5, 0, e.r * .38, 3, s > 0 ? 0 : Math.PI, '#ff7ad1');
            } else {
                c.rotate(t * 7); this.polygon(0, 0, e.r, 3, 0, warm, body);
            }
            c.restore();
            if (e.hp < e.maxHp) {
                c.fillStyle = this.warm + '40'; c.fillRect(e.x - e.r, e.y - e.r - 9, 2 * e.r, 3);
                c.fillStyle = this.warm; c.fillRect(e.x - e.r, e.y - e.r - 9, 2 * e.r * e.hp / e.maxHp, 3);
            }
        }
        draw(g, theme = 'dark') {
            const c = this.ctx;
            this.light = theme === 'light';
            this.cyan = this.light ? '#007f9d' : '#5ceaff';
            this.violet = this.light ? '#773dcc' : '#b68cff';
            this.warm = this.light ? '#c24637' : '#ff8466';
            this.gold = this.light ? '#9b6608' : '#ffd46c';

            c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
            c.save();
            c.beginPath(); c.rect(0, 0, 720, 720); c.clip();
            if (this.shake && !this.reduced) c.translate(Math.sin(this.time * 83) * this.shake, Math.cos(this.time * 71) * this.shake);
            this.fx?.apply(c);

            if (g.state === 'running' && this.waveShown !== g.wave) {
                this.waveShown = g.wave;
                this.fx?.banner(`WAVE ${String(g.wave).padStart(2, '0')}`, g.config.boss || ['能源工廠', '磁暴反應爐', '封鎖核心'][g.config.sector], { color: g.config.boss ? this.warm : this.cyan });
            }

            this.backdrop(g);
            this.ambience(g);
            this.drawLights(g);

            for (const t of g.trails) if (g.stats.trail) {
                c.globalAlpha = t.life / 1.2 * .26;
                this.circle(t.x, t.y, 19, this.violet, 6);
            }
            c.globalAlpha = 1;

            // High-Voltage Branching Lightning Arcs with junction spark flares
            for (const arc of this.arcs) {
                c.save();
                if (!this.light) c.globalCompositeOperation = 'lighter';
                c.globalAlpha = Math.min(.92, arc.life / .095);
                for (let i = 1; i < arc.points.length; i++) {
                    const a = arc.points[i - 1], b = arc.points[i], pts = [[a.x, a.y]];
                    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
                    for (let j = 1; j < 7; j++) {
                        const off = this.reduced ? 2 : Math.sin(j * 4.73 + this.time * 34) * Math.min(10, len * .065);
                        pts.push([a.x + (b.x - a.x) * j / 7 - (b.y - a.y) / len * off, a.y + (b.y - a.y) * j / 7 + (b.x - a.x) / len * off]);
                    }
                    pts.push([b.x, b.y]);
                    const col = i === 1 ? this.cyan : this.violet;
                    this.line(pts, col + '46', 9);
                    this.line(pts, col, 3.4);
                    this.line(pts, '#ffffff', 1.4);
                    // Bright junction discharge flare at target hit
                    c.fillStyle = '#ffffff';
                    c.beginPath(); c.arc(b.x, b.y, 4.2, 0, TAU); c.fill();
                }
                c.restore();
            }
            c.globalAlpha = 1;

            // High-energy enemy laser beams with outer corona + hot spine
            for (const b of g.beams) {
                this.beamWarning(b);
                const end = [b.x + Math.cos(b.angle) * b.length, b.y + Math.sin(b.angle) * b.length];
                c.setLineDash(b.warning > 0 ? [12, 9] : []);
                c.globalAlpha = b.warning > 0 ? .72 : 1;
                if (b.warning <= 0) this.line([[b.x, b.y], end], this.warm + '44', b.width * 2.2);
                this.line([[b.x, b.y], end], this.warm, b.warning > 0 ? 3 : b.width);
                c.setLineDash([]);
                if (b.warning <= 0) this.line([[b.x, b.y], end], this.light ? '#ffebd0' : '#ffffff', 3);
                c.globalAlpha = 1;
            }

            // Enemy warp-in portals
            for (const w of g.warnings) {
                const k = Math.max(0, Math.min(1, w.time / .7)), spin = this.reduced ? 0 : this.time * 5;
                c.save(); c.translate(w.x, w.y);
                if (!this.light) { c.save(); c.globalCompositeOperation = 'lighter'; radialGlow(c, 0, 0, 32 + k * 14, 'rgba(255,132,102,0.28)'); c.restore(); }
                c.setLineDash([6, 6]); c.rotate(spin); this.circle(0, 0, 14 + k * 22, this.warm, 2); c.setLineDash([]);
                for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); this.line([[20 + k * 16, 0], [27 + k * 16, 0]], this.warm, 2); }
                c.restore();
                this.polygon(w.x, w.y, 10, 3, -Math.PI / 2, this.warm);
                c.fillStyle = this.warm; c.textAlign = 'center'; c.font = 'bold 12px monospace'; c.fillText('!', w.x, w.y + 5);
            }

            // Radiant Golden Energy Pillars
            for (const p of g.pillars) {
                const pFill = c.createRadialGradient(p.x, p.y, 2, p.x, p.y, 24);
                if (this.light) { pFill.addColorStop(0, '#fff9e6'); pFill.addColorStop(1, '#f2d9a0'); }
                else { pFill.addColorStop(0, '#5a4318'); pFill.addColorStop(1, '#20180e'); }
                this.polygon(p.x, p.y, 23, 6, Math.PI / 6, this.gold, pFill, 2.2);
                if (p.hp < p.maxHp) {
                    c.beginPath(); c.arc(p.x,p.y,28,-Math.PI/2,-Math.PI/2 + TAU * p.hp/p.maxHp);
                    c.strokeStyle = this.gold; c.lineWidth = 3; c.stroke();
                }
                this.polygon(p.x, p.y, 12, 6, Math.PI / 6 + (this.reduced ? 0 : this.time * .9), this.gold, null, 1.8);
                c.fillStyle = this.light ? this.gold : '#fff5cf'; c.fillRect(p.x - 2, p.y - 8, 4, 16);
            }

            // Enemies & Bosses
            for (const e of g.enemies) {
                if (e.windup > 0) {
                    c.setLineDash([10, 8]);
                    const length = e.kind === 'boss' ? 245 : 211;
                    const tip = [e.x + e.dx * length, e.y + e.dy * length];
                    this.line([[e.x,e.y], tip], this.warm, 3);
                    const nx = e.r * e.dy, ny = -e.r * e.dx;
                    for (const sign of [-1, 1]) {
                        this.line([[e.x + sign*nx, e.y + sign*ny],[tip[0] + sign*nx, tip[1] + sign*ny]], this.warm, 1.7);
                    }
                    c.setLineDash([]);
                    this.line([[e.x,e.y], tip], this.warm+'25', 2*e.r);
                    const pct = 1 - e.windup/(e.kind === 'boss' ? 1 : .8);
                    this.line([[e.x,e.y], [e.x+e.dx*length*pct,e.y+e.dy*length*pct]], this.warm, 4);
                }
                if (e.kind === 'boss') {
                    c.save(); c.translate(e.x, e.y); c.rotate(this.reduced ? 0 : this.time * (g.wave === 4 ? .6 : .14));
                    const flash = this.flashes.has(e.id) && !this.reduced;
                    this.bossShell(g.wave, e.overload);
                    const bFill = (() => {
                        const bg = c.createRadialGradient(0, 0, 6, 0, 0, 48);
                        if (this.light) { bg.addColorStop(0, '#f5ecfa'); bg.addColorStop(1, '#cbbad8'); }
                        else { bg.addColorStop(0, '#3a2a5c'); bg.addColorStop(0.65, '#1d1736'); bg.addColorStop(1, '#100c20'); }
                        return bg;
                    })();
                    this.polygon(0, 0, 44, 8, Math.PI / 8, e.overload ? this.warm : this.violet, bFill, 2);
                    if (flash) {
                        c.beginPath(); c.arc(0,0,36,0,TAU);
                        c.strokeStyle = '#ffe8bb'; c.lineWidth = 3; c.stroke();
                    }
                    this.polygon(0, 0, 30, 6, 0, this.gold);
                    const coreR = 16 + (this.reduced ? 0 : Math.sin(this.time * 6) * 2);
                    const coreFill = c.createRadialGradient(0, 0, 2, 0, 0, coreR);
                    coreFill.addColorStop(0, '#ffffff');
                    coreFill.addColorStop(0.55, e.overload ? this.warm : this.gold);
                    coreFill.addColorStop(1, '#36141a');
                    c.beginPath(); c.arc(0, 0, coreR, 0, TAU); c.fillStyle = coreFill; c.fill();
                    this.circle(0, 0, coreR, e.overload ? this.warm : this.gold, 4);
                    c.restore();
                    if (e.hp / e.maxHp < .65) this.line([[e.x - 28, e.y - 20], [e.x - 12, e.y], [e.x - 25, e.y + 14]], this.warm, 3);
                } else this.enemy(e, Math.atan2(g.player.y - e.y, g.player.x - e.x));
            }

            // Glowing Plasma Bullets
            for (const b of g.bullets) {
                if (!this.light) {
                    c.save(); c.globalCompositeOperation = 'lighter';
                    radialGlow(c, b.x, b.y, b.r * 3.4, 'rgba(255,132,102,0.45)');
                    c.restore();
                }
                if (!this.reduced) this.line([[b.x - b.vx * .085, b.y - b.vy * .085],[b.x,b.y]], this.warm + '88', 4);
                this.circle(b.x, b.y, b.r + 3, this.light ? '#fff6ea' : '#260d1d', 3.2);
                c.fillStyle = this.warm; c.beginPath(); c.arc(b.x, b.y, b.r + 1, 0, TAU); c.fill();
                c.fillStyle = '#ffffff'; c.fillRect(b.x - 2, b.y - 2, 4, 4);
            }

            // Phase-dash afterimage ghosts
            for (const t of this.ghosts) this.mech(t.x, t.y, t.angle, t.life / .28 * .36);

            // Player Mech + Energy Shield Dome + Aim Laser
            const p = g.player;
            if (g.state === 'running') this.target(g);
            if (p.shield) {
                const sr = 31;
                const dome = c.createRadialGradient(p.x, p.y, sr * 0.4, p.x, p.y, sr);
                dome.addColorStop(0, 'rgba(92,234,255,0)');
                dome.addColorStop(0.75, this.light ? 'rgba(0,127,157,0.10)' : 'rgba(92,234,255,0.14)');
                dome.addColorStop(1, this.light ? 'rgba(0,127,157,0.34)' : 'rgba(130,248,255,0.44)');
                c.beginPath(); c.arc(p.x, p.y, sr, 0, TAU); c.fillStyle = dome; c.fill();
                this.circle(p.x, p.y, sr, this.cyan + '44', 6);
                this.circle(p.x, p.y, sr, this.cyan, 2);
            }
            if (p.dashTime > 0) this.circle(p.x, p.y, 28, this.violet, 3.2);

            const alpha = p.invulnerable > 0 && !this.reduced ? .55 + Math.sin(this.time * 30) * .2 : 1;
            this.mech(p.x, p.y, Math.atan2(p.aimY, p.aimX), alpha, this.reduced ? 1 : .82 + Math.sin(this.time * 40) * .2);

            for (const e of this.rings) {
                c.globalAlpha = e.life / e.total;
                this.circle(e.x, e.y, e.radius * (1 - e.life / e.total), e.color, 3);
            }
            c.globalAlpha = 1;
            for (const e of this.particles) {
                c.globalAlpha = Math.min(1, e.life * 3);
                c.fillStyle = e.color; c.fillRect(e.x, e.y, e.size, e.size);
            }
            c.globalAlpha = 1;
            this.fx?.draw(c, 720, 720);

            c.restore();

            if (!this.light) globalThis.CashArcadeFX?.crt(c, 720, 720, .045);
            if (this.born.size > 200) for (const id of this.born.keys()) { if (!g.enemies.some(e => e.id === id)) this.born.delete(id); }
        }
    }
    globalThis.NeonArenaRenderer = Renderer;
})();
