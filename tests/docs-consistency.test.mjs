// 文件與程式一致性檢查：款數由首頁自動推算，檢查操作速查表、測試對照表、存檔鍵總表、開發／發布清單與主題政策。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf8');

function homepageGames() {
    const html = read('index.html');
    return [...html.matchAll(/<article class="game-card ([a-z]+)-card">([\s\S]*?)<\/article>/g)].map(m => ({
        slug: m[1],
        title: m[2].match(/<h2>([^<]+)<\/h2>/)?.[1] || '',
        cover: m[2].match(/src="\.\/assets\/covers\/([^"?]+)/)?.[1] || '',
    }));
}

function section(doc, heading) {
    const at = doc.search(new RegExp(`^#{2,3} ${heading}$`, 'm'));
    assert.ok(at >= 0, `缺少「${heading}」段落`);
    const rest = doc.slice(at);
    const end = rest.slice(3).search(/^#{2,3} /m);
    return end < 0 ? rest : rest.slice(0, end + 3);
}

function markdownTableRows(block, headerStartsWith) {
    const lines = block.split(/\r?\n/);
    const start = lines.findIndex(line => line.trim().startsWith(headerStartsWith));
    assert.ok(start >= 0, `找不到表格標頭：${headerStartsWith}`);
    const rows = [];
    for (let i = start + 2; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line.startsWith('|')) break;
        const cells = line.slice(1, line.endsWith('|') ? -1 : undefined).split('|').map(c => c.trim());
        rows.push(cells);
    }
    return rows;
}

function readGameSources(slug) {
    const dir = new URL(`${slug}/`, root);
    return readdirSync(dir)
        .filter(name => /\.(?:m?js)$/.test(name))
        .map(name => ({ name, text: readFileSync(new URL(name, dir), 'utf8') }));
}

function sourceDefinesKey(files, key, slug) {
    const combined = files.map(({ text }) => text).join('\n');
    if (combined.includes(`'${key}'`) || combined.includes(`"${key}"`)) return true;
    const prefix = `casharcade-${slug}`;
    if (!key.startsWith(prefix + '-')) return false;
    const suffix = key.slice(prefix.length);
    return (combined.includes(`'${prefix}'`) || combined.includes(`"${prefix}"`))
        && (combined.includes(`'${suffix}'`) || combined.includes(`"${suffix}"`));
}

test('PLAYER_GUIDE 操作速查表包含首頁每一款遊戲，且無重複章節或不存在的按鍵', () => {
    const home = read('index.html');
    const games = homepageGames();
    assert.ok(games.length > 0, '首頁應至少列出一款遊戲');
    assert.match(home, new RegExp(`${games.length} MACHINES ONLINE`), '首頁狀態列款數應與卡片數一致');

    const guide = read('docs/PLAYER_GUIDE.md');

    const headings = [...guide.matchAll(/^## ([^\r\n]+)$/gm)].map(m => m[1].trim());
    assert.equal(new Set(headings).size, headings.length, `PLAYER_GUIDE 有重複的二級標題：${headings.join('、')}`);

    const quick = section(guide, '操作速查');
    const rows = markdownTableRows(quick, '| 遊戲 |');
    const tableNames = rows.map(cells => cells[0]);
    assert.equal(new Set(tableNames).size, tableNames.length, '操作速查表不可有重複遊戲列');

    for (const { title } of games) {
        assert.ok(tableNames.includes(title), `操作速查表缺少首頁遊戲：${title}`);
    }
    assert.equal(tableNames.length, games.length, '操作速查表列數應與首頁遊戲款數一致');

    const gravity = section(guide, '重力快遞');
    assert.doesNotMatch(gravity, /Space／↑/, 'gravity/game.js 未綁定 ArrowUp，不可寫成 Space／↑');
    assert.doesNotMatch(read('gravity/game.js'), /ArrowUp/, '若已實作 ArrowUp 請同步更新本檢查');

    const common = section(guide, '共通設定');
    assert.match(common, /夜市別翻船/, '共通設定應註明夜市別翻船保留亮暗切換');
    assert.match(common, /沒有內建的「減少動態效果」選項|沒有減少動態/);
});

test('TESTING_AND_DEPLOYMENT 測試對照表與 Pages 路徑完整涵蓋所有測試檔與首頁遊戲', () => {
    const games = homepageGames();
    const doc = read('docs/TESTING_AND_DEPLOYMENT.md');
    const rows = markdownTableRows(doc, '| 變更範圍 |');
    const listed = [];
    for (const cells of rows) {
        for (const [, file] of cells[1].matchAll(/\.\.\/tests\/([a-z0-9-]+\.test\.mjs)/g)) {
            listed.push(file);
        }
    }

    assert.equal(new Set(listed).size, listed.length, '測試對照表不應重複列出同一測試檔');
    for (const file of listed) {
        assert.ok(existsSync(new URL(`tests/${file}`, root)), `測試對照表列出不存在的檔案：tests/${file}`);
    }

    const actual = readdirSync(new URL('tests/', root)).filter(name => name.endsWith('.test.mjs')).sort();
    const missing = actual.filter(name => !listed.includes(name));
    assert.deepEqual(missing, [], `測試對照表遺漏測試檔：${missing.join(', ')}`);

    for (const [, html] of doc.matchAll(/http:\/\/127\.0\.0\.1:4173\/(?:CashArcade\/)?(tests\/[a-z0-9-]+\.html)/g)) {
        assert.ok(existsSync(new URL(html, root)), `驗收頁連結不存在：${html}`);
    }

    const pagesSection = section(doc, 'GitHub Pages 設定');
    const pageRows = markdownTableRows(pagesSection, '| 項目 |');
    const pathsRow = pageRows.find(([label]) => label === '遊戲路徑');
    assert.ok(pathsRow, 'GitHub Pages 設定缺少「遊戲路徑」列');
    const listedPaths = [...pathsRow[1].matchAll(/`\/CashArcade\/([a-z]+)\/`/g)].map(m => m[1]);
    assert.equal(new Set(listedPaths).size, listedPaths.length, 'Pages 遊戲路徑不可重複');
    assert.deepEqual([...listedPaths].sort(), games.map(g => g.slug).sort(), 'Pages 遊戲路徑應涵蓋首頁每一款遊戲');
});

test('STORAGE_AND_PAYMENTS 存檔鍵總表無重複、涵蓋首頁所有遊戲，且每個主要鍵都在對應遊戲程式裡找得到', () => {
    const games = homepageGames();
    const slugs = new Set(games.map(g => g.slug));
    const doc = read('docs/STORAGE_AND_PAYMENTS.md');
    const scope = section(doc, '本機資料與保存範圍');
    const rows = markdownTableRows(scope, '| 儲存位置 |');

    const rawKeys = rows.map(cells => cells[1]);
    assert.equal(new Set(rawKeys).size, rawKeys.length, '存檔鍵總表不應有重複列');

    const LEGACY_OR_EXTERNAL = new Set(['casharcade-theme', 'casharcade-high-score']);
    const coveredGames = new Set();

    for (const [, keyCell] of rows) {
        const match = keyCell.match(/^`((?:casharcade)[.-][a-z0-9.-]+)`$/);
        if (!match) continue; // 略過 {game} 樣板列、reducedMotion 欄位列與 SDK 鍵
        const key = match[1];
        if (LEGACY_OR_EXTERNAL.has(key)) continue;

        const slug = key.split(/[.-]/)[1];
        assert.ok(slugs.has(slug), `存檔鍵 ${key} 對應不到任何遊戲目錄（推測為 ${slug}）`);
        const files = readGameSources(slug);
        assert.ok(sourceDefinesKey(files, key, slug), `在 ${slug}/ 程式裡找不到存檔鍵：${key}`);
        coveredGames.add(slug);
    }

    const uncovered = [...slugs].filter(slug => !coveredGames.has(slug));
    assert.deepEqual(uncovered, [], `存檔鍵總表缺少以下遊戲的主要存檔鍵：${uncovered.join(', ')}`);

    // 依各遊戲實際程式自動推算獨立音效鍵與配樂鍵，核對文件列表是否同步
    const soundKeyGames = [];
    const musicDashGames = [];
    const musicShortGames = [];
    for (const { slug } of games) {
        const files = readGameSources(slug);
        const combined = files.map(({ text }) => text).join('\n');
        if (sourceDefinesKey(files, `casharcade-${slug}-sound-muted`, slug)) soundKeyGames.push(slug);
        if (combined.includes(`'casharcade-${slug}-music'`) || combined.includes(`"casharcade-${slug}-music"`)) {
            musicDashGames.push(slug);
        } else if ((combined.includes(`'casharcade-${slug}'`) || combined.includes(`"${`casharcade-${slug}`}"`)) && combined.includes('storagePrefix: prefix')) {
            musicShortGames.push(slug);
        }
    }
    for (const slug of soundKeyGames) {
        assert.ok(scope.includes(`\`${slug}\``), `音訊鍵說明應列出 ${slug}`);
    }
    assert.ok(scope.includes(`上述 ${soundKeyGames.length} 款中除`), `音訊鍵說明的總款數應為 ${soundKeyGames.length}`);
    assert.ok(scope.includes(`以外的 ${musicDashGames.length} 款`), `配樂鍵說明的款數應為 ${musicDashGames.length}`);
    for (const slug of musicShortGames) {
        assert.ok(scope.includes(`\`${slug}\``), `短前綴配樂鍵應列出 ${slug}`);
    }

    // 確認強襲付費、主題例外與已停用欄位文案不再矛盾
    assert.doesNotMatch(doc, /霓虹強襲（`assault\/`）與霓虹突圍（`arena\/`）.*免費/);
    assert.ok(doc.includes('舊存檔的欄位保留相容，不再有作用'));
    assert.match(scope, /`casharcade-theme`.*夜市別翻船/);
    assert.doesNotMatch(doc, /與大廳共用的深色或淺色主題/);
    assert.doesNotMatch(doc, /以及減少動態效果設定|與減少動態設定|音量與減少動態效果偏好|校正、減少動態效果|最長連鎖、減少動態設定|音樂／音效及主題偏好/);
});

test('DEVELOPMENT 與 README 的檔案分工、邏輯尺寸、封面清單、光暈款數與主題例外與程式一致', () => {
    const games = homepageGames();
    const dev = read('docs/DEVELOPMENT.md');
    const readme = read('README.md');

    const neonGlowCount = games.filter(({ slug }) => read(`${slug}/index.html`).includes('neon-glow.js')).length;
    assert.equal([...dev.matchAll(new RegExp(`${neonGlowCount} 款`, 'g'))].length, 2, `DEVELOPMENT 應兩處標明 ${neonGlowCount} 款共用 neon-glow.js`);
    assert.ok(readme.includes(`${neonGlowCount} 款 2D 遊戲共用 [neon-glow.js](neon-glow.js)`), `README 應標明 ${neonGlowCount} 款共用 neon-glow.js`);

    const splitTable = section(dev, '檔案分工');
    for (const { slug } of games) {
        assert.ok(splitTable.includes(`${slug}/`), `DEVELOPMENT 檔案分工缺少 ${slug}/`);
    }

    const sizeRows = markdownTableRows(section(dev, '邏輯尺寸與更新方式'), '| 遊戲 |');
    assert.equal(sizeRows.length, games.length, '邏輯尺寸與更新方式列數應與首頁遊戲款數一致');
    assert.equal(new Set(sizeRows.map(r => r[0])).size, sizeRows.length, '邏輯尺寸表不可有重複列');

    const assetsSection = section(dev, '路徑、圖像與版本');
    const braceJpgs = assetsSection.match(/assets\/covers\/\{([^}]+)\}\.jpg/)?.[1]?.split(',') || [];
    const listedCovers = new Set([
        ...braceJpgs.map(name => `${name}.jpg`),
        ...[...assetsSection.matchAll(/assets\/covers\/([a-z0-9-]+\.(?:jpg|svg))/g)].map(m => m[1]),
    ]);
    for (const { cover } of games) {
        assert.ok(listedCovers.has(cover), `DEVELOPMENT 封面清單缺少 ${cover}`);
    }

    assert.doesNotMatch(dev, /主題使用 `casharcade-theme`/);
    assert.doesNotMatch(dev, /強襲與突圍使用原創 `assets\/covers\/assault\.svg`/);
    assert.match(dev, /除 3D 貪吃蛇（Three\.js `UnrealBloomPass`）與蒸汽前線/);
    assert.match(dev, /夜市別翻船保留亮暗主題切換/);
    assert.match(readme, /除蒸汽前線外/);
    assert.match(readme, /除夜市別翻船保留亮暗主題切換/);
});
