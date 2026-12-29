import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const path = file => new URL('../ferry/' + file, import.meta.url);
const read = file => readFileSync(path(file), 'utf8');
const html = read('index.html');
const controller = read('game.js');

test('the stand-alone page loads local scripts, has labeled controls and no payment dependency', () => {
    const sources = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
    for (const src of sources) assert.ok(existsSync(path(src)), src);
    assert.match(sources.at(-1), /^\.\/game\.js\?v=\d+$/);
    assert.doesNotMatch(html + controller, /cashlink|linkincash/i);
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [, id] of controller.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(id), id);
    assert.match(html, /aria-live="polite"/);
    assert.match(html, /id="retry"[^>]*>再來一次/);
    assert.match(html, /id="theme-toggle"/);
    assert.doesNotMatch(html + controller, /減少動態|完整動態|id="motion"|casharcade-ferry-motion/);
});

// Run the real engine and controller with synthetic frames, two fingers and no storage.
function page(storage, dishes = [], systemReduced = false) {
    let frame, game, now = 100;
    const motion = { matches: systemReduced, addEventListener(_name, fn) { this.change = fn; } };
    const elements = new Map();
    function target(id) {
        const listeners = {};
        const classes = new Set();
        return {
            id, dataset: {}, style: {}, textContent: '', children: [],
            setAttribute(key, value) { this[key] = value; },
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
    const scope = vm.createContext({
        window, document, localStorage: storage, HTMLButtonElement: class {}, HTMLAnchorElement: class {},
        requestAnimationFrame: fn => { frame = fn; }, matchMedia: () => motion,
        FerryRenderer: { drawTitle() {}, create: () => ({ clear() {}, notice() {}, render(g) { game = g; } }) },
    });
    for (const file of ['../audio.js', '../music.js', 'score.js', 'levels.js', 'engine.js', 'endless.js', 'storage.js']) {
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
    click('start');
    if (get('route').open) click('depart');
    tick(0);
    return { window, document, motion, get game() { return game; }, get, tick, click, down, key };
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

test('a single retry during the capsize starts a clean shift, then a quota loss can also retry', () => {
    const { game, get, tick, key, click } = page();
    key('ArrowLeft');
    tick(19000);
    assert.equal(game.state, 'lost');
    assert.match(get('outcome').textContent, /翻船/);
    assert.match(get('detail').textContent, /左舷過重進水.*100%/);
    assert.equal(get('end-water').textContent, '100%');
    click('retry');
    tick(0);
    assert.equal(game.state, 'playing');
    assert.equal(get('clock').textContent, '1:30');
    assert.equal(get('percent').textContent, '0%');
    assert.equal(get('machine').classList.contains('capsized'), false);
    tick(90000);
    assert.match(get('outcome').textContent, /營收/);
    key('KeyR');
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

test('fixture menu can change at prep, a single retry immediately keeps the selected special', () => {
    const mock = ['A', 'B'].map(id => ({ id, name: '試菜' + id, seconds: 2, price: 65, bonus: 0 }));
    const storage = { getItem: () => JSON.stringify({ version: 1, records: [{ clear: true }] }) };
    const { click, game, get, tick } = page(storage, mock);
    assert.equal(game.level.id, 2);
    assert.equal(game.config.signature, 'A');
    tick(90000);
    assert.equal(game.state, 'lost');
    assert.equal(get('change').hidden, false);
    click('change');
    assert.equal(get('route').open, true);
    assert.equal(get('signature').hidden, false);
    assert.equal(get('special').value, 'A');
    get('special').value = 'B';
    click('depart');
    assert.equal(game.config.signature, 'B');
    assert.equal(game.config.menu.map(item => item.id).join(','), 'soup,agei,B');
    get('special').value = 'A';
    tick(0);
    tick(10000);
    assert.equal(game.customers[4].dish, 'B');
    tick(80000);
    click('retry');
    const opening = game.customers;
    click('retry');
    assert.equal(game.customers, opening);
    assert.equal(game.time, 0);
    assert.equal(game.state, 'playing');
    assert.equal(game.config.signature, 'B');
    assert.equal(get('route').open, false);
    click('pause');
    click('select-night');
    assert.equal(get('special').value, 'B');
    get('special').value = 'A';
    click('depart');
    assert.equal(game.config.signature, 'A');
    assert.equal(game.level.id, 2);
});

function campaignPage(clears, signature, systemReduced) {
    let json = JSON.stringify({ version: 1, signature, records: Array(clears).fill({ clear: true }) });
    return page({ getItem(key) { return key === 'casharcade-ferry-v1' ? json : null; }, setItem(_key, text) { json = text; } }, [], systemReduced);
}

test('night 27 retains both local dishes through retry and an explicit sausage to soup change', () => {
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
    tick(80000);
    assert.equal(game.state, 'lost');
    const firstConfig = game.config;
    click('retry');
    assert.equal(game.config, firstConfig);
    assert.equal(game.state, 'playing');
    assert.equal(get('route').open, false);
    tick(0);
    tick(90000);
    click('change');
    assert.equal(get('route').open, true);
    assert.equal(get('ports').children.length, 6);
    assert.equal(get('nights').children[1]['aria-pressed'], 'true');
    assert.equal(get('special').value, 'sausage');
    assert.equal(get('special').children.length, 10);
    assert.match(get('menu').textContent, /仙人掌冰.*黑糖糕/);
    get('special').value = 'soup';
    get('special').fire('change');
    click('depart');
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

test('a held pump and double retry cannot carry input, progress, queued hazards or duplicate the receipt', () => {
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
    p.tick(130000);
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
    p.click('retry');
    const run = p.game;
    p.click('retry');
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
    p.key('KeyR');
    assert.equal(p.game.state, 'playing');
    p.click('pause');
    p.click('select-night');
    assert.match(p.get('night-title').textContent, /30/);
    assert.equal(p.get('special').value, 'sausage');
    p.click('depart');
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
