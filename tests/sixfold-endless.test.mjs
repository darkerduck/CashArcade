import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../sixfold/engine.js');
const { LEVELS } = require('../sixfold/levels.js');
const { EndlessGame, flowerAt, CHANGE, BONUS } = require('../sixfold/endless.js');
const S = require('../sixfold/storage.js');
const { layout } = require('../sixfold/bouquet.js');

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

function runRun(seed, fps, seconds = 12) {
    const game = new EndlessGame(seed);
    const origStep = game.step.bind(game);
    let tick = 0;
    const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]];
    game.step = dt => {
        const d = dirs[Math.floor(tick / 48) % 4];
        game.setMove(d[0], d[1]);
        tick++;
        origStep(dt);
    };
    game.start();
    const steps = Math.round(seconds * fps);
    for (let i = 0; i < steps && game.state === 'running'; i++) {
        game.update(1 / fps);
    }
    return game;
}

test('same seed produces identical runs across 30, 60, and 144 fps; different seeds diverge', () => {
    const runs = [30, 60, 144].map(fps => runRun(42, fps, 12));
    for (let i = 1; i < runs.length; i++) {
        assert.equal(runs[i].state, runs[0].state);
        assert.equal(runs[i].score, runs[0].score);
        assert.equal(runs[i].hp, runs[0].hp);
        assert.equal(runs[i].count, runs[0].count);
        close(runs[i].p.x, runs[0].p.x, 1e-6);
        close(runs[i].p.y, runs[0].p.y, 1e-6);
        assert.deepEqual(
            runs[i].lights.map(l => [l.id, Number(l.x.toFixed(4)), Number(l.y.toFixed(4))]),
            runs[0].lights.map(l => [l.id, Number(l.x.toFixed(4)), Number(l.y.toFixed(4))])
        );
    }
    const other = runRun(99, 60, 12);
    const sameLights = JSON.stringify(other.lights.map(l => [Math.round(l.x), Math.round(l.y)]))
        === JSON.stringify(runs[1].lights.map(l => [Math.round(l.x), Math.round(l.y)]));
    assert.equal(sameLights, false, 'different seeds should produce different light placements');
});

test('mirror count progression is 1,1,2,2,2,3,3,3,3 then 3 forever; repeating flower styles scale harder', () => {
    const mirrors = Array.from({ length: 14 }, (_, i) => flowerAt(i, 7).mirrors);
    assert.deepEqual(mirrors, [1, 1, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3]);

    // Style 5 appears at index 5 (flower 6), index 9 (flower 10), and index 13 (flower 14)
    const f5 = flowerAt(5, 7);
    const f9 = flowerAt(9, 7);
    const f13 = flowerAt(13, 7);
    assert.ok(f9.need > f5.need && f13.need > f9.need, 'need must grow each loop');
    assert.ok(f9.drift.every[0] < f5.drift.every[0] && f13.drift.every[0] < f9.drift.every[0], 'noise interval must shrink');
    assert.ok(f9.drift.speed[0] > f5.drift.speed[0] && f13.drift.speed[0] > f9.drift.speed[0], 'noise speed must increase');
});

test('transition clears noise, preserves hp, grants invuln, disarms on new mirror line, and freezes garden entry', () => {
    const game = new EndlessGame(7);
    game.start();
    game.hp = 2;
    game.noise = [
        { id: 901, kind: 'drift', x: 100, y: 100, vx: 0, vy: 0, r: 13, warn: 0 },
        { id: 902, kind: 'drift', x: -120, y: 50, vx: 0, vy: 0, r: 13, warn: 0.4 },
        { id: 903, kind: 'sweep', a: Math.PI / 2, w: 0.5, r0: 42, r1: 138, x: 0, y: 90, vx: 0, vy: 0, r: 5, warn: 0, life: 5 },
    ];
    game.flowers.push({ points: [{ x: 0, y: 80 }], core: false, charge: 6, radius: 92, time: 3 });
    const scoreBefore = game.score;

    // Position player right on the NEXT flower's horizontal mirror (y = 0) with charge ready
    game.p.x = 120;
    game.p.y = 0;
    game.charge = 6;
    game.bloom = game.level.need;
    game.step(E.STEP);

    const bloomEv = game.drain().find(ev => ev.type === 'bloom');
    assert.ok(bloomEv, 'bloom event must fire on transition');
    assert.equal(bloomEv.count, 1);
    assert.equal(bloomEv.bonus, BONUS);
    assert.equal(bloomEv.from, 1);
    assert.equal(bloomEv.mirrors, 1);
    assert.equal(game.score, scoreBefore + BONUS);
    assert.equal(game.noise.length, 0, 'all noise must be cleared');
    assert.equal(game.hp, 2, 'hp must carry over without refilling');
    assert.ok(game.invuln >= CHANGE - E.STEP * 2, 'transition must grant CHANGE invulnerability');
    assert.equal(game.changing, 1, 'changing starts at 1 immediately after transition');

    // Only active non-sweep noise becomes lights (1 of the 3 noises above)
    assert.ok(game.lights.some(l => l.x === 100 && l.y === 100), 'active drift turned into a light');
    assert.ok(!game.lights.some(l => l.x === -120 && l.y === 50), 'warning noise must not become a light');
    assert.ok(!game.lights.some(l => l.x === 0 && l.y === 90), 'sweep must not become a light');

    // Standing right on the new horizontal mirror (y = 0) with charge = 6 must NOT immediately detonate
    game.step(E.STEP);
    assert.equal(game.charge, 6, 'standing on new mirror line must not immediately detonate');
    assert.equal(game.flowers.length, 0);

    // Garden entry is preserved and unaffected by later mutations to game.flowers
    assert.equal(game.garden.length, 1);
    const savedPrintsCount = game.garden[0].prints.length;
    game.flowers.push({ points: [{ x: 10, y: 0 }], core: false, charge: 4, radius: 76, time: 5 });
    assert.equal(game.garden[0].prints.length, savedPrintsCount, 'archived garden flower must remain unchanged');
});

test('idle endless run eventually loses, pause freezes state, and LEVELS stays untouched', () => {
    const levelsBefore = JSON.stringify(LEVELS);
    const game = new EndlessGame(13);
    game.start();
    game.setMove(1, 0);
    game.step(E.STEP);
    game.pause();
    const { x, y } = game.p;
    const t = game.time;
    game.update(2);
    assert.equal(game.p.x, x);
    assert.equal(game.p.y, y);
    assert.equal(game.time, t);
    assert.deepEqual(game.move, { x: 0, y: 0 });

    game.resume();
    for (let i = 0; i < 120 * 240 && game.state === 'running'; i++) game.step(E.STEP);
    assert.equal(game.state, 'lost', 'idle endless run must eventually lose');
    assert.equal(JSON.stringify(LEVELS), levelsBefore, 'LEVELS must never be mutated');
});

test('bouquet layout(1)..layout(13) keeps every mini-disc inside unit circle with no overlaps', () => {
    assert.deepEqual(layout(0), []);
    for (let n = 1; n <= 13; n++) {
        const circles = layout(n);
        assert.equal(circles.length, n, `layout(${n}) length`);
        for (let i = 0; i < n; i++) {
            const c = circles[i];
            assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && c.r > 0, `finite circle ${n}[${i}]`);
            assert.ok(Math.hypot(c.x, c.y) + c.r <= 1 + 1e-9, `circle ${n}[${i}] exceeds unit disc`);
            for (let j = i + 1; j < n; j++) {
                const o = circles[j];
                const dist = Math.hypot(c.x - o.x, c.y - o.y);
                assert.ok(dist >= c.r + o.r - 1e-9, `circles ${i} and ${j} overlap in layout(${n}): dist=${dist} < ${c.r + o.r}`);
            }
        }
        if (n >= 7) {
            close(circles[n - 1].x, 0);
            close(circles[n - 1].y, 0);
        }
    }
});

test('storage supports legacy Stage 2 saves, 4-clear endless unlock, cross-tab merge, and bad-data sanitization', () => {
    const memory = (initial = null) => {
        const map = new Map(initial === null ? [] : [[S.KEY, initial]]);
        return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
    };

    // Legacy Stage 2 save (no mode or endless fields) loads cleanly and preserves all records
    const legacy = {
        version: 1,
        selected: 2,
        records: Array.from({ length: 12 }, (_, i) => (i < 4
            ? { cleared: true, safe: i === 0, full: i === 1, best: 40 + i, score: 2000 + i }
            : { cleared: false, safe: false, full: false, best: null, score: 0 })),
    };
    const loadedLegacy = S.create(memory(JSON.stringify(legacy))).load();
    assert.equal(loadedLegacy.mode, 'stage');
    assert.deepEqual(loadedLegacy.endless, { flowers: 0, score: 0, runs: 0 });
    assert.equal(loadedLegacy.selected, 2);
    assert.equal(S.endlessOpen(loadedLegacy), true);
    assert.equal(loadedLegacy.records[0].safe, true);
    assert.equal(loadedLegacy.records[3].score, 2003);

    // Locked endless (only 3 clears) cannot enter mode: 'endless'
    const threeClears = S.fresh();
    for (let i = 0; i < 3; i++) threeClears.records[i].cleared = true;
    threeClears.mode = 'endless';
    assert.equal(S.endlessOpen(threeClears), false);
    assert.equal(S.clean(threeClears).mode, 'stage');
    threeClears.records[3].cleared = true;
    assert.equal(S.endlessOpen(threeClears), true);
    assert.equal(S.clean(threeClears).mode, 'endless');

    // Bad endless data sanitizes to zero
    const dirty = S.clean({
        version: 1,
        mode: 'hacked',
        records: legacy.records,
        endless: { flowers: -5, score: 1e9, runs: 1.5 },
    });
    assert.equal(dirty.mode, 'stage');
    assert.deepEqual(dirty.endless, { flowers: 0, score: 0, runs: 0 });

    // finish() rejects non-endless or non-lost; updates records & returns refresh booleans
    const data = S.clean(legacy);
    assert.equal(S.finish(data, { state: 'running', count: 5, score: 1000, level: { endless: true } }), null);
    assert.equal(S.finish(data, { state: 'lost', count: 5, score: 1000, level: { endless: false } }), null);
    assert.deepEqual(S.finish(data, { state: 'lost', count: 4, score: 3500, level: { endless: true } }), { flowers: true, score: true });
    assert.deepEqual(data.endless, { flowers: 4, score: 3500, runs: 1 });
    assert.deepEqual(S.finish(data, { state: 'lost', count: 2, score: 4200, level: { endless: true } }), { flowers: false, score: true });
    assert.deepEqual(data.endless, { flowers: 4, score: 4200, runs: 2 });

    // Cross-tab merge takes max of flowers, score, and runs and writes merged endless back to data
    const shared = memory(JSON.stringify(legacy));
    const storeA = S.create(shared);
    const storeB = S.create(shared);
    const tabA = storeA.load();
    const tabB = storeB.load();
    S.finish(tabA, { state: 'lost', count: 7, score: 9000, level: { endless: true } });
    assert.equal(storeA.save(tabA), true);
    S.finish(tabB, { state: 'lost', count: 3, score: 11000, level: { endless: true } });
    S.finish(tabB, { state: 'lost', count: 5, score: 4000, level: { endless: true } });
    assert.equal(storeB.save(tabB), true);
    assert.deepEqual(tabB.endless, { flowers: 7, score: 11000, runs: 2 });
    assert.deepEqual(storeA.load().endless, { flowers: 7, score: 11000, runs: 2 });
});

test('Audit #5: after mirror switch, no noise spawns earlier than CALM (3s) even at flower 14+, while flowers 1..13 remain unchanged', () => {
    const game = new EndlessGame(42);
    game.start();
    const CALM = 3;

    // Advance across 26 flowers (indices 0..25, flowers 1..26)
    for (let nextIdx = 1; nextIdx <= 25; nextIdx++) {
        game.bloom = game.level.need;
        game.step(E.STEP);
        game.drain();
        assert.equal(game.index, nextIdx);

        // Flowers 2..13 (indices 1..12): seek timer naturally > CALM, unchanged from every[0] / 2
        if (nextIdx <= 12) {
            close(game.timers.seek, game.level.seek.every[0] / 2, 1e-9);
        }

        // Every noise timer must be >= CALM (3s)
        for (const kind of ['drift', 'seek', 'gem', 'sweep', 'twin']) {
            if (game.timers[kind] !== undefined) {
                assert.ok(
                    game.timers[kind] >= CALM - 1e-9,
                    `flower ${nextIdx + 1} (index ${nextIdx}) ${kind} timer ${game.timers[kind].toFixed(3)}s broke CALM (${CALM}s)`
                );
            }
        }

        // Verify at flower 14 (index 13) and flower 18 (index 17) that stepping 2.95s spawns zero noise
        if (nextIdx === 13 || nextIdx === 17 || nextIdx === 25) {
            game.p.x = 110; game.p.y = 70;
            for (let s = 0; s < Math.round(2.95 / E.STEP); s++) game.step(E.STEP);
            assert.equal(game.noise.length, 0, `flower ${nextIdx + 1} must spawn zero noise within 2.95s (< CALM)`);
        }
    }
});

test('Audit #8b: mirror switch only converts noise within reachable radius (<= 288) into lights', () => {
    const game = new EndlessGame(7);
    game.start();
    game.lights = [];
    game.noise = [
        { id: 910, kind: 'drift', x: 200, y: 0, vx: 0, vy: 0, r: 13, warn: 0 },      // r = 200 -> keep
        { id: 911, kind: 'drift', x: 288, y: 0, vx: 0, vy: 0, r: 13, warn: 0 },      // r = 288 -> keep (exact boundary)
        { id: 912, kind: 'drift', x: 289, y: 0, vx: 0, vy: 0, r: 13, warn: 0 },      // r = 289 -> drop
        { id: 913, kind: 'drift', x: 325, y: 0, vx: 0, vy: 0, r: 13, warn: 0 },      // r = 325 -> drop (off-disc ghost light)
        { id: 914, kind: 'seek', x: 0, y: -315, vx: 0, vy: 0, r: 12, warn: 0 },      // r = 315 -> drop
    ];
    game.bloom = game.level.need;
    game.step(E.STEP);

    assert.equal(game.noise.length, 0);
    assert.ok(game.lights.some(l => l.x === 200 && l.y === 0), 'noise at r=200 must convert to light');
    assert.ok(game.lights.some(l => l.x === 288 && l.y === 0), 'noise at r=288 must convert to light');
    assert.ok(game.lights.every(l => Math.hypot(l.x, l.y) <= 288 + 1e-6), 'no converted light may exceed radius 288');
    assert.equal(game.lights.some(l => l.x === 289 || l.x === 325 || l.y === -315), false, 'out-of-reach noise must disappear without creating ghost lights');
});
