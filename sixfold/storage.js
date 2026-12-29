/* Sixfold: validated localStorage persistence (12 stages + endless mode). Safe in Node tests and when storage is unavailable. */
(function (root) {
    'use strict';

    const KEY = 'casharcade-sixfold-v1', COUNT = 12, OPEN = 2, ENDLESS_UNLOCK = 4;
    const MAX_BEST = 600, MAX_SCORE = 1000000, MAX_FLOWERS = 9999, MAX_RUNS = 1000000;
    const emptyRecord = () => ({ cleared: false, safe: false, full: false, best: null, score: 0 });
    const emptyEndless = () => ({ flowers: 0, score: 0, runs: 0 });
    const fresh = () => ({ version: 1, selected: 0, mode: 'stage', records: Array.from({ length: COUNT }, emptyRecord), endless: emptyEndless() });

    const cleared = data => data.records.filter(record => record.cleared).length;
    /* 永遠有兩關還沒過的可以選，卡住時可以先跳過一關。由過關紀錄推算，不存進檔案。 */
    const unlocked = data => Math.min(COUNT, cleared(data) + OPEN);
    const endlessOpen = data => Boolean(data?.records) && cleared(data) >= ENDLESS_UNLOCK;
    const starsOf = record => Number(record.cleared) + Number(record.safe) + Number(record.full);
    const totalStars = data => data.records.reduce((sum, record) => sum + starsOf(record), 0);
    const validInt = (value, max) => Number.isInteger(value) && value >= 0 && value <= max ? value : 0;

    function cleanEndless(raw) {
        if (!raw || typeof raw !== 'object') return emptyEndless();
        return {
            flowers: validInt(raw.flowers, MAX_FLOWERS),
            score: validInt(raw.score, MAX_SCORE),
            runs: validInt(raw.runs, MAX_RUNS),
        };
    }

    function clean(raw) {
        const data = fresh();
        if (!raw || typeof raw !== 'object' || raw.version !== 1) return data;
        if (Array.isArray(raw.records)) data.records = data.records.map((empty, i) => {
            const record = raw.records[i];
            if (!record || typeof record !== 'object' || record.cleared !== true) return empty;
            return {
                cleared: true, safe: record.safe === true, full: record.full === true,
                best: Number.isFinite(record.best) && record.best > 0 && record.best <= MAX_BEST ? record.best : null,
                score: validInt(record.score, MAX_SCORE),
            };
        });
        if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < unlocked(data)) data.selected = raw.selected;
        data.endless = cleanEndless(raw.endless);
        data.mode = raw.mode === 'endless' && endlessOpen(data) ? 'endless' : 'stage';
        return data;
    }

    const faster = (a, b) => a === null ? b : b === null ? a : Math.min(a, b);
    const join = (a, b) => !b.cleared ? a : !a.cleared ? { ...b } : { cleared: true, safe: a.safe || b.safe, full: a.full || b.full, best: faster(a.best, b.best), score: Math.max(a.score, b.score) };
    const joinEndless = (a, b) => ({
        flowers: Math.max(a?.flowers || 0, b?.flowers || 0),
        score: Math.max(a?.score || 0, b?.score || 0),
        runs: Math.max(a?.runs || 0, b?.runs || 0),
    });
    /* 兩個分頁同時開著時，各項都留較好的紀錄。selected 與 mode 以自己這一頁為準。 */
    const merge = (mine, other) => ({
        ...mine,
        records: mine.records.map((record, i) => join(record, other.records[i])),
        endless: joinEndless(mine.endless, other.endless),
    });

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

    /* 無盡模式結束時呼叫。回傳有沒有刷新最多朵或最高分；非無盡或未結束時回傳 null。 */
    function finish(data, game) {
        if (!data || !game?.level?.endless || game.state !== 'lost') return null;
        const before = cleanEndless(data.endless);
        const flowers = Number.isFinite(game.count) ? Math.min(MAX_FLOWERS, Math.max(0, Math.floor(game.count))) : 0;
        const score = Number.isFinite(game.score) ? Math.min(MAX_SCORE, Math.max(0, Math.floor(game.score))) : 0;
        const bestFlowers = flowers > before.flowers;
        const bestScore = score > before.score;
        data.endless = {
            flowers: Math.max(before.flowers, flowers),
            score: Math.max(before.score, score),
            runs: Math.min(MAX_RUNS, before.runs + 1),
        };
        return { flowers: bestFlowers, score: bestScore };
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
                    const combined = merge(clean(data), read());
                    data.records = combined.records;
                    data.endless = combined.endless;
                    const value = JSON.stringify(clean(data));
                    storage.setItem(KEY, value);
                    available = storage.getItem(KEY) === value;
                } catch { available = false; }
                return available;
            },
            get available() { return available; },
        };
    }

    const api = Object.freeze({ KEY, COUNT, ENDLESS_UNLOCK, fresh, clean, merge, complete, finish, unlocked, endlessOpen, starsOf, totalStars, create });
    root.SixfoldStorage = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
