/* Afterglow: validated localStorage persistence. Safe in Node tests and when storage is unavailable. */
(function (root) {
    'use strict';

    const KEY = 'casharcade-afterglow-v1';
    const COUNT = 12;
    const MAX_BEST = 600;
    const MAX_SCORE = 1000000;
    const MAX_COMBO = 999;

    const emptyRecord = () => ({
        cleared: false,
        precise: false,
        films: false,
        best: null,
        score: 0,
        combo: 0,
    });

    const fresh = () => ({
        version: 1,
        selected: 0,
        unlocked: 1,
        reducedMotion: null,
        mode: 'stage',
        endless: { best: 0, score: 0, combo: 0, films: 0, runs: 0 },
        records: Array.from({ length: COUNT }, emptyRecord),
    });

    const MAX_METRES = 100000;
    const ENDLESS_UNLOCK = 4; // 通過前 4 關後開放不夜城
    const ENDLESS_LIMITS = Object.freeze({ best: MAX_METRES, score: MAX_SCORE, combo: MAX_COMBO, films: 9999, runs: 1000000 });
    const endlessOpen = data => data.unlocked > ENDLESS_UNLOCK;

    function computeUnlocked(records) {
        let unlocked = 1;
        for (let i = 0; i < COUNT - 1; i++) {
            if (!records[i]?.cleared) break;
            unlocked = i + 2;
        }
        return unlocked;
    }

    function merge(data, other) {
        data.records = data.records.map((mine, i) => {
            const theirs = other.records[i];
            if (!theirs.cleared) return mine;
            if (!mine.cleared) return { ...theirs };
            const times = [mine.best, theirs.best].filter(value => value !== null);
            return {
                cleared: true,
                precise: mine.precise || theirs.precise,
                films: mine.films || theirs.films,
                best: times.length ? Math.min(...times) : null,
                score: Math.max(mine.score, theirs.score),
                combo: Math.max(mine.combo, theirs.combo),
            };
        });
        for (const key of Object.keys(ENDLESS_LIMITS)) data.endless[key] = Math.max(data.endless[key], other.endless[key]);
        return data;
    }

    function clean(raw) {
        const data = fresh();
        if (!raw || typeof raw !== 'object' || raw.version !== 1) return data;
        if (typeof raw.reducedMotion === 'boolean') data.reducedMotion = raw.reducedMotion;
        if (Array.isArray(raw.records)) {
            data.records = data.records.map((_, i) => {
                const record = raw.records[i];
                if (!record || typeof record !== 'object' || record.cleared !== true) return emptyRecord();
                return {
                    cleared: true,
                    precise: record.precise === true,
                    films: record.films === true,
                    best: typeof record.best === 'number' && Number.isFinite(record.best) && record.best > 0 && record.best <= MAX_BEST
                        ? record.best : null,
                    score: typeof record.score === 'number' && Number.isInteger(record.score) && record.score >= 0 && record.score <= MAX_SCORE
                        ? record.score : 0,
                    combo: typeof record.combo === 'number' && Number.isInteger(record.combo) && record.combo >= 0 && record.combo <= MAX_COMBO
                        ? record.combo : 0,
                };
            });
        }
        // Derive unlocked count solely from consecutive cleared records; never trust stored unlocked.
        const unlocked = computeUnlocked(data.records);
        data.unlocked = unlocked;
        if (Number.isInteger(raw.selected) && raw.selected >= 0 && raw.selected < unlocked) {
            data.selected = raw.selected;
        }
        for (const [key, max] of Object.entries(ENDLESS_LIMITS)) {
            const value = raw.endless?.[key];
            if (Number.isInteger(value) && value >= 0 && value <= max) data.endless[key] = value;
        }
        if (raw.mode === 'endless' && endlessOpen(data)) data.mode = 'endless';
        return data;
    }

    function complete(data, index, game) {
        if (!data || !Array.isArray(data.records) || !Number.isInteger(index) || index < 0 || index >= COUNT) return false;
        if (!game || game.state !== 'cleared') return false;
        const record = data.records[index] || (data.records[index] = emptyRecord());
        const precise = Number.isFinite(game.landings) && game.landings > 0
            && Number.isFinite(game.perfects) && game.perfects * 2 >= game.landings;
        const totalFilms = Array.isArray(game.level?.films) ? game.level.films.length : 3;
        const allFilms = totalFilms > 0 && Array.isArray(game.films) && game.films.length >= totalFilms;

        record.cleared = true;
        if (precise) record.precise = true;
        if (allFilms) record.films = true;

        if (typeof game.time === 'number' && Number.isFinite(game.time) && game.time > 0 && game.time <= MAX_BEST) {
            record.best = record.best === null ? game.time : Math.min(record.best, game.time);
        }
        if (typeof game.score === 'number' && Number.isFinite(game.score) && game.score >= 0) {
            const safeScore = Math.min(MAX_SCORE, Math.floor(game.score));
            record.score = Math.max(record.score, safeScore);
        }
        const rawCombo = Number.isFinite(game.maxCombo) ? game.maxCombo : (Number.isFinite(game.combo) ? game.combo : 0);
        if (rawCombo >= 0) {
            const safeCombo = Math.min(MAX_COMBO, Math.floor(rawCombo));
            record.combo = Math.max(record.combo, safeCombo);
        }

        data.unlocked = computeUnlocked(data.records);
        return true;
    }

    function finish(data, game) {
        if (!data?.endless || game?.state !== 'lost' || !game.level?.endless) return false;
        const e = data.endless, cap = (value, max) => Math.min(max, Math.max(0, Math.floor(Number(value) || 0)));
        const record = game.height > e.best;
        e.best = Math.max(e.best, cap(game.height, ENDLESS_LIMITS.best));
        e.score = Math.max(e.score, cap(game.score, ENDLESS_LIMITS.score));
        e.combo = Math.max(e.combo, cap(game.maxCombo, ENDLESS_LIMITS.combo));
        e.films = Math.max(e.films, cap(game.films.length, ENDLESS_LIMITS.films));
        e.runs = Math.min(ENDLESS_LIMITS.runs, e.runs + 1);
        return record;
    }

    function create(storage) {
        let available = true;
        if (!arguments.length) {
            try { storage = root.localStorage; } catch { available = false; }
        }
        if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
            available = false;
        }
        return {
            load() {
                if (!storage || typeof storage.getItem !== 'function') { available = false; return fresh(); }
                try {
                    const raw = storage.getItem(KEY);
                    if (raw === null || raw === undefined) return fresh();
                    return clean(JSON.parse(raw));
                } catch {
                    available = false;
                    return fresh();
                }
            },
            save(data) {
                if (!storage || typeof storage.setItem !== 'function' || typeof storage.getItem !== 'function') {
                    available = false;
                    return false;
                }
                try {
                    let stored = fresh();
                    try { stored = clean(JSON.parse(storage.getItem(KEY))); } catch { /* 損壞的舊資料直接覆蓋 */ }
                    const value = JSON.stringify(clean(merge(clean(data), stored)));
                    storage.setItem(KEY, value);
                    available = storage.getItem(KEY) === value;
                    return available;
                } catch {
                    available = false;
                    return false;
                }
            },
            get available() { return available; },
        };
    }

    const api = Object.freeze({ KEY, ENDLESS_UNLOCK, fresh, clean, complete, finish, endlessOpen, create });
    root.AfterglowStorage = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
