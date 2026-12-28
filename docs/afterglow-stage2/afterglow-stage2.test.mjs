import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { LEVELS, W } = require('../afterglow/levels.js');
const E = require('../afterglow/engine.js');
const { Game, STEP, R, GLOW, BOUNCE } = E;
const REPLAYS = JSON.parse(readFileSync(new URL('./afterglow-replays.json', import.meta.url)));

// 單一情境用的小關卡：日出不動，招牌自訂。
const mini = (signs, extra = {}) => ({ id: 't', goal: 5000, dawnSpeed: 0, dawnGap: 4000, films: [], moths: [], signs: signs.map((s, id) => ({ id, x: 110, w: 200, y: 300, kind: 'plain', ...s })), ...extra });
const make = (level, at = {}) => { const g = new Game(level); g.start(); g.drain(); Object.assign(g.player, { x: 210, y: 420, vx: 0, vy: 0 }, at); return g; };
const until = (g, type, limit = 3) => { for (let t = 0; t < limit; t += STEP) { g.step(STEP); const e = g.drain().find(ev => ev.type === type); if (e) return e; } return null; };
const run = (g, seconds) => { const out = []; for (let i = 0; i < Math.round(seconds / STEP); i++) { g.step(STEP); out.push(...g.drain()); } return out; };
function replay(level, log, feed = g => g.step(STEP)) {
    const g = new Game(level); g.start(); let k = 0;
    for (let i = 0; i < 120 * 120 && g.state === 'running'; i++) {
        while (k < log.length && log[k][0] === i) { const [, type, value] = log[k++]; if (type === 's') g.setSteer(value); else if (type === 'p') g.press(); else g.release(); }
        feed(g);
    }
    return g;
}

test('twelve frozen levels have valid geometry, three films and moths that start on a sign', () => {
    assert.equal(LEVELS.length, 12);
    assert.deepEqual(LEVELS.map(l => l.id), ['n1', 'n2', 'n3', 'n4', 'b1', 'b2', 'b3', 'b4', 'r1', 'r2', 'r3', 'r4']);
    for (const l of LEVELS) {
        assert.ok(Object.isFrozen(l) && Object.isFrozen(l.signs), l.id);
        assert.equal(l.films.length, 3, l.id);
        assert.ok(l.name && l.zone && l.tip && l.dawnSpeed > 0 && l.dawnGap > 0, l.id);
        l.signs.forEach((s, i) => { assert.equal(s.id, i); assert.ok(s.x >= 0 && s.x + s.w <= W, `${l.id}#${i}`); if (i) assert.ok(s.y >= l.signs[i - 1].y); });
        for (const m of l.moths) assert.ok(l.signs.some(s => m.x >= s.x && m.x <= s.x + s.w && Math.abs(m.y - s.y) <= 10), l.id + ' moth');
    }
});

for (const level of LEVELS) test(`${level.id} is clearable with every film and three stars under normal rules`, () => {
    const g = replay(level, REPLAYS[level.id]);
    assert.equal(g.state, 'cleared'); assert.equal(g.films.length, 3); assert.equal(g.stars, 3); assert.ok(g.perfects * 2 >= g.landings);
    const idle = new Game(level); idle.start(); for (let i = 0; i < 120 * 120 && idle.state === 'running'; i++) idle.step(STEP);
    assert.equal(idle.state, 'lost');
});

test('replaying the hardest level is deterministic', () => {
    const a = replay(LEVELS[11], REPLAYS.r4), b = replay(LEVELS[11], REPLAYS.r4);
    assert.deepEqual([a.time, a.score, a.maxCombo, a.player.x], [b.time, b.score, b.maxCombo, b.player.x]);
});

test('toggle flips once per ring, never fades, and blocks from below while open', () => {
    const g = make(mini([{ kind: 'toggle', y: 380 }]));
    assert.ok(g.press()); run(g, .1); assert.ok(g.signs[0].glow > 0); g.release();
    g.player.x = 380; run(g, 2); assert.equal(g.signs[0].glow, GLOW);
    const open = make(mini([{ kind: 'toggle', on: true }]), { y: 200, vy: 500 });
    assert.ok(until(open, 'bump'));
    const off = make(mini([{ kind: 'toggle', on: true, y: 380 }]));
    off.press(); assert.ok(until(off, 'unlight', .2)); assert.equal(off.signs[0].glow, 0);
    assert.equal(run(off, .05).filter(e => e.type === 'light' || e.type === 'unlight').length, 0);
});

test('transformer stays lit, lets the spark rise through, and catches it on the way down', () => {
    const g = make(mini([{ kind: 'transformer', on: true }]), { y: 200, vy: 640 });
    let bump = false, land = null;
    for (let i = 0; i < 400 && !land; i++) { g.step(STEP); for (const e of g.drain()) { if (e.type === 'bump') bump = true; if (e.type === 'land') land = e; } }
    assert.equal(bump, false); assert.equal(land?.signId, 0); assert.equal(g.signs[0].glow, GLOW); assert.equal(land.perfect, false);
});

test('arrows launch sideways or 808 upward from a landing', () => {
    for (const [dir, sign] of [['left', -1], ['right', 1]]) {
        const g = make(mini([{ kind: 'arrow', dir }])); g.signs[0].glow = GLOW;
        assert.ok(until(g, 'land')); assert.equal(Math.sign(g.player.vx), sign); assert.ok(Math.abs(g.player.vx) > 330); assert.ok(g.boost > 0);
    }
    const up = make(mini([{ kind: 'arrow', dir: 'up' }])); up.signs[0].glow = GLOW;
    assert.ok(until(up, 'land')); assert.ok(up.player.vy > BOUNCE + 150);
});

test('flicker is solid only during its two powered windows', () => {
    const g = make(mini([{ kind: 'flicker' }])), s = g.signs[0], at = age => { s.glow = GLOW - age; return g.isSolid(s); };
    assert.deepEqual([.01, .4, .44, .66, .7, 1.18].map(at), [true, true, false, false, true, true]);
    s.glow = 0; assert.equal(g.isSolid(s), false);
});

test('a perched moth shrinks the safe early-light window from over 0.8s to about 0.2s', () => {
    const lands = (moths, age) => { const g = make(mini([{}], { moths }), { y: 300 + R + 1, vy: -20 }); g.player.x = 380; g.signs[0].glow = GLOW; run(g, age); if (g.signs[0].glow <= 0) return false; Object.assign(g.player, { x: 210, y: 300 + R + 1, vy: -200 }); return Boolean(until(g, 'land', .05)); };
    const moth = [{ x: 210, y: 306 }];
    assert.equal(lands([], .8), true); assert.equal(lands(moth, .12), true); assert.equal(lands(moth, .3), false);
});

test('only a single-press landing within 0.16s of lighting is perfect; it chains the score and anything else resets it', () => {
    const g = make(mini([{}]));
    const drop = (age, charge = 2) => { Object.assign(g.player, { x: 210, y: 300 + R + 2, vx: 0, vy: -300 }); g.charge = charge; g.signs[0].glow = GLOW - age; return until(g, 'land', .1); };
    assert.equal(drop(0).perfect, true); assert.equal(g.score, 50);
    assert.equal(drop(0).combo, 2); assert.equal(g.score, 150);
    assert.equal(drop(.4).perfect, false); assert.equal(g.combo, 0); assert.equal(g.maxCombo, 2);
    assert.equal(drop(0, 1).perfect, false); assert.equal(g.landings, 4); assert.equal(g.perfects, 2);
});

test('a press during cooldown fires once as a tap when the cooldown ends, and pause discards it', () => {
    const setup = () => { const g = make(mini([]), { y: 900 }); g.press(); g.step(STEP); g.release(); while (g.ring) g.step(STEP); assert.ok(g.cooldown > 0); assert.equal(g.press(), false); g.release(); return g; };
    const g = setup(), before = g.charge; run(g, .1); assert.equal(g.charge, before - 1);
    run(g, .4); assert.equal(g.charge, before - 1);
    const p = setup(), charge = p.charge; p.pause(); p.resume(); run(p, .3); assert.equal(p.charge, charge);
});

test('films are collected once and stars reward clearing, precision and all films', () => {
    const level = mini([], { goal: 600, films: [{ x: 210, y: 430 }] }), g = make(level, { y: 420 });
    assert.equal(run(g, .1).filter(e => e.type === 'film').length, 1); assert.equal(g.score, 250);
    g.landings = 4; g.perfects = 2; Object.assign(g.player, { y: 595, vy: 600 }); const end = until(g, 'cleared', .5);
    assert.equal(end.stars, 3); assert.equal(g.stars, 3);
    const rough = make(level, { y: 595, vy: 600 }); rough.landings = 5; rough.perfects = 2; assert.equal(until(rough, 'cleared', .5).stars, 1);
});
