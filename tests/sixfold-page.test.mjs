import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('sixfold/index.html');
const css = read('sixfold/style.css');
const controller = read('sixfold/game.js');
const levelsMod = require('../sixfold/levels.js');
const engineMod = require('../sixfold/engine.js');
const endlessMod = require('../sixfold/endless.js');
const scoreMod = require('../sixfold/score.js');
const storageMod = require('../sixfold/storage.js');
const rendererMod = require('../sixfold/renderer.js');
const bouquetMod = require('../sixfold/bouquet.js');
const REPLAYS = JSON.parse(read('tests/sixfold-replays.json'));
const namedLevel = name => levelsMod.LEVELS.find(level => level.name === name);

function loadArcadeFx() {
    const box = {};
    vm.createContext(box);
    vm.runInContext(read('arcade-fx.js'), box, { filename: 'arcade-fx.js' });
    return box.CashArcadeFX;
}

const ALLOWED_SFX = new Set([
    'start', 'resume', 'pause', 'auroraCell', 'bubblePop',
    'arenaUpgrade', 'bubblePulse', 'arenaExplosion',
    'starRock', 'cogHeal', 'arenaHurt', 'win', 'lose',
    'bubbleCrack', 'bubbleDrill', 'starBoss', 'starPickup',
]);

test('sixfold page has icons, brand.css, home link, exact script order/versions, relative paths, and free play', () => {
    assert.match(html, /<html lang="zh-Hant">/);
    assert.doesNotMatch(html + controller, /cashlink|checkout|payment|https?:\/\/[^" ]+\.js/i);
    assert.match(html, /href="\.\.\/"/);

    const scriptTags = [...html.matchAll(/<script\s+src="([^"]+)"\s+defer><\/script>/g)].map(m => m[1]);
    assert.deepEqual(scriptTags, [
        '../audio.js?v=12',
        '../music.js?v=3',
        './levels.js?v=2',
        './engine.js?v=2',
        './endless.js?v=2',
        './score.js?v=1',
        './storage.js?v=2',
        './coach.js?v=1',
        '../arcade-fx.js?v=1',
        './renderer.js?v=8',
        './bouquet.js?v=1',
        '../neon-glow.js?v=1',
        './game.js?v=7',
    ]);

    for (const [, raw] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        if (raw.startsWith('https://github.com/')) continue;
        assert.ok(raw.startsWith('./') || raw.startsWith('../'), `local path must start with ./ or ../: ${raw}`);
        const clean = raw.split('?')[0];
        assert.ok(existsSync(new URL('../sixfold/' + clean, import.meta.url)), `missing referenced asset: ${raw}`);
    }

    for (const pat of [
        /favicon\.ico\?v=1/, /favicon-32\.png\?v=1/, /favicon-16\.png\?v=1/,
        /apple-touch-icon\.png\?v=1/, /sizes="180x180"/, /site\.webmanifest\?v=1/,
        /\.\.\/brand\.css\?v=2/, /\.\/style\.css\?v=6/, /class="brand-logo"/, /aria-live="polite"/,
    ]) {
        assert.match(html, pat);
    }

    const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'duplicate HTML IDs');
    for (const m of controller.matchAll(/\$\('([^']+)'\)/g)) {
        assert.ok(ids.includes(m[1]), `controller references missing id: ${m[1]}`);
    }

    for (const m of controller.matchAll(/playSfx\(([^)]+)\)/g)) {
        for (const lit of m[1].matchAll(/'([^']+)'/g)) {
            assert.ok(ALLOWED_SFX.has(lit[1]), `unexpected SFX name: ${lit[1]}`);
        }
    }
    assert.match(controller, /SixfoldScore/);
    assert.match(controller, /storageKey:\s*'casharcade-sixfold-sound-muted'/);
    assert.match(controller, /storagePrefix:\s*'casharcade-sixfold-music'/);
    assert.match(controller, /CashArcadeNeon\?\.apply\(/);
});

test('sixfold style.css uses --s- prefix, defines every var(--...) in both themes, and avoids light .hud-controls shadow override', () => {
    const darkBlock = css.match(/:root\s*\{([\s\S]*?)\}/);
    const lightBlock = css.match(/html\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
    assert.ok(darkBlock && lightBlock, 'both :root and light theme blocks must exist');

    const darkVars = new Set([...darkBlock[1].matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    const lightVars = new Set([...lightBlock[1].matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    for (const v of darkVars) assert.ok(v.startsWith('--s-'), `non --s- variable in :root: ${v}`);
    for (const v of lightVars) assert.ok(v.startsWith('--s-'), `non --s- variable in light theme: ${v}`);

    for (const m of css.matchAll(/var\((--[\w-]+)/g)) {
        const name = m[1];
        assert.ok(darkVars.has(name), `undefined CSS variable in dark theme: ${name}`);
        if (!name.startsWith('--s-safe-')) {
            assert.ok(lightVars.has(name), `missing CSS variable override in light theme: ${name}`);
        }
    }
    assert.doesNotMatch(css, /html\[data-theme="light"\]\s+\.hud-controls/);
    assert.match(css, /--s-shadow-stage/);
    assert.match(css, /--s-shadow-bar/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /:focus-visible/);
});

test('renderer draws all 3 stages, both themes, and reducedMotion safely on minimal mock canvas without mutating game state', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();

    try {
        let balance = 0;
        let calls = 0;
        const ctx = new Proxy({}, {
            get(target, key) {
                if (key in target) return target[key];
                // Intentionally omit createRadialGradient, ellipse, setLineDash, drawImage to test fallbacks.
                if (['createRadialGradient', 'createLinearGradient', 'ellipse', 'setLineDash', 'drawImage'].includes(key)) {
                    return undefined;
                }
                return (...args) => {
                    calls++;
                    for (const a of args) {
                        if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite arg in ${String(key)}`);
                    }
                    if (key === 'save') balance++;
                    if (key === 'restore') balance--;
                };
            },
            set(target, key, value) { target[key] = value; return true; },
        });
        const fakeCanvas = { width: 640, height: 640, getContext: () => ctx };

        for (const level of levelsMod.LEVELS) {
            const renderer = new rendererMod.Renderer(fakeCanvas);
            const g = new engineMod.Game(level);
            g.start();
            g.charge = 12;
            g.invuln = 1.0;
            g.lights.push(
                { id: 101, x: 80, y: -60, life: 1.2, ring: 0 },
                { id: 102, x: -80, y: 60, life: 8.8, ring: 55 }
            );
            const c1 = g.copies[1];
            g.noise.push(
                { id: 201, kind: 'drift', x: 290, y: 0, vx: -50, vy: 0, r: 13, warn: 0.4 },
                { id: 202, kind: 'drift', x: c1.x + 20, y: c1.y + 10, vx: 30, vy: -20, r: 13, warn: 0 },
                { id: 203, kind: 'seek', x: -120, y: -90, vx: 20, vy: 35, r: 12, warn: 0 }
            );
            g.blasts.push({ x: 0, y: 0, r: 42, max: 140, burst: { id: 1, core: level.mirrors > 1, charge: 8, kills: 1 }, hit: new Set() });
            g.flowers.push(
                { points: [{ x: 0, y: 120 }], core: false, charge: 6, radius: 92, time: 5 },
                { points: [{ x: 0, y: 0 }], core: true, charge: 12, radius: 210, time: 12 }
            );

            renderer.event({ type: 'grab', x: 80, y: -60, copy: 0, charge: 12, ring: 0 }, g);
            renderer.event({ type: 'merge', x: 0, y: 120, level: 1 }, g);
            renderer.event({ type: 'blast', points: [{ x: 0, y: 0 }], radius: 210, core: true, charge: 12 }, g);
            renderer.event({ type: 'kill', x: 40, y: 50, kind: 'drift', chain: 1, gain: 50 }, g);
            renderer.event({ type: 'heal', hp: 3 }, g);
            renderer.event({ type: 'hurt', x: c1.x, y: c1.y, copy: 1, hp: 2 }, g);

            for (const theme of ['dark', 'light']) {
                for (const reducedMotion of [false, true]) {
                    const snapBefore = JSON.stringify({
                        state: g.state, p: g.p, hp: g.hp, invuln: g.invuln, charge: g.charge,
                        bloom: g.bloom, score: g.score, time: g.time, axis: g.axis,
                        lights: g.lights, noise: g.noise, flowers: g.flowers,
                    });
                    renderer.render(g, { theme, reducedMotion, dt: 1 / 60 });
                    const snapAfter = JSON.stringify({
                        state: g.state, p: g.p, hp: g.hp, invuln: g.invuln, charge: g.charge,
                        bloom: g.bloom, score: g.score, time: g.time, axis: g.axis,
                        lights: g.lights, noise: g.noise, flowers: g.flowers,
                    });
                    assert.equal(snapAfter, snapBefore, `renderer mutated engine state on level ${level.id} ${theme}`);
                    assert.equal(balance, 0, `unbalanced save/restore on level ${level.id} ${theme}/${reducedMotion}`);
                }
            }
        }
        assert.ok(calls > 500);
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});

test('stained-glass flower rendering is strictly deterministic from flowers data alone', () => {
    const flowers = [
        { points: [{ x: 0, y: 140 }], core: false, charge: 5, radius: 84, time: 3.1 },
        { points: [{ x: 80, y: 138.5 }, { x: -160, y: 0 }, { x: 80, y: -138.5 }], core: false, charge: 9, radius: 116, time: 9.4 },
        { points: [{ x: 0, y: 0 }], core: true, charge: 12, radius: 210, time: 18.2 },
    ];

    function record(theme) {
        const log = [];
        const ctx = new Proxy({}, {
            get(target, key) {
                if (key in target) return target[key];
                return (...args) => {
                    log.push([String(key), ...args.map(v => (typeof v === 'number' ? Number(v.toFixed(6)) : v))]);
                };
            },
            set(target, key, value) {
                target[key] = value;
                log.push(['set:' + String(key), value]);
                return true;
            },
        });
        rendererMod.renderFlowers(ctx, flowers, theme);
        return log;
    }

    for (const theme of ['dark', 'light']) {
        const first = record(theme);
        const second = record(theme);
        assert.ok(first.length > 50);
        assert.deepEqual(first, second, `non-deterministic flower draw sequence in ${theme}`);
    }
});

function setupPage({ audio = true, denied = false, coarse = false, canvasWidth = 640, saved = {}, sharedValues = null, blobMode = 'ok', withUrl = true } = {}) {
    const docEvents = new Map();
    const winEvents = new Map();
    const elements = new Map();
    const audioCalls = [];
    const musicCalls = [];
    const musicInit = [];
    const neonCalls = [];
    const downloads = [];
    const revoked = [];
    const pendingBlobs = [];
    const raf = [];
    const timers = new Map();
    let nextTimerId = 1;
    let writeDenied = false;
    let soundMutedState = false;
    let soundToggleClicks = 0;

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
        const el = {
            id, tagName: tag.toUpperCase(), className, type: '', isConnected: true,
            hidden: false, disabled: false, checked: false, value: '65',
            width: tag.toLowerCase() === 'canvas' ? 640 : 0,
            height: tag.toLowerCase() === 'canvas' ? 640 : 0,
            clientWidth: tag.toLowerCase() === 'canvas' ? canvasWidth : 0,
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
            click(extra = {}) {
                if (this.tagName === 'A' && this.download) downloads.push({ href: this.href, download: this.download });
                return this.fire('click', extra);
            },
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
            requestFullscreen: async () => {},
        };
        if (tag.toLowerCase() === 'canvas' && blobMode !== 'missing') {
            el.toBlob = cb => {
                if (blobMode === 'deferred') pendingBlobs.push(cb);
                else cb(blobMode === 'null' ? null : { size: 256, type: 'image/png' });
            };
        }
        return el;
    }

    const bodyEl = makeEl('body', 'body');
    const metaTheme = makeEl('meta-theme', 'meta');
    const document = {
        documentElement: { dataset: {} },
        activeElement: bodyEl,
        hidden: false,
        fullscreenElement: null,
        createElement: tag => makeEl('', tag),
        getElementById: id => { assert.ok(elements.has(id), `missing el ${id}`); return elements.get(id); },
        querySelector: sel => (sel.includes('theme-color') ? metaTheme : makeEl()),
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

    const values = sharedValues || new Map(Object.entries(saved));
    const localStorage = {
        getItem(k) { if (denied) throw new Error('denied'); return values.has(k) ? values.get(k) : null; },
        setItem(k, v) { if (denied || writeDenied) throw new Error('QuotaExceededError'); values.set(k, String(v)); },
    };

    const windowObj = {
        addEventListener(type, fn) { if (!winEvents.has(type)) winEvents.set(type, []); winEvents.get(type).push(fn); },
    };

    const arcadeFx = loadArcadeFx();
    const capturedGames = [];
    class TrackedGame extends engineMod.Game {
        constructor(level) {
            super(level);
            capturedGames.push(this);
        }
    }
    const trackedEngine = Object.freeze({ ...engineMod, Game: TrackedGame });

    const context = {
        document,
        window: windowObj,
        localStorage,
        URL: withUrl
            ? { createObjectURL: () => 'blob:sixfold-card', revokeObjectURL: u => revoked.push(u) }
            : {},
        SixfoldLevels: levelsMod,
        SixfoldEngine: trackedEngine,
        SixfoldEndless: endlessMod,
        SixfoldScore: scoreMod,
        SixfoldStorage: storageMod,
        CashArcadeFX: arcadeFx,
        SixfoldRenderer: rendererMod,
        SixfoldBouquet: bouquetMod,
        CashArcadeNeon: { apply(_c, opts) { neonCalls.push({ ...opts }); } },
        matchMedia: q => ({ matches: coarse && String(q).includes('coarse'), addEventListener() {} }),
        requestAnimationFrame: fn => raf.push(fn),
        setTimeout: (fn, ms) => { const id = nextTimerId++; timers.set(id, { fn, ms }); return id; },
        clearTimeout: id => { timers.delete(id); },
    };
    if (audio) {
        context.CashArcadeAudio = {
            create: ({ toggleButton }) => {
                toggleButton?.addEventListener('click', () => {
                    soundMutedState = !soundMutedState;
                    soundToggleClicks++;
                });
                return {
                    resume() {},
                    play: name => audioCalls.push(name),
                    isMuted: () => soundMutedState,
                    musicOutput: () => null,
                };
            },
        };
        context.CashArcadeMusic = {
            create: opts => {
                const { toggleButton } = opts;
                musicInit.push(opts);
                let muted = false;
                toggleButton?.addEventListener('click', () => {
                    muted = !muted;
                    toggleButton.setAttribute('aria-pressed', String(!muted));
                });
                return Object.fromEntries(['start', 'pause', 'resume', 'wake', 'phase'].map(m => [m, (...a) => musicCalls.push([m, ...a])]));
            },
        };
    }

    vm.createContext(context);
    vm.runInContext(read('sixfold/endless.js'), context, { filename: 'sixfold/endless.js' });
    vm.runInContext(read('sixfold/score.js'), context, { filename: 'sixfold/score.js' });
    vm.runInContext(read('sixfold/storage.js'), context, { filename: 'sixfold/storage.js' });
    vm.runInContext(read('sixfold/coach.js'), context, { filename: 'sixfold/coach.js' });
    vm.runInContext(read('sixfold/renderer.js'), context, { filename: 'sixfold/renderer.js' });
    vm.runInContext(read('sixfold/bouquet.js'), context, { filename: 'sixfold/bouquet.js' });
    vm.runInContext(controller, context, { filename: 'sixfold/game.js' });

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
    const fireWin = (type, extra = {}) => {
        const ev = { preventDefault() { this.prevented = true; }, ...extra };
        for (const fn of winEvents.get(type) || []) fn(ev);
        return ev;
    };
    const fireDoc = (type, extra = {}) => {
        const ev = { ...extra };
        for (const fn of docEvents.get(type) || []) fn(ev);
        return ev;
    };

    function collectButtons(node) {
        const out = [];
        for (const child of node?.children || []) {
            if (child.tagName === 'BUTTON') out.push(child);
            out.push(...collectButtons(child));
        }
        return out;
    }

    const flushTimers = () => {
        for (const [id, t] of [...timers.entries()]) {
            timers.delete(id);
            t.fn();
        }
    };

    frame();
    return {
        elements, stageCoreEl, hudLayerEl, metaTheme, document, audioCalls, musicCalls, musicInit, neonCalls, downloads, revoked, values,
        frame, key, fireWin, fireDoc, flushTimers,
        setWriteDenied: flag => { writeDenied = Boolean(flag); },
        flushBlobs: blobVal => {
            while (pendingBlobs.length) pendingBlobs.shift()(blobVal);
        },
        currentGame: () => capturedGames[capturedGames.length - 1],
        soundToggleClicks: () => soundToggleClicks,
        levelButtons: () => collectButtons(elements.get('levels')),
        snapshot: () => context.SixfoldApp.snapshot(),
    };
}

function playReplay(h, levelId) {
    const { log } = REPLAYS[levelId];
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
    // Prime baseline rAF timestamp (dt = 0)
    h.frame(1, 0);
    for (let i = 0; i < 60 * 160 && h.snapshot().state === 'running'; i++) {
        h.frame(1, 1000 / 60);
    }
}

function makeStage1ClearedSave() {
    const data = storageMod.fresh();
    data.records[0] = { cleared: true, safe: false, full: false, best: 60, score: 100 };
    return { [storageMod.KEY]: JSON.stringify(data) };
}

function playStage1WithCoach(h) {
    const g = h.currentGame();
    h.frame(1, 0);
    for (let i = 0; i < 60 * 90 && h.snapshot().state === 'running'; i++) {
        let tx = g.p.x;
        let ty = g.p.y;
        if (g.charge >= engineMod.MAX_CHARGE) {
            tx = 0;
            ty = g.p.y;
        } else {
            let best = null;
            let bestD = Infinity;
            for (const l of g.lights) {
                for (const px of [l.x, -l.x]) {
                    if (Math.abs(px) < 28) continue;
                    const d = Math.hypot(px - g.p.x, l.y - g.p.y);
                    if (d < bestD) { bestD = d; best = { x: px, y: l.y }; }
                }
            }
            if (best) { tx = best.x; ty = best.y; }
            else { tx = 120; ty = 0; }
            if (Math.abs(tx) < 28) tx = tx >= 0 ? 28 : -28;
            if (g.charge >= engineMod.MIN_CHARGE && Math.sign(tx) !== Math.sign(g.p.x || 1)) {
                tx = Math.sign(g.p.x || 1) * 40;
            }
        }
        let rx = 0;
        let ry = 0;
        for (const n of g.noise) {
            if (n.warn > 0) continue;
            for (const nx of [n.x, -n.x]) {
                const dx = g.p.x - nx;
                const dy = g.p.y - n.y;
                const d = Math.hypot(dx, dy);
                if (d < 70 && d > 0.1) { rx += (dx / d) * (70 - d) * 3; ry += (dy / d) * (70 - d) * 3; }
            }
        }
        let vx = (tx - g.p.x) + rx;
        let vy = (ty - g.p.y) + ry;
        if (g.charge >= engineMod.MIN_CHARGE && g.charge < engineMod.MAX_CHARGE && Math.abs(g.p.x) < 35 && vx * Math.sign(g.p.x || 1) < 0) {
            vx = Math.sign(g.p.x || 1) * 100;
        }
        g.setMove(vx, vy);
        h.frame(1, 1000 / 60);
    }
}

test('all game states update overlay title, message, and buttons correctly (ready, start, pause, resume, cleared with 1.2s delay, lost copy===0 and copy>0, retry)', () => {
    const h = setupPage({ saved: makeStage1ClearedSave() });
    const el = id => h.elements.get(id);

    // Ready Stage 1
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(el('overlay').hidden, false);
    assert.equal(el('title').textContent, '對鏡');
    assert.equal(el('message').textContent, '你和鏡中的分身會同時移動。先撿光，再走到中間的鏡線合體引爆。');
    assert.equal(el('start').textContent, '開始 →');
    assert.equal(el('overlay-retry').hidden, true);

    // Start
    el('start').click();
    assert.equal(h.snapshot().state, 'running');
    assert.equal(el('overlay').hidden, true);
    assert.ok(h.audioCalls.includes('start'));

    // Pause -> Resume
    h.key('keydown', 'KeyP');
    assert.equal(h.snapshot().state, 'paused');
    assert.equal(el('overlay').hidden, false);
    assert.equal(el('title').textContent, '鏡面靜止');
    assert.equal(el('message').textContent, '準備好了就繼續。');
    assert.equal(el('start').textContent, '繼續');

    h.key('keydown', 'KeyP');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(el('overlay').hidden, true);
    assert.ok(h.audioCalls.includes('resume'));

    // Clear Stage 1 via real replay -> 1.2s stained-glass showcase before result overlay appears
    playReplay(h, 1);
    assert.equal(h.snapshot().state, 'cleared');
    assert.equal(el('overlay').hidden, true, 'overlay should stay hidden during 1.2s stained-glass showcase');
    h.frame(30, 1000 / 60); // 0.5s
    assert.equal(el('overlay').hidden, true, 'overlay should still be hidden at 0.5s');
    h.frame(50, 1000 / 60); // > 1.2s total
    assert.equal(el('overlay').hidden, false);
    assert.equal(el('overlay').dataset.state, 'cleared');
    assert.equal(el('title').textContent, '花開了');
    assert.match(el('message').textContent, /^\d+\.\d 秒，\d+ 分，受傷 \d+ 次。$/);
    assert.equal(el('start').textContent, '下一關 →');
    assert.equal(el('overlay-retry').hidden, false);
    assert.equal(el('overlay-retry').textContent, '再開一朵');

    // Advance to Stage 2 ready screen (stops on ready so player reads tip) -> switch to Stage 12 and clear it
    el('start').click();
    assert.equal(h.snapshot().levelIndex, 1);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(el('title').textContent, '追影');

    // Select Stage 12 from drawer (with unlocked save)
    const h12 = setupPage({
        saved: {
            [storageMod.KEY]: JSON.stringify({
                version: 1,
                selected: 0,
                records: Array.from({ length: 12 }, (_, idx) => (idx < 10
                    ? { cleared: true, safe: false, full: false, best: 50, score: 1000 }
                    : { cleared: false, safe: false, full: false, best: null, score: 0 })),
            }),
        },
    });
    const el12 = id => h12.elements.get(id);
    el12('menu-toggle').click();
    h12.levelButtons()[11].click();
    assert.equal(h12.snapshot().levelIndex, 11);
    assert.equal(el12('title').textContent, '鏡花水月');
    el12('start').click();
    playReplay(h12, 12);
    assert.equal(h12.snapshot().state, 'cleared');
    h12.frame(80, 1000 / 60);
    assert.equal(el12('overlay').hidden, false);
    assert.equal(el12('title').textContent, '花開了');
    assert.equal(el12('start').textContent, '再開一朵');
    assert.equal(el12('overlay-retry').hidden, true, 'Stage 12 cleared should only show 再開一朵');

    // Lost with copy === 0 (player hit)
    el12('start').click(); // restart Stage 12
    let g = h12.currentGame();
    g.hp = 1;
    g.invuln = 0;
    g.noise.push({ id: 999, kind: 'drift', x: g.p.x, y: g.p.y, vx: 0, vy: 0, r: 13, warn: 0 });
    h12.frame(2, 1000 / 60);
    assert.equal(h12.snapshot().state, 'lost');
    assert.equal(el12('overlay').hidden, false);
    assert.equal(el12('title').textContent, '光散了');
    assert.match(el12('message').textContent, /^本人撞上了雜訊，花開了 \d+%。$/);
    assert.equal(el12('start').textContent, '再試一次');

    // Retry via KeyR, then trigger Lost with copy > 0 (mirror copy hit)
    h12.key('keydown', 'KeyR');
    assert.equal(h12.snapshot().state, 'running');
    assert.equal(el12('overlay').hidden, true);
    g = h12.currentGame();
    g.hp = 1;
    g.invuln = 0;
    const c2 = g.copies[2];
    g.noise.push({ id: 1000, kind: 'drift', x: c2.x, y: c2.y, vx: 0, vy: 0, r: 13, warn: 0 });
    h12.frame(2, 1000 / 60);
    assert.equal(h12.snapshot().state, 'lost');
    assert.equal(el12('title').textContent, '光散了');
    assert.match(el12('message').textContent, /^是分身撞上了雜訊，花開了 \d+%。留意身邊的虛線殘影。$/);
    assert.equal(el12('start').textContent, '再試一次');
});

test('selecting Stage 2 then pressing Space or Enter starts Stage 2 without re-opening menu and restores inert', () => {
    for (const startKey of ['Space', 'Enter']) {
        const h = setupPage();
        const el = id => h.elements.get(id);

        el('menu-toggle').focus();
        el('menu-toggle').click();
        assert.equal(h.snapshot().drawerOpen, true);
        assert.equal(h.stageCoreEl.inert, true);
        assert.equal(h.hudLayerEl.inert, true);
        assert.equal(el('game-drawer').inert, false);

        h.levelButtons()[1].click();
        assert.equal(h.snapshot().drawerOpen, false);
        assert.equal(h.snapshot().levelIndex, 1);
        assert.equal(h.snapshot().state, 'ready');
        assert.equal(el('title').textContent, '追影');
        assert.equal(h.stageCoreEl.inert, false, 'stage-core must not stay inert');
        assert.equal(h.hudLayerEl.inert, false, 'hud-layer must not stay inert');
        assert.equal(el('game-drawer').inert, true);
        assert.equal(h.document.activeElement, el('canvas'), 'focus must move to canvas after selecting stage');

        h.key('keydown', startKey);
        assert.equal(h.snapshot().drawerOpen, false, `${startKey} must not reopen drawer`);
        assert.equal(h.snapshot().levelIndex, 1);
        assert.equal(h.snapshot().state, 'running');
    }

    // Closing drawer via drawer-close also restores focus to canvas so Space does not reopen menu
    const h2 = setupPage();
    h2.elements.get('menu-toggle').focus();
    h2.elements.get('menu-toggle').click();
    h2.elements.get('drawer-close').click();
    assert.equal(h2.snapshot().drawerOpen, false);
    assert.equal(h2.stageCoreEl.inert, false);
    assert.equal(h2.document.activeElement, h2.elements.get('canvas'));
    h2.key('keydown', 'Space');
    assert.equal(h2.snapshot().drawerOpen, false);
    assert.equal(h2.snapshot().state, 'running');
});

test('clicking sound button mid-game keeps Arrow keys and Space working without re-triggering the button', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);
    el('start').click();
    h.frame(1, 0);

    el('sound-quick').focus();
    el('sound-quick').click({ detail: 1 });
    assert.equal(h.soundToggleClicks(), 1);
    assert.equal(h.document.activeElement, el('canvas'), 'focus should return to canvas after clicking sound button');

    const startX = h.snapshot().p.x;
    h.key('keydown', 'ArrowRight');
    h.frame(10, 1000 / 60);
    assert.ok(h.snapshot().p.x > startX + 10, 'ArrowRight must move player after clicking sound button');

    // Opposite keys cancel out cleanly
    h.key('keydown', 'ArrowLeft');
    assert.deepEqual(h.currentGame().move, { x: 0, y: 0 });
    h.key('keyup', 'ArrowLeft');
    h.key('keyup', 'ArrowRight');

    // Pressing Space during play is prevented and does not re-toggle sound
    const ev = h.key('keydown', 'Space');
    assert.equal(ev.prevented, true);
    assert.equal(h.soundToggleClicks(), 1);
});

test('blur, tab switch (visibilitychange), and pointercancel stop movement cleanly with no drift on return', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);
    el('start').click();
    h.frame(1, 0);

    // 1. Blur while holding movement key
    h.key('keydown', 'KeyD');
    h.frame(4, 1000 / 60);
    h.fireWin('blur');
    assert.equal(h.snapshot().state, 'paused');
    assert.deepEqual(h.currentGame().move, { x: 0, y: 0 });
    el('start').click(); // resume
    h.frame(1, 0);
    const xAfterResume = h.snapshot().p.x;
    h.frame(30, 1000 / 60); // let velocity decay; should not keep accelerating right
    assert.deepEqual(h.currentGame().move, { x: 0, y: 0 });
    assert.ok(Math.abs(h.currentGame().p.vx) < 1, 'player must not keep moving after blur+resume');
    assert.ok(h.snapshot().p.x - xAfterResume < 20);

    // 2. Visibility hidden while dragging
    el('machine').fire('pointerdown', { pointerId: 7, clientX: 50, clientY: 50, target: el('machine') });
    h.fireWin('pointermove', { pointerId: 7, clientX: 110, clientY: 50 });
    assert.ok(h.currentGame().target !== null);
    h.document.hidden = true;
    h.fireDoc('visibilitychange');
    assert.equal(h.snapshot().state, 'paused');
    assert.equal(h.currentGame().target, null);
    h.document.hidden = false;
    h.fireDoc('visibilitychange');

    // 3. pointercancel stops drag immediately
    el('start').click();
    el('machine').fire('pointerdown', { pointerId: 9, clientX: 100, clientY: 100, target: el('machine') });
    h.fireWin('pointermove', { pointerId: 9, clientX: 140, clientY: 120 });
    assert.ok(h.currentGame().target !== null);
    h.fireWin('pointercancel', { pointerId: 9 });
    assert.equal(h.currentGame().target, null);
});

test('relative drag works outside disc, clamps radius <= 288, ignores second finger, and ignores buttons', () => {
    const h = setupPage({ canvasWidth: 320 });
    const el = id => h.elements.get(id);
    el('start').click();
    h.frame(1, 0);

    // Clicking/dragging on a toolbar button must NOT start drag
    el('machine').fire('pointerdown', { pointerId: 1, clientX: 300, clientY: 20, target: el('sound-quick') });
    h.fireWin('pointermove', { pointerId: 1, clientX: 340, clientY: 20 });
    assert.equal(h.currentGame().target, null, 'pointerdown on button must not trigger drag');

    // Drag outside disc on #machine (e.g. thumb area below disc at y=700)
    const startPos = { ...h.snapshot().p };
    el('machine').fire('pointerdown', { pointerId: 1, clientX: 20, clientY: 700, target: el('machine') });
    // Second finger must be ignored completely
    el('machine').fire('pointerdown', { pointerId: 2, clientX: 200, clientY: 700, target: el('machine') });
    h.fireWin('pointermove', { pointerId: 2, clientX: 250, clientY: 600 });
    assert.equal(h.currentGame().target, null, 'second finger movement must be ignored');

    // First finger moves by (+20, -10); k = (640 / 320) * 1.25 = 2.5 => (+50, -25)
    h.fireWin('pointermove', { pointerId: 1, clientX: 40, clientY: 690 });
    assert.ok(h.currentGame().target !== null);
    assert.ok(Math.abs(h.currentGame().target.x - (startPos.x + 50)) < 1e-6);
    assert.ok(Math.abs(h.currentGame().target.y - (startPos.y - 25)) < 1e-6);

    // Large drag clamps target within radius 288
    h.fireWin('pointermove', { pointerId: 1, clientX: 1200, clientY: 690 });
    assert.ok(Math.hypot(h.currentGame().target.x, h.currentGame().target.y) <= 288 + 1e-6);

    // Releasing second finger does NOT end first finger drag
    h.fireWin('pointerup', { pointerId: 2 });
    assert.ok(h.currentGame().target !== null);

    // Releasing first finger stops drag
    h.fireWin('pointerup', { pointerId: 1 });
    assert.equal(h.currentGame().target, null);
});

test('multiple grabs or kills in the same frame play their SFX only once, and all event SFX map accurately', () => {
    const h = setupPage();
    h.elements.get('start').click();
    const g = h.currentGame();
    h.audioCalls.length = 0;

    // Place 6 lights directly on Stage 1 copies (2 copies -> 6 stacked lights grabbed in 1 step)
    for (let i = 0; i < 6; i++) {
        g.lights.push({ id: 500 + i, x: g.p.x, y: g.p.y, life: 5, ring: 99 });
    }
    h.frame(1, 0);
    h.frame(1, 1000 / 120);
    assert.equal(g.charge, 6);
    assert.equal(h.audioCalls.filter(s => s === 'bubblePop').length, 1, 'multiple grabs in one frame must play bubblePop only once');

    // Fill to 12 to verify 'full' -> arenaUpgrade, then detonate with 2 enemies to verify kill dedupe -> starRock once
    h.audioCalls.length = 0;
    g.hp = 2;
    g.p.x = 0; g.p.y = 100; g.p.vx = 0; g.p.vy = 0;
    g.charge = 11;
    g.lights = [{ id: 600, x: 0, y: 100, life: 5, ring: 0 }];
    g.noise = [
        { id: 700, kind: 'drift', x: 5, y: 100, vx: 0, vy: 0, r: 13, warn: 0 },
        { id: 701, kind: 'drift', x: -5, y: 100, vx: 0, vy: 0, r: 13, warn: 0 },
    ];
    h.frame(1, 1000 / 120);
    assert.ok(h.audioCalls.includes('arenaUpgrade'), 'reaching 12 charge should play arenaUpgrade');
    assert.ok(h.audioCalls.includes('bubblePulse'), 'normal mirror blast should play bubblePulse');
    assert.ok(h.audioCalls.includes('cogHeal'), 'full-charge blast healing hp should play cogHeal');
    assert.equal(h.audioCalls.filter(s => s === 'starRock').length, 1, 'multiple kills in one frame must play starRock only once');

    // Core blast on 四方 (two mirrors) plays arenaExplosion
    const fourIndex = levelsMod.LEVELS.findIndex(level => level.name === '四方');
    const h2 = setupPage({
        saved: {
            [storageMod.KEY]: JSON.stringify({
                version: 1,
                selected: 0,
                records: Array.from({ length: 12 }, (_, idx) => (idx < 3
                    ? { cleared: true, safe: false, full: false, best: 50, score: 1000 }
                    : { cleared: false, safe: false, full: false, best: null, score: 0 })),
            }),
        },
    });
    h2.elements.get('menu-toggle').click();
    h2.levelButtons()[fourIndex].click();
    h2.elements.get('start').click();
    const g2 = h2.currentGame();
    h2.audioCalls.length = 0;
    g2.p.x = 2; g2.p.y = 2; g2.charge = 6;
    h2.frame(1, 0);
    h2.frame(1, 1000 / 120);
    assert.ok(h2.audioCalls.includes('arenaExplosion'), 'core merge blast should play arenaExplosion');
});

test('reducedMotion disables shake and backdrop rotation, brightens cleared flowers immediately, and keeps player motion smooth', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    try {
        const ctx = new Proxy({}, {
            get(t, k) { return k in t ? t[k] : () => {}; },
            set(t, k, v) { t[k] = v; return true; },
        });
        const renderer = new rendererMod.Renderer({ width: 640, height: 640, getContext: () => ctx });
        const g = new engineMod.Game(namedLevel('四方'));
        g.start();
        g.setMove(1, 0);

        renderer.event({ type: 'blast', points: [{ x: 0, y: 0 }], radius: 150, core: true, charge: 12 }, g);
        renderer.render(g, { theme: 'dark', reducedMotion: true, dt: 1 / 60 });
        assert.deepEqual({ ...renderer.fx.offset() }, { x: 0, y: 0 }, 'reducedMotion must suppress camera shake');
        assert.equal(renderer.patternAngle, 0, 'reducedMotion must stop backdrop pattern rotation');

        let prevX = g.p.x;
        let moves = 0;
        let maxJump = 0;
        for (let i = 0; i < 20; i++) {
            g.update(1 / 60);
            renderer.render(g, { theme: 'dark', reducedMotion: true, dt: 1 / 60 });
            const dx = Math.abs(g.p.x - prevX);
            if (dx > 0.05) moves++;
            if (dx > maxJump) maxJump = dx;
            prevX = g.p.x;
        }
        assert.equal(moves, 20, 'player position must update smoothly every frame in reducedMotion');
        assert.ok(maxJump < 6, `player moved smoothly without jumping (max ${maxJump.toFixed(2)}px/frame)`);

        g.state = 'cleared';
        renderer.event({ type: 'cleared', time: g.time, score: g.score }, g);
        assert.equal(renderer.clearElapsed, 1, 'cleared flowers must brighten immediately under reducedMotion');
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});

test('controller boots and runs cleanly without Web Audio, Music, or localStorage', () => {
    const h = setupPage({ audio: false, denied: true });
    assert.equal(h.elements.get('sound-toggle').disabled, true);
    assert.equal(h.elements.get('music-toggle').disabled, true);
    h.elements.get('start').click();
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.document.documentElement.dataset.theme, 'dark');
});

test('Round 1 review: screen flower blending without shadowBlur, dimmed clear bloom, symmetric backdrop rotation, fading copies, and readable mobile popups', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    try {
        // 1. drawFlower uses screen blend, shadowBlur 0, dark alpha 0.75 (core) / 0.65 (normal)
        const stateLog = [];
        const recordCtx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                return () => {
                    if (k === 'stroke') {
                        stateLog.push({
                            op: t.globalCompositeOperation,
                            alpha: t.globalAlpha,
                            blur: t.shadowBlur,
                        });
                    }
                };
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        rendererMod.renderFlowers(recordCtx, [
            { points: [{ x: 0, y: 120 }], core: false, charge: 3, radius: 80, time: 1 },
            { points: [{ x: 0, y: 0 }], core: true, charge: 3, radius: 120, time: 2 },
        ], 'dark');
        assert.ok(stateLog.length >= 6);
        for (const s of stateLog) {
            assert.equal(s.op, 'screen');
            assert.equal(s.blur, 0);
        }
        assert.equal(stateLog[0].alpha, 0.65);
        assert.equal(stateLog[stateLog.length - 1].alpha, 0.75);

        // 2. drawKaleidoscopePattern keeps fixed game.axis and applies rotate after mirror transform
        const transforms = [];
        const rotates = [];
        const patCtx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'transform') return (...args) => transforms.push(args);
                if (k === 'rotate') return a => rotates.push(a);
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const g = new engineMod.Game(namedLevel('六影'));
        g.start();
        const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 359, getContext: () => patCtx });
        r.patternAngle = 0.42;
        r.drawKaleidoscopePattern(patCtx, g, rendererMod.PALETTES.dark, true, engineMod.R);
        const expectedImgs = engineMod.images(g.level.mirrors, g.axis);
        assert.equal(transforms.length, expectedImgs.length);
        assert.equal(rotates.length, expectedImgs.length);
        for (let i = 0; i < expectedImgs.length; i++) {
            const m = expectedImgs[i].m;
            assert.deepEqual(transforms[i], [m[0], m[2], m[1], m[3], 0, 0]);
            assert.equal(rotates[i], 0.42);
        }

        // 3. Popup sizes scale up on 359px portrait canvas so screen font >= 11px, while desktop stays unchanged
        const mobileKill = r.popupSize(14);
        assert.ok(mobileKill * (359 / 640) >= 11, `expected >= 11px on 359px canvas, got ${(mobileKill * 359 / 640).toFixed(2)}px`);
        assert.ok(r.popupSize(21) > r.popupSize(16) && r.popupSize(16) > r.popupSize(14), 'popup size hierarchy preserved');
        const desktopR = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 776, getContext: () => patCtx });
        assert.equal(desktopR.popupSize(14), 14);
        assert.equal(desktopR.popupSize(21), 21);

        // 4. Copies fade out completely once cleared fade finishes
        let playerDraws = 0;
        const clearCtx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'fill') return () => { if (t.fillStyle === rendererMod.PALETTES.dark.playerCore) playerDraws++; };
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const cr = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => clearCtx });
        g.state = 'cleared';
        cr.wasCleared = true;
        cr.clearElapsed = 1;
        cr.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        assert.equal(playerDraws, 0, 'copies and player must fade out completely when cleared');
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }

    // 5. Controller passes glow strength 1.25 while playing and 0.8 when cleared
    const h = setupPage({ saved: makeStage1ClearedSave() });
    h.elements.get('start').click();
    h.neonCalls.length = 0;
    h.frame(2, 1000 / 60);
    assert.ok(h.neonCalls.some(c => c.strength === 1.25), 'playing glow strength must be 1.25');
    playReplay(h, 1);
    h.neonCalls.length = 0;
    h.frame(2, 1000 / 60);
    assert.ok(h.neonCalls.length > 0 && h.neonCalls.every(c => c.strength === 0.8), 'cleared glow strength must be 0.8');

    // 6. Landscape cleared card docks to the right of the disc rather than covering the lower flower
    const landscapeBlock = css.match(/@media\s*\(orientation:\s*landscape\)[\s\S]*?\.overlay\[data-state="cleared"\]\s*\{([\s\S]*?)\}/);
    assert.ok(landscapeBlock, 'landscape cleared overlay rule must exist');
    assert.match(landscapeBlock[1], /position:\s*fixed/);
    assert.match(landscapeBlock[1], /right:/);
    assert.match(landscapeBlock[1], /left:\s*auto/);
});

test('the last blast finishes expanding after a clear instead of freezing on the flower', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    try {
        // A spot nothing else is drawn at, so every arc centred there is the blast ring
        const spot = { x: 37.25, y: -61.5 };
        let radii = [];
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'arc') return (x, y, r) => { if (x === spot.x && y === spot.y) radii.push(r); };
                if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const drawAt = (state, elapsed, reducedMotion = false) => {
            const g = new engineMod.Game(namedLevel('六影'));
            g.start();
            g.state = state;
            g.blasts = [{ ...spot, r: 7.5, max: 140, burst: { core: false, kills: 0 }, hit: new Set() }];
            const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => ctx });
            r.wasCleared = state === 'cleared';
            r.clearElapsed = elapsed;
            radii = [];
            r.render(g, { theme: 'dark', reducedMotion, dt: 0 });
            return radii;
        };
        assert.deepEqual(drawAt('running', 0), [7.5], 'while playing the engine radius is drawn as is');
        const growing = drawAt('cleared', 0.05);
        assert.equal(growing.length, 1);
        assert.ok(growing[0] > 7.5 && growing[0] < 140, `expected the ring to keep growing, got ${growing[0]}`);
        assert.deepEqual(drawAt('cleared', 1), [], 'the ring must be gone once it has fully expanded');
        assert.deepEqual(drawAt('cleared', 0, true), [], 'reduced motion must not leave a frozen dot either');
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});

test('there is no theme or reduce-motion switch, and a light preference saved elsewhere does not apply', () => {
    assert.doesNotMatch(html, /id="(?:theme|motion)"/);
    const h = setupPage({ saved: { 'casharcade-theme': 'light' } });
    h.elements.get('start').click();
    h.frame(3);
    assert.equal(h.document.documentElement.dataset.theme, 'dark');
    assert.equal(h.values.get('casharcade-theme'), 'light', 'the shared preference itself must be left alone');
});

test('Stage 2 renderer draws all 4 new noise kinds (warn & active), sweep ghosts, and spinning stages without NaN or mutating game', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    try {
        let balance = 0;
        let calls = 0;
        const ctx = new Proxy({}, {
            get(target, key) {
                if (key in target) return target[key];
                if (['createRadialGradient', 'createLinearGradient', 'ellipse', 'quadraticCurveTo', 'setLineDash', 'drawImage'].includes(key)) {
                    return undefined;
                }
                return (...args) => {
                    calls++;
                    for (const a of args) {
                        if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite arg in ${String(key)}`);
                    }
                    if (key === 'save') balance++;
                    if (key === 'restore') balance--;
                };
            },
            set(target, key, value) { target[key] = value; return true; },
        });

        for (const name of ['碎晶', '轉鏡', '掃光', '旋門', '鏡魘', '重瓣', '鏡花水月']) {
            const level = namedLevel(name);
            const g = new engineMod.Game(level);
            g.start();
            for (let i = 0; i < 60; i++) g.step(engineMod.STEP); // advance spin / turn
            g.charge = 12;
            const c1 = g.copies[1];
            const c1a = Math.atan2(c1.y, c1.x);
            g.noise = [
                { id: 1, kind: 'gem', x: 290, y: 0, vx: -30, vy: 0, r: 17, warn: 0.4 },
                { id: 2, kind: 'gem', x: 120, y: -80, vx: -20, vy: 15, r: 17, warn: 0 },
                { id: 3, kind: 'shard', x: 80, y: -40, vx: 120, vy: -30, r: 8, warn: 0.2 },
                { id: 4, kind: 'shard', x: -70, y: 50, vx: -100, vy: 60, r: 8, warn: 0 },
                { id: 5, kind: 'sweep', a: 0.4, w: 0.5, r0: 42, r1: 138, x: 80, y: 35, vx: 0, vy: 0, r: 5, warn: 1.0, life: 7 },
                { id: 6, kind: 'sweep', a: c1a + 0.08, w: -0.5, r0: 182, r1: 292, x: 200, y: 50, vx: 0, vy: 0, r: 5, warn: 0, life: 0.3 },
                { id: 7, kind: 'twin', group: 9, pr: 280, pa: 0.2, image: 0, turn: 0.2, leaving: false, x: 260, y: 60, vx: 0, vy: 0, r: 11, warn: 0.5 },
                { id: 8, kind: 'twin', group: 10, pr: 150, pa: 0.6, image: 0, turn: -0.2, leaving: false, x: 110, y: 95, vx: 0, vy: 0, r: 11, warn: 0 },
            ];
            g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 6, radius: 92, time: 4 });
            const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => ctx });
            r.event({ type: 'split', x: 120, y: -80, angle: 0.5 }, g);
            r.event({ type: 'kill', x: 110, y: 95, kind: 'twin', chain: 1, gain: 50 }, g);

            const before = JSON.stringify({
                state: g.state, axis: g.axis, p: g.p, noise: g.noise, lights: g.lights, flowers: g.flowers,
                bloom: g.bloom, score: g.score, hp: g.hp, charge: g.charge,
            });
            r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
            const after = JSON.stringify({
                state: g.state, axis: g.axis, p: g.p, noise: g.noise, lights: g.lights, flowers: g.flowers,
                bloom: g.bloom, score: g.score, hp: g.hp, charge: g.charge,
            });
            assert.equal(after, before, `renderer mutated engine state on ${name}`);
            assert.equal(balance, 0, `unbalanced save/restore on ${name}`);
        }
        assert.ok(calls > 400);
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});

test('Stage 2 warning visuals: sweep and shard with warn > 0 never draw contracting rim circles', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    try {
        const arcs = [];
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'arc') return (...args) => arcs.push(args);
                if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const g = new engineMod.Game(namedLevel('掃光'));
        g.start();
        g.lights = [];
        g.noise = [
            { id: 1, kind: 'sweep', a: 0, w: 0.5, r0: 182, r1: 292, x: 237, y: 0, vx: 0, vy: 0, r: 5, warn: 1.0, life: 7 },
            { id: 2, kind: 'shard', x: 240, y: 40, vx: 100, vy: 0, r: 8, warn: 0.25 },
        ];
        const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => ctx });
        r.render(g, { theme: 'dark', reducedMotion: false, dt: 0 });
        // Rim contracting warning circles sit near (237, 0) or (240, 40) with radius 12..26 and full 2*PI sweep
        const rimCircles = arcs.filter(([x, y, rad, a0, a1]) =>
            Math.hypot(x - 237, y) < 35 && rad >= 10 && rad <= 30 && Math.abs((a1 - a0) - Math.PI * 2) < 0.01
        );
        assert.equal(rimCircles.length, 0, 'sweep/shard warn must NOT draw contracting warning circle');
        // Sweep warn SHOULD draw its directional arc at mid = (182 + 292) / 2 = 237 centered at origin
        const midArc = arcs.find(([x, y, rad]) => x === 0 && y === 0 && Math.abs(rad - 237) < 0.1);
        assert.ok(midArc, 'sweep warn must draw directional arc arrow at mid radius');
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
    }
});

test('Stage 2 rotating flowers: render calls rotate(game.turn) before drawing artCanvas without redrawing cache', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    let artClears = 0;
    const makeArtCtx = () => new Proxy({}, {
        get(t, k) {
            if (k in t) return t[k];
            if (k === 'clearRect') return () => { artClears++; };
            return () => {};
        },
        set(t, k, v) { t[k] = v; return true; },
    });
    globalThis.document = {
        createElement: () => ({ width: 0, height: 0, getContext: () => makeArtCtx() }),
    };
    try {
        const ops = [];
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'rotate') return a => ops.push(['rotate', Number(a.toFixed(6))]);
                if (k === 'drawImage') return () => ops.push(['drawImage']);
                if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const g = new engineMod.Game(namedLevel('轉鏡'));
        g.start();
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 6, radius: 92, time: 2 });
        const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => ctx });

        r.render(g, { theme: 'dark', reducedMotion: true, dt: 0 });
        assert.equal(artClears, 1, 'initial flower draw builds offscreen artCanvas once');

        // Rotate mirrors by 0.5 rad without changing flowers
        g.axis = g.level.axis + 0.5;
        ops.length = 0;
        r.render(g, { theme: 'dark', reducedMotion: true, dt: 0 });
        assert.equal(artClears, 1, 'rotating mirrors must NOT redraw cached flower canvas');
        const drawIdx = ops.findIndex(([op]) => op === 'drawImage');
        assert.ok(drawIdx > 0, 'drawImage should be called for cached flower layer');
        assert.deepEqual(ops[drawIdx - 1], ['rotate', 0.5], 'rotate(game.turn) must happen right before drawing flower layer');
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }
});

test('Stage 2 save timing, unlocking, next-stage ready flow, repeat guard, Stage 12 cap, and cross-tab merge', () => {
    const shared = new Map();
    const tabA = setupPage({ sharedValues: shared });
    const tabB = setupPage({ sharedValues: shared });
    const elA = id => tabA.elements.get(id);

    // Fresh save: Stages 1 & 2 open, Stage 3 (index 2) locked & disabled
    assert.equal(tabA.snapshot().unlocked, 2);
    assert.equal(tabA.levelButtons().length, 12);
    assert.equal(tabA.levelButtons()[2].disabled, true);
    elA('menu-toggle').click();
    tabA.levelButtons()[2].click();
    assert.equal(tabA.snapshot().levelIndex, 0, 'clicking locked Stage 3 must not switch');
    elA('drawer-close').click();

    // Clear Stage 1 in Tab A -> saved IMMEDIATELY before 1.2s delay finishes
    elA('start').click();
    playStage1WithCoach(tabA);
    assert.equal(tabA.snapshot().state, 'cleared');
    assert.equal(elA('overlay').hidden, true, 'still inside 1.2s showcase delay');
    const savedNow = JSON.parse(shared.get(storageMod.KEY));
    assert.equal(savedNow.records[0].cleared, true, 'clear must be saved immediately before 1.2s delay');
    assert.equal(tabA.snapshot().unlocked, 3);
    assert.equal(tabA.levelButtons()[2].disabled, false, 'Stage 3 must unlock after clearing Stage 1');

    // Finish 1.2s showcase -> Enter stops on Stage 2 ready screen; repeat Enter does NOT start
    tabA.frame(80, 1000 / 60);
    assert.equal(elA('overlay').hidden, false);
    assert.equal(elA('result-stars').hidden, false);
    tabA.key('keydown', 'Enter', { repeat: true });
    assert.equal(tabA.snapshot().state, 'cleared', 'repeated Enter must be ignored');
    tabA.key('keydown', 'Enter');
    assert.equal(tabA.snapshot().levelIndex, 1);
    assert.equal(tabA.snapshot().state, 'ready', 'Enter on cleared must stop at next stage ready screen');
    assert.equal(elA('title').textContent, '追影');
    tabA.key('keydown', 'Enter', { repeat: true });
    assert.equal(tabA.snapshot().state, 'ready', 'repeated Enter on ready must not auto-start');

    // Old Tab B clears Stage 2 -> merges with Tab A's Stage 1 clear so BOTH survive
    const elB = id => tabB.elements.get(id);
    elB('menu-toggle').click();
    tabB.levelButtons()[1].click();
    elB('start').click();
    playReplay(tabB, 2);
    const merged = JSON.parse(shared.get(storageMod.KEY));
    assert.equal(merged.records[0].cleared, true, 'Tab A Stage 1 clear preserved after Tab B save');
    assert.equal(merged.records[1].cleared, true, 'Tab B Stage 2 clear saved');
    assert.equal(tabB.snapshot().totalStars, 6);

    // First-time completion of all 12 stages shows '十二朵都開了' and Enter replays Stage 12 without jumping out of bounds
    const elevenDone = storageMod.fresh();
    for (let i = 0; i < 11; i++) elevenDone.records[i] = { cleared: true, safe: true, full: true, best: 40, score: 5000 };
    elevenDone.selected = 11;
    const h12 = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(elevenDone) } });
    h12.elements.get('start').click();
    playReplay(h12, 12);
    h12.frame(80, 1000 / 60);
    assert.equal(h12.elements.get('title').textContent, '十二朵都開了');
    assert.equal(h12.elements.get('start').textContent, '再開一朵');
    h12.key('keydown', 'Enter');
    assert.equal(h12.snapshot().levelIndex, 11, 'Stage 12 Enter must not jump past index 11');
    assert.equal(h12.snapshot().state, 'running');
});

test('Stage 2 drawCard keepsake export, toBlob error fallback, HUD safe/full badges, new SFX, and guide entries', () => {
    // 1. drawCard is read-only on game and renders 1200x1200 with finite coords and balanced save/restore
    let balance = 0;
    const texts = [];
    const cardCtx = new Proxy({}, {
        get(t, k) {
            if (k in t) return t[k];
            if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
            return (...args) => {
                for (const a of args) {
                    if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite drawCard arg in ${String(k)}`);
                }
                if (k === 'save') balance++;
                if (k === 'restore') balance--;
                if (k === 'fillText') texts.push(args[0]);
            };
        },
        set(t, k, v) { t[k] = v; return true; },
    });
    const g = new engineMod.Game(namedLevel('轉鏡'));
    g.start();
    g.axis = g.level.axis + 0.3;
    g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 12, radius: 140, time: 10 });
    g.fullBlasts = 3;
    g.score = 14835;
    g.time = 61.6;
    g.state = 'cleared';
    const cardCanvas = { width: 0, height: 0, getContext: () => cardCtx };
    const before = JSON.stringify({ axis: g.axis, score: g.score, time: g.time, stars: g.stars, flowers: g.flowers });
    assert.equal(rendererMod.drawCard(cardCanvas, g), true);
    assert.equal(JSON.stringify({ axis: g.axis, score: g.score, time: g.time, stars: g.stars, flowers: g.flowers }), before);
    assert.equal(cardCanvas.width, 1200);
    assert.equal(cardCanvas.height, 1200);
    assert.equal(balance, 0);
    assert.ok(texts.includes('轉鏡'));
    assert.ok(texts.includes('61.6 秒 · 14,835 分'));
    assert.ok(texts.includes('★★★'));
    assert.ok(texts.includes('鏡花六影 SIXFOLD · CashArcade'));

    // 2. Save button success downloads sixfold-01.png, plays starPickup, updates label, revokes URL after timer
    const hOk = setupPage({ blobMode: 'ok', withUrl: true, saved: makeStage1ClearedSave() });
    hOk.elements.get('start').click();
    playReplay(hOk, 1);
    hOk.frame(80, 1000 / 60);
    hOk.audioCalls.length = 0;
    hOk.elements.get('overlay-save').click();
    assert.deepEqual(hOk.downloads, [{ href: 'blob:sixfold-card', download: 'sixfold-01.png' }]);
    assert.equal(hOk.elements.get('overlay-save').textContent, '已保存 ✓');
    assert.ok(hOk.audioCalls.includes('starPickup'));
    hOk.flushTimers();
    assert.deepEqual(hOk.revoked, ['blob:sixfold-card']);

    // 3. Missing toBlob or null blob displays message in #result-note without breaking or touching #notice
    for (const opts of [{ blobMode: 'missing' }, { blobMode: 'null' }, { withUrl: false }]) {
        const hFail = setupPage({ ...opts, saved: makeStage1ClearedSave() });
        hFail.elements.get('start').click();
        playReplay(hFail, 1);
        hFail.frame(80, 1000 / 60);
        hFail.elements.get('overlay-save').click();
        assert.equal(hFail.elements.get('result-note').hidden, false);
        assert.equal(hFail.elements.get('result-note').textContent, '這個瀏覽器存不了圖片，請改用截圖。');
        assert.equal(hFail.elements.get('notice').textContent, '');
    }

    // 4. HUD safe/full states & new Stage 2 SFX (split, sweep warn, twin warn dedupe, silent other warns)
    const allOpen = storageMod.fresh();
    for (let i = 0; i < 12; i++) allOpen.records[i].cleared = true;
    allOpen.selected = levelsMod.LEVELS.findIndex(l => l.name === '重瓣');
    const hSfx = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(allOpen) } });
    assert.equal(hSfx.elements.get('hp-label').textContent, '無傷');
    assert.equal(hSfx.elements.get('hp-stat').dataset.safe, 'true');
    assert.equal(hSfx.elements.get('full').textContent, '0/4');
    hSfx.elements.get('start').click();
    const gs = hSfx.currentGame();
    hSfx.audioCalls.length = 0;
    gs.emit('split', { x: 0, y: 0, angle: 0 });
    gs.emit('warn', { x: 0, y: 0, kind: 'sweep' });
    gs.emit('warn', { x: 0, y: 0, kind: 'twin' });
    gs.emit('warn', { x: 10, y: 0, kind: 'twin' });
    gs.emit('warn', { x: 20, y: 0, kind: 'twin' });
    gs.emit('warn', { x: 0, y: 0, kind: 'drift' });
    gs.emit('warn', { x: 0, y: 0, kind: 'gem' });
    gs.fullBlasts = gs.level.star;
    gs.hits = 1;
    hSfx.frame(1, 0);
    hSfx.frame(1, 100);
    assert.ok(hSfx.audioCalls.includes('bubbleCrack'), 'split plays bubbleCrack');
    assert.ok(hSfx.audioCalls.includes('bubbleDrill'), 'sweep warn plays bubbleDrill');
    assert.equal(hSfx.audioCalls.filter(s => s === 'starBoss').length, 1, 'twin warn plays starBoss once per frame');
    assert.equal(hSfx.audioCalls.length, 3, 'other warns must stay silent');
    assert.equal(hSfx.elements.get('hp-label').textContent, 'LIFE');
    assert.equal(hSfx.elements.get('hp-stat').dataset.safe, 'false');
    assert.equal(hSfx.elements.get('full-stat').dataset.done, 'true');
    assert.equal(hSfx.elements.get('full').textContent, '★4/4');
    assert.equal(hSfx.snapshot().safe, false);
    assert.equal(hSfx.snapshot().full, true);
    assert.equal(hSfx.snapshot().fullBlasts, 4);

    // 5. Guide includes all 5 new Stage 2 topics
    const guide = html.match(/<details class="drawer-section guide">([\s\S]*?)<\/details>/);
    assert.ok(guide);
    for (const kw of ['碎晶', '掃光', '鏡魘', '會轉的鏡子', '三顆星']) {
        assert.ok(guide[1].includes(kw), `guide missing Stage 2 keyword: ${kw}`);
    }
});

test('Stage 2 result screen: card never covers the flower, note keeps its warm colour, and small text stays readable', () => {
    // Tablets shrink the disc; wide windows put the card beside it. Both must come before the phone layouts.
    const cleared = String.raw`\.arena:has\(> \.overlay\[data-state="cleared"\]:not\(\[hidden\]\)\) \.disc-frame`;
    assert.match(css, new RegExp(cleared + String.raw`\s*\{\s*transform: scale\(0\.\d+\);\s*transform-origin: 50% 0;`));
    const wide = css.indexOf('(min-aspect-ratio: 8/5)');
    assert.ok(wide > 0 && wide < css.indexOf('/* Portrait phone'), 'wide result layout must precede the phone rules');
    assert.match(css.slice(wide, css.indexOf('/* Portrait phone')), /\.disc-frame \{ transform: none; \}[\s\S]*position: fixed;/);

    assert.match(css, /\.overlay p\.result-note\.result-note \{[^}]*color: var\(--s-warm\)/);
    assert.match(css, /\.app-stage\[data-state="cleared"\] \.hud-bottom-right \{ visibility: hidden; \}/);

    for (const [, body] of css.matchAll(/(?:\.star-label|\.level-button[^{}]*|\.result-note|\[data-state="cleared"\][^{}]*) \{([^}]*)\}/g)) {
        for (const [, px] of body.matchAll(/font(?:-size)?:[^;]*?(\d+)px/g)) assert.ok(Number(px) >= 11, `text below 11px: ${body.trim()}`);
    }
    assert.match(css, /\.level-button small \{[^}]*font: 700 14px/);

    assert.doesNotMatch(html, /短暫無傷|多開放兩關/);
});

function makeFourClearSave(extra = {}) {
    const data = storageMod.fresh();
    for (let i = 0; i < 4; i++) {
        data.records[i] = { cleared: true, safe: true, full: false, best: 45 + i, score: 3000 + i * 100 };
    }
    return { ...data, ...extra };
}

test('Stage 3 endless unlock: blocked before 4 clears, opens at 4 clears, and persists mode across reload', () => {
    // Only 3 clears -> locked
    const three = storageMod.fresh();
    for (let i = 0; i < 3; i++) three.records[i].cleared = true;
    const hLocked = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(three) } });
    const elL = id => hLocked.elements.get(id);
    assert.equal(hLocked.snapshot().endlessOpen, false);
    assert.equal(elL('endless-card').disabled, true);
    assert.equal(elL('endless-card').textContent, '無盡萬花 · 再過 1 關開放');
    elL('menu-toggle').click();
    elL('endless-card').click();
    assert.equal(hLocked.snapshot().mode, 'stage', 'clicking locked endless card must not switch mode');

    // 4 clears -> open, select endless, verify menu/HUD, and reload stays in endless with ENDLESS_LEVEL music
    const shared = new Map([[storageMod.KEY, JSON.stringify(makeFourClearSave())]]);
    const h = setupPage({ sharedValues: shared });
    const el = id => h.elements.get(id);
    assert.equal(h.snapshot().endlessOpen, true);
    assert.equal(el('endless-card').disabled, false);
    assert.equal(el('endless-card').textContent, '無盡萬花 · 一朵接一朵，直到光散');
    assert.equal(el('music-track').textContent || html.includes('鏡花六影 · 單影'), true);

    el('menu-toggle').click();
    el('endless-card').click();
    assert.equal(h.snapshot().mode, 'endless');
    assert.equal(el('endless-card').getAttribute('aria-pressed'), 'true');
    assert.ok(h.levelButtons().every(b => b.getAttribute('aria-pressed') === 'false'), 'all 12 stage buttons must be aria-pressed=false in endless');
    assert.equal(el('hp-label').textContent, 'LIFE');
    assert.equal(el('hp-stat').dataset.safe, 'false');
    assert.equal(el('full-label').textContent, '花');
    assert.equal(el('full').textContent, '1');

    // Reloading with the same storage stays in endless mode
    const hReload = setupPage({ sharedValues: shared });
    assert.equal(hReload.snapshot().mode, 'endless');
    assert.equal(hReload.musicInit[0].initialLevel, scoreMod.ENDLESS_LEVEL);
    assert.equal(hReload.elements.get('endless-card').getAttribute('aria-pressed'), 'true');
});

test('Stage 3 endless loss saves immediately, shows bouquet result card without stars, and Enter starts a fresh seed', () => {
    const shared = new Map([[storageMod.KEY, JSON.stringify(makeFourClearSave())]]);
    const h = setupPage({ sharedValues: shared });
    const el = id => h.elements.get(id);
    el('menu-toggle').click();
    el('endless-card').click();
    el('start').click();
    const g1 = h.currentGame();
    const seed1 = g1.level.seed;
    assert.ok(h.musicCalls.some(c => c[0] === 'start' && c[1] === scoreMod.ENDLESS_LEVEL));

    // Advance 2 blooms so count = 2, check bloom banner + win SFX + HUD flower #3
    h.audioCalls.length = 0;
    g1.flowers.push({ points: [{ x: 0, y: 80 }], core: false, charge: 6, radius: 92, time: 2 });
    g1.bloom = g1.level.need;
    h.frame(1, 0);
    h.frame(1, 1000 / 60);
    assert.equal(g1.count, 1);
    assert.ok(h.audioCalls.includes('win'), 'bloom must play win SFX');
    assert.equal(el('bloom-banner').hidden, false);
    assert.match(el('bloom-banner').textContent, /^第 2 朵　/);
    assert.equal(el('full').textContent, '2');

    // Pausing preserves bloom banner (game-time countdown)
    h.key('keydown', 'KeyP');
    h.frame(200, 1000 / 60);
    assert.equal(el('bloom-banner').hidden, false, 'bloom banner must stay visible while paused');
    h.key('keydown', 'KeyP');

    // Second bloom -> count = 2, then lose via copy 1 hit
    g1.bloom = g1.level.need;
    h.frame(1, 0);
    h.frame(1, 1000 / 60);
    assert.equal(g1.count, 2);
    g1.hp = 1;
    g1.invuln = 0;
    const c1 = g1.copies[1];
    g1.noise.push({ id: 9999, kind: 'drift', x: c1.x, y: c1.y, vx: 0, vy: 0, r: 13, warn: 0 });
    h.neonCalls.length = 0;
    h.frame(2, 1000 / 60);

    // Saved immediately, bloom banner hidden, overlay uses data-state="cleared" while game state is lost
    assert.equal(h.snapshot().state, 'lost');
    assert.equal(el('bloom-banner').hidden, true);
    assert.equal(el('overlay').hidden, false);
    assert.equal(el('overlay').dataset.state, 'cleared');
    assert.equal(el('overlay-kicker').textContent, '無盡萬花 · 分身撞上雜訊');
    assert.equal(el('title').textContent, '開了 2 朵花');
    assert.equal(el('result-stars').hidden, true);
    assert.equal(el('overlay-retry').hidden, true);
    assert.equal(el('overlay-save').hidden, false);
    assert.equal(el('overlay-save').textContent, '保存萬花圖');
    assert.equal(el('start').textContent, '再開一局 →');
    assert.equal(el('result-note').textContent, '新紀錄：最多朵、最高分');
    assert.ok(h.neonCalls.every(c => c.strength === 0.8), 'endless bouquet result must use dimmed clear glow');

    const persisted = JSON.parse(shared.get(storageMod.KEY));
    assert.equal(persisted.endless.flowers, 2);
    assert.equal(persisted.endless.runs, 1);
    assert.ok(persisted.endless.score >= 900);
    assert.match(el('endless-card').textContent, /^無盡萬花 · 最多 2 朵 · 最高 /);

    // Save bouquet PNG succeeds with filename sixfold-endless-2.png
    el('overlay-save').click();
    assert.deepEqual(h.downloads, [{ href: 'blob:sixfold-card', download: 'sixfold-endless-2.png' }]);

    // Press Enter -> starts a brand new endless run with a different seed
    h.key('keydown', 'Enter');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.snapshot().mode, 'endless');
    assert.notEqual(h.currentGame().level.seed, seed1, 'new endless run must use a fresh seed');
});

test('Stage 3 mode switching clears residual input, bloom banner, and previous result overlays in both directions', () => {
    const h = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(makeFourClearSave()) } });
    const el = id => h.elements.get(id);

    // Start endless, hold movement key, trigger bloom banner, then switch to Stage 1
    el('menu-toggle').click();
    el('endless-card').click();
    el('start').click();
    h.key('keydown', 'ArrowRight');
    const ge = h.currentGame();
    ge.bloom = ge.level.need;
    h.frame(1, 0);
    h.frame(1, 1000 / 60);
    assert.equal(el('bloom-banner').hidden, false);

    el('menu-toggle').click();
    h.levelButtons()[0].click();
    assert.equal(h.snapshot().mode, 'stage');
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(el('bloom-banner').hidden, true, 'switching to stage must hide bloom banner');
    assert.deepEqual(h.currentGame().move, { x: 0, y: 0 }, 'switching to stage must clear residual movement');
    assert.equal(el('full-label').textContent, 'FULL');
    assert.equal(el('overlay').dataset.state, 'ready');
    assert.equal(el('overlay-save').hidden, true);
    assert.equal(el('result-stars').hidden, true);

    // Clear Stage 1 so 1.2s cleared showcase is pending -> switch to endless mid-showcase
    el('start').click();
    playReplay(h, 1);
    assert.equal(h.snapshot().pendingClear, true);
    el('menu-toggle').click();
    el('endless-card').click();
    assert.equal(h.snapshot().mode, 'endless');
    assert.equal(h.snapshot().pendingClear, false, 'switching to endless must cancel pending stage clear');
    h.frame(100, 1000 / 60);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(el('title').textContent, '無盡萬花', 'stale stage result overlay must not pop up in endless');
});

test('Stage 3 endless music phase tracks game.phase monotonically and resets to 0 on restart', () => {
    const h = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(makeFourClearSave({ mode: 'endless' })) } });
    const el = id => h.elements.get(id);
    el('start').click();
    const g = h.currentGame();
    h.musicCalls.length = 0;

    // Advance blooms through flowers 1..9 (phases 0,0,1,1,1,2,2,2,3) and flower 10 (phase 2 -> stays 3)
    const phasesSent = () => h.musicCalls.filter(c => c[0] === 'phase').map(c => c[1]);
    for (let i = 0; i < 9; i++) {
        g.bloom = g.level.need;
        h.frame(1, 0);
        h.frame(1, 1000 / 60);
    }
    assert.deepEqual(phasesSent(), [1, 2, 3], 'music.phase must follow game.phase monotonically: 1, 2, 3');

    // Restart via KeyR -> phase resets to 0, so reaching flower 3 sends phase 1 again
    h.musicCalls.length = 0;
    h.key('keydown', 'KeyR');
    assert.equal(h.snapshot().musicPhase, 0);
    const g2 = h.currentGame();
    for (let i = 0; i < 2; i++) {
        g2.bloom = g2.level.need;
        h.frame(1, 0);
        h.frame(1, 1000 / 60);
    }
    assert.deepEqual(phasesSent(), [1], 'after restart, phase starts from 0 and emits 1 again at flower 3');
});

test('Stage 3 endless bouquet export handles missing toBlob gracefully, drawBouquetCard handles 0 and 14 flowers read-only, and renderer caches bouquet & stops redrawing', () => {
    // 1. Missing toBlob in endless result shows #result-note without throwing or touching #notice
    const hFail = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(makeFourClearSave({ mode: 'endless' })) }, blobMode: 'missing' });
    hFail.elements.get('start').click();
    const gf = hFail.currentGame();
    gf.hp = 1;
    gf.invuln = 0;
    gf.noise.push({ id: 5001, kind: 'drift', x: gf.p.x, y: gf.p.y, vx: 0, vy: 0, r: 13, warn: 0 });
    hFail.frame(2, 1000 / 60);
    assert.equal(hFail.elements.get('title').textContent, '第一朵還沒開完');
    hFail.elements.get('overlay-save').click();
    assert.equal(hFail.elements.get('result-note').hidden, false);
    assert.equal(hFail.elements.get('result-note').textContent, '這個瀏覽器存不了圖片，請改用截圖。');
    assert.equal(hFail.elements.get('notice').textContent, '');

    // 2. drawBouquetCard handles 0 flowers and 14 flowers (> 13 note), 1200x1200, balanced save/restore, read-only
    const origEngine = globalThis.SixfoldEngine;
    const origEndless = globalThis.SixfoldEndless;
    const origRenderer = globalThis.SixfoldRenderer;
    const origBouquet = globalThis.SixfoldBouquet;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;
    globalThis.SixfoldEngine = engineMod;
    globalThis.SixfoldEndless = endlessMod;
    globalThis.SixfoldRenderer = rendererMod;
    globalThis.SixfoldBouquet = bouquetMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    try {
        for (const flowerCount of [0, 14]) {
            let balance = 0;
            const texts = [];
            const ctx = new Proxy({}, {
                get(t, k) {
                    if (k in t) return t[k];
                    if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                    return (...args) => {
                        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite ${String(k)}`);
                        if (k === 'save') balance++;
                        if (k === 'restore') balance--;
                        if (k === 'fillText') texts.push(args[0]);
                    };
                },
                set(t, k, v) { t[k] = v; return true; },
            });
            const eg = new endlessMod.EndlessGame(77);
            eg.start();
            for (let i = 0; i < flowerCount; i++) {
                eg.flowers.push({ points: [{ x: 0, y: 100 }], core: false, charge: 6, radius: 90, time: i + 1 });
                eg.bloom = eg.level.need;
                eg.step(engineMod.STEP);
            }
            eg.state = 'lost';
            const before = JSON.stringify({ count: eg.count, score: eg.score, time: eg.time, gardenLen: eg.garden.length });
            const out = { width: 0, height: 0, getContext: () => ctx };
            assert.equal(bouquetMod.drawBouquetCard(out, eg), true);
            assert.equal(out.width, 1200);
            assert.equal(out.height, 1200);
            assert.equal(balance, 0);
            assert.equal(JSON.stringify({ count: eg.count, score: eg.score, time: eg.time, gardenLen: eg.garden.length }), before);
            assert.ok(texts.includes(`無盡萬花 ${flowerCount} 朵`));
            assert.ok(texts.includes('鏡花六影 SIXFOLD · CashArcade'));
            assert.equal(texts.some(t => t.includes('只畫出最後 13 朵')), flowerCount > 13);
            assert.equal(texts.some(t => t.includes('★') || t.includes('☆')), false, 'bouquet card must not draw stars');
        }

        // 3. Renderer mirror transition (bloom) clears artCanvas, never mutates game, and bouquet stops redrawing after 1.5s
        let miniClears = 0;
        const makeOffCtx = () => new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'clearRect') return () => { miniClears++; };
                if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => makeOffCtx() }) };
        let mainBalance = 0;
        const mainCtx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return (...args) => {
                    for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite ${String(k)}`);
                    if (k === 'save') mainBalance++;
                    if (k === 'restore') mainBalance--;
                };
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => mainCtx });
        const eg = new endlessMod.EndlessGame(19);
        eg.start();
        for (let i = 0; i < 3; i++) {
            eg.flowers.push({ points: [{ x: 0, y: 110 }], core: false, charge: 6, radius: 92, time: i + 1 });
            eg.bloom = eg.level.need;
            eg.step(engineMod.STEP);
            for (const ev of eg.drain()) r.event(ev, eg);
            r.render(eg, { theme: 'dark', reducedMotion: false, dt: 0.1 });
        }
        assert.equal(mainBalance, 0);
        // Enter lost bouquet state -> reveals progressively over 1.5s, then bouquetDone = true & busy = false
        eg.state = 'lost';
        r.fx?.clear();
        r.render(eg, { theme: 'dark', reducedMotion: false, dt: 0 });
        assert.equal(r.bouquetShown, 1);
        assert.equal(r.busy, true);
        for (let i = 0; i < 35; i++) r.render(eg, { theme: 'dark', reducedMotion: false, dt: 0.05 });
        assert.equal(r.bouquetDone, true);
        assert.equal(r.bouquetShown, 3);
        assert.equal(r.busy, false, 'renderer.busy must turn false once bouquet finishes revealing');
        assert.equal(mainBalance, 0);
        assert.ok(miniClears >= 1);
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.SixfoldEndless = origEndless;
        globalThis.SixfoldRenderer = origRenderer;
        globalThis.SixfoldBouquet = origBouquet;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }

    // 4. Guide includes both Stage 3 topics
    const guide = html.match(/<details class="drawer-section guide">([\s\S]*?)<\/details>/);
    assert.ok(guide);
    assert.ok(guide[1].includes('無盡萬花'), 'guide must document 無盡萬花');
    assert.ok(guide[1].includes('萬花圖'), 'guide must document 萬花圖');
});

test('Stage 4 copy & meta fixes: accurate endless guide text and concise meta description with 無盡萬花 & 萬花圖', () => {
    const guide = html.match(/<details class="drawer-section guide">([\s\S]*?)<\/details>/);
    assert.ok(guide);
    assert.doesNotMatch(guide[1], /第 7 朵起難度會逐朵攀升/);
    assert.match(guide[1], /第 6 到第 9 朵.*輪流.*一輪比一輪難/);

    const descMatch = html.match(/<meta name="description" content="([^"]+)"/);
    assert.ok(descMatch, 'meta description must exist');
    const desc = descMatch[1];
    assert.match(desc, /無盡萬花/);
    assert.match(desc, /萬花圖/);
    assert.ok(desc.length <= 100, `meta description should stay one concise sentence (got ${desc.length} chars)`);
    assert.equal((desc.match(/。/g) || []).length, 1, 'meta description should be a single sentence');
});

test('Stage 4 music track label updates immediately on stage/endless selection without overwriting playing, muted, or unsupported text', () => {
    const allOpen = makeFourClearSave();
    for (let i = 0; i < 12; i++) allOpen.records[i].cleared = true;

    // 1. Mock CashArcadeMusic: selecting Stage 5, Stage 9, Endless, Stage 1 updates #music-track immediately
    const h = setupPage({ saved: { [storageMod.KEY]: JSON.stringify(allOpen) } });
    const el = id => h.elements.get(id);

    el('menu-toggle').click();
    h.levelButtons()[4].click(); // Stage 5 -> 十字迴廊
    assert.equal(el('music-track').textContent, '鏡花六影 · 十字迴廊 · 待命');

    el('menu-toggle').click();
    h.levelButtons()[8].click(); // Stage 9 -> 六瓣
    assert.equal(el('music-track').textContent, '鏡花六影 · 六瓣 · 待命');

    el('menu-toggle').click();
    el('endless-card').click(); // Endless -> 無盡萬花
    assert.equal(el('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命');

    el('menu-toggle').click();
    h.levelButtons()[0].click(); // Stage 1 -> 單影
    assert.equal(el('music-track').textContent, '鏡花六影 · 單影 · 待命');

    // 2. Playing: do not overwrite playing track text when volume/ui events fire mid-run
    el('start').click();
    el('music-track').textContent = '鏡花六影 · 單影';
    el('music-volume').fire('input');
    assert.equal(el('music-track').textContent, '鏡花六影 · 單影', 'playing track label must not be overwritten');

    // 3. Muted: track label still updates accurately when switching stages/endless while muted
    const hMuted = setupPage({
        saved: {
            [storageMod.KEY]: JSON.stringify(allOpen),
            'casharcade-sixfold-music-muted': '1',
        },
    });
    const elM = id => hMuted.elements.get(id);
    elM('music-track').textContent = '鏡花六影 · 單影 · 待命';
    elM('menu-toggle').click();
    hMuted.levelButtons()[4].click();
    assert.equal(elM('music-track').textContent, '鏡花六影 · 十字迴廊 · 待命', 'muted track label must still reflect selected stage');
    elM('menu-toggle').click();
    elM('endless-card').click();
    assert.equal(elM('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命', 'muted track label must still reflect endless mode');

    // 4. Unsupported (no CashArcadeMusic): keep unavailable message untouched
    const hNoMusic = setupPage({ audio: false, saved: { [storageMod.KEY]: JSON.stringify(allOpen) } });
    const elN = id => hNoMusic.elements.get(id);
    assert.equal(elN('music-track').textContent, '音樂暫不可用；可正常遊玩');
    elN('menu-toggle').click();
    hNoMusic.levelButtons()[4].click();
    assert.equal(elN('music-track').textContent, '音樂暫不可用；可正常遊玩');
    elN('menu-toggle').click();
    elN('endless-card').click();
    assert.equal(elN('music-track').textContent, '音樂暫不可用；可正常遊玩');

    // 5. Real music.js integration: updates on selection, survives volume slider, and preserves browser-unsupported message
    const realCtx = {};
    vm.createContext(realCtx);
    vm.runInContext(read('music.js'), realCtx, { filename: 'music.js' });
    const realMusic = realCtx.CashArcadeMusic;
    assert.ok(realMusic);

    // Run controller with real music.js and no AudioContext (unsupported browser audio)
    const docEvents = new Map();
    const els = new Map();
    for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*)\bid="([^"]+)"([^>]*)>/gi)) {
        const handlers = new Map();
        const attrs = {};
        const elStub = {
            id: m[3], tagName: m[1].toUpperCase(), className: '', hidden: false, disabled: false, inert: false,
            value: '65', width: 640, height: 640, clientWidth: 640, children: [], style: {}, dataset: {},
            textContent: '', innerHTML: '',
            classList: { add() {}, remove() {}, contains: () => false },
            addEventListener(t, fn) { if (!handlers.has(t)) handlers.set(t, []); handlers.get(t).push(fn); },
            fire(t, ex = {}) { for (const fn of handlers.get(t) || []) fn({ target: elStub, preventDefault() {}, ...ex }); },
            click() { elStub.fire('click'); },
            getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) }),
            getBoundingClientRect: () => ({ width: 640, height: 640, left: 0, top: 0 }),
            replaceChildren(...nodes) { elStub.children.length = 0; elStub.children.push(...nodes); },
            append(...nodes) { elStub.children.push(...nodes); },
            appendChild(n) { elStub.children.push(n); return n; },
            setAttribute(k, v) { attrs[k] = String(v); },
            getAttribute(k) { return attrs[k]; },
            focus() {},
            setPointerCapture() {},
            matches: () => false,
            closest: () => null,
        };
        els.set(m[3], elStub);
    }
    const storeMap = new Map([[storageMod.KEY, JSON.stringify(allOpen)]]);
    const box = {
        document: {
            documentElement: { dataset: {} }, hidden: false, fullscreenElement: null,
            createElement: tag => {
                const h2 = new Map();
                const a2 = {};
                const node = {
                    tagName: tag.toUpperCase(), children: [], dataset: {}, style: {}, textContent: '', disabled: false,
                    addEventListener(t, fn) { if (!h2.has(t)) h2.set(t, []); h2.get(t).push(fn); },
                    click() { for (const fn of h2.get('click') || []) fn({ target: node }); },
                    append(...ns) { node.children.push(...ns); },
                    appendChild(n) { node.children.push(n); return n; },
                    setAttribute(k, v) { a2[k] = String(v); },
                    getAttribute(k) { return a2[k]; },
                };
                return node;
            },
            getElementById: id => els.get(id),
            addEventListener(t, fn) { if (!docEvents.has(t)) docEvents.set(t, []); docEvents.get(t).push(fn); },
        },
        window: { addEventListener() {} },
        localStorage: { getItem: k => storeMap.get(k) ?? null, setItem: (k, v) => storeMap.set(k, String(v)) },
        SixfoldLevels: levelsMod,
        SixfoldEngine: engineMod,
        SixfoldEndless: endlessMod,
        SixfoldScore: scoreMod,
        SixfoldStorage: storageMod,
        CashArcadeFX: loadArcadeFx(),
        SixfoldRenderer: rendererMod,
        SixfoldBouquet: bouquetMod,
        CashArcadeAudio: { create: () => ({ resume() {}, play() {}, isMuted: () => false, musicOutput: () => null }) },
        CashArcadeMusic: realMusic,
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        requestAnimationFrame: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
    };
    vm.createContext(box);
    vm.runInContext(read('sixfold/game.js'), box, { filename: 'sixfold/game.js' });

    const collectBtns = node => {
        const out = [];
        for (const c of node.children || []) {
            if (c.tagName === 'BUTTON') out.push(c);
            out.push(...collectBtns(c));
        }
        return out;
    };
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 單影 · 待命');
    // Select Stage 5 -> immediately updates; moving volume slider keeps Stage 5 label
    collectBtns(els.get('levels'))[4].click();
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 十字迴廊 · 待命');
    els.get('music-volume').value = '80';
    els.get('music-volume').fire('input');
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 十字迴廊 · 待命');

    // Select Endless -> immediately updates; muting, adjusting volume, and switching stages while muted keep accurate track name
    els.get('endless-card').click();
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命');
    els.get('music-toggle').click(); // mute
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命', 'muting on Endless ready must not revert track to 單影');
    els.get('music-volume').value = '40';
    els.get('music-volume').fire('input');
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命', 'volume change while muted must keep Endless track');
    collectBtns(els.get('levels'))[4].click(); // switch to Stage 5 while muted
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 十字迴廊 · 待命', 'switching stage while muted must update track');
    els.get('endless-card').click(); // back to Endless while muted
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命');
    els.get('music-quick').click(); // unmute via toolbar button
    assert.equal(els.get('music-track').textContent, '鏡花六影 · 無盡萬花 · 待命');

    // Press Start with unsupported audioOutput (returns null) -> real music.js marks unavailable
    els.get('start').click();
    assert.match(els.get('music-track').textContent, /無法播放/);
    const unsupportedText = els.get('music-track').textContent;
    // Switching stage/endless after music.js failed must NOT overwrite the unsupported message
    collectBtns(els.get('levels'))[8].click();
    assert.equal(els.get('music-track').textContent, unsupportedText);
    els.get('endless-card').click();
    assert.equal(els.get('music-track').textContent, unsupportedText);
});

test('Stage 4 mirror transition copy slide: new copies emerge from player, converge at 0.5s, never mutate game.copies, and snap under reducedMotion', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origEndless = globalThis.SixfoldEndless;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;
    globalThis.SixfoldEngine = engineMod;
    globalThis.SixfoldEndless = endlessMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    // Omit document so render draws vector copy rings directly with unique radii (BODY+1.2 / BODY+0.6)
    globalThis.document = undefined;

    function prepareMirrorIncrease(targetIndex) {
        const eg = new endlessMod.EndlessGame(42);
        eg.start();
        for (let i = 0; i < targetIndex - 1; i++) {
            eg.bloom = eg.level.need;
            eg.step(engineMod.STEP);
            eg.drain();
        }
        // Place player clearly away from origin and mirror lines, stationary
        eg.p.x = 130;
        eg.p.y = 85;
        eg.p.vx = 0;
        eg.p.vy = 0;
        eg.move = { x: 0, y: 0 };
        eg.target = null;
        return eg;
    }

    function captureCopyCenters(renderer, eg, reducedMotion) {
        const rings = [];
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'arc') {
                    return (x, y, rad) => {
                        if (Math.abs(rad - (engineMod.BODY + 1.2)) < 1e-6) rings.push({ x, y, player: true });
                        else if (Math.abs(rad - (engineMod.BODY + 0.6)) < 1e-6) rings.push({ x, y, player: false });
                    };
                }
                if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        renderer.ctx = ctx;
        const before = JSON.stringify(eg.copies);
        renderer.render(eg, { theme: 'dark', reducedMotion, dt: 0 });
        const after = JSON.stringify(eg.copies);
        assert.equal(after, before, 'render must never mutate game.copies');
        return rings;
    }

    const near = (a, b, eps = 1e-5) => Math.hypot(a.x - b.x, a.y - b.y) <= eps;

    try {
        // Test both 1->2 mirrors (flower 2->3, 2->4 copies) and 2->3 mirrors (flower 5->6, 4->6 copies)
        for (const [targetIndex, oldCount, newCount] of [[2, 2, 4], [5, 4, 6]]) {
            const eg = prepareMirrorIncrease(targetIndex);
            const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => null });

            // Trigger bloom right now -> mirror count increases, changing === 1 (trT === 0)
            eg.bloom = eg.level.need;
            eg.step(engineMod.STEP);
            const bloomEv = eg.drain().find(ev => ev.type === 'bloom');
            assert.ok(bloomEv);
            assert.equal(bloomEv.from * 2, oldCount);
            assert.equal(eg.copies.length, newCount);
            r.event(bloomEv, eg);

            // 1. Right at mirror switch (trT = 0): newly added copies start at player's position
            const realCopiesAtStart = eg.copies.map(c => ({ ...c }));
            const drawnAt0 = captureCopyCenters(r, eg, false);
            assert.equal(drawnAt0.length, newCount);
            // Player + (newCount - oldCount) newly spawned copies must be right at game.p
            const atPlayerCount = drawnAt0.filter(pt => near(pt, eg.p, 1e-5)).length;
            assert.equal(
                atPlayerCount,
                1 + (newCount - oldCount),
                `at trT=0 (${oldCount}->${newCount} copies), player + ${newCount - oldCount} new copies must start at player position`
            );
            // Meanwhile engine's real copies are already spread symmetrically (hitbox positions unaffected)
            const realAtPlayer = realCopiesAtStart.filter(pt => near(pt, eg.p, 1)).length;
            assert.equal(realAtPlayer, 1, 'real game.copies must stay at full symmetric collision positions');

            // 2. Mid-transition (~0.25s): new copies are strictly en route between game.p and final copies
            for (let i = 0; i < 30; i++) eg.step(engineMod.STEP); // 30 / 120 = 0.25s
            const drawnMid = captureCopyCenters(r, eg, false);
            assert.equal(drawnMid.length, newCount);
            const midAtPlayer = drawnMid.filter(pt => near(pt, eg.p, 1e-3)).length;
            assert.equal(midAtPlayer, 1, 'at 0.25s new copies must have moved away from player');
            const midAtFinal = drawnMid.filter(pt => eg.copies.some(c => near(pt, c, 1e-2))).length;
            assert.ok(midAtFinal < newCount, 'at 0.25s new copies must not have snapped to final positions yet');

            // 3. At >= 0.5s: every rendered copy coincides completely with game.copies
            for (let i = 0; i < 30; i++) eg.step(engineMod.STEP); // total 0.50s
            const drawnEnd = captureCopyCenters(r, eg, false);
            assert.equal(drawnEnd.length, newCount);
            for (const c of eg.copies) {
                assert.ok(drawnEnd.some(pt => near(pt, c, 1e-5)), 'after 0.5s every copy must match game.copies');
            }
        }

        // 4. System prefers-reduced-motion: snaps straight to game.copies even at trT = 0
        for (const preReduced of [true, false]) {
            const eg = prepareMirrorIncrease(5); // 2 -> 3 mirrors (4 -> 6 copies)
            const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => null });
            r.reducedMotion = preReduced;
            eg.bloom = eg.level.need;
            eg.step(engineMod.STEP);
            for (const ev of eg.drain()) r.event(ev, eg);

            const drawnReduced = captureCopyCenters(r, eg, true);
            assert.equal(drawnReduced.length, 6);
            for (const c of eg.copies) {
                assert.ok(
                    drawnReduced.some(pt => near(pt, c, 1e-5)),
                    `reducedMotion (pre=${preReduced}) must place every copy directly at game.copies at trT=0`
                );
            }
            assert.equal(drawnReduced.filter(pt => near(pt, eg.p, 1)).length, 1);
        }

        // 5. Same transition slide verified when sprite caching (drawImage) is enabled
        globalThis.document = {
            createElement() {
                return {
                    width: 0, height: 0,
                    getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) }),
                };
            },
        };
        const egSp = prepareMirrorIncrease(2); // 1 -> 2 mirrors (2 -> 4 copies)
        egSp.charge = 0;
        egSp.lights = [];
        egSp.noise = [];
        egSp.flowers = [];
        const rSp = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => null });
        egSp.bloom = egSp.level.need;
        egSp.step(engineMod.STEP);
        for (const ev of egSp.drain()) rSp.event(ev, egSp);
        const captureSpriteCenters = reduced => {
            const centers = [];
            rSp.ctx = new Proxy({}, {
                get(t, k) {
                    if (k in t) return t[k];
                    if (k === 'drawImage') return (img, dx, dy, dw, dh) => {
                        if (img === rSp.sprites.get('player')?.canvas || img === rSp.sprites.get('copy')?.canvas) {
                            centers.push({ x: dx + dw * 0.5, y: dy + dh * 0.5 });
                        }
                    };
                    if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                    return () => {};
                },
                set(t, k, v) { t[k] = v; return true; },
            });
            rSp.render(egSp, { theme: 'dark', reducedMotion: reduced, dt: 0 });
            return centers;
        };
        const sp0 = captureSpriteCenters(false);
        assert.equal(sp0.length, 4);
        assert.equal(sp0.filter(pt => near(pt, egSp.p, 1e-5)).length, 3, 'sprite mode: player + 2 new copies start at game.p');
        for (let i = 0; i < 60; i++) egSp.step(engineMod.STEP); // 0.5s
        const spEnd = captureSpriteCenters(false);
        assert.equal(spEnd.length, 4);
        for (const c of egSp.copies) {
            assert.ok(spEnd.some(pt => near(pt, c, 1e-5)), 'sprite mode: copies converge with game.copies at 0.5s');
        }
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.SixfoldEndless = origEndless;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }
});

test('Stage 4 renderer caching: reuses disc radial gradient and caches glowing sprites without leaking shadowBlur onto drawImage', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();

    let offCreated = 0;
    globalThis.document = {
        createElement() {
            offCreated++;
            return {
                width: 0, height: 0,
                getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) }),
            };
        },
    };

    try {
        const stack = [];
        const cur = { shadowBlur: 0 };
        let gradients = 0;
        let shadowDraws = 0;
        let shadowOnImage = 0;
        let balance = 0;
        const grad = { addColorStop() {} };
        const DRAW_OPS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'drawImage']);
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in cur) return cur[k];
                if (k in t) return t[k];
                if (k === 'createRadialGradient') return () => { gradients++; return grad; };
                return () => {
                    if (k === 'save') { balance++; stack.push({ ...cur }); }
                    else if (k === 'restore') { balance--; Object.assign(cur, stack.pop() || {}); }
                    else if (DRAW_OPS.has(k)) {
                        if (Number(cur.shadowBlur) > 0) {
                            shadowDraws++;
                            if (k === 'drawImage') shadowOnImage++;
                        }
                    }
                };
            },
            set(t, k, v) {
                if (k in cur) cur[k] = v;
                else t[k] = v;
                return true;
            },
        });

        const g = new engineMod.Game(levelsMod.LEVELS.find(l => l.id === 12));
        g.start();
        g.charge = 12;
        g.bloom = 25;
        g.addRing();
        for (let i = 0; i < 6; i++) g.lights.push({ id: 10 + i, x: 100 * Math.cos(i), y: 100 * Math.sin(i), life: 6, ring: 0 });
        g.noise.push(
            { id: 1, kind: 'drift', x: 120, y: 40, vx: -30, vy: 10, r: 13, warn: 0 },
            { id: 2, kind: 'seek', x: -110, y: 80, vx: 20, vy: -20, r: 12, warn: 0 },
            { id: 3, kind: 'gem', x: -60, y: -130, vx: 15, vy: 20, r: 17, warn: 0 },
            { id: 4, kind: 'shard', x: -40, y: -110, vx: 100, vy: 50, r: 8, warn: 0 },
            { id: 5, kind: 'sweep', a: 0.4, w: 0.5, r0: 182, r1: 292, x: 200, y: 80, vx: 0, vy: 0, r: 5, warn: 0, life: 5 }
        );
        g.addTwin();
        for (const n of g.noise) if (n.kind === 'twin') n.warn = 0;

        const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 375, getContext: () => ctx });
        // Warmup frame builds disc gradient + sprite cache
        r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        assert.equal(gradients, 1, 'disc gradient built once on warmup');
        assert.equal(balance, 0);
        const offAfterWarmup = offCreated;

        // 10 steady frames: 0 new gradients, 0 new offscreen canvases, low shadowBlur draws, 0 shadowBlur on drawImage
        shadowDraws = 0;
        for (let i = 0; i < 10; i++) {
            r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        }
        assert.equal(gradients, 1, 'steady frames must reuse cached disc gradient');
        assert.equal(offCreated, offAfterWarmup, 'steady frames must reuse cached sprites');
        assert.equal(shadowOnImage, 0, 'shadowBlur must never leak onto drawImage');
        assert.ok(shadowDraws / 10 < 15, `expected < 15 shadowBlur draws/frame, got ${(shadowDraws / 10).toFixed(1)}`);
        assert.equal(balance, 0);

        // Switching theme rebuilds gradient once and invalidates sprite cache cleanly
        r.render(g, { theme: 'light', reducedMotion: false, dt: 1 / 60 });
        assert.equal(gradients, 2, 'theme switch creates light disc gradient once');
        r.render(g, { theme: 'light', reducedMotion: false, dt: 1 / 60 });
        assert.equal(gradients, 2, 'subsequent light frame reuses light disc gradient');
        assert.equal(balance, 0);
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }
});

test('Audit #6: renderer defines ensureDiscGradient/getSprite once, preserves caches across reset/start, and rebuilds on size/ratio/theme change', () => {
    const rendererSrc = read('sixfold/renderer.js');
    assert.equal((rendererSrc.match(/^\s+ensureDiscGradient\s*\(/gm) || []).length, 1, 'ensureDiscGradient must be defined only once');
    assert.equal((rendererSrc.match(/^\s+getSprite\s*\(/gm) || []).length, 1, 'getSprite must be defined only once');

    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;
    globalThis.SixfoldEngine = engineMod;

    let dpr = 1;
    const makeFx = () => {
        const box = { devicePixelRatio: dpr };
        vm.createContext(box);
        vm.runInContext(read('arcade-fx.js'), box, { filename: 'arcade-fx.js' });
        return box.CashArcadeFX;
    };
    globalThis.CashArcadeFX = makeFx();

    let offCreated = 0;
    globalThis.document = {
        createElement() {
            offCreated++;
            return {
                width: 0, height: 0,
                getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => ((t[k] = v), true) }),
            };
        },
    };

    try {
        let gradients = 0;
        const grad = { addColorStop() {} };
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in t) return t[k];
                if (k === 'createRadialGradient') return () => { gradients++; return grad; };
                return () => {};
            },
            set(t, k, v) { t[k] = v; return true; },
        });
        const canvas = { width: 640, height: 640, clientWidth: 640, getContext: () => ctx };
        const r = new rendererMod.Renderer(canvas);
        const g = new engineMod.Game(levelsMod.LEVELS[0]);
        g.start();
        g.charge = 6;

        r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        const gradsAfter1 = gradients;
        const offAfter1 = offCreated;
        assert.ok(r.sprites.size > 0);

        // reset() and start event (which call resetBouquet()) must keep sprites & discGrad intact
        r.reset();
        r.event({ type: 'start' }, g);
        assert.ok(r.sprites.size > 0, 'reset/resetBouquet must not clear sprite cache');
        assert.ok(r.discGrad !== null, 'reset/resetBouquet must not clear discGrad cache');
        r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        assert.equal(gradients, gradsAfter1, 'discGrad must survive across runs');
        assert.equal(offCreated, offAfter1, 'sprites must survive across runs');

        // Changing DPR ratio rebuilds caches
        dpr = 2;
        globalThis.CashArcadeFX = makeFx();
        r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        assert.equal(gradients, gradsAfter1 + 1, 'ratio change must rebuild discGrad');
        assert.ok(offCreated > offAfter1, 'ratio change must rebuild sprites');
        const gradsAfterDpr = gradients;
        const offAfterDpr = offCreated;

        // Changing canvas size rebuilds caches
        globalThis.CashArcadeFX = undefined;
        canvas.width = 960;
        canvas.height = 960;
        r.render(g, { theme: 'dark', reducedMotion: false, dt: 1 / 60 });
        assert.equal(gradients, gradsAfterDpr + 1, 'canvas resize must rebuild discGrad');
        assert.ok(offCreated > offAfterDpr, 'canvas resize must rebuild sprites');
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }
});

test('Audit #1: Tab-focused toolbar buttons activate with Enter/Space (ready and running), while mouse-clicking toolbar still returns focus to canvas', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);

    // 1. Ready state: Tab focus onto #menu-toggle -> Enter & Space must NOT start game or preventDefault
    el('menu-toggle').focus();
    const evEnterReady = h.key('keydown', 'Enter');
    assert.equal(evEnterReady.prevented, undefined, 'Enter on focused toolbar button must not be prevented');
    assert.equal(h.snapshot().state, 'ready', 'Enter on focused #menu-toggle must not start game');
    const evSpaceReady = h.key('keydown', 'Space');
    assert.equal(evSpaceReady.prevented, undefined, 'Space on focused toolbar button must not be prevented');
    assert.equal(h.snapshot().state, 'ready', 'Space on focused #menu-toggle must not start game');

    // 2. Running state: Tab focus onto #pause or #sound-quick -> Space must NOT be prevented
    el('start').click();
    assert.equal(h.snapshot().state, 'running');
    el('pause').focus();
    const evSpacePause = h.key('keydown', 'Space');
    assert.equal(evSpacePause.prevented, undefined, 'Space on Tab-focused #pause during play must not be eaten');
    el('sound-quick').focus();
    const evSpaceSound = h.key('keydown', 'Space');
    assert.equal(evSpaceSound.prevented, undefined, 'Space on Tab-focused #sound-quick during play must not be eaten');

    // 3. Mouse-clicking #sound-quick mid-game still returns focus to canvas so Space is prevented and does not re-toggle
    el('sound-quick').click({ detail: 1 });
    assert.equal(h.document.activeElement, el('canvas'));
    const clicksBefore = h.soundToggleClicks();
    const evSpacePlay = h.key('keydown', 'Space');
    assert.equal(evSpacePlay.prevented, true);
    assert.equal(h.soundToggleClicks(), clicksBefore);
});

test('Audit #3: clicking #overlay-fullscreen returns focus to canvas so Space/Enter starts game instead of toggling fullscreen', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);
    el('overlay-fullscreen').focus();
    el('overlay-fullscreen').click({ detail: 1 });
    assert.equal(h.document.activeElement, el('canvas'), 'clicking #overlay-fullscreen must return focus to canvas');
    const evSpace = h.key('keydown', 'Space');
    assert.equal(evSpace.prevented, true);
    assert.equal(h.snapshot().state, 'running', 'Space after clicking #overlay-fullscreen must start game');
});

test('Audit #2: two-tab stage clear merges stored records first so worse or tied runs never claim 新紀錄 or false 十二朵都開了', () => {
    // 1. Tab A refreshes Stage 1 (25s / 9000) and clears Stage 12;
    //    Tab B (opened earlier) clears Stage 1 slower (40s / 5000) -> NOT 十二朵都開了 and NOT 新紀錄
    const eleven = storageMod.fresh();
    for (let i = 0; i < 11; i++) {
        eleven.records[i] = { cleared: true, safe: true, full: true, best: 50, score: 3000 };
    }
    const sharedStage = new Map([[storageMod.KEY, JSON.stringify(eleven)]]);
    const tabB = setupPage({ sharedValues: sharedStage });
    const tabAData = JSON.parse(sharedStage.get(storageMod.KEY));
    tabAData.records[0] = { cleared: true, safe: true, full: true, best: 25, score: 9000 };
    tabAData.records[11] = { cleared: true, safe: true, full: true, best: 45, score: 8000 };
    sharedStage.set(storageMod.KEY, JSON.stringify(tabAData));

    tabB.elements.get('start').click();
    const gb = tabB.currentGame();
    gb.time = 40;
    gb.score = 5000;
    gb.fullBlasts = gb.level.star;
    gb.state = 'cleared';
    gb.emit('cleared', { time: 40, score: 5000, safe: true, full: true });
    tabB.frame(1, 0);
    tabB.frame(80, 1000 / 60);
    assert.equal(tabB.elements.get('title').textContent, '花開了', 'must not falsely show 十二朵都開了 when Tab A already cleared Stage 12');
    assert.doesNotMatch(tabB.elements.get('result-note').textContent, /新紀錄/, 'worse run than Tab A must not claim 新紀錄');

    // 2. Stage tie across two tabs: exact tie (25s / 9000) must NOT claim 新紀錄
    const tabTie = setupPage({ sharedValues: sharedStage });
    tabTie.elements.get('start').click();
    const gt = tabTie.currentGame();
    gt.time = 25;
    gt.score = 9000;
    gt.fullBlasts = gt.level.star;
    gt.state = 'cleared';
    gt.emit('cleared', { time: 25, score: 9000, safe: true, full: true });
    tabTie.frame(1, 0);
    tabTie.frame(80, 1000 / 60);
    assert.doesNotMatch(tabTie.elements.get('result-note').textContent, /新紀錄/, 'exact tie on stage time/score must not claim 新紀錄');
});

test('Audit #7: two-tab endless end merges stored records first and never treats ties as 新紀錄', () => {
    // 1. Endless tie across two tabs: Tab A saves 5 flowers / 5000 score; Tab B ties 5 / 5000 -> NOT 新紀錄
    const baseEndless = makeFourClearSave({ mode: 'endless' });
    const sharedEndless = new Map([[storageMod.KEY, JSON.stringify(baseEndless)]]);
    const tabEB = setupPage({ sharedValues: sharedEndless });
    const savedByA = JSON.parse(sharedEndless.get(storageMod.KEY));
    savedByA.endless = { flowers: 5, score: 5000, runs: 1 };
    sharedEndless.set(storageMod.KEY, JSON.stringify(savedByA));

    tabEB.elements.get('start').click();
    const ge = tabEB.currentGame();
    for (let i = 0; i < 5; i++) {
        ge.garden.push({ prints: [], mirrors: 1, axis: Math.PI / 2, turn: 0, time: 10, progress: 1 });
    }
    ge.score = 5000;
    ge.state = 'lost';
    ge.emit('lost', { copy: 0, x: ge.p.x, y: ge.p.y });
    tabEB.frame(1, 0);
    assert.doesNotMatch(tabEB.elements.get('result-note').textContent, /新紀錄/, 'endless tie with Tab A must not claim 新紀錄');

    // 2. Endless beats flowers (6 > 5) while tying score (5000 === 5000) -> only 最多朵, not 最高分
    const tabEBeat = setupPage({ sharedValues: sharedEndless });
    tabEBeat.elements.get('start').click();
    const ge2 = tabEBeat.currentGame();
    for (let i = 0; i < 6; i++) {
        ge2.garden.push({ prints: [], mirrors: 1, axis: Math.PI / 2, turn: 0, time: 10, progress: 1 });
    }
    ge2.score = 5000;
    ge2.state = 'lost';
    ge2.emit('lost', { copy: 0, x: ge2.p.x, y: ge2.p.y });
    tabEBeat.frame(1, 0);
    assert.equal(tabEBeat.elements.get('result-note').textContent, '新紀錄：最多朵');
});

test('Audit #10: fallback flower renderer without offscreen canvas applies 38% flowerAlpha while playing', () => {
    const origEngine = globalThis.SixfoldEngine;
    const origFx = globalThis.CashArcadeFX;
    const origDoc = globalThis.document;
    globalThis.SixfoldEngine = engineMod;
    globalThis.CashArcadeFX = loadArcadeFx();
    globalThis.document = undefined;

    try {
        const flowerAlphas = [];
        const stack = [];
        const state = { globalCompositeOperation: 'source-over', globalAlpha: 1 };
        const ctx = new Proxy({}, {
            get(t, k) {
                if (k in state) return state[k];
                if (k in t) return t[k];
                if (k === 'drawImage') return undefined;
                if (k === 'createRadialGradient') return () => ({ addColorStop() {} });
                return () => {
                    if (k === 'save') stack.push({ ...state });
                    else if (k === 'restore') Object.assign(state, stack.pop() || {});
                    else if (k === 'stroke' && state.globalCompositeOperation === 'screen') {
                        flowerAlphas.push(state.globalAlpha);
                    }
                };
            },
            set(t, k, v) {
                if (k in state) state[k] = v;
                else t[k] = v;
                return true;
            },
        });
        const g = new engineMod.Game(levelsMod.LEVELS[0]);
        g.start();
        g.flowers.push({ points: [{ x: 0, y: 120 }], core: false, charge: 3, radius: 80, time: 2 });
        const r = new rendererMod.Renderer({ width: 640, height: 640, clientWidth: 640, getContext: () => ctx });
        r.render(g, { theme: 'dark', reducedMotion: true, dt: 0 });
        assert.ok(flowerAlphas.length >= 3);
        for (const a of flowerAlphas) {
            assert.ok(Math.abs(a - 0.65 * 0.38) < 1e-6, `expected playing fallback flower alpha ~0.247, got ${a}`);
        }
    } finally {
        globalThis.SixfoldEngine = origEngine;
        globalThis.CashArcadeFX = origFx;
        globalThis.document = origDoc;
    }
});

test('Audit #11: #notice save error message clears once localStorage recovers and a save succeeds', () => {
    const h = setupPage();
    const el = id => h.elements.get(id);
    // Simulate QuotaExceededError on write
    h.setWriteDenied(true);
    el('menu-toggle').click();
    h.levelButtons()[1].click();
    assert.equal(el('notice').textContent, '這個瀏覽器不能存檔，關掉頁面後紀錄會消失。');

    // Storage frees up -> next save succeeds and clears #notice
    h.setWriteDenied(false);
    el('menu-toggle').click();
    h.levelButtons()[0].click();
    assert.equal(el('notice').textContent, '', '#notice must clear once saving succeeds again');
});

test('Audit #12: late async toBlob failure after leaving result screen does not pollute next stage overlay', () => {
    const h = setupPage({ blobMode: 'deferred', saved: makeStage1ClearedSave() });
    const el = id => h.elements.get(id);

    // Clear Stage 1 and click save, then immediately advance to Stage 2 ready screen before toBlob resolves
    el('start').click();
    playReplay(h, 1);
    h.frame(80, 1000 / 60);
    assert.equal(el('overlay').dataset.state, 'cleared');
    el('overlay-save').click();
    el('start').click(); // advance to Stage 2 ready screen
    assert.equal(h.snapshot().levelIndex, 1);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(el('result-note').hidden, true);

    // Late failure arrives -> must NOT display error on Stage 2 ready screen
    h.flushBlobs(null);
    assert.equal(el('result-note').hidden, true, 'late toBlob failure must not show #result-note on another screen');
    assert.equal(el('result-note').textContent, '');

    // Still on the same cleared screen -> failure MUST display #result-note
    el('start').click();
    playReplay(h, 2);
    h.frame(80, 1000 / 60);
    el('overlay-save').click();
    h.flushBlobs(null);
    assert.equal(el('result-note').hidden, false);
    assert.equal(el('result-note').textContent, '這個瀏覽器存不了圖片，請改用截圖。');
});
