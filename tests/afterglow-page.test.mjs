import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('afterglow/index.html');
const css = read('afterglow/style.css');
const controller = read('afterglow/game.js');
const levelsMod = require('../afterglow/levels.js');
const engineMod = require('../afterglow/engine.js');
const endlessMod = require('../afterglow/endless.js');
const scoreMod = require('../afterglow/score.js');
const storageMod = require('../afterglow/storage.js');
const rendererMod = require('../afterglow/renderer.js');
const skylineMod = require('../afterglow/skyline.js');
const REPLAYS = JSON.parse(read('tests/afterglow-replays.json'));
const ENDLESS_RUN = JSON.parse(read('tests/afterglow-endless-replay.json'));

const ALLOWED_SFX = new Set([
    'start', 'confirm', 'pause', 'resume', 'win', 'lose',
    'breakoutSwitch', 'bubbleBounce', 'cogHurt',
    'bubbleLaunch', 'food', 'wrap', 'starPickup', 'cogDenied', 'speed',
]);

test('afterglow page keeps exact local script order, relative paths, favicons, free play, guide, and allowed SFX only', () => {
    assert.match(html, /<html lang="zh-Hant">/);
    assert.doesNotMatch(html + controller, /cashlink|checkout|payment|https?:\/\/[^" ]+\.js/i);
    assert.doesNotMatch(html + controller, /原型|PROTOTYPE/);
    const scripts = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]);
    assert.deepEqual(scripts, [
        '../audio.js', '../music.js',
        './levels.js', './engine.js', './endless.js', './score.js', './storage.js',
        '../arcade-fx.js', './renderer.js', './skyline.js', '../neon-glow.js', './game.js',
    ]);
    for (const s of scripts) assert.ok(existsSync(new URL('../afterglow/' + s, import.meta.url)), s);
    // Verify updated cache-busting ?v= versions on all Stage 3 assets
    for (const ref of [
        './style.css?v=7', './levels.js?v=3', './engine.js?v=3', './endless.js?v=1',
        './score.js?v=1', './storage.js?v=3', './renderer.js?v=5', './skyline.js?v=1', './game.js?v=6',
    ]) {
        assert.ok(html.includes(ref), `expected updated asset version ${ref} in afterglow/index.html`);
    }
    for (const pattern of [/favicon\.ico/, /favicon-32\.png/, /favicon-16\.png/, /sizes="180x180"/, /site\.webmanifest/, /brand\.css/, /class="brand-logo"/, /aria-live="polite"/]) {
        assert.match(html, pattern);
    }
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'duplicate HTML IDs');
    for (const m of controller.matchAll(/\$\('([^']+)'\)/g)) {
        assert.ok(ids.includes(m[1]), `controller references missing id: ${m[1]}`);
    }
    // Verify guide includes original 4 + 7 Stage 2 + 2 Stage 3 rules (13 items total)
    const guideBlock = html.match(/<details class="drawer-section guide">([\s\S]*?)<\/details>/);
    assert.ok(guideBlock);
    assert.equal([...guideBlock[1].matchAll(/<li>/g)].length, 13);
    for (const kw of ['箭頭', '閃爍', '開關', '變電箱', '飛蛾', '完美落地', '底片星', '不夜城', '夜景圖']) {
        assert.ok(guideBlock[1].includes(kw), `guide missing keyword: ${kw}`);
    }
    // Verify only allowed shared SFX names are mapped in controller
    const mapBlock = controller.match(/const soundMap = \{([\s\S]*?)\};/);
    assert.ok(mapBlock);
    for (const m of mapBlock[1].matchAll(/:\s*'([^']+)'/g)) {
        assert.ok(ALLOWED_SFX.has(m[1]), `disallowed SFX name: ${m[1]}`);
    }
    assert.match(controller, /score:\s*AfterglowScore/);
    assert.match(controller, /storagePrefix:\s*'casharcade-afterglow-music'/);
    assert.match(controller, /storageKey:\s*'casharcade-afterglow-sound-muted'/);
    assert.match(controller, /CashArcadeNeon\?\.apply\(/);
});

test('afterglow style.css uses --a- prefix and defines every var(--...) in both dark and light themes', () => {
    const darkBlock = css.match(/:root\s*\{([\s\S]*?)\}/);
    const lightBlock = css.match(/html\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
    assert.ok(darkBlock && lightBlock, 'both :root and light theme blocks must exist');
    const darkVars = new Set([...darkBlock[1].matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    const lightVars = new Set([...lightBlock[1].matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
    for (const v of darkVars) assert.ok(v.startsWith('--a-'), `non --a- variable in :root: ${v}`);
    for (const v of lightVars) assert.ok(v.startsWith('--a-'), `non --a- variable in light theme: ${v}`);
    for (const m of css.matchAll(/var\((--[\w-]+)/g)) {
        const name = m[1];
        assert.ok(darkVars.has(name), `undefined CSS variable in dark theme: ${name}`);
        if (!name.startsWith('--a-safe-')) {
            assert.ok(lightVars.has(name), `missing CSS variable override in light theme: ${name}`);
        }
    }
    assert.match(css, /html\[data-theme="light"\]\s+\.overlay/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /:focus-visible/);
});

test('renderer draws all states and themes safely on a minimal mock canvas without createRadialGradient', () => {
    let balance = 0;
    let calls = 0;
    const ctx = new Proxy({}, {
        get(target, key) {
            if (key in target) return target[key];
            if (key === 'createRadialGradient' || key === 'createLinearGradient') return undefined;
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
    const fakeCanvas = { width: 420, height: 680, getContext: () => ctx };
    const renderer = new rendererMod.Renderer(fakeCanvas);
    const game = new engineMod.Game(levelsMod.LEVELS[0]);
    game.start();
    game.press();
    game.update(0.2);
    game.signs[0].glow = 0.2;

    for (const theme of ['dark', 'light']) {
        for (const reducedMotion of [false, true]) {
            const before = JSON.stringify({ p: game.player, state: game.state, time: game.time, dawn: game.dawn });
            renderer.render(game, { theme, reducedMotion, dt: 1 / 60 });
            assert.equal(JSON.stringify({ p: game.player, state: game.state, time: game.time, dawn: game.dawn }), before);
            assert.equal(balance, 0, `unbalanced save/restore for ${theme}/${reducedMotion}`);
        }
    }
    assert.ok(calls > 200);
});

test('renderer draws all 6 sign kinds (lit/dark), flicker outage, moths, films, and FX in both themes with finite coords', () => {
    let balance = 0;
    const texts = [];
    const textFills = [];
    const ctx = new Proxy({}, {
        get(target, key) {
            if (key in target) return target[key];
            if (key === 'createRadialGradient' || key === 'createLinearGradient') return undefined;
            return (...args) => {
                for (const a of args) {
                    if (typeof a === 'number') assert.ok(Number.isFinite(a), `non-finite arg in ${String(key)}`);
                }
                if (key === 'save') balance++;
                if (key === 'restore') balance--;
                if (key === 'fillText') { texts.push(args[0]); textFills.push([args[0], target.fillStyle]); }
            };
        },
        set(target, key, value) { target[key] = value; return true; },
    });
    const fakeCanvas = { width: 420, height: 680, getContext: () => ctx };
    const renderer = new rendererMod.Renderer(fakeCanvas);
    const allKindsLevel = {
        id: 'render-all', name: 'All', zone: 'TEST', tip: 'tip', goal: 1200, dawnSpeed: 20, dawnGap: 700,
        signs: [
            { id: 0, kind: 'plain', x: 30, w: 110, y: 100, glyph: 'circle' },
            { id: 1, kind: 'plain', x: 240, w: 110, y: 100, glyph: 'moon' },
            { id: 2, kind: 'danger', x: 30, w: 110, y: 180, glyph: 'cup' },
            { id: 3, kind: 'danger', x: 240, w: 110, y: 180, glyph: 'star' },
            { id: 4, kind: 'arrow', dir: 'left', x: 30, w: 100, y: 260, glyph: 'circle' },
            { id: 5, kind: 'arrow', dir: 'right', x: 150, w: 100, y: 260, glyph: 'circle' },
            { id: 6, kind: 'arrow', dir: 'up', x: 270, w: 110, y: 260, glyph: 'circle' },
            { id: 7, kind: 'flicker', x: 30, w: 110, y: 340, glyph: 'circle' },
            { id: 8, kind: 'flicker', x: 155, w: 110, y: 340, glyph: 'circle' },
            { id: 9, kind: 'flicker', x: 280, w: 110, y: 340, glyph: 'circle' },
            { id: 10, kind: 'toggle', x: 20, w: 180, y: 420, on: false, glyph: 'circle' },
            { id: 11, kind: 'toggle', x: 210, w: 185, y: 420, on: true, glyph: 'circle' },
            { id: 12, kind: 'transformer', x: 30, w: 140, y: 500, on: false, glyph: 'circle' },
            { id: 13, kind: 'transformer', x: 220, w: 140, y: 500, on: true, glyph: 'circle' },
        ],
        films: [{ x: 100, y: 220 }, { x: 210, y: 380 }, { x: 320, y: 540 }],
        moths: [{ x: 100, y: 106 }, { x: 300, y: 106 }],
    };
    const g = new engineMod.Game(allKindsLevel);
    g.start();
    g.signs[1].glow = 0.2;
    g.signs[3].glow = 1.0;
    g.signs[5].glow = 1.0;
    g.signs[6].glow = 1.0;
    g.signs[7].glow = 0;
    g.signs[8].glow = engineMod.GLOW - 0.36; // pre-outage warning
    g.signs[9].glow = engineMod.GLOW - 0.50; // power outage (glow > 0 && !isSolid)
    assert.equal(g.isSolid(g.signs[8]), true);
    assert.equal(g.isSolid(g.signs[9]), false);
    g.films.push(0);
    g.moths[0].perch = -1;
    g.moths[1].perch = 1;

    for (const theme of ['dark', 'light']) {
        renderer.setTheme(theme);
        renderer.event({ type: 'land', x: 210, y: 270, signId: 5, kind: 'arrow', perfect: true, combo: 2 }, g);
        renderer.event({ type: 'film', x: 210, y: 380, index: 1, count: 2 }, g);
        renderer.event({ type: 'unlight', x: 110, y: 408, signId: 10, kind: 'toggle' }, g);
        renderer.event({ type: 'moth', x: 300, y: 106, signId: 1 }, g);
        for (const reducedMotion of [false, true]) {
            texts.length = 0;
            textFills.length = 0;
            renderer.render(g, { theme, reducedMotion, dt: 1 / 60 });
            assert.equal(balance, 0, `unbalanced save/restore for ${theme}/${reducedMotion}`);
            assert.ok(texts.includes('CLOSED'), `missing CLOSED toggle label in ${theme}`);
            assert.ok(texts.includes('OPEN'), `missing OPEN toggle label in ${theme}`);
            const openDraw = textFills.find(([t]) => t === 'OPEN');
            assert.equal(openDraw[1], theme === 'dark' ? '#06210f' : '#0b4222');
        }
    }
});

test('camera stays anchored within 5px across 5 stationary bounces on a sign and tracks when falling below anchor', () => {
    const noop = () => {};
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
    const fakeCanvas = { width: 420, height: 680, getContext: () => ctx };
    const renderer = new rendererMod.Renderer(fakeCanvas);
    const level = { id: 'cam', name: 'Cam', zone: 'TEST', goal: 3000, signs: [{ id: 0, kind: 'plain', x: 115, w: 190, y: 500, glyph: 'circle' }] };
    const g = new engineMod.Game(level);
    g.start();
    g.signs[0].glow = 99;
    g.player.x = 210;
    g.player.y = 500 + engineMod.R;
    g.player.vy = engineMod.BOUNCE;
    renderer.event({ type: 'land', x: 210, y: 500 + engineMod.R, signId: 0 });
    for (let i = 0; i < 180; i++) renderer.render(g, { dt: 1 / 60 });

    let minCam = Infinity, maxCam = -Infinity, bounces = 0;
    for (let step = 0; step < 1200 && bounces < 5; step++) {
        g.signs[0].glow = 99;
        g.update(engineMod.STEP);
        for (const ev of g.drain()) {
            renderer.event(ev);
            if (ev.type === 'land') bounces++;
        }
        renderer.render(g, { dt: engineMod.STEP });
        if (renderer.cameraY < minCam) minCam = renderer.cameraY;
        if (renderer.cameraY > maxCam) maxCam = renderer.cameraY;
    }
    assert.equal(bounces, 5);
    assert.ok(maxCam - minCam < 5, `camera drifted ${(maxCam - minCam).toFixed(2)}px during 5 stationary bounces`);

    const beforeFall = renderer.cameraY;
    g.signs[0].glow = 0;
    g.player.y = 420;
    g.player.vy = -260;
    for (let i = 0; i < 40; i++) renderer.render(g, { dt: 1 / 60 });
    assert.ok(renderer.cameraY < beforeFall - 40, 'camera must track spark downward when falling below anchor');
});

test('reducedMotion camera moves smoothly across all 12 level replays without jumping > 30px per frame', () => {
    const noop = () => {};
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
    const fakeCanvas = { width: 420, height: 680, getContext: () => ctx };

    for (const level of levelsMod.LEVELS) {
        const renderer = new rendererMod.Renderer(fakeCanvas);
        const g = new engineMod.Game(level);
        g.start();
        renderer.render(g, { dt: 1 / 60, reducedMotion: true });
        let prevCam = renderer.cameraY;
        let maxJump = 0;
        const log = REPLAYS[level.id];
        let k = 0;
        for (let i = 0; i < 120 * 120 && g.state === 'running'; i++) {
            while (k < log.length && log[k][0] === i) {
                const [, type, value] = log[k++];
                if (type === 's') g.setSteer(value);
                else if (type === 'p') g.press();
                else g.release();
            }
            g.step(engineMod.STEP);
            for (const ev of g.drain()) renderer.event(ev, g);
            if (i % 2 === 1) {
                renderer.render(g, { dt: 1 / 60, reducedMotion: true });
                const jump = Math.abs(renderer.cameraY - prevCam);
                if (jump > maxJump) maxJump = jump;
                prevCam = renderer.cameraY;
            }
        }
        assert.equal(g.state, 'cleared', `${level.id} should clear during camera replay`);
        assert.ok(maxJump <= 30, `${level.id} reducedMotion camera jumped ${maxJump.toFixed(2)}px (> 30px)`);
    }
});

test('background buildings move continuously from cameraY 0..3000 with no jumps and render near windows on fractional cameraY', () => {
    let rects = [];
    const ctx = new Proxy({}, {
        get(t, k) {
            if (k in t) return t[k];
            if (k === 'fillRect') return (x, y, w, h) => rects.push({ x, y, w, h, fill: t.fillStyle });
            return () => {};
        },
        set(t, k, v) { t[k] = v; return true; },
    });
    const fakeCanvas = { width: 420, height: 680, getContext: () => ctx };
    const renderer = new rendererMod.Renderer(fakeCanvas);
    const g = new engineMod.Game(levelsMod.LEVELS[11]); // goal=3500
    g.start();

    let prevTops = null;
    for (let cam = 0; cam <= 3000; cam += 20) {
        rects = [];
        g.player.y = cam + 680 * 0.40;
        renderer.anchorY = cam + 680 * 0.40 - 90;
        renderer.render(g, { theme: 'dark', reducedMotion: true, dt: 1 / 60 });
        const bldgs = rects.filter(r => (r.fill === '#0b1429' || r.fill === '#0f1b36') && r.w >= 38);
        const byX = new Map(bldgs.map(r => [`${r.fill}:${r.x}`, r.y]));
        if (prevTops) {
            for (const [k, y] of byX) {
                if (prevTops.has(k)) {
                    const dy = Math.abs(y - prevTops.get(k));
                    assert.ok(dy <= 6, `building ${k} jumped by ${dy.toFixed(2)}px at cam=${cam}`);
                }
            }
        }
        prevTops = byX;
    }

    rects = [];
    renderer.anchorY = 400;
    g.player.y = 423.456;
    renderer.render(g, { theme: 'dark', reducedMotion: true, dt: 1 / 60 });
    const nearWindows = rects.filter(r => r.h === 3 && r.fill === 'rgba(255, 198, 130, 0.12)');
    assert.ok(nearWindows.length >= 10, `expected >= 10 near windows on fractional cameraY, got ${nearWindows.length}`);
});

function setupPage({ audio = true, denied = false, coarse = false, seed = null, firstSeed = null, withToBlob = false } = {}) {
    const docEvents = new Map();
    const winEvents = new Map();
    const elements = new Map();
    const audioCalls = [];
    const musicCalls = [];
    const downloads = [];
    const revoked = [];
    const skylineLayouts = [];
    const raf = [];
    let renderCount = 0;
    let rendererResets = 0;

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

    function makeEl(id = '', tag = 'div') {
        const handlers = new Map();
        const classes = new Set();
        const el = {
            id, tagName: tag.toUpperCase(), className: '', type: '', isConnected: true,
            hidden: false, disabled: false, checked: false, value: '65', width: 0, height: 0,
            children: [], style: {}, dataset: {}, textContent: '', innerHTML: '', attrs: {},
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
            click() {
                if (this.tagName === 'A' && this.download) downloads.push({ href: this.href, download: this.download });
                this.fire('click');
            },
            getContext: tag.toLowerCase() === 'canvas' ? () => makeMockCtx() : undefined,
            replaceChildren(...nodes) { this.children.length = 0; this.children.push(...nodes); },
            append(...nodes) { this.children.push(...nodes); },
            appendChild(node) { this.children.push(node); return node; },
            setAttribute(k, v) { this.attrs[k] = String(v); },
            getAttribute(k) { return this.attrs[k]; },
            focus() { this.focused = true; document.activeElement = this; },
            setPointerCapture() {},
            matches() { return false; },
            closest(sel) {
                const tagLower = this.tagName.toLowerCase();
                if (typeof sel === 'string' && sel.split(',').map(s => s.trim()).includes(tagLower)) return this;
                return null;
            },
            contains(node) { return node === this || this.children.some(c => c.contains?.(node)); },
            requestFullscreen: async () => {},
        };
        if (withToBlob && tag.toLowerCase() === 'canvas') {
            el.toBlob = cb => cb({ size: 128, type: 'image/png' });
        }
        return el;
    }

    function collectButtons(root) {
        const out = [];
        for (const child of root.children || []) {
            if (child.tagName === 'BUTTON') out.push(child);
            out.push(...collectButtons(child));
        }
        return out;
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
    for (const m of html.matchAll(/<([a-z0-9]+)\b[^>]*\bid="([^"]+)"/gi)) elements.set(m[2], makeEl(m[2], m[1]));
    const machineEl = elements.get('machine');
    const backdropEl = elements.get('drawer-backdrop');
    const drawerEl = elements.get('game-drawer');
    const skylineEl = elements.get('skyline');
    backdropEl.inert = false;
    drawerEl.inert = true;
    skylineEl.inert = false;
    machineEl.children.push(backdropEl, drawerEl, skylineEl);
    const values = new Map();
    if (seed) values.set(storageMod.KEY, JSON.stringify(seed));
    const localStorage = {
        getItem(k) { if (denied) throw new Error('denied'); return values.has(k) ? values.get(k) : null; },
        setItem(k, v) { if (denied) throw new Error('denied'); values.set(k, String(v)); },
    };
    let seedUsed = false;
    const origRandom = Math.random;
    const mockMath = firstSeed !== null
        ? Object.create(Math, {
            random: {
                value: () => {
                    if (!seedUsed) { seedUsed = true; return (firstSeed - 1 + 0.5) / 0xfffffffe; }
                    return origRandom();
                },
            },
        })
        : Math;
    const context = {
        document, localStorage,
        Math: mockMath,
        URL: {
            createObjectURL: () => 'blob:afterglow-test',
            revokeObjectURL: u => revoked.push(u),
        },
        AfterglowLevels: levelsMod,
        AfterglowEngine: engineMod,
        AfterglowEndless: endlessMod,
        AfterglowScore: scoreMod,
        AfterglowStorage: storageMod,
        AfterglowRenderer: { Renderer: class { reset() { rendererResets++; } setTheme() {} event() {} render() { renderCount++; } get busy() { return false; } timeScale() { return 1; } } },
        AfterglowSkyline: {
            ...skylineMod,
            layout(arg) {
                skylineLayouts.push(arg);
                return skylineMod.layout(arg);
            },
        },
        CashArcadeNeon: { apply() {} },
        matchMedia: q => ({ matches: coarse && String(q).includes('coarse'), addEventListener() {} }),
        requestAnimationFrame: fn => raf.push(fn),
        window: { addEventListener(type, fn) { if (!winEvents.has(type)) winEvents.set(type, []); winEvents.get(type).push(fn); } },
    };
    if (audio) {
        context.CashArcadeAudio = { create: () => ({ resume() {}, play: n => audioCalls.push(n), isMuted: () => false, musicOutput: () => null }) };
        context.CashArcadeMusic = { create: () => Object.fromEntries(['start', 'pause', 'resume', 'wake', 'phase'].map(m => [m, (...a) => musicCalls.push([m, ...a])])) };
    }
    vm.createContext(context);
    vm.runInContext(controller, context, { filename: 'afterglow/game.js' });

    let now = 100;
    const frame = (n = 1, stepMs = 1000 / 60) => {
        for (let i = 0; i < n; i++) { now += stepMs; const fn = raf.shift(); fn?.(now); }
    };
    const key = (type, code, extra = {}) => {
        const ev = { code, target: document.activeElement || bodyEl, preventDefault() { this.prevented = true; }, repeat: false, ...extra };
        for (const fn of docEvents.get(type) || []) fn(ev);
        return ev;
    };
    const fireWin = type => { for (const fn of winEvents.get(type) || []) fn({}); };
    const fireDoc = type => { for (const fn of docEvents.get(type) || []) fn({}); };
    frame();
    return {
        elements, metaTheme, document, audioCalls, musicCalls, values, downloads, revoked, skylineLayouts, frame, key, fireWin, fireDoc,
        levelButtons: () => collectButtons(elements.get('levels')),
        snapshot: () => context.AfterglowApp.snapshot(),
        renderCount: () => renderCount,
        rendererResets: () => rendererResets,
    };
}

function playRecordedLevel(h, log) {
    // Prime frame baseline (start() resets prev = 0 so the first rAF establishes timestamps with dt = 0).
    h.frame(1, 0);
    let k = 0;
    let steer = 0;
    for (let i = 0; i < 120 * 120 && h.snapshot().state === 'running'; i++) {
        while (k < log.length && log[k][0] === i) {
            const [, type, value] = log[k++];
            if (type === 's') {
                if (steer === -1) h.key('keyup', 'ArrowLeft');
                if (steer === 1) h.key('keyup', 'ArrowRight');
                steer = value;
                if (value === -1) h.key('keydown', 'ArrowLeft');
                if (value === 1) h.key('keydown', 'ArrowRight');
            } else if (type === 'p') {
                h.key('keydown', 'Space');
            } else {
                h.key('keyup', 'Space');
            }
        }
        h.frame(1, 1000 / 120);
    }
}

test('controller boots silently on level 1, steers, pulses, pauses on blur/visibility, and exposes Stage 2 snapshot', () => {
    const h = setupPage();
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.snapshot().levelIndex, 0);
    assert.equal(h.snapshot().levelId, 'n1');
    assert.equal(h.snapshot().unlocked, 1);
    assert.equal(h.musicCalls.length, 0);
    assert.equal(h.elements.get('pulse').disabled, true);
    // Brand-new player sees bounce instruction appended to tip
    assert.match(h.elements.get('message').textContent, /落在亮起的招牌上會自動彈起/);
    assert.equal(h.elements.get('overlay-kicker').textContent, '夜市口 · 01 / 12');
    assert.equal(h.elements.get('title').textContent, '第一盞燈');

    h.elements.get('start').fire('click');
    h.frame(2);
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.elements.get('overlay').hidden, true);
    assert.equal(h.elements.get('pulse').disabled, false);

    // Keyboard right + pulse tap
    h.key('keydown', 'ArrowRight');
    h.key('keydown', 'Space');
    h.frame(4);
    assert.ok(h.snapshot().player.x > 210);
    assert.ok(h.snapshot().ring !== null);
    h.key('keyup', 'Space');
    h.key('keyup', 'ArrowRight');

    // Blur pauses and clears held input, using LIGHTS ON HOLD kicker
    h.key('keydown', 'ArrowLeft');
    h.fireWin('blur');
    assert.equal(h.snapshot().state, 'paused');
    assert.equal(h.elements.get('overlay').hidden, false);
    assert.equal(h.elements.get('overlay-kicker').textContent, 'LIGHTS ON HOLD');
    const tPaused = h.snapshot().time;
    h.frame(10);
    assert.equal(h.snapshot().time, tPaused);

    // Space ignored on paused; Enter resumes
    h.key('keydown', 'Space');
    assert.equal(h.snapshot().state, 'paused');
    h.key('keydown', 'Enter');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.elements.get('left').classList.contains('active'), false);

    // Touch multi-touch + pointercancel cleanup
    h.elements.get('left').fire('pointerdown', { pointerId: 11 });
    h.elements.get('pulse').fire('pointerdown', { pointerId: 12 });
    assert.equal(h.elements.get('left').classList.contains('active'), true);
    assert.equal(h.elements.get('pulse').classList.contains('active'), true);
    h.elements.get('left').fire('pointercancel', { pointerId: 11 });
    h.elements.get('pulse').fire('lostpointercapture', { pointerId: 12 });
    assert.equal(h.elements.get('left').classList.contains('active'), false);
    assert.equal(h.elements.get('pulse').classList.contains('active'), false);

    // Theme toggle syncs meta theme-color
    h.elements.get('theme').fire('click');
    assert.equal(h.document.documentElement.dataset.theme, 'light');
    assert.equal(h.metaTheme.attrs.content, '#dce8f3');
    h.elements.get('theme').fire('click');
    assert.equal(h.document.documentElement.dataset.theme, 'dark');
    assert.equal(h.metaTheme.attrs.content, '#060b18');
});

test('unavailable audio/music, Space-to-start on ready, 700ms result delay, instant R retry, and touch copy', () => {
    const h = setupPage({ audio: false, denied: true });
    assert.equal(h.elements.get('sound-toggle').disabled, true);
    assert.equal(h.elements.get('music-toggle').disabled, true);

    h.key('keydown', 'Space');
    h.frame(2);
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.elements.get('overlay').hidden, true);

    for (let i = 0; i < 900 && h.snapshot().state === 'running'; i++) h.frame(1, 20);
    assert.equal(h.snapshot().state, 'lost');
    assert.equal(h.snapshot().reason, 'dawn');
    assert.equal(h.elements.get('overlay').hidden, true);

    h.key('keydown', 'Space');
    assert.equal(h.snapshot().state, 'lost');

    h.frame(40, 20);
    assert.equal(h.elements.get('overlay').hidden, false);
    assert.match(h.elements.get('title').textContent, /天亮/);
    assert.equal(h.elements.get('start').textContent, '免費重試 →');

    h.key('keydown', 'KeyR');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.elements.get('overlay').hidden, true);

    // Pressing R during 700ms delay cancels old result overlay
    for (let i = 0; i < 900 && h.snapshot().state === 'running'; i++) h.frame(1, 20);
    assert.equal(h.snapshot().state, 'lost');
    assert.equal(h.elements.get('overlay').hidden, true);
    h.key('keydown', 'KeyR');
    assert.equal(h.snapshot().state, 'running');
    h.frame(45, 20);
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.elements.get('overlay').hidden, true);

    const mobile = setupPage({ coarse: true });
    assert.match(mobile.elements.get('overlay-hint').textContent, /右下放光鈕/);
    assert.doesNotMatch(mobile.elements.get('overlay-hint').textContent, /Space/);
});

test('cleared event saves immediately before 700ms delay; Enter advances, R replays, and level 12 stays in bounds', () => {
    const h = setupPage();
    h.key('keydown', 'Enter'); // starts level 1 (n1)
    assert.equal(h.snapshot().state, 'running');

    playRecordedLevel(h, REPLAYS.n1);
    assert.equal(h.snapshot().state, 'cleared');
    assert.equal(h.snapshot().stars, 3);
    assert.equal(h.snapshot().films.length, 3);
    assert.ok(h.audioCalls.includes('starPickup'));
    assert.ok(h.audioCalls.includes('food'));
    assert.ok(h.audioCalls.includes('win'));

    // Save timing: record MUST ALREADY be persisted before the 700ms overlay appears!
    assert.equal(h.elements.get('overlay').hidden, true);
    const savedNow = JSON.parse(h.values.get(storageMod.KEY));
    assert.equal(savedNow.unlocked, 2);
    assert.equal(savedNow.records[0].cleared, true);
    assert.equal(savedNow.records[0].precise, true);
    assert.equal(savedNow.records[0].films, true);
    assert.ok(savedNow.records[0].score > 0);

    // Wait 700ms for cleared overlay
    h.frame(40, 20);
    assert.equal(h.elements.get('overlay').hidden, false);
    assert.equal(h.elements.get('start').textContent, '下一關 →');
    assert.equal(h.elements.get('overlay-retry').hidden, false);
    assert.equal(h.elements.get('overlay-retry').textContent, '再挑戰');
    assert.equal(h.elements.get('result-stars').hidden, false);
    assert.equal(h.elements.get('result-stars').children.length, 3);

    // Space is ignored on cleared
    h.key('keydown', 'Space');
    assert.equal(h.snapshot().state, 'cleared');
    assert.equal(h.snapshot().levelIndex, 0);

    // R replays current level (still level 0) immediately
    h.key('keydown', 'KeyR');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.snapshot().levelIndex, 0);
    assert.equal(h.elements.get('overlay').hidden, true);

    // Clear level 0 again, then press Enter to advance to level 1 (n2) immediately
    playRecordedLevel(h, REPLAYS.n1);
    assert.equal(h.snapshot().state, 'cleared');
    h.key('keydown', 'Enter');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.snapshot().levelIndex, 1);
    assert.equal(h.snapshot().levelId, 'n2');
    assert.equal(h.elements.get('overlay').hidden, true);
    assert.deepEqual(h.musicCalls[h.musicCalls.length - 1], ['start', 2]);

    // Level 12 (r4) cleared: title says 整條街都亮了, Enter replays level 12 without jumping out of bounds
    const allUnlocked = storageMod.fresh();
    for (let i = 0; i < 11; i++) allUnlocked.records[i].cleared = true;
    allUnlocked.unlocked = 12;
    allUnlocked.selected = 11;
    const h12 = setupPage({ seed: allUnlocked });
    assert.equal(h12.snapshot().levelIndex, 11);
    assert.equal(h12.snapshot().levelId, 'r4');
    h12.key('keydown', 'Enter');
    playRecordedLevel(h12, REPLAYS.r4);
    assert.equal(h12.snapshot().state, 'cleared');
    assert.ok(h12.audioCalls.includes('bubbleLaunch'), 'r4 arrow landing should play bubbleLaunch');
    assert.ok(h12.audioCalls.includes('wrap'), 'r4 toggle unlight should play wrap');

    h12.frame(40, 20);
    assert.equal(h12.elements.get('title').textContent, '整條街都亮了。');
    assert.equal(h12.elements.get('start').textContent, '再爬一次 →');
    h12.key('keydown', 'Enter');
    assert.equal(h12.snapshot().state, 'running');
    assert.equal(h12.snapshot().levelIndex, 11);
    assert.equal(h12.snapshot().levelId, 'r4');
});

test('level select blocks locked levels, switches mid-run cleanly with no leftover input or stale result overlay, and persists reducedMotion', () => {
    const seed = storageMod.fresh();
    seed.records[0].cleared = true;
    seed.records[0].precise = true;
    seed.unlocked = 2;
    seed.selected = 0;

    const h = setupPage({ seed });
    const btns = h.levelButtons();
    assert.equal(btns.length, 12);
    assert.equal(btns[0].disabled, false);
    assert.equal(btns[0].attrs['aria-pressed'], 'true');
    assert.match(btns[0].attrs['aria-label'], /第 1 關 第一盞燈，2 顆星/);
    assert.equal(btns[1].disabled, false);
    assert.equal(btns[2].disabled, true);
    assert.match(btns[2].attrs['aria-label'], /第 3 關 紅燈區段，完成前一關解鎖/);

    // Clicking a locked level button does nothing
    btns[2].fire('click');
    assert.equal(h.snapshot().levelIndex, 0);
    assert.equal(h.snapshot().state, 'ready');

    // Start level 0, hold right steer, lose to dawn, then switch to unlocked level 1 during 700ms delay
    h.key('keydown', 'Enter');
    h.key('keydown', 'ArrowRight');
    for (let i = 0; i < 900 && h.snapshot().state === 'running'; i++) h.frame(1, 20);
    assert.equal(h.snapshot().state, 'lost');
    assert.equal(h.elements.get('overlay').hidden, true);

    const resetsBefore = h.rendererResets();
    h.levelButtons()[1].fire('click');
    assert.equal(h.snapshot().levelIndex, 1);
    assert.equal(h.snapshot().levelId, 'n2');
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.elements.get('title').textContent, '騎樓之間');
    assert.ok(h.rendererResets() > resetsBefore, 'switching levels must reset renderer');
    assert.equal(h.elements.get('right').classList.contains('active'), false);

    // Wait past 700ms: stale lost overlay from level 0 must NOT appear
    h.frame(45, 20);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.elements.get('title').textContent, '騎樓之間');

    // Start level 1: no leftover right-steer velocity from before level switch
    h.key('keydown', 'Enter');
    h.frame(4, 1000 / 60);
    assert.equal(h.snapshot().player.vx, 0);

    // Reduced motion toggle saves preference
    h.elements.get('motion').checked = true;
    h.elements.get('motion').fire('change');
    const saved = JSON.parse(h.values.get(storageMod.KEY));
    assert.equal(saved.reducedMotion, true);
    assert.equal(saved.selected, 1);
});

test('SFX plays breakoutSwitch once per frame when multiple signs light and plays cogDenied on empty charge', () => {
    const h = setupPage();
    h.key('keydown', 'Enter');
    h.audioCalls.length = 0;

    // Spend 3 charges + 1 empty press while airborne
    for (let i = 0; i < 4; i++) {
        h.key('keydown', 'Space');
        h.frame(2, 1000 / 120);
        h.key('keyup', 'Space');
        h.frame(24, 1000 / 120);
    }
    assert.ok(h.audioCalls.includes('cogDenied'), '4th empty airborne press should play cogDenied');

    // Verify same-frame deduplication when two signs light simultaneously
    const multiLevel = {
        id: 'multi-light', name: 'Multi', zone: 'TEST', tip: 'tip', goal: 1000, dawnSpeed: 0, dawnGap: 1000,
        signs: [
            { id: 0, kind: 'plain', x: 100, w: 90, y: 80, glyph: 'circle' },
            { id: 1, kind: 'plain', x: 230, w: 90, y: 80, glyph: 'moon' },
        ],
        films: [], moths: [],
    };
    const origLevels = levelsMod.LEVELS;
    const hMulti = setupPage();
    // Run a long-press on a level where 2 signs sit symmetrically within the same ring step
    const customCtxLevels = { ...levelsMod, LEVELS: [multiLevel] };
    // Build fresh controller instance with custom 2-sign level
    const docEvents = new Map();
    const els = new Map();
    const calls = [];
    const rafs = [];
    const mk = (id = '') => ({
        id, hidden: false, disabled: false, checked: false, value: '65', children: [], style: {}, dataset: {},
        textContent: '', innerHTML: '', attrs: {},
        classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
        addEventListener() {}, replaceChildren() { this.children.length = 0; }, append(n) { this.children.push(n); },
        appendChild(n) { this.children.push(n); return n; },
        setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
        focus() {}, setPointerCapture() {}, matches: () => false, closest: () => null, contains: () => false,
    });
    for (const m of html.matchAll(/id="([^"]+)"/g)) els.set(m[1], mk(m[1]));
    const doc = {
        documentElement: { dataset: {} }, hidden: false, fullscreenElement: null,
        createElement: () => mk(), getElementById: id => els.get(id), querySelector: () => mk(),
        addEventListener(t, fn) { if (!docEvents.has(t)) docEvents.set(t, []); docEvents.get(t).push(fn); },
    };
    const ctx2 = {
        document: doc,
        localStorage: { getItem: () => null, setItem() {} },
        AfterglowLevels: customCtxLevels,
        AfterglowEngine: engineMod,
        AfterglowEndless: endlessMod,
        AfterglowScore: scoreMod,
        AfterglowStorage: storageMod,
        AfterglowRenderer: { Renderer: class { reset() {} setTheme() {} event() {} render() {} get busy() { return false; } timeScale() { return 1; } } },
        AfterglowSkyline: skylineMod,
        CashArcadeNeon: { apply() {} },
        CashArcadeAudio: { create: () => ({ resume() {}, play: n => calls.push(n), isMuted: () => false, musicOutput: () => null }) },
        CashArcadeMusic: { create: () => ({ start() {}, pause() {}, resume() {}, wake() {}, phase() {} }) },
        matchMedia: () => ({ matches: false, addEventListener() {} }),
        requestAnimationFrame: fn => rafs.push(fn),
        window: { addEventListener() {} },
    };
    vm.createContext(ctx2);
    vm.runInContext(controller, ctx2, { filename: 'afterglow/game.js' });
    let tNow = 100;
    const stepFrame = ms => { tNow += ms; rafs.shift()?.(tNow); };
    stepFrame(16);
    const fireKey = (type, code) => { for (const fn of docEvents.get(type) || []) fn({ code, target: mk(), preventDefault() {}, repeat: false }); };
    fireKey('keydown', 'Enter');
    stepFrame(0);
    // Let spark rise above y=80 then hold Space so both symmetric signs at x=100..190 & x=230..320 light in the exact same frame
    for (let i = 0; i < 20; i++) stepFrame(1000 / 120);
    calls.length = 0;
    fireKey('keydown', 'Space');
    let litCount = 0;
    let switchPlaysInLitFrame = 0;
    for (let i = 0; i < 30 && litCount < 2; i++) {
        const before = calls.length;
        stepFrame(1000 / 120);
        const added = calls.slice(before).filter(c => c === 'breakoutSwitch').length;
        litCount = ctx2.AfterglowApp.snapshot().litSigns.length;
        if (litCount === 2) switchPlaysInLitFrame = added;
    }
    assert.equal(litCount, 2, 'both symmetric signs should light on the same frame');
    assert.equal(switchPlaysInLitFrame, 1, 'breakoutSwitch must play at most once per frame');
    assert.ok(origLevels.length === 12 && hMulti.snapshot().levelIndex === 0);
});

test('selecting a level focuses canvas so Space starts running instead of reopening menu; plain close restores menu focus', () => {
    const seed = storageMod.fresh();
    seed.records[0].cleared = true;
    seed.records[1].cleared = true;
    seed.unlocked = 3;
    const h = setupPage({ seed });
    const menuBtn = h.elements.get('menu-toggle');
    const closeBtn = h.elements.get('drawer-close');
    const canvasEl = h.elements.get('canvas');
    const machineEl = h.elements.get('machine');

    // Open via menu button, then close without picking a level -> focus returns to menu button
    menuBtn.focus();
    menuBtn.fire('click');
    assert.equal(machineEl.dataset.drawer, 'open');
    closeBtn.fire('click');
    assert.equal(machineEl.dataset.drawer, 'closed');
    assert.equal(h.document.activeElement, menuBtn);

    // Open via menu button, pick level 3 -> drawer closes AND focus moves to canvas
    menuBtn.focus();
    menuBtn.fire('click');
    assert.equal(machineEl.dataset.drawer, 'open');
    h.levelButtons()[2].fire('click');
    assert.equal(machineEl.dataset.drawer, 'closed');
    assert.equal(h.snapshot().levelIndex, 2);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.document.activeElement, canvasEl);

    // Pressing Space now targets canvas -> starts running immediately while drawer stays closed
    h.key('keydown', 'Space');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(machineEl.dataset.drawer, 'closed');
});

test('mouse-clicking quick toolbar buttons during play restores focus to canvas; keyboard activation keeps button focus', () => {
    const h = setupPage();
    const canvasEl = h.elements.get('canvas');
    h.key('keydown', 'Enter');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.document.activeElement, canvasEl);

    for (const id of ['sound-quick', 'music-quick', 'fullscreen']) {
        const btn = h.elements.get(id);
        // Mouse click (detail: 1) while running restores focus to canvas
        btn.focus();
        btn.fire('click', { detail: 1 });
        assert.equal(h.document.activeElement, canvasEl, `mouse click on ${id} must restore focus to canvas`);

        // Keyboard click (detail: 0) preserves focus on the button
        btn.focus();
        btn.fire('click', { detail: 0 });
        assert.equal(h.document.activeElement, btn, `keyboard activation on ${id} must keep focus on button`);
    }

    // After mouse-clicking sound-quick, Space fires a pulse ring instead of toggling sound again
    const soundBtn = h.elements.get('sound-quick');
    soundBtn.focus();
    soundBtn.fire('click', { detail: 1 });
    assert.equal(h.document.activeElement, canvasEl);
    h.key('keydown', 'Space');
    assert.ok(h.snapshot().ring !== null, 'Space must emit a pulse ring after clicking sound-quick');
});

function endlessUnlockedSeed(mode = 'stage') {
    const data = storageMod.fresh();
    for (let i = 0; i < 4; i++) data.records[i].cleared = true;
    data.unlocked = 5;
    data.mode = mode;
    return data;
}

test('endless mode stays locked until level 4 is cleared; once unlocked, persists across reloads', () => {
    // Only 3 levels cleared -> unlocked = 4 -> endless still locked
    const lockedSeed = storageMod.fresh();
    for (let i = 0; i < 3; i++) lockedSeed.records[i].cleared = true;
    lockedSeed.unlocked = 4;
    const locked = setupPage({ seed: lockedSeed });
    const cardLocked = locked.elements.get('endless-card');
    assert.equal(cardLocked.disabled, true);
    assert.match(cardLocked.textContent, /通過第 4 關解鎖/);
    cardLocked.fire('click');
    assert.equal(locked.snapshot().endless, false);
    assert.equal(locked.snapshot().mode, 'stage');

    // 4 levels cleared -> unlocked = 5 -> endless opens and persists across reload
    const open = setupPage({ seed: endlessUnlockedSeed('stage') });
    const cardOpen = open.elements.get('endless-card');
    assert.equal(cardOpen.disabled, false);
    assert.match(cardOpen.textContent, /還沒有紀錄/);
    cardOpen.fire('click');
    assert.equal(open.snapshot().endless, true);
    assert.equal(open.snapshot().mode, 'endless');
    assert.equal(cardOpen.attrs['aria-pressed'], 'true');
    assert.equal(open.levelButtons().every(b => b.attrs['aria-pressed'] === 'false'), true);
    assert.equal(open.document.activeElement, open.elements.get('canvas'));
    assert.equal(open.elements.get('title').textContent, '不夜城');

    // Reload from persisted localStorage stays in endless mode
    const saved = JSON.parse(open.values.get(storageMod.KEY));
    assert.equal(saved.mode, 'endless');
    const reloaded = setupPage({ seed: saved });
    assert.equal(reloaded.snapshot().endless, true);
    assert.equal(reloaded.snapshot().mode, 'endless');
    assert.equal(reloaded.elements.get('title').textContent, '不夜城');
});

test('endless saves immediately before 700ms delay, Enter starts a new seed, and music phases follow progress & zones', () => {
    // 1. Stage music phases advance 1 -> 2 -> 3 with climb progress, and reset to 0 on restart
    const stage = setupPage();
    stage.key('keydown', 'Enter');
    playRecordedLevel(stage, REPLAYS.n1);
    assert.equal(stage.snapshot().state, 'cleared');
    const stagePhases = stage.musicCalls.filter(([m]) => m === 'phase').map(([, v]) => v);
    assert.deepEqual(stagePhases, [1, 2, 3]);
    stage.musicCalls.length = 0;
    stage.key('keydown', 'KeyR');
    assert.equal(stage.snapshot().phase, 0);
    playRecordedLevel(stage, REPLAYS.n1);
    assert.deepEqual(stage.musicCalls.filter(([m]) => m === 'phase').map(([, v]) => v), [1, 2, 3]);

    // 2. Endless 871m replay: music starts at ENDLESS_LEVEL (13), phases advance by zone 1 -> 2 -> 3, saves before 700ms
    const h = setupPage({ seed: endlessUnlockedSeed('endless'), firstSeed: ENDLESS_RUN.seed });
    assert.equal(h.snapshot().endless, true);
    const seed1 = h.snapshot().seed;
    assert.equal(seed1, ENDLESS_RUN.seed);

    h.key('keydown', 'Enter');
    assert.deepEqual(h.musicCalls.find(([m]) => m === 'start'), ['start', scoreMod.ENDLESS_LEVEL]);
    playRecordedLevel(h, ENDLESS_RUN.log);
    assert.equal(h.snapshot().state, 'lost');
    assert.equal(h.snapshot().height, ENDLESS_RUN.height);
    assert.deepEqual(h.musicCalls.filter(([m]) => m === 'phase').map(([, v]) => v), [1, 2, 3]);
    assert.ok(h.audioCalls.includes('speed'), 'zone transitions must play speed SFX');
    assert.equal(h.elements.get('zone-banner').hidden, true, 'zone banner must hide immediately on lost');
    assert.equal(h.elements.get('height').textContent, `${ENDLESS_RUN.height}m`);
    assert.equal(h.elements.get('films').textContent, String(ENDLESS_RUN.films));

    // Saved immediately before 700ms overlay appears!
    assert.equal(h.elements.get('overlay').hidden, true);
    const savedNow = JSON.parse(h.values.get(storageMod.KEY));
    assert.equal(savedNow.endless.best, ENDLESS_RUN.height);
    assert.equal(savedNow.endless.runs, 1);

    // After 700ms delay: endless result overlay shows height, zone, stats, new record note, skyline button, no stars/retry
    h.frame(40, 20);
    assert.equal(h.elements.get('overlay').hidden, false);
    assert.equal(h.elements.get('title').textContent, `你爬到 ${ENDLESS_RUN.height} 公尺。`);
    assert.equal(h.elements.get('result-note').textContent, '新紀錄！');
    assert.equal(h.elements.get('result-stars').hidden, true);
    assert.equal(h.elements.get('overlay-retry').hidden, true);
    assert.equal(h.elements.get('overlay-skyline').hidden, false);
    assert.equal(h.elements.get('overlay-fullscreen').hidden, true);
    assert.equal(h.elements.get('start').textContent, '再爬一次 →');

    // Enter starts a brand new endless run with a different seed and resets phase to 0
    h.key('keydown', 'Enter');
    assert.equal(h.snapshot().state, 'running');
    assert.equal(h.snapshot().endless, true);
    assert.equal(h.snapshot().phase, 0);
    assert.notEqual(h.snapshot().seed, seed1);
});

test('switching between endless and stage clears held input, zone banner, and pending result overlays', () => {
    const h = setupPage({ seed: endlessUnlockedSeed('endless'), firstSeed: ENDLESS_RUN.seed });
    h.key('keydown', 'Enter');
    // Replay until zone 1 ('霓虹大道') banner appears
    h.frame(1, 0);
    let k = 0, steer = 0;
    for (let i = 0; i < 120 * 60 && h.snapshot().zone === 0 && h.snapshot().state === 'running'; i++) {
        while (k < ENDLESS_RUN.log.length && ENDLESS_RUN.log[k][0] === i) {
            const [, type, value] = ENDLESS_RUN.log[k++];
            if (type === 's') {
                if (steer === -1) h.key('keyup', 'ArrowLeft');
                if (steer === 1) h.key('keyup', 'ArrowRight');
                steer = value;
                if (value === -1) h.key('keydown', 'ArrowLeft');
                if (value === 1) h.key('keydown', 'ArrowRight');
            } else if (type === 'p') h.key('keydown', 'Space');
            else h.key('keyup', 'Space');
        }
        h.frame(1, 1000 / 120);
    }
    assert.equal(h.snapshot().zone, 1);
    assert.equal(h.elements.get('zone-banner').hidden, false);
    assert.match(h.elements.get('zone-banner').textContent, /霓虹大道/);

    // Pause freezes the zone banner countdown (does not disappear while paused)
    h.key('keydown', 'KeyP');
    assert.equal(h.snapshot().state, 'paused');
    h.frame(240, 20); // 4.8s while paused
    assert.equal(h.elements.get('zone-banner').hidden, false);
    h.key('keydown', 'KeyP');

    // Hold right steer and switch back to stage 1 -> clears input & zone banner immediately
    h.key('keydown', 'ArrowRight');
    h.levelButtons()[0].fire('click');
    assert.equal(h.snapshot().endless, false);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.elements.get('zone-banner').hidden, true);
    assert.equal(h.elements.get('right').classList.contains('active'), false);
    h.key('keydown', 'Enter');
    h.frame(4, 1000 / 60);
    assert.equal(h.snapshot().player.vx, 0);

    // Lose stage 1 to dawn, then during 700ms delay hold left & switch to endless -> no stale lost overlay or input
    h.key('keydown', 'ArrowLeft');
    for (let i = 0; i < 900 && h.snapshot().state === 'running'; i++) h.frame(1, 20);
    assert.equal(h.snapshot().state, 'lost');
    assert.equal(h.elements.get('overlay').hidden, true);

    h.elements.get('endless-card').fire('click');
    assert.equal(h.snapshot().endless, true);
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.elements.get('left').classList.contains('active'), false);
    h.frame(45, 20); // past 700ms: stale stage lost overlay must NOT appear
    assert.equal(h.snapshot().state, 'ready');
    assert.equal(h.elements.get('title').textContent, '不夜城');
    h.key('keydown', 'Enter');
    h.frame(4, 1000 / 60);
    assert.equal(h.snapshot().player.vx, 0);
});

test('skyline button appears only on stage clear and endless end; modal isolates keys, restores focus, and handles missing toBlob safely', () => {
    // Stage lost must NOT show skyline button
    const hLost = setupPage();
    assert.equal(hLost.elements.get('overlay-skyline').hidden, true);
    assert.equal(hLost.elements.get('overlay-fullscreen').hidden, false);
    hLost.key('keydown', 'Enter');
    for (let i = 0; i < 900 && hLost.snapshot().state === 'running'; i++) hLost.frame(1, 20);
    hLost.frame(40, 20);
    assert.equal(hLost.snapshot().state, 'lost');
    assert.equal(hLost.elements.get('overlay-skyline').hidden, true);
    assert.equal(hLost.elements.get('overlay-fullscreen').hidden, false);

    // Stage cleared (NO toBlob on canvas): skyline button appears, modal works, save does not throw
    const h = setupPage({ withToBlob: false });
    h.key('keydown', 'Enter');
    playRecordedLevel(h, REPLAYS.n1);
    h.frame(40, 20);
    assert.equal(h.snapshot().state, 'cleared');
    const skyBtn = h.elements.get('overlay-skyline');
    const saveBtn = h.elements.get('skyline-save');
    const closeBtn = h.elements.get('skyline-close');
    const dialog = h.elements.get('skyline');
    const scCanvas = h.elements.get('skyline-canvas');
    assert.equal(skyBtn.hidden, false);
    assert.equal(h.elements.get('overlay-fullscreen').hidden, true);

    skyBtn.fire('click');
    assert.equal(dialog.hidden, false);
    assert.equal(h.document.activeElement, saveBtn);
    assert.equal(scCanvas.width, 1200);
    assert.equal(scCanvas.height, 630);
    assert.match(scCanvas.attrs['aria-label'], /第一盞燈/);
    assert.equal(h.skylineLayouts.length, 1);
    assert.ok(h.snapshot().landings > 0);
    assert.equal(h.skylineLayouts[0].trail.length, h.snapshot().landings, 'skyline trail must record every landing in the run');

    // Tab cycles strictly between Save and Close
    h.key('keydown', 'Tab');
    assert.equal(h.document.activeElement, closeBtn);
    h.key('keydown', 'Tab');
    assert.equal(h.document.activeElement, saveBtn);

    // Game keys (R, P, M, F, arrows) do nothing while skyline dialog is open
    h.key('keydown', 'KeyR');
    h.key('keydown', 'KeyP');
    h.key('keydown', 'KeyM');
    assert.equal(h.snapshot().state, 'cleared');
    assert.equal(dialog.hidden, false);
    assert.notEqual(h.elements.get('machine').dataset.drawer, 'open');

    // Missing toBlob does not throw
    assert.equal(typeof scCanvas.toBlob, 'undefined');
    saveBtn.fire('click');
    assert.match(h.elements.get('notice').textContent, /不支援/);

    // Escape closes dialog and restores focus to skyline button
    h.key('keydown', 'Escape');
    assert.equal(dialog.hidden, true);
    assert.equal(h.document.activeElement, skyBtn);

    // With toBlob available: downloads PNG with expected filename and revokes blob URL
    const hBlob = setupPage({ withToBlob: true });
    hBlob.key('keydown', 'Enter');
    playRecordedLevel(hBlob, REPLAYS.n1);
    hBlob.frame(40, 20);
    hBlob.elements.get('overlay-skyline').fire('click');
    hBlob.elements.get('skyline-save').fire('click');
    assert.equal(hBlob.downloads.length, 1);
    assert.equal(hBlob.downloads[0].download, 'afterglow-n1.png');
    assert.equal(hBlob.revoked.length, 1);
});

test('renderer film popup shows 日出推遠 in endless mode and 底片 N/3 in stage mode', () => {
    const noop = () => {};
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => ((t[k] = v), true) });
    const fakeCanvas = { width: 420, height: 680, getContext: () => ctx };
    const popups = [];
    const r = new rendererMod.Renderer(fakeCanvas);
    r.worldFx = { burst() {}, popup: (x, y, text) => popups.push(text), update() {}, draw() {}, clear() {}, setReduced() {}, get busy() { return false; } };

    r.event({ type: 'film', x: 200, y: 300, index: 0, count: 1 }, new engineMod.Game(levelsMod.LEVELS[0]));
    r.event({ type: 'film', x: 200, y: 300, index: 0, count: 1 }, new endlessMod.EndlessGame(1));
    assert.deepEqual(popups, ['底片 1/3', '日出推遠']);
});

test('F1: closing skyline restores drawer-backdrop inert=false while keeping closed game-drawer inert=true', () => {
    const h = setupPage();
    const backdropEl = h.elements.get('drawer-backdrop');
    const drawerEl = h.elements.get('game-drawer');
    const machineEl = h.elements.get('machine');

    h.key('keydown', 'Enter');
    playRecordedLevel(h, REPLAYS.n1);
    h.frame(40, 20);
    assert.equal(h.snapshot().state, 'cleared');

    // Open skyline -> Esc close
    h.elements.get('overlay-skyline').fire('click');
    assert.equal(h.elements.get('skyline').hidden, false);
    assert.equal(backdropEl.inert, true);
    h.key('keydown', 'Escape');
    assert.equal(h.elements.get('skyline').hidden, true);
    assert.equal(backdropEl.inert, false, 'drawer-backdrop must be interactive again after closing skyline');
    assert.equal(drawerEl.inert, true, 'closed game-drawer must remain inert before opening menu');

    // Pressing M opens drawer and clicking backdrop closes it cleanly
    h.key('keydown', 'KeyM');
    assert.equal(machineEl.dataset.drawer, 'open');
    assert.equal(drawerEl.inert, false);
    assert.equal(backdropEl.inert, false);
    assert.equal(backdropEl.hidden, false);
    backdropEl.fire('click');
    assert.equal(machineEl.dataset.drawer, 'closed');
    assert.equal(drawerEl.inert, true);
});

test('F3: clearing level 4 for the first time announces endless unlock once; replaying level 4 does not repeat it', () => {
    const seed = storageMod.fresh();
    for (let i = 0; i < 3; i++) seed.records[i].cleared = true;
    seed.unlocked = 4;
    seed.selected = 3; // level 4 (n4)
    const h = setupPage({ seed });
    assert.equal(h.snapshot().levelId, 'n4');
    assert.equal(h.elements.get('endless-card').disabled, true);

    // First clear of level 4 unlocks endless and shows announcement note
    h.key('keydown', 'Enter');
    playRecordedLevel(h, REPLAYS.n4);
    h.frame(40, 20);
    assert.equal(h.snapshot().state, 'cleared');
    assert.equal(h.elements.get('endless-card').disabled, false);
    assert.equal(h.elements.get('result-note').hidden, false);
    assert.match(h.elements.get('result-note').textContent, /不夜城開放了/);

    // Press R and clear level 4 a second time -> announcement does NOT repeat
    h.key('keydown', 'KeyR');
    playRecordedLevel(h, REPLAYS.n4);
    h.frame(40, 20);
    assert.equal(h.snapshot().state, 'cleared');
    assert.doesNotMatch(h.elements.get('result-note').textContent, /不夜城開放了/);
});
