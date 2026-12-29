/* Sixfold: deterministic fixed-step rules. No DOM, audio or storage. Origin is the disc centre, y grows downward like the canvas. */
(function (root) {
    'use strict';

    const STEP = 1 / 120;
    const R = 300;              // 萬花筒半徑
    const BODY = 9;             // 光點半徑
    const HIT = 6;              // 光點受傷判定半徑，比看起來小
    const ACCEL = 2800, DECEL = 3400, MAX_V = 250;
    const DRAG_GAIN = 16, DRAG_V = 520;
    const MERGE = 11;           // 離鏡線多近算合體
    const UNMERGE = 20;         // 離開多遠才算再次散開
    const CORE = 28;            // 離中心多近算全員合體（兩面鏡以上）
    const MAX_CHARGE = 12, MIN_CHARGE = 3;
    const BLAST_BASE = 44, BLAST_PER = 8, CORE_SCALE = 1.5;
    const BLAST_SPEED = 900;
    const GRAB = 24;            // 撿光半徑
    const LIGHT_LIFE = 9;
    const WARN = 0.8;           // 雜訊進場前的預告
    const DRIFT_R = 13, SEEK_R = 12, SEEK_V = 46, SEEK_TURN = 2.6;
    const GEM_R = 17, SHARD_R = 8, SHARD_V = 125, SHARD_WAIT = 0.28;                    // 碎晶：爆開後分裂成三片
    const SWEEP_R = 5, SWEEP_WARN = 1.4, SWEEP_LIFE = 7, SWEEP_BANDS = [[42, 138], [182, 292]]; // 掃光：只佔內圈或外圈，中間留一圈安全帶
    const TWIN_R = 11, TWIN_V = 34, TWIN_TURN = 0.22, TWIN_NEAR = 80;                     // 鏡魘：和玩家一樣照著鏡子排列
    const MAX_HP = 3, INVULN = 1.4, BLAST_GUARD = 0.35;
    const SENSE = 120;          // 殘影提示的距離

    const TAU = Math.PI * 2;
    const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
    const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
    const lerp = (a, b, t) => a + (b - a) * t;

    function rng(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /* 鏡面群：m 面鏡產生 2m 個分身。第 0 個是玩家本人，1..m-1 是旋轉，m..2m-1 是鏡射。 */
    function images(mirrors, axis) {
        const list = [];
        for (let i = 0; i < mirrors; i++) {
            const a = TAU * i / mirrors, c = Math.cos(a), s = Math.sin(a);
            list.push({ flip: false, m: [c, -s, s, c] });
        }
        for (let i = 0; i < mirrors; i++) {
            const a = 2 * (axis + Math.PI * i / mirrors), c = Math.cos(a), s = Math.sin(a);
            list.push({ flip: true, m: [c, s, s, -c] });
        }
        return list;
    }
    const apply = (image, x, y) => ({ x: image.m[0] * x + image.m[1] * y, y: image.m[2] * x + image.m[3] * y });
    // 正交矩陣的反矩陣就是轉置
    const unapply = (image, x, y) => ({ x: image.m[0] * x + image.m[2] * y, y: image.m[1] * x + image.m[3] * y });

    /* 點到雜訊中心線的距離。掃光是一條線段，其他都是一個點。 */
    function reach(n, x, y) {
        if (n.kind !== 'sweep') return Math.hypot(n.x - x, n.y - y);
        const c = Math.cos(n.a), s = Math.sin(n.a), t = clamp(x * c + y * s, n.r0, n.r1);
        return Math.hypot(x - c * t, y - s * t);
    }

    class Game {
        constructor(level) {
            this.level = level;
            this.reset();
        }

        reset() {
            const start = { x: 90, y: 120 };
            this.state = 'ready';
            this.random = rng(this.level.seed);
            this.axis = this.level.axis;
            this.images = images(this.level.mirrors, this.axis);
            this.p = { x: start.x, y: start.y, vx: 0, vy: 0 };
            this.move = { x: 0, y: 0 };
            this.target = null;
            this.hp = MAX_HP;
            this.invuln = 0;
            this.charge = 0;
            this.bloom = 0;
            this.score = 0;
            this.time = 0;
            this.merged = 0;         // 0 散開、1 在鏡線上、2 全員在中心
            this.armed = true;       // 離開鏡線後才能再次引爆
            this.lights = [];
            this.noise = [];
            this.blasts = [];
            this.flowers = [];       // 每次引爆留下的花紋，給畫面與結尾圖使用
            this.kills = 0;
            this.hits = 0;
            this.fullCores = 0;
            this.fullBlasts = 0;     // 第三顆星：滿 12 格引爆的次數
            this.nextId = 1;
            this.timers = { light: 0, ring: this.level.ring, drift: this.level.calm, seek: this.level.seek.every[0] };
            for (const kind of ['gem', 'sweep', 'twin']) if (this.level[kind]) this.timers[kind] = this.level[kind].first;
            this.accumulator = 0;
            this.events = [];
        }

        start() { if (this.state === 'ready') { this.state = 'running'; this.emit('start'); } }
        pause() { if (this.state === 'running') { this.state = 'paused'; this.release(); this.emit('pause'); } }
        resume() { if (this.state === 'paused') { this.state = 'running'; this.accumulator = 0; this.emit('resume'); } }
        restart() { this.reset(); this.start(); }

        /* 鍵盤：方向向量，長度超過 1 會縮成 1。 */
        setMove(x, y) {
            x = finite(x); y = finite(y);
            const len = Math.hypot(x, y);
            this.move = len > 1 ? { x: x / len, y: y / len } : { x, y };
        }

        /* 觸控與滑鼠：要去的位置。傳 null 代表放開。 */
        setTarget(x, y) {
            if (x === null || !Number.isFinite(x) || !Number.isFinite(y)) { this.target = null; return; }
            const len = Math.hypot(x, y), limit = R - BODY - 3, k = len > limit ? limit / len : 1;
            this.target = { x: x * k, y: y * k };
        }

        release() { this.move = { x: 0, y: 0 }; this.target = null; }

        update(dt) {
            if (this.state !== 'running' || !Number.isFinite(dt) || dt <= 0) return;
            this.accumulator += Math.min(dt, 0.25);
            while (this.accumulator >= STEP - 1e-9 && this.state === 'running') {
                this.accumulator -= STEP;
                this.step(STEP);
            }
        }

        get heat() { return clamp(this.time / this.level.ramp, 0, 1); }
        get progress() { return clamp(this.bloom / this.level.goal, 0, 1); }
        /* 鏡子從開局到現在轉了多少。花紋存的是「鏡子沒轉時」的位置，畫的時候整張一起轉這個角度。 */
        get turn() { return this.axis - this.level.axis; }
        get safe() { return this.hits === 0; }
        get full() { return this.fullBlasts >= this.level.star; }
        get stars() { return this.state === 'cleared' ? 1 + Number(this.safe) + Number(this.full) : 0; }
        get copies() { return this.images.map(image => apply(image, this.p.x, this.p.y)); }

        /* 離最近一面鏡子的距離。 */
        mirrorDistance(x = this.p.x, y = this.p.y) {
            let best = Infinity;
            for (let i = 0; i < this.level.mirrors; i++) {
                const a = this.axis + Math.PI * i / this.level.mirrors;
                best = Math.min(best, Math.abs(-Math.sin(a) * x + Math.cos(a) * y));
            }
            return best;
        }

        /* 殘影：把威脅到任何分身的雜訊，折回玩家本人身邊的位置。 */
        ghosts() {
            const list = [];
            for (const n of this.noise) {
                if (n.warn > 0 || n.kind === 'twin') continue;     // 鏡魘本來就對稱，本人身邊一定有真的那一隻
                if (n.kind === 'sweep') { this.sweepGhosts(n, list); continue; }
                for (let i = 1; i < this.images.length; i++) {
                    const q = unapply(this.images[i], n.x, n.y), d = Math.hypot(q.x - this.p.x, q.y - this.p.y);
                    if (d < SENSE) list.push({ x: q.x, y: q.y, r: n.r, kind: n.kind, copy: i, id: n.id, near: 1 - d / SENSE });
                }
            }
            return list;
        }

        /* 掃光的殘影是線段：x1 y1 是靠中心的一端，x2 y2 是靠外的一端，x y 是離本人最近的點。 */
        sweepGhosts(n, list) {
            const p = this.p, c = Math.cos(n.a), s = Math.sin(n.a);
            for (let i = 1; i < this.images.length; i++) {
                const u = unapply(this.images[i], c, s), t = clamp(p.x * u.x + p.y * u.y, n.r0, n.r1), x = u.x * t, y = u.y * t, d = Math.hypot(x - p.x, y - p.y);
                if (d < SENSE) list.push({ x, y, r: n.r, kind: n.kind, copy: i, id: n.id, near: 1 - d / SENSE, x1: u.x * n.r0, y1: u.y * n.r0, x2: u.x * n.r1, y2: u.y * n.r1 });
            }
        }

        step(dt) {
            this.time += dt;
            if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
            if (this.level.spin) this.turnMirrors(dt);
            this.movePlayer(dt);
            this.spawn(dt);
            this.moveNoise(dt);
            this.collect(dt);
            this.checkMerge();
            this.growBlasts(dt);
            this.checkHits();
            if (this.state === 'running' && this.bloom >= this.level.goal) {
                this.state = 'cleared';
                this.release();
                this.emit('cleared', { time: this.time, score: this.score, stars: this.stars, safe: this.safe, full: this.full });
            }
        }

        /* 會轉的鏡子：分身、花環、鏡魘都跟著鏡子走。 */
        turnMirrors(dt) {
            this.axis += this.level.spin * dt;
            this.images = images(this.level.mirrors, this.axis);
            for (const light of this.lights) if (light.ring) Object.assign(light, this.mirrored(light));
        }

        /* 以鏡子為準的極座標（pr、pa）換成圓盤上的位置。 */
        mirrored({ pr, pa, image }) {
            const a = this.axis + pa;
            return apply(this.images[image], Math.cos(a) * pr, Math.sin(a) * pr);
        }

        movePlayer(dt) {
            const p = this.p;
            let wantX, wantY, rate;
            if (this.target) {
                wantX = (this.target.x - p.x) * DRAG_GAIN; wantY = (this.target.y - p.y) * DRAG_GAIN;
                const len = Math.hypot(wantX, wantY);
                if (len > DRAG_V) { wantX *= DRAG_V / len; wantY *= DRAG_V / len; }
                rate = Infinity;
            } else {
                wantX = this.move.x * MAX_V; wantY = this.move.y * MAX_V;
                rate = wantX || wantY ? ACCEL : DECEL;
            }
            const dx = wantX - p.vx, dy = wantY - p.vy, gap = Math.hypot(dx, dy), k = gap > rate * dt ? rate * dt / gap : 1;
            p.vx += dx * k; p.vy += dy * k;
            p.x += p.vx * dt; p.y += p.vy * dt;
            const len = Math.hypot(p.x, p.y), limit = R - BODY - 3;
            if (len > limit) {
                const nx = p.x / len, ny = p.y / len, out = p.vx * nx + p.vy * ny;
                p.x = nx * limit; p.y = ny * limit;
                if (out > 0) { p.vx -= out * nx; p.vy -= out * ny; }
            }
        }

        spawn(dt) {
            const t = this.timers, level = this.level, heat = this.heat;
            if ((t.light -= dt) <= 0) {
                t.light = level.light.every;
                if (this.lights.length < level.light.max) this.addLight();
            }
            if ((t.ring -= dt) <= 0) { t.ring = level.ring; this.addRing(); }
            if ((t.drift -= dt) <= 0) {
                t.drift = lerp(level.drift.every[0], level.drift.every[1], heat) * lerp(0.8, 1.2, this.random());
                this.addDrift(lerp(level.drift.speed[0], level.drift.speed[1], heat));
            }
            if ((t.seek -= dt) <= 0) {
                t.seek = lerp(level.seek.every[0], level.seek.every[1], heat);
                if (this.noise.filter(n => n.kind === 'seek').length < level.seek.cap) this.addSeek();
            }
            for (const kind of ['gem', 'sweep', 'twin']) {
                const rule = level[kind];
                if (!rule || (t[kind] -= dt) > 0) continue;
                t[kind] = lerp(rule.every[0], rule.every[1], heat);
                const count = this.noise.filter(n => n.kind === kind).length / (kind === 'twin' ? this.images.length : 1);
                if (count >= rule.cap) continue;
                if (kind === 'gem') this.addGem(lerp(rule.speed[0], rule.speed[1], heat));
                else if (kind === 'sweep') this.addSweep(lerp(rule.speed[0], rule.speed[1], heat));
                else this.addTwin();
            }
        }

        addLight() {
            const copies = this.copies;
            for (let tries = 0; tries < 12; tries++) {
                const a = this.random() * TAU, r = lerp(50, R - 34, Math.sqrt(this.random())), x = Math.cos(a) * r, y = Math.sin(a) * r;
                if (copies.some(c => Math.hypot(c.x - x, c.y - y) < 60)) continue;
                if (this.mirrorDistance(x, y) < 34) continue;   // 不放在鏡線上，免得撿光時誤爆
                this.lights.push({ id: this.nextId++, x, y, life: LIGHT_LIFE, ring: 0 });
                return;
            }
        }

        /* 花環：一組對稱的光，站對位置就能一次全撿。 */
        addRing() {
            const half = Math.PI / this.level.mirrors / 2, a = this.axis + half + (this.random() - 0.5) * half * 0.6, r = lerp(110, R - 50, this.random()), id = this.nextId++;
            for (const image of this.images) {
                const q = apply(image, Math.cos(a) * r, Math.sin(a) * r);
                this.lights.push({ id: this.nextId++, x: q.x, y: q.y, life: LIGHT_LIFE, ring: id, pr: r, pa: a - this.axis, image: this.images.indexOf(image) });
            }
            this.emit('ring', { r });
        }

        addDrift(speed) {
            const a = this.random() * TAU, x = Math.cos(a) * (R + 6), y = Math.sin(a) * (R + 6);
            const b = this.random() * TAU, d = this.random() * 130, tx = Math.cos(b) * d - x, ty = Math.sin(b) * d - y, len = Math.hypot(tx, ty);
            this.noise.push({ id: this.nextId++, kind: 'drift', x, y, vx: tx / len * speed, vy: ty / len * speed, r: DRIFT_R, warn: WARN });
            this.emit('warn', { x, y, kind: 'drift' });
        }

        addSeek() {
            const a = this.random() * TAU, x = Math.cos(a) * (R - 8), y = Math.sin(a) * (R - 8);
            this.noise.push({ id: this.nextId++, kind: 'seek', x, y, vx: 0, vy: 0, r: SEEK_R, warn: WARN });
            this.emit('warn', { x, y, kind: 'seek' });
        }

        /* 碎晶：慢慢飄過圓盤，被引爆時分裂成三片。 */
        addGem(speed) {
            const a = this.random() * TAU, x = Math.cos(a) * (R + 6), y = Math.sin(a) * (R + 6);
            const b = this.random() * TAU, d = 40 + this.random() * 110, tx = Math.cos(b) * d - x, ty = Math.sin(b) * d - y, len = Math.hypot(tx, ty);
            this.noise.push({ id: this.nextId++, kind: 'gem', x, y, vx: tx / len * speed, vy: ty / len * speed, r: GEM_R, warn: WARN });
            this.emit('warn', { x, y, kind: 'gem' });
        }

        splitGem(n, blast) {
            const out = Math.atan2(n.y - blast.y, n.x - blast.x), shards = [];
            for (let i = 0; i < 3; i++) {
                const a = out + TAU * i / 3, c = Math.cos(a), s = Math.sin(a);
                shards.push({ id: this.nextId++, kind: 'shard', x: n.x + c * 10, y: n.y + s * 10, vx: c * SHARD_V, vy: s * SHARD_V, r: SHARD_R, warn: SHARD_WAIT });
            }
            this.emit('split', { x: n.x, y: n.y, angle: out });
            return shards;
        }

        /* 掃光：從中心往外的一段光，像時鐘指針一樣轉。只佔內圈或外圈，換到另一圈就安全。 */
        addSweep(speed) {
            const a = this.random() * TAU, band = SWEEP_BANDS[this.random() < 0.5 ? 0 : 1], w = this.random() < 0.5 ? speed : -speed, mid = (band[0] + band[1]) / 2;
            this.noise.push({ id: this.nextId++, kind: 'sweep', a, w, r0: band[0], r1: band[1], x: Math.cos(a) * mid, y: Math.sin(a) * mid, vx: 0, vy: 0, r: SWEEP_R, warn: SWEEP_WARN, life: SWEEP_LIFE });
            this.emit('warn', { x: Math.cos(a) * mid, y: Math.sin(a) * mid, kind: 'sweep' });
        }

        /* 鏡魘：一次出現一整組，永遠照著鏡子對稱。打中一隻，整組一起碎。 */
        addTwin() {
            const group = this.nextId++, pa = this.random() * TAU, turn = this.random() < 0.5 ? TWIN_TURN : -TWIN_TURN;
            for (let image = 0; image < this.images.length; image++) {
                const base = { pr: R + 6, pa, image }, q = this.mirrored(base);
                this.noise.push({ id: this.nextId++, kind: 'twin', group, ...base, turn, leaving: false, x: q.x, y: q.y, vx: 0, vy: 0, r: TWIN_R, warn: WARN });
                this.emit('warn', { x: q.x, y: q.y, kind: 'twin' });
            }
        }

        moveSpecial(n, dt) {
            let q;
            if (n.kind === 'sweep') {
                const mid = (n.r0 + n.r1) / 2;
                n.life -= dt; n.a += n.w * dt;
                q = { x: Math.cos(n.a) * mid, y: Math.sin(n.a) * mid };
            } else {
                if (n.pr <= TWIN_NEAR) n.leaving = true;
                n.pr += (n.leaving ? TWIN_V : -TWIN_V) * dt; n.pa += n.turn * dt;
                q = this.mirrored(n);
            }
            n.vx = (q.x - n.x) / dt; n.vy = (q.y - n.y) / dt; n.x = q.x; n.y = q.y;
        }

        moveNoise(dt) {
            const copies = this.copies;
            for (const n of this.noise) {
                if (n.warn > 0) { n.warn -= dt; if (n.kind === 'twin') Object.assign(n, this.mirrored(n)); continue; }
                if (n.kind === 'sweep' || n.kind === 'twin') { this.moveSpecial(n, dt); continue; }
                if (n.kind === 'seek') {
                    let best = copies[0], gap = Infinity;
                    for (const c of copies) { const d = Math.hypot(c.x - n.x, c.y - n.y); if (d < gap - 1e-6) { gap = d; best = c; } }
                    const wx = (best.x - n.x) / (gap || 1) * SEEK_V, wy = (best.y - n.y) / (gap || 1) * SEEK_V, k = Math.min(1, SEEK_TURN * dt);
                    n.vx += (wx - n.vx) * k; n.vy += (wy - n.vy) * k;
                }
                n.x += n.vx * dt; n.y += n.vy * dt;
            }
            this.noise = this.noise.filter(n => n.warn > 0 || (n.life === undefined ? Math.hypot(n.x, n.y) < R + 30 : n.life > 0));
        }

        collect(dt) {
            const copies = this.copies;
            this.lights = this.lights.filter(light => {
                light.life -= dt;
                if (light.life <= 0) return false;
                if (this.charge >= MAX_CHARGE) return true;       // 滿格就留在原地，提醒玩家該引爆了
                const by = copies.findIndex(c => Math.hypot(c.x - light.x, c.y - light.y) < GRAB);
                if (by < 0) return true;
                this.charge++;
                this.score += 10;
                this.emit('grab', { x: light.x, y: light.y, copy: by, charge: this.charge, ring: light.ring });
                if (this.charge === MAX_CHARGE) this.emit('full', { x: this.p.x, y: this.p.y });
                return false;
            });
        }

        checkMerge() {
            const p = this.p, d = this.mirrorDistance(), core = this.level.mirrors > 1 && Math.hypot(p.x, p.y) < CORE;
            const before = this.merged;
            this.merged = core ? 2 : d < MERGE ? 1 : 0;
            if (d > UNMERGE) this.armed = true;
            if (this.merged > before) this.emit('merge', { x: p.x, y: p.y, level: this.merged });
            if (!this.merged || !this.armed || this.charge < MIN_CHARGE) return;
            if (this.merged === 1 && this.headingToCore()) return;
            this.detonate();
        }

        /* 沿著鏡線朝中心前進時保留能量，到中心才一起引爆。 */
        headingToCore() {
            if (this.level.mirrors < 2) return false;
            const p = this.p, len = Math.hypot(p.x, p.y), speed = Math.hypot(p.vx, p.vy);
            return speed > 90 && len > 0 && -(p.vx * p.x + p.vy * p.y) / (len * speed) > 0.94;
        }

        detonate() {
            const core = this.merged === 2, c = this.charge, radius = (BLAST_BASE + BLAST_PER * c) * (core ? CORE_SCALE : 1);
            const at = core ? [{ x: 0, y: 0 }] : this.mergePoints();
            const burst = { id: this.nextId++, core, charge: c, kills: 0 };
            for (const q of at) this.blasts.push({ x: q.x, y: q.y, r: 0, max: radius, burst, hit: new Set() });
            // 花紋跟著鏡子走：轉回鏡子原本的角度再存，整朵花才會一直對稱
            const cos = Math.cos(this.turn), sin = Math.sin(this.turn), still = !this.level.spin;
            this.flowers.push({ points: still ? at : at.map(q => ({ x: q.x * cos + q.y * sin, y: q.y * cos - q.x * sin })), core, charge: c, radius, time: this.time });
            this.bloom += c;
            this.score += c * c * 5 * (core ? 2 : 1);      // 平方：存越滿越划算
            if (core && c === MAX_CHARGE) this.fullCores++;
            if (c === MAX_CHARGE) this.fullBlasts++;
            if (c === MAX_CHARGE && this.hp < MAX_HP) { this.hp++; this.emit('heal', { hp: this.hp }); }
            this.charge = 0;
            this.armed = false;
            this.invuln = Math.max(this.invuln, BLAST_GUARD);
            this.emit('blast', { points: at, radius, core, charge: c, burst: burst.id });
        }

        /* 合體的位置：先貼到最近的鏡線上，再對稱展開，所以一定剛好有「鏡數」個點。 */
        mergePoints() {
            const p = this.p, n = this.level.mirrors;
            let on = null, gap = Infinity;
            for (let i = 0; i < n; i++) {
                const a = this.axis + Math.PI * i / n, c = Math.cos(a), s = Math.sin(a), t = p.x * c + p.y * s, d = Math.hypot(p.x - c * t, p.y - s * t);
                if (d < gap) { gap = d; on = { x: c * t, y: s * t }; }
            }
            return this.images.slice(0, n).map(image => apply(image, on.x, on.y));
        }

        growBlasts(dt) {
            for (const b of this.blasts) {
                b.r = Math.min(b.max, b.r + BLAST_SPEED * dt);
                const struck = this.noise.filter(n => n.warn <= 0 && reach(n, b.x, b.y) <= b.r + n.r);
                if (!struck.length) continue;
                const groups = new Set(struck.map(n => n.group).filter(Boolean)), born = [];
                this.noise = this.noise.filter(n => {
                    if (!struck.includes(n) && !groups.has(n.group)) return true;
                    b.burst.kills++;
                    this.kills++;
                    this.bloom++;
                    const gain = 50 * b.burst.kills * (b.burst.core ? 2 : 1);
                    this.score += gain;
                    this.lights.push({ id: this.nextId++, x: n.x, y: n.y, life: LIGHT_LIFE, ring: 0 });
                    this.emit('kill', { x: n.x, y: n.y, kind: n.kind, chain: b.burst.kills, gain });
                    if (n.kind === 'gem') born.push(...this.splitGem(n, b));
                    return false;
                });
                this.noise.push(...born);
            }
            this.blasts = this.blasts.filter(b => b.r < b.max);
        }

        checkHits() {
            if (this.invuln > 0 || this.state !== 'running') return;
            const copies = this.copies;
            for (const n of this.noise) {
                if (n.warn > 0) continue;
                const by = copies.findIndex(c => reach(n, c.x, c.y) < n.r + HIT);
                if (by < 0) continue;
                this.hp--;
                this.hits++;
                this.charge = Math.floor(this.charge / 2);
                this.invuln = INVULN;
                this.noise = this.noise.filter(o => o !== n && (!n.group || o.group !== n.group));
                this.emit('hurt', { x: copies[by].x, y: copies[by].y, copy: by, kind: n.kind, hp: this.hp });
                if (this.hp <= 0) {
                    this.state = 'lost';
                    this.release();
                    this.emit('lost', { copy: by, x: copies[by].x, y: copies[by].y });
                }
                return;
            }
        }

        emit(type, data = {}) { this.events.push({ type, ...data }); if (this.events.length > 256) this.events.shift(); }
        drain() { const list = this.events; this.events = []; return list; }
    }

    const api = Object.freeze({ Game, images, apply, unapply, reach, STEP, R, BODY, HIT, MAX_V, MERGE, UNMERGE, CORE, MAX_CHARGE, MIN_CHARGE, BLAST_BASE, BLAST_PER, CORE_SCALE, GRAB, LIGHT_LIFE, WARN, SWEEP_WARN, SHARD_WAIT, MAX_HP, INVULN, SENSE, BLAST_SPEED });
    root.SixfoldEngine = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
