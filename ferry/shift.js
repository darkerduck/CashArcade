/* Persist the game separately from campaign achievements. No checkout data belongs here. */
(() => {
    'use strict';
    const KEY = 'casharcade-ferry-shift-v1';
    const BACKUP = 'casharcade-ferry-shift-backup-v1';
    const phases = ['free', 'lost', 'pending', 'paid', 'active'];
    const validTrip = trip => trip && (trip.id === 0
        ? Number.isInteger(trip.seed) && trip.seed >= 0 && trip.seed < 4294967296
        : Number.isInteger(trip.id) && !!FerryLevels.levels[trip.id - 1] && typeof trip.signature === 'string');
    function parse(raw) {
        if (raw == null) return null;
        const r = JSON.parse(raw);
        if (!r || !Number.isSafeInteger(r.sequence) || r.sequence < 1 || !phases.includes(r.phase) ||
            (r.phase !== 'free' && !validTrip(r.trip)) || (r.phase === 'active' && !r.snapshot)) {
            throw Error('Invalid ferry record');
        }
        return r;
    }
    function write(storage, key, text) {
        storage.setItem(key, text);
        if (storage.getItem(key) !== text) throw Error('Save failed');
    }
    function create() {
        let current = null, dirty = false, blocked = false;
        let backup;
        try { backup = globalThis.sessionStorage; } catch { /* optional emergency copy */ }
        try {
            current = parse(localStorage.getItem(KEY));
            const recovered = parse(backup?.getItem(BACKUP));
            if (recovered && recovered.sequence > (current?.sequence || 0)) {
                current = recovered;
                dirty = true;
            }
        } catch { blocked = true; }

        function flush() {
            if (blocked || !dirty) return !blocked;
            const text = JSON.stringify(current);
            try {
                write(localStorage, KEY, text);
                dirty = false;
                try { backup?.removeItem(BACKUP); } catch { /* sequence prevents rollback */ }
                return true;
            } catch {
                try { write(backup, BACKUP, text); } catch { /* keep in memory, do not charge again */ }
                return false;
            }
        }
        function unchanged() {
            if (blocked) return false;
            try {
                const stored = parse(localStorage.getItem(KEY));
                if ((stored?.sequence || 0) > (current?.sequence || 0) ||
                    (!dirty && JSON.stringify(stored) !== JSON.stringify(current))) {
                    blocked = true;
                    return false;
                }
            } catch { return false; }
            return true;
        }
        function synced() { return unchanged() && flush(); }
        function save(phase, trip, snapshot) {
            const canWrite = unchanged();
            if (blocked) return false;
            current = { sequence: (current?.sequence || 0) + 1, phase, trip, snapshot };
            dirty = true;
            if (!canWrite) {
                try { write(backup, BACKUP, JSON.stringify(current)); } catch { /* retry from memory */ }
                return false;
            }
            return flush();
        }
        return { synced, save, get record() { return current; }, get blocked() { return blocked; } };
    }

    // Rebuild level definitions, recipes and reference-sensitive warning objects from local data.
    const counters = ['_ticks','_remainder','revenue','served','combo','bestCombo','perfects','water',
        'tilt','leak','x','face','bucketX','_nextId','wave','_event','force','rain','balance'];
    const extra = ['_randomState','unlocked','_nextChange','_lastSale','_introduced','_lastSlot'];
    function snapshot(g) {
        const fields = g.endless ? counters.concat(extra) : counters;
        const data = Object.fromEntries(fields.map(key => [key, g[key]]));
        data.holding = g.holding;
        data.perfect = g.perfect;
        data.iceFor = g.iceFor;
        data.current = g.current;
        data.warned = !!g.upcoming && g.upcoming === g._warned;
        data.stoves = g.stoves.map(s => ({ ...s, dish: s.dish.id }));
        data.customers = g.customers;
        if (g.endless) Object.assign(data, {
            region: g.level.region, arrival: g._arrival, forecast: g._forecast,
            deferred: g._deferred, tip: g.tip && { ...g.tip, dish: g.tip.dish.id },
        });
        return JSON.parse(JSON.stringify(data));
    }
    function restore(g, data) {
        function check(ok) { if (!ok) throw Error('Invalid shift'); }
        const fields = g.endless ? counters.concat(extra) : counters;
        for (const key of fields) {
            check(Number.isFinite(data[key]));
            g[key] = data[key];
        }
        g.time = g._ticks / 120;
        check(Number.isSafeInteger(g._ticks) && g.time >= 0 && g.time < g.duration && g.water >= 0 && g.water < 1);
        check(g.x >= FerryEngine.stations.minX && g.x <= FerryEngine.stations.maxX);
        check(Array.isArray(data.stoves) && data.stoves.length >= 1 && data.stoves.length <= 3);
        const recipe = id => FerryLevels.recipes.find(d => d.id === id);
        const event = e => e && ['rain','wind','swell','tour','flare'].includes(e.type) &&
            Number.isFinite(e.at) && Number.isFinite(e.duration) && Number.isFinite(e.side) &&
            (e.type === 'tour' ? Array.isArray(e.orders) : Number.isFinite(e.power));
        if (g.endless) {
            check(FerryLevels.regions[data.region] && event(data.forecast) && (!data.deferred || event(data.deferred)));
            check(Array.isArray(data.arrival) && data.arrival.length >= 2 && data.arrival.every(Number.isFinite));
            check(g.unlocked >= 2 && g.unlocked <= 12 && data.stoves.length >= 2);
            g.level.region = data.region;
            g.level.port = FerryLevels.regions[data.region];
            g.level.patience = 27 - Math.floor(.7 * g.pressure);
            g._arrival = data.arrival;
            g._forecast = data.forecast;
            g._deferred = data.deferred;
            g.config.menu = data.stoves.map((s, i) => {
                check(recipe(s.dish));
                return { ...recipe(s.dish), x: [408,480,552][i] };
            });
            if (data.tip) {
                check(recipe(data.tip.dish) && Number.isFinite(data.tip.until));
                g.tip = { ...data.tip, dish: recipe(data.tip.dish) };
            }
        }
        const menu = g.config.menu;
        const known = id => menu.some(d => d.id === id);
        check(menu.length === data.stoves.length);
        g.stoves = data.stoves.map((s, i) => {
            check(menu[i].id === s.dish && ['empty','ice','cooking','mix','ready'].includes(s.state) &&
                [s.ticks,s.progress,s.portions].every(Number.isFinite));
            return { ...s, dish: menu[i] };
        });
        check(Array.isArray(data.customers) && data.customers.length <= 12 &&
            data.customers.every(c => known(c.dish) && Math.abs(c.side) === 1 &&
                [c.id,c.ordered,c.since,c.patience,c.wait].every(Number.isFinite)));
        g.customers = data.customers;
        check(['','bucket','ice'].includes(data.holding) || known(data.holding));
        check(!data.iceFor || known(data.iceFor));
        g.holding = data.holding;
        g.perfect = !!data.perfect;
        g.iceFor = data.iceFor;
        check(!data.current || event(data.current));
        g.current = data.current;
        g._warned = data.warned ? g.upcoming : null;
        g.state = 'paused';
        return g;
    }
    globalThis.FerryShift = Object.freeze({ KEY, create, snapshot, restore });
})();
