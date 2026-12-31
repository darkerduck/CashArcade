// 階段 4 驗收測試：鏡花六影上架。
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

test('首頁：第 19 號排在午夜物證社、星火玻璃工坊、巨龍分贓大會、偏旁大挪移、三刀造橋局、雷雨照相館、潮汐牧場、末班甩掛與八秒共犯之後，原本 18 款都還在', () => {
    assert.equal(cards.length, 28);
    const [witness, glass, dragon, glyphshift, cuts, thunder, tidekeeper, express, heist, sixfold] = cards;
    assert.equal(witness.name, 'witness');
    assert.equal(glass.name, 'glass');
    assert.equal(dragon.name, 'dragon');
    assert.equal(glyphshift.name, 'glyphshift');
    assert.equal(cuts.name, 'cuts');
    assert.equal(thunder.name, 'thunder');
    assert.equal(tidekeeper.name, 'tidekeeper');
    assert.equal(express.name, 'express');
    assert.equal(heist.name, 'heist');
    assert.equal(sixfold.name, 'sixfold');
    for (const part of ['19 / SIXFOLD MIRRORS', '<h2>鏡花六影</h2>', 'href="./sixfold/"', './assets/covers/sixfold.jpg?v=1', 'width="1672" height="941"']) assert.ok(sixfold.body.includes(part), part);
    assert.equal([...sixfold.body.matchAll(/<span>[^<]+<\/span>/g)].length, 3, '三個標籤');
    assert.deepEqual(cards.slice(10).map(c => c.name), ['ferry', 'afterglow', 'cogfront', 'aurora', 'bubbles', 'asteroids', 'arena', 'pulse', 'reactor', 'prism', 'circuit', 'gravity', 'drift', 'assault', 'missile', 'snake', 'breakout', 'flappy']);
    for (const { name, body } of cards) { assert.ok(body.includes(`href="./${name}/"`), name); assert.ok(existsSync(new URL(`${name}/index.html`, root)), name); }
    assert.match(home, /href="\.\/style\.css\?v=20"/);
    assert.match(read('style.css'), /\.sixfold-card \.play-link \{ color:/);
});

test('首頁與 README 的款數一致更新為二十八', () => {
    assert.match(home, /28 MACHINES ONLINE/); assert.match(home, /二十八款純前端的街機遊戲/);
    assert.doesNotMatch(home, /1[789] MACHINES|(?<!二)十[七八九]款/);
    const readme = read('README.md');
    assert.equal([...readme.matchAll(/二十八款/g)].length, 2); assert.doesNotMatch(readme, /(?<!二)十[七八九]款/);
});

test('封面：1672×941 的 JPEG，大小合理，來源與無文字規範有紀錄', () => {
    const bytes = readFileSync(new URL('assets/covers/sixfold.jpg', root));
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
    let size = null;
    for (let i = 2; i < bytes.length - 9;) {
        assert.equal(bytes[i], 0xff); const marker = bytes[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) { size = [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)]; break; }
        i += 2 + bytes.readUInt16BE(i + 2);
    }
    assert.deepEqual(size, [1672, 941]);
    assert.ok(statSync(new URL('assets/covers/sixfold.jpg', root)).size < 900 * 1024);
    assert.match(read('assets/covers/sixfold-prompt.txt'), /NO text, letters, numbers/);
    const scene = read('assets/covers/sixfold-scene.html');
    assert.doesNotMatch(scene, /fillText|strokeText|TextGeometry|FontLoader|https?:\/\//);
    for (const [, spec] of scene.matchAll(/from ['"]three\/addons\/([^'"]+)['"]/g)) assert.ok(existsSync(new URL(`vendor/three-r186/examples/jsm/${spec}`, root)), spec);
});

test('遊戲頁：說明提到無盡萬花與萬花圖，固定深色且無亮色或減少動態開關', () => {
    const page = read('sixfold/index.html');
    const desc = page.match(/<meta name="description" content="([^"]+)"/)?.[1] || '';
    assert.match(desc, /無盡萬花/);
    assert.match(desc, /萬花圖/);
    assert.doesNotMatch(page, /id="(?:theme|theme-toggle|motion)"|切換亮暗|減少動態/);
    assert.doesNotMatch(page, /linkincash\.cc/i, '全程免費不載入 CashLink');
    const controller = read('sixfold/game.js');
    const codeNoComments = controller.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    assert.doesNotMatch(codeNoComments, /casharcade-theme|theme-toggle|\$\('(?:theme|motion)'\)/);
    assert.match(codeNoComments, /documentElement\.dataset\.theme\s*=\s*'dark'/);
    assert.match(read('sixfold/style.css'), /data-theme=["']?light/, '既有亮色樣式仍保留');
});

test('文件：玩法、存檔、開發與測試四份指南都有鏡花六影，內容與程式一致', () => {
    const readme = read('README.md'), player = read('docs/PLAYER_GUIDE.md'), dev = read('docs/DEVELOPMENT.md'), storage = read('docs/STORAGE_AND_PAYMENTS.md'), testing = read('docs/TESTING_AND_DEPLOYMENT.md');
    assert.ok(readme.includes('[鏡花六影](sixfold/)'));
    const readmeSec = section(readme, '鏡花六影 / Sixfold');
    for (const word of ['無盡萬花', '萬花圖', '本機', 'sixfold-prompt.txt']) assert.ok(readmeSec.includes(word), word);

    const guide = section(player, '鏡花六影');
    for (const word of ['漂塊', '追影', '碎晶', '碎片', '掃光', '鏡魘', '合體', '殘影', '三顆星', '無傷', '滿格', '4 關', '無盡萬花', '萬花圖', '保存']) assert.ok(guide.includes(word), word);
    assert.doesNotMatch(guide, /減少動態|亮色切換|切換亮暗/);
    assert.match(player, /^\| 鏡花六影 \|/m);

    const module = section(dev, '鏡花六影模組');
    for (const file of ['levels', 'engine', 'endless', 'score', 'storage', 'renderer', 'bouquet', 'game']) {
        assert.ok(module.includes(`sixfold/${file}.js`), file);
        assert.ok(existsSync(new URL(`sixfold/${file}.js`, root)), file);
    }
    assert.ok(module.includes('SixfoldApp.snapshot()'));
    assert.ok(module.includes('tests/sixfold-replays.json'));
    assert.equal([...dev.matchAll(/23 款/g)].length, 2); assert.doesNotMatch(dev, /1[56] 款/);
    assert.ok(section(dev, '街機手感模組').includes('鏡花六影'));

    const keys = section(storage, '鏡花六影'), code = read('sixfold/storage.js') + read('sixfold/game.js');
    for (const key of ['casharcade-sixfold-v1', 'casharcade-sixfold-sound-muted', 'casharcade-sixfold-music']) {
        assert.ok(keys.includes(key), key);
        assert.ok(code.includes(key), key);
    }
    for (const word of ['CashLink', 'selected', 'mode', 'records', 'endless', 'merge', '重新整理']) assert.ok(keys.includes(word), word);
    assert.doesNotMatch(keys, /減少動態|亮色切換|切換亮暗/);

    assert.ok(testing.includes('node --test tests/sixfold-*.test.mjs'));
    assert.match(testing, /^\| 鏡花六影 \|/m);
    const sixfoldLinks = [...testing.matchAll(/\.\.\/tests\/(sixfold[a-z0-9-]*\.test\.mjs)/g)].map(m => m[1]);
    assert.ok(sixfoldLinks.length >= 7, '應列出全部七個 sixfold 測試檔');
    for (const file of sixfoldLinks) assert.ok(existsSync(new URL(`tests/${file}`, root)), file);
});

test('全站測試清單都納入鏡花六影', () => {
    assert.match(read('tests/site-icons.test.mjs'), /'sixfold\/index\.html'/);
    assert.match(read('tests/arena-site.test.mjs'), /'sixfold\/index\.html'/);
    assert.match(read('tests/neon-glow.test.mjs'), /const games = \[[^\]]*'sixfold'/);
});
