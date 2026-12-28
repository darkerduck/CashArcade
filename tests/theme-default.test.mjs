import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 全站只有深色：沒有亮色切換鈕，也沒有減少動態效果的選項。亮色樣式保留，但不會自己出現。
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const games = ['afterglow', 'arena', 'assault', 'asteroids', 'aurora', 'breakout', 'bubbles', 'circuit', 'cogfront',
    'drift', 'flappy', 'gravity', 'missile', 'prism', 'pulse', 'reactor', 'snake'];
const pages = [{ name: 'homepage', html: 'index.html', script: 'app.js' },
    ...games.map(name => ({ name, html: `${name}/index.html`, script: `${name}/${name === 'circuit' ? 'game.mjs' : 'game.js'}` }))];

for (const { name, html, script } of pages) {
    test(`${name} is dark only, with no theme or reduce-motion switch`, () => {
        const page = read(html), source = read(script);
        assert.doesNotMatch(page, /id="(?:theme|theme-toggle|motion)"|切換亮暗|減少動態/);
        assert.doesNotMatch(source, /casharcade-theme|theme-toggle|\$\('(?:theme|motion)'\)/, 'a saved light preference must not be read');
        assert.match(source, /documentElement\.dataset\.theme\s*=\s*(?:'dark'|theme)/);
        assert.doesNotMatch(source, /theme\s*=\s*'light'|\?\s*'light'/, 'nothing may switch the page to light');
    });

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
