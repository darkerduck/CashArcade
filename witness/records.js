import { LIMIT, openBook, possible } from './engine.js';
import { stories } from './cases.js';
import { mystery } from './random.js';

export const KEY = 'casharcade-witness-v1';
const integer = (v, max = 1e9) => Number.isInteger(v) && v >= 0 && v <= max;
function restore(file, saved) {
    const book = openBook();
    if (!saved || !Array.isArray(saved.heard) ||
        saved.heard.length > LIMIT || new Set(saved.heard).size !== saved.heard.length ||
        !saved.heard.every(i => integer(i, file.traces.length - 1))) return book;
    book.heard = [...saved.heard];
    const keep = (list, items) => Array.isArray(list) ? items.filter(i => list.includes(i)) : [];
    book.cited = keep(saved.cited, book.heard);
    book.crossed = keep(saved.crossed, possible(file));
    if (integer(saved.person, file.people.length - 1)) book.person = saved.person;
    if (integer(saved.method, file.methods.length - 1)) book.method = saved.method;
    book.mistakes = integer(saved.mistakes) ? saved.mistakes : 0;
    book.hinted = saved.hinted === true;
    return book;
}
export class Records {
    constructor(store) {
        this.stars = stories.map(() => 0);
        this.drafts = {};
        this.count = 0;
        this.perfect = 0;
        this.latest = 0;
        this.random = null;
        this.warning = false;
        try {
            this.store = store ?? globalThis.localStorage;
            const raw = this.store.getItem(KEY);
            if (raw === null) return;
            const d = JSON.parse(raw);
            if (d?.version !== 1 || !Array.isArray(d.stars)) throw Error('unknown record');
            for (const file of stories) {
                const i = file.index;
                if (integer(d.stars[i], 3)) this.stars[i] = d.stars[i];
                if (d.drafts?.[i]) this.drafts[i] = restore(file, d.drafts[i]);
                if (!this.stars[i]) break;
            }
            this.latest = this.unlocked(d.latest) ? d.latest : this.next;
            if (integer(d.seed, 4294967295)) {
                this.random = mystery(d.seed);
                this.drafts.random = restore(this.random, d.drafts?.random);
            }
            if (integer(d.count)) this.count = d.count;
            if (integer(d.perfect, this.count)) this.perfect = d.perfect;
        } catch { this.warning = true; }
    }
    get total() { return this.stars.reduce((a,b)=>a+b,0); }
    get solved() { return this.stars.filter(Boolean).length; }
    get next() { return Math.min(this.stars.length - 1, this.solved); }
    unlocked(i) { return integer(i, this.next); }
    save() {
        if (this.warning) return;
        try {
            this.store.setItem(KEY, JSON.stringify({
                version:1, stars:this.stars, drafts:this.drafts, latest:this.latest,
                seed:this.random?.seed, count:this.count, perfect:this.perfect
            }));
        } catch { this.warning = true; }
    }
    newRandom(seed) {
        this.random = mystery(seed);
        this.drafts.random = openBook();
        this.save();
        return this.random;
    }
    play(file, restart = false) {
        if (file.index != null) {
            if (!this.unlocked(file.index)) throw Error('尚未解鎖');
            this.latest = file.index;
        } else if (file !== this.random) throw Error('案件已結束');
        const slot = file.index ?? 'random';
        if (!this.drafts[slot] || restart) this.drafts[slot] = openBook();
        this.save();
        return this.drafts[slot];
    }
    finish(file, stars) {
        const i = file.index;
        if (!this.drafts[i ?? 'random'] || !integer(stars, 3) || !stars) return;
        if (i == null) {
            if (file !== this.random) return;
            this.random = null;
            this.count++;
            if (stars === 3) this.perfect++;
        } else {
            this.stars[i] = Math.max(this.stars[i], stars);
            this.latest = this.next;
        }
        delete this.drafts[i ?? 'random'];
        this.save();
    }
}
