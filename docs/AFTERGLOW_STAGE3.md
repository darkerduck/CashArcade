# 餘光登樓 AFTERGLOW：階段 3 規格與實作書

給 Antigravity / Gemini。階段 1 的手感、階段 2 的 12 關難度、階段 3 的四首配樂，使用者都已確認可以，**不要再調整**。

階段 3 加入三樣東西：

1. **不夜城**：沒有終點的無盡模式，比誰爬得高。
2. **夜景圖**：結束後把爬過的大樓攤開成一整條街，可以存成圖片。
3. **專屬配樂**：四首原創曲，爬得越高編曲越滿。

> 早期文件把無盡模式叫「天亮之前」。這個名字已經給了第 12 關，所以改叫「不夜城」。

---

## 1. 先看這裡

### 1.1 核心已經寫好，直接複製

這些檔案已經在瀏覽器實際接上遊戲驗證過，請原樣使用，不要重寫：

| 來源（`docs/afterglow-stage3/`） | 複製到 | 說明 |
|---|---|---|
| `endless.js` | `afterglow/endless.js` | 無盡塔，繼承現有引擎 |
| `score.js` | `afterglow/score.js` | 四首配樂 |
| `skyline.js` | `afterglow/skyline.js` | 夜景圖的排版與繪製 |
| `afterglow-stage3.test.mjs` | `tests/afterglow-stage3.test.mjs` | 驗收測試 11 項 |
| `afterglow-endless-replay.json` | `tests/afterglow-endless-replay.json` | 一局 871 公尺的輸入紀錄 |

- 驗收測試**不可以修改**。不通過就修程式；如果你認為測試有錯，請停下來回報。
- `afterglow/engine.js`、`afterglow/levels.js` 與階段 2 的驗收測試、過關輸入**維持不變**。
- `preview.html` 是試聽與預覽頁，留在 `docs/` 就好，不要複製到遊戲裡。

### 1.2 你要做的部分

| 項目 | 檔案 | 章節 |
|---|---|---|
| 存檔加上無盡模式紀錄 | `storage.js` | 3 |
| 模式切換、HUD、結算、區域提示 | `game.js`、`index.html`、`style.css` | 4 |
| 夜景圖面板 | 同上 | 5 |
| 換上專屬配樂 | `game.js`、`index.html` | 6 |
| 一行文字調整 | `renderer.js` | 4.6 |
| 更新舊測試、新增測試 | `tests/` | 7 |

### 1.3 不要做

- 不做封面、首頁卡片、README、其他文件（階段 4）。
- 不動其他遊戲與共用檔案：`arcade-fx.js`、`neon-glow.js`、`audio.js`、`music.js`、`expansion-scores.js`、`brand.css`。
- 不加排行榜、帳號、分享到社群、任何對外連線。
- 不 commit，不 push。

---

## 2. 不夜城的規則

程式已經在 `endless.js`，這一節說明它在做什麼，方便你接畫面。

- 用現有關卡的 26 種片段隨機往上蓋，永遠先蓋好上方三段。同一個種子蓋出來的塔完全相同。
- 每一局用新的隨機種子。高度以公尺計算，10 單位為 1 公尺。
- 日出會隨高度一直加速，沒有上限，所以每一局都會結束。
- 收集底片會**把日出推遠**，效果慢慢消退。這裡的底片不算星星。
- 進入新的區域時會發出 `zone` 事件：

| 高度 | 區域 | 新出現的招牌 |
|---|---|---|
| 0 m | 夜市口 | 普通、紅色、變電箱 |
| 200 m | 霓虹大道 | 箭頭、閃爍 |
| 450 m | 天線區 | 開關、飛蛾 |
| 800 m | 雲端 | 最難的組合 |

模擬玩家的結果供參考：反應慢的約 40 秒、420 公尺；一般約 70 秒、700 公尺；熟練約 160 秒、2,000 公尺。

### 2.1 介面

```js
const { EndlessGame, ZONES, metres } = AfterglowEndless;
const game = new EndlessGame(seed);   // 用法和 Game 相同：start / pause / update / drain …
game.height          // 目前最高高度（公尺，整數）
game.zone            // 0–3，對應 ZONES
game.level.endless   // true，可用來判斷模式
game.level.seed
```

- 狀態只會走到 `lost`，不會有 `cleared`。
- `game.progress` 永遠是 0，進度條要自己算（4.3）。
- 新事件：`{ type: 'zone', index, name, tip }`。

---

## 3. 存檔（`storage.js`）

存檔鍵與 `version: 1` 不變，舊存檔必須能直接沿用。以下程式已通過驗收測試，可以直接用。

`fresh()` 加兩個欄位：

```js
mode: 'stage',
endless: { best: 0, score: 0, combo: 0, films: 0, runs: 0 },
```

`fresh()` 之後加入：

```js
const MAX_METRES = 100000;
const ENDLESS_UNLOCK = 4;   // 通過前 4 關後開放不夜城
const ENDLESS_LIMITS = Object.freeze({ best: MAX_METRES, score: MAX_SCORE, combo: MAX_COMBO, films: 9999, runs: 1000000 });
const endlessOpen = data => data.unlocked > ENDLESS_UNLOCK;
```

`merge()` 在 `return data;` 之前：

```js
for (const key of Object.keys(ENDLESS_LIMITS)) data.endless[key] = Math.max(data.endless[key], other.endless[key]);
```

`clean()` 在 `return data;` 之前（要在算完 `unlocked` 之後）：

```js
for (const [key, max] of Object.entries(ENDLESS_LIMITS)) {
    const value = raw.endless?.[key];
    if (Number.isInteger(value) && value >= 0 && value <= max) data.endless[key] = value;
}
if (raw.mode === 'endless' && endlessOpen(data)) data.mode = 'endless';
```

新增 `finish()`，每局無盡模式結束時呼叫，回傳這局有沒有刷新高度：

```js
function finish(data, game) {
    if (!data?.endless || game?.state !== 'lost' || !game.level?.endless) return false;
    const e = data.endless, cap = (value, max) => Math.min(max, Math.max(0, Math.floor(Number(value) || 0)));
    const record = game.height > e.best;
    e.best = Math.max(e.best, cap(game.height, ENDLESS_LIMITS.best));
    e.score = Math.max(e.score, cap(game.score, ENDLESS_LIMITS.score));
    e.combo = Math.max(e.combo, cap(game.maxCombo, ENDLESS_LIMITS.combo));
    e.films = Math.max(e.films, cap(game.films.length, ENDLESS_LIMITS.films));
    e.runs = Math.min(ENDLESS_LIMITS.runs, e.runs + 1);
    return record;
}
```

匯出加上 `ENDLESS_UNLOCK`、`finish`、`endlessOpen`。

---

## 4. 無盡模式的畫面與流程

### 4.1 模式切換

目前 `game.js` 有五個地方寫 `new Game(LEVELS[levelIndex])`，全部改成同一個函式，才不會漏掉：

```js
let endless = settings.mode === 'endless';
let trail = [];     // 每次落地的 [x, y, perfect]，夜景圖要用
let phase = 0;      // 配樂層次 0–3
const newSeed = () => 1 + Math.floor(Math.random() * 0xfffffffe);
const newGame = () => { trail = []; phase = 0; return endless ? new EndlessGame(newSeed()) : new Game(LEVELS[levelIndex]); };
```

- `selectEndless()`：和 `selectLevel()` 相同的步驟，差別是設 `endless = true`、`settings.mode = 'endless'`。未開放時直接返回。結尾同樣要 `canvas.focus({ preventScroll: true })`。
- `selectLevel()`：設 `endless = false`、`settings.mode = 'stage'`。
- 重試、結束後按 Enter 或 R，都是新種子的新一局。
- 重新整理後停在上次的模式。

### 4.2 選單

在 `#levels` 上方加一張橫向卡片 `<button id="endless-card">`：

| 狀態 | 顯示 |
|---|---|
| 未開放 | 不夜城 · 通過第 4 關解鎖（`disabled`） |
| 已開放、沒有紀錄 | 不夜城 · 無盡模式 · 還沒有紀錄 |
| 有紀錄 | 不夜城 · 最高 871 公尺 |

- 選中時 `aria-pressed="true"`，而且 12 個關卡按鈕都是 `false`。
- 選中時，下方說明改成不夜城的提示、最高公尺數與最高分數。
- 卡片高度至少 46 px，要看得出和一般關卡不同，但不要比「開始登樓」更搶眼。

### 4.3 HUD

| 欄位 | 關卡模式 | 不夜城 |
|---|---|---|
| ALTITUDE | `45%` | `214m` |
| FILM | `1/3` | `8` |
| 上方進度條 | 關卡進度 | `height / Math.max(200, 最佳紀錄)`，最多 100% |

### 4.4 區域提示

收到 `zone` 事件時，在遊戲畫面上方顯示 3 秒提示，例如「霓虹大道　箭頭會彈射你，閃爍燈管會斷電。」

- 不可以擋住操作（`pointer-events: none`），也不可以暫停遊戲。
- 同時寫進 `#live`，讓螢幕閱讀器讀到。
- 結算畫面出現、重新開始、切換關卡時都要立刻收起來。**我試接時就漏了這個**，提示會留在結算畫面上。
- 倒數用遊戲時間，暫停時不要消失。

### 4.5 結算

收到 `lost` 且為無盡模式時，**當下就呼叫 `finish()` 並存檔**，不要等 700 毫秒。

| 位置 | 內容 |
|---|---|
| 小標 | 不夜城 · 日出追上／不夜城 · 觸電熄滅 |
| 標題 | 你爬到 871 公尺。 |
| 內文 | 雲端 · 3,850 分 · 最高連擊 5 · 底片 8 |
| 註記 | 新紀錄！／最佳 1,204 公尺，還差 333 公尺。／追平最佳紀錄。 |
| 主按鈕 | 再爬一次 → |

不顯示三顆星，也不顯示「再挑戰」，因為和主按鈕功能相同。

### 4.6 畫布文字

`renderer.js` 收集底片時會跳出「底片 1/3」。無盡模式改成「日出推遠」：

```js
game?.level?.endless ? '日出推遠' : `底片 ${ev.count ?? 1}/3`
```

---

## 5. 夜景圖

### 5.1 入口

- 出現時機：**關卡過關**，以及**不夜城結束**。關卡失敗時不出現。
- 結算畫面的「全螢幕」按鈕換成「看夜景」`#overlay-skyline`，其他時候換回來。這樣手機橫式的按鈕列不會變長。

### 5.2 面板

```html
<section id="skyline" class="skyline" role="dialog" aria-modal="true" aria-label="這一晚的夜景" hidden>
    <canvas id="skyline-canvas" width="1200" height="630" role="img"></canvas>
    <div class="skyline-actions">
        <button type="button" id="skyline-save" class="primary">儲存圖片</button>
        <button type="button" id="skyline-close">返回</button>
    </div>
</section>
```

繪製：

```js
const scene = AfterglowSkyline.layout({ signs: game.signs, trail, top: game.peakY, cleared: game.state === 'cleared' });
const painter = AfterglowSkyline.painter(ctx, scene, { kicker, title, stats });
painter.draw(progress);   // 0 → 1，只會畫新增的部分；painter.done 表示畫完
```

| 文字 | 關卡 | 不夜城 |
|---|---|---|
| `kicker` | 夜市口 · 03 / 12 | 無盡模式 · 雲端 |
| `title` | 紅燈區段 | 不夜城 871 公尺 |
| `stats` | ★★☆ 13.2 秒 · 880 分 | 3,850 分 · 點亮 48 面招牌 |

`trail` 在每次 `land` 事件時加入 `[ev.x, ev.y, Boolean(ev.perfect)]`。

- 打開後用 1.6 秒由低到高逐一點亮。**進度要用實際經過的時間算**，不要累加每一格的 `dt`；`dt` 有上限，更新率低的螢幕會變得很慢。
- 開啟「減少動態效果」時直接 `draw(1)`。
- 圖片永遠是夜晚配色，不隨主題變化。
- 畫布的 `aria-label` 設為三段文字合起來。

### 5.3 操作

- 打開時焦點移到「儲存圖片」，關閉後回到「看夜景」。`Tab` 只在兩個按鈕之間移動。
- `Esc` 或「返回」關閉。面板開啟時，R、P、M、F、方向鍵等遊戲按鍵都不能作用。
- **面板是否開啟請用一個變數記錄**（例如 `skylineOpen`），不要讀 `$('skyline').hidden`。後者在舊的頁面測試裡會讓所有按鍵失效。
- 儲存前先 `draw(1)`，再用 `canvas.toBlob` 下載：`afterglow-n3.png` 或 `afterglow-endless-871m.png`。用完要 `revokeObjectURL`。
- 圖片只在本機產生，不上傳。

### 5.4 版面

`width: min(100%, 1200px, calc((100dvh - 96px) * 1200 / 630))`、`height: auto`，三種尺寸都能完整看到圖和兩個按鈕：1280×800、375×812、812×375。

---

## 6. 配樂

- `index.html` 移除 `../expansion-scores.js`，改用 `./score.js`；`score: AfterglowScore`。
- 開始時 `music.start(endless ? AfterglowScore.ENDLESS_LEVEL : levelIndex + 1)`。**不要傳第二個參數**，舊測試會比對。
- `initialLevel` 用同樣的規則，選單裡的曲名才會正確。
- 每次更新 HUD 時同步層次，只會往上加，重新開始才歸零：

```js
function syncPhase() {
    const p = game.progress;
    const next = endless ? game.zone : p >= 0.85 ? 3 : p >= 0.6 ? 2 : p >= 0.3 ? 1 : 0;
    if (next > phase) { phase = next; music.phase?.(phase); }
}
```

- `quietMusic` 也要補上 `phase() {}`。

音效只新增一個對應：`zone` → `speed`。其他維持不變。

---

## 7. 測試

### 7.1 舊測試的必要更新

我已在副本接上全部功能並跑過舊測試。**除了下表，舊測試都不需要修改**；如果有別的失敗，代表接法有問題，請修程式。

| 測試檔 | 更新 |
|---|---|
| `afterglow-page` 的腳本清單 | 移除 `expansion-scores.js`；`engine.js` 後加 `endless.js`、`score.js`；`renderer.js` 後加 `skyline.js` |
| `afterglow-page` 的版本 | `style.css` 5、`storage.js` 3、`renderer.js` 5、`game.js` 5；三個新檔從 1 開始；`levels.js`、`engine.js` 維持 3 |
| `afterglow-page` 的配樂斷言 | `CashArcadeExpansionScores.gravity` 改為 `score: AfterglowScore` |
| `afterglow-page` 的兩個測試環境 | 加入 `AfterglowEndless`、`AfterglowScore`、`AfterglowSkyline`；音樂替身加 `phase` |
| `ALLOWED_SFX` | 加 `speed` |
| 玩法手冊條目數 | 11 → 13，新增「不夜城」與「夜景圖」各一條 |

### 7.2 要新增的測試

1. 未通過第 4 關時不能進入不夜城；通過後可以，而且重新整理後停在同一模式。
2. 不夜城結束當下就已存檔，不必等 700 毫秒；之後 Enter 開始新的一局，種子不同。
3. 從不夜城切回關卡、從關卡切到不夜城，都沒有殘留輸入、區域提示或舊的結算畫面。
4. 配樂：關卡依進度送出 1、2、3；不夜城依區域送出；重新開始後從 0 起算。
5. 「看夜景」只在過關和不夜城結束時出現；面板開啟時按 R 不會重新開始；`Esc` 關閉後焦點回到「看夜景」。
6. 瀏覽器沒有 `toBlob` 時不會出錯。

---

## 8. 建議順序

每完成一步就執行一次測試。

1. 複製五個檔案，改 `storage.js`。**這時 11 項驗收測試應該全部通過**；沒通過就先不要往下做。
2. 接上配樂，更新 7.1 的測試。
3. 做模式切換、選單卡片、HUD、結算。
4. 做區域提示。
5. 做夜景圖面板。
6. 補 7.2 的測試，更新玩法手冊。
7. 在瀏覽器檢查：1280×800、375×812、812×375，深色與淺色主題，減少動態效果。

---

## 9. 完成條件

- [ ] `node --test tests/*.test.mjs` 全部通過。
- [ ] 五個複製的檔案與 `docs/afterglow-stage3/` 完全相同；`engine.js`、`levels.js` 沒有變動。
- [ ] 階段 2 的存檔可以直接沿用，星星與紀錄都還在。
- [ ] 不夜城連玩三局，每局的塔都不同，最佳紀錄正確。
- [ ] 夜景圖在三種尺寸都能完整看到，存下來的 PNG 是 1200×630。
- [ ] 瀏覽器主控台沒有錯誤，375 px 寬沒有橫向捲動。
- [ ] `git status` 只出現 AFTERGLOW 相關檔案。
- [ ] 回報：改了哪些檔案、測試數量、與本文件不同的地方、沒有驗證到的事。然後停下來，等待審查。

---

## 10. 已知的不確定

- 不夜城的長度來自模擬玩家。真人玩過後可能要調整日出加速（`DAWN_RAMP`），那時會連同輸入紀錄一起重新產生。
- 配樂已由使用者確認可以（2026-12-28），音量與站上現有配樂相當。還沒驗證的是遊戲中和音效一起播放的效果。
- `speed` 音效是依用途挑的，沒有試聽過搭配起來的效果。
