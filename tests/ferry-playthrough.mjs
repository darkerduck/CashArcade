// Record 120 Hz key holds and interaction presses. No direct simulation edits.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { Game, STEP, SPEED, stations } = require('../ferry/engine.js');
const { prepare } = require('../ferry/levels.js');

export function record(id, special, threshold = .28, bias = 0) {
    const game = new Game(prepare(id, special));
    const keys = [];
    game.start();
    function step(ticks, dir = 0, pump = false) {
        ticks = Math.min(ticks, Math.round((game.duration - game.time) / STEP));
        if (ticks <= 0 || game.state !== 'playing') return;
        keys.push((dir ? dir < 0 ? 'L' : 'R' : pump ? 'P' : 'W') + ticks);
        game.step(ticks * STEP, { dir, pump });
    }
    function move(x) {
        step(Math.round(Math.abs(x - game.x) / (SPEED * STEP)), Math.sign(x - game.x));
    }
    function act() {
        if (game.state !== 'playing') return;
        keys.push(game.action());
        if (!game.act()) throw Error('Invalid action on night ' + id + ' at ' + game.time + ' ' + keys.slice(-10));
        step(12);
    }
    const crowd = () => game.customers.reduce((n, c) => n + c.side, game.force);
    const imbalance = () => crowd() + 2 * Math.sign(game.bucketX - stations.bucketCenter);
    function balance() {
        if (Math.abs(imbalance()) < 3) return;
        const target = Math.abs(crowd()) < 3 ? stations.bucketCenter :
            crowd() > 0 ? stations.bucketLeft : stations.bucketRight;
        if (game.bucketX === target) return;
        move(game.bucketX);
        act();
        move(target);
        act();
    }
    function drain() {
        move(stations.pump);
        step(Math.ceil(game.water * 600) + 18, 0, true);
    }
    function serve(guest) {
        const stove = game.stoves.find(s => s.dish.id === guest.dish);
        const { method, x, seconds } = stove.dish;
        move(x);
        if (stove.state === 'empty') {
            act();
            if (method === 'ice') {
                move(game.bucketX);
                act();
                move(x);
                act();
            }
            if (method === 'grill') {
                step(Math.round(seconds * .55 / STEP));
                act();
            } else if (game.water >= threshold && !game.leak) {
                drain();
                move(x);
            }
            step(Math.round(seconds / STEP) - stove.ticks + 18);
            if (method === 'mix') act();
        }
        act();
        move(guest.side < 0 ? 254 : 706);
        if (game.action() !== 'serve') move(guest.side < 0 ? 254 : 706);
        act();
    }
    while (game.state === 'playing') {
        balance();
        if (game.water >= threshold && !game.leak && (game.time > 78 || game.water > .55)) drain();
        if (game.time >= 85 && game.revenue >= game.level.extra && Math.abs(imbalance()) < 3) {
            drain();
            step(30);
            continue;
        }
        const orders = game.customers.filter(c => !c.pending);
        const side = Math.sign(imbalance() || crowd() || bias);
        const order = orders.find(c => c.side === side) || orders[0];
        if (order) serve(order);
        else step(30);
    }
    return { game, keys };
}

export function threeStars(id, special) {
    // Try different drain thresholds and sides to break ties, never edit the game.
    const attempts = [[.28, 0], [.14, 1], [.39, -1], [.24, 1], [.06, -1], [.48, 0]];
    for (const [water, side] of attempts) {
        const run = record(id, special, water, side);
        const { game } = run;
        if (game.state === 'won' && game.revenue >= game.level.extra && game.water < game.level.dry / 100) return run;
    }
    throw Error('No three-star route for night ' + id + ' with ' + special?.id);
}
