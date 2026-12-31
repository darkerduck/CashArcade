import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Vector3 } from '../vendor/three-r186/build/three.module.js';
import { createTable, tableView } from '../reactor/table.js';
import { paintPlayfield } from '../reactor/playfield.js';

const api = createRequire(import.meta.url)('../reactor/engine.js');
const { W, H, WALLS, CORE, BUMPERS, BALL_R } = api;

test('the live Three.js camera and screen overlay agree during a nudge, with all hardware in view', () => {
    const { deck, camera, project, offset } = tableView(api);
    const g = new api.Game();
    const points = WALLS.flatMap(s => [[s.ax, s.ay, 18], [s.bx, s.by, 18]]);
    for (const f of g.flippers) for (const angle of [f.active, f.rest]) {
        const end = api.flipperEnd({ ...f, angle });
        points.push([end.x, end.y, 21]);
    }
    for (const b of [...BUMPERS, CORE]) points.push([b.x, b.y, 40]);
    points.push([g.staged.x, g.staged.y, BALL_R]);
    for (const [dx, dy] of [[0, 0], [-7, 8], [5, -6]]) {
        offset(dx, dy);
        for (const [x, y, z] of points) {
            const ndc = deck.localToWorld(new Vector3(x, -y, z)).project(camera);
            const p = project(x, y, z);
            assert.ok(Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1 && Math.abs(ndc.z) < 1);
            assert.ok(Math.abs((ndc.x + 1) * W / 2 - p.x - dx) < 1e-6);
            assert.ok(Math.abs((1 - ndc.y) * H / 2 - p.y - dy) < 1e-6);
        }
    }
    const widthAt = y => project(500, y).x - project(100, y).x;
    assert.ok(widthAt(800) > widthAt(100));
    assert.ok(project(CORE.x, CORE.y, 40).y < project(CORE.x, CORE.y).y);
    assert.ok(project(g.staged.x, g.staged.y).x / W > .86);
});

test('the cabinet texture uses finite coordinates and leaves the engine unchanged', () => {
    const game = new api.Game(), before = JSON.stringify(game);
    let paths = 0;
    const ctx = new Proxy({}, { get(obj, key) {
        if (key in obj) return obj[key];
        return (...args) => {
            for (const n of args) if (typeof n === 'number') assert.ok(Number.isFinite(n), key);
            if (key === 'stroke') paths++;
            if (key.startsWith('create')) return { addColorStop() {} };
        };
    } });
    paintPlayfield(ctx, api);
    assert.ok(paths > WALLS.length);
    assert.equal(JSON.stringify(game), before);
});

test('a browser denying WebGL2 can continue without creating the Three.js scene', () => {
    const canvas = { getContext(type) { assert.equal(type, 'webgl2'); return null; } };
    assert.equal(createTable(canvas, api, new api.Game().flippers), null);
});
