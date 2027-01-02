# 開發指南

[回到 README](../README.md) · [測試與發布](TESTING_AND_DEPLOYMENT.md) · [存檔與付款](STORAGE_AND_PAYMENTS.md)

## 執行環境

這是獨立的靜態網站，遊玩使用現代瀏覽器的 Canvas 2D、WebGL2、Pointer Events、Web Audio、Web Storage 與 `requestAnimationFrame`。貪吃蛇、八秒共犯、星火玻璃工坊、霓虹強襲、霓虹甩尾、反應爐彈珠台與極光疾馳共用專案內的 Three.js r186，午夜物證社使用插畫與原生 DOM，其餘使用原生 Canvas；沒有前端框架、套件安裝、編譯、後端或環境變數。CashLink 只透過外部 SDK 接入部分重開流程，不需要把 CashLink 原始碼複製進來。

本機預覽方法見 [README](../README.md)。伺服器的網站根目錄必須是 CashArcade repository 根目錄，才能解析 `../audio.js`、封面與共用素材。遊玩不需 Node.js；開發測試請準備 Node.js 22 或更新版本，使用內建 `node:test`，不用 `npm install`。Python 3 只是 README 範例使用的靜態伺服器，也可替換為既有 HTTP 預覽工具。

## 檔案分工

| 路徑 | 職責 |
| --- | --- |
| [index.html](../index.html)、[style.css](../style.css)、[app.js](../app.js) | 首頁遊戲卡、版面、固定深色 |
| [audio.js](../audio.js) | 遊戲共用的短音效合成、音效靜音、聲部上限與峰值限制 |
| [music.js](../music.js)、[music-scores.js](../music-scores.js)、[expansion-scores.js](../expansion-scores.js)、[music.css](../music.css) | 配樂合成／排程與控制；蛇、飛行、打磚塊（`music-scores.js`）與甩尾、迷城、快遞、彈珠台、光路拼接（`expansion-scores.js`）的原創樂譜 |
| [neon-glow.js](../neon-glow.js) | 23 款 Canvas 遊戲共用的霓虹光暈後製（bloom）與遊戲區邊光標記 |
| [arcade-fx.js](../arcade-fx.js) | 共用街機手感：鏡頭震動、命中停頓／慢動作、閃光、粒子、得分飄字、關卡字卡、CRT 疊層與高解析度畫布 |
| [snake/game.js](../snake/game.js)、[snake/audio-events.mjs](../snake/audio-events.mjs) | 六方向輸入、介面、保存協調、音效與四階段配樂 |
| [snake/levels.mjs](../snake/levels.mjs)、[snake/engine.mjs](../snake/engine.mjs) | 十二關地形／種子、純三維規則、機關／道具、固定步進及 snapshot |
| [snake/tutorial.mjs](../snake/tutorial.mjs) | 獨立第0關、固定引導目標、免費重試、自由練習及教學存檔；無SDK依賴 |
| [snake/renderer.mjs](../snake/renderer.mjs)、[vendor/three-r186](../vendor/three-r186) | Three.js 立體場景、插值、實例化、反射／光暈、固定與觀察鏡頭 |
| [snake/storage.mjs](../snake/storage.mjs)、[snake/payment.mjs](../snake/payment.mjs) | 完整戰役存檔、已解鎖備援、單一重試 gate 與 SDK 恢復 |
| [flappy/game.js](../flappy/game.js)、[flappy/renderer.js](../flappy/renderer.js) | 飛行規則／輸入與獨立的小鳥、閘門、視差場景繪製 |
| [breakout/levels.js](../breakout/levels.js) | 30 個固定關卡、陣型、提示、配色、磚塊耐久、16 種道具 |
| [breakout/engine.js](../breakout/engine.js) | 純遊戲狀態、重力、多球、掃掠碰撞、機關、事件與 snapshot |
| [breakout/renderer.js](../breakout/renderer.js) | Canvas、粒子、霓虹流光、減少動態效果與低負荷裝飾模式 |
| [breakout/storage.js](../breakout/storage.js) | 存檔驗證、舊版遷移、寫入讀回確認、已付款備援 |
| [breakout/game.js](../breakout/game.js)、[breakout/payment-gate.js](../breakout/payment-gate.js) | 頁面控制、存檔／音訊協調、單一新局入口及 SDK 解鎖 |
| [missile/engine.js](../missile/engine.js)、[missile/renderer.js](../missile/renderer.js) | 20 關資料、砲台／敵人／城市／道具規則，以及 Canvas 特效 |
| [missile/game.js](../missile/game.js)、[missile/payment-gate.js](../missile/payment-gate.js) | 戰役 checkpoint、關間選擇、輸入、失敗後再玩付款與恢復 |
| [missile/score.js](../missile/score.js)、[missile/music.js](../missile/music.js) | 天盾的 20 關樂譜與共用配樂引擎轉接介面 |
| `assault/`、`arena/`、`asteroids/`、`bubbles/`、`aurora/` | 霓虹強襲、霓虹突圍、碎星獵手、光泡連鎖、極光疾馳（各自拆分為資料、引擎、渲染、輸入、存檔、配樂與控制器；詳見下方各節） |
| `drift/`、`circuit/`、`gravity/`、`reactor/`、`prism/`、`pulse/` | 霓虹甩尾、電路迷城、重力快遞、反應爐彈珠台、光路拼接、雙軌節奏（詳見文末各模組說明） |
| [heist/game.js](../heist/game.js) 與 `heist/` 模組 | 八秒共犯的控制器、六區機關、輸入錄影、3D 場景、平面備援及原創配樂 |
| [witness/game.js](../witness/game.js) 與 `witness/` 模組 | 午夜物證社的現場、證詞、排除推理、指控和案件簿 |
| [glass/game.js](../glass/game.js) 與 `glass/` 模組 | 星火玻璃工坊的塑形、委託、Three.js 玻璃、展覽館與圖片輸出 |
| [dragon/game.js](../dragon/game.js) 與 `dragon/` 模組 | 巨龍分贓大會的牌桌、對手、三種模式、戰績與帳本 |
| [glyphshift/game.js](../glyphshift/game.js) 與 `glyphshift/` 模組 | 偏旁大挪移的拆字、場景、解題提示、隱印與圖鑑 |
| [cuts/game.js](../cuts/game.js) 與 `cuts/` 模組 | 三刀造橋局的切線、結構模擬、車隊、回放與工區 |
| [thunder/game.js](../thunder/game.js) 與 `thunder/` 模組 | 雷雨照相館六座城市、閃電時序、同片多曝、圖鑑與照片輸出 |
| [tidekeeper/game.js](../tidekeeper/game.js) 與 `tidekeeper/` 模組 | 潮汐牧場的五海域、水道模擬、無盡潮汐、主選單與六首配樂 |
| [express/game.js](../express/game.js) 與 `express/` 模組 | 末班甩掛的切線投遞、六區合約、無盡接力、落點刻度、夜班電台和靠站紀錄 |
| `cogfront/`、`afterglow/`、`ferry/`、`sixfold/` | 蒸汽前線、餘光登樓、夜市別翻船、鏡花六影（各檔案職責詳見下方專屬模組表） |
| [assets/covers](../assets/covers)、[assets/brand](../assets/brand)、[brand.css](../brand.css) | 遊戲封面、Logo／圖示、共用頁首圖像樣式 |
| [site.webmanifest](../site.webmanifest)、[favicon.ico](../favicon.ico) | 相對作用範圍與圖示；目前沒有 Service Worker／離線快取 |
| [tests](../tests) | Node 假環境測試、關卡對照頁與原生音訊量測頁 |

各遊戲自己的 `index.html` 與 `style.css` 負責頁面及響應式版面。不要把首頁導覽、付款與物理規則都塞進 renderer。

## 邏輯尺寸與更新方式

| 遊戲 | 邏輯畫布 | 遊戲更新 |
| --- | --- | --- |
| 貪吃蛇 | 10 × 10 × 3 至 14 × 14 × 5 三維格點 | 10 ms 固定模擬；正式每格 250–160 ms、教學預設800ms（原400ms的0.5–2倍可調），渲染獨立插值 |
| 打磚塊 | 720 × 540 | 引擎 120 Hz 固定物理步進、掃掠碰撞；控制器安排畫格 |
| 霓虹飛行 | 720 × 540 | 畫格 delta 更新重力／閘門；renderer 與碰撞圈分離 |
| 霓虹天盾 | 960 × 720 | 引擎按 delta 更新戰役；控制器處理畫格與單次按壓 |
| 霓虹強襲 | 540 × 780 | 120 Hz 固定物理步進、掃掠碰撞 |
| 霓虹甩尾 | 1000 × 760 物理座標，3D 視窗自適應 | 120 Hz 基準搭配護欄子步進（<= 2 px） |
| 電路迷城 | 850 × 700 | 150 ms 固定格步進，渲染器插值 |
| 重力快遞 | 1000 × 600（窄螢幕視野 720 × 600） | 120 Hz 固定物理步進 |
| 反應爐彈珠台 | 600 × 920 | 120 Hz 固定物理步進與高速自適應子步進 |
| 光路拼接 | 368 × 620（8 × 14 格） | 依等級落下計時與鎖定延遲（最多 8 次重設） |
| 雙軌節奏 | 800 × 800 | AudioContext 音訊時鐘判定與 25 ms 前瞻排程 |
| 霓虹突圍 | 720 × 720 | 120 Hz 固定步進 |
| 碎星獵手 | 720 × 720 | 120 Hz 固定步進與掃掠碰撞 |
| 光泡連鎖 | 404 × 565 | 120 Hz 固定步進與六鄰格射線／圓形碰撞 |
| 極光疾馳 | 自適應 WebGL 2 與 720 × 450 特效層 | 120 Hz 固定步進，按里程建立道路與車流 |
| 蒸汽前線 | 960 × 540 | 120 Hz 固定步長與種子隨機 |
| 餘光登樓 | 420 × 680 | 120 Hz 固定步長 |
| 夜市別翻船 | 960 × 540 | 引擎固定 120 Hz，背景以 8 Hz 更新，畫面由 requestAnimationFrame 驅動 |
| 八秒共犯 | XZ 平面 15.3 × 8.3 | 固定 120 Hz，每輪 960 步，WebGL 2 與 Canvas 2D 共用模擬 |
| 午夜物證社 | 1672 × 941 插畫與百分比定位按鈕 | 事件驅動，操作時更新筆記、已喚醒物品和指控，無計時器 |
| 星火玻璃工坊 | 自適應 WebGL 2 與工具指示層 | 25 道玻璃環，以不超過 1/60 秒的子步更新熱量與厚度，退火後按需繪製 |
| 巨龍分贓大會 | 原生按鈕與自適應牌桌 | 每次確認才結算分配，Canvas 只繪製硬幣與火星 |
| 偏旁大挪移 | 文字部件按鈕與 Canvas 畫卷 | 交換與尋路離散計算，行走、天氣和換字依畫面時間繪製 |
| 三刀造橋局 | 垂直平面公尺座標，Canvas 正交投影 | 固定 90 Hz 物理步進，回放每秒約 30 筆 |
| 雷雨照相館 | 16:9 畫面百分比座標，沖印 1600 × 900 | 依經過秒數計算雷擊和曝光，畫質縮放不影響評分 |
| 潮汐牧場 | 1000 × 480 水道座標，直向交換座標軸 | 固定 60 Hz，以曲線弧長決定移動，雙層 Canvas 與 DOM 水閘共用投影 |
| 末班甩掛 | 742 × 584 內的環形軌道平面，半徑 226 | 固定 120 Hz，瞄準預測和實際投遞共用步進，Canvas 2D 斜投影 |
| 鏡花六影 | 640 × 640（圓盤半徑 300） | 120 Hz 固定步長 |

CSS 顯示尺寸不等於遊戲座標。修改拖曳／瞄準時，先用 Canvas 的 `getBoundingClientRect()` 把 client 座標轉回邏輯尺寸；高像素密度與手機縮放不能改變碰撞規則。

物理、計分、道具及勝敗由引擎／控制器決定，renderer 只呈現結果。視覺粒子、鏡頭震動或音訊失敗不能改變分數、消耗解鎖或推進關卡。夜市別翻船保留亮暗主題切換並讀寫 `casharcade-theme`，八秒共犯以 `casharcade-heist-theme` 單獨保存。兩者皆預設深色。首頁與其餘遊戲固定深色。

## 維護關卡與機關

貪吃蛇使用 ES modules 與相對路徑 import map。`snake/levels.mjs` 的十二關包含三維牆體、出口、傳送門、雷射、炸彈數、配樂章節與種子；`engine.mjs` 不依賴 DOM／WebGL。改關卡時要用完整移動回放驗證可通關，不能只測連通性。每步 snapshot 包含蛇身、方向、物件、遊玩時鐘、道具和隨機種子；恢復後一律先暫停。Three.js 固定版與 MIT 授權位於 `vendor/three-r186/`，不使用執行期 CDN。

打磚塊在 `createLevel(index, wave)` 逐關定義，index 為 0–29；`TITLES`、`TIPS`、`PALETTES`、`PATTERNS` 要保持對應。新增機關要同步碰撞、snapshot／restore、存檔驗證與 renderer；不可破壞物不能算清關目標。第 29 關三幕與第 30 關核心分段都有進度旗標，不能只改初始陣型。道具機率／保證掉落以該關資料為準。

天盾的 `LEVELS` 在 `missile/engine.js`，包含名稱、敵人數、基速、間隔、波數、齊射數、陣型與敵人種類；畫面關卡為 1–20。調整關數時，也要檢查 checkpoint 驗證、最後關勝利、升級上限、頭目邏輯與樂譜對應。

打磚塊引擎提供 CommonJS 匯出供 Node 測試使用；天盾測試則以 `node:vm` 載入並讀取 `scope.NeonDefense`，沒有 CommonJS 匯出。瀏覽器分別使用 `NeonBreakout`／`NeonDefense` 全域介面。除蛇、電路迷城、八秒共犯與末班甩掛的 module 控制器外，現有 HTML 使用有順序的 `defer` script，新增檔案時保留資料／引擎／渲染／存檔先於頁面控制器，音效／配樂引擎先於呼叫端。不要把這些 script 隨意改成 `async`。

## 強襲與突圍模組

`assault/engine.js` 以 540 × 780、120 Hz 計算飛行與碰撞。`game.js` 管理鍵盤、相對拖曳、第二指慢飛和狀態切換。`renderer.js` 動態載入 `flight.js`，以 Three.js 透視鏡頭將 z = 0 的戰鬥平面映射到同尺寸的 Canvas 提示層。`fleet.js` 建立機隊及機械頭目，`sectors.js` 用兩組共用模型循環捲動，光暈與環境貼圖共用 `aurora/optics.js`。請用 HTTP 預覽 3D。直接開啟本機檔案、模組載入失敗或喪失 WebGL2 時，沿用同一引擎切回 2D。

`arena/` 為 720 × 720、120 Hz，載入順序為 `data → storage → engine → renderer → input → music → game`，共用音效／配樂先於控制器；所有 script 保持 `defer` 順序。

`NeonArena.Game` 提供 `start(checkpoint)`、`update(dt, input)`、`dash(input)`、`getUpgrades()`、`chooseUpgrade(id)`、`checkpoint()`、`retry()`、`drain()`。引擎不碰 DOM、音訊與儲存；renderer 與控制器消費 `arc`、`chain`、`dash`、`explode`、`bossDown`、`overload` 等事件。

引擎狀態為 `running / upgrade / lost / won`；控制器另管理 `ready / paused / transition`。頭目解體轉場不更新規則，暫停時連轉場計時也凍結。開局／重試／恢復清除按鍵及觸控，滑桿保留原生鍵盤行為。

瞄準指示和電弧射擊都呼叫 `firstTarget()`，以射線與圓形交點選第一個目標，每次攻擊用 ID 集合排除重複跳躍。爆炸消費佇列快照，新爆炸下次更新才執行，死亡標記阻止反覆引爆／計分。能量柱與裝飾沒有玩家碰撞。敵人上限 100、敵彈 240、規則殘影 60、視覺殘影 40、粒子 240、光環 32。

每首 `NeonArenaScore` 主題有 16 小節，使用共用音樂排程與自訂鼓花（`fills: false`）。普通波增援到 35% 或場上有 4 個敵人時進入 `pressure`，到 72% 或 7 個敵人時進入 `surge`。頭目生命降至 65% 進入 `pressure`，低於 30% 進入 `overload`。同波只往上切換，下一小節生效。試聽與實戰共用音量、靜音與合成器，試聽僅在開場可用。

首頁強襲使用無文字封面 `assets/covers/assault.jpg`（舊 `assault.svg` 僅保留為歷史稿）、突圍大廳與開場共用 `assets/covers/arena.jpg`（回合內使用 Canvas），另有[生成提示](../assets/covers/arena-prompt.txt)。`node tests/serve.mjs` 啟動預覽並支援 `/CashArcade/` 子路徑。

## 音效與配樂介面

極光疾馳位於 `aurora/`。引擎以 120 Hz 更新里程、連續轉向、氮氣、車流與掃掠碰撞，車速使用公尺每秒。`course.js` 沿道路樣本積分出三維中心線，以公尺對齊車道、彎道與隧道。只保留附近五段各 100 公尺的實例化景物，換關時釋放舊資源。`vehicles.js` 建立車體、輪組、方向燈、路障與補給。`race.js` 管理場景、車流重用與追車鏡頭。`optics.js` 使用鏡像攝影機、濕地著色器、光暈與色調映射，支援浮點色彩緩衝時啟用 HDR。減少動態會關閉鏡頭晃動、速度模糊和雨絲。

透過本機伺服器或 GitHub Pages 開啟 3D 版。直接開啟檔案、無法載入 WebGL 2 或失去繪圖環境時，`renderer.js` 使用 Canvas 2D，沿用同一套進度、物理與輸入。

`AuroraScore` 使用共用八小節配樂介面，終段變奏於下一小節銜接。引擎與雨聲使用同一組循環節點，隨車速與隧道狀態調整，和九種短音效共用混音匯流排。封面以 imagegen 生成原創無字 JPEG，提示見 [aurora-prompt.txt](../assets/covers/aurora-prompt.txt)。

光泡連鎖位於 `bubbles/`。404 × 565 邏輯畫布，盤面採交錯六鄰格。純規則引擎用同一次射線／圓形碰撞計算牆面反彈、預覽吸附與飛行軌跡。控制器以 120 Hz 更新飛行，落點以連通搜尋找同色群，再由頂列搜尋留下的泡泡。結晶每發最多承受一層傷害，解除支撐時可直接落下。變更關卡後執行 `node --test tests/bubbles.test.mjs` 檢查十八關的正常輸入回放。

三首原創樂譜使用共用 `CashArcadeMusic` 介面。首次降板在下一小節增加配器，發射、反彈、消除、掉落與道具音色由共用合成器播放。原創封面使用內建 imagegen，生成提示見 [bubbles-prompt.txt](../assets/covers/bubbles-prompt.txt)。

碎星獵手位於 `asteroids/`。`NeonAsteroids.Game` 提供 `start(checkpoint)`、`update(dt,input)`、`retry()`、`checkpoint()`、`nextCheckpoint()` 與 `drain()`。控制器以 120 Hz 執行四個布林操作，引擎以最短環繞距離推進、掃掠碰撞和計算引力。渲染器繪製跨界副影，頭目部件及武器的受擊結果由引擎管理。關卡資料包含生成時間、敵艦、井位置與頭目類型。

`StarshardScore` 使用既有 `profile` 與 `notesForStep` 介面。六首原創八小節樂曲共用合成混音，第九關低血量排入下一小節過載版。推進聲由唯一的合成聲源送入共用匯流排。封面為 imagegen 原創無字 JPEG，提示保存於 [asteroids-prompt.txt](../assets/covers/asteroids-prompt.txt)。

短音效由 `CashArcadeAudio.create({ storageKey, toggleButton, outputLevel, musicMix })` 建立：

- `play(effectName, delay = 0)`：只接受 `audio.js` 的 `EFFECTS` 白名單，delay 單位秒、限制在 0–1；未知音效安靜忽略。
- `resume()`、`toggleMuted()`、`isMuted()`：在玩家操作時喚醒及切換音效。取消靜音會播放確認音。
- `musicOutput()`：提供延遲建立的 `{ context, destination }` 給配樂共用；不代表開始遊戲或付款成功。

每組 tone 為 `[起始 Hz, 結束 Hz, 秒數, 延後秒數, 音量, 波形, 可選保持秒數]`；`noise` 是 `[秒數, 音量, 低通 Hz]`，`minGap` 是毫秒。新音色要有清楚起音與足夠時長，並測試單音與密集混音；不能只靠提高全站增益。既有 +18 dB 合成增益、限制器及最多 40 聲部需一起考量。

配樂由 `CashArcadeMusic.create()` 接收 UI 元素、`score`、`storagePrefix` 及可選 `audioOutput`，回傳 `start(level, phase)`、`pause()`、`resume()`、`phase(value)`、`duck()`、`wake()`。樂譜提供 `profile(level, phase)` 及 `notesForStep(profile, index)`。階段變化於下一小節接續，重開／換關重設樂句，暫停後續播不能重複建立排程。

`CashArcadeMusic.synth(context, destination, { fills })` 是所有遊戲共用的音色層，樂譜仍是唯一的旋律與和聲來源：

- 主旋律為方波＋微走音鋸齒波，經濾波包絡；長音才加延遲顫音。echo、琶音、鼓組分別放在不同聲像位置。貝斯為三角波疊低通方波。大鼓有起音 click，小鼓是高通噪音加音高本體，hi-hat 偏右。
- 衍生編曲：每小節第一拍若有 bass，就加一組慢起音 pad（bass 音高 +24、+31 半音，只疊八度與五度，不改作曲和聲）；每四小節樂句的最後三個十六分音符若沒有小鼓，就補一段 snare pickup，下一句開頭補一記 crash。節奏遊戲（`pulse/audio.js`）以 `{ fills: false }` 關閉補鼓，避免干擾判定拍點。
- 空間：瀏覽器支援時，會建立 1.7 秒立體聲房間殘響，以及依 BPM 同步的附點八分回音（回授經低通）。兩者都回到 compressor 之前，所以仍受原本的 limiter 約束；`silence()` 會同時靜音殘響與回音的回送，暫停時不會留下尾音。
- `createConvolver`、`createDelay`、`createStereoPanner` 與 oscillator `detune` 都做功能偵測；缺少時退回乾聲、置中，舊瀏覽器與 Node 測試的假 context 照常運作。

`audio.js` 的音效定義格式不變。播放時，每個 tone 依掃頻自動加層：非正弦波加 +8 cents 同度、低於 170 Hz 的撞擊加 sub-octave 正弦、從 380 Hz 以上往上掃的提示音加高八度閃光。同一音效的第 2 個以後的 tone 會左右展開；整體再經 0.55 秒房間殘響。聲部上限仍以作者定義的 tone 計算。可用 `tests/arcade-music.html` 的離線渲染量測峰值與削波。

蛇、飛行、打磚塊、八秒共犯、末班甩掛、潮汐牧場、雷雨照相館、三刀造橋局、偏旁大挪移、巨龍分贓大會與星火玻璃工坊傳入 `sound.musicOutput`，共用音訊 context 與最終混音限制；天盾目前透過 `NeonDefenseMusic` 轉接，共用合成器但不傳這個音效匯流排。音樂開關、音量與音效靜音是獨立儲存鍵。待命、重載提示、付款、失敗及勝利不啟動背景配樂，音樂程式不得直接呼叫 `unlock()`。

## 霓虹光暈

除 3D 貪吃蛇（Three.js `UnrealBloomPass`）與蒸汽前線（不套霓虹光暈）外，八秒共犯在 3D 場景以局部光暈標示機關，星火玻璃工坊以 Three.js 著色器模擬玻璃反光與熔融光，午夜物證社以 CSS 標記可操作物品。23 款遊戲的 2D Canvas 畫面在 renderer 畫完一幀後呼叫共用的 `neon-glow.js`，其中霓虹強襲、霓虹甩尾、極光疾馳與反應爐彈珠台只在 2D 備援時呼叫。

```js
renderer.draw(game, theme);
globalThis.CashArcadeNeon?.apply(canvas, { theme, strength: 1 });
```

- 流程只用 `drawImage` 與合成模式，不依賴 `ctx.filter`：縮小到 1/4 解析度 → 以 `darken`＋`difference` 做亮度門檻 `max(x − threshold, 0)` → `lighter` 增益 → 再縮小兩級取得中、遠距光暈 → 以 `lighter` 疊回主畫布。主畫布的 transform、合成模式與 alpha 都會還原。
- 參數：`strength`（整體強度，預設 1）、`threshold`（0–0.95，預設 0.45，越高越只剩最亮物件發光）、`spread`（中遠距光暈比例，預設 1）、`gain`（門檻後加倍次數，預設 1）。大片亮色背景（如碎星獵手的星雲、霓虹飛行的月亮）要提高 `threshold`、降低 `spread` 或把背景調暗到門檻以下，避免整片發白。
- 淺色主題、沒有 DOM、或 context 不完整（Node 測試的假 ctx）時為 no-op；呼叫處一律用 `?.`，所以 vm 載入 `game.js` 的頁面測試不需要載入此檔。
- 效能保護：`apply` 連續 24 幀超過 4 ms 會降到 1/8 解析度，仍過慢就停用到換頁。`CashArcadeNeon.stats(canvas)` 可查看目前解析度與最後一幀耗時。
- 第一次套用時，若 canvas 的父容器已定位，會加上 `neon-glow-host`；`brand.css` 在深色主題下以 `::after` 內陰影畫出燈管邊光，不改版面、不攔截指標事件。
- 新遊戲：頁面在 `game.js` 之前載入 `<script src="../neon-glow.js?v=1" defer></script>`，並在每次實際重畫後呼叫一次 `apply`（只在畫面變動時重畫的遊戲不要每幀都呼叫，否則光暈會重複疊加）。

## 街機手感模組（arcade-fx）

`arcade-fx.js` 提供 `globalThis.CashArcadeFX`，目前用於碎星獵手、霓虹突圍、重力快遞、光路拼接、電路迷城、霓虹飛行、霓虹打磚塊、光泡連鎖、霓虹強襲、極光疾馳、雙軌節奏、霓虹甩尾、反應爐彈珠台、餘光登樓、鏡花六影與 COGFRONT（3D 貪吃蛇、霓虹天盾與夜市別翻船不使用）：

- `fitCanvas(canvas, w, h, maxDpr = 2)`：依 devicePixelRatio 設定實際像素並回傳倍率；renderer 以 `setTransform(ratio, …)` 用邏輯座標作畫，Retina 不再模糊。
- `createFx({ reduced })`：以秒推進，與幀率無關。
  - `shake(amount)`：trauma 平方衰減的鏡頭震動，有上限。
  - `hitStop(s)`、`slowMotion(s, scale)` 與 `timeScale()`：遊戲迴圈以 `accumulator += dt * (renderer.timeScale?.() ?? 1)` 套用，只縮放模擬時間。
  - `flash`、`popup`、`burst`（spark／shard／ring／smoke，以加色繪製）與 `banner`。
  - 在 renderer 開頭呼叫 `apply(ctx)` 套用震動，結尾呼叫 `draw(ctx, w, h)` 畫出特效。
- 開啟減少動態效果時，不震動、不做命中停頓、粒子減到 1/4，字卡改為淡入淡出。
- `crt(ctx, w, h, strength)`：淡掃描線與暗角，只在深色主題使用。
- 沒有 DOM 或 Canvas 時，以上全部安全退化，renderer 的 Node 測試不需載入此檔。
- 呼叫順序：renderer 先用 FX 畫完，`neon-glow.js` 再對整個畫面做光暈。
- 雙軌節奏只用粒子、閃光與飄字，不呼叫 `hitStop`／`slowMotion`：譜面跟著音訊時鐘走，凍結模擬會讓判定與音樂脫節。
- 霓虹甩尾的 `screenFx` 根據 3D 車位投影產生撞擊火花、震動與閃光。2D 備援另用 `worldFx` 畫世界座標的火花與飄字。減少動態效果時改用固定全景。
- 會在遊戲結束後繼續播放特效的頁面，以 renderer 的 `busy` 決定是否還要重畫。

節奏調整（第一批）：
- 碎星獵手：群組從 0.3 秒開始，在原時長約 55% 內部署完；第 1、2 關增加群組；預警 0.8 秒。
- 霓虹突圍：各波部署時間縮短約 45–57%，敵人數不變；預警 0.7 秒。
- 重力快遞：整條路線依首個障礙位置前移最多 300 px，首個危險約在 0.7–1.3 秒出現；雷射與浮台的相位同步前移，所有既有 replay 路線（含 ±8 px 容差）照樣成立。
- 光路拼接：第 1 關落速 0.85 → 0.70 秒、每級 −0.05；消除停頓 0.5 → 0.3 秒，改用動畫填滿。
- 電路迷城：每步 0.15 秒不變，因為三星時間門檻綁在這個數值上。

## 午夜物證社模組（witness）

- [案件](../witness/cases.js)按[場景](../witness/rooms.js)內的物品順序提供六份證詞。[隨機案件](../witness/random.js)會用同一種格式重建訪客與線索。
- [推理規則](../witness/engine.js)將每份證詞限制的組合取交集，枚舉三次喚醒內的最小充分證據組。新增案件要同時檢查文字與規則，可執行 `node --test tests/witness.test.mjs`。
- [紀錄](../witness/records.js)只保存選擇與隨機種子。[聲音](../witness/score.js)沿用共用合成器。插畫與 `-prompt.txt` 放在相同目錄。詳見[開發與驗收](WITNESS.md)。

## 星火玻璃工坊模組（glass）

- `kiln.js` 處理溫度、厚度、工具與退火，`orders.js` 定義委託和星數，`archive.js` 管理本機草稿與展品。
- `renderer.js` 產生玻璃和配件的立體網格，`optics.js` 計算折射與紋路，`guide.js` 繪製量尺和工具。存檔只保存形狀與材質資料。
- [模組說明與測試](GLASS.md)包含 30 件委託的驗收方式、展品匯出與瀏覽器檢查。

## 巨龍分贓大會模組（dragon）

- `loot.js` 定義寶物、套裝與分配。`deals.js` 定義戰役牌序及錦標賽抽籤。`rivals.js` 只用已公開的雙方收藏、本輪牌與是否末輪來選擇。
- `engine.js` 負責輪替、結算、循環賽與重播。`archive.js` 以合法決策重建對局。`game.js` 管理介面和指標輸入，`renderer.js` 呈現特效，`score.js` 提供六首主題曲。
- 改牌序或策略後，執行 `node --test tests/dragon.test.mjs` 重播每桌的三星路線，並檢查舊存檔相容性。詳見[巨龍分贓大會](DRAGON.md)。

## 偏旁大挪移模組（glyphshift）

- `glyphs.js` 以字形和部件建立雙向索引。`chapters.js` 定義 30 個初盤與各處的效果需求。`engine.js` 使用同一交換函式處理輸入、尋路和進度重播。
- `renderer.js` 繪製紙鶴與環境。`game.js` 控制鍵盤、指標、章節、音樂與圖鑑。`archive.js` 使用前會檢查相鄰盤面是否能靠一步合法交換產生。
- 新增字或關卡時，執行 `node --test tests/glyphshift.test.mjs` 檢查最短解、隱印與可收錄範圍。詳見[偏旁大挪移](GLYPHSHIFT.md)。

## 三刀造橋局模組（cuts）

- `geometry.js` 處理有限長度線段與凸多邊形。工地由 `sites.js` 定義，`engine.js` 將每塊樓板與接縫放進本機 [Planck.js](../vendor/planck-1.4.2/README.md) 的世界，切割和車輪碰撞共用平面座標。
- `renderer.js` 投影有厚度的稜柱、車隊和工地，反投影到切割平面。`game.js` 處理互動、失焦暫停、慢動作回放與選單。回放只讀取這次模擬的快照。
- 改機關後以 `tests/cuts.test.mjs` 驗證 `tips.js` 的每組建議切線。完整玩法與驗收見[三刀造橋局](CUTS.md)。

## 雷雨照相館模組（thunder）

- `cities.js` 定義六種生物的部位座標、照明順序和任務。更換圖像時也要核對白圈和暗處遮罩。舊版底片依這組資料還原，規格變更前需考慮存檔遷移。
- `engine.js` 共用閃電時序、取景與計分。`renderer.js` 將夜色、曝光遮罩及泛白疊成照片。取景框、雨和光暈只畫到即時畫面。
- `archive.js` 管理相簿和圖鑑，`score.js` 提供六首配樂。詳見[五階段開發與驗收](THUNDER.md)。

## 潮汐牧場模組（tidekeeper）

- `tidekeeper/reefs.js` 定義 30 關，`tidekeeper/engine.js` 結算分流、排隊、換潮和機關。`tidekeeper/waves.js` 產生無盡水道並試跑參考解法。進度由 `storage.js` 和 `endless.js` 分開保存。
- `tidekeeper/game.js` 管理主選單、操作和結算。`tidekeeper/renderer.js` 依同一組水道座標重畫魚群、水紋和終點。系統要求減少動態時略過裝飾動畫與光暈。主選單與大廳共用[無字封面](../assets/covers/tidekeeper.jpg)和[提示](../assets/covers/tidekeeper-prompt.txt)。
- `tidekeeper/score.js` 和 `tidekeeper/soundtrack.js` 提供五個海域及無盡模式的配樂與試聽。共用 `CashArcadeMusic.create` 預設保留原有過門鼓，潮汐牧場傳入 `fills: false`，讓水閘與倒數音效更清楚。詳見[遊戲與驗收說明](TIDEKEEPER.md)。

## 末班甩掛模組（express）

- `express/engine.js` 以固定步長計算切線發射、滑行阻力、磁力和海風。`express/contracts.js` 定義六區合約，`express/relay.js` 沿用同一套軌道計算並加入靠站整備與快遞規則。`express/storage.js` 分開保存自由路線、合約及接力成績。
- `express/game.js` 先依輸入時間推進列車再甩掛。`express/feedback.js` 將預測或抵站落點換算成相對月台的偏移，包含逆向和雙月台。`express/renderer.js` 快取靜態海港與鐵橋，`express/scenery.js` 的環境動畫置於兩層之間。低核心或小記憶體裝置限制畫布像素比為 1.25。
- `express/score.js` 依港區提供 16 小節主題。`express/soundtrack.js` 負責切台、試聽、倒數提示與事件音效。使用站內 Web Audio 合成器。只在發車或點試聽時播放音樂，暫停與切出分頁時停止。快遞與最後兩節在小節邊界切換編曲。
- 調整速度、月台或風力後，執行 `node --test tests/express*.test.mjs`，確認 `tests/express-rides.mjs` 的實際按鍵可取得全部星星，並重播 180 站接力。[驗收說明](EXPRESS.md)與[無字封面提示](../assets/covers/express-prompt.txt)隨遊戲保存。

## 八秒共犯模組（heist）

| 位置 | 職責 |
| --- | --- |
| `levels.js`、`operations.js`、`finale.js`、`demo.js` | 六區關卡、目標、機關與可逐步驗證的通關輸入 |
| `engine.js`、`circuits.js`、`security.js` | 每步套用按鍵、判定機關、警戒和勝敗。重錄時，後面的分身只顯示預覽 |
| `timeline.js`、`tracks.js`、`storage.js` | 錄影的編解碼、時間軸、分次補星、草稿和通關回放 |
| `renderer.js`、`art.js`、`floor-plan.js`、`overlay.js` | 3D 場景、人物、2D 備援與兩者共用的標記定位 |
| `score.js`、`soundtrack.js` | 每五關一首 16 小節原創曲。透過共用 `music.js` 和 `audio.js` 混音，在警報與交接時壓低樂聲 |
| `game.js`、`index.html`、`style.css` | 大廳往返、鍵盤與多指操作、回放鏡頭、設定、失焦暫停及響應式介面 |

修改機關後，先以 `node --test tests/heist*.test.mjs` 重演關卡。調整回放格式時核對關卡版本，避免讓舊操作在新場景觸發不同的門。回放的裝飾動態跟隨模擬時間。減少動態時保留角色位置、警衛視野、光束與機關狀態。裝置核心數或記憶體較低時，3D 畫布像素比上限為 1.25，持續繪製過慢也會套用此限制。

[第五階段驗收](HEIST_STAGE5.md)記錄雙路徑與五人終局實測。[封面生成提示](../assets/covers/heist-prompt.txt)與無字 JPEG 一起保留。

## 鏡花六影模組（sixfold）

| 檔案 | 職責 |
| --- | --- |
| `sixfold/levels.js` | 三章（`CHAPTERS`）12 關的鏡數、軸向、轉速、花瓣目標、滿格星等與雜訊參數 |
| `sixfold/engine.js` | 120 Hz 固定步長純規則引擎（圓盤半徑 300，原點在中心）；輸入為 `setMove()`、`setTarget()`、`release()`，事件由 `drain()` 輸出 |
| `sixfold/endless.js` | 無盡萬花，繼承引擎；前 9 朵依序導入鏡陣與雜訊，之後輪流重複第 6–9 朵並逐輪加難，換鏡時清空雜訊並發出 `bloom` 事件 |
| `sixfold/score.js` | 四首多利安調式原創配樂（單影、十字迴廊、六瓣、無盡萬花），後 8 小節為前 8 小節倒影，各有四個編曲層次 |
| `sixfold/storage.js` | 存檔驗證、關卡與無盡開放推導、分頁合併與紀錄刷新判斷 |
| `sixfold/coach.js` | 第 1 關互動教學的純邏輯狀態機（6 步驟、僅達成動作才打勾、被撞與滿格替換文案、跳過與退回、標示對象與呼吸相位），不碰 DOM、畫布、音訊與存檔，對 `game` 唯讀 |
| `sixfold/renderer.js` | 640×640 邏輯畫布、離線花窗快取、六種雜訊與殘影、換鏡轉場、`arcade-fx.js` 特效與 1200×1200 過關花窗卡（`drawCard`） |
| `sixfold/bouquet.js` | 萬花圖的純函式圓盤排版（`layout`，最多 13 朵）、縮圖繪製與 1200×1200 萬花圖匯出（`drawBouquetCard`） |
| `sixfold/game.js` | 頁面流程、鍵盤與相對拖曳、音訊／配樂、抽屜選單、本機 PNG 匯出與唯讀診斷 |

`tests/sixfold-replays.json` 保存 12 關的三星過關輸入，與引擎常數及關卡參數綁定；調整手感、鏡面或關卡數值後必須重新產生，不可為了讓測試通過而放寬斷言。瀏覽器診斷可讀取 `SixfoldApp.snapshot()`，它是唯讀的。

封面由 `assets/covers/sixfold-scene.html` 以專案內的 Three.js 算繪，不使用生圖工具，符合無文字規範。

## 夜市別翻船模組（ferry）

| 檔案 | 分工 |
| --- | --- |
| `ferry/levels.js` | 六港 30 晚、12 道菜、特殊事件、招牌菜與攤位位置 |
| `ferry/engine.js` | 左右移動、烹調、客人、營收、船身負重與水位。翻面時機開始送出 `flip`，玩家操作成功送出 `turned` |
| `ferry/endless.js` | 用固定種子重現無盡模式的排隊、換菜、港口與天候 |
| `ferry/storage.js` | 驗證與合併星星、解鎖和五項個人紀錄 |
| `ferry/shift.js` | 保存失敗、付款意圖和已解鎖狀態，恢復關卡與無盡模式的局中進度 |
| `ferry/payment-gate.js` | 核對 CashLink 付款用途、確認解鎖及處理取消、連線失敗與彈窗阻擋 |
| `ferry/harbor.js`、`ferry/cast.js`、`ferry/renderer.js` | 快取港景與人物姿勢，繪製爐台、翻面、抽水、煙火和進水警示 |
| `ferry/score.js` | 依港口編號 1 至 6 選曲，每首 16 小節，由共用 `music.js` 合成 |
| `ferry/game.js` | 大廳和遊戲介面、輸入、設定、配樂、音效與深色主題光暈 |

關卡和無盡模式都由 `level.region` 選用港景及曲目。開攤後才啟動配樂，無盡換港時重新選曲。進水、翻面和事件預警會短暫降低配樂音量。音效見共用 `audio.js` 的 `ferry` 系列。作業系統設定減少動態時會停用裝飾動作，保留水位、傾斜、指向和操作時限。

第 18 號卡片使用 [ferry.jpg](../assets/covers/ferry.jpg)，由 imagegen 參考打磚塊、天盾和霓虹飛行的用色與材質生成，轉存為 1672 × 941 JPEG。[完整生成提示](../assets/covers/ferry-prompt.txt)及[整合驗收](FERRY_STAGE5.md)隨專案保存。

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

## 蒸汽前線模組（cogfront）

| 檔案 | 職責 |
| --- | --- |
| `cogfront/data.js` | 主角、五種兵種、五種敵人、兩名頭目、8 關波次（駐軍、高峰、細流）與升級表 |
| `cogfront/engine.js` | 120 Hz 固定步長規則，以 seed 決定隨機；輸入以 `attack()`、`skill()`、`dodge()`、`deploy()`、`toggleOrder()` 排入下一步，事件由 `drain()` 輸出 |
| `cogfront/renderer.js` | 五層視差場景、程式關節動畫角色、頭目預警、HUD；使用 `arcade-fx.js`，不套霓虹光暈與 CRT |
| `cogfront/art.js`、`cogfront/art/files.js` | 74 個 CG 槽位；只載入 `files.js` 列出的檔案，其餘維持程式繪製。每關只下載共用角色、該關區域的背景與該關頭目，開打時釋放其他區域的圖 |
| `cogfront/storage.js`、`input.js`、`music.js`、`game.js` | 存檔與工坊、鍵盤／觸控、四首原創進行曲、頁面流程 |

關卡格式：`garrisons` 是戰線上待命的駐軍（前線接近 430 px 內啟動），`peaks` 是依時間送出的增援（從畫面右外側進場），`trickle` 是穩定的細流。閘門與頭目受隊長傷害分別只吃 40%、60%，攻城靠士兵。`tests/cogfront-balance.mjs` 的自動駕駛只送出玩家按鍵，用來確認每關可過、首次接敵在 5 秒內、各關用時。

美術 CG 由 [COGFRONT 美術規格](COGFRONT_ART_SPEC.md) 定義（該文件由 `cogfront/art.js` 的槽位產生）。新增圖檔時放進 `cogfront/art/`、列入 `files.js`，再執行 `python3 scripts/build-cogfront-art.py` 產生遊戲實際下載的 WebP（原檔 PNG／JPEG 保留為母檔，不會被下載）；`tests/cogfront-art-spec.test.mjs` 會檢查列出的檔案確實存在且是定義過的槽位。首頁使用無文字封面 `assets/covers/cogfront.jpg`。可執行 `python3 scripts/check-cogfront-art.py` 驗證完整素材，需要 Pillow 與 Node.js。

## 路徑、圖像與版本

公開網站位於 `/CashArcade/`，所以站內資源使用 `./`、`../`；不要用 `/audio.js` 或 `/snake/` 這類會跑到網域根目錄的絕對路徑。付款 Origin 是網域層級，和遊戲路徑不同，詳見[付款文件](STORAGE_AND_PAYMENTS.md)。

封面保留 `assets/covers/{snake,breakout,flappy,missile,assault,drift,circuit,gravity,reactor,prism,pulse,arena,asteroids,bubbles,aurora,cogfront,afterglow,ferry,sixfold,heist,express,tidekeeper,thunder,cuts,glyphshift,dragon,glass,witness}.jpg`（其中 `afterglow`、`sixfold` 由專案內 Three.js 場景算繪）。Logo 原始圖與生成提示見 [README 的品牌素材說明](../README.md#brand)，不要把來源不明的圖像、音樂或字型放進專案。配樂／音效即時合成，試聽頁下載的 WAV 是臨時產物，不是遊戲執行需要的素材。

修改正式靜態資源時，同步檢查所有引用頁的 `?v=`；共用音訊或圖示可能同時被多款遊戲、首頁及驗收頁引用。只調整版本號不能取代部署內容核對。Manifest 為 `display: browser`，不可僅因存在 manifest 就聲稱支援離線遊玩。

### 遊戲封面規範

所有現有與未來的遊戲封面不得包含文字、字母、數字、標題、標語、Logo、介面或水印。遊戲名稱、編號及說明由網頁另外呈現，不烙印於圖片中。獨立的網站 Logo、favicon 與其他網站圖示不受此封面規範限制。

新封面使用 imagegen 內建工具，將已確認的打磚塊、天盾與霓虹飛行圖片標示為風格參考，不覆寫參考圖。採橫式約 16:9、深藍背景、青藍／桃紅／紫色霓虹光效、金色點綴與立體材質；不得以平面線稿或像素風取代此系列的封面風格。完整規範亦列於 [README](../README.md#遊戲封面規範)。

生成提示必須明列禁止文字、字母、數字、標題、標語、Logo、介面與水印。人工檢查整張輸出及遊戲卡尺寸縮圖：不得出現任何上述內容，主體仍須清楚；不合格時針對問題修正並重新驗收。先提供預覽時，不更動首頁圖片引用，也不覆寫或發布現有封面。

首頁霓虹強襲使用[已確認的無文字 JPEG 封面](../assets/covers/assault.jpg)，[生成提示](../assets/covers/assault-prompt.txt)隨素材保存。舊 `assault.svg` 含英文標題與標語，僅保留為歷史稿、不供首頁使用；不得在後續生成中沿用其文字。圖片更新時同步調整引用版本並核對公開資源。

## 變更交付

1. 先同步遠端並檢查 worktree，只修改本次需求的 CashArcade 檔案。
2. 規則變動更新玩家說明；持久資料變動更新存檔文件、遷移與相關測試；音訊變動量測真實合成輸出。
3. 依[測試對照表](TESTING_AND_DEPLOYMENT.md)執行直接受影響測試，再做相應桌面／390px 驗收（修改夜市別翻船時一併確認亮暗主題）。
4. 提交與發布後記錄 commit、執行過的驗證及未驗項目。不要把假 SDK 通過寫成真實付款成功。

目前 repository 根目錄沒有 `LICENSE` 檔案；公開可讀不等於已授予任意再散布授權。若要對外宣告授權，先由擁有者決定並補上正式檔案。第三方 Three.js 的 MIT 授權另保留於其 vendor 目錄，不代表本專案其餘內容的授權。

## 霓虹甩尾

`drift/engine.js` 是可在 Node 執行的純遊戲規則與三條平滑閉合賽道，護欄以半徑 18.5px 包圍圓、<=2px 掃掠子步進與出口二分求接觸點，保留切向速度；法線撞擊至少 35px/s 才扣 5–24 耐久，0.9秒傷害冷卻。兩台 AI 使用相同 Game 物理與合法圈數，以 190/198px/s 固定目標速度追蹤中心線兩側各偏移 12px 的路線，無追趕傳送。玩家正常速度 215px/s，衝刺上限 345px/s。方向鍵在 0.23 秒內逐漸增加轉向，反打時加快回應。車身方向和移動方向的夾角影響蓄能與得分。帶著至少 8% 能量放開甩尾鍵後，鬆開方向時最多有 0.46 秒出彎修正。圈數以實際車輛軌跡依序正向穿越道路範圍內的8個checkpoint閘門與起點驗證，不以急彎最近點投影速度推斷作弊。排名依有效圈數／合法進度，完整有效第一名且未毀車才解鎖下一道。

`renderer.js` 透過相對路徑載入 `night.js`，由 `circuit.js` 根據賽道樣條線產生路網和實例化景物，`coupe.js` 繪製車體與前輪轉向，`surface.js` 產生濕路反射與有限長的雙輪光帶。天空、環境貼圖和光暈後製共用 `aurora/optics.js`。3D 視角跟隨實際行進方向，方向提示、小地圖、碰撞回饋及輸入留在上層 Canvas。若 WebGL 2 不可用、繪圖中斷或以 `file:` 開啟，上層畫布接手 2D 顯示，比賽沿用同一份 `Game`。

`game.js` 管理 DOM、鍵盤、多指 Pointer Events、滑動類比轉向與暫停。`audio.js` 使用延遲初始化 Web Audio 與 25 ms 音訊時鐘排程，透過共用 `music.js` 合成方波主旋律／三角波低音；`expansion-scores.js` 保存三條賽道的原創 8-bit 編曲，音樂音量與音效開關互相獨立。暫停／離頁會取消排程並停止聲音，後續玩家操作可喚醒被瀏覽器暫停的 context。`storage.js` 驗證版本化紀錄並容忍儲存失敗。Three.js 使用站內模組，無外部 CDN、付款服務或追蹤。封面 `assets/covers/drift.jpg` 採內建 imagegen，提示位於 `assets/covers/drift-prompt.txt`。


## 電路迷城與重力快遞

`circuit/` 使用原生 ES modules：`levels.mjs` 保存十座固定迷宮，`engine.mjs` 是 150 ms 固定格步進，`renderer.mjs` 處理插值與霓虹光效，`storage.mjs` 驗證紀錄，`game.mjs` 協調滑動、鍵盤與聲音。`tests/circuit-replays.mjs` 保存十關全危險開啟的三星回放；測試不得移除巡邏或雷射才能過關。

`gravity/engine.js` 使用 120 Hz 固定物理步進，關卡提供可驗證的翻轉座標路線。`renderer.js` 根據窄畫面切換 720×600 視野，`game.js` 維持單次輸入與失焦暫停，`storage.js` 處理關卡紀錄。翻轉路線是測試文件，不會在遊戲內自動駕駛。

兩款使用 `audio.js`／`music.js` 共用音訊混音與 `expansion-scores.js` 的獨立八小節原創編曲。新增封面 `circuit.jpg`、`gravity.jpg` 均由內建 imagegen 生成、無文字，提示以相同檔名的 `-prompt.txt` 保存。


## 反應爐彈珠台與光路拼接

彈珠台的 `reactor/engine.js` 以 120 Hz 固定步進，依球速調整碰撞子步數。擋板升起時依接觸點與相對速度調整反彈，避免整段外緣都撞上球速上限。短按會保留到擋板揮至頂點，取消手勢、暫停及 TILT 清除輸入。`game.js` 管理多指與鍵盤、右側拉桿、存檔與音訊。

透過 HTTP 載入時，`table.js` 使用專案內的 Three.js r186 建立立體機台，直接讀取引擎的球位、擋板角度和碰撞線。`playfield.js` 只在初始化時繪製桌面貼圖。`renderer.js` 負責依照相機投影繪製光效、球跡與分數，並保留完整的 2D 球台。切換視角或 WebGL 2 中斷時共用同一個遊戲實例與輸入畫布。直接開啟檔案時使用 2D。待命與暫停只在狀態或視窗變化時重繪。相關測試見 `tests/reactor-*.test.mjs`。

`prism/engine.js` 處理兩格管線組、旋轉踢牆、洗牌袋、鎖定延長上限、連通圖與閉合迴路、重力連鎖及暫存。`storage.js` 隔離紀錄驗證與保存；`renderer.js` 支援亮暗／減少動態，`game.js` 避免延後清除事件在失焦後重新開啟聲音。`tests/prism-replays.mjs` 的 seed=1 回放僅使用正常輸入，24 次放置完成五個迴路、二段連鎖與第二級。

兩款使用 `expansion-scores.js` 的不同原創八小節音樂及獨立音效。封面 `reactor.jpg`、`prism.jpg` 為內建 imagegen 的無文字作品，提示保存在同名 `-prompt.txt`。


## 雙軌節奏模組

`pulse/tracks.js` 保存三首原創旋律、和聲、節奏與同網格譜面；`engine.js` 處理判定、長音與校正統計，`controller.js` 接收時間戳輸入。`audio.js` 以 AudioContext 時鐘和 25 ms 前瞻排程播放，優先用 output timestamp 估計可聽時間；渲染掉幀及音樂靜音不移動歌曲 epoch。`storage.js` 驗證本機設定和六組紀錄；`game.js` 處理頁面與輸入，`renderer.js` 畫雙軌及視覺拍點。`PulseSwitch.snapshot()` 回傳分離的唯讀診斷快照，不提供改分或跳關入口。
