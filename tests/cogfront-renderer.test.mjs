import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
function scope(extra = {}) {
    const s = vm.createContext({ performance: { now: () => 0 }, ...extra });
    for (const file of ['arcade-fx.js', 'cogfront/data.js', 'cogfront/engine.js', 'cogfront/art.js', 'cogfront/renderer.js']) vm.runInContext(read(file), s);
    return s;
}
function canvas() {
    let depth = 0, calls = 0;
    const gradient = { addColorStop() {} };
    const ctx = new Proxy({}, { get(target, key) {
        if (key in target) return target[key];
        return (...args) => {
            calls++; for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${String(key)} finite`);
            if (key === 'save') depth++; if (key === 'restore') depth--;
            // Real canvases throw on negative radii; fail here too.
            if (key === 'arc') assert.ok(args[2] >= 0, `arc radius ${args[2]}`);
            if (key === 'ellipse') assert.ok(args[2] >= 0 && args[3] >= 0, `ellipse radii ${args[2]},${args[3]}`);
            if (String(key).startsWith('create')) return gradient;
        };
    }, set(target, key, value) { if (typeof value === 'number') assert.ok(Number.isFinite(value), `${String(key)} finite`); target[key] = value; return true; } });
    return { width: 960, height: 540, getContext: () => ctx, get depth() { return depth; }, get calls() { return calls; } };
}
const snapshot = g => JSON.stringify(g, (k, v) => (k === 'random' || k === 'stats' ? undefined : v));

test('every stage, combat state and boss renders with finite values, balanced state and no game mutation', () => {
    const s = scope(), { Game } = s.Cogfront, { Renderer } = s.CogfrontRenderer;
    for (let stage = 1; stage <= 8; stage++) {
        const g = new Game({ stage, seed: stage, unlocked: 8 }), cv = canvas(), r = new Renderer(cv);
        g.steam = 999; for (const k of ['sword', 'lancer', 'musket', 'shield', 'mechanic']) g.deploy(k);
        for (let i = 0; i < 360; i++) { if (i % 15 === 0) g.attack(); if (i === 100) g.skill('burst'); if (i === 200) g.skill('charge'); g.update(1 / 60, { move: 1 }); r.consume(g.drain(), g); }
        if (g.stageData.boss) { g.hero.x = g.stageData.bossAt - 450; g.hero.inv = 99; for (let i = 0; i < 400; i++) { g.update(1 / 60, {}); r.consume(g.drain(), g); } assert.ok(g.boss); }
        g.hero.meter = 100; g.skill('overdrive'); g.update(1 / 60, {}); r.consume(g.drain(), g);
        for (const reducedMotion of [false, true]) {
            const before = snapshot(g); r.render(g, { dt: 1 / 60, reducedMotion }); assert.equal(snapshot(g), before);
            assert.equal(cv.depth, 0, `stage ${stage} save/restore balanced`);
        }
        g.damage(g.hero, 1e6, 0, 'test'); g.update(1 / 60, {}); r.consume(g.drain(), g); r.render(g, { dt: 1 / 60 });
        assert.equal(cv.depth, 0); assert.ok(cv.calls > 400);
    }
});

test('art slots are opt-in: nothing loads without a file list, and listed files load once', () => {
    const plain = scope(); assert.equal(plain.CogfrontArt.load(), 0);
    const loaded = [];
    class Image { set src(v) { loaded.push(v); } }
    const s = scope({ Image, CogfrontArtFiles: ['hero-idle.png', 'train.png', 'bg-works-far.png'] });
    assert.equal(s.CogfrontArt.load('./art/'), 3); assert.equal(s.CogfrontArt.load('./art/'), 0);
    assert.deepEqual(loaded.sort(), ['./art/bg-works-far.webp', './art/hero-idle.webp', './art/train.webp'], 'the browser fetches the WebP copies');
    const slots = s.CogfrontArt.SLOTS;
    assert.equal(slots['hero.run'].frames, 8); assert.equal(slots['boss-airship.idle'].w, 768);
    assert.ok(Object.keys(slots).length >= 70);
});

test('a stage loads only shared sprites, its own zone and its own boss, and can release the rest', () => {
    const live = new Set();
    class Image { set src(v) { if (v) live.add(v); else live.delete(this.url); this.url = v; } }
    const names = ['hero-idle.png', 'train.png', 'bg-outskirts-mid.png', 'bg-works-mid.png', 'bg-foundry-sky.jpg', 'boss-colossus-idle.png', 'boss-airship-idle.png'];
    const s = scope({ Image, CogfrontArtFiles: names }), A = s.CogfrontArt;
    A.load('./art/', { zone: 'outskirts', boss: null });
    assert.deepEqual([...live].sort(), ['./art/bg-outskirts-mid.webp', './art/hero-idle.webp', './art/train.webp']);
    A.load('./art/', { zone: 'works', boss: 'colossus' });
    assert.ok(live.has('./art/bg-outskirts-mid.webp'), 'preloading keeps the current stage');
    A.load('./art/', { zone: 'works', boss: 'colossus' }, { release: true });
    assert.deepEqual([...live].sort(), ['./art/bg-works-mid.webp', './art/boss-colossus-idle.webp', './art/hero-idle.webp', './art/train.webp']);
    A.load('./art/', { zone: 'foundry', boss: 'airship' }, { release: true });
    assert.deepEqual([...A.loaded()].filter(k => k.startsWith('bg.') || k.startsWith('boss-')).sort(), ['bg.foundry.sky', 'boss-airship.idle']);
});

test('generated burst, roll and defeat strips start from their own action clocks', () => {
    class Image { complete = true; naturalWidth = 1; }
    const names = ['hero-burst.png', 'hero-dodge.png', 'hero-down.png', 'boss-colossus-down.png'];
    const web = name => name.replace('.png', '.webp');
    const s = scope({ Image, CogfrontArtFiles: names });
    s.CogfrontArt.load();
    const cv = canvas(), renderer = new s.CogfrontRenderer.Renderer(cv);
    const game = new s.Cogfront.Game({ stage: 4, seed: 2 });
    const frames = new Map();
    cv.getContext().drawImage = (image, x) => frames.set(image.src.split('/').pop(), x);
    const advance = dt => {
        game.update(dt);
        renderer.consume(game.drain(), game);
        renderer.render(game, { dt });
    };
    advance(.1);
    game.skill('burst');
    advance(.025);
    assert.equal(frames.get(web('hero-burst.png')), 0);
    advance(.08);
    assert.equal(frames.get(web('hero-burst.png')), 192);
    game.dodge();
    advance(.025);
    assert.equal(frames.get(web('hero-dodge.png')), 0);
    game.hero.x = game.stageData.bossAt - 450;
    advance(.05);
    // Let dodge invulnerability expire before applying the finishing hit.
    for (let i = 0; i < 5; i++) advance(.1);
    game.damage(game.hero, 1e6, 0, 'test');
    advance(.02);
    assert.equal(frames.get(web('hero-down.png')), 0);
    game.damage(game.boss, 1e6, 0, 'test');
    advance(.02);
    assert.equal(frames.get(web('boss-colossus-down.png')), 0);
    advance(.15);
    assert.equal(frames.get(web('boss-colossus-down.png')), 512);
});
