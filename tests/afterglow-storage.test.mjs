import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { KEY, fresh, clean, complete, create } = require('../afterglow/storage.js');

function memory() {
    const map = new Map();
    return {
        getItem: k => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
    };
}

function clearedGame(overrides = {}) {
    return {
        state: 'cleared',
        time: 24.5,
        score: 900,
        maxCombo: 3,
        perfects: 2,
        landings: 10,
        films: [],
        level: { films: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }] },
        ...overrides,
    };
}

test('fresh state initializes 12 empty records, unlocked=1, selected=0, reducedMotion=null', () => {
    assert.equal(KEY, 'casharcade-afterglow-v1');
    const data = fresh();
    assert.equal(data.version, 1);
    assert.equal(data.selected, 0);
    assert.equal(data.unlocked, 1);
    assert.equal(data.reducedMotion, null);
    assert.equal(data.records.length, 12);
    for (const r of data.records) {
        assert.deepEqual(r, { cleared: false, precise: false, films: false, best: null, score: 0, combo: 0 });
    }
});

test('stars accumulate independently across runs; films require all 3 in one run; best/score/combo track records', () => {
    const data = fresh();
    // Non-cleared game is rejected
    assert.equal(complete(data, 0, { state: 'lost', time: 10, score: 500 }), false);
    assert.equal(complete(data, -1, clearedGame()), false);
    assert.equal(complete(data, 12, clearedGame()), false);
    assert.equal(data.unlocked, 1);

    // Run 1: clear only (2 of 3 films -> films stays false; 2/10 perfects -> precise false)
    assert.equal(complete(data, 0, clearedGame({ time: 30.2, score: 600, maxCombo: 2, films: [0, 1] })), true);
    assert.deepEqual(data.records[0], { cleared: true, precise: false, films: false, best: 30.2, score: 600, combo: 2 });
    assert.equal(data.unlocked, 2);

    // Run 2: collect all 3 films in one run (not precise, slower time, higher score)
    assert.equal(complete(data, 0, clearedGame({ time: 35.0, score: 1200, maxCombo: 1, films: [0, 1, 2] })), true);
    assert.deepEqual(data.records[0], { cleared: true, precise: false, films: true, best: 30.2, score: 1200, combo: 2 });

    // Run 3: earn precise star without films; keeps films star and updates best time & combo
    assert.equal(complete(data, 0, clearedGame({ time: 21.4, score: 1100, maxCombo: 5, perfects: 6, landings: 12, films: [] })), true);
    assert.deepEqual(data.records[0], { cleared: true, precise: true, films: true, best: 21.4, score: 1200, combo: 5 });

    // Unlock sequentially up to 12
    for (let i = 1; i < 12; i++) assert.equal(complete(data, i, clearedGame()), true);
    assert.equal(data.unlocked, 12);
});

test('clean sanitizes bad types, out-of-range numbers, forged unlocked, uncleared junk, and invalid selected', () => {
    assert.deepEqual(clean(null), fresh());
    assert.deepEqual(clean({ version: 2 }), fresh());
    assert.deepEqual(clean({ version: 1, reducedMotion: 'yes', selected: 5, unlocked: 12 }), fresh());

    const dirty = clean({
        version: 1,
        selected: 9,
        unlocked: 12,
        reducedMotion: true,
        records: [
            { cleared: true, precise: 'yes', films: 1, best: 999, score: -50, combo: NaN },
            { cleared: false, precise: true, films: true, best: 12, score: 5000, combo: 10 },
            { cleared: true, precise: true, films: true, best: 15, score: 1e9, combo: Infinity },
        ],
    });
    assert.equal(dirty.reducedMotion, true);
    // Record 0 cleared -> bad fields reset; Record 1 not cleared -> entire record reset; unlock stops at 2 (index 0 cleared, index 1 not)
    assert.deepEqual(dirty.records[0], { cleared: true, precise: false, films: false, best: null, score: 0, combo: 0 });
    assert.deepEqual(dirty.records[1], { cleared: false, precise: false, films: false, best: null, score: 0, combo: 0 });
    assert.deepEqual(dirty.records[2], { cleared: true, precise: true, films: true, best: 15, score: 0, combo: 0 });
    assert.equal(dirty.unlocked, 2);
    assert.equal(dirty.selected, 0);

    // Valid selected within unlocked range is kept; reducedMotion=false is kept
    const ok = clean({
        version: 1,
        selected: 1,
        unlocked: 99,
        reducedMotion: false,
        records: [{ cleared: true, precise: true, films: false, best: 20.5, score: 1380, combo: 4 }],
    });
    assert.equal(ok.unlocked, 2);
    assert.equal(ok.selected, 1);
    assert.equal(ok.reducedMotion, false);
    assert.deepEqual(ok.records[0], { cleared: true, precise: true, films: false, best: 20.5, score: 1380, combo: 4 });
});

test('corrupt JSON, denied localStorage, and silently failing writes fail safely without throwing', () => {
    const storeMem = memory();
    storeMem.setItem(KEY, '{corrupt json');
    const broken = create(storeMem);
    assert.deepEqual(broken.load(), fresh());
    assert.equal(broken.available, false);

    // Saving valid data recovers availability on working storage
    const data = fresh();
    complete(data, 0, clearedGame({ time: 18.2, score: 1500, maxCombo: 4, perfects: 5, landings: 8, films: [0, 1, 2] }));
    data.selected = 1;
    data.reducedMotion = true;
    assert.equal(broken.save(data), true);
    assert.equal(broken.available, true);
    assert.deepEqual(broken.load(), data);

    // Denied storage
    const denied = create({
        getItem() { throw new Error('SecurityError'); },
        setItem() { throw new Error('QuotaExceededError'); },
    });
    assert.deepEqual(denied.load(), fresh());
    assert.equal(denied.available, false);
    assert.equal(denied.save(data), false);
    assert.equal(denied.available, false);

    // Silently failing write
    const silentFail = create({ getItem: () => null, setItem() {} });
    assert.equal(silentFail.save(data), false);
    assert.equal(silentFail.available, false);
});

test('two tabs sharing storage merge records on save so stale tab never wipes newer progress', () => {
    const shared = memory();
    const tabA = create(shared);
    const tabB = create(shared);

    const dataA = tabA.load();
    const dataB = tabB.load();

    // Tab B clears levels 1..3 and saves (unlocked becomes 4)
    assert.equal(complete(dataB, 0, clearedGame({ time: 24.0, score: 1100, maxCombo: 3, perfects: 6, landings: 10, films: [] })), true);
    assert.equal(complete(dataB, 1, clearedGame({ time: 28.5, score: 950, maxCombo: 2 })), true);
    assert.equal(complete(dataB, 2, clearedGame({ time: 31.0, score: 1300, maxCombo: 4, films: [0, 1, 2] })), true);
    assert.equal(tabB.save(dataB), true);
    assert.equal(tabB.load().unlocked, 4);

    // Stale Tab A (still unlocked=1, 0 cleared) saves on pagehide -> must NOT wipe Tab B's 3 clears
    assert.equal(tabA.save(dataA), true);
    const afterStaleSave = tabA.load();
    assert.equal(afterStaleSave.unlocked, 4);
    assert.equal(afterStaleSave.records[0].cleared, true);
    assert.equal(afterStaleSave.records[1].cleared, true);
    assert.equal(afterStaleSave.records[2].cleared, true);

    // Tab A also clears level 1 with faster time, higher combo, and all 3 films (lower score, not precise) -> merge takes best of both
    assert.equal(complete(dataA, 0, clearedGame({ time: 19.2, score: 850, maxCombo: 5, perfects: 1, landings: 10, films: [0, 1, 2] })), true);
    assert.equal(tabA.save(dataA), true);
    const merged = tabB.load();
    assert.equal(merged.unlocked, 4);
    assert.deepEqual(merged.records[0], {
        cleared: true,
        precise: true,
        films: true,
        best: 19.2,
        score: 1100,
        combo: 5,
    });
    assert.equal(merged.records[1].best, 28.5);
    assert.equal(merged.records[2].films, true);
});
