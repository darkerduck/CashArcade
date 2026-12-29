// 鏡花六影 SIXFOLD：行為回歸守護測試（涵蓋階段 4 稽核找出的 26 項測試缺口）。
// 只驗證玩家看得到的行為、引擎公開狀態、DOM 反應與假 canvas 繪圖呼叫，不依賴原始碼文字或私有欄位名稱。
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
const { LEVELS } = require('../sixfold/levels.js');
const Endless = require('../sixfold/endless.js');
const S = require('../sixfold/storage.js');
const Score = require('../sixfold/score.js');
const R = require('../sixfold/renderer.js');
const B = require('../sixfold/bouquet.js');

const TAU = Math.PI * 2;
const namedLevel = name => LEVELS.find(l => l.name === name);
const quietLevel = (level, extra = {}) => ({
    ...level,
    light: { max: 0, every: 999 },
    ring: 9999,
    calm: 9999,
    seek: { every: [9999, 9999], cap: 0 },
    gem: undefined,
    sweep: undefined,
    twin: undefined,
    ...extra,
});
const close = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, msg || `預期 ${a} ≈ ${b}（誤差上限 ${eps}）`);

function loadArcadeFx() {
    const box = {};
    vm.createContext(box);
    vm.runInContext(read('arcade-fx.js'), box, { filename: 'arcade-fx.js' });
    return box.CashArcadeFX;
}

/* ---------------- 假 Canvas 錄製器（支援有／無 drawImage 兩種路徑） ---------------- */

function mulMatrix(m1, m2) {
    const [a1, b1, c1, d1, e1, f1] = m1;
    const [a2, b2, c2, d2, e2, f2] = m2;
    return [
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * e2 + c1 * f2 + e1,
        b1 * e2 + d1 * f2 + f1,
    ];
}

function applyPoint(m, x, y) {
    return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

function matrixScale(m) {
    return Math.hypot(m[0], m[1]);
}

function createRecordingCanvas({ withDrawImage = true, width = 640, height = 640 } = {}) {
    const ops = [];
    const liveOps = [];
    const stack = [];
    let path = [];
    let state = {
        fillStyle: '#000000',
        strokeStyle: '#000000',
        lineWidth: 1,
        lineCap: 'butt',
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        shadowColor: 'transparent',
        shadowBlur: 0,
        font: '',
        textAlign: 'start',
        textBaseline: 'alphabetic',
        lineDash: [],
        matrix: [1, 0, 0, 1, 0, 0],
    };

    const snapState = () => ({
        ...state,
        lineDash: [...state.lineDash],
        matrix: [...state.matrix],
    });
    const clonePath = () => path.map(seg => ({ ...seg }));
    const pushOp = entry => {
        ops.push(entry);
        liveOps.push(entry);
    };

    const grad = { addColorStop() {} };
    const ctx = {
        save() { stack.push(snapState()); },
        restore() {
            assert.ok(stack.length > 0, 'ctx.restore 呼叫次數超過 ctx.save');
            state = stack.pop();
        },
        setTransform(a, b, c, d, e, f) { state.matrix = [a, b, c, d, e, f]; },
        transform(a, b, c, d, e, f) { state.matrix = mulMatrix(state.matrix, [a, b, c, d, e, f]); },
        translate(tx, ty) { state.matrix = mulMatrix(state.matrix, [1, 0, 0, 1, tx, ty]); },
        scale(sx, sy) {
            state.matrix = mulMatrix(state.matrix, [sx, 0, 0, sy, 0, 0]);
            pushOp({ type: 'scale', sx, sy, state: snapState() });
        },
        rotate(rad) {
            const cs = Math.cos(rad), sn = Math.sin(rad);
            state.matrix = mulMatrix(state.matrix, [cs, sn, -sn, cs, 0, 0]);
            pushOp({ type: 'rotate', angle: rad, state: snapState() });
        },
        setLineDash(arr) { state.lineDash = Array.isArray(arr) ? [...arr] : []; },
        getLineDash() { return [...state.lineDash]; },
        beginPath() { path = []; },
        closePath() { path.push({ op: 'closePath' }); },
        moveTo(x, y) { path.push({ op: 'moveTo', x, y }); },
        lineTo(x, y) { path.push({ op: 'lineTo', x, y }); },
        arc(x, y, r, s, e, ccw = false) { path.push({ op: 'arc', x, y, r, s, e, ccw: Boolean(ccw) }); },
        ellipse(x, y, rx, ry, rot, s, e, ccw = false) {
            path.push({ op: 'ellipse', x, y, rx, ry, rot, s, e, ccw: Boolean(ccw) });
        },
        quadraticCurveTo(cpx, cpy, x, y) { path.push({ op: 'quadraticCurveTo', cpx, cpy, x, y }); },
        clip() { pushOp({ type: 'clip', path: clonePath(), state: snapState() }); },
        stroke() { pushOp({ type: 'stroke', path: clonePath(), state: snapState() }); },
        fill() { pushOp({ type: 'fill', path: clonePath(), state: snapState() }); },
        fillRect(x, y, w, h) { pushOp({ type: 'fillRect', x, y, w, h, state: snapState() }); },
        clearRect(x, y, w, h) {
            liveOps.length = 0;
            ops.push({ type: 'clearRect', x, y, w, h, state: snapState() });
        },
        fillText(text, x, y) { pushOp({ type: 'fillText', text, x, y, state: snapState() }); },
        strokeText(text, x, y) { pushOp({ type: 'strokeText', text, x, y, state: snapState() }); },
        createRadialGradient() { return grad; },
        createLinearGradient() { return grad; },
    };

    if (withDrawImage) {
        ctx.drawImage = (img, ...args) => {
            pushOp({ type: 'drawImage', img, args, state: snapState() });
        };
    }

    for (const prop of [
        'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap',
        'globalAlpha', 'globalCompositeOperation', 'shadowColor', 'shadowBlur',
        'font', 'textAlign', 'textBaseline',
    ]) {
        Object.defineProperty(ctx, prop, {
            get() { return state[prop]; },
            set(v) { state[prop] = v; },
            enumerable: true,
        });
    }

    const canvas = {
        width,
        height,
        clientWidth: width,
        getContext: kind => (kind === '2d' ? ctx : null),
        getBoundingClientRect: () => ({ width, height, left: 0, top: 0 }),
    };

    return {
        canvas,
        ctx,
        ops,
        liveOps,
        clearOps() { ops.length = 0; liveOps.length = 0; },
        assertBalanced() { assert.equal(stack.length, 0, '繪製結束後 save / restore 必須成對平衡'); },
    };
}

function withRenderEnv(withDrawImage, fn) {
    const origEngine = globalThis.SixfoldEngine;
    const origEndless = globalThis.SixfoldEndless;
    const origRenderer = globalThis.SixfoldRenderer;
    const origBouquet = globalThis.SixfoldBouquet;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;

    const offscreenMap = new WeakMap();
    globalThis.SixfoldEngine = E;
    globalThis.SixfoldEndless = Endless;
    globalThis.SixfoldRenderer = R;
    globalThis.SixfoldBouquet = B;
    globalThis.CashArcadeFX = loadArcadeFx();
    globalThis.document = withDrawImage
        ? {
            createElement(tag) {
                if (String(tag).toLowerCase() === 'canvas') {
                    const rec = createRecordingCanvas({ withDrawImage: true, width: 0, height: 0 });
                    offscreenMap.set(rec.canvas, rec);
                    return rec.canvas;
                }
                return {};
            },
        }
        : undefined;

    try {
        const surface = createRecordingCanvas({ withDrawImage, width: R.WIDTH, height: R.HEIGHT });
        const renderer = new R.Renderer(surface.canvas);
        return fn({ surface, renderer, offscreenMap });
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.SixfoldEndless = origEndless;
        globalThis.SixfoldRenderer = origRenderer;
        globalThis.SixfoldBouquet = origBouquet;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }
}

/* 從錄製的繪圖呼叫抽出幾何資訊（不碰任何 renderer 私有欄位，有／無 drawImage 皆適用） */

function discPoint(matrix, x, y) {
    const pt = applyPoint(matrix, x, y);
    return { x: pt.x - R.CENTER, y: pt.y - R.CENTER };
}

function collectDangerRings(ops, offscreenMap, pal) {
    const found = [];
    for (const op of ops) {
        if (op.type === 'stroke' && op.state.strokeStyle === pal.dangerRing) {
            for (const seg of op.path) {
                if (seg.op === 'arc' && Math.abs(seg.r - (E.BODY + 11)) < 0.5) {
                    const c = discPoint(op.state.matrix, seg.x, seg.y);
                    found.push({ x: c.x, y: c.y, r: seg.r, via: 'direct' });
                }
            }
        } else if (op.type === 'drawImage') {
            const off = offscreenMap.get(op.img);
            if (!off) continue;
            const hasDangerArc = off.liveOps.some(
                sub => sub.type === 'stroke'
                    && sub.state.strokeStyle === pal.dangerRing
                    && sub.path.some(seg => seg.op === 'arc' && Math.abs(seg.r - (E.BODY + 11)) < 0.5)
            );
            if (hasDangerArc && op.args.length >= 4) {
                const [dx, dy, dw, dh] = op.args;
                const c = discPoint(op.state.matrix, dx + dw * 0.5, dy + dh * 0.5);
                found.push({ x: c.x, y: c.y, r: E.BODY + 11, via: 'drawImage' });
            }
        }
    }
    return found;
}

function collectPetalDraws(ops, offscreenMap, pal) {
    const petalColors = new Set(pal.petals);
    const found = [];
    for (const op of ops) {
        if (op.type === 'stroke' && op.state.globalCompositeOperation === 'screen' && petalColors.has(op.state.strokeStyle)) {
            found.push({ scale: matrixScale(op.state.matrix), alpha: op.state.globalAlpha, via: 'direct' });
        } else if (op.type === 'drawImage') {
            const off = offscreenMap.get(op.img);
            if (!off) continue;
            const hasPetals = off.liveOps.some(
                sub => sub.type === 'stroke'
                    && sub.state.globalCompositeOperation === 'screen'
                    && petalColors.has(sub.state.strokeStyle)
            );
            if (hasPetals) {
                found.push({ scale: matrixScale(op.state.matrix), alpha: op.state.globalAlpha, via: 'drawImage' });
            }
        }
    }
    return found;
}

function collectLineStrokes(ops) {
    const lines = [];
    for (const op of ops) {
        if (op.type !== 'stroke') continue;
        if (op.path.length === 2 && op.path[0].op === 'moveTo' && op.path[1].op === 'lineTo') {
            const p0 = discPoint(op.state.matrix, op.path[0].x, op.path[0].y);
            const p1 = discPoint(op.state.matrix, op.path[1].x, op.path[1].y);
            lines.push({ p0, p1, strokeStyle: op.state.strokeStyle, lineWidth: op.state.lineWidth, lineDash: op.state.lineDash });
        }
    }
    return lines;
}

function collectTrianglesNearRadius(ops, targetR, tolerance = 10) {
    const triangles = [];
    for (const op of ops) {
        if (op.type !== 'fill') continue;
        let current = [];
        for (const seg of op.path) {
            if (seg.op === 'moveTo') {
                current = [discPoint(op.state.matrix, seg.x, seg.y)];
            } else if (seg.op === 'lineTo') {
                current.push(discPoint(op.state.matrix, seg.x, seg.y));
            } else if (seg.op === 'closePath') {
                if (current.length === 3) {
                    const radii = current.map(pt => Math.hypot(pt.x, pt.y));
                    if (radii.every(rad => Math.abs(rad - targetR) <= tolerance)) {
                        triangles.push({ vertices: current, fillStyle: op.state.fillStyle });
                    }
                }
                current = [];
            }
        }
    }
    return triangles;
}

function collectCopyPositions(ops, offscreenMap, pal) {
    const copies = [];
    for (const op of ops) {
        if (op.type === 'stroke' && op.state.strokeStyle === pal.copy) {
            for (const seg of op.path) {
                if (seg.op === 'arc' && Math.abs(seg.r - (E.BODY + 0.6)) < 0.25) {
                    const c = discPoint(op.state.matrix, seg.x, seg.y);
                    copies.push({ x: c.x, y: c.y, via: 'direct' });
                }
            }
        } else if (op.type === 'drawImage') {
            const off = offscreenMap.get(op.img);
            if (!off) continue;
            const isCopySprite = off.liveOps.some(
                sub => sub.type === 'stroke'
                    && sub.state.strokeStyle === pal.copy
                    && sub.path.some(seg => seg.op === 'arc' && Math.abs(seg.r - (E.BODY + 0.6)) < 0.25)
            );
            if (isCopySprite && op.args.length >= 4) {
                const [dx, dy, dw, dh] = op.args;
                const c = discPoint(op.state.matrix, dx + dw * 0.5, dy + dh * 0.5);
                copies.push({ x: c.x, y: c.y, via: 'drawImage' });
            }
        }
    }
    return copies;
}

/* ---------------- 假瀏覽器頁面環境（參考 tests/sixfold-page.test.mjs） ---------------- */

function makeFourClearSave(extra = {}) {
    const data = S.fresh();
    for (let i = 0; i < 4; i++) {
        data.records[i] = { cleared: true, safe: true, full: false, best: 45 + i, score: 3000 + i * 100 };
    }
    return { ...data, ...extra };
}

function setupPage({ saved = {}, nativeFullscreen = false } = {}) {
    const docEvents = new Map();
    const winEvents = new Map();
    const elements = new Map();
    const audioCalls = [];
    const musicCalls = [];
    const fullscreenCalls = { request: 0, exit: 0 };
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

    const fireDoc = (type, extra = {}) => {
        const ev = { ...extra };
        for (const fn of docEvents.get(type) || []) fn(ev);
        return ev;
    };

    function makeEl(id = '', tag = 'div', className = '') {
        const handlers = new Map();
        const classes = new Set(className.split(/\s+/).filter(Boolean));
        const el = {
            id, tagName: tag.toUpperCase(), className, type: '', isConnected: true,
            hidden: false, disabled: false, checked: false, value: '65',
            width: tag.toLowerCase() === 'canvas' ? 640 : 0,
            height: tag.toLowerCase() === 'canvas' ? 640 : 0,
            clientWidth: tag.toLowerCase() === 'canvas' ? 640 : 0,
            children: [], style: {}, dataset: {}, textContent: '', innerHTML: '', attrs: {},
            inert: false, parent: null,
            classList: {
                add: c => classes.add(c),
                remove: c => classes.delete(c),
                contains: c => classes.has(c),
                toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
            },
            addEventListener(type, fn) { if (!handlers.has(type)) handlers.set(type, []); handlers.get(type).push(fn); },
            fire(type, extra = {}) {
                const ev = { target: this, preventDefault() { this.prevented = true; }, pointerId: 1, button: 0, detail: 1, ...extra };
                for (const fn of handlers.get(type) || []) fn(ev);
                return ev;
            },
            click(extra = {}) { return this.fire('click', extra); },
            getContext: tag.toLowerCase() === 'canvas' ? () => makeMockCtx() : undefined,
            getBoundingClientRect: () => ({ width: 640, height: 640, left: 0, top: 0 }),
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
                    const parts = String(sel).split(',').map(s => s.trim());
                    for (const part of parts) {
                        if (part.includes(' ')) {
                            const [anc, leaf] = part.split(/\s+/);
                            if (cur.matches(leaf)) {
                                let p = cur.parent;
                                while (p) { if (p.matches(anc)) return cur; p = p.parent; }
                            }
                        } else if (cur.matches(part)) {
                            return cur;
                        }
                    }
                    cur = cur.parent;
                }
                return null;
            },
            contains(node) { return node === this || this.children.some(c => c.contains?.(node)); },
            requestFullscreen: async () => {
                fullscreenCalls.request++;
                if (nativeFullscreen) {
                    document.fullscreenElement = el;
                    fireDoc('fullscreenchange');
                }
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
        fullscreenEnabled: true,
        exitFullscreen: async () => {
            fullscreenCalls.exit++;
            document.fullscreenElement = null;
            fireDoc('fullscreenchange');
        },
        createElement: tag => makeEl('', tag),
        getElementById: id => { assert.ok(elements.has(id), `找不到頁面元素 #${id}`); return elements.get(id); },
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
    overlayEl.append(elements.get('start'), elements.get('overlay-retry'), elements.get('overlay-save'), elements.get('overlay-coach'), elements.get('overlay-menu'), elements.get('overlay-fullscreen'));
    hudLayerEl.append(hudControlsEl, elements.get('edge-tab'));
    hudControlsEl.append(elements.get('sound-quick'), elements.get('music-quick'), elements.get('pause'), elements.get('retry-quick'), elements.get('fullscreen'), elements.get('menu-toggle'));
    drawerEl.append(elements.get('drawer-close'), elements.get('endless-card'), elements.get('levels'), elements.get('drawer-resume'), elements.get('retry'), elements.get('sound-toggle'), elements.get('music-toggle'), elements.get('drawer-fullscreen'));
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
        URL: { createObjectURL: () => 'blob:sixfold-guard', revokeObjectURL() {} },
        SixfoldLevels: { LEVELS, CHAPTERS: require('../sixfold/levels.js').CHAPTERS },
        SixfoldEngine: trackedEngine,
        SixfoldEndless: Endless,
        SixfoldScore: Score,
        SixfoldStorage: S,
        CashArcadeFX: loadArcadeFx(),
        SixfoldRenderer: R,
        SixfoldBouquet: B,
        CashArcadeNeon: { apply() {} },
        CashArcadeAudio: {
            create: () => ({
                resume() {},
                play: name => audioCalls.push(name),
                isMuted: () => false,
                musicOutput: () => null,
            }),
        },
        CashArcadeMusic: {
            create: () => Object.fromEntries(
                ['start', 'pause', 'resume', 'wake', 'phase'].map(m => [m, (...a) => musicCalls.push([m, ...a])])
            ),
        },
        matchMedia: () => ({ matches: false, addEventListener() {} }),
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
        const ev = {
            code,
            target: document.activeElement || bodyEl,
            preventDefault() { this.prevented = true; },
            repeat: false,
            ...extra,
        };
        for (const fn of docEvents.get(type) || []) fn(ev);
        return ev;
    };

    const flushTimers = () => {
        for (const [id, t] of [...timers.entries()]) {
            timers.delete(id);
            t.fn();
        }
    };

    frame();
    return {
        elements,
        document,
        audioCalls,
        musicCalls,
        fullscreenCalls,
        frame,
        key,
        fireDoc,
        flushTimers,
        currentGame: () => capturedGames[capturedGames.length - 1],
        snapshot: () => context.SixfoldApp.snapshot(),
    };
}

/* ==========================================================================
   一、規則引擎（sixfold/engine.js）：M01、M02、M05
   ========================================================================== */

test('引爆後給予 0.35 秒無敵保護，避免剛爆開就被身旁雜訊立刻扣血', () => {
    const game = new E.Game(quietLevel(namedLevel('對鏡')));
    game.start();
    Object.assign(game.p, { x: 0, y: 120, vx: 0, vy: 0 });
    game.invuln = 0;
    game.charge = E.MIN_CHARGE;
    game.step(E.STEP);

    assert.equal(game.charge, 0, '站在鏡線上達最低能量應觸發引爆');
    assert.ok(game.invuln >= 0.34, `引爆後應獲得約 0.35 秒無敵保護，實際只有 ${game.invuln.toFixed(4)} 秒`);

    // 等爆炸圈跑完（charge=3 半徑 68，約 0.08 秒結束），此時仍處於 0.35 秒保護窗內
    for (let i = 0; i < 12; i++) game.step(E.STEP);
    assert.equal(game.blasts.length, 0);
    assert.ok(game.invuln > 0.2, '引爆 0.1 秒後無敵保護窗仍應有效');

    game.noise = [{ id: 701, kind: 'drift', x: game.p.x, y: game.p.y, vx: 0, vy: 0, r: 13, warn: 0 }];
    game.step(E.STEP);
    assert.equal(game.hp, E.MAX_HP, '引爆後的無敵保護期間撞到雜訊不應扣血');
    assert.equal(game.hits, 0, '引爆後的無敵保護期間不應計入受傷次數');

    // 等保護時間完全結束後，雜訊就能正常造成傷害
    for (let i = 0; i < 35; i++) game.step(E.STEP);
    assert.equal(game.hp, E.MAX_HP - 1, '引爆無敵保護結束後接觸雜訊應正常扣血');
});

test('觸控拖曳移動速度受上限限制，不會因目標遙遠就瞬間跨越圓盤', () => {
    for (const [start, target] of [
        [{ x: -200, y: 0 }, { x: 200, y: 0 }],
        [{ x: -180, y: -140 }, { x: 180, y: 140 }],
    ]) {
        const game = new E.Game(quietLevel(namedLevel('對鏡')));
        game.start();
        Object.assign(game.p, { ...start, vx: 0, vy: 0 });
        game.setTarget(target.x, target.y);
        game.step(E.STEP);

        const speed = Math.hypot(game.p.vx, game.p.vy);
        const moved = Math.hypot(game.p.x - start.x, game.p.y - start.y);
        assert.ok(speed > 100, '觸控拖曳應帶動玩家往目標移動');
        assert.ok(speed <= 520 + 1e-6, `觸控拖曳速度不得超過上限 520，實際為 ${speed.toFixed(2)}`);
        assert.ok(moved <= 520 * E.STEP + 1e-6, `單步拖曳位移過大（${moved.toFixed(3)}），疑似速度上限失效`);
    }
});

test('非掃光雜訊的殘影接近度 near 隨距離線性遞減，不會永遠固定為 1', () => {
    const game = new E.Game(quietLevel(namedLevel('六影')));
    game.start();
    Object.assign(game.p, { x: 150, y: 50, vx: 0, vy: 0 });
    const c1 = game.copies[1];
    const c2 = game.copies[2];
    const d1 = E.SENSE * 0.5;   // 60 -> near = 0.5
    const d2 = E.SENSE * 0.75;  // 90 -> near = 0.25
    game.noise = [
        { id: 801, kind: 'drift', x: c1.x + d1, y: c1.y, vx: 0, vy: 0, r: 13, warn: 0 },
        { id: 802, kind: 'seek', x: c2.x, y: c2.y + d2, vx: 0, vy: 0, r: 12, warn: 0 },
    ];

    const ghosts = game.ghosts();
    const g1 = ghosts.find(g => g.id === 801 && g.copy === 1);
    const g2 = ghosts.find(g => g.id === 802 && g.copy === 2);
    assert.ok(g1 && g2, '兩個分身附近的雜訊都應產生殘影');
    close(g1.near, 0.5, 1e-6, `距離為感知半徑一半時殘影 near 應為 0.5，實際為 ${g1.near}`);
    close(g2.near, 0.25, 1e-6, `距離為感知半徑 3/4 時殘影 near 應為 0.25，實際為 ${g2.near}`);
    assert.ok(g2.near < g1.near && g1.near < 1, '較遠雜訊的殘影 near 應低於較近者且小於 1');
});

/* ==========================================================================
   二、無盡萬花規則（sixfold/endless.js）：M07、M08、M09、M11
   ========================================================================== */

test('無盡模式同一朵花拖越久熱度會升至 2，讓雜訊出現間隔明顯縮短', () => {
    const game = new Endless.EndlessGame(7);
    game.start();
    const ramp = game.level.ramp;
    assert.equal(game.heat, 0, '開局熱度應為 0');

    // 記錄開局低熱度時的漂流雜訊間隔，並持續推進超過 2 * ramp 記錄高熱度間隔
    const warnTimes = [];
    const totalSec = ramp * 2 + 25;
    for (let s = 0; s < Math.round(totalSec / E.STEP); s++) {
        game.invuln = 10; // 避免中途扣血結束
        game.step(E.STEP);
        for (const ev of game.drain()) {
            if (ev.type === 'warn' && ev.kind === 'drift') warnTimes.push(game.time);
        }
    }

    assert.equal(game.heat, 2, `同一朵花超過兩倍 ramp 時間後熱度應達上限 2，實際為 ${game.heat}`);

    const earlyGaps = [];
    const lateGaps = [];
    for (let i = 1; i < warnTimes.length; i++) {
        const gap = warnTimes[i] - warnTimes[i - 1];
        if (warnTimes[i] < 16) earlyGaps.push(gap);
        if (warnTimes[i - 1] >= ramp * 2 + 1) lateGaps.push(gap);
    }
    assert.ok(earlyGaps.length >= 2 && lateGaps.length >= 3, '前後兩段應各有足夠的雜訊生成樣本');
    const avg = arr => arr.reduce((a, b) => a + b, 0) / arr.length;
    assert.ok(
        avg(lateGaps) < avg(earlyGaps) * 0.72,
        `熱度升至 2 後漂流雜訊平均間隔（${avg(lateGaps).toFixed(2)}s）應明顯短於開局（${avg(earlyGaps).toFixed(2)}s）`
    );
});

test('無盡模式第 13 朵起會轉的鏡子每輪交替反轉旋轉方向', () => {
    const f9 = Endless.flowerAt(8, 7);   // 第 9 朵（三面轉鏡首次出現）
    const f13 = Endless.flowerAt(12, 7); // 第 13 朵（下一輪）
    const f17 = Endless.flowerAt(16, 7); // 第 17 朵（再下一輪）

    assert.ok(Number.isFinite(f9.spin) && f9.spin !== 0, '第 9 朵應為會旋轉的鏡陣');
    assert.equal(f13.spin, -f9.spin, `第 13 朵鏡子旋轉方向（${f13.spin}）應與第 9 朵（${f9.spin}）相反`);
    assert.equal(f17.spin, f9.spin, `第 17 朵鏡子旋轉方向（${f17.spin}）應再反轉回與第 9 朵相同`);
});

test('無盡模式換鏡時舊花環的 ring 標記歸零，不會被新旋轉鏡拉著轉動', () => {
    const game = new Endless.EndlessGame(7);
    game.start();
    // 推進到第 4 朵（index = 3），下一朵（index = 4，第 5 朵）是有旋轉鏡的鏡陣
    for (let i = 0; i < 3; i++) {
        game.bloom = game.level.need;
        game.step(E.STEP);
        game.drain();
    }
    assert.equal(game.index, 3);
    game.lights = [];
    game.addRing();
    assert.ok(game.lights.length > 0 && game.lights.every(l => l.ring > 0), '換鏡前花環光點應具有 ring > 0');
    const beforePos = new Map(game.lights.map(l => [l.id, { x: l.x, y: l.y }]));

    // 觸發換鏡進入第 5 朵（spin = 0.1）
    game.bloom = game.level.need;
    game.step(E.STEP);
    game.drain();
    assert.equal(game.index, 4);
    assert.ok(game.level.spin !== 0, '第 5 朵應具旋轉鏡');

    for (const [id] of beforePos) {
        const l = game.lights.find(item => item.id === id);
        assert.ok(l, '原本的花環光點換鏡後應保留為普通光點');
        assert.equal(l.ring, 0, '換鏡後舊花環光點的 ring 必須歸零');
    }

    // 讓旋轉鏡轉 1 秒，並把玩家停在遠離光點的位置，確認舊花環光點原地不動
    Object.assign(game.p, { x: 0, y: 0, vx: 0, vy: 0 });
    game.charge = E.MAX_CHARGE; // 滿格避免誤撿光點
    for (let i = 0; i < 120; i++) game.step(E.STEP);
    assert.ok(Math.abs(game.turn) > 0.05, '新鏡子應已旋轉一定角度');

    for (const [id, orig] of beforePos) {
        const l = game.lights.find(item => item.id === id);
        assert.ok(l, '1 秒後舊花環光點仍應存在');
        close(l.x, orig.x, 1e-6, '換鏡後的舊花環光點不可被新旋轉鏡拖動（x 偏移）');
        close(l.y, orig.y, 1e-6, '換鏡後的舊花環光點不可被新旋轉鏡拖動（y 偏移）');
    }
});

test('無盡模式多輪循環後雜訊同時上限 cap 會隨輪數成長', () => {
    const f1 = Endless.flowerAt(0, 7);
    const f6 = Endless.flowerAt(5, 7);
    const f10 = Endless.flowerAt(9, 7);
    const f14 = Endless.flowerAt(13, 7);
    const f7 = Endless.flowerAt(6, 7);
    const f11 = Endless.flowerAt(10, 7);

    assert.equal(f1.seek.cap, 0, '原本不出現追影的第一朵 cap 應維持 0');
    assert.ok(f10.seek.cap > f6.seek.cap, `第 10 朵追影上限（${f10.seek.cap}）應高於第 6 朵（${f6.seek.cap}）`);
    assert.ok(f14.seek.cap > f10.seek.cap, `第 14 朵追影上限（${f14.seek.cap}）應高於第 10 朵（${f10.seek.cap}）`);
    assert.ok(f11.twin.cap > f7.twin.cap, `第 11 朵鏡魘上限（${f11.twin.cap}）應高於第 7 朵（${f7.twin.cap}）`);
});

/* ==========================================================================
   三、存檔驗證（sixfold/storage.js）：M13
   ========================================================================== */

test('無盡模式結算極端朵數與分數時會鉗制至上限，存檔重讀不會被 clean 歸零', () => {
    const map = new Map();
    const store = S.create({
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
    });
    const data = store.load();
    const news = S.finish(data, { state: 'lost', count: 20000, score: 5000000, level: { endless: true } });

    assert.deepEqual(news, { flowers: true, score: true });
    assert.equal(data.endless.flowers, 9999, 'finish() 應將超大朵數鉗制在 9999 上限');
    assert.equal(data.endless.score, 1000000, 'finish() 應將超大分數鉗制在 1,000,000 上限');
    assert.equal(store.save(data), true);

    const reloaded = store.load();
    assert.equal(reloaded.endless.flowers, 9999, '存檔再讀後朵數應保留上限 9999，不可被 clean() 歸零');
    assert.equal(reloaded.endless.score, 1000000, '存檔再讀後分數應保留上限 1,000,000，不可被 clean() 歸零');
});

/* ==========================================================================
   四、萬花圖（sixfold/bouquet.js）：M16、M17、M18、M19、M20
   ========================================================================== */

test('萬花圖選花規則：超過 13 朵只取最後 13 朵；不足 13 朵時納入已有花紋的未完成花', () => {
    const makeFlower = id => ({
        prints: [{ points: [{ x: 0, y: 80 }], core: false, charge: 5, radius: 84, time: id }],
        mirrors: 3,
        axis: Math.PI / 2,
        turn: 0,
        time: id,
        progress: 1,
    });

    // M18：15 朵完成 -> 必須取最後 13 朵（3..15），不可取前 13 朵（1..13）
    const fifteen = Array.from({ length: 15 }, (_, i) => makeFlower(i + 1));
    const picked15 = B.pickFlowers({ garden: fifteen, current: { prints: [makeFlower(99).prints[0]], progress: 0.5 } });
    assert.equal(picked15.length, 13, '超過 13 朵時萬花圖最多只選 13 朵');
    assert.deepEqual(
        picked15.map(f => f.time),
        [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
        '超過 13 朵時應選取最後開完的 13 朵，而非最前面 13 朵'
    );
    assert.ok(picked15.every(f => f.complete === true), '已有 13 朵完成花時不應再塞入未完成花');

    // M17：不足 13 朵且 current 已有花紋 -> 納入未完成花並標為 complete: false
    const pickedPartial = B.pickFlowers({
        garden: [makeFlower(1), makeFlower(2)],
        current: { prints: [makeFlower(3).prints[0]], mirrors: 2, axis: 0, turn: 0, time: 12, progress: 0.45 },
    });
    assert.equal(pickedPartial.length, 3, '不足 13 朵且正在開的花已有花紋時，應一併納入萬花圖');
    assert.equal(pickedPartial[2].complete, false, '納入的正在開花朵應標記為未完成');
    close(pickedPartial[2].progress, 0.45, 1e-6, '未完成花朵應保留目前進度');

    // 正在開的花若還沒有花紋，則不納入
    const pickedEmptyCurrent = B.pickFlowers({
        garden: [makeFlower(1), makeFlower(2)],
        current: { prints: [], mirrors: 2, axis: 0, turn: 0, time: 2, progress: 0 },
    });
    assert.equal(pickedEmptyCurrent.length, 2, '尚未留下任何花紋的進行中花朵不應納入萬花圖');
});

test('萬花圖 7 到 13 朵排版時，正中央槽位必須放最後開完的那朵花', () => {
    const makeFlower = id => ({
        prints: [{ points: [{ x: 0, y: 90 }], core: false, charge: 6, radius: 92, time: id }],
        mirrors: 3,
        axis: Math.PI / 2,
        turn: 0,
        time: id,
        progress: 1,
    });

    for (const total of [7, 10, 13]) {
        const items = B.pickFlowers({ garden: Array.from({ length: total }, (_, i) => makeFlower(i + 1)), current: { prints: [] } });
        const placed = B.arrange(items);
        const center = placed.find(p => Math.hypot(p.slot.x, p.slot.y) < 1e-9);
        assert.ok(center, `${total} 朵排版應存在中央槽位 (0, 0)`);
        assert.equal(
            center.flower.time,
            total,
            `${total} 朵排版中央槽位應放最後開完的第 ${total} 朵，實際卻放了第 ${center.flower.time} 朵`
        );
    }

    // 7 朵已完成 + 1 朵未完成（共 8 朵）-> 中央仍應是最後開完的第 7 朵，未完成花放外圈
    const withPartial = B.pickFlowers({
        garden: Array.from({ length: 7 }, (_, i) => makeFlower(i + 1)),
        current: { prints: [makeFlower(8).prints[0]], mirrors: 3, axis: 0, turn: 0, time: 8, progress: 0.5 },
    });
    const placedPartial = B.arrange(withPartial);
    const centerPartial = placedPartial.find(p => Math.hypot(p.slot.x, p.slot.y) < 1e-9);
    assert.ok(centerPartial);
    assert.equal(centerPartial.flower.complete, true, '有未完成花時中央槽位仍應放最後一朵已完成的花');
    assert.equal(centerPartial.flower.time, 7, '有未完成花時中央槽位應放第 7 朵而非第 1 朵或未完成的第 8 朵');
});

test('萬花圖繪製小花會依 turn 旋轉花紋，且未完成花外圈畫青色進度弧而非完整金色圓', () => {
    const pal = R.PALETTES.dark;
    const prints = [{ points: [{ x: 0, y: 120 }], core: false, charge: 4, radius: 76, time: 5 }];

    // M19：依 flower.turn 旋轉花紋與鏡線（驗證實際繪出的幾何角度，不綁定特定 API）
    const surfTurn = createRecordingCanvas({ withDrawImage: false, width: 400, height: 400 });
    B.drawMiniFlower(surfTurn.ctx, { prints, mirrors: 1, axis: 0, turn: 0.5, complete: true, progress: 1 }, 200, 200, 80, pal, 'dark');
    surfTurn.assertBalanced();
    const mirrorStroke = surfTurn.ops.find(
        op => op.type === 'stroke'
            && op.state.strokeStyle === pal.mirror
            && op.path.length === 2
            && op.path[0].op === 'moveTo'
            && op.path[1].op === 'lineTo'
    );
    assert.ok(mirrorStroke, 'drawMiniFlower 應繪製小花內的鏡線');
    const mp0 = applyPoint(mirrorStroke.state.matrix, mirrorStroke.path[0].x, mirrorStroke.path[0].y);
    const mp1 = applyPoint(mirrorStroke.state.matrix, mirrorStroke.path[1].x, mirrorStroke.path[1].y);
    const drawnAngle = Math.atan2(mp1.y - mp0.y, mp1.x - mp0.x);
    close(drawnAngle, 0.5, 1e-6, `drawMiniFlower 應依 flower.turn (0.5) 旋轉繪製，實際角度為 ${drawnAngle.toFixed(4)}`);

    // M20：未完成小花外圈為底軌 + 青色進度弧（長度 TAU * progress），絕非金色完整圓
    const discR = 60;
    const surfInc = createRecordingCanvas({ withDrawImage: false, width: 400, height: 400 });
    B.drawMiniFlower(surfInc.ctx, { prints: [], mirrors: 1, axis: Math.PI / 2, turn: 0, complete: false, progress: 0.4 }, 200, 200, discR, pal, 'dark');
    surfInc.assertBalanced();

    const incRimArcs = surfInc.ops
        .filter(op => op.type === 'stroke')
        .flatMap(op => op.path.filter(seg => seg.op === 'arc' && Math.abs(seg.r - discR) < 1e-6).map(seg => ({
            strokeStyle: op.state.strokeStyle,
            start: seg.s,
            sweep: seg.e - seg.s,
        })));

    assert.equal(
        incRimArcs.some(a => a.strokeStyle === pal.chargeFull),
        false,
        '未開完的小花外圈不可畫成金色完整圓'
    );
    const cyanArc = incRimArcs.find(a => a.strokeStyle === pal.charge);
    assert.ok(cyanArc, '未開完的小花外圈應以青色繪製進度弧');
    close(cyanArc.start, -Math.PI / 2, 1e-6, '進度弧應從 12 點鐘方向出發');
    close(cyanArc.sweep, TAU * 0.4, 1e-6, `進度 40% 的弧長應為 0.4 × 2π，實際為 ${cyanArc.sweep}`);
    assert.ok(incRimArcs.some(a => a.strokeStyle === pal.rimTrack), '未開完的小花外圈應有底軌圈');

    // 對照：已完成小花外圈畫完整金色圓
    const surfDone = createRecordingCanvas({ withDrawImage: false, width: 400, height: 400 });
    B.drawMiniFlower(surfDone.ctx, { prints: [], mirrors: 1, axis: Math.PI / 2, turn: 0, complete: true, progress: 1 }, 200, 200, discR, pal, 'dark');
    surfDone.assertBalanced();
    const goldArc = surfDone.ops
        .filter(op => op.type === 'stroke' && op.state.strokeStyle === pal.chargeFull)
        .flatMap(op => op.path.filter(seg => seg.op === 'arc' && Math.abs(seg.r - discR) < 1e-6))[0];
    assert.ok(goldArc, '已完成小花外圈應以金色繪製');
    close(goldArc.e - goldArc.s, TAU, 1e-6, '已完成小花金色外圈應為完整一圈');
});

/* ==========================================================================
   五、畫面繪製（sixfold/renderer.js）：M21、M22、M23、M25、M26、M36
   每項皆同時涵蓋 withDrawImage = true 與 withDrawImage = false 兩條繪圖路徑
   ========================================================================== */

test('殘影提示以虛線空心輪廓且無光暈繪製，與實體雜訊區隔（有／無 drawImage）', () => {
    for (const withDrawImage of [true, false]) {
        withRenderEnv(withDrawImage, ({ surface, renderer }) => {
            const game = new E.Game(quietLevel(namedLevel('六影')));
            game.start();
            Object.assign(game.p, { x: 150, y: 40, vx: 0, vy: 0 });
            const c1 = game.copies[1];
            game.noise = [{ id: 501, kind: 'drift', x: c1.x + 40, y: c1.y, vx: 0, vy: 0, r: 13, warn: 0 }];
            const ghost = game.ghosts().find(g => g.copy === 1);
            assert.ok(ghost);

            renderer.render(game, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();

            const ghostStrokes = surface.ops.filter(op => (
                op.type === 'stroke'
                && op.path.some(seg => {
                    if (seg.op !== 'arc' || Math.abs(seg.r - ghost.r) > 0.5) return false;
                    const c = discPoint(op.state.matrix, seg.x, seg.y);
                    return Math.hypot(c.x - ghost.x, c.y - ghost.y) < 1;
                })
            ));

            assert.ok(ghostStrokes.length >= 1, `drawImage=${withDrawImage}：應在殘影座標畫出警示圓`);
            for (const st of ghostStrokes) {
                assert.ok(
                    st.state.lineDash.length >= 2 && st.state.lineDash[0] > 0 && st.state.lineDash[1] > 0,
                    `drawImage=${withDrawImage}：殘影輪廓必須以虛線繪製，實際 lineDash=${JSON.stringify(st.state.lineDash)}`
                );
                assert.equal(st.state.shadowBlur, 0, `drawImage=${withDrawImage}：殘影不應有 shadowBlur 光暈`);
            }

            const ghostFills = surface.ops.filter(op => (
                op.type === 'fill'
                && op.path.some(seg => {
                    if (seg.op !== 'arc' || Math.abs(seg.r - ghost.r) > 0.5) return false;
                    const c = discPoint(op.state.matrix, seg.x, seg.y);
                    return Math.hypot(c.x - ghost.x, c.y - ghost.y) < 1;
                })
            ));
            assert.equal(ghostFills.length, 0, `drawImage=${withDrawImage}：殘影應為空心虛線，不可填色`);
        });
    }
});

test('殘影接近度超過 0.6 時在被威脅分身外畫紅色警示圈，未達門檻則不畫（有／無 drawImage）', () => {
    const pal = R.PALETTES.dark;
    for (const withDrawImage of [true, false]) {
        withRenderEnv(withDrawImage, ({ surface, renderer, offscreenMap }) => {
            const game = new E.Game(quietLevel(namedLevel('六影')));
            game.start();
            Object.assign(game.p, { x: 160, y: 50, vx: 0, vy: 0 });
            const c1 = game.copies[1];

            // 1. 接近度 near = 1 - 30/120 = 0.75 > 0.6 -> 分身 1 外應出現紅色警示圈
            game.noise = [{ id: 601, kind: 'drift', x: c1.x + 30, y: c1.y, vx: 0, vy: 0, r: 13, warn: 0 }];
            renderer.render(game, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();

            const ringsNear = collectDangerRings(surface.ops, offscreenMap, pal);
            assert.ok(
                ringsNear.some(ring => Math.hypot(ring.x - c1.x, ring.y - c1.y) < 1.5),
                `drawImage=${withDrawImage}：殘影 near > 0.6 時應在被威脅分身外畫出紅色警示圈（半徑 ${E.BODY + 11}）`
            );
            assert.equal(
                ringsNear.some(ring => Math.hypot(ring.x - game.p.x, ring.y - game.p.y) < 1.5),
                false,
                `drawImage=${withDrawImage}：紅色警示圈應只畫在被威脅分身外，不應畫在玩家本人外`
            );

            // 2. 拉遠至 d = 75 -> near = 0.375 <= 0.6 -> 不應再出現紅色警示圈
            surface.clearOps();
            game.noise = [{ id: 602, kind: 'drift', x: c1.x + 75, y: c1.y, vx: 0, vy: 0, r: 13, warn: 0 }];
            renderer.render(game, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();

            const ringsFar = collectDangerRings(surface.ops, offscreenMap, pal);
            assert.equal(ringsFar.length, 0, `drawImage=${withDrawImage}：殘影 near <= 0.6 時不應出現紅色警示圈`);
        });
    }
});

test('換鏡過場：剛開完的舊花會放大淡出，新鏡線由中心向外伸展至滿圓（有／無 drawImage）', () => {
    const pal = R.PALETTES.dark;
    for (const withDrawImage of [true, false]) {
        withRenderEnv(withDrawImage, ({ surface, renderer, offscreenMap }) => {
            const eg = new Endless.EndlessGame(7);
            eg.start();
            // 先留下一筆花紋，然後觸發換鏡（第 1 朵垂直鏡 axis=π/2 -> 第 2 朵水平鏡 axis=0）
            eg.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 6, radius: 92, time: 3 });
            eg.bloom = eg.level.need;
            eg.step(E.STEP);
            for (const ev of eg.drain()) renderer.event(ev, eg);
            assert.equal(eg.flowers.length, 0, '換鏡後當下新花的花紋應為空');

            // M36：trT = 0.1s 時，新的水平鏡線應正在由中心向外伸展（半長 < 0.8 * R）
            for (let i = 0; i < 12; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();

            const horizAt01 = collectLineStrokes(surface.ops).filter(
                l => Math.abs(l.p0.y) < 1 && Math.abs(l.p1.y) < 1 && Math.abs(l.p0.x + l.p1.x) < 1 && Math.abs(l.p1.x - l.p0.x) > 20
            );
            assert.ok(horizAt01.length >= 1, `drawImage=${withDrawImage}：換鏡 0.1s 時應繪製新的水平鏡線`);
            const reachAt01 = Math.max(...horizAt01.map(l => Math.abs(l.p1.x)));
            assert.ok(
                reachAt01 > 20 && reachAt01 < E.R * 0.8,
                `drawImage=${withDrawImage}：換鏡 0.1s 時新鏡線半長（${reachAt01.toFixed(1)}）應小於 0.8R（${E.R * 0.8}），顯示由中心向外伸展`
            );

            // M23：trT = 0.2s 時，剛開完的舊花應被放大（scale > 1.02）繪出
            for (let i = 0; i < 12; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();

            const petalsAt02 = collectPetalDraws(surface.ops, offscreenMap, pal);
            assert.ok(petalsAt02.length >= 1, `drawImage=${withDrawImage}：換鏡 0.2s 時應繼續繪出剛開完的舊花`);
            const scaleAt02 = Math.max(...petalsAt02.map(d => d.scale));
            const alphaAt02 = Math.max(...petalsAt02.map(d => d.alpha));
            assert.ok(
                scaleAt02 > 1.02,
                `drawImage=${withDrawImage}：換鏡 0.2s 時舊花應放大繪製（scale > 1.02），實際為 ${scaleAt02.toFixed(4)}`
            );

            // M36：trT = 0.5s 時，新鏡線伸展完成達滿圓半徑 R
            for (let i = 0; i < 36; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();

            const horizAt05 = collectLineStrokes(surface.ops).filter(
                l => Math.abs(l.p0.y) < 1 && Math.abs(l.p1.y) < 1 && Math.abs(l.p0.x + l.p1.x) < 1 && Math.abs(l.p1.x - l.p0.x) > 20
            );
            assert.ok(horizAt05.length >= 1);
            const reachAt05 = Math.max(...horizAt05.map(l => Math.abs(l.p1.x)));
            close(reachAt05, E.R, 1e-2, `drawImage=${withDrawImage}：換鏡 0.5s 後新鏡線應伸展到滿圓半徑 ${E.R}`);

            // M23：trT = 0.8s 時，舊花應比 0.2s 放得更大、透明度更低（放大淡出）
            for (let i = 0; i < 36; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();

            const petalsAt08 = collectPetalDraws(surface.ops, offscreenMap, pal);
            assert.ok(petalsAt08.length >= 1, `drawImage=${withDrawImage}：換鏡 0.8s 時舊花仍應在淡出中`);
            const scaleAt08 = Math.max(...petalsAt08.map(d => d.scale));
            const alphaAt08 = Math.max(...petalsAt08.map(d => d.alpha));
            assert.ok(scaleAt08 > scaleAt02, `drawImage=${withDrawImage}：舊花應隨時間持續放大（${scaleAt02.toFixed(4)} -> ${scaleAt08.toFixed(4)}）`);
            assert.ok(alphaAt08 < alphaAt02, `drawImage=${withDrawImage}：舊花應隨時間逐漸淡出（${alphaAt02.toFixed(4)} -> ${alphaAt08.toFixed(4)}）`);

            // trT = 1.45s（超過 1.35s 淡出結束）：舊花應完全消失
            for (let i = 0; i < 78; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();
            assert.equal(collectPetalDraws(surface.ops, offscreenMap, pal).length, 0, `drawImage=${withDrawImage}：過場結束後舊花應停止繪製`);
        });
    }
});

test('會轉的鏡子兩端會畫出旋轉方向小三角，不轉的鏡子則不畫（有／無 drawImage）', () => {
    const pal = R.PALETTES.dark;
    for (const withDrawImage of [true, false]) {
        withRenderEnv(withDrawImage, ({ surface, renderer }) => {
            const spinning = new E.Game(quietLevel(namedLevel('轉鏡')));
            spinning.start();
            renderer.render(spinning, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();

            const spinTris = collectTrianglesNearRadius(surface.ops, 288, 10).filter(t => t.fillStyle === pal.mirror);
            assert.equal(
                spinTris.length,
                2,
                `drawImage=${withDrawImage}：單面轉鏡兩端（r ≈ 288）應各畫出 1 個方向小三角，實際找到 ${spinTris.length} 個`
            );

            surface.clearOps();
            const still = new E.Game(quietLevel(namedLevel('對鏡')));
            still.start();
            renderer.render(still, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();

            const stillTris = collectTrianglesNearRadius(surface.ops, 288, 10);
            assert.equal(stillTris.length, 0, `drawImage=${withDrawImage}：不會轉的鏡子兩端不應畫方向小三角`);
        });
    }
});

test('能量滿 12 格時鏡線轉為金色，未滿時維持鏡面原色（有／無 drawImage）', () => {
    const pal = R.PALETTES.dark;
    for (const withDrawImage of [true, false]) {
        withRenderEnv(withDrawImage, ({ surface, renderer }) => {
            const game = new E.Game(quietLevel(namedLevel('對鏡')));
            game.start();

            const findVerticalMirror = () => collectLineStrokes(surface.ops).find(
                l => Math.abs(l.p0.x) < 1 && Math.abs(l.p1.x) < 1 && Math.abs(Math.abs(l.p1.y - l.p0.y) - E.R * 2) < 2
            );

            // 未滿 12 格：鏡線不是金色
            game.charge = 6;
            renderer.render(game, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();
            const halfMirror = findVerticalMirror();
            assert.ok(halfMirror, `drawImage=${withDrawImage}：未滿格時應畫出垂直鏡線`);
            assert.notEqual(halfMirror.strokeStyle, pal.chargeFull, `drawImage=${withDrawImage}：未滿 12 格時鏡線不應變成金色`);

            // 滿 12 格：鏡線轉為金色 chargeFull
            surface.clearOps();
            game.charge = E.MAX_CHARGE;
            renderer.render(game, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();
            const fullMirror = findVerticalMirror();
            assert.ok(fullMirror, `drawImage=${withDrawImage}：滿格時應畫出垂直鏡線`);
            assert.equal(
                fullMirror.strokeStyle,
                pal.chargeFull,
                `drawImage=${withDrawImage}：能量滿 12 格時鏡線必須轉為金色 (${pal.chargeFull})，實際為 ${fullMirror.strokeStyle}`
            );
        });
    }
});

/* ==========================================================================
   六、頁面與控制器互動（sixfold/game.js）：M28、M29、M30、M31、M32、M33、M34
   ========================================================================== */

test('遊玩中打開選單會自動暫停、關閉選單會自動恢復；手動暫停後開關選單則維持暫停', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    // 1. 遊玩中點選單鈕 -> 自動暫停且配樂暫停、時間不再前進（M32）
    el('start').click();
    h.frame(1, 0);
    h.frame(10, 1000 / 60);
    assert.equal(h.snapshot().state, 'running');

    h.musicCalls.length = 0;
    el('menu-toggle').click();
    assert.equal(h.snapshot().drawerOpen, true, '點選單鈕應開啟抽屜');
    assert.equal(h.snapshot().state, 'paused', '遊玩中打開選單必須自動暫停遊戲');
    assert.ok(h.musicCalls.some(c => c[0] === 'pause'), '遊玩中打開選單應同時暫停配樂');

    const frozenTime = h.snapshot().time;
    h.frame(20, 1000 / 60);
    assert.equal(h.snapshot().time, frozenTime, '開選單自動暫停期間遊戲時間不可繼續前進');

    // 2. 關閉「因選單而自動暫停」的選單 -> 自動恢復遊玩並恢復配樂（M33）
    h.musicCalls.length = 0;
    el('drawer-close').click();
    assert.equal(h.snapshot().drawerOpen, false, '點關閉鈕應關閉抽屜');
    assert.equal(h.snapshot().state, 'running', '關閉因選單自動暫停的抽屜後應自動恢復遊玩');
    assert.equal(el('overlay').hidden, true, '自動恢復後覆蓋層應隱藏');
    assert.ok(h.musicCalls.some(c => c[0] === 'resume'), '自動恢復遊玩時應恢復配樂');

    // 3. 快捷鍵 M 同樣會自動暫停與自動恢復
    h.key('keydown', 'KeyM');
    assert.equal(h.snapshot().drawerOpen, true);
    assert.equal(h.snapshot().state, 'paused', '遊玩中按 M 開選單應自動暫停');
    h.key('keydown', 'KeyM');
    assert.equal(h.snapshot().drawerOpen, false);
    assert.equal(h.snapshot().state, 'running', '按 M 關選單應自動恢復遊玩');

    // 4. 手動按 P 暫停後再開關選單 -> 不可自動恢復，必須維持暫停
    h.key('keydown', 'KeyP');
    assert.equal(h.snapshot().state, 'paused');
    el('menu-toggle').click();
    el('drawer-close').click();
    assert.equal(h.snapshot().state, 'paused', '原本就手動暫停的遊戲，開關選單後必須維持暫停');
    assert.equal(el('overlay').hidden, false, '維持暫停時覆蓋層應保持顯示');
});

test('遊玩中按 Esc 會暫停遊戲並顯示鏡面靜止覆蓋層', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    el('start').click();
    assert.equal(h.snapshot().state, 'running');
    h.musicCalls.length = 0;

    const ev = h.key('keydown', 'Escape');
    assert.equal(ev.prevented, true, '遊玩中按 Esc 應攔截預設行為');
    assert.equal(h.snapshot().state, 'paused', '遊玩中按 Esc 必須暫停遊戲');
    assert.equal(el('overlay').hidden, false, '按 Esc 暫停後應顯示覆蓋層');
    assert.equal(el('title').textContent, '鏡面靜止', '按 Esc 暫停後覆蓋層標題應顯示「鏡面靜止」');
    assert.ok(h.musicCalls.some(c => c[0] === 'pause'), '按 Esc 暫停時應暫停配樂');
});

test('無盡模式換鏡提示橫幅 #bloom-banner 會在遊玩約 2.4 秒後自動倒數消失', () => {
    const h = setupPage({ saved: { [S.KEY]: JSON.stringify(makeFourClearSave({ mode: 'endless' })) } });
    const el = id => h.elements.get(id);

    el('start').click();
    const g = h.currentGame();
    g.bloom = g.level.need;
    h.frame(1, 0);
    h.frame(1, 1000 / 60);

    assert.equal(el('bloom-banner').hidden, false, '換鏡後應顯示換鏡提示橫幅');
    assert.match(el('bloom-banner').textContent, /^第 2 朵/);

    // 推進 1.0 秒（仍在 2.4 秒內）：橫幅應仍可見
    h.frame(60, 1000 / 60);
    assert.equal(h.snapshot().state, 'running');
    assert.equal(el('bloom-banner').hidden, false, '換鏡後 1 秒時橫幅仍應顯示');

    // 再推進 1.6 秒（累計 2.6 秒 > 2.4 秒）：橫幅必須自動隱藏並清空文字
    h.frame(96, 1000 / 60);
    assert.equal(h.snapshot().state, 'running');
    assert.equal(el('bloom-banner').hidden, true, '換鏡提示橫幅超過 2.4 秒後必須自動隱藏，不可永遠掛在畫面上');
    assert.equal(el('bloom-banner').textContent, '', '換鏡提示橫幅隱藏時應清空內容');
});

test('關卡模式下配樂層次隨進度跨過 20%、45%、75% 依序送出 1、2、3', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    el('start').click();
    const g = h.currentGame();
    const goal = g.level.goal;
    h.musicCalls.length = 0;
    h.frame(1, 0);

    const phasesSent = () => h.musicCalls.filter(c => c[0] === 'phase').map(c => c[1]);

    // 未滿 20% -> 維持 0
    g.bloom = Math.floor(goal * 0.2) - 1;
    h.frame(6, 20);
    assert.deepEqual(phasesSent(), [], '進度未達 20% 時不應升層');
    assert.equal(h.snapshot().musicPhase, 0);

    // 達 20% -> 送出 phase 1
    g.bloom = Math.ceil(goal * 0.2);
    h.frame(6, 20);
    assert.deepEqual(phasesSent(), [1], '進度達 20% 時關卡配樂應升到第 1 層');
    assert.equal(h.snapshot().musicPhase, 1);

    // 達 45% -> 送出 phase 2
    g.bloom = Math.ceil(goal * 0.45);
    h.frame(6, 20);
    assert.deepEqual(phasesSent(), [1, 2], '進度達 45% 時關卡配樂應升到第 2 層');
    assert.equal(h.snapshot().musicPhase, 2);

    // 達 75% -> 送出 phase 3
    g.bloom = Math.ceil(goal * 0.75);
    h.frame(6, 20);
    assert.deepEqual(phasesSent(), [1, 2, 3], '進度達 75% 時關卡配樂應升到第 3 層');
    assert.equal(h.snapshot().musicPhase, 3);
});

test('快捷鍵 F 可切換全螢幕，原生全螢幕與退回模式皆可正常進出', async () => {
    const flush = () => new Promise(resolve => setImmediate(resolve));

    // 1. 原生 Fullscreen API 正常啟用時
    const hNative = setupPage({ nativeFullscreen: true });
    const elN = id => hNative.elements.get(id);
    const evInN = hNative.key('keydown', 'KeyF');
    assert.equal(evInN.prevented, true, '按 F 應攔截預設事件');
    await flush();
    assert.equal(hNative.fullscreenCalls.request, 1, '按 F 應呼叫 machine.requestFullscreen');
    assert.equal(elN('fullscreen').getAttribute('aria-pressed'), 'true', '進入原生全螢幕後按鈕應為 aria-pressed="true"');
    assert.match(elN('overlay-fullscreen').textContent, /離開全螢幕/);

    hNative.key('keydown', 'KeyF');
    await flush();
    assert.equal(hNative.fullscreenCalls.exit, 1, '再按 F 應呼叫 document.exitFullscreen');
    assert.equal(elN('fullscreen').getAttribute('aria-pressed'), 'false', '離開原生全螢幕後按鈕應為 aria-pressed="false"');

    // 2. 原生全螢幕不生效時退回 .fullscreen-fallback
    const hFallback = setupPage({ nativeFullscreen: false });
    const elF = id => hFallback.elements.get(id);
    const evInF = hFallback.key('keydown', 'KeyF');
    assert.equal(evInF.prevented, true);
    await flush();
    assert.equal(elF('machine').classList.contains('fullscreen-fallback'), true, '按 F 無法啟用原生全螢幕時應切入 .fullscreen-fallback');
    assert.equal(elF('fullscreen').getAttribute('aria-pressed'), 'true', '進入退回全螢幕後按鈕應為 aria-pressed="true"');

    hFallback.key('keydown', 'KeyF');
    await flush();
    assert.equal(elF('machine').classList.contains('fullscreen-fallback'), false, '再按 F 應退出 .fullscreen-fallback');
    assert.equal(elF('fullscreen').getAttribute('aria-pressed'), 'false', '退出退回全螢幕後按鈕應為 aria-pressed="false"');
});

test('分頁隱藏（document.hidden = true）時不可播放任何音效，切回前景後恢復正常', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    el('start').click();
    assert.ok(h.audioCalls.includes('start'), '前景開始遊戲應正常播放 start 音效');

    // 切到背景分頁：自動暫停與遊戲內事件都不應發出任何音效
    h.audioCalls.length = 0;
    h.document.hidden = true;
    h.fireDoc('visibilitychange');
    assert.equal(h.snapshot().state, 'paused', '切到背景分頁時應自動暫停');
    assert.deepEqual(h.audioCalls, [], '分頁隱藏時自動暫停不可播放 pause 音效');

    // 即使背景期間有恢復或遊戲事件，仍不得播放音效
    el('start').click();
    const g = h.currentGame();
    g.emit('grab', { x: 0, y: 0, copy: 0, charge: 1, ring: 0 });
    g.emit('blast', { points: [{ x: 0, y: 0 }], radius: 80, core: false, charge: 4 });
    h.frame(1, 0);
    assert.deepEqual(h.audioCalls, [], 'document.hidden 為 true 時所有音效都必須保持靜音');

    // 回到前景後恢復正常播放音效
    h.document.hidden = false;
    h.key('keydown', 'KeyP');
    assert.ok(h.audioCalls.includes('pause'), '回到前景後暫停應恢復播放 pause 音效');
});

/* ==========================================================================
   七、手感、數值與合併細節守護（R01–R03 與額外探測出的 9 項漏網數值／規則）
   ========================================================================== */

test('玩家受傷後約 1.4 秒內維持無敵不會連續扣血，超過 1.4 秒後再次撞擊才扣血', () => {
    const game = new E.Game(quietLevel(namedLevel('對鏡')));
    game.start();
    Object.assign(game.p, { x: 100, y: 0, vx: 0, vy: 0 });
    game.invuln = 0;

    // 第一次受傷
    game.noise = [{ id: 901, kind: 'drift', x: 100, y: 0, vx: 0, vy: 0, r: 13, warn: 0 }];
    game.step(E.STEP);
    assert.equal(game.hp, E.MAX_HP - 1, '撞上雜訊應先扣 1 點生命');
    assert.equal(game.hits, 1);

    // 經過 1.2 秒仍在 1.4 秒無敵保護內：直接放雜訊在玩家身上仍不可扣血
    for (let i = 0; i < 144; i++) game.step(E.STEP);
    game.noise = [{ id: 902, kind: 'drift', x: game.p.x, y: game.p.y, vx: 0, vy: 0, r: 13, warn: 0 }];
    game.step(E.STEP);
    assert.equal(game.hp, E.MAX_HP - 1, '受傷後 1.2 秒仍在約 1.4 秒無敵期間，不可再次扣血');
    assert.equal(game.hits, 1);

    // 再經過 0.3 秒（累計 1.5 秒 > 1.4 秒）：無敵結束，再次接觸雜訊必須扣血
    for (let i = 0; i < 36; i++) game.step(E.STEP);
    assert.equal(game.hp, E.MAX_HP - 2, '受傷超過 1.4 秒無敵結束後，再次撞擊雜訊應正常扣血');
    assert.equal(game.hits, 2);
});

test('觸控拖曳近距離目標時追隨靈敏，0.15 秒內即貼近目標且不超衝', () => {
    const game = new E.Game(quietLevel(namedLevel('對鏡')));
    game.start();
    Object.assign(game.p, { x: 100, y: 0, vx: 0, vy: 0 });
    // 目標距玩家 25（落在未觸頂的線性追隨區間，純粹反映拖曳靈敏度）
    const targetX = 125;
    game.setTarget(targetX, 0);

    for (let i = 0; i < 18; i++) game.step(E.STEP); // 0.15 秒
    const gapAt015 = Math.abs(targetX - game.p.x);
    assert.ok(
        gapAt015 < 4,
        `近距離拖曳（25 單位）在 0.15 秒內應貼近目標（剩餘距離 < 4），實際仍差 ${gapAt015.toFixed(2)}`
    );
    assert.ok(game.p.x <= targetX + 1e-6, '近距離拖曳追隨時不應超衝過頭');

    for (let i = 0; i < 12; i++) game.step(E.STEP); // 累計 0.25 秒
    const gapAt025 = Math.abs(targetX - game.p.x);
    assert.ok(
        gapAt025 < 1.5,
        `近距離拖曳在 0.25 秒內應幾乎抵達目標（剩餘距離 < 1.5），實際仍差 ${gapAt025.toFixed(2)}`
    );
});

test('換鏡改變鏡面角度時，既有分身會從舊鏡位平滑滑到新鏡位，不會瞬間瞬移（有／無 drawImage）', () => {
    const pal = R.PALETTES.dark;
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    for (const withDrawImage of [true, false]) {
        withRenderEnv(withDrawImage, ({ surface, renderer, offscreenMap }) => {
            const eg = new Endless.EndlessGame(7);
            eg.start();
            // 第 1 朵垂直鏡（axis = π/2），玩家在 (130, 85) -> 舊分身在 (-130, 85)
            Object.assign(eg.p, { x: 130, y: 85, vx: 0, vy: 0 });
            eg.move = { x: 0, y: 0 };
            eg.target = null;
            const oldCopy = { ...eg.copies[1] };

            // 觸發換鏡進入第 2 朵水平鏡（axis = 0）-> 新分身邏輯位置在 (130, -85)，距舊分身超過 300 單位
            eg.bloom = eg.level.need;
            eg.step(E.STEP);
            for (const ev of eg.drain()) renderer.event(ev, eg);
            const newCopy = { ...eg.copies[1] };
            assert.ok(dist(oldCopy, newCopy) > 250, '第 1 朵換第 2 朵時分身新舊位置應大幅改變');

            // 1. 換鏡當下（trT = 0）：既有分身應還留在舊鏡位，不可瞬間瞬移到新鏡位
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();
            const at0 = collectCopyPositions(surface.ops, offscreenMap, pal);
            assert.equal(at0.length, 1, `drawImage=${withDrawImage}：第 2 朵應繪製 1 顆分身`);
            assert.ok(
                dist(at0[0], oldCopy) < 1,
                `drawImage=${withDrawImage}：換鏡當下既有分身應由舊鏡位 (${oldCopy.x.toFixed(1)}, ${oldCopy.y.toFixed(1)}) 起步，實際卻在 (${at0[0].x.toFixed(1)}, ${at0[0].y.toFixed(1)})`
            );
            assert.ok(dist(eg.copies[1], newCopy) < 1e-6, '引擎真實分身判定位置不可受轉場繪圖改動');

            // 2. 過場中段（trT = 0.15s）：既有分身應已離開舊鏡位且尚未抵達新鏡位
            for (let i = 0; i < 18; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();
            const atMid = collectCopyPositions(surface.ops, offscreenMap, pal);
            assert.equal(atMid.length, 1);
            assert.ok(dist(atMid[0], oldCopy) > 20, `drawImage=${withDrawImage}：換鏡 0.15s 時既有分身應已離開舊鏡位`);
            assert.ok(dist(atMid[0], newCopy) > 15, `drawImage=${withDrawImage}：換鏡 0.15s 時既有分身不應已瞬移到新鏡位`);

            // 3. 換鏡 0.35s 後：既有分身應完全到位與 eg.copies[1] 重合
            for (let i = 0; i < 24; i++) eg.step(E.STEP);
            surface.clearOps();
            renderer.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
            surface.assertBalanced();
            const atEnd = collectCopyPositions(surface.ops, offscreenMap, pal);
            assert.equal(atEnd.length, 1);
            assert.ok(
                dist(atEnd[0], newCopy) < 1e-3,
                `drawImage=${withDrawImage}：換鏡 0.35s 後既有分身應與真實分身位置完全重合`
            );

            // 4. 系統減少動態下：換鏡當下直接就定位
            const egRm = new Endless.EndlessGame(7);
            egRm.start();
            Object.assign(egRm.p, { x: 130, y: 85, vx: 0, vy: 0 });
            egRm.bloom = egRm.level.need;
            egRm.step(E.STEP);
            for (const ev of egRm.drain()) renderer.event(ev, egRm);
            surface.clearOps();
            renderer.render(egRm, { theme: 'dark', reducedMotion: true, dt: 0 });
            surface.assertBalanced();
            const atRm = collectCopyPositions(surface.ops, offscreenMap, pal);
            assert.equal(atRm.length, 1);
            assert.ok(dist(atRm[0], egRm.copies[1]) < 1e-3, `drawImage=${withDrawImage}：減少動態下既有分身應直接就定位`);
        });
    }
});

test('受傷判定維持善意寬容：光點判定半徑小於外觀（約 6），碎晶裂片判定半徑不異常膨脹', () => {
    // 1. 光點判定半徑 HIT = 6 < BODY = 9：距離 drift (r=13) 為 20.5 時擦邊不扣血，距離 18 時才扣血
    const game = new E.Game(quietLevel(namedLevel('對鏡')));
    game.start();
    Object.assign(game.p, { x: 100, y: 0, vx: 0, vy: 0 });
    game.invuln = 0;
    game.noise = [{ id: 910, kind: 'drift', x: 120.5, y: 0, vx: 0, vy: 0, r: 13, warn: 0 }];
    game.step(E.STEP);
    assert.equal(game.hits, 0, '光點受傷判定應小於外觀半徑（距離 20.5 > 13+6 不應擦邊扣血）');

    game.noise = [{ id: 911, kind: 'drift', x: 118, y: 0, vx: 0, vy: 0, r: 13, warn: 0 }];
    game.step(E.STEP);
    assert.equal(game.hits, 1, '距離小於雜訊半徑加光點判定半徑（18 < 13+6）時應正常扣血');

    // 2. 碎晶裂開後的裂片判定半徑（SHARD_R = 8）：距離 17（> 8+6）不傷人，距離 12（< 8+6）才傷人
    const gemGame = new E.Game(quietLevel(namedLevel('碎晶')));
    gemGame.start();
    Object.assign(gemGame.p, { x: 100, y: 0, vx: 0, vy: 0 });
    gemGame.charge = 8;
    gemGame.noise = [{ id: 912, kind: 'gem', x: 100, y: -70, vx: 0, vy: 0, r: 17, warn: 0 }];
    for (let i = 0; i < 60; i++) gemGame.step(E.STEP); // 引爆分裂並結束 SHARD_WAIT 與 BLAST_GUARD
    const shard = gemGame.noise.find(n => n.kind === 'shard');
    assert.ok(shard && shard.warn <= 0, '應已生成可傷人的碎晶裂片');

    // 固定裂片位置後測試邊界距離
    shard.vx = 0;
    shard.vy = 0;
    gemGame.invuln = 0;
    Object.assign(gemGame.p, { x: shard.x + 17, y: shard.y, vx: 0, vy: 0 });
    gemGame.step(E.STEP);
    assert.equal(gemGame.hits, 0, '距離碎晶裂片 17 單位（大於 8+6）不應誤判受傷');

    Object.assign(gemGame.p, { x: shard.x + 12, y: shard.y, vx: 0, vy: 0 });
    gemGame.step(E.STEP);
    assert.equal(gemGame.hits, 1, '距離碎晶裂片 12 單位（小於 8+6）應正常受傷');
});

test('引擎單次 update 傳入過大 dt 時會鉗制在 0.25 秒內，避免卡頓一次推進數秒', () => {
    const game = new E.Game(quietLevel(namedLevel('對鏡')));
    game.start();
    game.update(5);
    assert.ok(
        game.time <= 0.25 + 1e-6,
        `單次 update(5) 應將時間增量限制在 0.25 秒內，實際推進了 ${game.time.toFixed(3)} 秒`
    );
    assert.ok(game.time >= 0.24, '合法時間增量仍應推進到上限附近');
});

test('無盡模式換鏡後約 2.4 秒會再次出現對稱花環，不會換鏡後斷供', () => {
    const game = new Endless.EndlessGame(7);
    game.start();
    game.bloom = game.level.need;
    game.step(E.STEP);
    game.drain();

    let ringEventTime = null;
    for (let i = 0; i < 360; i++) { // 3.0 秒
        game.step(E.STEP);
        for (const ev of game.drain()) {
            if (ev.type === 'ring' && ringEventTime === null) ringEventTime = game.time;
        }
    }
    assert.ok(ringEventTime !== null, '無盡模式換鏡後 3 秒內應重新生成對稱花環');
    assert.ok(game.lights.some(l => l.ring > 0), '生成對稱花環後場上應有帶 ring 標記的對稱光點');
});

test('雙分頁合併同一關與無盡紀錄時，舊分頁不可覆蓋另一分頁的無傷星、滿格星與較高遊玩次數', () => {
    const map = new Map();
    const shared = {
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
    };
    const storeA = S.create(shared);
    const storeB = S.create(shared);
    const tabA = storeA.load();
    const tabB = storeB.load();

    // 同一關合併：分頁 A 先達成無傷 + 滿格 + 30s / 8000 分
    S.complete(tabA, 0, { state: 'cleared', safe: true, full: true, time: 30, score: 8000 });
    assert.equal(storeA.save(tabA), true);

    // 較舊的分頁 B 以較差成績（有傷、未滿格、55s / 2000 分）通關同一關並存檔
    S.complete(tabB, 0, { state: 'cleared', safe: false, full: false, time: 55, score: 2000 });
    assert.equal(storeB.save(tabB), true);

    const afterStage = storeA.load();
    assert.equal(afterStage.records[0].safe, true, '舊分頁較差紀錄合併時不可覆蓋另一分頁已取得的無傷星');
    assert.equal(afterStage.records[0].full, true, '舊分頁較差紀錄合併時不可覆蓋另一分頁已取得的滿格星');
    assert.equal(afterStage.records[0].best, 30, '舊分頁較慢通關時間不可覆蓋另一分頁的最短時間');
    assert.equal(afterStage.records[0].score, 8000, '舊分頁較低分數不可覆蓋另一分頁的最高分');

    // 無盡模式遊玩次數合併：分頁 A 先累積 4 局，舊分頁 B 只玩 1 局就存檔，runs 必須保留較大的 4
    const endA = storeA.load();
    const endB = storeB.load();
    for (let i = 0; i < 4; i++) {
        S.finish(endA, { state: 'lost', count: 6, score: 7000, level: { endless: true } });
    }
    assert.equal(storeA.save(endA), true);

    S.finish(endB, { state: 'lost', count: 2, score: 1500, level: { endless: true } });
    assert.equal(storeB.save(endB), true);

    const afterEndless = storeA.load();
    assert.equal(afterEndless.endless.runs, 4, '舊分頁較少無盡局數不可覆蓋另一分頁累積的較高遊玩次數');
    assert.equal(afterEndless.endless.flowers, 6);
    assert.equal(afterEndless.endless.score, 7000);
});

test('萬花圖排出的小花圓盤維持緊湊比例，不會異常縮水留出過大空白', () => {
    const one = B.layout(1);
    assert.ok(one[0].r >= 0.85 && one[0].r <= 1, `單朵萬花圖半徑應緊湊填滿圓盤（>= 0.85），實際為 ${one[0].r.toFixed(3)}`);

    // 7 朵（1 中央 + 6 外圈）：幾何緊密半徑皆為 1/3
    const seven = B.layout(7);
    const min7 = (1 / 3) * 0.85;
    for (let i = 0; i < seven.length; i++) {
        assert.ok(seven[i].r >= min7, `7 朵萬花圖第 ${i + 1} 顆圓盤半徑過小（${seven[i].r.toFixed(3)} < ${min7.toFixed(3)}）`);
    }

    // 13 朵（1 中央 + 12 外圈）：外圈理論緊密半徑 s = sin(π/12) / (1 + sin(π/12))
    const thirteen = B.layout(13);
    const s12 = Math.sin(Math.PI / 12) / (1 + Math.sin(Math.PI / 12));
    assert.ok(
        thirteen[0].r >= s12 * 0.85,
        `13 朵萬花圖外圈小花半徑過小（${thirteen[0].r.toFixed(3)} < ${(s12 * 0.85).toFixed(3)}）`
    );
});

test('遊玩中工具列閒置一段時間後會自動隱藏為 idle，滑鼠移動後重新顯示為 active', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    el('start').click();
    assert.equal(el('machine').dataset.chrome, 'active', '剛開始遊玩時工具列應為顯示狀態');

    // 觸發閒置計時器 -> 遊玩中且未開選單時必須轉為 idle
    h.flushTimers();
    assert.equal(el('machine').dataset.chrome, 'idle', '遊玩中閒置超過門檻後工具列應自動隱藏（data-chrome="idle"）');

    // 滑鼠移動 -> 立即恢復 active
    el('machine').fire('pointermove', { pointerType: 'mouse' });
    assert.equal(el('machine').dataset.chrome, 'active', '滑鼠移動後工具列應立即重新顯示');

    // 暫停或開選單期間觸發計時器不應隱藏工具列
    h.key('keydown', 'KeyP');
    h.flushTimers();
    assert.equal(el('machine').dataset.chrome, 'active', '暫停時工具列不應自動隱藏');
});

test('主迴圈單幀間隔過長時，每幀推進時間上限為 0.05 秒以避免瞬間跳躍數秒', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    el('start').click();
    h.frame(1, 0); // 建立基準時間戳
    const t0 = h.snapshot().time;

    // 模擬單幀卡頓或切回分頁出現 2000ms 時間跳躍
    h.frame(1, 2000);
    const delta = h.snapshot().time - t0;
    assert.ok(delta > 0.04, '卡頓後的單幀仍應正常推進時間');
    assert.ok(delta <= 0.05 + 1e-6, `主迴圈單幀推進不可超過 0.05 秒，實際一口氣推進了 ${delta.toFixed(3)} 秒`);
});
