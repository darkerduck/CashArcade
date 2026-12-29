// 鏡花六影 SIXFOLD：第一關教學提示測試（涵蓋 docs/SIXFOLD_TUTORIAL.md 第 6 節全部九項）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

const html = read('sixfold/index.html');
const controllerSrc = read('sixfold/game.js');
const E = require('../sixfold/engine.js');
const { LEVELS, CHAPTERS } = require('../sixfold/levels.js');
const Endless = require('../sixfold/endless.js');
const Score = require('../sixfold/score.js');
const S = require('../sixfold/storage.js');
const Coach = require('../sixfold/coach.js');
const R = require('../sixfold/renderer.js');
const B = require('../sixfold/bouquet.js');
const REPLAYS = JSON.parse(read('tests/sixfold-replays.json'));
const NBSP = '\u00A0';

function loadArcadeFx() {
    const box = {};
    vm.createContext(box);
    vm.runInContext(read('arcade-fx.js'), box, { filename: 'arcade-fx.js' });
    return box.CashArcadeFX;
}

function makeClearedSave(count = 1, extra = {}) {
    const data = S.fresh();
    for (let i = 0; i < count; i++) {
        data.records[i] = { cleared: true, safe: true, full: true, best: 45, score: 3000 };
    }
    Object.assign(data, extra);
    return { [S.KEY]: JSON.stringify(data) };
}

function gameSnapshot(g) {
    return JSON.stringify({
        state: g.state,
        axis: g.axis,
        p: g.p,
        move: g.move,
        target: g.target,
        hp: g.hp,
        invuln: g.invuln,
        charge: g.charge,
        bloom: g.bloom,
        score: g.score,
        time: g.time,
        merged: g.merged,
        armed: g.armed,
        kills: g.kills,
        hits: g.hits,
        fullBlasts: g.fullBlasts,
        timers: g.timers,
        lights: g.lights,
        noise: g.noise,
        flowers: g.flowers,
        events: g.events,
    });
}

function setupPage({ saved = {}, coarse = false, reduced = false, canvasWidth = 640 } = {}) {
    const docEvents = new Map();
    const winEvents = new Map();
    const elements = new Map();
    const liveWrites = [];
    const raf = [];
    const timers = new Map();
    let nextTimerId = 1;

    function makeMockCtx() {
        const grad = { addColorStop() {} };
        return new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
    }

    function makeEl(id = '', tag = 'div', className = '') {
        const handlers = new Map();
        const classes = new Set(className.split(/\s+/).filter(Boolean));
        let textVal = '';
        const el = {
            id, tagName: tag.toUpperCase(), className, type: '', isConnected: true,
            hidden: false, disabled: false, value: '65',
            width: tag.toLowerCase() === 'canvas' ? 640 : 0,
            height: tag.toLowerCase() === 'canvas' ? 640 : 0,
            clientWidth: tag.toLowerCase() === 'canvas' ? canvasWidth : 0,
            children: [], style: {}, dataset: {}, innerHTML: '', attrs: {},
            inert: false, parent: null,
            get textContent() { return textVal; },
            set textContent(v) {
                textVal = String(v);
                if (id === 'live') liveWrites.push(textVal);
            },
            classList: {
                add: c => classes.add(c),
                remove: c => classes.delete(c),
                contains: c => classes.has(c),
            },
            addEventListener(type, fn) { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); },
            fire(type, extra = {}) {
                const ev = { target: this, preventDefault() { this.prevented = true; }, pointerId: 1, button: 0, detail: 1, ...extra };
                for (const fn of handlers.get(type) || []) fn(ev);
                return ev;
            },
            click(extra = {}) { return this.fire('click', extra); },
            getContext: tag.toLowerCase() === 'canvas' ? () => makeMockCtx() : undefined,
            getBoundingClientRect: () => ({ width: el.clientWidth || canvasWidth, height: el.clientWidth || canvasWidth, left: 0, top: 0 }),
            replaceChildren(...nodes) { this.children.length = 0; for (const n of nodes) { n.parent = this; this.children.push(n); } },
            append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } },
            appendChild(node) { node.parent = this; this.children.push(node); return node; },
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k]; },
            focus() { this.focused = true; document.activeElement = this; },
            setPointerCapture() {},
            matches(sel) {
                const tagLower = this.tagName.toLowerCase();
                return String(sel).split(',').map(s => s.trim()).some(part => {
                    if (part.startsWith('.')) return classes.has(part.slice(1));
                    if (part.startsWith('#')) return this.id === part.slice(1);
                    return part === tagLower;
                });
            },
            closest(sel) {
                let cur = this;
                while (cur) {
                    if (cur.matches(sel)) return cur;
                    cur = cur.parent;
                }
                return null;
            },
        };
        return el;
    }

    const bodyEl = makeEl('body', 'body');
    const document = {
        documentElement: { dataset: {} },
        activeElement: bodyEl,
        hidden: false,
        fullscreenElement: null,
        createElement: tag => makeEl('', tag),
        getElementById: id => { assert.ok(elements.has(id), `missing el ${id}`); return elements.get(id); },
        querySelector: () => makeEl(),
        addEventListener(type, fn) { if (!docEvents.has(type)) docEvents.set(type, []); docEvents.get(type).push(fn); },
    };

    for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*)\bid="([^"]+)"([^>]*)>/gi)) {
        const attrs = m[2] + ' ' + m[4];
        const cls = (attrs.match(/\bclass="([^"]+)"/) || [])[1] || '';
        const el = makeEl(m[3], m[1], cls);
        if (/\bhidden\b/.test(attrs)) el.hidden = true;
        if (/\bdisabled\b/.test(attrs)) el.disabled = true;
        if (/\binert\b/.test(attrs)) el.inert = true;
        elements.set(m[3], el);
    }

    const machineEl = elements.get('machine');
    const stageCoreEl = makeEl('stage-core-stub', 'div', 'stage-core');
    const hudLayerEl = makeEl('hud-layer-stub', 'div', 'hud-layer');
    const arenaEl = elements.get('arena');
    const canvasEl = elements.get('canvas');
    const overlayEl = elements.get('overlay');
    const hudControlsEl = elements.get('hud-controls');
    const backdropEl = elements.get('drawer-backdrop');
    const drawerEl = elements.get('game-drawer');

    stageCoreEl.append(arenaEl);
    arenaEl.append(canvasEl, elements.get('bloom-banner'), elements.get('coach'), overlayEl);
    elements.get('coach').append(elements.get('coach-tag'), elements.get('coach-text'));
    overlayEl.append(
        elements.get('start'),
        elements.get('overlay-retry'),
        elements.get('overlay-save'),
        elements.get('overlay-coach'),
        elements.get('overlay-menu'),
        elements.get('overlay-fullscreen')
    );
    hudLayerEl.append(hudControlsEl, elements.get('edge-tab'));
    hudControlsEl.append(
        elements.get('sound-quick'),
        elements.get('music-quick'),
        elements.get('pause'),
        elements.get('retry-quick'),
        elements.get('fullscreen'),
        elements.get('menu-toggle')
    );
    drawerEl.append(
        elements.get('drawer-close'),
        elements.get('endless-card'),
        elements.get('levels'),
        elements.get('drawer-resume'),
        elements.get('retry'),
        elements.get('sound-toggle'),
        elements.get('music-toggle'),
        elements.get('drawer-fullscreen')
    );
    machineEl.append(stageCoreEl, hudLayerEl, backdropEl, drawerEl);

    const values = new Map(Object.entries(saved));
    const localStorage = {
        getItem: k => (values.has(k) ? values.get(k) : null),
        setItem: (k, v) => { values.set(k, String(v)); },
    };

    const capturedGames = [];
    class TrackedGame extends E.Game {
        constructor(level) {
            super(level);
            capturedGames.push(this);
        }
    }
    const trackedEngine = Object.freeze({ ...E, Game: TrackedGame });

    const context = {
        document,
        window: {
            addEventListener(type, fn) { if (!winEvents.has(type)) winEvents.set(type, []); winEvents.get(type).push(fn); },
        },
        localStorage,
        URL: { createObjectURL: () => 'blob:sixfold-coach', revokeObjectURL() {} },
        SixfoldLevels: { LEVELS, CHAPTERS },
        SixfoldEngine: trackedEngine,
        SixfoldEndless: Endless,
        SixfoldScore: Score,
        SixfoldStorage: S,
        SixfoldCoach: Coach,
        CashArcadeFX: loadArcadeFx(),
        SixfoldRenderer: R,
        SixfoldBouquet: B,
        CashArcadeNeon: { apply() {} },
        CashArcadeAudio: {
            create: () => ({ resume() {}, play() {}, isMuted: () => false, musicOutput: () => null }),
        },
        CashArcadeMusic: {
            create: () => ({ start() {}, pause() {}, resume() {}, wake() {}, phase() {} }),
        },
        matchMedia: q => ({
            matches: (coarse && String(q).includes('coarse')) || (reduced && String(q).includes('reduced-motion')),
            addEventListener() {},
        }),
        requestAnimationFrame: fn => raf.push(fn),
        setTimeout: (fn, ms) => { const id = nextTimerId++; timers.set(id, { fn, ms }); return id; },
        clearTimeout: id => { timers.delete(id); },
    };

    vm.createContext(context);
    vm.runInContext(read('sixfold/endless.js'), context, { filename: 'sixfold/endless.js' });
    vm.runInContext(read('sixfold/score.js'), context, { filename: 'sixfold/score.js' });
    vm.runInContext(read('sixfold/storage.js'), context, { filename: 'sixfold/storage.js' });
    vm.runInContext(read('sixfold/coach.js'), context, { filename: 'sixfold/coach.js' });
    vm.runInContext(read('sixfold/renderer.js'), context, { filename: 'sixfold/renderer.js' });
    vm.runInContext(read('sixfold/bouquet.js'), context, { filename: 'sixfold/bouquet.js' });
    vm.runInContext(controllerSrc, context, { filename: 'sixfold/game.js' });

    let now = 100;
    const frame = (n = 1, stepMs = 1000 / 60) => {
        for (let i = 0; i < n; i++) {
            now += stepMs;
            const fn = raf.shift();
            fn?.(now);
        }
    };
    const key = (type, code, extra = {}) => {
        const ev = { code, target: document.activeElement || bodyEl, preventDefault() { this.prevented = true; }, repeat: false, ...extra };
        for (const fn of docEvents.get(type) || []) fn(ev);
        return ev;
    };

    function collectButtons(node) {
        const out = [];
        for (const child of node?.children || []) {
            if (child.tagName === 'BUTTON') out.push(child);
            else out.push(...collectButtons(child));
        }
        return out;
    }

    return {
        elements,
        liveWrites,
        frame,
        key,
        currentGame: () => capturedGames[capturedGames.length - 1],
        levelButtons: () => collectButtons(elements.get('levels')),
        snapshot: () => context.SixfoldApp.snapshot(),
    };
}

const SHARED_GRAD = { addColorStop() {} };

function createRecordingCanvas(clientWidth = 640) {
    const ops = [];
    const stack = [];
    let state = {
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        globalAlpha: 1,
        font: '',
        lineDash: [],
    };
    const ctx = {
        save() { stack.push({ ...state, lineDash: [...state.lineDash] }); },
        restore() {
            assert.ok(stack.length > 0, 'ctx.restore underflow');
            state = stack.pop();
        },
        setTransform() {},
        transform() {},
        translate() {},
        scale() {},
        rotate() {},
        clearRect() {},
        fillRect() {},
        beginPath() {},
        closePath() {},
        clip() {},
        moveTo(x, y) { ops.push({ type: 'moveTo', x, y, ...state }); },
        lineTo(x, y) { ops.push({ type: 'lineTo', x, y, ...state }); },
        arc(x, y, r) { ops.push({ type: 'arc', x, y, r, ...state, lineDash: [...state.lineDash] }); },
        ellipse() {},
        stroke() { ops.push({ type: 'stroke', ...state, lineDash: [...state.lineDash] }); },
        fill() { ops.push({ type: 'fill', ...state }); },
        fillText(text, x, y) { ops.push({ type: 'fillText', text, x, y, ...state }); },
        setLineDash(arr) { state.lineDash = Array.isArray(arr) ? [...arr] : []; },
        createRadialGradient: () => SHARED_GRAD,
    };
    for (const prop of ['fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin', 'globalAlpha', 'globalCompositeOperation', 'shadowColor', 'shadowBlur', 'font', 'textAlign', 'textBaseline']) {
        Object.defineProperty(ctx, prop, {
            get() { return state[prop]; },
            set(v) { state[prop] = v; },
        });
    }
    const canvas = {
        width: 640,
        height: 640,
        clientWidth,
        getBoundingClientRect: () => ({ width: clientWidth, height: clientWidth }),
        getContext: () => ctx,
    };
    return { canvas, ops, assertBalanced: () => assert.equal(stack.length, 0) };
}

/* ============================================================
   1. 六步依序前進；完成條件；只有做到才打勾（0.6s）與 1.2s 最短顯示；滿格替換文字與標示
   ============================================================ */
test('1. six steps advance in order; only player achievements earn checkmarks (0.6s hold, 1.2s min show); full ready copy & blast marker', () => {
    const g = new E.Game(LEVELS[0]);
    g.start();
    const coach = Coach.create(g);

    // Step 1: move (80 units; fast completion still respects 1.2s minimum)
    let v = coach.update(g, [], 0.2);
    assert.equal(v.step, 'move');
    assert.equal(v.tag, '教學 1/6');
    assert.equal(v.done, false);
    assert.equal(v.holdDrift, true);

    g.p.x += 79;
    v = coach.update(g, [], 0.1);
    assert.equal(v.step, 'move');
    assert.equal(v.done, false);

    g.p.x += 2; // cumulative 81 >= 80 at shown = 0.3s -> checkmark immediately
    v = coach.update(g, [], 0.0);
    assert.equal(v.step, 'move');
    assert.equal(v.done, true);
    assert.equal(v.tag, '✓ 教學 1/6');

    // At shown = 0.9s (doneElapsed = 0.6s < min 1.2s): MUST NOT flash away
    v = coach.update(g, [], 0.6);
    assert.equal(v.step, 'move');
    assert.equal(v.done, true);
    v = coach.update(g, [], 0.29);
    assert.equal(v.step, 'move');

    // At shown = 1.2s: advances to gather
    v = coach.update(g, [], 0.01);
    assert.equal(v.step, 'gather');
    assert.equal(v.tag, '教學 2/6');
    assert.equal(v.done, false);
    assert.equal(v.text, `靠近光就能收集，分身也能撿${NBSP}${NBSP}0${NBSP}/${NBSP}3`);

    // Step 2: gather (non-breaking counter, 3 nearest lights to ANY copy, slow completion holds 0.6s checkmark)
    g.lights = [
        { id: 1, x: 260, y: 260, life: 8, ring: 0 },
        { id: 2, x: g.copies[1].x + 15, y: g.copies[1].y, life: 8, ring: 0 },
        { id: 3, x: g.p.x + 25, y: g.p.y, life: 8, ring: 0 },
        { id: 4, x: g.copies[1].x - 30, y: g.copies[1].y, life: 8, ring: 0 },
        { id: 5, x: 0, y: -250, life: 8, ring: 0 },
    ];
    g.charge = 2;
    v = coach.update(g, [], 1.5);
    assert.equal(v.step, 'gather');
    assert.equal(v.done, false);
    assert.equal(v.text, `靠近光就能收集，分身也能撿${NBSP}${NBSP}2${NBSP}/${NBSP}3`);
    assert.deepEqual(v.targets.lights.map(l => l.id), [2, 3, 4]);

    g.charge = 3;
    v = coach.update(g, [{ type: 'grab', charge: 3 }], 0.05);
    assert.equal(v.step, 'gather');
    assert.equal(v.done, true);
    assert.equal(v.tag, '✓ 教學 2/6');
    assert.equal(v.text, `靠近光就能收集，分身也能撿${NBSP}${NBSP}3${NBSP}/${NBSP}3`);

    v = coach.update(g, [], 0.55);
    assert.equal(v.step, 'gather');
    v = coach.update(g, [], 0.05);
    assert.equal(v.step, 'blast');
    assert.equal(v.tag, '教學 3/6');
    assert.equal(v.text, '走到中間的鏡線，和分身合體引爆！');

    // Step 3: blast (checkmark on blast event, no regression when charge resets to 0)
    v = coach.update(g, [], 1.4);
    g.charge = 0;
    g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 3, radius: 68, time: 3 });
    v = coach.update(g, [{ type: 'blast', charge: 3 }], 0.05);
    assert.equal(v.step, 'blast');
    assert.equal(v.done, true);
    assert.equal(v.tag, '✓ 教學 3/6');
    v = coach.update(g, [], 0.6);

    // Step 4: bloom (3.5s, NO checkmark -> advances directly to waiting for noise!)
    assert.equal(v.step, 'bloom');
    assert.equal(v.tag, '教學 4/6');
    assert.equal(v.text, `開花了！花瓣開滿${NBSP}100%${NBSP}就過關`);
    assert.equal(v.bloomHighlight, true);
    assert.equal(v.holdDrift, true);

    v = coach.update(g, [], 3.4);
    assert.equal(v.step, 'bloom');
    assert.equal(v.done, false);
    assert.equal(v.holdDrift, true);

    v = coach.update(g, [], 0.1); // 3.5s -> directly advances with NO checkmark & NO 0.6s hold
    assert.equal(v.visible, false, 'bloom must advance immediately at 3.5s without checkmark');
    assert.equal(v.done, false);
    assert.equal(v.waiting, true);
    assert.equal(v.step, null);
    assert.equal(v.bloomHighlight, false);
    assert.equal(v.holdDrift, false);

    // Step 5: noise (waits hidden until noise appears; ONLY kill earns checkmark)
    v = coach.update(g, [], 2.0);
    assert.equal(v.visible, false);

    g.noise.push({ id: 9, kind: 'drift', x: 306, y: 0, vx: -40, vy: 0, r: 13, warn: 0.8 });
    v = coach.update(g, [{ type: 'warn', kind: 'drift' }], 0.05);
    assert.equal(v.visible, true);
    assert.equal(v.step, 'noise');
    assert.equal(v.tag, '教學 5/6');
    assert.equal(v.text, '別撞到雜訊！等它靠近鏡線再引爆');
    assert.equal(v.done, false);
    assert.equal(v.targets.noise.length, 1);

    // Kill -> earns checkmark for 0.6s
    v = coach.update(g, [], 1.5);
    g.noise = [];
    v = coach.update(g, [{ type: 'kill', kind: 'drift' }], 0.05);
    assert.equal(v.step, 'noise');
    assert.equal(v.done, true);
    assert.equal(v.tag, '✓ 教學 5/6');
    v = coach.update(g, [], 0.6);

    // Step 6: full (shows n / 12; switches to ready copy + blast marker at 12; reverts if charge drops; full blast earns checkmark)
    assert.equal(v.step, 'full');
    assert.equal(v.tag, '教學 6/6');
    assert.equal(v.text, `存滿再引爆，花更大還能補心${NBSP}${NBSP}0${NBSP}/${NBSP}12`);
    assert.equal(v.fullReady, false);
    assert.equal(v.marker, null);
    assert.equal(v.targets, null);

    g.charge = 7;
    v = coach.update(g, [], 1.5);
    assert.equal(v.text, `存滿再引爆，花更大還能補心${NBSP}${NBSP}7${NBSP}/${NBSP}12`);
    assert.equal(v.marker, null);

    // Reach 12 -> ready copy + blast marker!
    g.charge = 12;
    v = coach.update(g, [], 0.2);
    assert.equal(v.step, 'full');
    assert.equal(v.fullReady, true);
    assert.equal(v.text, '滿了！走到鏡線引爆');
    assert.equal(v.marker, 'blast');
    assert.ok(v.targets && v.targets.player && v.targets.copies.length === 1);

    // Charge drops back below 12 -> reverts to n / 12 & clears blast marker
    g.charge = 6;
    v = coach.update(g, [], 0.2);
    assert.equal(v.fullReady, false);
    assert.equal(v.text, `存滿再引爆，花更大還能補心${NBSP}${NBSP}6${NBSP}/${NBSP}12`);
    assert.equal(v.marker, null);
    assert.equal(v.targets, null);

    // Reach 12 again and full-charge blast -> checkmark for 0.6s, then finished
    g.charge = 12;
    coach.update(g, [], 0.2);
    g.charge = 0;
    g.fullBlasts = 1;
    v = coach.update(g, [{ type: 'blast', charge: 12 }], 0.05);
    assert.equal(v.step, 'full');
    assert.equal(v.done, true);
    assert.equal(v.tag, '✓ 教學 6/6');
    assert.equal(v.text, '滿了！走到鏡線引爆', 'checkmark hold keeps ready copy instead of flashing 0 / 12');
    assert.equal(v.marker, null);

    v = coach.update(g, [], 0.55);
    assert.equal(v.step, 'full');
    v = coach.update(g, [], 0.05);
    assert.equal(v.finished, true);
    assert.equal(v.visible, false);
    assert.equal(v.step, null);
});

test('1b. noise hurt shows 2s message without checkmark; all-gone & 12s/20s timeouts advance directly without checkmark; digits use NBSP', () => {
    const enterNoise = () => {
        const g = new E.Game(LEVELS[0]);
        g.start();
        const coach = Coach.create(g);
        g.p.x += 90;
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 4, radius: 76, time: 1 });
        coach.update(g, [{ type: 'blast', charge: 4 }], 0); // bloom
        coach.update(g, [], 3.5); // bloom ends directly -> waiting for noise
        g.noise.push({ id: 1, kind: 'drift', x: 100, y: 0, vx: -40, vy: 0, r: 13, warn: 0 });
        coach.update(g, [], 0.1);
        return { g, coach };
    };

    // Path A: hurt event (note engine removes hitting drift -> g.noise becomes [] on same frame!)
    {
        const { g, coach } = enterNoise();
        g.noise = [];
        let v = coach.update(g, [{ type: 'hurt', copy: 0, hp: 2 }], 0.5);
        assert.equal(v.step, 'noise');
        assert.equal(v.noiseHurt, true);
        assert.equal(v.done, false, 'hurt must NOT show checkmark');
        assert.equal(v.tag, '教學 5/6');
        assert.equal(v.text, '撞到了！少一顆心，能量減半');

        // Stays for full 2.0s without checkmark
        v = coach.update(g, [], 1.9);
        assert.equal(v.step, 'noise');
        assert.equal(v.noiseHurt, true);
        assert.equal(v.done, false);
        assert.equal(v.text, '撞到了！少一顆心，能量減半');

        // Advances directly to full at 2.0s without checkmark
        v = coach.update(g, [], 0.1);
        assert.equal(v.step, 'full');
        assert.equal(v.done, false);
    }

    // Path B1: all noise leaves after >= 1.2s -> advances immediately, NO checkmark
    {
        const { g, coach } = enterNoise();
        coach.update(g, [], 1.2); // shown = 1.3s
        g.noise = [];
        const v = coach.update(g, [], 0.05);
        assert.equal(v.step, 'full', 'noise leaving after 1.2s must advance immediately without checkmark');
        assert.equal(v.done, false);
    }

    // Path B2: all noise leaves before 1.2s -> waits to 1.2s with NO checkmark, then advances directly
    {
        const { g, coach } = enterNoise();
        g.noise = [];
        let v = coach.update(g, [], 0.3); // shown = 0.4s < 1.2s
        assert.equal(v.step, 'noise');
        assert.equal(v.done, false, 'early noise exit must not show checkmark');
        v = coach.update(g, [], 0.8); // shown = 1.2s
        assert.equal(v.step, 'full');
    }

    // Path C: 12s timeout on noise -> advances directly, NO checkmark
    {
        const { g, coach } = enterNoise();
        let v = coach.update(g, [], 11.8); // total shown = 11.9 < 12
        assert.equal(v.step, 'noise');
        assert.equal(v.done, false);
        v = coach.update(g, [], 0.15); // total shown = 12.05 >= 12
        assert.equal(v.step, 'full', '12s timeout on noise must advance directly without checkmark');
        assert.equal(v.done, false);
    }

    // Path D: 20s timeout on full -> finishes directly, NO checkmark
    {
        const { g, coach } = enterNoise();
        coach.update(g, [], 12.0); // enters full
        let v = coach.update(g, [], 19.9);
        assert.equal(v.step, 'full');
        assert.equal(v.done, false);
        v = coach.update(g, [], 0.15); // 20.05 >= 20
        assert.equal(v.finished, true, '20s timeout on full must finish directly without checkmark');
        assert.equal(v.done, false);
    }

    // Non-breaking space check around numbers in gather, bloom, and full
    {
        const g = new E.Game(LEVELS[0]);
        g.start();
        const c = Coach.create(g);
        g.p.x += 90;
        c.update(g, [], 0.6);
        const vGather = c.update(g, [], 0.6);
        assert.ok(!/[\u0020\u3000]\d|\d[\u0020\u3000]/.test(vGather.text), `gather digits must use non-breaking spaces: ${vGather.text}`);
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 3, radius: 68, time: 2 });
        c.update(g, [{ type: 'blast', charge: 3 }], 1.2);
        const vBloom = c.update(g, [], 0.6);
        assert.ok(!/[\u0020\u3000]\d|\d%[\u0020\u3000]/.test(vBloom.text), `bloom 100% must use non-breaking spaces: ${vBloom.text}`);
        c.update(g, [], 3.5);
        g.noise.push({ id: 2, kind: 'drift', x: 100, y: 0, vx: -40, vy: 0, r: 13, warn: 0 });
        c.update(g, [], 0.1);
        const vFull = c.update(g, [], 12.0);
        assert.ok(!/[\u0020\u3000]\d|\d[\u0020\u3000]/.test(vFull.text), `full digits must use non-breaking spaces: ${vFull.text}`);
    }
});

/* ============================================================
   2. 跳過已達成步驟、先引爆直跳 bloom、能量掉到 3 以下退回 gather
   ============================================================ */
test('2. skips already-met steps, jumps straight to bloom on early blast, and regresses blast -> gather when charge < 3', () => {
    // 2a. Collecting >= 3 during move skips gather directly to blast; dropping < 3 regresses to gather
    {
        const g = new E.Game(LEVELS[0]);
        g.start();
        const coach = Coach.create(g);
        g.p.x += 90;
        g.charge = 4;
        coach.update(g, [], 0.4);
        const v = coach.update(g, [], 0.8);
        assert.equal(v.step, 'blast', 'already having charge >= 3 must skip gather directly to blast');

        g.charge = 2;
        const reg = coach.update(g, [], 0.2);
        assert.equal(reg.step, 'gather', 'dropping below MIN_CHARGE during blast must regress to gather');
        assert.equal(reg.done, false);
        assert.equal(reg.text, `靠近光就能收集，分身也能撿${NBSP}${NBSP}2${NBSP}/${NBSP}3`);
    }

    // 2b. Blasting during move skips BOTH gather and blast straight to bloom
    {
        const g = new E.Game(LEVELS[0]);
        g.start();
        const coach = Coach.create(g);
        coach.update(g, [], 0.2);
        g.p.x += 90;
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 4, radius: 76, time: 0.4 });
        coach.update(g, [{ type: 'blast', charge: 4 }], 0.2);
        const v = coach.update(g, [], 0.8);
        assert.equal(v.step, 'bloom', 'blasting before gather/blast must jump straight to bloom');
    }

    // 2c. Blasting on tick 0 skips move, gather, blast immediately to bloom
    {
        const g = new E.Game(LEVELS[0]);
        g.start();
        const coach = Coach.create(g);
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 5, radius: 84, time: 0.1 });
        const v = coach.update(g, [{ type: 'blast', charge: 5 }], 0);
        assert.equal(v.step, 'bloom');
    }

    // 2d. Blasting during gather skips blast straight to bloom; earlier full blast skips full
    {
        const g = new E.Game(LEVELS[0]);
        g.start();
        const coach = Coach.create(g);
        g.p.x += 90;
        coach.update(g, [], 0.6);
        coach.update(g, [], 0.6);
        assert.equal(coach.view(g).step, 'gather');
        coach.update(g, [], 1.3);
        g.charge = 0;
        g.fullBlasts = 1;
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 12, radius: 140, time: 2 });
        const vDone = coach.update(g, [{ type: 'blast', charge: 12 }], 0.05);
        assert.equal(vDone.step, 'gather');
        assert.equal(vDone.done, true);
        assert.equal(vDone.chargeCount, 3);
        const vBloom = coach.update(g, [], 0.6);
        assert.equal(vBloom.step, 'bloom', 'blasting during gather must skip blast to bloom');

        coach.update(g, [], 3.5); // bloom ends directly
        g.noise.push({ id: 7, kind: 'drift', x: 80, y: 0, vx: -40, vy: 0, r: 13, warn: 0 });
        coach.update(g, [], 0.1);
        coach.update(g, [{ type: 'kill' }], 1.2);
        const vEnd = coach.update(g, [], 0.6);
        assert.equal(vEnd.finished, true, 'already having a full blast must skip full step');
        assert.equal(vEnd.step, null);
    }
});

/* ============================================================
   3. 不動 60 秒無雜訊、首次引爆後 bloom 結束前無雜訊、之後正常進場
   ============================================================ */
test('3. idle Stage 1 player sees zero noise for 60s; no noise before bloom ends; noise spawns normally afterward', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);
    el('start').click();
    h.frame(1, 0);

    // 60 full seconds idle -> zero noise, zero hits, still teaching move
    h.frame(60 * 60, 1000 / 60);
    const g = h.currentGame();
    assert.equal(g.state, 'running');
    assert.ok(g.time >= 59.9, `expected >= 60s elapsed, got ${g.time}`);
    assert.equal(g.noise.length, 0, 'idle player must have zero noise during 60s');
    assert.equal(g.hits, 0);
    assert.ok(g.timers.drift >= Coach.DRIFT_FLOOR - 1e-6, 'timers.drift must stay >= 1.5s while holding');
    assert.equal(h.snapshot().coach, 'move');

    // Move, collect, blast -> enters bloom
    g.charge = 4;
    g.setMove(-1, 0);
    for (let i = 0; i < 180 && g.flowers.length === 0; i++) {
        h.frame(1, 1000 / 60);
    }
    assert.ok(g.flowers.length >= 1, 'player should have blasted on mirror line');
    g.setMove(0, 0);

    for (let i = 0; i < 90 && h.snapshot().coach !== 'bloom'; i++) {
        h.frame(1, 1000 / 60);
    }
    assert.equal(h.snapshot().coach, 'bloom');
    assert.equal(el('bloom-stat').dataset.coach, 'true');
    assert.equal(g.noise.length, 0, 'no noise may spawn when entering bloom');

    // Stay through 3.4s of bloom -> still zero noise and no checkmark
    h.frame(Math.floor(3.4 * 60), 1000 / 60);
    assert.equal(h.snapshot().coach, 'bloom');
    assert.equal(el('coach').dataset.done, 'false');
    assert.equal(g.noise.length, 0, 'no noise may spawn before bloom finishes');

    // Finish bloom (+0.15s) -> advances directly without checkmark, hides while waiting for noise
    h.frame(12, 1000 / 60);
    assert.equal(h.snapshot().coach, null);
    assert.equal(el('coach').hidden, true);
    assert.equal(el('bloom-stat').dataset.coach, 'false');

    // Within 2.5s after bloom finishes, drift noise spawns and triggers noise step
    let sawNoiseStep = false;
    for (let i = 0; i < 160; i++) {
        h.frame(1, 1000 / 60);
        if (h.snapshot().coach === 'noise') {
            sawNoiseStep = true;
            break;
        }
    }
    assert.equal(sawNoiseStep, true, 'noise must arrive normally after bloom finishes and activate noise step');
    assert.ok(g.noise.length > 0);
    assert.equal(el('coach').hidden, false);
    assert.equal(el('coach-tag').textContent, '教學 5/6');
    assert.equal(el('coach-text').textContent, '別撞到雜訊！等它靠近鏡線再引爆');
});

/* ============================================================
   4. 未過關第 1 關有教學；過關後預設沒有、按「看教學」才有；第 2-12 關與無盡沒有
   ============================================================ */
test('4. tutorial activation: uncleared Stage 1 on, cleared Stage 1 off unless 看教學 clicked, Stages 2..12 & endless off', () => {
    {
        const h = setupPage();
        const el = id => h.elements.get(id);
        assert.equal(el('overlay-coach').hidden, true);
        assert.equal(h.snapshot().coach, null);
        el('start').click();
        assert.equal(h.snapshot().coach, 'move');
        assert.equal(el('coach').hidden, false);
    }

    {
        const h = setupPage({ saved: makeClearedSave(1) });
        const el = id => h.elements.get(id);
        assert.equal(el('overlay-coach').hidden, false);

        el('start').click();
        assert.equal(h.snapshot().coach, null);
        assert.equal(el('coach').hidden, true);

        el('menu-toggle').click();
        h.levelButtons()[0].click();
        assert.equal(el('overlay-coach').hidden, false);
        el('overlay-coach').click();
        assert.equal(h.snapshot().state, 'running');
        assert.equal(h.snapshot().coach, 'move');
        assert.equal(el('coach').hidden, false);

        h.frame(20, 1000 / 60);
        h.key('keydown', 'KeyR');
        assert.equal(h.snapshot().coach, 'move');
        assert.equal(el('coach').hidden, false);

        const g = h.currentGame();
        g.hp = 1;
        g.invuln = 0;
        g.noise.push({ id: 99, kind: 'drift', x: g.p.x, y: g.p.y, vx: 0, vy: 0, r: 13, warn: 0 });
        h.frame(2, 1000 / 60);
        assert.equal(h.snapshot().state, 'lost');
        assert.equal(el('coach').hidden, true);
        assert.equal(el('overlay-coach').hidden, true);
        el('start').click();
        assert.equal(h.snapshot().coach, 'move');

        const g2 = h.currentGame();
        g2.bloom = g2.level.goal;
        h.frame(2, 1000 / 60);
        assert.equal(h.snapshot().state, 'cleared');
        assert.equal(h.snapshot().coach, null);
        assert.equal(el('coach').hidden, true);
        h.frame(80, 1000 / 60);
        assert.equal(el('overlay-coach').hidden, true);
        el('overlay-retry').click();
        assert.equal(h.snapshot().state, 'running');
        assert.equal(h.snapshot().coach, null);
        assert.equal(el('coach').hidden, true);
    }

    {
        const h = setupPage({ saved: makeClearedSave(12) });
        const el = id => h.elements.get(id);
        for (let idx = 1; idx < LEVELS.length; idx++) {
            el('menu-toggle').click();
            h.levelButtons()[idx].click();
            assert.equal(el('overlay-coach').hidden, true);
            el('start').click();
            h.frame(5, 1000 / 60);
            assert.equal(h.snapshot().coach, null);
            assert.equal(el('coach').hidden, true);
        }
        el('menu-toggle').click();
        el('endless-card').click();
        assert.equal(el('overlay-coach').hidden, true);
        el('start').click();
        h.frame(5, 1000 / 60);
        assert.equal(h.snapshot().coach, null);
        assert.equal(el('coach').hidden, true);
    }
});

test('4b. fresh save (Stage 1 uncleared) selecting Stage 2 directly keeps #coach hidden, snapshot().coach null, and timers.drift untouched', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    // Fresh save unlocks Stages 1 and 2; jump directly to Stage 2 without clearing Stage 1
    el('menu-toggle').click();
    h.levelButtons()[1].click();
    assert.equal(h.snapshot().levelIndex, 1);
    assert.equal(el('overlay-coach').hidden, true);

    el('start').click();
    assert.equal(h.snapshot().state, 'running');
    assert.equal(el('coach').hidden, true, '#coach must stay hidden on Stage 2 even when Stage 1 is uncleared');
    assert.equal(h.snapshot().coach, null, 'snapshot().coach must be null on Stage 2 even when Stage 1 is uncleared');

    const pure = new E.Game(LEVELS[1]);
    pure.start();
    const g = h.currentGame();
    h.frame(1, 0);

    let sawBelowFloor = false;
    for (let i = 0; i < 60 * 10 && g.state === 'running'; i++) {
        pure.update(1 / 60);
        pure.drain();
        h.frame(1, 1000 / 60);
        assert.equal(el('coach').hidden, true);
        assert.equal(h.snapshot().coach, null);
        assert.equal(g.timers.drift, pure.timers.drift, 'Stage 2 timers.drift must match pure engine untouched');
        if (g.timers.drift < Coach.DRIFT_FLOOR) sawBelowFloor = true;
    }
    assert.equal(sawBelowFloor, true, 'Stage 2 timers.drift should naturally drop below 1.5s without clamping');
});

/* ============================================================
   5. 無教學時 timers.drift 不被改動，過關重播時間與分數與純引擎完全一致
   ============================================================ */
test('5. without tutorial, timers.drift is untouched and Stage 1 replay matches pure engine time & score exactly', () => {
    const { log } = REPLAYS[1];

    const pure = new E.Game(LEVELS[0]);
    pure.start();
    let pNext = 0;
    let pCount = 0;
    const pureOrigStep = pure.step.bind(pure);
    pure.step = dt => {
        while (pNext < log.length && log[pNext][0] === pCount) {
            pure.setMove(log[pNext][1], log[pNext][2]);
            pNext++;
        }
        pCount++;
        pureOrigStep(dt);
    };
    const pureDrifts = [];
    for (let i = 0; i < 60 * 160 && pure.state === 'running'; i++) {
        pure.update(1 / 60);
        pure.drain();
        pureDrifts.push(pure.timers.drift);
    }
    assert.equal(pure.state, 'cleared');

    const h = setupPage({ saved: makeClearedSave(1) });
    h.elements.get('start').click();
    const g = h.currentGame();
    let next = 0;
    let count = 0;
    const origStep = g.step.bind(g);
    g.step = dt => {
        while (next < log.length && log[next][0] === count) {
            g.setMove(log[next][1], log[next][2]);
            next++;
        }
        count++;
        origStep(dt);
    };
    h.frame(1, 0);
    const pageDrifts = [];
    for (let i = 0; i < 60 * 160 && h.snapshot().state === 'running'; i++) {
        h.frame(1, 1000 / 60);
        pageDrifts.push(g.timers.drift);
    }

    assert.equal(h.snapshot().state, 'cleared');
    assert.equal(h.snapshot().coach, null);
    assert.equal(g.time, pure.time);
    assert.equal(g.score, pure.score);
    assert.equal(g.stars, pure.stars);
    assert.equal(g.hits, pure.hits);
    assert.equal(g.fullBlasts, pure.fullBlasts);
    assert.deepEqual(pageDrifts, pureDrifts);
});

/* ============================================================
   6. 暫停、開選單、重試、失敗、過關、換關、換模式後沒有殘留
   ============================================================ */
test('6. no tutorial residue on pause, drawer open, retry, loss, clear, stage switch, or mode switch', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    el('start').click();
    h.frame(1, 0);
    const g = h.currentGame();
    g.charge = 4;
    g.setMove(-1, 0);
    for (let i = 0; i < 180 && h.snapshot().coach !== 'bloom'; i++) h.frame(1, 1000 / 60);
    g.setMove(0, 0);
    assert.equal(h.snapshot().coach, 'bloom');
    assert.equal(el('coach').hidden, false);
    assert.equal(el('bloom-stat').dataset.coach, 'true');

    const tBeforePause = g.time;
    h.key('keydown', 'KeyP');
    assert.equal(h.snapshot().state, 'paused');
    assert.equal(h.snapshot().coach, null);
    assert.equal(el('coach').hidden, true);
    assert.equal(el('bloom-stat').dataset.coach, 'false');
    assert.equal(el('overlay-coach').hidden, true);
    h.frame(300, 1000 / 60);
    h.key('keydown', 'KeyP');
    assert.equal(g.time, tBeforePause);
    assert.equal(h.snapshot().coach, 'bloom');
    assert.equal(el('coach').hidden, false);
    assert.equal(el('bloom-stat').dataset.coach, 'true');

    el('menu-toggle').click();
    assert.equal(h.snapshot().drawerOpen, true);
    assert.equal(h.snapshot().coach, null);
    assert.equal(el('coach').hidden, true);
    assert.equal(el('bloom-stat').dataset.coach, 'false');
    el('drawer-close').click();
    assert.equal(h.snapshot().coach, 'bloom');
    assert.equal(el('coach').hidden, false);

    h.key('keydown', 'KeyR');
    assert.equal(h.snapshot().coach, 'move');
    assert.equal(el('coach').hidden, false);
    assert.equal(el('coach').dataset.done, 'false');
    assert.equal(el('bloom-stat').dataset.coach, 'false');

    el('menu-toggle').click();
    h.levelButtons()[1].click();
    assert.equal(h.snapshot().levelIndex, 1);
    assert.equal(h.snapshot().coach, null);
    assert.equal(el('coach').hidden, true);
    assert.equal(el('bloom-stat').dataset.coach, 'false');

    const h2 = setupPage({ saved: makeClearedSave(4) });
    const el2 = id => h2.elements.get(id);
    el2('overlay-coach').click();
    assert.equal(h2.snapshot().coach, 'move');
    el2('menu-toggle').click();
    el2('endless-card').click();
    assert.equal(h2.snapshot().mode, 'endless');
    assert.equal(h2.snapshot().coach, null);
    assert.equal(el2('coach').hidden, true);
    assert.equal(el2('bloom-stat').dataset.coach, 'false');
    el2('menu-toggle').click();
    h2.levelButtons()[0].click();
    el2('start').click();
    assert.equal(h2.snapshot().coach, null);
    assert.equal(el2('coach').hidden, true);
});

/* ============================================================
   7. coach.js 與 renderer.render 皆不改動 game；無 coach 時零額外繪圖；full 滿格沿用 blast 標示；標籤不出界且螢幕字級 >= 11px
   ============================================================ */
test('7. coach.js and renderer.render are read-only; no-coach render identical; full@12 reuses blast marker; labels inside disc >= 11px', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = E;
    globalThis.CashArcadeFX = loadArcadeFx();

    try {
        const g = new E.Game(LEVELS[0]);
        g.start();
        g.lights = [
            { id: 10, x: 180, y: 120, life: 8, ring: 0 },
            { id: 11, x: -70, y: 110, life: 8, ring: 0 },
            { id: 12, x: 50, y: 90, life: 8, ring: 0 },
            { id: 13, x: 240, y: -180, life: 8, ring: 0 },
        ];
        g.noise = [
            { id: 20, kind: 'drift', x: 140, y: -60, vx: -30, vy: 20, r: 13, warn: 0 },
            { id: 21, kind: 'drift', x: 306, y: 10, vx: -40, vy: 0, r: 13, warn: 0.4 },
        ];
        const coach = Coach.create(g);

        const beforeCoach = gameSnapshot(g);
        const viewMove = coach.update(g, [], 0.1);
        assert.equal(gameSnapshot(g), beforeCoach, 'coach.update must not mutate game');

        const blastTargets = { axis: g.axis, mirrors: 1, player: g.copies[0], copies: g.copies.slice(1) };
        const views = [
            viewMove,
            { ...viewMove, step: 'gather', marker: 'gather', targets: { lights: g.lights.slice(0, 3) } },
            { ...viewMove, step: 'blast', marker: 'blast', targets: blastTargets },
            { ...viewMove, step: 'bloom', marker: null, bloomHighlight: true, targets: null },
            { ...viewMove, step: 'noise', marker: 'noise', targets: { noise: g.noise } },
            { ...viewMove, step: 'full', marker: null, targets: null },
            { ...viewMove, step: 'full', marker: 'blast', fullReady: true, targets: blastTargets },
        ];

        const recordOps = coachOpt => {
            const rec = createRecordingCanvas(640);
            const r = new R.Renderer(rec.canvas);
            const snapBefore = gameSnapshot(g);
            const opts = { theme: 'dark', reducedMotion: false, dt: 0 };
            if (coachOpt !== undefined) opts.coach = coachOpt;
            r.render(g, opts);
            rec.assertBalanced();
            assert.equal(gameSnapshot(g), snapBefore, 'renderer must not mutate game');
            return rec.ops;
        };

        const baselineOps = recordOps(undefined);
        assert.deepEqual(recordOps(null), baselineOps, 'coach: null must emit identical draw calls');
        assert.deepEqual(recordOps({ ...viewMove, visible: false }), baselineOps, 'hidden coach must emit identical draw calls');

        // full without 12 charge emits same calls as baseline; full at 12 charge matches blast marker calls exactly!
        const blastOps = recordOps(views[2]);
        const fullChargingOps = recordOps(views[5]);
        const fullReadyOps = recordOps(views[6]);
        assert.deepEqual(fullChargingOps, baselineOps, 'full step below 12 charge must not draw extra indicators');
        assert.deepEqual(fullReadyOps, blastOps, 'full step at 12 charge must draw exact same mirror & arrow indicators as blast');

        for (const cv of views) {
            const ops = recordOps(cv);
            if (cv.step === 'move') {
                const texts = ops.filter(o => o.type === 'fillText').map(o => o.text);
                assert.ok(texts.includes('你') && texts.includes('分身'));
            } else if (cv.step === 'gather') {
                assert.ok(ops.length > baselineOps.length);
            } else if (cv.step === 'blast') {
                assert.ok(ops.length > baselineOps.length);
            } else if (cv.step === 'noise') {
                const dashedArcs = ops.filter(o => o.type === 'arc' && o.lineDash.length > 0 && o.strokeStyle === R.PALETTES.dark.dangerRing);
                assert.ok(dashedArcs.length >= 2);
            }
        }

        const rimPositions = [
            { x: 288, y: 0 },
            { x: -288, y: 0 },
            { x: 0, y: -288 },
            { x: 0, y: 288 },
            { x: 203, y: -203 },
            { x: -203, y: 203 },
        ];
        for (const cssW of [351, 359, 374, 640, 744, 776, 1056]) {
            const rec = createRecordingCanvas(cssW);
            const r = new R.Renderer(rec.canvas);
            for (const pos of rimPositions) {
                g.p.x = pos.x;
                g.p.y = pos.y;
                rec.ops.length = 0;
                const mv = coach.view(g);
                r.render(g, { theme: 'dark', reducedMotion: false, dt: 0, coach: mv });
                const labelOps = rec.ops.filter(o => o.type === 'fillText' && (o.text === '你' || o.text === '分身'));
                assert.equal(labelOps.length, 2);
                for (const op of labelOps) {
                    const m = op.font.match(/(\d+)px/);
                    assert.ok(m);
                    const logicalPx = Number(m[1]);
                    const screenPx = logicalPx * (cssW / R.WIDTH);
                    assert.ok(screenPx >= 11, `screen font ${screenPx.toFixed(2)}px < 11px at width=${cssW}`);
                    const chars = [...op.text].length;
                    const hw = logicalPx * (0.55 * chars + 0.08);
                    const hh = logicalPx * 0.58;
                    const maxCorner = Math.hypot(Math.abs(op.x) + hw, Math.abs(op.y) + hh);
                    assert.ok(maxCorner <= E.R, `label "${op.text}" escapes disc (r=${maxCorner.toFixed(1)})`);
                }
            }
        }
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});

/* ============================================================
   8. 觸控與鍵盤文字不同；步驟更換、「撞到了」、「滿了」寫入 #live，n / 3 與 n / 12 數字變化不會
   ============================================================ */
test('8. touch vs keyboard move copy differs; #live announces step changes, 撞到了, and 滿了, but ignores n / 3 and n / 12 count changes', () => {
    const hKb = setupPage({ coarse: false });
    hKb.elements.get('start').click();
    assert.equal(hKb.elements.get('coach-text').textContent, '用方向鍵或 WASD 移動，鏡子裡的你會一起動');

    const hTouch = setupPage({ coarse: true });
    hTouch.elements.get('start').click();
    assert.equal(hTouch.elements.get('coach-text').textContent, '在畫面上拖曳，鏡子裡的你會一起動');
    assert.notEqual(hKb.elements.get('coach-text').textContent, hTouch.elements.get('coach-text').textContent);

    const el = id => hKb.elements.get(id);
    const g = hKb.currentGame();
    hKb.frame(1, 0);
    const liveAfterMove = hKb.liveWrites.length;
    assert.ok(liveAfterMove >= 1);
    assert.match(el('live').textContent, /用方向鍵或 WASD 移動/);

    // Complete move -> enters gather
    g.p.x += 90;
    hKb.frame(80, 1000 / 60);
    assert.equal(hKb.snapshot().coach, 'gather');
    const liveAtGather = hKb.liveWrites.length;
    assert.ok(liveAtGather > liveAfterMove);
    assert.match(el('live').textContent, /靠近光就能收集，分身也能撿/);
    assert.doesNotMatch(el('live').textContent, /\d\s*\/\s*3/);

    // gather count 1 -> 2 -> 3 must NOT write to #live
    for (const n of [1, 2, 3]) {
        g.charge = n;
        hKb.frame(2, 1000 / 60);
        assert.match(el('coach-text').textContent, new RegExp(`${n}\\s*/\\s*3$`));
        assert.equal(hKb.liveWrites.length, liveAtGather, `gather ${n} / 3 change must not write to #live`);
    }

    // Advance to blast -> writes #live
    hKb.frame(80, 1000 / 60);
    assert.equal(hKb.snapshot().coach, 'blast');
    const liveAtBlast = hKb.liveWrites.length;
    assert.ok(liveAtBlast > liveAtGather);
    assert.match(el('live').textContent, /走到中間的鏡線/);

    // Blast -> bloom -> noise
    g.setMove(-1, 0);
    for (let i = 0; i < 180 && hKb.snapshot().coach !== 'bloom'; i++) hKb.frame(1, 1000 / 60);
    g.setMove(0, 0);
    assert.equal(hKb.snapshot().coach, 'bloom');
    for (let i = 0; i < 360 && hKb.snapshot().coach !== 'noise'; i++) hKb.frame(1, 1000 / 60);
    assert.equal(hKb.snapshot().coach, 'noise');
    const liveAtNoise = hKb.liveWrites.length;
    assert.match(el('live').textContent, /別撞到雜訊/);

    // Hurt during noise -> MUST write 「撞到了！少一顆心，能量減半」 to #live!
    g.invuln = 0;
    g.hp = 3;
    g.noise = [{ id: 88, kind: 'drift', x: g.p.x, y: g.p.y, vx: 0, vy: 0, r: 13, warn: 0 }];
    hKb.frame(2, 1000 / 60);
    assert.equal(hKb.snapshot().coach, 'noise');
    assert.equal(el('coach-text').textContent, '撞到了！少一顆心，能量減半');
    assert.ok(hKb.liveWrites.length > liveAtNoise, 'hurt replacement text must announce via #live');
    assert.match(el('live').textContent, /撞到了！少一顆心，能量減半/);

    // Wait 2s hurt message -> enters full -> writes #live without n / 12
    g.noise = [];
    g.charge = 0;
    hKb.frame(130, 1000 / 60);
    assert.equal(hKb.snapshot().coach, 'full');
    const liveAtFull = hKb.liveWrites.length;
    assert.match(el('live').textContent, /存滿再引爆，花更大還能補心/);
    assert.doesNotMatch(el('live').textContent, /\d\s*\/\s*12/);

    // full count 1..11 must NOT write to #live
    for (const n of [1, 5, 11]) {
        g.charge = n;
        g.noise = [];
        hKb.frame(2, 1000 / 60);
        assert.match(el('coach-text').textContent, new RegExp(`${n}\\s*/\\s*12$`));
        assert.equal(hKb.liveWrites.length, liveAtFull, `full ${n} / 12 change must not write to #live`);
    }

    // Reach 12 -> MUST write 「滿了！走到鏡線引爆」 to #live!
    g.charge = 12;
    g.noise = [];
    hKb.frame(2, 1000 / 60);
    assert.equal(el('coach-text').textContent, '滿了！走到鏡線引爆');
    assert.ok(hKb.liveWrites.length > liveAtFull, 'reaching 12 charge must announce 滿了 via #live');
    assert.match(el('live').textContent, /滿了！走到鏡線引爆/);
});

/* ============================================================
   9. 減少動態時標示亮度固定
   ============================================================ */
test('9. reducedMotion holds tutorial indicator brightness strictly constant', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = E;
    globalThis.CashArcadeFX = loadArcadeFx();

    try {
        const g = new E.Game(LEVELS[0]);
        g.start();
        g.lights = [{ id: 1, x: 120, y: 60, life: 8, ring: 0 }];
        g.noise = [{ id: 2, kind: 'drift', x: 140, y: -60, vx: -30, vy: 0, r: 13, warn: 0 }];

        const coach = Coach.create(g);
        const normalPulses = [];
        const reducedPulses = [];
        for (let i = 0; i < 4; i++) {
            normalPulses.push(coach.view(g, { reducedMotion: false }).pulse);
            reducedPulses.push(coach.view(g, { reducedMotion: true }).pulse);
            coach.update(g, [], 0.3);
        }
        assert.ok(Math.max(...normalPulses) - Math.min(...normalPulses) > 0.8);
        assert.equal(new Set(reducedPulses).size, 1);

        for (const [step, marker] of [['gather', 'gather'], ['blast', 'blast'], ['noise', 'noise'], ['full', 'blast']]) {
            const sample = (reduced, pulse) => {
                const rec = createRecordingCanvas(640);
                const r = new R.Renderer(rec.canvas);
                const cv = {
                    visible: true,
                    step,
                    marker,
                    pulse,
                    targets: marker === 'gather'
                        ? { lights: g.lights }
                        : marker === 'blast'
                            ? { axis: g.axis, mirrors: 1, player: g.copies[0], copies: g.copies.slice(1) }
                            : { noise: g.noise },
                };
                r.render(g, { theme: 'dark', reducedMotion: reduced, dt: 0, coach: cv });
                return rec.ops
                    .filter(o => o.type === 'stroke' || o.type === 'arc')
                    .map(o => `${o.type}:${o.strokeStyle}:${o.globalAlpha.toFixed(4)}:${(o.r || 0).toFixed(2)}`);
            };

            assert.notDeepEqual(sample(false, 0.0), sample(false, 1.0), `normal mode ${step}/${marker} should breathe`);
            assert.deepEqual(sample(true, 0.0), sample(true, 1.0), `reducedMotion ${step}/${marker} brightness must stay constant`);
        }
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});
