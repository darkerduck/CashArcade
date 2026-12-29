/* 夜市別翻船 · simulation runs at a fixed 120 Hz. */
(function (root) {
    'use strict';
    const { prepare } = typeof module !== 'undefined' && module.exports ? require('./levels.js') : root.FerryLevels;
    const HZ = 120, STEP = 1 / HZ;
    const SPEED = 245;
    const COMBO_BONUS = 10;
    const stations = Object.freeze({
        pot: 480, pump: 615, reach: 55, minX: 106, maxX: 854,
        serveLeft: 266, serveRight: 694, bucketLeft: 260, bucketCenter: 345, bucketRight: 700,
        dropLeftMax: 302, dropCenterMax: 400, dropRightMin: 645,
    });
    const { pot: POT, pump: PUMP, reach: REACH, minX, maxX } = stations;
    const FLOOD_SECONDS = 12, DRAIN_SECONDS = 5;
    const sideAt = x => x <= stations.serveLeft ? -1 : x >= stations.serveRight ? 1 : 0;
    const waterPercent = value => value >= 1 ? 100 : Math.min(99, Math.floor(value * 100 + 1e-8));

    function makeStove(dish) {
        return { dish, state: 'empty', ticks: 0, progress: 0, flipped: false, portions: 0, premium: false };
    }

    class Game {
        constructor(config = prepare(1)) {
            this.events = [];
            this.reset(config);
        }

        reset(config = this.config) {
            this.config = config;
            this.level = config.level;
            this.state = 'ready';
            this.reason = '';
            this.time = this._ticks = this._remainder = 0;
            this.duration = this.level.duration;
            this.revenue = this.served = this.combo = this.bestCombo = this.perfects = 0;
            this.target = this.level.target;
            this.water = this.level.water;
            this.tilt = this.leak = 0;
            this.x = POT;
            this.face = 1;
            this.walking = this.pumping = false;
            this.holding = '';
            this.perfect = false;
            this.bucketX = this.level.id === 8 ? stations.bucketRight : stations.bucketCenter;
            this.stoves = config.menu.map(makeStove);
            this.customers = [];
            this._nextId = this.wave = this._event = 0;
            this.current = this._warned = null;
            this.force = this.rain = 0;
            this.iceFor = '';
            this.events.length = 0;
            for (const order of this.level.opening) this._board(order);
            this._balance();
            this.events.length = 0;
        }

        start(config = this.config) {
            this.reset(config);
            this.state = 'playing';
        }

        get nextWave() { return this.level.waves[this.wave]; }

        get upcoming() { return this.level.events[this._event]; }
        get warning() {
            const event = this.upcoming;
            return event && event.at - this.time <= 5 ? event : null;
        }

        spectators(event) {
            const room = Math.max(0, 6 - this.customers.filter(c => c.side === event.side).length);
            return this.customers.filter(c => c.side !== event.side).slice(0, Math.min(room, event.power));
        }

        _conditions() {
            if (this.current && this.time >= this.current.at + this.current.duration) {
                this.current = null;
                this.force = this.rain = 0;
            }
            const e = this.upcoming;
            if (!e) return;
            if (this.warning && this._warned !== e) {
                this._warned = e;
                this.events.push({ type: 'warning', event: e });
            }
            if (this.time < e.at) return;
            this.current = e;
            this._event++;
            this.events.push({ type: e.type, side: e.side });
            if (e.type === 'rain') this.rain = e.power;
            if (e.type === 'wind' || e.type === 'swell') this.force = e.side * e.power;
            if (e.type === 'flare') {
                // Reassign the existing objects. The order, arrival time and late flag travel with the guest.
                for (const guest of this.spectators(e)) {
                    guest.side = e.side;
                    guest.crossed = this.time;
                }
            }
            if (e.type === 'tour') {
                e.orders.forEach((order, i) => this._board(order * e.side, i * 2, true));
            }
        }

        _dishFor(id, order) {
            const { menu, signature } = this.config;
            const local = this.config.fullIntro && id % 5 === 2 ? menu[1] : menu[Math.abs(order) - 1];
            return signature && (id + 1) % 5 === 0 ? signature : local.id;
        }

        _board(order, delay = 0, tour = false) {
            const side = Math.sign(order);
            if (this.customers.filter(c => c.side === side).length >= (tour ? 6 : 4)) return;
            const id = this._nextId++;
            const dish = this._dishFor(id, order);
            this.customers.push({ id, side, dish, wait: 0, since: this._ticks,
                patience: this.level.patience, ordered: this._ticks + delay * HZ, pending: delay > 0, late: false });
        }

        _orders() {
            for (const guest of this.customers) {
                if (guest.pending) {
                    if (this._ticks < guest.ordered) continue;
                    guest.pending = false;
                    this.events.push({ type: 'order', side: guest.side, guest: guest.id });
                }
                guest.wait = (this._ticks - guest.ordered) / HZ;
                if (!guest.late && guest.wait >= guest.patience) {
                    guest.late = true;
                    this.combo = 0;
                    this.events.push({ type: 'late', side: guest.side, guest: guest.id });
                }
            }
            if (this.nextWave && this.time >= this.nextWave[0]) {
                const [, ...orders] = this.nextWave;
                const counts = new Map();
                for (const order of orders) {
                    const before = this.customers.length;
                    this._board(order);
                    const side = Math.sign(order);
                    if (this.customers.length > before) counts.set(side, (counts.get(side) || 0) + 1);
                }
                this.wave++;
                for (const [side, count] of counts) this.events.push({ type: 'arrive', side, count });
            }
        }

        pause() {
            if (this.state !== 'playing') return;
            this.state = 'paused';
            this.walking = this.pumping = false;
        }

        resume() {
            if (this.state === 'paused') this.state = 'playing';
        }

        _emit(type, x = this.x, side = 0) {
            this.events.push({ type, x, side });
        }

        _balance() {
            let weight = this.force + sideAt(this.x) + 2 * sideAt(this.bucketX);
            for (const customer of this.customers) weight += customer.side;
            this.balance = weight;
            const leak = Math.abs(weight) >= 3 ? Math.sign(weight) : 0;
            if (leak && leak !== this.leak) this._emit('leak', leak < 0 ? minX : maxX, leak);
            this.leak = leak;
        }

        canPump() {
            return this.state === 'playing' && this.holding !== 'bucket'
                && Math.abs(this.x - PUMP) <= REACH && this.water > 0;
        }

        hasMoreGuests() {
            return this.customers.length > 0 || !!this.nextWave || this.level.events.slice(this._event).some(e => e.type === 'tour');
        }

        dropX() {
            if (this.holding !== 'bucket') return 0;
            if (this.x <= stations.dropLeftMax) return stations.bucketLeft;
            if (this.x <= stations.dropCenterMax) return stations.bucketCenter;
            if (this.x >= stations.dropRightMin) return stations.bucketRight;
            return 0;
        }

        // The nearest station wins in the small overlap between adjacent counters.
        nearby() {
            const distance = x => Math.abs(x - this.x);
            let closest = null, reach = Math.min(REACH, distance(this.bucketX));
            for (const stove of this.stoves) {
                const d = distance(stove.dish.x);
                if (d <= reach) {
                    reach = d;
                    closest = stove;
                }
            }
            return closest;
        }

        perfectLeft(stove) {
            if (!stove.dish.bonus) return 0;
            if (stove.dish.method === 'grill') {
                return this.canFlip(stove) ? (this.flipEnd(stove) - stove.ticks) / HZ : 0;
            }
            if (stove.state !== 'ready' && stove.state !== 'mix') return 0;
            if (stove.dish.method === 'mix' && stove.state === 'ready') return 0;
            const end = Math.round((stove.dish.seconds + stove.dish.window) * HZ);
            return Math.max(0, end - stove.ticks) / HZ;
        }

        isPerfect(stove) {
            return stove.premium || this.perfectLeft(stove) > 0;
        }

        flipEnd(stove) {
            return Math.round((stove.dish.seconds * .45 + stove.dish.window) * HZ);
        }

        canFlip(stove) {
            return stove.dish.method === 'grill' && stove.state === 'cooking' && !stove.flipped &&
                stove.ticks >= Math.round(stove.dish.seconds * .45 * HZ) && stove.ticks < this.flipEnd(stove);
        }

        canCook(stove) {
            return this.customers.some(c => !c.pending && c.dish === stove.dish.id) ||
                (this.stoves.length === 1 && this.hasMoreGuests());
        }

        action() {
            if (this.state !== 'playing') return '';
            if (this.holding === 'bucket') return this.dropX() ? 'drop' : '';
            if (this.holding === 'ice') return this.nearby()?.dish.id === this.iceFor ? 'addIce' : '';
            if (this.holding) {
                const side = sideAt(this.x);
                return this.firstOrder(side, this.holding) ? 'serve' : '';
            }
            const stove = this.nearby();
            if (!stove) {
                if (Math.abs(this.x - this.bucketX) > REACH) return '';
                return this.iceFor ? 'scoop' : 'pickup';
            }
            if (stove.state === 'ice') return 'cancelIce';
            if (stove.state === 'cooking') return this.canFlip(stove) ? 'flip' : 'wait';
            if (stove.state === 'mix') return 'combine';
            if (stove.state === 'ready') {
                // A second portion can wait at the counter until another guest orders.
                if (stove.dish.method === 'batch' && !this.canCook(stove)) return '';
                return stove.dish.method === 'fry' ? 'lift' : 'take';
            }
            if (!this.canCook(stove)) return '';
            if (stove.dish.method === 'ice') return this.iceFor ? '' : 'prepIce';
            return 'cook';
        }

        firstOrder(side, dish) {
            // A tour can board before another passenger but order later.
            let first = null;
            for (const c of this.customers) {
                if (c.pending || c.side !== side || c.dish !== dish) continue;
                if (!first || c.ordered < first.ordered) first = c;
            }
            return first;
        }

        _serve() {
            const side = sideAt(this.x);
            // Oldest matching order on this side. A late order broke the chain on expiry.
            const guest = this.firstOrder(side, this.holding);
            this.customers.splice(this.customers.indexOf(guest), 1);
            const dish = this.config.menu.find(d => d.id === guest.dish);
            if (!guest.late) this.combo++;
            this.bestCombo = Math.max(this.bestCombo, this.combo);
            const bonus = !guest.late && this.combo >= 2 ? COMBO_BONUS : 0;
            const quality = this.perfect ? dish.bonus : 0;
            const amount = dish.price + quality + bonus;
            this.revenue += amount;
            this.served++;
            if (this.perfect) this.perfects++;
            this.events.push({ type: 'serve', x: this.x, side, guest: guest.id,
                index: this.customers.filter(c => c.side === side && c.id < guest.id).length,
                dish: dish.id, late: guest.late, bonus, quality, amount });
            this.holding = '';
            this.perfect = false;
        }

        act() {
            const action = this.action();
            if (!action || action === 'wait') return false;
            this.pumping = false;
            switch (action) {
                case 'prepIce':
                    this.iceFor = this.nearby().dish.id;
                    this.nearby().state = 'ice';
                    break;
                case 'cancelIce':
                    this.nearby().state = 'empty';
                    this.iceFor = '';
                    break;
                case 'scoop':
                    this.holding = 'ice';
                    break;
                case 'addIce':
                    this.iceFor = this.holding = '';
                    // Fall through to automatic preparation at the reserved counter.
                case 'cook': {
                    const stove = this.nearby();
                    stove.state = 'cooking';
                    this._emit('cook', stove.dish.x);
                    break;
                }
                case 'flip': {
                    const stove = this.nearby();
                    stove.flipped = stove.premium = true;
                    this._emit('turned', stove.dish.x);
                    break;
                }
                case 'combine': {
                    const stove = this.nearby();
                    stove.premium = this.isPerfect(stove);
                    stove.state = 'ready';
                    break;
                }
                case 'lift':
                case 'take': {
                    const stove = this.nearby();
                    this.holding = stove.dish.id;
                    this.perfect = this.isPerfect(stove);
                    if (--stove.portions > 0) break;
                    stove.state = 'empty';
                    stove.flipped = stove.premium = false;
                    stove.progress = stove.ticks = 0;
                    break;
                }
                case 'serve':
                    this._serve();
                    break;
                case 'pickup':
                    this.holding = 'bucket';
                    this.bucketX = this.x;
                    this._emit('pickup', this.x, sideAt(this.x));
                    break;
                case 'drop':
                    this.bucketX = this.dropX();
                    this.holding = '';
                    this._emit('drop', this.bucketX, sideAt(this.bucketX));
                    break;
            }
            this._balance();
            return true;
        }

        step(dt, { dir = 0, pump = false } = {}) {
            if (this.state !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
            this._remainder += dt * HZ;
            const direction = dir < 0 ? -1 : dir > 0 ? 1 : 0;
            while (this._remainder >= 1 - 1e-9 && this.state === 'playing') {
                this._remainder -= 1;
                this._tick(direction, pump);
            }
        }

        _tick(dir, pump) {
            this.time = ++this._ticks / HZ;
            const x = Math.max(minX, Math.min(maxX, this.x + dir * SPEED * STEP));
            this.walking = this.x !== x;
            this.x = x;
            if (dir) this.face = dir;
            if (this.holding === 'bucket') this.bucketX = x;

            for (const stove of this.stoves) {
                if (stove.state === 'empty' || stove.state === 'ice') continue;
                stove.ticks++;
                const required = Math.round(stove.dish.seconds * HZ);
                stove.progress = Math.min(1, stove.ticks / required);
                if (stove.dish.method === 'grill' && stove.ticks === Math.round(required * .45)) {
                    this.events.push({ type: 'flip', dish: stove.dish.id });
                }
                if (stove.ticks === required) {
                    stove.state = stove.dish.method === 'mix' ? 'mix' : 'ready';
                    stove.portions = stove.dish.method === 'batch' ? 2 : 1;
                    this.events.push({ type: 'ready', x: stove.dish.x, dish: stove.dish.id });
                }
            }
            this._conditions();
            this._orders();
            this._balance();
            const targetTilt = Math.max(-1, Math.min(1, this.balance / 4));
            this.tilt += (targetTilt - this.tilt) * (6 * STEP);
            const pumping = Boolean(pump && this.canPump());
            if (pumping && !this.pumping) this._emit('pump', PUMP);
            // While submerged, pumping buys time but cannot replace moving weight.
            if (this.leak) this.water += STEP / FLOOD_SECONDS * (pumping ? 0.2 : 1);
            else if (pumping) this.water -= STEP / DRAIN_SECONDS;
            this.water += this.rain * STEP;
            if (this.water <= 1e-9) this.water = 0;
            if (this.water >= 1 - 1e-9) this.water = 1;
            this.pumping = pumping && this.water > 0;

            if (this.water === 1 || this.time >= this.duration) {
                this.reason = this.water === 1 ? 'flood' : this.revenue < this.target ? 'quota' : '';
                this.state = this.reason ? 'lost' : 'won';
                this.walking = this.pumping = false;
                this._emit(this.state);
            }
        }
    }

    const api = Object.freeze({ Game, STEP, SPEED, stations, waterPercent, COMBO_BONUS, makeStove });
    root.FerryEngine = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
