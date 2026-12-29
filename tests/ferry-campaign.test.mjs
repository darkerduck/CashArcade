import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Game, STEP, stations, waterPercent } = require('../ferry/engine.js');
const { prepare, levels, local, options } = require('../ferry/levels.js');
const { create, count, KEY } = require('../ferry/storage.js');

function memory(initial = null) {
    let value = initial;
    return {
        getItem(key) { assert.equal(key, KEY); return value; },
        setItem(key, text) { assert.equal(key, KEY); value = text; },
    };
}

// Replay only ordinary horizontal movement, pump duration and interaction presses.
function player(id, special) {
    const game = new Game(prepare(id, special));
    game.start();
    function walk(x) {
        const direction = Math.sign(x - game.x);
        const ticks = Math.round(Math.abs(x - game.x) / (245 * STEP));
        game.step(ticks * STEP, { dir: direction });
    }
    function press(expected) {
        assert.equal(game.action(), expected, 'night ' + id + ' at t=' + game.time + ', x=' + game.x);
        assert.equal(game.act(), true);
    }
    function pump() {
        walk(stations.pump);
        game.step((Math.ceil(600 * game.water) + 12) * STEP, { pump: true });
    }
    function transfer(x) {
        walk(game.bucketX);
        press('pickup');
        walk(x);
        press('drop');
    }
    function serve(order) {
        const stove = game.stoves.find(s => s.dish.id === order.dish);
        walk(stove.dish.x);
        if (stove.state === 'empty') press('cook');
        if (stove.state === 'cooking') game.step(stove.dish.seconds - stove.ticks * STEP + .15);
        press('take');
        walk(order.side === 1 ? 720 : 240);
        press('serve');
        walk(480);
    }
    return { game, walk, press, pump, transfer, serve };
}

function replay(id, { limit = Infinity, drain = true, wetStart = false } = {}) {
    const { game, walk, press, transfer, pump, serve } = player(id);
    if (wetStart) {
        walk(240);
        game.step(4);
        walk(480);
    }
    if (id === 3) transfer(stations.bucketRight);
    if (id === 4) {
        walk(530);
        press('cook');
        pump();
    }
    while (game.time < 86 && game.served < limit) {
        assert.equal(game.state, 'playing');
        if (id === 3 && game.served === 3) transfer(stations.bucketCenter);
        if (!game.customers.length) {
            if (!game.nextWave) break;
            game.step(1);
            continue;
        }
        if (drain && game.water > .32 && !game.leak) pump();
        const side = game.balance > 0 ? 1 : -1;
        serve(game.customers.find(c => c.side === side) || game.customers[0]);
    }
    if (drain && game.water > 0 && !game.leak) pump();
    game.step(game.duration - game.time);
    assert.equal(game.state, 'won');
    return game;
}

test('fresh save, all five nights, fifteen stars from input-only play, and reload', () => {
    const storage = memory();
    const save = create(storage);
    assert.equal(save.access.unlocked, 1);
    assert.equal(save.access.total, 0);
    const scores = [1010, 1250, 1040, 1060, 1050];
    for (const level of levels.slice(0, 5)) {
        const game = replay(level.id);
        assert.equal(game.revenue, scores[level.id - 1]);
        assert.equal(game.time, 90);
        assert.equal(count(save.finish(game).earned), 3);
        assert.equal(save.access.unlocked, level.id + 1);
        assert.equal(save.access.endless, level.id === 5);
        assert.equal(save.access.total, level.id * 3);
        assert.deepEqual(save.finish(game).added, []);
        assert.deepEqual(create(storage).access, save.access);
    }
    assert.equal(save.access.total, 15);
    assert.equal(save.access.selected, 6);
});

test('revenue and water stars merge across different wins, losing later never removes them', () => {
    const storage = memory();
    const a = replay(1, { limit: 11, wetStart: true, drain: false });
    const b = replay(1, { limit: 7 });
    assert.deepEqual([a.revenue, waterPercent(a.water), b.revenue, b.water], [650, 37, 410, 0]);
    assert.deepEqual(create(storage).finish(a).added, ['clear', 'income']);
    const second = create(storage).finish(b);
    assert.deepEqual(second.added, ['water']);
    assert.equal(count(second.earned), 2);
    assert.equal(count(second.total), 3);
    const before = storage.getItem(KEY);
    for (const flood of [false, true]) {
        const { game, walk } = player(1);
        if (flood) walk(240);
        game.step(90);
        assert.equal(game.reason, flood ? 'flood' : 'quota');
        assert.equal(count(create(storage).finish(game).earned), 0);
        assert.equal(storage.getItem(KEY), before);
    }
    assert.equal(create(storage).access.total, 3);
});

test('only five consecutive clears enable both future destinations, including a one-star night five', () => {
    const storage = memory();
    const save = create(storage);
    const fifth = replay(5, { limit: 11, drain: false });
    assert.equal(save.finish(fifth), null);
    for (let id = 1; id <= 4; id++) save.finish(replay(id));
    assert.equal(create(storage).access.endless, false);
    assert.equal(save.access.unlocked, 5);
    assert.equal(fifth.revenue, 770);
    assert.ok(fifth.water > .5);
    assert.deepEqual(save.finish(fifth).added, ['clear']);
    const old = player(3).game;
    old.step(90);
    assert.equal(old.reason, 'flood');
    create(storage).finish(old);
    assert.deepEqual(create(storage).access, { selected: 6, unlocked: 6, endless: true, total: 13 });
});

test('a-gei quality is fixed on pickup, the exact end of its window is normal quality', () => {
    for (const perfect of [true, false]) {
        const { game, walk, press } = player(2);
        press('cook');
        game.step(5.2 - (perfect ? STEP : 0));
        assert.equal(game.isPerfect(game.stoves[1]), perfect);
        press('take');
        game.step(2);
        walk(720);
        assert.equal(game.act(), false); // The right guest ordered soup.
        walk(240);
        press('serve');
        assert.equal(game.revenue, perfect ? 90 : 70);
        assert.equal(game.perfects, Number(perfect));
        assert.equal(game.events.at(-1).guest, 0);
    }
});

test('two independent burners, pause freezes the ready window and timer, retry clears both', () => {
    const { game, walk, press } = player(2);
    press('cook');
    walk(430);
    press('cook');
    game.step(3.6);
    assert.deepEqual(game.stoves.map(s => s.state), ['ready', 'ready']);
    const left = game.perfectLeft(game.stoves[1]);
    assert.ok(left > 0 && left < 1.6);
    game.pause();
    game.step(40);
    game.resume();
    assert.equal(game.perfectLeft(game.stoves[1]), left);
    press('take');
    assert.equal(game.holding, 'soup');
    assert.equal(game.stoves[1].state, 'ready');
    game.start();
    assert.deepEqual(game, player(2).game);
});

test('expiry interrupts once, late perfect meal keeps its premium and a new chain', () => {
    const { game, walk, press, serve } = player(2);
    serve(game.customers[0]);
    serve(game.customers.find(c => c.side === 1));
    assert.equal(game.combo, 2);
    // Start a soup early, leaving enough time for the third delivery before t=38.
    walk(430);
    press('cook');
    game.step(23 - game.time - STEP);
    const position = game.customers.map(c => [c.id, c.side]);
    game.step(STEP);
    assert.equal(game.combo, 0);
    assert.deepEqual(game.customers.map(c => [c.id, c.side]), position);
    assert.deepEqual(game.events.filter(e => e.type === 'late').map(e => e.guest), [1, 2]);
    const start = game.revenue;
    serve(game.customers.find(c => c.id === 4));
    assert.equal(game.combo, 1);
    serve(game.customers.find(c => c.id === 1));
    assert.equal(game.combo, 1);
    assert.equal(game.events.at(-1).quality, 20);
    assert.equal(game.events.at(-1).bonus, 0);
    serve(game.customers.find(c => c.id === 5));
    assert.equal(game.combo, 2);
    assert.equal(game.revenue - start, 50 + 90 + 60);
    assert.equal(game.events.filter(e => e.type === 'late' && e.guest === 2).length, 1);
    assert.equal(game.customers.find(c => c.id === 2).late, true);
});

test('the initial region starts with local dishes, a separate fixture can substitute exactly every fifth guest', () => {
    assert.deepEqual(options(), []);
    for (const level of levels.slice(0, 5)) assert.deepEqual(level.menu.map(d => d.id), level.id === 1 ? ['soup'] : ['soup','agei']);
    assert.throws(() => prepare(2, local[1]), RangeError);
    assert.throws(() => prepare(31), RangeError);
    const dish = { id: 'sample', name: '試菜', price: 65, seconds: 1.5, bonus: 0 };
    const { game, serve } = player(2, dish);
    assert.deepEqual(options([...local, dish]), [dish]);
    assert.equal(game.target, levels[1].target);
    assert.deepEqual(game.config.menu.map(d => d.id), ['soup', 'agei', 'sample']);
    game.step(10);
    assert.equal(game.customers[4].dish, dish.id);
    serve(game.customers[4]);
    assert.equal(game.revenue, 65);
    game.start();
    assert.equal(game.config.signature, 'sample');
    assert.equal(game.revenue, 0);
    assert.equal(prepare(2).menu.length, 2);
});

test('strict water threshold, independent income target and no partial/failed shift credit', () => {
    const store = create(memory());
    const level = levels[0];
    const outcome = { level, time: 90, state: 'won', revenue: level.extra, water: level.dry / 100 };
    for (const invalid of [{time: 89}, {water: 1}, {revenue: 399}, {state: 'lost'}, {state: 'paused'}]) {
        assert.equal(count(store.finish({ ...outcome, ...invalid }).earned), 0);
    }
    assert.equal(store.access.total, 0);
    assert.deepEqual(store.finish(outcome).added, ['clear','income']);
    assert.deepEqual(store.finish({ ...outcome, revenue: 400, water: .2999 }).added, ['water']);
});

test('malformed or discontinuous data and stored unlock flags cannot unlock future nights', () => {
    const records = [{clear: true, income: 1}, {clear: 'true'}, ...Array(3).fill({clear: true})];
    const fake = JSON.stringify({ version: 1, unlocked: 6, endless: true, records });
    assert.deepEqual(create(memory(fake)).access, { selected: 2, unlocked: 2, endless: false, total: 1 });
    for (const text of ['{bad', 'null', '{}', '[]']) {
        const store = create(memory(text));
        assert.equal(store.access.unlocked, 1);
        store.finish(replay(1, {limit: 7}));
        assert.equal(store.access.unlocked, 2);
        assert.equal(store.warning, '');
    }
});

test('storage blocked, failed readback, or a newer save preserve playable in-memory progress', () => {
    const future = memory('{"version":2}');
    const denied = { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } };
    const noWrite = { getItem() { return null; }, setItem() {} };
    const won = replay(1);
    for (const storage of [null, denied, noWrite, future]) {
        const save = create(storage);
        save.finish(won);
        assert.ok(save.warning);
        assert.equal(save.access.unlocked, 2);
        assert.equal(save.access.total, 3);
    }
    assert.equal(future.getItem(KEY), '{"version":2}');
});

test('stale tabs merge newly earned stars from storage before writing', () => {
    const storage = memory();
    const first = create(storage), second = create(storage);
    first.finish(replay(1, { limit: 11, wetStart: true, drain: false }));
    second.finish(replay(1, { limit: 7 }));
    first.reload();
    assert.equal(first.access.total, 3);
    assert.equal(create(storage).access.total, 3);
});
