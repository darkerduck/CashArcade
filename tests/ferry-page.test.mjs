import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const path = file => new URL('../ferry/' + file, import.meta.url);
const read = file => readFileSync(path(file), 'utf8');
const html = read('index.html');
const controller = read('game.js');

test('the stand-alone page loads the official SDK and local gate before the controller with labeled controls', () => {
    const sources = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(sources.filter(src => src.startsWith('https:')), ['https://linkincash.cc/arcade/sdk/v1.js']);
    for (const src of sources.filter(src => src.startsWith('.'))) assert.ok(existsSync(path(src)), src);
    assert.match(sources.at(-2), /payment-gate/);
    assert.match(sources.at(-1), /^\.\/game\.js\?v=\d+$/);
    assert.match(html, /失敗後再來一局/);
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [, id] of controller.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /id="retry"[^>]*>再來一次/);
    assert.match(html, /id="theme-toggle"/);
    assert.doesNotMatch(html + controller, /減少動態|完整動態|id="motion"|casharcade-ferry-motion/);
});

const flush = () => new Promise(resolve => setImmediate(resolve));
const KEY = 'casharcade-ferry-shift-v1';
function memory() {
    const map = new Map();
    return { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) };
}
// Keep the progress-only fixtures independent of the shift journal.
function page(storage, dishes = [], systemReduced = false, opts = {}) {
    const shifts = opts.storage || memory();
    const local = {
        getItem(k) {
            if (k === KEY) return shifts.getItem(k);
            if (!storage) throw Error('No progress storage');
            return storage.getItem(k);
        },
        setItem(k,v) {
            if (k === KEY) return shifts.setItem(k,v);
            if (!storage?.setItem) throw Error('No progress storage');
            storage.setItem(k,v);
        },
    };
    const attempts = [], listeners = {};
    const arcade = {
        handshake: async () => opts.handshake || { origin:'https://darkerduck.github.io', unlock_description:'失敗後再來一局' },
        on: (key, fn) => { listeners[key] = fn; },
        unlock() {
            return new Promise((resolve, reject) => {
                attempts.push({resolve, reject});
                if (!opts.manual) resolve({credit_status:'consumed'});
            });
        },
        cancel() { attempts.at(-1).reject({code:'cancelled'}); },
    };
    let frame, game, now = 100;
    const motion = { matches: systemReduced, addEventListener(_name, fn) { this.change = fn; } };
    const elements = new Map();
    function target(id) {
        const listeners = {};
        const classes = new Set();
        return {
            id, dataset: {}, style: {}, textContent: '', children: [],
            setAttribute(key, value) { this[key] = value; },
            removeAttribute(key) { delete this[key]; },
            replaceChildren(...children) { this.children = children; },
            append(...children) { this.children.push(...children); },
            close() { this.open = false; this.fire('close'); },
            classList: {
                add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c),
                toggle: (c, on) => on ? classes.add(c) : classes.delete(c),
            },
            focus() { document.activeElement = this; },
            showModal() { this.open = true; },
            setPointerCapture() {},
            addEventListener(name, fn) { (listeners[name] ||= []).push(fn); },
            fire(name, e = {}) {
                for (const fn of listeners[name] || []) fn({ button: 0, preventDefault() {}, ...e });
            },
        };
    }
    function get(id) {
        if (!elements.has(id)) elements.set(id, target(id));
        return elements.get(id);
    }
    const document = {
        ...target(), documentElement: get('root'), getElementById: get, querySelector: get, createElement: target,
        querySelectorAll: selector => selector === '.control' ? ['left', 'right', 'act', 'pump'].map(get) : [],
    };
    const window = target();
    window.CashLinkArcade = { create({publishableKey}) { assert.equal(publishableKey, 'clgame_71oOL8zb4zPuCUYIWFWFhsxgz3l6rngqJtngkYlkUGTA5Vyy'); return arcade; } };
    const scope = vm.createContext({
        window, document, URL, localStorage: local, sessionStorage: opts.backup, HTMLButtonElement: class {}, HTMLAnchorElement: class {},
        requestAnimationFrame: fn => { frame = fn; }, matchMedia: () => motion,
        FerryRenderer: { drawTitle() {}, create: () => ({ clear() {}, notice() {}, render(g) { game = g; } }) },
    });
    for (const file of ['../audio.js', '../music.js', 'score.js', 'levels.js', 'engine.js', 'endless.js', 'storage.js', 'shift.js', 'payment-gate.js']) {
        vm.runInContext(read(file), scope);
    }
    scope.CashArcadeAudio = window.CashArcadeAudio;
    if (dishes.length) {
        const { options } = scope.FerryLevels;
        scope.FerryLevels = { ...scope.FerryLevels, options: () => options(dishes) };
    }
    vm.runInContext(controller, scope);
    function tick(ms) {
        do {
            const dt = Math.min(100, ms);
            frame(now += dt);
            ms -= dt;
        } while (ms > 0);
    }
    const click = id => get(id).fire('click', { detail: 1 });
    const down = (id, pointerId) => get(id).fire('pointerdown', { pointerId });
    const key = (code, repeat = false) => window.fire('keydown', { code, repeat, target: document.activeElement });
    if (!opts.bootOnly) {
        click('start');
        if (get('route').open) click('depart');
    }
    tick(0);
    return { window, document, motion, attempts, listeners, shifts, scope, get game() { return game; }, get, tick, click, down, key };
}

test('repeating Space does not take the soup, a second pointer can deliver while running', () => {
    const { window, game, get, tick, key, down, click } = page();
    key('Space');
    tick(3000);
    key('Space', true);
    assert.equal(game.stoves[0].state, 'ready');
    window.fire('keyup', { code: 'Space' });
    down('act', 12);
    window.fire('pointerup', { pointerId: 12 });
    down('left', 7);
    tick(1000);
    down('act', 12);
    window.fire('pointerup', { pointerId: 12 });
    click('act');
    assert.equal(game.revenue, 50);
    assert.equal(get('money').textContent, '$50');
    const x = game.x;
    tick(100);
    assert.ok(game.x < x);
    window.fire('pointercancel', { pointerId: 7 });
    tick(500);
    assert.equal(game.walking, false);
    assert.equal(get('left').classList.contains('pressed'), false);
});

test('the guide freezes time, losing focus keeps it paused, and resuming clears held input', () => {
    const { window, document, game, get, tick, key, click } = page();
    key('KeyD');
    tick(200);
    const x = game.x;
    click('help');
    tick(1000);
    assert.equal(game.state, 'paused');
    window.fire('blur');
    get('guide').open = false;
    get('guide').fire('close');
    tick(1500);
    assert.equal(game.time, .2);
    click('resume');
    tick(800);
    assert.equal(game.state, 'playing');
    assert.equal(game.x, x);
    click('sound');
    assert.equal(document.activeElement, get('scene'));
    key('Space');
    assert.equal(game.stoves[0].state, 'cooking');
    document.hidden = true;
    document.fire('visibilitychange');
    assert.equal(game.state, 'paused');
});

test('a single retry during the capsize starts a clean shift, then a quota loss can also retry', async () => {
    const { game, get, tick, key, click } = page();
    key('ArrowLeft');
    tick(19000); await flush();
    assert.equal(game.state, 'lost');
    assert.match(get('outcome').textContent, /翻船/);
    assert.match(get('detail').textContent, /左舷過重進水.*100%/);
    assert.equal(get('end-water').textContent, '100%');
    click('retry'); await flush();
    tick(0);
    assert.equal(game.state, 'playing');
    assert.equal(get('clock').textContent, '1:30');
    assert.equal(get('percent').textContent, '0%');
    assert.equal(get('machine').classList.contains('capsized'), false);
    tick(90000);
    assert.match(get('outcome').textContent, /營收/);
    key('KeyR'); await flush();
    assert.equal(game.state, 'playing');
    assert.equal(game.time, 0);
    assert.equal(get('money').textContent, '$0');
});

test('the first region previews five nights and keeps later nights locked', () => {
    const { click, game, get, tick } = page();
    click('pause');
    click('select-night');
    const nights = get('nights').children;
    assert.equal(nights.length, 5);
    assert.deepEqual(nights.map(n => n.disabled), [false, true, true, true, true]);
    assert.equal(get('signature').hidden, true);
    assert.equal(get('goals').children.length, 3);
    assert.match(get('menu').textContent, /魚丸湯/);
    assert.doesNotMatch(get('menu').textContent, /阿給/);
    nights[4].fire('click');
    click('depart');
    assert.equal(game.level.id, 1);
    assert.equal(game.state, 'playing');
    tick(0);
    tick(90000);
    assert.equal(get('change').hidden, true);
    assert.equal(get('next').hidden, true);
    assert.ok(get('save-warning').textContent);
});

test('fixture menu can change at prep, a single retry immediately keeps the selected special', async () => {
    const mock = ['A', 'B'].map(id => ({ id, name: '試菜' + id, seconds: 2, price: 65, bonus: 0 }));
    const storage = { getItem: () => JSON.stringify({ version: 1, records: [{ clear: true }] }) };
    const { click, game, get, tick } = page(storage, mock);
    assert.equal(game.level.id, 2);
    assert.equal(game.config.signature, 'A');
    tick(90000); await flush();
    assert.equal(game.state, 'lost');
    assert.equal(get('change').hidden, false);
    click('change');
    assert.equal(get('route').open, true);
    assert.equal(get('signature').hidden, false);
    assert.equal(get('special').value, 'A');
    get('special').value = 'B';
    click('depart'); await flush();
    assert.equal(game.config.signature, 'B');
    assert.equal(game.config.menu.map(item => item.id).join(','), 'soup,agei,B');
    get('special').value = 'A';
    tick(0);
    tick(10000);
    assert.equal(game.customers[4].dish, 'B');
    tick(80000); await flush();
    click('retry'); await flush();
    const opening = game.customers;
    click('retry'); await flush();
    assert.equal(game.customers, opening);
    assert.equal(game.time, 0);
    assert.equal(game.state, 'playing');
    assert.equal(game.config.signature, 'B');
    assert.equal(get('route').open, false);
    click('pause');
    click('select-night');
    assert.equal(get('special').value, 'B');
    get('special').value = 'A';
    click('depart'); await flush();
    assert.equal(game.config.signature, 'A');
    assert.equal(game.level.id, 2);
});

function campaignPage(clears, signature, systemReduced) {
    let json = JSON.stringify({ version: 1, signature, records: Array(clears).fill({ clear: true }) });
    return page({ getItem(key) { return key === 'casharcade-ferry-v1' ? json : null; }, setItem(_key, text) { json = text; } }, [], systemReduced);
}

test('night 27 retains both local dishes through retry and an explicit sausage to soup change', async () => {
    const { click, game, get, tick } = campaignPage(26, 'sausage');
    const menu = () => game.config.menu.map(d => d.id).join(',');
    assert.equal(menu(), 'cactus,cake,sausage');
    tick(6100);
    assert.match(get('forecast').textContent, /右舷煙火/);
    assert.ok(get('port').children.some(row => row.children[0].textContent.includes('烤香腸')));
    const onSide = side => get(side).children.map(row => row.children[0].textContent).join(' ');
    assert.match(onSide('port'), /仙人掌冰/);
    tick(4000);
    assert.doesNotMatch(onSide('port'), /仙人掌冰/);
    assert.match(onSide('starboard'), /仙人掌冰 ×3/);
    assert.match(get('lean').textContent, /右舷偏重/);
    tick(80000); await flush();
    assert.equal(game.state, 'lost');
    const firstConfig = game.config;
    click('retry'); await flush();
    assert.equal(game.config, firstConfig);
    assert.equal(game.state, 'playing');
    assert.equal(get('route').open, false);
    tick(0);
    tick(90000); await flush();
    click('change');
    assert.equal(get('route').open, true);
    assert.equal(get('ports').children.length, 6);
    assert.equal(get('nights').children[1]['aria-pressed'], 'true');
    assert.equal(get('special').value, 'sausage');
    assert.equal(get('special').children.length, 10);
    assert.match(get('menu').textContent, /仙人掌冰.*黑糖糕/);
    get('special').value = 'soup';
    get('special').fire('change');
    click('depart'); await flush();
    assert.equal(game.level.id, 27);
    assert.equal(menu(), 'cactus,cake,soup');
    assert.equal(game.target, firstConfig.level.target);
    tick(0);
    tick(6100);
    assert.match(onSide('port'), /魚丸湯/);
    click('pause');
    click('select-night');
    get('ports').children[0].fire('click');
    assert.match(get('special-info').textContent, /魚丸湯是當地菜/);
    assert.ok(get('special').children.every(opt => !['soup','agei'].includes(opt.value)));
    get('ports').children[5].fire('click');
    assert.equal(get('special').value, 'soup');
});

test('older five-night saves start in Keelung, only two regions and valid recipes are selectable', () => {
    const { click, game, get } = campaignPage(5, 'cactus');
    assert.equal(game.level.id, 6);
    assert.equal(game.config.signature, 'soup');
    click('pause');
    click('select-night');
    assert.deepEqual(get('ports').children.map(b => b.disabled), [false, false, true, true, true, true]);
    assert.equal(get('special').children.map(opt => opt.value).join(), 'soup,agei');
    get('ports').children[5].fire('click');
    get('nights').children[4].fire('click');
    get('special').value = 'sausage';
    click('depart');
    assert.equal(game.level.id, 6);
    assert.equal(game.config.signature, 'soup');
});

test('the fifth checkout opens a fresh endless run without passing campaign choices or totals', () => {
    const p = campaignPage(4, '');
    assert.equal(p.get('endless').hidden, true);
    p.click('endless');
    assert.equal(p.game.level.id, 5);
    const nights = JSON.parse(readFileSync(new URL('./ferry-replays.json', import.meta.url), 'utf8'));
    for (const cmd of nights[4].keys.split(' ')) {
        if (/^[LRWP]/.test(cmd)) {
            const code = { L: 'ArrowLeft', R: 'ArrowRight', P: 'ArrowDown' }[cmd[0]];
            if (code) p.key(code);
            p.tick(Number(cmd.slice(1)) * 1000 / 120);
            if (code) p.window.fire('keyup', { code });
        } else {
            p.key('Space');
            p.window.fire('keyup', { code: 'Space' });
        }
    }
    assert.equal(p.game.state, 'won');
    assert.equal(p.get('challenge').hidden, false);
    assert.equal(p.get('next').textContent, '前往基隆');
    p.click('challenge');
    assert.equal(p.game.endless, true);
    assert.equal(p.game.revenue, 0);
    assert.equal(p.game.unlocked, 2);
    assert.equal(p.get('clock').textContent, '0:00');
    assert.equal(p.get('machine').dataset.mode, 'endless');
});

test('a held pump and double retry cannot carry input, progress, queued hazards or duplicate the receipt', async () => {
    let json = JSON.stringify({ version: 1, signature: 'sausage', records: Array(30).fill({ clear: true }) });
    let saves = 0;
    const p = page({
        getItem(key) { if (key === 'casharcade-ferry-v1') return json; },
        setItem(_key, next) { json = next; saves++; },
    });
    p.click('pause');
    p.click('home');
    assert.equal(p.get('endless').hidden, false);
    p.click('endless');
    p.tick(0);
    assert.equal(p.game.config.signature, '');
    assert.equal(p.game.config.menu.map(d => d.id).join(), 'soup,agei');
    p.down('right', 1);
    p.tick(550);
    p.window.fire('pointerup', { pointerId: 1 });
    p.tick(31000);
    p.down('pump', 2);
    p.tick(100);
    assert.equal(p.game.pumping, true);
    p.click('help');
    assert.equal(p.game.state, 'paused');
    assert.equal(p.get('records').hidden, false);
    assert.equal(p.get('endless-rule').hidden, false);
    assert.equal(p.get('campaign-rule').hidden, true);
    assert.equal(p.get('best-results').children.length, 5);
    assert.equal(p.get('change').hidden, true);
    assert.equal(saves, 0);
    p.tick(50000);
    p.get('guide').close();
    p.tick(0);
    assert.equal(p.game.time, 31.65);
    p.down('pump', 3);
    p.tick(130000); await flush();
    assert.equal(p.game.reason, 'flood');
    assert.equal(p.get('pump').classList.contains('pressed'), false);
    assert.equal(saves, 1);
    const best = JSON.parse(json).best;
    assert.equal(best.time, Math.floor(p.game.time));
    assert.equal(p.get('best-results').children[2].className, 'record');
    assert.equal(p.get('result-stars').hidden, true);
    assert.equal(p.get('next').hidden, true);
    p.tick(4000);
    assert.equal(saves, 1);
    p.click('retry'); await flush();
    const run = p.game;
    p.click('retry'); await flush();
    assert.equal(p.game, run);
    assert.equal(p.get('route').open, false);
    assert.equal(p.game.state, 'playing');
    assert.equal(p.game.time, 0);
    assert.equal(p.game.water, 0);
    assert.equal(p.game.holding, '');
    assert.equal(p.game.current, null);
    assert.equal(p.game.warning, null);
    assert.equal(p.game.unlocked, 2);
    assert.equal(p.game.customers.length, 4);
    p.tick(0);
    p.tick(29500);
    assert.ok(p.game.water > 0);
    assert.equal(p.game.pumping, false);
    p.tick(50000);
    assert.equal(p.game.state, 'lost');
    assert.equal(saves, 1);
    assert.deepEqual(JSON.parse(json).best, best);
    assert.ok(p.get('best-results').children.every(c => c.className !== 'record'));
    p.key('KeyR'); await flush();
    assert.equal(p.game.state, 'playing');
    p.click('pause');
    p.click('select-night');
    assert.match(p.get('night-title').textContent, /30/);
    assert.equal(p.get('special').value, 'sausage');
    p.click('depart'); await flush();
    assert.equal(p.game.level.id, 30);
    assert.equal(p.get('machine').dataset.mode, 'campaign');
    assert.equal(p.get('clock').textContent, '1:30');
    p.click('pause');
    assert.equal(p.get('records').hidden, true);
    assert.equal(p.get('night-summary').hidden, false);
    assert.equal(JSON.parse(json).records.length, 30);
});

test('only the records actually broken are marked on the endless receipt', () => {
    let json = JSON.stringify({ version: 1, signature: 'soup', records: Array(5).fill({ clear: true }),
        best: { revenue: 940, served: 0, time: 180, bestCombo: 8, perfects: 0 } });
    const p = page({
        getItem(key) { if (key === 'casharcade-ferry-v1') return json; },
        setItem(_key, next) { json = next; },
    });
    p.click('pause');
    p.click('home');
    assert.equal(p.get('high-score').textContent, '最高 $940');
    p.click('endless');
    p.tick(0);
    p.down('act', 2);
    p.window.fire('pointerup', { pointerId: 2 });
    p.tick(3700);
    p.down('act', 2);
    p.window.fire('pointerup', { pointerId: 2 });
    p.down('right', 1);
    p.tick(1000);
    p.down('act', 2);
    p.window.fire('pointerup', { pointerId: 2 });
    p.window.fire('pointerup', { pointerId: 1 });
    assert.equal(p.game.revenue, 90);
    p.tick(160000);
    assert.equal(p.game.state, 'lost');
    const rows = p.get('best-results').children;
    assert.equal(rows.map(r => r.className).join(), ',record,,,record');
    assert.equal(rows[0].children[1].textContent, '$90');
    assert.equal(rows[0].children[2].textContent, '$940');
    assert.deepEqual(JSON.parse(json).best, { revenue: 940, served: 1, time: 180, bestCombo: 8, perfects: 1 });
});

test('settings pause a running shift, release input and remember all preferences separately', () => {
    const saved = new Map();
    const storage = { getItem: k => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
    const p = page(storage);
    assert.equal(p.get('music-volume').value, '65');
    p.down('right', 7);
    p.tick(250);
    p.click('preferences');
    const at = p.game.time, x = p.game.x;
    assert.equal(p.game.state, 'paused');
    assert.equal(p.get('settings').open, true);
    p.tick(7000);
    p.key('Space');
    p.key('KeyP');
    assert.equal(p.game.time, at);
    p.click('music-toggle');
    assert.equal(p.get('sound')['aria-pressed'], 'true');
    p.get('music-volume').value = '35';
    p.get('music-volume').fire('input');
    p.click('theme-toggle');
    p.get('settings').close();
    p.tick(500);
    assert.equal(p.game.state, 'playing');
    assert.equal(p.game.x, x);
    p.click('sound');
    assert.equal(saved.get('casharcade-ferry-sound-muted'), '1');
    assert.equal(saved.get('casharcade-ferry-music-muted'), '1');
    assert.equal(saved.get('casharcade-ferry-music-volume'), '0.35');
    assert.equal(saved.get('casharcade-theme'), 'light');
    const q = page(storage);
    assert.equal(q.get('music-toggle')['aria-pressed'], 'false');
    assert.equal(q.get('sound')['aria-pressed'], 'false');
    assert.equal(q.get('music-volume-value').textContent, '35%');
    assert.equal(q.get('root').dataset.theme, 'light');
});

test('motion follows the system only and ignores a preference saved by an older version', () => {
    for (const old of ['reduce', 'full']) for (const matches of [false, true]) {
        const written = [];
        const p = page({ getItem: key => key === 'casharcade-ferry-motion' ? old : null, setItem: key => written.push(key) }, [], matches);
        const reduced = () => p.get('machine').classList.contains('reduced');
        assert.equal(reduced(), matches);
        p.motion.matches = !matches;
        p.motion.change();
        assert.equal(reduced(), !matches);
        assert.ok(!written.includes('casharcade-ferry-motion'));
    }
});

test('closing settings after blur or manual pause keeps the shift paused even without storage or audio', () => {
    const p = page();
    p.click('preferences');
    p.window.fire('blur');
    p.get('settings').close();
    assert.equal(p.game.state, 'paused');
    p.click('preferences');
    p.click('music-toggle');
    p.click('theme-toggle');
    p.get('settings').close();
    assert.equal(p.game.state, 'paused');
    p.click('resume');
    p.tick(1000);
    assert.ok(p.game.time > 0);
});

test('the title previews the next campaign port after an endless run', () => {
    const p = campaignPage(29, 'squid');
    p.click('pause');
    p.click('home');
    p.click('endless');
    assert.equal(p.game.level.port.short, '淡水');
    p.click('pause');
    p.click('home');
    p.click('preferences');
    assert.match(p.get('preview-track').textContent, /^澎湖.*待命/);
    p.get('settings').close();
    assert.equal(p.game.state, 'ready');
});

test('night 30 shows the flip timer during a leak and the fireworks, including reduced motion', () => {
    const p = campaignPage(29, 'squid', true);
    assert.ok(p.get('machine').classList.contains('reduced'));
    p.tick(0);
    p.key('ArrowRight');
    p.tick(292);
    p.window.fire('keyup', { code: 'ArrowRight' });
    p.tick(5750);
    p.key('Space');
    p.window.fire('keyup', { code: 'Space' });
    p.tick(1850);
    assert.equal(p.get('forecast').textContent, '右舷煙火升空');
    assert.equal(p.get('lean').textContent, '右舷進水！');
    assert.equal(p.get('flip-cue').hidden, false);
    assert.match(p.get('flip-cue').textContent, /翻面 1\.4 秒/);
    assert.ok(p.get('starboard').children.length);
    assert.ok(p.get('port').children.length);
    assert.ok(p.get('water').classList.contains('danger'));
    p.key('Space');
    assert.equal(p.get('flip-cue').hidden, true);
    assert.equal(p.game.stoves[2].flipped, true);
    p.tick(7700);
    assert.equal(p.get('forecast').textContent, '左舷煙火升空');
});

const journal = p => JSON.parse(p.shifts.getItem(KEY));
const reload = (p, storage, opts = {}) => page(storage, [], false,
    { storage:p.shifts, manual:true, bootOnly:true, ...opts });

test('only the resolved consumed order starts a shift, even with keyboard repeats and duplicate callbacks', async () => {
    const p = page(memory(), [], false, { manual:true });
    await flush();
    p.click('pause');
    p.click('resume');
    p.click('pause');
    p.click('retry');
    p.tick(0);
    p.tick(90000);
    assert.equal(journal(p).phase, 'lost');
    assert.equal(p.attempts.length, 0);
    p.key('KeyR', true);
    assert.equal(p.attempts.length, 0);
    p.key('KeyR');
    p.click('retry');
    p.key('Enter');
    p.key('Space');
    p.click('recover');
    assert.equal(p.attempts.length, 1);
    p.listeners.payment_status({credit_status:'available'});
    p.listeners.unlocked({credit_status:'consumed'});
    assert.equal(p.game.state, 'lost');
    p.attempts[0].resolve({credit_status:'available'});
    await flush();
    assert.equal(p.game.state, 'lost');
    p.click('payment-close');
    p.key('Space');
    p.attempts[1].resolve({credit_status:'consumed'});
    await flush();
    assert.equal(p.game.state, 'playing');
    assert.equal(journal(p).phase, 'active');
    p.click('pause');
    p.key('Enter');
    p.click('pause');
    p.click('retry');
    assert.equal(p.game.state, 'playing');
    assert.equal(p.attempts.length, 2);
});

test('popup fallback only links to CashLink, and cancel or network errors retain the locked shift', async () => {
    const p = page(memory(), [], false, { manual:true });
    await flush();
    p.tick(90000);
    p.key('Enter');
    const checkoutUrl = 'https://linkincash.cc/arcade/checkout/abc-123#order=sample';
    p.listeners.popup_blocked({checkoutUrl});
    p.attempts[0].reject({code:'popup_blocked', checkoutUrl});
    await flush();
    assert.equal(p.get('checkout').href, checkoutUrl);
    assert.doesNotMatch(p.shifts.getItem(KEY), /order=|checkout/);
    p.click('recover');
    p.attempts[1].reject({code:'popup_blocked', checkoutUrl:'https://example.org/arcade/checkout/abc-123#x'});
    await flush();
    assert.equal(p.get('checkout').hidden, true);
    assert.equal(p.get('checkout').href, undefined);
    p.click('recover');
    p.click('payment-close');
    await flush();
    assert.match(p.get('payment-status').textContent, /取消/);
    p.click('recover');
    p.attempts[3].reject(new TypeError('network'));
    await flush();
    assert.match(p.get('payment-status').textContent, /連線/);
    assert.equal(journal(p).phase, 'pending');
    assert.equal(p.game.state, 'lost');
    p.click('payment-close');
    p.click('home');
    p.click('start');
    assert.equal(p.attempts.length, 4);
    assert.equal(p.get('payment').open, true);
});

test('a loss survives home and reload, changing mode is gated and endless resumes from the exact paid deck', async () => {
    const progress = memory();
    progress.setItem('casharcade-ferry-v1', JSON.stringify({version:1, signature:'soup', records:Array(5).fill({clear:true})}));
    const p = page(progress);
    p.tick(90000);
    p.click('home');
    p.click('choose');
    p.click('route-close');
    assert.equal(p.attempts.length, 0);
    assert.equal(journal(p).phase, 'lost');
    const q = reload(p, progress);
    await flush();
    q.click('endless');
    assert.equal(q.attempts.length, 1);
    assert.equal(q.game.state, 'ready');
    const seed = journal(q).trip.seed;
    q.attempts[0].resolve({credit_status:'consumed'});
    await flush();
    q.tick(0);
    q.tick(30000);
    q.window.fire('pagehide');
    assert.equal(q.game.state, 'paused');
    const r = reload(q, progress);
    await flush();
    assert.equal(r.game.state, 'paused');
    assert.equal(r.game.config.seed, seed);
    assert.equal(r.game.time, q.game.time);
    assert.equal(r.game.current.type, 'rain');
    assert.equal(r.game._randomState, q.game._randomState);
    assert.equal(JSON.stringify(r.game.customers), JSON.stringify(q.game.customers));
    assert.equal(JSON.stringify(r.game.stoves), JSON.stringify(q.game.stoves));
    r.click('resume');
    r.tick(0);
    r.tick(140000);
    assert.equal(r.game.reason, 'flood');
    assert.equal(journal(r).phase, 'lost');
    r.click('select-night');
    assert.equal(r.attempts.length, 0);
    r.get('special').value = 'agei';
    r.click('depart');
    assert.equal(r.attempts.length, 1);
    assert.equal(r.game.state, 'lost');
    const s = reload(r, progress);
    await flush();
    assert.equal(s.attempts.length, 0);
    assert.equal(s.get('payment').open, true);
    s.click('recover');
    s.attempts[0].resolve({credit_status:'consumed'});
    await flush();
    assert.equal(s.game.level.id, 6);
    assert.equal(s.game.config.signature, 'agei');
    assert.equal(s.game.state, 'playing');
    s.tick(0);
    s.tick(1800);
    s.click('pause');
    const t = reload(s, progress);
    assert.equal(t.game.state, 'paused');
    assert.equal(t.game.time, s.game.time);
    t.click('resume');
    assert.equal(t.game.state, 'playing');
    assert.equal(t.attempts.length, 0);
});

test('an interrupted save after consumption recovers from the session without a second unlock', async () => {
    const backup = memory(), storage = memory(), progress = memory();
    const write = storage.setItem;
    const p = page(progress, [], false, { manual:true, storage, backup });
    await flush();
    p.tick(90000);
    p.click('retry');
    storage.setItem = () => { throw Error('disk full'); };
    p.attempts[0].resolve({credit_status:'consumed'});
    await flush();
    assert.equal(p.game.state, 'lost');
    assert.match(p.get('payment-status').textContent, /付款已確認/);
    storage.setItem = write;
    const q = reload(p, progress, { backup });
    await flush();
    assert.equal(q.get('recover').textContent, '繼續開攤');
    q.click('recover');
    assert.equal(q.game.state, 'playing');
    assert.equal(q.attempts.length, 0);
    assert.equal(journal(q).phase, 'active');
});

test('do not charge when another tab has updated the record, saving fails or handshake disagrees', async () => {
    const progress = memory();
    const p = page(progress, [], false, {manual:true});
    p.tick(90000);
    const stale = reload(p, progress);
    const wrong = reload(p, progress, {handshake:{origin:'https://darkerduck.github.io', unlock_description:'unrelated'}});
    await flush();
    wrong.click('choose');
    wrong.click('depart');
    await flush();
    assert.equal(wrong.attempts.length, 0);
    assert.match(wrong.get('payment-status').textContent, /不符/);
    stale.click('choose');
    stale.click('depart');
    assert.equal(stale.attempts.length, 0);
    assert.match(stale.get('payment-status').textContent, /其他分頁/);
    const q = reload(wrong, progress);
    await flush();
    q.shifts.setItem = () => { throw Error('storage unavailable'); };
    q.click('recover');
    await flush();
    assert.equal(q.attempts.length, 0);
    assert.match(q.get('payment-status').textContent, /保存/);
});

test('saving and restoring throughout 30 routes and a long endless voyage preserves all deliveries', () => {
    const { FerryShift, FerryEngine, FerryLevels, FerryEndless } = page(memory(), [], false, {bootOnly:true}).scope;
    const routes = JSON.parse(readFileSync(new URL('./ferry-replays.json', import.meta.url), 'utf8'));
    const endless = JSON.parse(readFileSync(new URL('./ferry-endless-replay.json', import.meta.url), 'utf8'));
    for (const run of [...routes, endless]) {
        const config = run.id && FerryLevels.prepare(run.id, FerryLevels.recipes.find(d => d.id === run.signature));
        const create = () => config ? new FerryEngine.Game(config) : new FerryEndless.EndlessGame(run.seed);
        let game = create();
        game.start();
        for (const cmd of (run.keys || run.commands.join(' ')).split(' ')) {
            const saved = FerryShift.snapshot(game);
            game = FerryShift.restore(create(), saved);
            game.resume();
            if (/^[PLRW]\d+$/.test(cmd)) {
                game.step(Number(cmd.slice(1)) / 120, {
                    dir: cmd[0] === 'L' ? -1 : cmd[0] === 'R' ? 1 : 0, pump:cmd[0] === 'P',
                });
            } else {
                assert.equal(game.action(), cmd);
                game.act();
            }
        }
        assert.equal(game.state, config ? 'won' : 'lost');
        assert.equal(game.revenue, run.revenue);
        assert.equal(game.served, run.served);
    }
});

test('waiting for CashLink does not block free play, cancellation or resume, and reconnection requires a new click', async () => {
    let connect;
    const handshake = new Promise(resolve => { connect = resolve; });
    const progress = memory();
    const p = page(progress, [], false, { handshake });
    p.tick(2600);
    p.click('pause');
    const q = reload(p, progress, { handshake });
    assert.equal(q.game.time, 2.6);
    q.click('resume');
    q.tick(0);
    q.tick(90000);
    q.click('retry');
    q.click('payment-close');
    await flush();
    assert.match(q.get('payment-status').textContent, /取消/);
    assert.equal(q.game.state, 'lost');
    q.click('recover');
    connect({ origin:'https://darkerduck.github.io', unlock_description:'失敗後再來一局' });
    await flush();
    assert.equal(q.attempts.length, 0);
    assert.match(q.get('payment-status').textContent, /再按一次/);
    q.click('recover');
    assert.equal(q.attempts.length, 1);
    q.attempts[0].resolve({credit_status:'consumed'});
    await flush();
    assert.equal(q.game.state, 'playing');
});
