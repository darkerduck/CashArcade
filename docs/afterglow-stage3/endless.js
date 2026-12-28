/* Afterglow endless tower「不夜城」. Extends the frozen engine without modifying it. Deterministic for a given seed. */
(function (root) {
    'use strict';

    const E = root.AfterglowEngine || require('./engine.js');
    const { CHUNKS, CHUNK_H, buildLevel } = root.AfterglowLevels || require('./levels.js');
    const { Game, R } = E;

    const UNITS_PER_METRE = 10;
    const AHEAD = 3;            // 永遠先蓋好上方 3 段
    const DAWN_BASE = 24, DAWN_RAMP = 0.005;            // 日出速度 = 24 + 最高高度 × 0.005
    const GAP_BASE = 720, GAP_RAMP = 0.02, GAP_MIN = 520;
    const FILM_NIGHT = 160, NIGHT_MAX = 320, NIGHT_FADE = 16;   // 每張底片多留住 160 的夜色，每秒消退 16

    // from 是世界高度，必須是 CHUNK_H 的倍數。intro 是進入該區的第一段，用來介紹新招牌。
    const ZONES = Object.freeze([
        { from: 0, name: '夜市口', tip: '日出會越來越快。收集底片能把日出推遠。', intro: 'p1',
            chunks: ['p1', 'p2', 'p3', 'p5', 'd1', 'd2', 'x1'] },
        { from: 2000, name: '霓虹大道', tip: '箭頭會彈射你，閃爍燈管會斷電。', intro: 'a1',
            chunks: ['p4', 'p6', 'd2', 'd3', 'x2', 'a1', 'a2', 'u1', 'f1'] },
        { from: 4500, name: '天線區', tip: '長按照亮頭頂，關掉擋路的 OPEN 招牌。', intro: 't2',
            chunks: ['p6', 'x2', 'a2', 'a3', 'u1', 'u2', 'f1', 'f2', 't1', 't2', 'm1', 'm2'] },
        { from: 8000, name: '雲端', tip: '沒有人到過這裡。繼續往上。', intro: 'u2',
            chunks: ['d3', 'x2', 'a3', 'u2', 'f2', 'f3', 't1', 't3', 't4', 'm1', 'm2', 'm3'] },
    ].map(zone => Object.freeze({ ...zone, chunks: Object.freeze(zone.chunks) })));

    const zoneAt = height => { let i = ZONES.length - 1; while (i > 0 && height < ZONES[i].from) i--; return i; };
    const metres = units => Math.max(0, Math.floor((units - R) / UNITS_PER_METRE));
    // 日出速度與最大落後距離都隨最高高度變化，沒有上限，所以每一局都會結束。
    const dawnSpeedAt = height => DAWN_BASE + height * DAWN_RAMP;
    const dawnGapAt = height => Math.max(GAP_MIN, GAP_BASE - height * GAP_RAMP);

    class EndlessGame extends Game {
        constructor(seed = 1) {
            super({ id: 'endless', name: '不夜城', zone: ZONES[0].name, tip: ZONES[0].tip, endless: true, seed: (Math.floor(Number(seed)) >>> 0) || 1,
                goal: 1e9, dawnSpeed: dawnSpeedAt(0), dawnGap: dawnGapAt(0), signs: [], films: [], moths: [] });
        }

        reset() {
            const level = this.level;
            level.signs.length = level.films.length = level.moths.length = 0;
            level.dawnSpeed = dawnSpeedAt(0);
            level.dawnGap = dawnGapAt(0);
            this.random = level.seed;
            this.segments = [];
            super.reset();
            this.zone = 0;
            this.night = 0;
            while (this.segments.length < AHEAD) this._grow();
        }

        _next() {   // mulberry32；狀態是單一整數
            this.random = (this.random + 0x6D2B79F5) >>> 0;
            let t = this.random;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }

        _pick(base) {
            const zone = ZONES[zoneAt(base)];
            if (base === zone.from) return zone.intro;
            const recent = this.segments.slice(-3).map(name => name.replace('-', ''));
            const pool = zone.chunks.filter(name => !recent.includes(name));
            const name = pool[Math.floor(this._next() * pool.length)];
            return (this._next() < 0.5 ? '-' : '') + name;
        }

        // 在塔頂加蓋一段。招牌只增不減，所以 id 永遠等於陣列位置。
        _grow() {
            const base = this.segments.length * CHUNK_H, name = this._pick(base);
            const part = buildLevel({ id: name, name, chunks: [name] });
            const add = s => {
                const sign = { ...s, id: this.signs.length, y: s.y + base, dir: s.dir || null, glow: s.on ? E.GLOW : 0, everLit: Boolean(s.on) };
                delete sign.on;
                this.signs.push(sign);
            };
            for (const s of part.signs) add(s);
            add({ kind: 'plain', x: 115, w: 190, y: CHUNK_H, glyph: 'star' });
            for (const f of part.films) this.level.films.push({ x: f.x, y: f.y + base });
            for (const m of part.moths) this.moths.push({ x: m.x, y: m.y + base, homeX: m.x, homeY: m.y + base, perch: -1 });
            this.segments.push(name);
        }

        step(dt) {
            const films = this.films.length;
            super.step(dt);
            const p = this.player;
            this.night = Math.max(0, this.night - NIGHT_FADE * dt);
            if (this.films.length > films) this.night = Math.min(NIGHT_MAX, this.night + FILM_NIGHT * (this.films.length - films));
            this.level.dawnSpeed = dawnSpeedAt(this.peakY);
            this.level.dawnGap = dawnGapAt(this.peakY) + this.night;
            while (this.segments.length * CHUNK_H < this.peakY + AHEAD * CHUNK_H) this._grow();
            const zone = zoneAt(this.peakY);
            if (this.state === 'running' && zone > this.zone) {
                this.zone = zone;
                this.level.zone = ZONES[zone].name;
                this.level.tip = ZONES[zone].tip;
                this.emit('zone', { x: p.x, y: p.y, index: zone, name: ZONES[zone].name, tip: ZONES[zone].tip });
            }
        }

        get height() { return metres(this.peakY); }     // 公尺
        get progress() { return 0; }                    // 沒有終點；進度條由頁面用最佳紀錄計算
    }

    const api = Object.freeze({ EndlessGame, ZONES, UNITS_PER_METRE, FILM_NIGHT, NIGHT_MAX, NIGHT_FADE, metres, zoneAt, dawnSpeedAt, dawnGapAt });
    root.AfterglowEndless = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
