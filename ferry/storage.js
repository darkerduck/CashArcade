/* Only finished shifts award stars. Rebuild access from consecutive clears. */
(function (root) {
    'use strict';
    const { levels, recipes } = typeof module !== 'undefined' && module.exports ? require('./levels.js') : root.FerryLevels;
    const KEY = 'casharcade-ferry-v1';
    const metrics = Object.freeze(['revenue', 'served', 'time', 'bestCombo', 'perfects']);
    const valid = value => Number.isSafeInteger(value) && value >= 0;
    const goals = Object.freeze(['clear', 'income', 'water']);
    const blank = () => ({ clear: false, income: false, water: false });
    const count = stars => goals.filter(key => stars[key]).length;

    function clean(raw) {
        const best = Object.fromEntries(metrics.map(key => [key, 0]));
        const data = { version: 1, signature: '', records: levels.map(blank), best };
        if (raw?.version !== 1 || !Array.isArray(raw.records)) return data;
        for (const key of metrics) {
            const value = raw.best?.[key];
            if (valid(value)) best[key] = value;
        }
        if (recipes.some(d => d.id === raw.signature)) data.signature = raw.signature;
        for (let i = 0; i < levels.length; i++) {
            const saved = raw.records[i];
            if (saved?.clear !== true) break;
            data.records[i] = { clear: true, income: saved.income === true, water: saved.water === true };
        }
        return data;
    }

    function access(data) {
        const first = data.records.findIndex(record => !record.clear);
        const cleared = first === -1 ? data.records.length : first;
        return {
            selected: Math.min(cleared + 1, levels.length),
            unlocked: Math.min(cleared + 1, levels.length), endless: cleared >= 5,
            total: data.records.reduce((sum, record) => sum + count(record), 0),
        };
    }

    function starsFor(game, level) {
        if (game.state !== 'won' || game.time !== level.duration || !Number.isFinite(game.revenue) || game.revenue < level.target
            || !(game.water >= 0 && game.water < 1)) return blank();
        return { clear: true, income: game.revenue >= level.extra, water: game.water + 1e-10 < level.dry / 100 };
    }

    function create(storage) {
        let warning = '';
        let future = false;
        if (storage === undefined) {
            try { storage = root.localStorage; } catch { storage = null; }
        }
        function read() {
            try {
                const json = storage.getItem(KEY);
                if (json == null) return clean();
                const raw = JSON.parse(json);
                if (raw?.version > 1) {
                    future = true;
                    warning = '存檔版本較新，本次進度只保留在此分頁。';
                }
                return clean(raw);
            } catch (error) {
                warning = error instanceof SyntaxError ? '存檔無法讀取，下次儲存時會重新建立。' : '無法存檔，進度只保留在此分頁。';
                return clean();
            }
        }
        const data = read();

        function reload() {
            const other = read();
            for (const key of metrics) data.best[key] = Math.max(data.best[key], other.best[key]);
            if (other.signature && !warning) data.signature = other.signature;
            for (const [i, record] of data.records.entries()) {
                for (const key of goals) record[key] ||= other.records[i][key];
            }
        }

        function save() {
            if (future) return;
            try {
                const text = JSON.stringify(data);
                storage.setItem(KEY, text);
                if (storage.getItem(KEY) !== text) throw new Error('Save not retained');
                warning = '';
            } catch {
                warning = '無法存檔，進度只保留在此分頁。';
            }
        }

        function finishEndless(game) {
            if (!access(data).endless || game.state !== 'lost' || game.reason !== 'flood' || game.water !== 1) return null;
            // Store whole active seconds so a tie on the receipt is also a tie in storage.
            const scores = { revenue: game.revenue, served: game.served, time: Math.floor(game.time),
                bestCombo: game.bestCombo, perfects: game.perfects };
            if (!metrics.every(key => valid(scores[key])) || scores.time <= 0) return null;
            const added = metrics.filter(key => scores[key] > data.best[key]);
            for (const key of added) data.best[key] = scores[key];
            if (added.length) save();
            return { added, total: { ...data.best } };
        }

        function finish(game) {
            reload();
            if (game.endless) return finishEndless(game);
            const index = game.level.id - 1;
            if (!levels[index] || levels[index].id > access(data).unlocked) return null;
            const earned = starsFor(game, levels[index]);
            const record = data.records[index];
            const added = goals.filter(k => earned[k] && !record[k]);
            if (earned.clear) {
                for (const key of added) record[key] = true;
                save();
            }
            return { earned, added, total: { ...record } };
        }
        function remember(signature) {
            if (!signature || !recipes.some(d => d.id === signature)) return;
            reload();
            if (data.signature === signature && !warning) return;
            data.signature = signature;
            save();
        }
        return {
            data, reload, finish, remember,
            get access() { return access(data); },
            get warning() { return warning; },
        };
    }

    const api = Object.freeze({ KEY, goals, metrics, count, create });
    root.FerryStorage = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
