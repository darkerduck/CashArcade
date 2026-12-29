/* Sixfold: validated localStorage persistence. Safe in Node tests and when storage is unavailable. */
(function (root) {
    'use strict';

    const KEY = 'casharcade-sixfold-v1', COUNT = 12, OPEN = 2, MAX_BEST = 600, MAX_SCORE = 1000000;
    const emptyRecord = () => ({ cleared: false, safe: false, full: false, best: null, score: 0 });
    const fresh = () => ({ version: 1, selected: 0, records: Array.from({ length: COUNT }, emptyRecord) });

    const cleared = data => data.records.filter(record => record.cleared).length;
    /* 永遠有兩關還沒過的可以選，卡住時可以先跳過一關。由過關紀錄推算，不存進檔案。 */
    const unlocked = data => Math.min(COUNT, cleared(data) + OPEN);
    const starsOf = record => Number(record.cleared) + Number(record.safe) + Number(record.full);
    const totalStars = data => data.records.reduce((sum, record) => sum + starsOf(record), 0);

    function clean(raw) {
        const data = fresh();
        if (!raw || typeof raw !== 'object' || raw.version !== 1) return data;
        if (Array.isArray(raw.records)) data.records = data.records.map((empty, i) => {
            const record = raw.records[i];
            if (!record || typeof record !== 'object' || record.cleared !== true) return empty;
            return {
                cleared: true, safe: record.safe === true, full: record.full === true,
                best: Number.isFinite(record.best) && record.best > 0 && record.best <= MAX_BEST ? record.best : null,
                score: Number.isInteger(record.score) && record.score >= 0 && record.score <= MAX_SCORE ? record.score : 0,
            };
        });
        if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < unlocked(data)) data.selected = raw.selected;
        return data;
    }

    const faster = (a, b) => a === null ? b : b === null ? a : Math.min(a, b);
    const join = (a, b) => !b.cleared ? a : !a.cleared ? { ...b } : { cleared: true, safe: a.safe || b.safe, full: a.full || b.full, best: faster(a.best, b.best), score: Math.max(a.score, b.score) };
    /* 兩個分頁同時開著時，各項都留較好的紀錄。selected 以自己這一頁為準。 */
    const merge = (mine, other) => ({ ...mine, records: mine.records.map((record, i) => join(record, other.records[i])) });

    /* 過關時呼叫。三顆星分開累積。回傳這次刷新了哪些紀錄；不能記錄時回傳 null。 */
    function complete(data, index, game) {
        if (!data?.records?.[index] || game?.state !== 'cleared') return null;
        const before = data.records[index];
        const [now] = clean({ version: 1, records: [{ cleared: true, safe: game.safe, full: game.full, best: game.time, score: Number.isFinite(game.score) ? Math.min(MAX_SCORE, Math.floor(game.score)) : 0 }] }).records;
        data.records[index] = join(before, now);
        return {
            first: !before.cleared,
            best: before.cleared && now.best !== null && (before.best === null || now.best < before.best),
            score: before.cleared && now.score > before.score,
        };
    }

    function create(storage) {
        let available = true;
        if (!arguments.length) { try { storage = root.localStorage; } catch { /* 下面會標成不可用 */ } }
        const read = () => { try { return clean(JSON.parse(storage.getItem(KEY))); } catch (error) { if (!(error instanceof SyntaxError)) available = false; return fresh(); } };
        return {
            load: read,
            /* 會先和已存的紀錄合併，並寫回 data，所以舊分頁也會跟上新進度。 */
            save(data) {
                try {
                    data.records = merge(clean(data), read()).records;
                    const value = JSON.stringify(clean(data));
                    storage.setItem(KEY, value);
                    available = storage.getItem(KEY) === value;
                } catch { available = false; }
                return available;
            },
            get available() { return available; },
        };
    }

    const api = Object.freeze({ KEY, COUNT, fresh, clean, merge, complete, unlocked, starsOf, totalStars, create });
    root.SixfoldStorage = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
