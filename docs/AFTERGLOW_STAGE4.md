# 餘光登樓 AFTERGLOW：階段 4 規格與實作書（上架）

給 Antigravity / Gemini。遊戲內容已經完成：手感、12 關難度、不夜城難度與配樂，使用者都確認可以，**不要再調整**。

階段 4 只做上架準備：封面、首頁卡片、說明文件，以及一個淺色主題的小修正。文字內容都寫好了，請照貼。

---

## 1. 先看這裡

### 1.1 直接複製的檔案

| 來源（`docs/afterglow-stage4/`） | 複製到 | 說明 |
|---|---|---|
| `afterglow.jpg` | `assets/covers/afterglow.jpg` | 封面，1672×941 |
| `afterglow-scene.html` | `assets/covers/afterglow-scene.html` | 產生封面的 3D 場景 |
| `afterglow-prompt.txt` | `assets/covers/afterglow-prompt.txt` | 封面來源說明 |
| `afterglow-launch.test.mjs` | `tests/afterglow-launch.test.mjs` | 驗收測試 6 項 |

驗收測試**不可以修改**。不通過就修網站內容；如果你認為測試有錯，請停下來回報。

### 1.2 會改到的檔案

| 檔案 | 章節 |
|---|---|
| `index.html`、`style.css`（首頁） | 2 |
| `afterglow/index.html`、`afterglow/style.css` | 3 |
| `README.md`、`docs/` 的四份指南 | 4 |
| `tests/` 的五個舊測試 | 5 |

### 1.3 不要做

- **不要重畫或替換封面**，也不要用生圖工具另外產生。
- 不動 `afterglow/` 裡的任何 `.js`，不動其他遊戲的資料夾。
- 不動共用檔案：`arcade-fx.js`、`neon-glow.js`、`audio.js`、`music.js`、`expansion-scores.js`、`brand.css`。
- 首頁其他 16 張卡片的內容與順序不變。
- 不 commit，不 push。

---

## 2. 首頁

### 2.1 `index.html`

`十六款` 改 `十七款`，`16 MACHINES ONLINE` 改 `17 MACHINES ONLINE`。

在 `<section class="game-grid" …>` 之後、蒸汽前線之前，加入：

```html
            <article class="game-card afterglow-card">
                <div class="card-screen" aria-hidden="true"><img src="./assets/covers/afterglow.jpg?v=1" alt="" width="1672" height="941" decoding="async"></div>
                <div class="card-body">
                    <p class="card-number">17 / CITY AFTERGLOW</p>
                    <h2>餘光登樓</h2>
                    <p>招牌只在亮著時才踩得住。放出光圈點亮夜裡的霓虹，一層層躍上屋頂，別讓日出追上你。</p>
                    <div class="tags"><span>點燈攀登</span><span>十二關＋無盡</span><span>全程免費</span></div>
                    <a class="play-link" href="./afterglow/">點亮第一盞燈 <span aria-hidden="true">→</span></a>
                </div>
            </article>
```

首頁樣式的版本改成 `./style.css?v=9`。

### 2.2 `style.css`（首頁）

在 `.cogfront-card .play-link` 那行之後加入：

```css
.afterglow-card .play-link { color: var(--cyan); }
```

---

## 3. 遊戲頁小修正

**`afterglow/index.html`**：說明文字改成下面這句，並把 `./style.css?v=6` 改成 `?v=7`。

```html
    <meta name="description" content="餘光登樓 AFTERGLOW：天亮之前，用光圈點亮熄滅中的城市霓虹招牌，自動彈跳攀向屋頂。十二座大樓、底片收集與三星挑戰，還有沒有終點的不夜城，電腦手機全程免費。">
```

**`afterglow/style.css`**：淺色主題下，遊戲畫面和右上工具列外圍有一圈很重的黑影。改用變數，讓兩個主題各有自己的陰影。

1. `:root` 最後（`--a-safe-left` 那行之後）加入：

```css
    --a-shadow-stage: 0 24px 80px rgba(0, 0, 0, 0.56);
    --a-shadow-bar: 0 10px 30px rgba(0, 0, 0, 0.35);
```

2. `html[data-theme="light"]` 變數區塊最後（`--a-button-ink: #ffffff;` 之後）加入：

```css
    --a-shadow-stage: 0 18px 48px rgba(38, 84, 120, 0.18);
    --a-shadow-bar: 0 8px 22px rgba(38, 84, 120, 0.16);
```

3. `.arena` 的 `0 24px 80px rgba(0, 0, 0, 0.56)` 改成 `var(--a-shadow-stage)`。
4. `.hud-controls` 的 `0 10px 30px rgba(0, 0, 0, 0.35)` 改成 `var(--a-shadow-bar)`。

**不要**寫成 `html[data-theme="light"] .hud-controls { box-shadow: … }`：它的優先權比手機版的 `box-shadow: none` 高，會讓手機工具列多出一圈陰影。

深色主題的外觀必須和現在完全一樣。

---

## 4. 文件

### 4.1 `README.md`

1. 兩處 `十六款` 改成 `十七款`。
2. 在「## 遊戲」清單的 `- [蒸汽前線](cogfront/)` 之前加入一行：

```markdown
- [餘光登樓](afterglow/)：點燈攀登。招牌只在亮著時才踩得住，放出光圈點亮它們，自動彈跳登上屋頂，並躲開從下方追來的日出。十二座大樓各有三顆星，通過第 4 關開放無盡模式「不夜城」，結束後可把點亮的街景存成圖片。四首原創配樂，全程免費。
```

3. 在檔案最後加入：

```markdown
## 餘光登樓 / Afterglow

[立即遊玩](https://darkerduck.github.io/CashArcade/afterglow/) · 全程免費

你是一顆會自動彈跳的火花。熄滅的招牌可以穿過，亮著的招牌才是實體，但只會亮 1.2 秒。輕點放光照亮腳下，長按放出全方向的大光圈；每次落地補滿三次。六種招牌、飛蛾與逐漸逼近的日出，組成三個區域、十二座大樓。過關後可以把爬過的大樓攤開成一整條發光的街，存成 1200×630 的 PNG，圖片只在本機產生。

無盡模式「不夜城」每局隨機組合關卡片段，日出隨高度持續加速，收集底片可以把它推遠，以公尺計算最高紀錄。封面由專案內的 Three.js 場景算繪，來源見 [afterglow-prompt.txt](assets/covers/afterglow-prompt.txt)。
```

### 4.2 `docs/PLAYER_GUIDE.md`

在 `## 蒸汽前線` 之前加入：

```markdown
## 餘光登樓

火花會自動彈跳，你只要控制左右和放光。用 `←／→` 或 `A／D` 移動；**輕點** `Space` 照亮腳下的招牌，**長按**照亮四面八方，也包括頭頂。手機用左下的方向鍵與右下的放光鈕。`P／Esc` 暫停，`R` 免費重試，`F` 全螢幕，`M` 開啟選單。

招牌亮著才踩得住，大約 1.2 秒後熄滅；熄滅時可以直接穿過。從下方碰到亮著的招牌會撞頭，所以要先越過它再點亮。每次落地補滿三次放光，空中不會回復。

- 紅色招牌：亮著時碰到會扣 1 點生命，不要點亮它。
- 箭頭招牌：把你彈向箭頭的方向，向上的箭頭一次跳過三層。
- 閃爍燈管：中途會短暫斷電，越接近落地才點亮越安全。
- 開關招牌：每照一次就切換，不會自己熄滅。先關掉擋路的，再穿過去。
- 變電箱：點亮後不再熄滅，可以從下方穿過。
- 飛蛾：會飛向亮著的招牌，把光吃掉。

生命歸零或被日出追上就算失敗。三顆星分別是登頂、半數以上**完美落地**、同一局收齊三張底片。每次騰空只放一次光，而且在招牌剛亮起時踩上去，就是完美落地。

通過第 4 關後開放**不夜城**：沒有終點，日出越來越快，收集底片可以把它推遠，比誰爬得高。過關或不夜城結束後，點「看夜景」可以看到這一晚點亮的街景並存成圖片。
```

在「## 操作速查」的表格最後加入一列：

```markdown
| 餘光登樓 | A／D 或 ←／→ 移動；Space 輕點照腳下、長按全方向；觸控按鈕 | `P`／`Esc` 或按鈕 | `R` 免費重試本關 |
```

### 4.3 `docs/STORAGE_AND_PAYMENTS.md`

在 `### 蒸汽前線` 之前加入：

```markdown
### 餘光登樓

全程免費，不載入 CashLink SDK。`casharcade-afterglow-v1` 保存選中的關卡與模式、每關三顆星、最快時間、最高分與最高連擊，不夜城的最高公尺數、分數、連擊、底片與局數，以及減少動態效果設定。解鎖進度由依序過關的紀錄推導，不採用存檔中的數字。過關或不夜城結束的當下就會保存；兩個分頁同時開啟時會合併，各項保留較好的紀錄。重載從待命畫面開始，不恢復進行中的一局。儲存不可用時仍可遊玩，頁面會提示。音效與音樂沿用 `casharcade-afterglow-sound-muted`、`casharcade-afterglow-music-*`。夜景圖只在本機產生，不上傳。
```

### 4.4 `docs/DEVELOPMENT.md`

1. 兩處 `14 款` 改成 `15 款`（檔案分工表的 `neon-glow.js`，以及「## 霓虹光暈」第一句）。
2. 「## 街機手感模組（arcade-fx）」第一句的遊戲清單，在 `與 COGFRONT` 之前加上 `、餘光登樓`。
3. 在 `## 蒸汽前線模組（cogfront）` 之前加入：

```markdown
## 餘光登樓模組（afterglow）

| 檔案 | 職責 |
| --- | --- |
| `afterglow/levels.js` | 26 種可重複使用的片段（各高 500 單位）與 12 關組合；座標以高度向上為正 |
| `afterglow/engine.js` | 120 Hz 固定步長規則；輸入為 `setSteer()`、`press()`、`release()`，事件由 `drain()` 輸出 |
| `afterglow/endless.js` | 不夜城，繼承引擎；以種子隨機接上片段，10 單位為 1 公尺 |
| `afterglow/score.js` | 四首原創配樂，每首四個層次 |
| `afterglow/storage.js` | 存檔驗證、解鎖推導、分頁合併 |
| `afterglow/renderer.js` | 鏡頭、招牌、日出與特效；使用 `arcade-fx.js` |
| `afterglow/skyline.js` | 夜景圖的排版與繪製 |
| `afterglow/game.js` | 頁面流程、鍵盤／觸控、音訊與夜景圖面板 |

`tests/afterglow-replays.json` 保存 12 關的過關輸入，`tests/afterglow-endless-replay.json` 是種子 42 爬到 871 公尺的一局。兩者與引擎常數、關卡座標綁定；調整手感、關卡或日出速度後必須重新產生，不可為了通過測試而放寬斷言。瀏覽器診斷可讀取 `AfterglowApp.snapshot()`，它是唯讀的。

封面由 `assets/covers/afterglow-scene.html` 以專案內的 Three.js 算繪，不使用生圖工具；招牌只畫圖形，符合無文字規範。
```

### 4.5 `docs/TESTING_AND_DEPLOYMENT.md`

1. 「## 自動測試」第一個指令區塊中，在 `node --test tests/cogfront-*.test.mjs` 之前加入一行：

```sh
node --test tests/afterglow*.test.mjs   # 規則、12 關與不夜城重播、頁面、存檔、上架檢查
```

2. 測試對照表最後加入一列：

```markdown
| 餘光登樓 | [afterglow-engine.test.mjs](../tests/afterglow-engine.test.mjs)、[afterglow-stage2.test.mjs](../tests/afterglow-stage2.test.mjs)、[afterglow-stage3.test.mjs](../tests/afterglow-stage3.test.mjs)、[afterglow-page.test.mjs](../tests/afterglow-page.test.mjs)、[afterglow-storage.test.mjs](../tests/afterglow-storage.test.mjs)、[afterglow-launch.test.mjs](../tests/afterglow-launch.test.mjs) | 光圈與招牌規則、12 關與不夜城重播、配樂和聲、夜景圖、頁面流程與焦點、存檔合併、首頁與文件一致 |
```

---

## 5. 舊測試的必要更新

我已在副本照本文件全部做過一次。**除了下表，其他測試都不需要修改。**

| 檔案 | 更新 |
|---|---|
| `tests/arena-site.test.mjs` | 卡片數 `16` → `17`、`16 MACHINES ONLINE` → `17 MACHINES ONLINE`；加上 `href="./afterglow/"` 的檢查；頁面清單最後加入 `'afterglow/index.html'`；測試名稱 sixteen → seventeen |
| `tests/site-covers.test.mjs` | `covers.length` `16` → `17`；測試名稱 sixteen → seventeen |
| `tests/site-icons.test.mjs` | `pages` 清單在 `'tests/arcade-music.html'` 之前加入 `'afterglow/index.html'` |
| `tests/neon-glow.test.mjs` | `games` 清單最前面加入 `'afterglow'` |
| `tests/afterglow-page.test.mjs` | `./style.css?v=6` → `?v=7` |

---

## 6. 建議順序

1. 複製四個檔案。
2. 改首頁與首頁樣式。
3. 改遊戲頁的說明與淺色陰影。
4. 貼上五份文件的內容。
5. 更新第 5 節的測試，執行全部測試。
6. 在瀏覽器檢查首頁與遊戲頁：1280×800、375×812，深色與淺色主題。

---

## 7. 完成條件

- [ ] `node --test tests/*.test.mjs` 全部通過。
- [ ] 四個複製的檔案與 `docs/afterglow-stage4/` 完全相同。
- [ ] `afterglow/` 的所有 `.js` 沒有變動。
- [ ] `git diff --stat` 只有這些已追蹤的檔案：`index.html`、`style.css`、`README.md`、`docs/` 四份指南、第 5 節的前四個測試。
- [ ] 首頁第一張卡片是餘光登樓，點下去能進入遊戲；375 px 寬沒有橫向捲動。
- [ ] 遊戲頁的「CashArcade」標誌能回到首頁。
- [ ] 淺色主題下，遊戲畫面與右上工具列外圍沒有厚重的黑影；深色主題與手機版的外觀不變。
- [ ] 回報：改了哪些檔案、測試數量、與本文件不同的地方、沒有驗證到的事。然後停下來，等待審查。

---

## 8. 已經驗證與還沒驗證的事

- **Safari 核心**：已用 macOS 內建的 WebKit 實際載入遊戲。12 關與不夜城的重播結果和 Chrome 完全相同，沒有錯誤；1280×800、390×844、844×390 都沒有元件超出畫面，夜景圖能產生 PNG。
- **還沒驗證**：真的手機，包括觸控手感、聲音、瀏海與網址列。上架前由使用者試玩。
