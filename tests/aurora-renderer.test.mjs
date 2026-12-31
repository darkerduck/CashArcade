import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import '../aurora/levels.js';
import '../aurora/engine.js';
import '../arcade-fx.js';
import { Box3, MeshBasicMaterial, Scene, Texture } from '../vendor/three-r186/build/three.module.js';
import { course, createCourse, disposeGroup } from '../aurora/course.js';
import { createVehicle } from '../aurora/vehicles.js';
import { createRace, visibleTraffic } from '../aurora/race.js';

function fakeCanvas(calls) {
    const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (...args) => {
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), String(k));
        calls.push(k); if (String(k).startsWith('create')) return { addColorStop() {} };
    }, set: (t, k, v) => { t[k] = v; return true; } });
    return { width: 720, height: 450, getContext: () => ctx };
}
function load() {
    globalThis.devicePixelRatio = 2;
    const calls = [], scope = vm.createContext({ ...globalThis, AuroraRoutes: globalThis.AuroraRoutes, CashArcadeFX: globalThis.CashArcadeFX,
        document: { createElement: () => fakeCanvas([]) } });
    vm.runInContext(readFileSync(new URL('../aurora/renderer.js', import.meta.url), 'utf8'), scope);
    const canvas = fakeCanvas(calls);
    return { calls, canvas, renderer: new scope.AuroraRenderer.Renderer(canvas) };
}

test('crashes freeze and shake, passes and boosts pop feedback, and frames stay finite and balanced at HiDPI', () => {
    const { renderer, calls, canvas } = load(), game = new globalThis.AuroraSprint.Game(1);
    game.speed = 66; game.boosting = true;
    renderer.event({ type: 'hit' }, game); assert.equal(renderer.timeScale(), 0); assert.ok(renderer.busy);
    renderer.event({ type: 'pass', close: true }, game); renderer.event({ type: 'cell' }, game); renderer.event({ type: 'boost' }, game);
    assert.ok(renderer.fx.stats().popups >= 3); assert.equal(renderer.kick, 1);
    for (const theme of ['dark', 'light']) renderer.draw(game, { theme });
    assert.equal(canvas.width, 1440); assert.equal(canvas.height, 900);
    assert.ok(calls.includes('scale'), 'nitro pushes the camera');
    assert.equal(calls.filter(k => k === 'save').length, calls.filter(k => k === 'restore').length);
    for (let i = 0; i < 80; i++) renderer.fx.update(1 / 20);
    renderer.kick = 0; assert.equal(renderer.busy, false); assert.equal(renderer.timeScale(), 1);
});

test('all nine 3D roads use simulation metres and preserve lane spacing through turns', () => {
    for (const level of AuroraRoutes.levels) {
        const at = course(level);
        for (let z = -10; z <= level.length + 270; z += 5) {
            const a = at(z), b = at(z + 5), right = at(z, 4.2);
            const dx = b.x - a.x, dz = b.z - a.z;
            assert.ok(Math.abs(Math.hypot(dx, dz) - 5) < 1e-7);
            assert.ok(Math.abs(Math.hypot(right.x - a.x, right.z - a.z) - 4.2) < 1e-7);
            assert.ok(Math.abs(dx * Math.cos(a.angle) + dz * Math.sin(a.angle)) < .07);
            assert.ok(Math.abs(b.angle - a.angle) < .012);
        }
    }
});

test('3D scenery streams five districts, excludes asphalt from reflection and releases old tracks', t => {
    const original = globalThis.document;
    globalThis.document = { createElement: () => fakeCanvas([]) };
    t.after(() => { if (original) globalThis.document = original; else delete globalThis.document; });
    const world = new Scene(), floor = new MeshBasicMaterial();
    for (const level of AuroraRoutes.levels) {
        const track = createCourse(world, level, AuroraRoutes, floor);
        const [scenery, asphalt] = world.children;
        assert.equal(asphalt.layers.isEnabled(0), false);
        assert.equal(asphalt.layers.isEnabled(1), true);
        for (const s of [0, ...level.tunnels.flat(), level.length, 0]) {
            track.update(s);
            assert.equal(scenery.children.length, 5);
            assert.ok(scenery.children.filter(chunk => chunk.visible).length <= 4);
            for (const chunk of scenery.children) {
                assert.ok(chunk.children.length > 0);
                for (const mesh of chunk.children) {
                    assert.ok(mesh.isInstancedMesh && mesh.count > 0);
                    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
                }
            }
        }
        track.dispose();
        assert.equal(world.children.length, 0);
    }
    floor.dispose();
});

test('model dimensions agree with the road and signals remain legible in reduced motion', () => {
    const maps = { plate: new Texture(), halo: new Texture() };
    for (const type of ['player', 'car', 'truck', 'barrier', 'cell']) {
        const v = createVehicle(type, 2, null, maps);
        v.update({ z: 6, signal: -1, boosting: true }, .4, true);
        const bounds = new Box3().setFromObject(v.root.children[0], true);
        assert.ok(bounds.min.y >= 0 && bounds.max.y < 4);
        assert.ok(bounds.max.x < 1.4 && bounds.min.x > -1.4);
        const body = AuroraSprint.bodies[type];
        if (type === 'car' || type === 'truck') {
            assert.ok(Math.abs(bounds.max.z - body.length) < .08);
            const indicators = v.root.children.filter(child => child.name === 'indicator');
            assert.equal(indicators.length, 2);
            assert.deepEqual(indicators.map(light => light.visible), [true, false]);
            v.update({ z: 9, signal: 1 }, .4, true);
            assert.deepEqual(indicators.map(light => light.visible), [false, true]);
        }
        disposeGroup(v.root);
    }
});

test('the chase camera hides overlapping wrecks without hiding the next hazard', () => {
    const game = { distance: 120, x: -1 };
    const truck = { type: 'truck', x: -1, z: 118 };
    assert.ok(visibleTraffic(truck, game));
    assert.ok(!visibleTraffic({ ...truck, collided: true }, game));
    assert.ok(visibleTraffic({ ...truck, collided: true, z: 127 }, game));
    assert.ok(visibleTraffic({ ...truck, x: 2, passed: true }, game));
    assert.ok(!visibleTraffic({ type: 'cell', x: -1, z: 121, collected: true }, game));
    assert.ok(!visibleTraffic({ type: 'barrier', x: -1, z: 122, collided: true }, game));
    assert.ok(!visibleTraffic({ ...truck, z: 93 }, game));
});

test('loss of WebGL switches back to Canvas without resetting the active race', () => {
    assert.equal(createRace({ getContext: () => null }), null);
    const { calls, renderer } = load(), game = new AuroraSprint.Game(2);
    game.start(); game.update(.04, { steer: -1 });
    const before = JSON.stringify(game);
    let disposed = false;
    renderer.race = { draw() {}, dispose() { disposed = true; } };
    renderer.surface = { hidden: false };
    renderer.draw(game);
    assert.ok(calls.includes('clearRect') && !calls.includes('drawImage'));
    renderer.fallback();
    assert.ok(renderer.surface.hidden && disposed);
    renderer.draw(game);
    assert.ok(calls.includes('drawImage'));
    assert.equal(JSON.stringify(game), before);
});
