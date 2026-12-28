import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { LEVELS } = require('../afterglow/levels.js');
const {
    Game, STEP, R, SIGN_H, FOOT, GRAVITY, BOUNCE, BONK_VY, GLOW,
    RING_MIN, RING_MAX, HOLD_THRESHOLD, PULSE_COOLDOWN, MAX_CHARGE, LATE_CATCH, MAX_HP, INVULN,
    DAWN_START, DAWN_DELAY, DAWN_SPEED, DAWN_MAX_LAG,
    DANGER_BOUNCE_UP, DANGER_BOUNCE_DOWN,
} = require('../afterglow/engine.js');

function customLevel(signs, goal = 3000) {
    return {
        id: 'test-level',
        name: 'Test',
        zone: 'TEST',
        goal,
        signs: signs.map((s, id) => ({ id, glyph: 'circle', ...s })),
    };
}

test('no-input run loses to dawn and never completes; Space-only without steering never clears or crashes', () => {
    const idle = new Game(LEVELS[0]);
    idle.start();
    for (let i = 0; i < 4000 && idle.state === 'running'; i++) idle.update(STEP);
    assert.equal(idle.state, 'lost');
    assert.equal(idle.reason, 'dawn');

    const spaceOnly = new Game(LEVELS[0]);
    spaceOnly.start();
    for (let i = 0; i < 6000 && spaceOnly.state === 'running'; i++) {
        if (i % 40 === 0) spaceOnly.press();
        if (i % 40 === 6) spaceOnly.release();
        spaceOnly.update(STEP);
    }
    assert.notEqual(spaceOnly.state, 'cleared');
    assert.ok(Number.isFinite(spaceOnly.player.x) && Number.isFinite(spaceOnly.player.y));
});

test('tap pulse only lights signs whose bottom <= spark center; overhead sign stays dark', () => {
    const level = customLevel([
        { kind: 'plain', x: 140, w: 140, y: 180 }, // bottom = 156 (below spark y=200)
        { kind: 'plain', x: 140, w: 140, y: 260 }, // bottom = 236 (above spark y=200, distance 36 <= 76)
    ]);
    const g = new Game(level);
    g.start();
    g.player.x = 210;
    g.player.y = 200;
    g.player.vy = 0;

    assert.equal(g.press(), true);
    g.update(0.05);
    g.release();
    g.update(0.10);

    assert.ok(g.signs[0].glow > 0, 'lower sign must be lit by tap');
    assert.equal(g.signs[0].everLit, true);
    assert.equal(g.signs[1].glow, 0, 'overhead sign must NOT be lit by tap');
    assert.equal(g.signs[1].everLit, false);
    assert.equal(g.ring, null, 'tap ring ends after reaching RING_MIN');
});

test('long-press past 0.16s opens omnidirectional ring up to RING_MAX and lights overhead signs', () => {
    const level = customLevel([
        { kind: 'plain', x: 140, w: 140, y: 350 }, // bottom = 326, dist from y=200 is 126 (between 76 and 170)
    ]);
    const g = new Game(level);
    g.start();
    g.player.x = 210;
    g.player.y = 200;
    g.player.vy = 20;

    g.press();
    // Before hold threshold: stays dark
    g.update(HOLD_THRESHOLD - 0.02);
    assert.equal(g.ring.full, false);
    assert.equal(g.signs[0].glow, 0);

    // Continue holding until ring expands beyond 126 toward RING_MAX
    g.update(0.25);
    assert.ok(g.ring && g.ring.full === true);
    assert.ok(g.ring.r <= RING_MAX + 1e-6);
    assert.ok(g.signs[0].glow > 0, 'overhead sign within RING_MAX must light on long-press');
    assert.equal(g.signs[0].everLit, true);

    // Same ring only lights each sign once
    const lightEvents = g.drain().filter(e => e.type === 'light');
    assert.equal(lightEvents.length, 1);
    g.update(0.1);
    assert.equal(g.drain().filter(e => e.type === 'light').length, 0);
});

test('landing on ground or a lit sign immediately terminates an active held ring and enters cooldown', () => {
    const level = customLevel([{ kind: 'plain', x: 140, w: 140, y: 120 }]);
    const g = new Game(level);
    g.start();
    g.signs[0].glow = GLOW;
    g.player.x = 210;
    g.player.y = 136; // 6px above landing height 130
    g.player.vy = -300;

    g.press();
    assert.ok(g.ring !== null);
    // Keep holding (never call release) while falling onto sign
    g.update(0.05);

    assert.equal(g.ring, null, 'landing must immediately cancel ring even while holding');
    assert.ok(g.cooldown > 0 && g.cooldown <= PULSE_COOLDOWN + 1e-6);
    assert.equal(g.press(), false, 'cannot emit new ring during cooldown');
    // C2: buffered press during cooldown fires a new ring once cooldown ends
    g.update(PULSE_COOLDOWN + 0.05);
    assert.ok(g.ring !== null, 'buffered press during cooldown fires after cooldown ends');
    assert.equal(g.charge, MAX_CHARGE - 1);
});

test('lit plain sign blocks ascent (bump) and catches descent (land); dark plain sign is passable; overlap never traps', () => {
    const level = customLevel([{ kind: 'plain', x: 150, w: 120, y: 140 }]);

    // Dark sign: passable rising and falling
    const darkRise = new Game(level);
    darkRise.start();
    darkRise.player.x = 210; darkRise.player.y = 100; darkRise.player.vy = 400;
    darkRise.update(0.2);
    assert.ok(darkRise.player.y > 140, 'should rise straight through dark sign');
    assert.equal(darkRise.drain().filter(e => e.type === 'bump').length, 0);

    const darkFall = new Game(level);
    darkFall.start();
    darkFall.player.x = 210; darkFall.player.y = 160; darkFall.player.vy = -300;
    darkFall.update(0.2);
    assert.ok(darkFall.player.y < 110, 'should fall straight through dark sign');
    assert.equal(darkFall.drain().filter(e => e.type === 'land' && e.signId === 0).length, 0);

    // Lit sign: blocks rising (bump -> vy = -80)
    const litRise = new Game(level);
    litRise.start();
    litRise.signs[0].glow = GLOW;
    litRise.player.x = 210; litRise.player.y = 104; litRise.player.vy = 400; // bottom=116, y+R=114 <= 116
    litRise.drain();
    litRise.update(STEP * 3);
    const bumps = litRise.drain().filter(e => e.type === 'bump');
    assert.equal(bumps.length, 1);
    assert.equal(bumps[0].signId, 0);
    assert.ok(litRise.player.vy <= BONK_VY, 'vertical velocity must reverse to BONK_VY');
    assert.ok(litRise.player.y + R <= 140 - SIGN_H + 0.01);

    // Lit sign: catches descent (land -> vy = BOUNCE), including within FOOT=6 horizontal tolerance
    const litFall = new Game(level);
    litFall.start();
    litFall.signs[0].glow = GLOW;
    litFall.player.x = 150 - FOOT; litFall.player.y = 152; litFall.player.vy = -250; // y-R=142 >= 140
    litFall.drain();
    litFall.update(STEP * 3);
    const lands = litFall.drain().filter(e => e.type === 'land' && e.signId === 0);
    assert.equal(lands.length, 1);
    assert.ok(litFall.player.vy > 550, 'should bounce upward near BOUNCE');

    // Lighting while overlapping spark must not eject or trap spark
    const overlap = new Game(level);
    overlap.start();
    overlap.player.x = 210; overlap.player.y = 128; overlap.player.vy = 320; // inside [116..140]
    overlap.signs[0].glow = GLOW;
    overlap.drain();
    overlap.update(0.12);
    assert.ok(overlap.player.y > 140, 'overlapping spark must continue rising freely');
    assert.equal(overlap.drain().filter(e => e.type === 'bump' || e.type === 'land').length, 0);
});

test('danger (red) sign is never solid, harmless when dark, and damages/knocks back when lit until shock loss', () => {
    const level = customLevel([{ kind: 'danger', x: 150, w: 120, y: 200 }]);

    // Dark danger sign is harmless & passable
    const dark = new Game(level);
    dark.start();
    dark.player.x = 210; dark.player.y = 215; dark.player.vy = -240;
    dark.update(0.2);
    assert.equal(dark.player.hp, MAX_HP);
    assert.ok(dark.player.y < 176);

    // Lit danger sign hit from above -> -1 hp, 1s invuln, vy = BOUNCE * 0.8
    const above = new Game(level);
    above.start();
    above.signs[0].glow = GLOW;
    above.player.x = 210; above.player.y = 204; above.player.vy = -100;
    above.drain();
    above.update(STEP);
    assert.equal(above.player.hp, MAX_HP - 1);
    assert.ok(above.player.invuln > INVULN - 0.05);
    assert.ok(Math.abs(above.player.vy - DANGER_BOUNCE_UP) < 1);
    assert.equal(above.drain().filter(e => e.type === 'hurt').length, 1);

    // Invulnerability protects from immediate repeat damage
    above.player.y = 190; above.player.vy = 0;
    above.update(STEP * 5);
    assert.equal(above.player.hp, MAX_HP - 1);

    // Lit danger sign hit from below -> vy = -160; 3rd hit triggers lost/shock
    const below = new Game(level);
    below.start();
    below.signs[0].glow = GLOW;
    below.player.hp = 2;
    below.player.x = 210; below.player.y = 172; below.player.vy = 180; // below midY=188
    below.update(STEP);
    assert.equal(below.player.hp, 1);
    assert.ok(Math.abs(below.player.vy - DANGER_BOUNCE_DOWN) < 1);

    below.player.invuln = 0;
    below.signs[0].glow = GLOW;
    below.player.x = 210; below.player.y = 190; below.player.vy = 0;
    below.update(STEP);
    assert.equal(below.state, 'lost');
    assert.equal(below.reason, 'shock');
    assert.equal(below.drain().some(e => e.type === 'lost' && e.reason === 'shock'), true);
});

test('dawn stays at -160 for 4s, rises at 30/s, clamps within 620 of peakY, and loses on contact', () => {
    const level = customLevel([], 3000);
    const g = new Game(level);
    g.start();
    assert.equal(g.dawn, DAWN_START);

    for (let i = 0; i < Math.round((DAWN_DELAY - 0.1) * 120); i++) g.update(STEP);
    assert.equal(g.dawn, DAWN_START);

    for (let i = 0; i < Math.round(1.1 * 120); i++) g.update(STEP); // 1.0s past DAWN_DELAY
    assert.ok(Math.abs(g.dawn - (DAWN_START + DAWN_SPEED * 1.0)) < 0.5);

    // Climbing high pulls dawn up to peakY - DAWN_MAX_LAG
    g.player.y = 1500;
    g.player.vy = 0;
    g.update(STEP);
    assert.ok(g.dawn >= 1500 - DAWN_MAX_LAG - 1);

    // Falling into dawn triggers lost with reason === 'dawn'
    g.player.y = g.dawn + R + 1;
    g.player.vy = -200;
    g.update(STEP * 3);
    assert.equal(g.state, 'lost');
    assert.equal(g.reason, 'dawn');
});

test('fixed-step accumulator produces identical results at 30, 60, and 144 fps and ignores invalid dt', () => {
    function runAt(fps) {
        const g = new Game(LEVELS[0]);
        g.start();
        for (const bad of [NaN, Infinity, -Infinity, 0, -0.5]) g.update(bad);
        assert.equal(g.time, 0);

        const dt = 1 / fps;
        const framesPerSec = fps;
        // Run 2.5 seconds with identical timed steering and pulse inputs
        for (let f = 0; f < Math.round(framesPerSec * 2.5); f++) {
            const t = f * dt;
            if (Math.abs(t - 0.25) < dt / 2) g.setSteer(-1);
            if (Math.abs(t - 0.50) < dt / 2) { g.setSteer(0); g.press(); }
            if (Math.abs(t - 0.55) < dt / 2) g.release();
            if (Math.abs(t - 1.25) < dt / 2) g.setSteer(1);
            g.update(dt);
        }
        return {
            x: g.player.x, y: g.player.y, vx: g.player.vx, vy: g.player.vy,
            time: g.time, dawn: g.dawn, peakY: g.peakY, state: g.state,
            glows: g.signs.map(s => s.glow),
        };
    }

    const r30 = runAt(30);
    const r60 = runAt(60);
    const r144 = runAt(144);
    assert.deepEqual(r30, r60);
    assert.deepEqual(r60, r144);
});

test('pause freezes state, resume continues cleanly, and restart resets all state', () => {
    const g = new Game(LEVELS[0]);
    assert.equal(g.pause(), false);
    g.start();
    g.setSteer(1);
    g.press();
    g.update(0.3);
    assert.equal(g.pause(), true);
    const snap = { p: { ...g.player }, t: g.time, dawn: g.dawn };
    g.update(5);
    assert.deepEqual(g.player, snap.p);
    assert.equal(g.time, snap.t);
    assert.equal(g.resume(), true);
    assert.equal(g.resume(), false);
    g.update(STEP);
    assert.ok(g.time > snap.t);

    g.restart();
    assert.equal(g.state, 'running');
    assert.equal(g.time, 0);
    assert.equal(g.player.hp, MAX_HP);
    assert.equal(g.dawn, DAWN_START);
    assert.equal(g.ring, null);
    assert.equal(g.signs.every(s => s.glow === 0 && !s.everLit), true);
});

test('charge system: 4th airborne press fails with empty event, long-press costs 1, landing refills to 3', () => {
    const level = customLevel([{ kind: 'plain', x: 140, w: 140, y: 120 }]);
    const g = new Game(level);
    g.start();
    assert.equal(g.charge, MAX_CHARGE);
    // Keep player high in midair while testing 3 pulses + 4th empty
    g.player.y = 400;
    g.player.vy = 200;

    // 1st pulse: tap
    assert.equal(g.press(), true);
    assert.equal(g.charge, 2);
    g.release();
    for (let i = 0; i < 30; i++) g.update(STEP); // ring finishes + cooldown clears

    // 2nd pulse: long-press (> 0.16s) still deducts only 1 charge
    assert.equal(g.press(), true);
    assert.equal(g.charge, 1);
    for (let i = 0; i < 30; i++) g.update(STEP); // 0.25s hold (> HOLD_THRESHOLD)
    assert.equal(g.ring.full, true);
    assert.equal(g.charge, 1);
    g.release();
    for (let i = 0; i < 15; i++) g.update(STEP); // ends + cooldown clears

    // 3rd pulse: tap uses last charge
    assert.equal(g.press(), true);
    assert.equal(g.charge, 0);
    g.release();
    for (let i = 0; i < 30; i++) g.update(STEP);

    // Airborne never auto-refills; 4th press fails and emits 'empty'
    assert.equal(g.charge, 0);
    g.drain();
    assert.equal(g.press(), false);
    assert.equal(g.ring, null);
    assert.equal(g.drain().filter(e => e.type === 'empty').length, 1);

    // Landing on a lit plain sign refills charge to MAX_CHARGE
    g.signs[0].glow = GLOW;
    g.player.x = 210;
    g.player.y = 132;
    g.player.vy = -250;
    g.update(STEP * 3);
    assert.equal(g.charge, MAX_CHARGE);
});

test('late-catch forgiveness: foot 15px below sign top catches on light; 17px passes through; rising never triggers', () => {
    const level = customLevel([{ kind: 'plain', x: 140, w: 140, y: 200 }]);
    assert.equal(LATE_CATCH, 16);

    // 15px below top (foot = 185, y = 195) while falling -> catches immediately on lighting
    const caught = new Game(level);
    caught.start();
    caught.player.x = 210;
    caught.player.y = 200 - 15 + R; // foot = 185 (sign.y - 15)
    caught.player.vy = -120;
    caught.charge = 1;
    caught.drain();
    assert.equal(caught.press(), true);
    caught.update(STEP);
    assert.equal(caught.player.y, 200 + R);
    assert.equal(caught.player.vy, BOUNCE);
    assert.equal(caught.ring, null);
    assert.equal(caught.charge, MAX_CHARGE);
    assert.equal(caught.drain().some(e => e.type === 'land' && e.signId === 0), true);

    // 17px below top (foot = 183, y = 193) while falling -> passes straight through
    const missed = new Game(level);
    missed.start();
    missed.player.x = 210;
    missed.player.y = 200 - 17 + R; // foot = 183 (sign.y - 17)
    missed.player.vy = -120;
    missed.drain();
    assert.equal(missed.press(), true);
    missed.update(STEP * 5);
    assert.ok(missed.player.y < 193, 'foot 17px below top must pass through');
    assert.equal(missed.drain().some(e => e.type === 'land'), false);

    // Rising (vy > 0) at foot = 185 -> does NOT trigger late-catch and does NOT eject/bonk
    const rising = new Game(level);
    rising.start();
    rising.player.x = 210;
    rising.player.y = 200 - 15 + R;
    rising.player.vy = 220;
    rising.drain();
    assert.equal(rising.press(), true);
    rising.update(STEP * 10);
    assert.ok(rising.player.vy > 0, 'rising overlap must stay upward');
    assert.ok(rising.player.y > 200, 'rising spark must pass smoothly above sign');
    assert.equal(rising.drain().some(e => e.type === 'land' || e.type === 'bump'), false);
});

test('progress tracks peakY monotonically and never decreases while falling', () => {
    const g = new Game(LEVELS[0]);
    g.start();
    let maxProg = g.progress;
    assert.equal(maxProg, 0);
    for (let i = 0; i < 200; i++) {
        g.update(STEP);
        assert.ok(g.progress >= maxProg, `progress dropped from ${maxProg} to ${g.progress} at step ${i}`);
        maxProg = g.progress;
    }
    assert.ok(maxProg > 0.05);
});
