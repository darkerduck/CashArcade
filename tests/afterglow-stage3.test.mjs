import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { LEVELS, CHUNKS, CHUNK_H, W } = require('../afterglow/levels.js');
const { Game, STEP, R } = require('../afterglow/engine.js');
const { EndlessGame, ZONES, NIGHT_MAX, metres, zoneAt, dawnSpeedAt, dawnGapAt } = require('../afterglow/endless.js');
const Score = require('../afterglow/score.js');
const Skyline = require('../afterglow/skyline.js');
const Store = require('../afterglow/storage.js');
const json = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const RUN = json('./afterglow-endless-replay.json'), REPLAYS = json('./afterglow-replays.json');

function play(g, log, feed = game => game.step(STEP)) {
    const events = [], trail = []; let k = 0;
    g.start();
    for (let i = 0; i < 120 * 200 && g.state === 'running'; i++) {
        while (k < log.length && log[k][0] === i) { const [, type, value] = log[k++]; if (type === 's') g.setSteer(value); else if (type === 'p') g.press(); else g.release(); }
        feed(g);
        for (const e of g.drain()) { events.push(e); if (e.type === 'land') trail.push([e.x, e.y, e.perfect]); }
    }
    return { events, trail };
}
const tower = (seed, height) => { const g = new EndlessGame(seed); g.start(); g.peakY = height; g.player.y = height; g.player.vy = 0; g.dawn = height - 400; g.step(STEP); return g; };

test('endless: the same seed builds the same tower, another seed builds another, and reset rebuilds it exactly', () => {
    const a = tower(42, 9000), b = tower(42, 9000), c = tower(43, 9000);
    assert.deepEqual(a.segments, b.segments); assert.deepEqual(a.signs, b.signs); assert.notDeepEqual(a.segments, c.segments);
    const first = new EndlessGame(42).signs; a.reset(); assert.deepEqual(a.signs, first); assert.equal(a.zone, 0); assert.equal(a.night, 0);
    for (const seed of [0, -5, NaN, undefined, 1.7, 'x', 2 ** 33]) assert.ok(new EndlessGame(seed).signs.length > 0);
});

test('endless: forty towers of 1500 metres keep valid geometry, ids equal to indices and three segments of headroom', () => {
    for (let seed = 1; seed <= 40; seed++) {
        const g = tower(seed * 7919, 15000);
        assert.ok(g.segments.length * CHUNK_H >= 15000 + 2 * CHUNK_H, String(seed));
        g.signs.forEach((s, i) => {
            assert.equal(s.id, i); assert.ok(s.x >= 0 && s.x + s.w <= W && Number.isFinite(s.y), `${seed}#${i}`);
            if (i) assert.ok(s.y >= g.signs[i - 1].y);
            if (s.kind === 'arrow') assert.ok(['left', 'right', 'up'].includes(s.dir));
        });
        for (const m of g.moths) assert.ok(g.signs.some(s => m.x >= s.x && m.x <= s.x + s.w && Math.abs(m.y - s.y) <= 10));
        g.segments.forEach((name, i) => {
            const zone = ZONES[zoneAt(i * CHUNK_H)], plain = name.replace('-', '');
            assert.ok(CHUNKS[plain]); assert.ok(plain === zone.intro || zone.chunks.includes(plain));
            if (i * CHUNK_H === zone.from) assert.equal(name, zone.intro);
            else assert.ok(!g.segments.slice(Math.max(0, i - 3), i).some(n => n.replace('-', '') === plain));
        });
    }
});

test('endless: dawn accelerates without a cap and its leash shortens to a floor', () => {
    for (let h = 0; h < 30000; h += 500) { assert.ok(dawnSpeedAt(h + 500) > dawnSpeedAt(h)); assert.ok(dawnGapAt(h + 500) <= dawnGapAt(h) && dawnGapAt(h) >= 520); }
    const g = tower(5, 10000); assert.equal(g.level.dawnSpeed, dawnSpeedAt(g.peakY));
});

test('endless: recorded run reaches the last zone, announces every zone once, and is identical at 30, 60 and 144 fps', () => {
    const g = new EndlessGame(RUN.seed), { events } = play(g, RUN.log);
    assert.equal(g.state, 'lost'); assert.equal(g.reason, 'dawn');
    assert.deepEqual([g.height, g.score, g.films.length, g.landings, g.perfects], [RUN.height, RUN.score, RUN.films, RUN.landings, RUN.perfects]);
    assert.ok(Math.abs(g.time - RUN.time) < 0.01);
    assert.deepEqual(events.filter(e => e.type === 'zone').map(e => e.name), RUN.zones);
    assert.equal(events.filter(e => e.type === 'cleared').length, 0);
    const pure = fps => { const x = new EndlessGame(9); x.start(); for (let i = 0; i < fps * 6; i++) x.update(1 / fps); return [x.player.y, x.dawn].map(v => v.toFixed(6)); };
    assert.deepEqual(pure(30), pure(60)); assert.deepEqual(pure(60), pure(144));
});

test('endless: a film widens the dawn leash, stacks to a limit, then fades', () => {
    const g = new EndlessGame(3); g.start();
    const take = i => { Object.assign(g.player, { x: g.level.films[i].x, y: g.level.films[i].y, vx: 0, vy: 0 }); g.dawn = g.player.y - 300; g.step(STEP); };
    take(0); const once = g.night; assert.ok(once > 150); assert.ok(g.level.dawnGap > dawnGapAt(g.peakY) + 150);
    take(1); take(2); assert.ok(g.night > once && g.night <= NIGHT_MAX);
    const full = g.night; for (let i = 0; i < 120; i++) { g.player.y = g.peakY; g.player.vy = 0; g.step(STEP); } assert.ok(g.night < full - 10);
});

test('endless: idle play loses, pause freezes it, and the campaign data is never mutated', () => {
    const before = JSON.stringify(LEVELS), g = new EndlessGame(8); g.start();
    for (let i = 0; i < 60; i++) g.step(STEP);
    g.pause(); const t = g.time; g.update(1); assert.equal(g.time, t); g.resume();
    for (let i = 0; i < 120 * 60 && g.state === 'running'; i++) g.step(STEP);
    assert.equal(g.state, 'lost'); assert.equal(g.height, metres(g.peakY)); assert.equal(JSON.stringify(LEVELS), before);
});

test('score: four themes map to three zones plus endless, with safe fallbacks', () => {
    const names = Array.from({ length: 13 }, (_, i) => Score.profile(i + 1).label);
    assert.equal(new Set(names).size, 4); assert.equal(Score.ENDLESS_LEVEL, 13);
    for (const i of [0, 4, 8]) assert.equal(new Set(names.slice(i, i + 4)).size, 1);
    assert.equal(Score.profile(NaN).level, 1); assert.equal(Score.profile(99).level, 13);
    assert.equal(Score.profile(1, 'shield').intensity, 0); assert.equal(Score.profile(1, 9).intensity, 3);
});

test('score: strong beats land on chord tones, bass plays roots, and the sixteen bars loop', () => {
    const pc = n => ((n % 12) + 12) % 12, voices = new Set(['lead', 'echo', 'arp', 'bass', 'kick', 'snare', 'hat']);
    for (const level of [1, 5, 9, 13]) for (const heat of [0, 1, 2, 3]) {
        const p = Score.profile(level, heat); let count = 0;
        for (let i = 0; i < 256; i++) {
            const events = Score.notesForStep(p, i), chord = p.chords[Math.floor(i / 16) % 8].map(n => pc(p.tonic + n));
            assert.deepEqual(events, Score.notesForStep(p, i + 256)); assert.ok(events.length <= 7); count += events.length;
            for (const e of events) {
                assert.ok(voices.has(e.voice) && Number.isFinite(e.note) && e.length > 0 && e.level > 0 && e.level <= 1);
                if (e.voice === 'lead') { assert.ok(e.note >= 55 && e.note <= 84); if (i % 8 === 0) assert.ok(chord.includes(pc(e.note)), `${p.label} ${i}`); }
                if (e.voice === 'bass' && i % 16 === 0) assert.equal(pc(e.note), chord[0]);
            }
        }
        if (heat) assert.ok(count > Array.from({ length: 256 }, (_, i) => Score.notesForStep(Score.profile(level, heat - 1), i).length).reduce((a, b) => a + b));
    }
});

test('skyline: each 500 units become one building, signs and path stay inside it, and only eight are kept', () => {
    LEVELS.forEach(level => {
        const g = new Game(level), { trail } = play(g, REPLAYS[level.id]);
        const s = Skyline.layout({ signs: g.signs, trail, top: g.peakY, cleared: true });
        assert.equal(s.buildings.length, level.goal / 500, level.id); assert.ok(s.lit > 0 && s.path.length > 0);
        for (const item of s.items) assert.ok(s.buildings.some(b => item.x >= b.x - 0.01 && item.x + item.w <= b.x + b.w + 0.01 && item.y >= b.y - 0.01 && item.y <= b.y + b.face + 0.01), level.id);
        for (const b of s.buildings) assert.ok(b.x >= 0 && b.x + b.w <= Skyline.WIDTH && b.y > 120);
    });
    const g = new EndlessGame(RUN.seed), { trail } = play(g, RUN.log), s = Skyline.layout({ signs: g.signs, trail, top: g.peakY });
    assert.equal(s.buildings.length, Skyline.MAX_BUILDINGS); assert.ok(s.hidden > 0);
    for (const empty of [undefined, {}, { top: -5 }]) assert.equal(Skyline.layout(empty).buildings.length, 1);
});

test('skyline: painter reveals signs once each and finishes with finite coordinates', () => {
    let glow = 0; const grad = { addColorStop() {} };
    const c = new Proxy({}, { get: (t, k) => k in t ? t[k] : k.startsWith?.('create') ? (...a) => { assert.ok(a.every(Number.isFinite)); return grad; } : (...a) => { for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), String(k)); if (k === 'fill' && t.shadowBlur === 0) glow++; }, set: (t, k, v) => { t[k] = v; return true; } });
    const g = new Game(LEVELS[8]), { trail } = play(g, REPLAYS.r1), s = Skyline.layout({ signs: g.signs, trail, top: g.peakY, cleared: true });
    const p = Skyline.painter(c, s, { kicker: 'k', title: 't', stats: 's' }); assert.equal(p.done, false);
    for (const t of [0, 0.3, 0.3, 0.7, 1, 1, 2]) p.draw(t);
    assert.equal(p.done, true); const drawn = glow; p.draw(1); assert.equal(glow, drawn);
});

test('storage: endless records keep the best of each field, survive old saves, and never unlock early', () => {
    const memory = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) }; };
    const over = (height, extra = {}) => ({ state: 'lost', level: { endless: true }, height, score: 100, maxCombo: 2, films: [0], ...extra });
    const data = Store.fresh(); assert.equal(Store.endlessOpen(data), false);
    assert.equal(Store.finish(data, over(300)), true); assert.equal(Store.finish(data, over(120, { score: 900, maxCombo: 7 })), false);
    assert.deepEqual(data.endless, { best: 300, score: 900, combo: 7, films: 1, runs: 2 });
    assert.equal(Store.finish(data, { ...over(999), level: {} }), false); assert.equal(data.endless.best, 300);
    const old = Store.fresh(); delete old.endless; delete old.mode; assert.deepEqual(Store.clean(old).endless, { best: 0, score: 0, combo: 0, films: 0, runs: 0 });
    assert.equal(Store.clean({ ...Store.fresh(), mode: 'endless' }).mode, 'stage');
    const open = Store.fresh(); open.mode = 'endless'; for (let i = 0; i < 4; i++) open.records[i].cleared = true; const ok = Store.clean(open); assert.equal(ok.mode, 'endless'); assert.ok(Store.endlessOpen(ok));
    assert.deepEqual(Store.clean({ ...Store.fresh(), endless: { best: -1, score: 1.5, combo: 'x', films: null, runs: Infinity } }).endless, { best: 0, score: 0, combo: 0, films: 0, runs: 0 });
    const shared = memory(), a = Store.create(shared), b = Store.create(shared), da = a.load(), db = b.load();
    Store.finish(db, over(500)); b.save(db); Store.finish(da, over(80, { score: 5000 })); a.save(da);
    assert.deepEqual([b.load().endless.best, b.load().endless.score], [500, 5000]);
});
