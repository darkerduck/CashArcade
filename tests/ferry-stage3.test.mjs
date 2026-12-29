import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import engine from '../ferry/engine.js';
import levelsApi from '../ferry/levels.js';
import storage from '../ferry/storage.js';
import { threeStars } from './ferry-playthrough.mjs';

const { Game, STEP, SPEED, stations, waterPercent } = engine;
const { levels, regions, recipes, prepare, options, unlockedDishes } = levelsApi;
const { create, count } = storage;
const routes = JSON.parse(readFileSync(new URL('./ferry-replays.json', import.meta.url), 'utf8'));
const recipe = id => recipes.find(d => d.id === id);

function player(id, signature = 'soup') {
    const game = new Game(prepare(id, recipe(signature)));
    game.start();
    function walk(target) {
        const distance = target - game.x;
        game.step(Math.round(Math.abs(distance) / (STEP * SPEED)) * STEP, { dir: Math.sign(distance) });
    }
    function press(action) {
        assert.equal(game.action(), action);
        assert.ok(game.act());
    }
    return { game, walk, press };
}

function replay(id, special, keys) {
    const game = new Game(prepare(id, special));
    game.start();
    for (const key of keys) {
        const tag = 'night ' + id + ' / ' + game.config.signature + ' at ' + game.time;
        assert.equal(game.state, 'playing', tag);
        if (/^[LRPW]\d+$/.test(key)) {
            const dir = key[0] === 'L' ? -1 : key[0] === 'R' ? 1 : 0;
            game.step(Number(key.slice(1)) * STEP, { dir, pump: key[0] === 'P' });
        } else {
            assert.equal(game.action(), key, tag);
            assert.equal(game.act(), true, tag);
        }
    }
    assert.equal(game.state, 'won');
    assert.equal(game.time, 90);
    return game;
}

test('six regions with 12 recipes, five distinct nights each and ordered event windows', () => {
    assert.equal(regions.length, 6);
    assert.equal(new Set(recipes.map(d => d.id)).size, 12);
    assert.equal(levels.length, 30);
    assert.equal(new Set(levels.map(l => l.name)).size, 30);
    for (const [i, level] of levels.entries()) {
        assert.equal(level.id, i + 1);
        assert.equal(level.port, regions[Math.floor(i / 5)]);
        assert.equal(level.port.menu.length, 2);
        assert.equal(options(unlockedDishes(i + 1), i + 1).length, 2 * level.region);
        assert.ok(level.target < level.extra && level.dry > 0 && level.dry < 100);
        let end = 0;
        for (const event of level.events) {
            assert.ok(event.at >= end);
            end = event.at + event.duration;
            assert.ok(end <= level.duration);
        }
    }
});

test('recorded controls earn 90 stars in order from a clean save, through reloads', () => {
    let json = null;
    const store = { getItem: () => json, setItem(_key, value) { json = value; } };
    assert.equal(routes.length, 30);
    for (const [index, route] of routes.entries()) {
        const progress = create(store);
        const { id, signature, keys } = route;
        assert.equal(id, index + 1);
        assert.equal(progress.access.selected, id);
        const choices = options(unlockedDishes(progress.access.unlocked), id);
        const special = choices.find(d => d.id === signature);
        assert.equal(special?.id || '', signature);
        assert.equal(Boolean(signature), choices.length > 0);
        const game = replay(id, special, keys.split(' '));
        assert.equal(game.revenue, route.revenue);
        assert.equal(game.served, route.served);
        const waterLabel = game.water > 0 && waterPercent(game.water) === 0 ? '<1%' : waterPercent(game.water) + '%';
        assert.equal(waterLabel, route.water);
        progress.remember(signature);
        assert.equal(count(progress.finish(game).earned), 3);
        assert.equal(progress.access.total, id * 3);
        assert.equal(progress.access.endless, id >= 5);
        assert.equal(create(store).data.signature, signature);
    }
    assert.deepEqual(create(store).access, { selected: 30, unlocked: 30, endless: true, total: 90 });
});

test('all 300 foreign menu combinations can serve their signature and earn all three stars', () => {
    const progress = create({ getItem: () => null, setItem() {} });
    let checked = 0;
    for (const { id, port, extra, dry, target } of levels) {
        const list = options(unlockedDishes(30), id);
        assert.equal(list.length, 10);
        for (const special of list) {
            const { keys } = threeStars(id, special);
            const g = replay(id, special, keys);
            assert.equal(g.target, target);
            assert.deepEqual(g.config.menu.map(d => d.id), [...port.menu, special].map(d => d.id));
            const served = g.events.filter(e => e.type === 'serve');
            assert.ok(served.some(e => e.dish === special.id));
            for (const e of served) assert.equal(e.dish === special.id, (e.guest + 1) % 5 === 0);
            assert.ok(g.revenue >= extra && g.water < dry / 100);
            assert.equal(count(progress.finish(g).earned), 3);
            checked++;
        }
    }
    assert.equal(checked, 300);
});

test('stage two saves keep every star, open Keelung and ignore unavailable signatures', () => {
    let json = JSON.stringify({ version: 1, records: Array(5).fill({ clear: true, income: true }) });
    const store = { getItem: () => json, setItem(_k, value) { json = value; } };
    const save = create(store);
    assert.equal(save.data.records.length, 30);
    assert.deepEqual(save.access, { selected: 6, unlocked: 6, endless: true, total: 10 });
    assert.deepEqual(options(unlockedDishes(6), 6).map(d => d.id), ['soup','agei']);
    save.remember('invalid');
    assert.equal(save.data.signature, '');
    save.remember('agei');
    assert.equal(create(store).data.signature, 'agei');
    assert.equal(create(store).access.total, 10);
    assert.throws(() => prepare(27, recipe('cactus')), RangeError);
});

test('Keelung rain accumulates on a balanced hull and stops only after the storm', () => {
    const { game, walk } = player(7);
    game.step(4);
    assert.equal(game.warning.type, 'rain');
    game.step(9);
    assert.equal(game.balance, 0);
    assert.equal(game.leak, 0);
    const before = game.water;
    game.step(3);
    assert.equal(game.balance, 0);
    assert.ok(Math.abs(game.water - before - 3 * .022) < 1e-9);
    game.step(9);
    assert.equal(game.rain, 0);
    const after = game.water;
    game.step(2);
    assert.equal(game.water, after);
    walk(stations.pump);
    game.step(2, { pump: true });
    assert.equal(game.water, 0);
});

test('one movable bucket supplies ice without losing counterweight and reservations can be cancelled', () => {
    const { game, walk, press } = player(8);
    assert.equal(game.balance, 0);
    assert.equal(game.bucketX, stations.bucketRight);
    press('prepIce');
    press('cancelIce');
    walk(game.bucketX);
    press('pickup');
    walk(stations.bucketCenter);
    press('drop');
    assert.equal(game.balance, -2);
    walk(480);
    press('prepIce');
    walk(game.bucketX);
    press('scoop');
    assert.equal(game.bucketX, stations.bucketCenter);
    assert.equal(game.balance, -2);
    walk(408);
    assert.equal(game.act(), false);
    walk(480);
    press('addIce');
    assert.equal(game.iceFor, '');
    game.step(1.5);
    press('take');
    assert.equal(game.holding, 'snow');
    assert.equal(game.perfect, true);
    walk(245);
    press('serve');
    assert.equal(game.revenue, 110);
});

test('fryer, grill and mix windows expire exactly and never block base-price meals', () => {
    for (const early of [true, false]) {
        for (const [id, slot, action] of [[6,0,'lift'], [11,0,'flip'], [11,1,'combine']]) {
            const { game, walk, press } = player(id);
            const { dish } = game.stoves[slot];
            walk(dish.x);
            press('cook');
            const end = Math.round((dish.seconds * (action === 'flip' ? .45 : 1) + dish.window) / STEP);
            game.step((end - Number(early)) * STEP);
            if (action === 'flip') {
                if (early) press('flip');
                else assert.equal(game.action(), 'wait');
                game.step(3);
            } else press(action);
            if (action !== 'lift') {
                game.step(2);
                press('take');
            }
            assert.equal(game.holding, dish.id);
            assert.equal(game.perfect, early);
            walk(250);
            press('serve');
            assert.equal(game.revenue, dish.price + (early ? dish.bonus : 0));
        }
    }
});

test('one batch produces two separately priced beef soup orders', () => {
    const { game, walk, press } = player(17);
    press('cook');
    game.step(3.9);
    assert.equal(game.stoves[1].portions, 2);
    for (let i = 0; i < 2; i++) {
        walk(480);
        press('take');
        walk(i ? 710 : 245);
        press('serve');
    }
    assert.equal(game.served, 2);
    assert.equal(game.stoves[1].state, 'empty');
    assert.equal(game.events.filter(e => e.type === 'cook').length, 1);
    assert.equal(game.revenue, 180);
});

test('wind reverses, swells end, warnings and active forces freeze on pause', () => {
    const wind = player(14).game;
    wind.step(13);
    assert.equal(wind.force, -2);
    assert.equal(wind.warning.side, 1);
    wind.pause();
    wind.step(10);
    assert.equal(wind.force, -2);
    wind.resume();
    wind.step(4);
    assert.equal(wind.force, 2);
    wind.step(7);
    assert.equal(wind.force, 0);
    const swell = player(16).game;
    swell.step(10);
    assert.equal(swell.warning.type, 'swell');
    assert.equal(swell.events.at(-1).type, 'warning');
    swell.step(5);
    assert.equal(swell.force, 3);
    assert.equal(swell.leak, 1);
    swell.step(3);
    assert.equal(swell.force, 0);
    assert.equal(waterPercent(swell.water), 25);
    swell.start();
    assert.equal(swell.current, null);
    assert.equal(swell.warning, null);
    assert.equal(swell.water, 0);
});

test('tourists add weight together, ordering and patience start independently', () => {
    const { game } = player(21);
    assert.equal(game.balance, -2);
    game.step(4);
    assert.equal(game.balance, 1);
    const group = game.customers.slice(2);
    assert.deepEqual(group.map(c => c.pending), [false, true, true]);
    assert.equal(game.canCook(game.stoves[2]), false);
    game.step(4);
    assert.deepEqual(group.map(c => c.wait), [4,2,0]);
    assert.equal(game.canCook(game.stoves[2]), true);
    assert.equal(game.events.filter(e => e.type === 'order').length, 2);
});

test('night 27 fireworks move the indicated guests, their orders, weight and lateness together', () => {
    for (const signature of ['sausage','soup']) {
        const { game, walk, press } = player(27, signature);
        game.step(6);
        assert.equal(game.customers[4].dish, signature);
        const first = game.spectators(game.warning);
        assert.deepEqual(first.map(c => c.id), [0,1]);
        assert.equal(game.balance, -2);
        game.step(4);
        assert.equal(game.balance, 2);
        assert.ok(first.every(c => c.side === 1 && c.crossed === 10));
        game.step(28 - STEP);
        const crowd = [...game.customers];
        const moving = game.spectators(game.warning);
        const previous = game.balance;
        assert.ok(moving.every(c => c.late));
        const before = moving.map(c => [c.id, c.since, c.ordered, c.dish]);
        game.step(STEP);
        assert.deepEqual(game.customers, crowd);
        assert.ok(crowd.every((c,i) => c === game.customers[i]));
        assert.deepEqual(moving.map(c => [c.id, c.since, c.ordered, c.dish]), before);
        assert.ok(moving.every(c => c.side === -1 && c.late && c.wait === 38));
        assert.equal(game.balance, previous - 4);
        assert.equal(game.leak, -1);
        press('cook');
        game.step(3);
        press('take');
        walk(250);
        press('serve');
        assert.equal(game.events.at(-1).guest, 1);
        assert.equal(game.events.at(-1).late, true);
        assert.equal(game.events.at(-1).bonus, 0);
        assert.equal(game.events.filter(e => e.type === 'late' && e.guest === 1).length, 1);
    }
});
