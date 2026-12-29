// 鏡花六影 階段 2 驗收測試（存檔）。由規格附上，請勿修改；不通過就修正程式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const S = createRequire(import.meta.url)('../sixfold/storage.js');
const memory = (initial = null) => { const map = new Map(initial === null ? [] : [[S.KEY, initial]]); return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, String(value)) }; };
const won = (patch = {}) => ({ state: 'cleared', safe: false, full: false, time: 50, score: 1000, ...patch });

test('全新存檔開放前兩關；每過一關多開一關，最多 12 關', () => {
    const data = S.fresh(); assert.equal(S.unlocked(data), 2); assert.equal(data.records.length, 12);
    S.complete(data, 1, won()); assert.equal(S.unlocked(data), 3, '可以先跳過一關');
    for (let i = 0; i < 12; i++) S.complete(data, i, won()); assert.equal(S.unlocked(data), 12);
});

test('三顆星分開累積；時間取最短、分數取最高，並回報刷新了什麼', () => {
    const data = S.fresh();
    assert.deepEqual(S.complete(data, 0, won({ safe: true })), { first: true, best: false, score: false });
    assert.deepEqual(S.complete(data, 0, won({ full: true, time: 40, score: 900 })), { first: false, best: true, score: false });
    assert.deepEqual(data.records[0], { cleared: true, safe: true, full: true, best: 40, score: 1000 });
    assert.equal(S.starsOf(data.records[0]), 3); assert.equal(S.totalStars(data), 3);
});

test('沒過關、編號不對或數值不合理都不會寫入', () => {
    const data = S.fresh();
    for (const [index, game] of [[0, won({ state: 'lost' })], [12, won()], [-1, won()], [0, null]]) assert.equal(S.complete(data, index, game), null);
    assert.deepEqual(data, S.fresh());
    S.complete(data, 0, won({ time: NaN, score: Infinity })); assert.equal(data.records[0].best, null); assert.equal(data.records[0].score, 0);
});

test('損壞或被竄改的存檔會被清理，不會多開關卡', () => {
    for (const raw of ['', '{', 'null', '[]', '{"version":9}', '{"version":1,"records":5}']) assert.deepEqual(S.create(memory(raw)).load(), S.fresh());
    const data = S.clean({ version: 1, selected: 11, unlocked: 12, records: [{ cleared: true, safe: 'yes', full: 1, best: -3, score: 1.5 }, { cleared: 'true', safe: true, best: 9 }] });
    assert.equal(data.selected, 0); assert.equal(S.unlocked(data), 3);
    assert.deepEqual(data.records[0], { cleared: true, safe: false, full: false, best: null, score: 0 }); assert.equal(data.records[1].safe, false);
});

test('存了再讀，內容相同；兩個分頁同時開著，舊分頁不會蓋掉新進度', () => {
    const storage = memory(), a = S.create(storage), b = S.create(storage), old = b.load(), now = a.load();
    S.complete(now, 0, won({ safe: true, time: 45 })); now.selected = 1; assert.equal(a.save(now), true); assert.deepEqual(a.load(), now);
    S.complete(old, 1, won()); assert.equal(b.save(old), true);
    assert.equal(old.records[0].cleared, true, '舊分頁存檔時也會跟上'); assert.equal(S.totalStars(a.load()), 3); assert.equal(a.load().records[0].best, 45);
});

test('儲存不可用時仍可遊玩，並回報不可用', () => {
    const denied = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    for (const storage of [denied, null, undefined]) { const store = S.create(storage); assert.deepEqual(store.load(), S.fresh()); assert.equal(store.save(S.fresh()), false); assert.equal(store.available, false); }
    const silent = S.create({ getItem: () => null, setItem() {} }); assert.equal(silent.save(S.fresh()), false);
});
