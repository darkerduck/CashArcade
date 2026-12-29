import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { Game, stations, STEP } = createRequire(import.meta.url)('../ferry/engine.js');

function open() {
    const g = new Game();
    g.start();
    return g;
}

// All playthroughs use the same timed inputs as the player, with no state editing.
function walk(g, seconds) {
    g.step(Math.abs(seconds), { dir: Math.sign(seconds) });
}
function interact(g, expected) {
    assert.equal(g.action(), expected, 'expected ' + expected + ' at x=' + g.x + ', time=' + g.time);
    assert.ok(g.act());
}
function rightOrder(withBucket) {
    const g = open();
    interact(g, 'cook');
    if (withBucket) {
        walk(g, -.55);
        interact(g, 'pickup');
        walk(g, 1.5);
        interact(g, 'drop');
        walk(g, -.95);
    } else g.step(3);
    interact(g, 'take');
    walk(g, 1);
    interact(g, 'serve');
    return g;
}

test('a ready stall does not secretly progress, and neither actions nor waiting start a shift', () => {
    const g = new Game();
    assert.equal(g.act(), false);
    g.step(99, {dir: 1, pump: true});
    assert.equal(g.state, 'ready');
    assert.equal(g.time, 0);
    assert.equal(g.x, stations.pot);
    assert.deepEqual(g.customers.map(c => c.side), [-1,-1,-1,1]);
    assert.equal(g.balance, -2);
});

test('one soup per batch, no remote serving, no charge for a repeated interaction', () => {
    const g = open();
    interact(g, 'cook');
    assert.equal(g.action(), 'wait');
    assert.equal(g.act(), false);
    walk(g, .6);
    assert.equal(g.act(), false);
    g.step(2.2);
    assert.equal(g.stoves[0].state, 'ready');
    assert.equal(g.stoves[0].progress, 1);
    assert.equal(g.act(), false);
    walk(g, -.6);
    interact(g, 'take');
    assert.equal(g.act(), false);
    walk(g, 1);
    interact(g, 'serve');
    assert.equal(g.served, 1);
    assert.equal(g.revenue, 50);
    assert.equal(g.act(), false);
    walk(g, -1);
    interact(g, 'cook');
    g.step(3);
    interact(g, 'take');
    walk(g, 1);
    assert.equal(g.act(), false);
    assert.equal(g.holding, 'soup');
    assert.equal(g.revenue, 50);
});

test('the right guest leaves, and walking back floods the left side unless the bucket was moved', () => {
    for (const moved of [false,true]) {
        const g = rightOrder(moved);
        assert.deepEqual(g.customers.map(c => c.side), [-1,-1,-1]);
        assert.equal(g.balance, moved ? 0 : -2);
        assert.equal(g.leak, 0);
        walk(g, -1);
        assert.equal(g.bucketX, moved ? stations.bucketRight : stations.bucketCenter);
        assert.equal(g.balance, moved ? -1 : -3);
        assert.equal(g.leak, moved ? 0 : -1);
        assert.equal(g.water > 0, !moved);
        assert.equal(g.events.filter(e => e.type === 'serve' && e.side === 1).length, 1);
    }
});

test('a balanced boat keeps its water, and the pump stops on release or walking away', () => {
    const g = rightOrder(false);
    walk(g, -1);
    g.step(2);
    walk(g, 1);
    assert.equal(g.leak, 0);
    const before = g.water;
    assert.ok(before > .2);
    g.step(.4, { pump: true });
    assert.equal(g.water, before);
    // Balance with a second delivery on the busy side.
    walk(g, -1);
    interact(g, 'cook');
    g.step(2.8);
    interact(g, 'take');
    walk(g, -1);
    interact(g, 'serve');
    walk(g, 1.55);
    assert.ok(g.canPump());
    assert.equal(g.leak, 0);
    const full = g.water;
    g.step(.4, {pump: true});
    const after = g.water;
    assert.ok(after < full && after > 0 && g.pumping);
    g.step(.4);
    assert.equal(g.water, after);
    assert.ok(!g.pumping);
    g.step(.5, {dir: -1, pump: true});
    assert.ok(!g.pumping);
    const outOfReach = g.water;
    g.step(.3, {pump: true});
    assert.equal(g.water, outOfReach);
    walk(g, .5);
    g.step(4, {pump: true});
    assert.equal(g.water, 0);
    assert.ok(!g.pumping);
});

test('pumping while heavily tilted slows flooding but cannot substitute for balancing', () => {
    const g = rightOrder(false);
    walk(g, -.45);
    assert.ok(g.canPump());
    const initial = g.water;
    g.step(1, {pump: true});
    const slow = g.water - initial;
    const mid = g.water;
    g.step(1);
    assert.ok(slow > 0 && g.water - mid > slow);
});

test('bucket follows the chef, has dedicated drop zones, and occupies both hands', () => {
    const g = open();
    walk(g, -.55);
    interact(g, 'pickup');
    walk(g, .55);
    assert.equal(g.action(), '');
    assert.equal(g.act(), false);
    assert.equal(g.dropX(), 0);
    assert.equal(g.bucketX, g.x);
    walk(g, -1);
    assert.equal(g.balance, -5);
    interact(g, 'drop');
    assert.equal(g.bucketX, stations.bucketLeft);
    assert.equal(g.balance, -5);
    interact(g, 'pickup');
    walk(g, .45);
    interact(g, 'drop');
    assert.equal(g.bucketX, stations.bucketCenter);
    assert.equal(g.balance, -2);
});

test('pause freezes position, cooking, customers and time and does not buffer actions', () => {
    const g = open();
    interact(g, 'cook');
    walk(g, -.55);
    g.pause();
    const before = JSON.stringify(g);
    g.step(90, {dir: 1, pump: true});
    assert.equal(g.act(), false);
    assert.equal(JSON.stringify(g), before);
    g.resume();
    g.step(1);
    assert.equal(g.time, 1.55);
    assert.ok(!g.walking && !g.pumping);
    assert.equal(g.action(), 'pickup');
});

test('flood and revenue shortfall have distinct endings and replay clears the old shift', () => {
    for (const [g, reason] of [[rightOrder(false), 'flood'], [open(), 'quota']]) {
        if (reason === 'flood') walk(g, -1);
        g.step(100);
        assert.equal(g.reason, reason);
        assert.equal(g.state, 'lost');
        assert.equal(g.water === 1, reason === 'flood');
        assert.equal(g.time === g.duration, reason === 'quota');
        g.step(100);
        assert.equal(g.act(), false);
        assert.equal(g.events.filter(e => e.type === 'lost').length, 1);
        g.start();
        assert.deepEqual(g, open());
    }
});

function eightBowls(fps) {
    const g = open();
    function play(seconds, dir = 0) {
        for (let i = 0; i < seconds * fps; i++) g.step(1 / fps, {dir});
    }
    for (const side of [-1,-1,1,-1,1,-1,1,-1]) {
        interact(g, 'cook');
        play(3);
        interact(g, 'take');
        play(1, side);
        interact(g, 'serve');
        play(1, -side);
    }
    assert.equal(g.target, 400);
    assert.equal(g.revenue, 8 * 50 + 7 * 10);
    assert.equal(g.bestCombo, 8);
    assert.equal(g.state, 'playing');
    return g;
}
test('eight deliveries do not end the shift early, and the same inputs win at 30/60/144 fps', () => {
    const snapshots = [30,60,144].map(fps => {
        const g = eightBowls(fps);
        g.step(g.duration - g.time - STEP);
        assert.equal(g.state, 'playing');
        g.step(STEP);
        assert.equal(g.state, 'won');
        assert.equal(g.time, 90);
        assert.equal(g.served, 8);
        assert.ok(g.water > 0 && g.water < 1);
        return [g.revenue, g.time, g.water, g.tilt, g.events, g.customers];
    });
    assert.deepEqual(snapshots[0], snapshots[1]);
    assert.deepEqual(snapshots[1], snapshots[2]);
});

test('flooding before closing overrides already achieved revenue', () => {
    const g = eightBowls(60);
    walk(g, -.55);
    interact(g, 'pickup');
    walk(g, 1.6);
    interact(g, 'drop');
    g.step(60);
    assert.equal(g.reason, 'flood');
    assert.equal(g.state, 'lost');
    assert.ok(g.time < g.duration);
});

test('guests arrive on schedule, queue at most four per side and wait until served', () => {
    const g = open();
    g.step(12 - STEP);
    assert.equal(g.customers.length, 4);
    g.step(STEP);
    assert.deepEqual(g.customers.map(c => c.side), [-1, -1, -1, 1, 1]);
    g.step(36);
    assert.equal(g.customers.length, 8);
    assert.equal(g.customers.filter(c => c.side === -1).length, 4);
    assert.equal(g.customers[0].id, 0);
    assert.ok(g.customers[0].wait > 47);
    interact(g, 'cook');
    g.step(2.8);
    interact(g, 'take');
    walk(g, -1);
    interact(g, 'serve');
    assert.equal(g.customers[0].id, 1);
    assert.equal(g.events.find(e => e.type === 'serve').guest, 0);
});

test('can cook for upcoming guests, then close the kitchen after the last order', () => {
    const g = open();
    for (let i = 0; i < 17; i++) {
        if (!g.customers.length) {
            assert.equal(g.hasMoreGuests(), true);
            assert.equal(g.action(), 'cook');
            g.step(6 - g.time % 6);
        }
        const side = g.customers[0].side;
        interact(g, 'cook');
        g.step(2.8);
        interact(g, 'take');
        walk(g, .9 * side);
        interact(g, 'serve');
        walk(g, -.9 * side);
    }
    assert.equal(g.state, 'playing');
    assert.equal(g.revenue, 17 * 50 + 16 * 10);
    assert.equal(g.hasMoreGuests(), false);
    assert.equal(g.act(), false);
    g.step(2);
    assert.equal(g.state, 'won');
});
