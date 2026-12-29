// 鏡花六影 階段 1 驗收測試（規則）。階段 2 只改了關卡的取法：原本三關現在是第 2、5、9 關。由規格附上，請勿修改；不通過就修正程式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const E = require('../sixfold/engine.js'), ALL = require('../sixfold/levels.js').LEVELS;
const LEVELS = ['追影', '四方', '六影'].map(name => ALL.find(level => level.name === name));
const REPLAYS = JSON.parse(readFileSync(new URL('./sixfold-replays.json', import.meta.url), 'utf8'));
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const quiet = level => ({ ...level, light: { max: 0, every: 999 }, ring: 9999, calm: 9999, seek: { every: [9999, 9999], cap: 0 } });
const make = (index, patch = {}) => { const game = new E.Game(quiet(LEVELS[index])); game.start(); Object.assign(game.p, { vx: 0, vy: 0 }, patch); game.drain(); return game; };
const noise = (x, y, extra = {}) => ({ id: 900 + Math.round(x), kind: 'drift', x, y, vx: 0, vy: 0, r: 13, warn: 0, ...extra });
const types = game => game.drain().map(event => event.type);

test('原本三關依序是 1、2、3 面鏡，分身數是鏡數的兩倍，而且離中心一樣遠', () => {
    assert.deepEqual(LEVELS.map(level => level.mirrors), [1, 2, 3]);
    for (const [i, level] of LEVELS.entries()) {
        const { copies } = make(i, { x: 130, y: 70 });
        assert.equal(copies.length, level.mirrors * 2);
        close(copies[0].x, 130); close(copies[0].y, 70);
        for (const c of copies) close(Math.hypot(c.x, c.y), Math.hypot(130, 70));
        assert.equal(new Set(copies.map(c => `${c.x.toFixed(3)},${c.y.toFixed(3)}`)).size, copies.length);
        assert.ok(copies.some(c => Math.abs(c.x + 130) < 1e-6 && Math.abs(c.y - 70) < 1e-6), '直立的鏡子會左右對稱');
    }
});

test('走到鏡線上會合體引爆，爆點數等於鏡數，而且都在鏡線上', () => {
    for (const [i, level] of LEVELS.entries()) {
        const game = make(i, { x: 6, y: 150 });
        game.charge = 6; game.step(E.STEP);
        const blast = game.drain().find(event => event.type === 'blast');
        assert.equal(blast.points.length, level.mirrors); assert.equal(blast.core, false); assert.equal(blast.charge, 6);
        for (const q of blast.points) close(game.mirrorDistance(q.x, q.y), 0);
        assert.equal(game.charge, 0); assert.equal(game.bloom, 6); assert.equal(game.flowers.length, 1);
    }
});

test('兩面鏡以上在正中心會全員合體：只有一個爆點、範圍更大、分數加倍', () => {
    for (const i of [1, 2]) {
        const side = make(i, { x: 0, y: 150 }), core = make(i, { x: 3, y: 4 });
        side.charge = core.charge = 8; side.step(E.STEP); core.step(E.STEP);
        const a = side.drain().find(event => event.type === 'blast'), b = core.drain().find(event => event.type === 'blast');
        assert.deepEqual(b.points, [{ x: 0, y: 0 }]); assert.equal(b.core, true);
        close(b.radius, a.radius * E.CORE_SCALE); assert.equal(core.score, side.score * 2);
    }
    const single = make(0, { x: 0, y: 2 });
    single.charge = 8; single.step(E.STEP);
    assert.equal(single.drain().find(event => event.type === 'blast').core, false, '只有一面鏡時沒有中心合體');
});

test('能量不到 3 不會引爆；爆過之後要離開鏡線才能再爆', () => {
    const game = make(0, { x: 0, y: 150 });
    game.charge = 2; game.step(E.STEP); assert.equal(game.charge, 2);
    game.charge = 5; game.step(E.STEP); assert.equal(game.charge, 0);
    game.charge = 5; game.step(E.STEP); assert.equal(game.charge, 5, '還沒離開，不可連爆');
    game.p.x = 40; game.step(E.STEP); game.p.x = 0; game.step(E.STEP); assert.equal(game.charge, 0);
});

test('沿著鏡線往中心走時先保留能量，停下來或走到中心才引爆', () => {
    const game = make(2, { x: 0, y: 200 });
    game.charge = 9; game.setMove(0, -1); game.p.vy = -E.MAX_V;
    let blast = null;
    for (let i = 0; i < 240 && !blast; i++) { game.step(E.STEP); blast = game.drain().find(event => event.type === 'blast'); }
    assert.equal(blast?.core, true);
    const stop = make(2, { x: 0, y: 200 });
    stop.charge = 9; stop.setMove(0, -1); stop.p.vy = -E.MAX_V;
    for (let i = 0; i < 20; i++) stop.step(E.STEP);
    assert.equal(stop.charge, 9);
    stop.setMove(0, 0); for (let i = 0; i < 30; i++) stop.step(E.STEP);
    assert.equal(stop.charge, 0); assert.equal(stop.flowers[0].core, false);
});

test('任何一個分身都能撿光；滿 12 格就不再撿', () => {
    const game = make(2, { x: 140, y: 60 });
    game.copies.forEach((c, i) => game.lights.push({ id: i, x: c.x, y: c.y, life: 5, ring: 1 }));
    game.step(E.STEP);
    assert.equal(game.charge, 6); assert.equal(game.lights.length, 0);
    game.charge = E.MAX_CHARGE; game.lights.push({ id: 9, x: game.p.x, y: game.p.y, life: 5, ring: 0 });
    game.step(E.STEP);
    assert.equal(game.charge, E.MAX_CHARGE); assert.equal(game.lights.length, 1);
});

test('任何一個分身被撞都扣一點生命、能量減半，之後短暫無敵；預告中的雜訊不傷人', () => {
    const game = make(2, { x: 140, y: 60 });
    game.charge = 9; const target = game.copies[4];
    game.noise.push(noise(target.x, target.y, { warn: 0.5 }));
    game.step(E.STEP); assert.equal(game.hp, 3);
    game.noise = [noise(target.x, target.y), noise(target.x + 2, target.y)];
    game.step(E.STEP);
    const hurt = game.drain().find(event => event.type === 'hurt');
    assert.equal(game.hp, 2); assert.equal(hurt.copy, 4); assert.equal(game.charge, 4); assert.equal(game.noise.length, 1);
    game.step(E.STEP); assert.equal(game.hp, 2, '無敵中');
    game.invuln = 0; game.hp = 1; game.step(E.STEP);
    assert.equal(game.state, 'lost'); assert.ok(types(game).includes('lost'));
});

test('引爆清掉範圍內的雜訊、加花瓣，並留下一顆光；連鎖越多分數越高', () => {
    const game = make(0, { x: 0, y: 100 });
    game.charge = 12; game.noise = [noise(40, 100), noise(-60, 110), noise(280, -100)];
    game.step(E.STEP); for (let i = 0; i < 40; i++) game.step(E.STEP);
    const kills = game.drain().filter(event => event.type === 'kill');
    assert.deepEqual(kills.map(k => k.gain), [50, 100]); assert.equal(game.bloom, 14); assert.equal(game.noise.length, 1);
    assert.equal(game.lights.length + game.charge, 2);
});

test('滿格引爆回復一點生命，最多三點', () => {
    const game = make(0, { x: 0, y: 100 });
    game.hp = 2; game.charge = 12; game.step(E.STEP); assert.equal(game.hp, 3);
    game.p.x = 60; game.step(E.STEP); game.p.x = 0; game.charge = 12; game.step(E.STEP); assert.equal(game.hp, 3);
});

test('殘影：雜訊離分身多近，殘影就離本人多近', () => {
    const game = make(2, { x: 150, y: 40 });
    const c = game.copies[3];
    game.noise = [noise(c.x + 30, c.y - 20)];
    const ghost = game.ghosts().find(g => g.copy === 3);
    close(Math.hypot(ghost.x - game.p.x, ghost.y - game.p.y), Math.hypot(30, 20));
    game.noise[0].warn = 0.4; assert.equal(game.ghosts().length, 0);
});

test('觸控目標會停在圓盤內；鍵盤斜向不會比較快；不合法的輸入會被忽略', () => {
    const game = make(2, { x: 0, y: 200 });
    game.setTarget(-900, 900); for (let i = 0; i < 360; i++) game.step(E.STEP);
    assert.ok(Math.hypot(game.p.x, game.p.y) <= E.R - E.BODY);
    game.setTarget(null); game.setMove(1, 1); close(Math.hypot(game.move.x, game.move.y), 1);
    game.setMove(NaN, Infinity); assert.deepEqual(game.move, { x: 0, y: 0 });
    const time = game.time; for (const dt of [NaN, -1, 0, Infinity]) game.update(dt); assert.equal(game.time, time);
});

test('暫停時一切停止，並清掉按住的方向', () => {
    const game = make(1, { x: 100, y: 60 });
    game.setMove(1, 0); game.pause(); const { x } = game.p;
    game.update(1); assert.equal(game.p.x, x); assert.deepEqual(game.move, { x: 0, y: 0 });
    game.resume(); assert.equal(game.state, 'running');
});

function replay(level, fps) {
    const game = new E.Game(level), { log } = REPLAYS[level.id], step = game.step.bind(game);
    let next = 0, count = 0;
    game.step = dt => { while (next < log.length && log[next][0] === count) { game.setMove(log[next][1], log[next][2]); next++; } count++; step(dt); };
    game.start();
    for (let i = 0; i < fps * 200 && game.state === 'running'; i++) game.update(1 / fps);
    return game;
}

test('原本三關都能過關，而且 30、60、144 fps 的結果完全相同', () => {
    for (const level of LEVELS) for (const fps of [30, 60, 144]) {
        const game = replay(level, fps), want = REPLAYS[level.id];
        assert.equal(game.state, 'cleared'); assert.equal(game.score, want.score); assert.equal(game.hp, want.hp); close(game.time, want.time, 0.001);
    }
});

test('不動、或一直待在正中心，都不能過關', () => {
    for (const level of LEVELS) for (const center of [false, true]) {
        const game = new E.Game(level); game.start();
        if (center) game.setTarget(0, 0);
        for (let i = 0; i < 120 * 240 && game.state === 'running'; i++) game.step(E.STEP);
        assert.equal(game.state, 'lost', `${level.name} center=${center}`);
    }
});

test('規則檔不碰畫面、聲音與儲存', () => {
    for (const file of ['engine', 'levels']) assert.doesNotMatch(readFileSync(new URL(`../sixfold/${file}.js`, import.meta.url), 'utf8'), /document|window\b|localStorage|Audio|Math\.random|Date\.now|performance/);
});
