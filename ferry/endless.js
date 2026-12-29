/* Endless voyages use the same deck, kitchen, passengers and hazards as the campaign. */
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports;
    const { Game, makeStove } = node ? require('./engine.js') : root.FerryEngine;
    const { recipes, regions, events } = node ? require('./levels.js') : root.FerryLevels;
    const rotation = ['soup','agei','sausage','tempura','snow','tea','squid','beef','shrimp','papaya','cake','cactus']
        .map(id => recipes.find(d => d.id === id));
    const slots = [408, 480, 552];
    const at = (recipe, slot) => ({ ...recipe, x: slots[slot] });
    const hazards = ['rain','wind','swell','tour','flare'];
    const lesson = '從魚丸湯、阿給開始。新菜會進駐空攤，撐到翻船，挑戰最高營收。';

    class EndlessGame extends Game {
        constructor(seed = 1) {
            super({ seed });
        }

        reset({ seed } = this.config) {
            this.endless = true;
            this._randomState = seed >>> 0;
            this.unlocked = 2;
            this._nextChange = 5;
            this._lastSale = 0;
            this._deferred = null;
            this._introduced = 1;
            this._lastSlot = 1;
            this._arrival = [6, -1];
            this._forecast = events.rain(28, 10, .022);
            this.tip = null;
            const level = {
                id: 0, name: '無盡模式', region: 0, port: regions[0], water: 0,
                duration: Infinity, target: Infinity, patience: 27, opening: [-1,2,-2,1],
            };
            super.reset({ level, seed: this._randomState, signature: '', lesson, menu: rotation.slice(0, 2).map(at) });
        }

        get nextWave() { return this._arrival; }
        get upcoming() { return this._forecast; }
        get pressure() { return Math.min(10, Math.floor(this.served / 6)); }

        // No draws during rendering or polling. Only admissions and simulated events advance the seed.
        _roll(n) {
            this._randomState = (Math.imul(this._randomState, 1664525) + 1013904223) >>> 0;
            return Math.floor(this._randomState / 4294967296 * n);
        }

        _freeSlot() {
            if (this.stoves.length < slots.length) return this.stoves.length;
            for (let i = 1; i <= slots.length; i++) {
                const slot = (this._lastSlot + i) % slots.length;
                const { dish, state } = this.stoves[slot];
                if (state !== 'empty' || this.holding === dish.id || this.iceFor === dish.id) continue;
                if (!this.customers.some(c => c.dish === dish.id)) return slot;
            }
            return -1;
        }

        _dishFor(id, order) {
            const { menu } = this.config;
            if (id < 5) return menu[Math.abs(order) - 1].id;
            // A busy counter keeps every old order, including pending tours and late guests.
            // Use the second serving of a batch before sending more orders elsewhere.
            const spare = this.stoves.findIndex(s => s.dish.method === 'batch' && s.state === 'ready' &&
                this.holding !== s.dish.id && !this.customers.some(c => c.dish === s.dish.id));
            if (spare >= 0) return menu[spare].id;
            const due = id >= this._nextChange;
            const slot = due ? this._freeSlot() : -1;
            if (slot !== -1) {
                const first = this.unlocked < rotation.length;
                const available = rotation.filter(d => !menu.some(item => item.id === d.id));
                const next = first ? rotation[this.unlocked++] : available[this._roll(available.length)];
                const dish = at(next, slot);
                menu[slot] = dish;
                this.stoves[slot] = makeStove(dish);
                this._lastSlot = slot;
                this._nextChange = id + 4;
                this.tip = { dish, first, until: this.time + (first ? 6 : 3) };
                this.events.push({ type: 'menu', dish: dish.id, slot, first });
                return dish.id;
            }
            // Let the oldest counters clear when a menu change is overdue.
            const index = due ? this._lastSlot : this._roll(menu.length);
            return menu[index].id;
        }

        _orders() {
            const arrive = this.time >= this._arrival[0];
            super._orders();
            if (!arrive) return;
            const rank = this.pressure;
            // Space out the next ferry when the deck is packed. A scheduled party still arrives.
            const crowd = Math.max(0, this.customers.length - 3);
            const gap = 5.4 - .19 * rank + this._roll(3) * .45 + crowd * 3.1;
            const weight = this.customers.reduce((total, guest) => total + guest.side, 0);
            const side = rank < 2 && Math.abs(weight) >= 2 ? -Math.sign(weight) : this._roll(2) ? 1 : -1;
            this._arrival = [Math.round((this.time + gap) * 100) / 100, side];
            if (!crowd && rank >= 2 && this._roll(12) < Math.min(4, rank - 1)) {
                this._arrival.push(this._roll(3) ? -side : side);
            }
        }

        _serve() {
            super._serve();
            this._lastSale = this.time;
            if (this._forecast.backlog && !this.warning) this._resumeRoute();
        }

        _resumeRoute() {
            const end = this.current ? this.current.at + this.current.duration : this.time;
            this._forecast = { ...this._deferred, at: Math.max(this._deferred.at, Math.ceil(end) + 6) };
            this._deferred = null;
        }

        _nextHazard(previous) {
            const rank = this.pressure;
            if (previous.type === 'wind' && !previous.reverse) {
                return { ...events.wind(previous.at + previous.duration, -previous.side, 6), reverse: true };
            }
            const pool = Math.min(hazards.length, 1 + Math.floor(this._nextId / 6));
            let type;
            if (this._introduced < pool) type = hazards[this._introduced++];
            else {
                const choices = hazards.slice(0, pool).filter(t => t !== previous.type);
                type = choices.length ? choices[this._roll(choices.length)] : 'rain';
            }
            const side = this._roll(2) ? 1 : -1;
            const time = previous.at + previous.duration + 15 - rank + this._roll(4);
            switch (type) {
                case 'rain': return events.rain(time, 10, .023 + .0015 * rank);
                case 'wind': return events.wind(time, side);
                case 'swell': return events.swell(time, side);
                case 'tour': return events.tour(time, side, 1, 2, 1);
                case 'flare': return events.flare(time, side);
            }
        }

        _conditions() {
            this.level.patience = 27 - Math.floor(.7 * this.pressure);
            // An unattended full boat would otherwise balance forever at the pump.
            // Keep announced waves. After a delivery the normal route resumes.
            if (this.time - this._lastSale >= 36 && !this._forecast.backlog && !this.warning) {
                const end = this.current ? this.current.at + this.current.duration : 0;
                const at = Math.max(end, Math.ceil(this.time) + 5);
                const side = this.balance - this.force < 0 ? -1 : 1;
                this._deferred = this._forecast;
                this._forecast = { ...events.swell(at, side), duration: 6, backlog: true };
            }
            super._conditions();
            if (this.current !== this._forecast) return;
            const event = this.current;
            if (event.type === 'tour') this._arrival[0] = Math.max(this._arrival[0], event.at + 13);
            this.level.region = hazards.indexOf(event.type) + 1;
            this.level.port = regions[this.level.region];
            if (event.backlog) this._resumeRoute();
            else this._forecast = this._nextHazard(event);
        }
    }

    const api = Object.freeze({ EndlessGame });
    root.FerryEndless = api;
    if (node) module.exports = api;
})(globalThis);
