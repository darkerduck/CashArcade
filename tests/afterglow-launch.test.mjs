// 階段 4 驗收測試：餘光登樓上架。第 28 款上架後，保留餘光登樓及其下方 16 款的順序驗收。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const home = read('index.html');
const cards = [...home.matchAll(/<article class="game-card ([a-z]+)-card">([\s\S]*?)<\/article>/g)].map(m => ({ name: m[1], body: m[2] }));
const section = (doc, title) => {
    const at = doc.search(new RegExp(`^#{2,3} ${title}`, 'm'));
    assert.ok(at >= 0, `缺少「${title}」段落`);
    const rest = doc.slice(at), end = rest.slice(3).search(/^#{2,3} /m);
    return end < 0 ? rest : rest.slice(0, end + 3);
};

test('首頁：第 17 號卡片排在午夜物證社、星火玻璃工坊、巨龍分贓大會、偏旁大挪移、三刀造橋局、雷雨照相館、潮汐牧場、末班甩掛、八秒共犯、鏡花六影與夜市別翻船之後，原本 16 款都還在', () => {
    assert.equal(cards.length, 28);
    const [witness, glass, dragon, glyphshift, cuts, thunder, tidekeeper, express, twentieth, nineteenth, eighteenth, seventeenth] = cards;
    assert.equal(witness.name, 'witness');
    assert.equal(glass.name, 'glass');
    assert.equal(dragon.name, 'dragon');
    assert.equal(glyphshift.name, 'glyphshift');
    assert.equal(cuts.name, 'cuts');
    assert.equal(thunder.name, 'thunder');
    assert.equal(tidekeeper.name, 'tidekeeper');
    assert.equal(express.name, 'express');
    assert.equal(twentieth.name, 'heist');
    assert.equal(nineteenth.name, 'sixfold');
    assert.equal(eighteenth.name, 'ferry');
    assert.equal(seventeenth.name, 'afterglow');
    for (const part of ['17 / CITY AFTERGLOW', '<h2>餘光登樓</h2>', 'href="./afterglow/"', './assets/covers/afterglow.jpg?v=1', 'width="1672" height="941"']) assert.ok(seventeenth.body.includes(part), part);
    assert.equal([...seventeenth.body.matchAll(/<span>[^<]+<\/span>/g)].length, 3, '三個標籤');
    assert.deepEqual(cards.slice(12).map(c => c.name), ['cogfront', 'aurora', 'bubbles', 'asteroids', 'arena', 'pulse', 'reactor', 'prism', 'circuit', 'gravity', 'drift', 'assault', 'missile', 'snake', 'breakout', 'flappy']);
    for (const { name, body } of cards) { assert.ok(body.includes(`href="./${name}/"`), name); assert.ok(existsSync(new URL(`${name}/index.html`, root)), name); }
    assert.match(read('style.css'), /\.afterglow-card \.play-link \{ color:/);
});

test('首頁與 README 的款數一致更新為二十八', () => {
    assert.match(home, /28 MACHINES ONLINE/); assert.match(home, /二十八款純前端的街機遊戲/);
    assert.doesNotMatch(home, /1[6789] MACHINES|(?<!二)十[六七八九]款/);
    const readme = read('README.md');
    assert.equal([...readme.matchAll(/二十八款/g)].length, 2); assert.doesNotMatch(readme, /(?<!二)十[六七八九]款/);
});

test('封面：1672×941 的 JPEG，大小合理，來源與無文字規範有紀錄', () => {
    const bytes = readFileSync(new URL('assets/covers/afterglow.jpg', root));
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
    let size = null;
    for (let i = 2; i < bytes.length - 9;) {
        assert.equal(bytes[i], 0xff); const marker = bytes[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) { size = [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]; break; }
        i += 2 + bytes.readUInt16BE(i + 2);
    }
    assert.deepEqual(size, [1672, 941]);
    assert.ok(statSync(new URL('assets/covers/afterglow.jpg', root)).size < 900 * 1024);
    assert.match(read('assets/covers/afterglow-prompt.txt'), /NO text, letters, numbers/);
    const scene = read('assets/covers/afterglow-scene.html');
    assert.doesNotMatch(scene, /fillText|strokeText|TextGeometry|FontLoader|https?:\/\//);
    for (const [, spec] of scene.matchAll(/from 'three\/addons\/([^']+)'/g)) assert.ok(existsSync(new URL(`vendor/three-r186/examples/jsm/${spec}`, root)), spec);
});

test('遊戲頁：說明提到不夜城，淺色主題不再用黑色陰影', () => {
    assert.match(read('afterglow/index.html').match(/<meta name="description" content="([^"]+)"/)[1], /十二座大樓.*不夜城/);
    const css = read('afterglow/style.css');
    const block = selector => css.slice(css.indexOf(`${selector} {`)).match(/\{([^}]*)\}/)[1];
    const value = (rules, name) => rules.match(new RegExp(`${name}: ([^;]+);`))?.[1];
    assert.equal(value(block(':root'), '--a-shadow-stage'), '0 24px 80px rgba(0, 0, 0, 0.56)', '深色外觀不變');
    assert.equal(value(block(':root'), '--a-shadow-bar'), '0 10px 30px rgba(0, 0, 0, 0.35)', '深色外觀不變');
    const light = block('html[data-theme="light"]');
    for (const name of ['--a-shadow-stage', '--a-shadow-bar']) { assert.ok(value(light, name), name); assert.doesNotMatch(value(light, name), /rgba\(0, ?0, ?0/); }
    assert.match(css, /\.arena \{[^}]*box-shadow:[^;}]*var\(--a-shadow-stage\)/); assert.match(css, /\.hud-controls \{[^}]*box-shadow: var\(--a-shadow-bar\)/);
    assert.doesNotMatch(css, /html\[data-theme="light"\] \.hud-controls \{[^}]*box-shadow/, '會蓋掉手機版的 box-shadow: none');
});

test('文件：玩法、存檔、開發與測試四份指南都有餘光登樓，內容與程式一致', () => {
    const readme = read('README.md'), player = read('docs/PLAYER_GUIDE.md'), dev = read('docs/DEVELOPMENT.md'), storage = read('docs/STORAGE_AND_PAYMENTS.md'), testing = read('docs/TESTING_AND_DEPLOYMENT.md');
    assert.ok(readme.includes('[餘光登樓](afterglow/)')); section(readme, '餘光登樓 / Afterglow');
    const guide = section(player, '餘光登樓');
    for (const word of ['輕點', '長按', '三次', '完美落地', '底片', '飛蛾', '第 4 關', '不夜城', '夜景']) assert.ok(guide.includes(word), word);
    assert.match(player, /^\| 餘光登樓 \|/m);
    const module = section(dev, '餘光登樓模組');
    for (const file of ['levels', 'engine', 'endless', 'score', 'storage', 'renderer', 'skyline', 'game']) { assert.ok(module.includes(`afterglow/${file}.js`), file); assert.ok(existsSync(new URL(`afterglow/${file}.js`, root)), file); }
    assert.equal([...dev.matchAll(/23 款/g)].length, 2); assert.doesNotMatch(dev, /1[456] 款/);
    const keys = section(storage, '餘光登樓'), code = read('afterglow/storage.js') + read('afterglow/game.js');
    for (const key of ['casharcade-afterglow-v1', 'casharcade-afterglow-sound-muted', 'casharcade-afterglow-music']) { assert.ok(keys.includes(key), key); assert.ok(code.includes(key), key); }
    assert.ok(testing.includes('node --test tests/afterglow*.test.mjs'));
    for (const file of [...testing.matchAll(/\.\.\/tests\/(afterglow[a-z0-9-]*\.test\.mjs)/g)].map(m => m[1])) assert.ok(existsSync(new URL(`tests/${file}`, root)), file);
});

test('全站測試清單都納入餘光登樓', () => {
    assert.match(read('tests/site-icons.test.mjs'), /'afterglow\/index\.html'/);
    assert.match(read('tests/arena-site.test.mjs'), /'afterglow\/index\.html'/);
    assert.match(read('tests/neon-glow.test.mjs'), /const games = \[[^\]]*'afterglow'/);
});
