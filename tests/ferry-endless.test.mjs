import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import endless from '../ferry/endless.js';
import levelsApi from '../ferry/levels.js';
import storage from '../ferry/storage.js';

const { EndlessGame } = endless;
const { levels, recipes } = levelsApi;
const { create, metrics, KEY } = storage;
const log = JSON.parse(readFileSync(new URL('./ferry-endless-replay.json', import.meta.url), 'utf8'));

function memory(clears, extra = {}) {
    const records = Array(clears).fill({ clear: true, income: clears === 30, water: clears === 30 });
    let json = JSON.stringify({ version: 1, signature: 'soup', records, ...extra });
    return {
        writes: 0,
        getItem(key) { assert.equal(key, KEY); return json; },
        setItem(key, value) { assert.equal(key, KEY); json = value; this.writes++; },
    };
}

function open(seed = log.seed) {
    const g = new EndlessGame(seed);
    g.start();
    return g;
}

// A recorded action is applied at the same simulation instant even when it falls
// between two frame boundaries. Accumulate fractional frames, including at 144 Hz.
function play(fps, pause = false) {
    const g = open();
    let cursor = 0, frame = 1, paused = false;
    const trace = [], ports = new Set([g.level.region]);
    const waiting = new Map(), settled = new Set(), overdue = new Set();
    for (const cmd of log.commands.join(' ').split(' ')) {
        assert.equal(g.state, 'playing', 'premature loss before ' + cmd + ' at ' + g.time);
        if (/^[PLRW]\d+$/.test(cmd)) {
            const input = { dir: cmd[0] === 'L' ? -1 : cmd[0] === 'R' ? 1 : 0, pump: cmd[0] === 'P' };
            const end = cursor + Number(cmd.slice(1)) * fps;
            while (cursor < end) {
                const next = Math.min(end, frame * 120);
                g.step((next - cursor) / (120 * fps), input);
                cursor = next;
                if (cursor === frame * 120) frame++;
            }
        } else {
            assert.equal(g.action(), cmd, 'at ' + g.time);
            assert.equal(g.act(), true);
        }
        if (pause && !paused && g.time > 145 && g.warning) {
            g.pause();
            const frozen = JSON.stringify(g);
            g.step(600, { dir: -1, pump: true });
            assert.equal(g.act(), false);
            assert.equal(JSON.stringify(g), frozen);
            g.resume();
            paused = true;
        }
        ports.add(g.level.region);
        assert.equal(g.stoves.length, g.config.menu.length);
        assert.equal(new Set(g.stoves.map(s => s.dish.id)).size, g.stoves.length);
        assert.ok(g.stoves.length <= 3);
        assert.ok(g.customers.length <= 12);
        const menu = g.stoves.map(s => s.dish.id);
        if (g.iceFor) assert.ok(menu.includes(g.iceFor));
        if (g.holding && !['ice', 'bucket'].includes(g.holding)) assert.ok(menu.includes(g.holding));
        for (const c of g.customers) {
            assert.ok(menu.includes(c.dish), 'order lost its counter');
            if (!waiting.has(c.id)) waiting.set(c.id, [c.dish, c.since, c.ordered, c.patience]);
            assert.deepEqual(waiting.get(c.id), [c.dish, c.since, c.ordered, c.patience]);
        }
        for (const event of g.events) {
            trace.push(event);
            if (event.type === 'late') {
                assert.ok(!overdue.has(event.guest), 'expiry fired twice');
                overdue.add(event.guest);
            }
            if (event.type === 'serve') {
                assert.ok(!settled.has(event.guest), 'double payment');
                assert.equal(event.late, overdue.has(event.guest));
                if (event.late) assert.equal(event.bonus, 0);
                assert.equal(waiting.get(event.guest)[0], event.dish);
                settled.add(event.guest);
            }
        }
        g.events.length = 0;
    }
    assert.equal(paused, pause);
    assert.equal(cursor / fps, log.ticks);
    assert.equal(g.state, 'lost');
    assert.equal(g.reason, 'flood');
    assert.equal(g.time, log.ticks / 120);
    assert.equal(g.unlocked, 12);
    assert.equal(ports.size, 6);
    for (const key of metrics.filter(k => k !== 'time')) assert.equal(g[key], log[key]);
    const meals = trace.filter(e => e.type === 'serve');
    assert.equal(meals.length, g.served);
    assert.equal(meals.reduce((sum, meal) => sum + meal.amount, 0), g.revenue);
    assert.equal(meals.filter(e => e.quality).length, g.perfects);
    assert.ok(meals.some(e => e.late));
    assert.deepEqual(new Set(meals.map(e => e.dish)), new Set(recipes.map(d => d.id)));
    assert.equal(trace.filter(e => e.type === 'menu' && e.first).length, 10);
    assert.equal(trace.filter(e => e.type === 'lost').length, 1);
    assert.ok(trace.some(e => e.type === 'warning' && e.event.reverse));
    for (const type of ['rain','wind','swell','tour','flare']) assert.ok(trace.some(e => e.type === type));
    for (const id of overdue) assert.ok(settled.has(id) || g.customers.some(c => c.id === id && c.late));
    assert.equal(waiting.size, settled.size + g.customers.length);
    g.step(500);
    assert.equal(g.act(), false);
    assert.equal(g.events.length, 0);
    return { g, trace };
}

test('fixed input across 30, 60 and 144 Hz has identical events and deliveries with a mid-run pause', () => {
    const original = JSON.stringify(levels);
    const base = play(60);
    for (const fps of [30, 144]) {
        const result = play(fps, fps === 144);
        assert.deepEqual(result.trace, base.trace);
        assert.deepEqual(result.g.customers, base.g.customers);
    }
    assert.equal(JSON.stringify(levels), original);
});

test('five one-star clears and a perfect campaign can both reach all ports without changing campaign data', () => {
    for (const clears of [5, 30]) {
        const store = memory(clears);
        const progress = create(store);
        const { access } = progress;
        assert.equal(access.endless, true);
        const { g } = play(60);
        const receipt = progress.finish(g);
        assert.deepEqual(receipt.added, metrics);
        const again = create(store);
        assert.deepEqual(again.data.best, receipt.total);
        assert.equal(again.data.signature, 'soup');
        assert.deepEqual(again.access, access);
        assert.equal(store.writes, 1);
        assert.deepEqual(again.finish(g).added, []);
        assert.equal(store.writes, 1);
        g.start();
        assert.deepEqual(g, open());
    }
});

test('a new run is independent of prior orders, weather, pressure, held items and seed draws', () => {
    const g = open(332);
    assert.deepEqual(g.config.menu.map(d => d.id), ['soup','agei']);
    assert.equal(g.level.patience, 27);
    g.step(6);
    assert.equal(g.customers.length, 5);
    assert.ok(g.customers.every(c => ['soup','agei'].includes(c.dish)));
    g.step(g.nextWave[0] - g.time);
    assert.equal(g.customers[5].dish, 'sausage');
    assert.equal(g.tip.dish.id, 'sausage');
    assert.equal(g.unlocked, 3);
    g.step(29 - g.time);
    assert.ok(g.rain > 0);
    assert.ok(g.water > 0);
    assert.equal(g.act(), true);
    g.start();
    assert.deepEqual(g, open(332));
    const a = open(332), b = open(98765);
    assert.deepEqual(a.customers, b.customers);
    assert.deepEqual(a.nextWave, b.nextWave);
    a.step(6);
    b.step(6);
    assert.notDeepEqual(a.nextWave, b.nextWave);
});

test('a full unattended deck floods even with pump held, a delivery stops the next set of waves', () => {
    for (const pump of [true,false]) {
        const g = open();
        if (pump) g.step(.55, { dir: 1 });
        g.step(180, { pump });
        assert.equal(g.reason, 'flood');
        assert.ok(g.events.some(e => e.type === 'warning' && e.event.backlog));
        assert.equal(g.served, 0);
        assert.ok(g.customers.slice(0, 5).every(c => c.late));
        assert.ok(g.customers.every(c => c.late === (c.wait >= c.patience)));
    }
    const g = open();
    assert.equal(g.act(), true);
    g.step(36);
    assert.equal(g.warning.backlog, true);
    assert.equal(g.action(), 'take');
    g.act();
    g.step(1, { dir: 1 });
    assert.equal(g.action(), 'serve');
    g.act();
    g.step(5);
    assert.equal(g.current.backlog, true);
    assert.equal(g.upcoming.type, 'wind');
    assert.ok(!g.upcoming.backlog);
    assert.equal(g.served, 1);
    assert.ok(g.events.find(e => e.type === 'serve').late);
});

function capsize(revenue, served, time, bestCombo, perfects) {
    return { endless: true, state: 'lost', reason: 'flood', water: 1, revenue, served, time, bestCombo, perfects };
}

test('records merge independently, ties use displayed active seconds and stale tabs keep the higher value', () => {
    const store = memory(5);
    const first = create(store), second = create(store);
    assert.deepEqual(first.finish(capsize(940, 10, 230.8, 8, 6)).added, metrics);
    const receipt = second.finish(capsize(880, 12, 250.1, 5, 7));
    assert.deepEqual(receipt.added, ['served','time','perfects']);
    const expected = { revenue: 940, served: 12, time: 250, bestCombo: 8, perfects: 7 };
    assert.deepEqual(receipt.total, expected);
    assert.deepEqual(first.finish(capsize(940, 12, 250.9, 8, 7)).added, []);
    first.remember('agei');
    assert.deepEqual(create(store).data.best, expected);
    assert.equal(create(store).data.signature, 'agei');
});

test('locked, unfinished, invalid or interrupted attempts grant no high score', () => {
    const result = capsize(940, 10, 230, 8, 6);
    for (const clears of [0, 4]) {
        const store = memory(clears);
        assert.equal(create(store).finish(result), null);
        assert.equal(store.writes, 0);
    }
    const store = memory(5, { best: { revenue: -1, served: 2.5, time: '90', bestCombo: null, perfects: 0 } });
    const save = create(store);
    assert.deepEqual(Object.values(save.data.best), [0,0,0,0,0]);
    for (const patch of [{ state: 'paused' }, { state: 'playing' }, { water: .99 }, { reason: 'quota' },
        { revenue: Infinity }, { time: NaN }, { served: -1 }, { bestCombo: .7 }]) {
        assert.equal(save.finish({ ...result, ...patch }), null);
    }
    assert.equal(store.writes, 0);
    const blocked = memory(5);
    blocked.setItem = () => { throw Error('denied'); };
    const temporary = create(blocked);
    temporary.finish(result);
    assert.ok(temporary.warning);
    assert.equal(temporary.data.best.revenue, 940);
});
