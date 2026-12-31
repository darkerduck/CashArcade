import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 除夜市別翻船與八秒共犯保留亮暗主題切換外，首頁與其餘遊戲固定深色（沒有亮色切換鈕）。
// 所有遊戲都沒有減少動態效果選項；既有亮色樣式仍保留在 CSS 中。
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const stripComments = source => source.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/.*/g, '$1');
const lightToggleGames = ['ferry','heist'];
const darkOnlyGames = ['afterglow', 'arena', 'assault', 'asteroids', 'aurora', 'breakout', 'bubbles', 'circuit', 'cogfront',
    'drift', 'express', 'flappy', 'gravity', 'missile', 'prism', 'pulse', 'reactor', 'sixfold', 'snake', 'tidekeeper', 'thunder', 'cuts', 'glyphshift', 'dragon', 'glass', 'witness'];
const pages = [{ name: 'homepage', html: 'index.html', script: 'app.js' },
    ...darkOnlyGames.map(name => ({ name, html: `${name}/index.html`, script: `${name}/${name === 'circuit' ? 'game.mjs' : 'game.js'}` }))];

test('theme policy covers every game listed on the homepage', () => {
    const listed = [...read('index.html').matchAll(/<article class="game-card ([a-z]+)-card">/g)].map(m => m[1]).sort();
    assert.deepEqual([...darkOnlyGames, ...lightToggleGames].sort(), listed);
});

for (const { name, html, script } of pages) {
    test(`${name} is dark only, with no theme or reduce-motion switch`, () => {
        const page = read(html), code = stripComments(read(script));
        assert.doesNotMatch(page, /id="(?:theme|theme-toggle|motion)"|切換亮暗|減少動態/);
        assert.doesNotMatch(code, /casharcade-theme|theme-toggle|\$\('(?:theme|motion)'\)/, 'a saved light preference must not be read');
        if (name === 'express' || name === 'tidekeeper' || name === 'thunder' || name === 'cuts' || name === 'glyphshift' || name === 'dragon' || name === 'glass' || name === 'witness') assert.match(page, /<html[^>]+data-theme="dark"/);
        else assert.match(code, /documentElement\.dataset\.theme\s*=\s*(?:'dark'|theme)/);
        assert.doesNotMatch(code, /theme\s*=\s*'light'|\?\s*'light'/, 'nothing may switch the page to light');
    });

    // Express and Tidekeeper shipped dark-only. Check the static theme and system motion policy.
    if (name === 'express' || name === 'tidekeeper' || name === 'thunder' || name === 'cuts' || name === 'glyphshift' || name === 'dragon' || name === 'glass' || name === 'witness') {
        test(`${name} keeps a dark playfield and honours reduced motion`, () => {
            assert.match(read(`${name}/style.css`), /color-scheme:dark/);
            assert.match(read(script), /prefers-reduced-motion: reduce/);
        });
        continue;
    }
    test(`${name} keeps its light styles`, () => {
        const styles = [...read(html).matchAll(/rel="stylesheet" href="([^"?]+)/g)].map(m => readFileSync(new URL(m[1], new URL(html, root)), 'utf8'));
        assert.ok(styles.filter(css => !css.includes('neon-glow-host')).some(css => /data-theme=["']?light/.test(css)));
    });
}

test('homepage ignores a light preference saved earlier', () => {
    const document = { documentElement: { dataset: {} }, querySelector: () => null };
    vm.runInNewContext(read('app.js'), { document, localStorage: { getItem: () => 'light' } });
    assert.equal(document.documentElement.dataset.theme, 'dark');
});

test('ferry keeps its light/dark toggle, defaults to dark, reads casharcade-theme, has no reduce-motion switch, and stays dark without storage', () => {
    const page = read('ferry/index.html');
    const source = read('ferry/game.js');
    assert.match(page, /id="theme-toggle"/);
    assert.doesNotMatch(page, /id="motion"|減少動態|完整動態/);
    assert.doesNotMatch(source, /\$\('motion'\)|減少動態|casharcade-ferry-motion/);
    assert.match(source, /localStorage\.getItem\('casharcade-theme'\)/);
    assert.match(source, /localStorage\.setItem\('casharcade-theme'/);

    const styles = [...page.matchAll(/rel="stylesheet" href="([^"?]+)/g)].map(m => readFileSync(new URL(m[1], new URL('ferry/index.html', root)), 'utf8'));
    assert.ok(styles.filter(css => !css.includes('neon-glow-host')).some(css => /data-theme=["']?light/.test(css)));

    const applyThemeFn = source.match(/function applyTheme\(\) \{[\s\S]*?\n    \}/)?.[0];
    assert.ok(applyThemeFn, 'ferry/game.js must define applyTheme()');

    const runApplyTheme = storageDesc => {
        const document = { documentElement: { dataset: {} } };
        const sandbox = { document };
        Object.defineProperty(sandbox, 'localStorage', storageDesc);
        vm.runInNewContext(`${applyThemeFn}\napplyTheme();`, sandbox);
        return document.documentElement.dataset.theme;
    };

    assert.equal(runApplyTheme({ value: { getItem: () => null } }), 'dark', 'defaults to dark when unset');
    assert.equal(runApplyTheme({ value: { getItem: key => (key === 'casharcade-theme' ? 'light' : null) } }), 'light', 'reads saved light preference');
    assert.equal(runApplyTheme({ value: { getItem: key => (key === 'casharcade-theme' ? 'dark' : null) } }), 'dark', 'reads saved dark preference');
    assert.equal(runApplyTheme({ value: { getItem: () => 'sepia' } }), 'dark', 'falls back to dark on invalid values');
    assert.equal(runApplyTheme({ value: { getItem() { throw new Error('SecurityError'); } } }), 'dark', 'stays dark when getItem throws');
    assert.equal(runApplyTheme({ get() { throw new Error('SecurityError'); } }), 'dark', 'stays dark when localStorage access throws');
});

test('heist keeps its own theme separate from ferry and honours system motion settings',()=>{
    const src=read('heist/game.js'), page=read('heist/index.html');
    assert.match(page,/id="theme-toggle"/);
    assert.match(src,/'casharcade-heist-theme'/);
    assert.doesNotMatch(src,/'casharcade-theme'/);
    assert.match(src,/prefers-reduced-motion: reduce/);
    assert.match(read('heist/style.css'),/data-theme="light"/);
});
