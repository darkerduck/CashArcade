/* Sixfold endless mode「無盡萬花」. Extends the frozen engine without modifying it. Deterministic for a given seed. */
(function (root) {
    'use strict';

    const E = root.SixfoldEngine || require('./engine.js');
    const { Game, images, MAX_HP } = E;

    const NAME = '無盡萬花';
    const CHANGE = 1.8;         // 換鏡時間：無敵，而且沒有新的雜訊
    const CALM = 3;             // 每朵花開始後，多久才有第一個雜訊
    const MAX_HEAT = 2;         // 同一朵花拖越久，雜訊越密；1 是平常的上限，拖下去會到 2
    const BONUS = 300;          // 第 n 朵開完加 300 × n 分
    const UP = Math.PI / 2, SLANT = Math.PI / 4;
    const NONE = { every: [999, 999], cap: 0 };

    // 前 9 朵照順序出現，之後在 LOOP 那幾朵之間輪流，一輪比一輪難。欄位意義與 levels.js 相同。
    // need：這朵花要幾片花瓣。phase：配樂層次。
    const STYLES = [
        { need: 18, phase: 0, mirrors: 1, axis: UP, ramp: 40, light: { max: 7, every: 0.45 }, ring: 7,
            drift: { every: [5.4, 4.2], speed: [38, 54] }, seek: NONE, tip: '開滿一朵就換下一朵。生命不會補滿，撐越久開越多。' },
        { need: 22, phase: 0, mirrors: 1, axis: 0, ramp: 40, light: { max: 7, every: 0.45 }, ring: 7,
            drift: { every: [5.0, 3.8], speed: [40, 58] }, seek: { every: [20, 15], cap: 1 }, tip: '鏡子橫過來了。追影會跟著最近的你。' },
        { need: 34, phase: 1, mirrors: 2, axis: UP, ramp: 40, light: { max: 7, every: 0.45 }, ring: 6.5,
            drift: { every: [5.2, 3.8], speed: [42, 60] }, seek: { every: [22, 16], cap: 1 }, tip: '兩面鏡，四個你。到正中央一起引爆，分數加倍。' },
        { need: 38, phase: 1, mirrors: 2, axis: SLANT, ramp: 40, light: { max: 7, every: 0.45 }, ring: 6.5,
            drift: { every: [5.4, 4.0], speed: [42, 60] }, seek: { every: [26, 19], cap: 1 }, gem: { first: 6, every: [13, 10], cap: 1, speed: [28, 38] }, tip: '碎晶裂開會往外飛，爆完記得閃。' },
        { need: 42, phase: 1, mirrors: 2, axis: UP, spin: 0.1, ramp: 40, light: { max: 7, every: 0.45 }, ring: 6.5,
            drift: { every: [4.8, 3.4], speed: [44, 62] }, seek: { every: [18, 13], cap: 1 }, sweep: { first: 9, every: [16, 13], cap: 1, speed: [0.45, 0.56] }, tip: '鏡子開始轉。掃光來了就換一圈。' },
        { need: 54, phase: 2, mirrors: 3, axis: UP, ramp: 40, light: { max: 8, every: 0.42 }, ring: 6,
            drift: { every: [4.0, 2.7], speed: [46, 68] }, seek: { every: [15, 11], cap: 2 }, tip: '三面鏡，六個你。看緊身邊的虛線殘影。' },
        { need: 58, phase: 2, mirrors: 3, axis: 0, ramp: 40, light: { max: 8, every: 0.42 }, ring: 6,
            drift: { every: [4.8, 3.4], speed: [46, 66] }, seek: { every: [18, 13], cap: 1 }, twin: { first: 6, every: [15, 12], cap: 1 }, tip: '鏡魘照著鏡子排成一圈，打中一隻就全碎。' },
        { need: 60, phase: 2, mirrors: 3, axis: UP, ramp: 40, light: { max: 8, every: 0.42 }, ring: 6,
            drift: { every: [5.0, 3.6], speed: [46, 64] }, seek: { every: [20, 14], cap: 1 }, gem: { first: 5, every: [15, 12], cap: 1, speed: [28, 38] }, sweep: { first: 11, every: [17, 14], cap: 1, speed: [0.4, 0.52] }, tip: '碎晶和掃光一起來。存滿再去中心，一次清空。' },
        { need: 64, phase: 3, mirrors: 3, axis: UP, spin: -0.09, ramp: 40, light: { max: 8, every: 0.42 }, ring: 6,
            drift: { every: [4.6, 3.2], speed: [46, 66] }, seek: { every: [17, 12], cap: 2 }, twin: { first: 8, every: [18, 14], cap: 1 }, tip: '整面圓盤都在轉。只有正中央不會動。' },
    ];
    const LOOP = 5;             // 第 6 朵起是三面鏡，之後就在 5..8 之間輪流
    const HARDER_FROM = 6;      // 從第 7 朵起逐朵變難，而且越來越快，所以每一局都會結束
    const HARDER_SPEED = 0.04, HARDER_EVERY = 0.12, HARDER_CURVE = 0.012, HARDER_NEED = 2;

    const styleOf = index => index < STYLES.length ? index : LOOP + (index - STYLES.length) % (STYLES.length - LOOP);

    /* 第 index 朵花（從 0 起算）的規則。形狀和 LEVELS 裡的一關相同，所以引擎與畫面可以直接用。 */
    function flowerAt(index, seed = 1) {
        const n = Math.max(0, Math.floor(Number(index)) || 0), style = STYLES[styleOf(n)], extra = Math.max(0, n - HARDER_FROM + 1);
        const fast = 1 + extra * HARDER_SPEED, dense = 1 + extra * HARDER_EVERY + extra * extra * HARDER_CURVE;
        const harder = rule => rule && { ...rule, every: rule.every.map(v => v / dense), ...(rule.speed && { speed: rule.speed.map(v => v * fast) }), cap: rule.cap && rule.cap + Math.floor(extra / 4) };
        const level = { ...style, id: 'endless', endless: true, name: NAME, seed, calm: CALM, goal: 1e9, star: 1e9, need: style.need + extra * HARDER_NEED };
        if (style.spin) level.spin = style.spin * (Math.floor(extra / 4) % 2 ? -1 : 1);
        for (const kind of ['drift', 'seek', 'gem', 'sweep', 'twin']) if (style[kind]) level[kind] = Object.freeze(harder(style[kind]));
        return Object.freeze(level);
    }

    class EndlessGame extends Game {
        constructor(seed = 1) { super(flowerAt(0, (Math.floor(Number(seed)) >>> 0) || 1)); }

        reset() {
            this.level = flowerAt(0, this.level.seed);
            this.index = 0;          // 正在開第幾朵，從 0 起算
            this.garden = [];        // 已經開完的花，給萬花圖使用
            this.born = 0;           // 這朵花開始的時間
            super.reset();
        }

        get count() { return this.garden.length; }
        get phase() { return this.level.phase; }
        get heat() { return Math.min(MAX_HEAT, Math.max(0, (this.time - this.born) / this.level.ramp)); }
        get progress() { return Math.min(1, Math.max(0, this.bloom / this.level.need)); }
        /* 剩下多少換鏡時間，1 → 0。畫面用它做轉場。 */
        get changing() { return this.index ? Math.max(0, 1 - (this.time - this.born) / CHANGE) : 0; }

        /* 正在開、還沒開完的那一朵，格式和 garden 裡的相同。 */
        get current() { return { prints: this.flowers, mirrors: this.level.mirrors, axis: this.level.axis, turn: this.turn, time: this.time - this.born, progress: this.progress }; }

        step(dt) {
            super.step(dt);
            if (this.state === 'running' && this.bloom >= this.level.need) this.nextFlower();
        }

        nextFlower() {
            const done = this.current, from = this.level.mirrors;
            this.garden.push(done);
            const bonus = BONUS * this.count, swept = this.noise.map(n => ({ x: n.x, y: n.y, kind: n.kind }));
            this.score += bonus;
            // 場上的雜訊全部變成光；花環失去原本的鏡子，也變成普通的光
            for (const light of this.lights) light.ring = 0;
            const reach = E.R - E.BODY - 3;
            for (const n of this.noise) if (n.warn <= 0 && n.kind !== 'sweep' && Math.hypot(n.x, n.y) <= reach) this.lights.push({ id: this.nextId++, x: n.x, y: n.y, life: E.LIGHT_LIFE, ring: 0 });
            this.noise = [];
            this.level = flowerAt(++this.index, this.level.seed);
            this.axis = this.level.axis;
            this.images = images(this.level.mirrors, this.axis);
            this.flowers = [];
            this.bloom = 0;
            this.born = this.time;
            this.merged = 0;
            this.armed = false;      // 換鏡當下可能正好站在新的鏡線上，要先離開一次
            this.invuln = Math.max(this.invuln, CHANGE);
            this.timers = { light: 0, ring: 2.4, drift: CALM, seek: Math.max(CALM, this.level.seek.every[0] / 2) };
            for (const kind of ['gem', 'sweep', 'twin']) if (this.level[kind]) this.timers[kind] = Math.max(CALM, this.level[kind].first);
            this.emit('bloom', { count: this.count, bonus, swept, done, from, mirrors: this.level.mirrors, phase: this.level.phase, tip: this.level.tip });
        }
    }

    const api = Object.freeze({ EndlessGame, flowerAt, STYLES, LOOP, NAME, CHANGE, CALM, MAX_HEAT, BONUS });
    root.SixfoldEndless = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
