// 鏡花六影 階段 2 驗收測試（新規則與 12 關）。由規格附上，請勿修改；不通過就修正程式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const E = require('../sixfold/engine.js'), { LEVELS, CHAPTERS } = require('../sixfold/levels.js');
const REPLAYS = JSON.parse(readFileSync(new URL('./sixfold-replays.json', import.meta.url), 'utf8'));
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const named = name => LEVELS.find(level => level.name === name);
const quiet = (level, extra = {}) => ({ ...level, light: { max: 0, every: 999 }, ring: 9999, calm: 9999, seek: { every: [9999, 9999], cap: 0 }, gem: undefined, sweep: undefined, twin: undefined, ...extra });
const make = (name, patch = {}, extra) => { const game = new E.Game(quiet(named(name), extra)); game.start(); Object.assign(game.p, patch); game.drain(); return game; };
const run = (game, seconds) => { const events = []; for (let i = 0; i < Math.round(seconds * 120); i++) { game.step(E.STEP); events.push(...game.drain()); } return events; };
const sweep = extra => ({ id: 801, kind: 'sweep', a: 0, w: 0.5, r0: 182, r1: 292, x: 237, y: 0, vx: 0, vy: 0, r: 5, warn: 0, life: 7, ...extra });

test('12 關分三章，每章四關，鏡數是 1、2、3，畫面文字都齊全', () => {
    assert.equal(LEVELS.length, 12); assert.equal(CHAPTERS.length, 3);
    LEVELS.forEach((level, i) => {
        assert.equal(level.id, i + 1); assert.equal(level.chapter, Math.floor(i / 4)); assert.equal(level.mirrors, level.chapter + 1);
        assert.ok(level.name && level.tip.length >= 15); assert.ok(level.star >= 1 && level.star * E.MAX_CHARGE <= level.goal, '光靠滿格引爆就拿得到第三顆星');
    });
    assert.equal(new Set(LEVELS.map(level => level.name)).size, 12);
    assert.deepEqual(LEVELS.filter(level => level.spin).map(level => level.name), ['轉鏡', '旋門', '鏡花水月']);
});

test('碎晶被引爆會裂成三片，第一片往外飛；剛裂開時不傷人，之後會傷人，最後飛出圓盤', () => {
    const game = make('碎晶', { x: 100, y: 0, vx: 0, vy: 0 });
    game.charge = 8; game.noise = [{ id: 800, kind: 'gem', x: 100, y: -70, vx: 0, vy: 0, r: 17, warn: 0 }];
    const events = run(game, 0.2), split = events.find(event => event.type === 'split');
    assert.equal(events.filter(event => event.type === 'kill').length, 1); close(split.angle, -Math.PI / 2, 1e-6);
    const shards = game.noise.filter(n => n.kind === 'shard');
    assert.equal(shards.length, 3); assert.ok(shards[0].vy < 0); close(shards[0].vx, 0);
    for (const s of shards) assert.ok(s.warn > 0);
    game.invuln = 0; Object.assign(game.p, { x: shards[0].x, y: shards[0].y }); game.step(E.STEP); assert.equal(game.hits, 0);
    shards[0].warn = 0; game.step(E.STEP); assert.equal(game.hits, 1);
    Object.assign(game.p, { x: 100, y: 0 }); game.invuln = 99; run(game, 5); assert.equal(game.noise.length, 0);
});

test('掃光只管自己那一圈：在圈外全部分身都安全，在圈內碰到任何分身都會受傷', () => {
    for (const name of ['掃光', '重瓣']) {
        const safe = make(name, { x: 95, y: 110 }); safe.noise = [sweep({ life: 99, w: 1 })];
        run(safe, 7); assert.equal(safe.hits, 0, '半徑 145，在外圈掃光之內');
        const out = make(name, { x: 95, y: 110 }), a = Math.atan2(out.copies[1].y, out.copies[1].x);
        Object.assign(out.p, { x: 95 * 1.6, y: 110 * 1.6 }); out.noise = [sweep({ a: a - 0.2 })];
        const hurt = run(out, 0.6).find(event => event.type === 'hurt');
        assert.equal(hurt.kind, 'sweep'); assert.equal(hurt.copy, 1);
    }
});

test('掃光預告時不傷人也不轉，時間到就消失；引爆碰到它就能清掉', () => {
    const game = make('掃光', { x: 237, y: 0 });
    game.noise = [sweep({ warn: E.SWEEP_WARN })]; run(game, 1); assert.equal(game.hits, 0); assert.equal(game.noise[0].a, 0);
    Object.assign(game.p, { x: 90, y: 60 }); run(game, 7.6); assert.equal(game.noise.length, 0); assert.equal(game.kills, 0);
    const blast = make('掃光', { x: 0, y: 150, vx: 0, vy: 0 });
    blast.charge = 10; blast.noise = [sweep({ a: Math.PI / 2 - 0.3 }), sweep({ id: 802, a: 0 })]; run(blast, 0.3);
    assert.deepEqual(blast.noise.map(n => n.id), [802]); assert.equal(blast.kills, 1);
});

test('掃光的殘影是線段：離本人多近，就等於真的掃光離那個分身多近', () => {
    const game = make('重瓣', { x: 200, y: 40 }), c = game.copies[4], a = Math.atan2(c.y, c.x) + 0.2;
    game.noise = [sweep({ a })];
    const ghost = game.ghosts().find(g => g.copy === 4);
    close(Math.hypot(ghost.x - game.p.x, ghost.y - game.p.y), E.reach(game.noise[0], c.x, c.y));
    close(Math.hypot(ghost.x1, ghost.y1), 182); close(Math.hypot(ghost.x2, ghost.y2), 292);
    close(ghost.near, 1 - E.reach(game.noise[0], c.x, c.y) / E.SENSE);
});

test('鏡魘整組永遠照著鏡子對稱，鏡子在轉也一樣；不需要殘影', () => {
    for (const name of ['鏡魘', '鏡花水月']) {
        const game = make(name, { x: 290, y: 0 }); game.invuln = 999; game.addTwin();
        for (let k = 0; k < 10; k++) {
            run(game, 0.9); const group = game.noise.filter(n => n.kind === 'twin');
            assert.equal(group.length, 6); const [first] = group;
            for (const image of game.images) { const q = E.apply(image, first.x, first.y); assert.ok(group.some(n => Math.hypot(n.x - q.x, n.y - q.y) < 1e-6)); }
        }
        assert.equal(game.ghosts().length, 0);
        run(game, 20); assert.equal(game.noise.length, 0, '繞一圈後會離開');
    }
});

test('打中一隻鏡魘，整組一起碎，連鎖分數照算；撞到時整組消失、只扣一點生命', () => {
    const game = make('鏡魘', { x: 0, y: 150, vx: 0, vy: 0 }); game.addTwin(); run(game, 2);
    const one = game.noise[0]; Object.assign(one, { x: 0, y: 160 }); game.noise.slice(1).forEach(n => { n.x = 290; n.y = 0; });
    game.moveNoise = () => {}; game.charge = 4;
    const kills = run(game, 0.2).filter(event => event.type === 'kill');
    assert.deepEqual(kills.map(k => k.gain), [50, 100, 150, 200, 250, 300]); assert.equal(game.bloom, 10); assert.equal(game.noise.length, 0);
    const bump = make('鏡魘', { x: 200, y: 30 }); bump.addTwin(); run(bump, 1);
    bump.moveNoise = () => {}; Object.assign(bump.noise[2], { x: bump.p.x, y: bump.p.y }); bump.step(E.STEP);
    assert.equal(bump.hp, 2); assert.equal(bump.noise.length, 0);
});

test('會轉的鏡子：分身保持對稱，花環跟著轉；站著不動，鏡線也會掃過來引爆', () => {
    const game = make('旋門', { x: 0, y: 0 }); game.addRing(); const ring = game.lights.map(({ x, y }) => ({ x, y }));
    run(game, 4); close(game.turn, named('旋門').spin * 4, 1e-9);
    const cos = Math.cos(game.turn), sin = Math.sin(game.turn);
    game.lights.forEach((l, i) => { close(l.x, ring[i].x * cos - ring[i].y * sin); close(l.y, ring[i].x * sin + ring[i].y * cos); });
    Object.assign(game.p, { x: game.lights[0].x, y: game.lights[0].y }); game.step(E.STEP); assert.equal(game.charge, 4, '轉過之後仍然能一次全撿');
    const on = c => [0, 1].some(i => { const a = 2 * (game.axis + Math.PI * i / 2); return Math.hypot(c.x - (Math.cos(a) * game.p.x + Math.sin(a) * game.p.y), c.y - (Math.sin(a) * game.p.x - Math.cos(a) * game.p.y)) < 1e-6; });
    assert.equal(game.copies.filter(on).length, 2, '兩個鏡射分身都以轉過的鏡面為準');
    const still = make('轉鏡', { x: 40, y: 200, vx: 0, vy: 0 }); still.charge = 6;
    const wait = make('轉鏡', { x: -40, y: 200, vx: 0, vy: 0 }); wait.charge = 6;
    run(still, 6); run(wait, 6); assert.equal(still.flowers.length + wait.flowers.length, 1); assert.equal(still.p.x, 40);
});

test('鏡子轉過之後，花紋存的是「鏡子沒轉時」的位置，所以整朵花仍然對稱', () => {
    const game = make('旋門', { x: 150, y: 60 }); run(game, 5);
    const a = game.axis; Object.assign(game.p, { x: Math.cos(a) * 140, y: Math.sin(a) * 140 }); game.charge = 7; game.step(E.STEP);
    const [flower] = game.flowers, base = game.level.axis;
    assert.equal(flower.points.length, 2);
    for (const q of flower.points) close(Math.min(...[0, 1].map(i => Math.abs(-Math.sin(base + Math.PI * i / 2) * q.x + Math.cos(base + Math.PI * i / 2) * q.y))), 0);
    const event = make('四方', { x: 0, y: 140 }); event.charge = 7; event.step(E.STEP);
    assert.deepEqual(event.drain().find(e => e.type === 'blast').points, event.flowers[0].points, '鏡子不轉時兩者相同');
});

test('三顆星：過關、全程沒受傷、滿格引爆達到次數；過關前都是 0 顆', () => {
    const win = (hits, full) => { const game = make('四方', { x: 100, y: 60 }); game.hits = hits; game.fullBlasts = full; assert.equal(game.stars, 0); game.bloom = game.level.goal; game.step(E.STEP); return [game, game.drain().find(event => event.type === 'cleared')]; };
    const { star } = named('四方');
    for (const [hits, full, stars] of [[0, star, 3], [1, star, 2], [0, star - 1, 2], [2, 0, 1]]) {
        const [game, event] = win(hits, full);
        assert.equal(game.stars, stars); assert.equal(event.stars, stars); assert.equal(event.safe, hits === 0); assert.equal(event.full, full >= star);
    }
    const count = make('四方', { x: 0, y: 150, vx: 0, vy: 0 }); count.charge = 11; count.step(E.STEP); assert.equal(count.fullBlasts, 0);
    count.p.x = 60; count.step(E.STEP); count.p.x = 0; count.charge = 12; count.step(E.STEP); assert.equal(count.fullBlasts, 1);
});

function replay(level, fps) {
    const game = new E.Game(level), { log } = REPLAYS[level.id], step = game.step.bind(game);
    let next = 0, count = 0;
    game.step = dt => { while (next < log.length && log[next][0] === count) { game.setMove(log[next][1], log[next][2]); next++; } count++; step(dt); };
    game.start();
    for (let i = 0; i < fps * 200 && game.state === 'running'; i++) game.update(1 / fps);
    return game;
}

test('12 關都能拿到三顆星，而且 30、60、144 fps 的結果完全相同', () => {
    for (const level of LEVELS) for (const fps of [30, 60, 144]) {
        const game = replay(level, fps), want = REPLAYS[level.id];
        assert.equal(game.state, 'cleared', level.name); assert.equal(game.stars, 3); assert.equal(game.score, want.score); close(game.time, want.time, 0.001);
    }
});

test('12 關都不能靠不動或待在正中心過關', () => {
    for (const level of LEVELS) for (const center of [false, true]) {
        const game = new E.Game(level); game.start();
        if (center) game.setTarget(0, 0);
        for (let i = 0; i < 120 * 240 && game.state === 'running'; i++) game.step(E.STEP);
        assert.equal(game.state, 'lost', `${level.name} center=${center}`);
    }
});
