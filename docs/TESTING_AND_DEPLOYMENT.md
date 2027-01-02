# 測試與發布

[回到 README](../README.md) · [開發指南](DEVELOPMENT.md) · [存檔與付款](STORAGE_AND_PAYMENTS.md)

所有命令從 **CashArcade 自己的 Git 根目錄**執行，不能在 CashLink checkout 直接提交或發布本專案。這份文件是操作方法，不是一次新的測試通過報告；交付時仍需記錄本次實際執行的結果。

霓虹突圍本次的全站回歸、瀏覽器檢查、原生音訊數值及尚待人工調校項目，見[驗收紀錄](ARENA_ACCEPTANCE.md)。

碎星獵手的測試結果、正常操作回放及裝置驗收範圍見[碎星獵手驗收紀錄](ASTEROIDS_ACCEPTANCE.md)。

光泡連鎖的十八關回放、瀏覽器尺寸及原生音訊數值見[光泡連鎖驗收紀錄](BUBBLES_ACCEPTANCE.md)。

極光疾馳的九關回放、手機版面與原生音訊數值見[極光疾馳驗收紀錄](AURORA_ACCEPTANCE.md)。

## 自動測試

測試使用 Node.js 內建 `node:test`，不需 npm 套件、不啟動資料庫、不連真實付款服務。先跑直接受影響的檔案，例如：

```sh
node --test tests/snake-3d.test.mjs tests/snake-payment.test.mjs
node --test tests/snake-tutorial.test.mjs tests/snake-tutorial-ui.test.mjs
node --test tests/breakout-engine.test.mjs tests/breakout-payment.test.mjs
node --test tests/missile.test.mjs tests/missile-ui.test.mjs
node --test tests/arena*.test.mjs tests/audio.test.mjs
node --test tests/sixfold-*.test.mjs    # 規則、12 關與三星重播、無盡萬花、配樂、頁面、存檔、上架檢查
node --test tests/heist*.test.mjs       # 八秒共犯六區錄影、機關、進度、音畫與大廳
node --test tests/express*.test.mjs     # 末班甩掛的自由路線、六區合約、無盡接力、靠站續跑、紀錄、音畫和大廳
node --test tests/witness.test.mjs     # 午夜物證社的案件、喚醒、證據、隨機和存檔
node --test tests/glass.test.mjs       # 星火玻璃工坊塑形、委託、退火、收藏與聲音
node --test tests/dragon.test.mjs      # 巨龍分贓大會分堆、套裝、對手、戰役、循環賽、雙人與存檔
node --test tests/glyphshift.test.mjs  # 偏旁大挪移拆字、天氣、六章、隱印、圖鑑與存檔
node --test tests/cuts.test.mjs  # 三刀造橋局 30 關、物理通車、沙盒、回放與存檔
node --test tests/thunder.test.mjs  # 雷雨照相館 18 關、曝光、圖鑑、相簿和大廳
node --test tests/tidekeeper*.test.mjs  # 潮汐牧場五區 30 關、無盡潮汐、隨機水道、存檔、音畫和大廳
node --test tests/ferry*.test.mjs       # 六港關卡、無盡回放、設定、存檔與大廳
node --test tests/afterglow*.test.mjs   # 規則、12 關與不夜城重播、頁面、存檔、上架檢查
node --test tests/cogfront-*.test.mjs   # 規則、平衡自動駕駛、畫面、CG 規格
node tests/cogfront-balance.mjs         # 列出三個 seed 的每關用時、首次接敵、隊長陣亡次數
node --test tests/assault.test.mjs tests/assault-ui.test.mjs tests/assault-renderer.test.mjs
git diff --check
```

需要完整專案回歸時：

```sh
node --test tests/*.test.mjs
```

這是 CashArcade 的 Node 測試，不是 CashLink 的 PHP／資料庫測試流程。

| 變更範圍 | 對應測試（都在 `tests/`） | 涵蓋重點 |
| --- | --- | --- |
| [午夜物證社](WITNESS.md) | [witness.test.mjs](../tests/witness.test.mjs) | 第 28 台、30 案唯一解、證詞充分性、隨機、星數與存檔 |
| [星火玻璃工坊](GLASS.md) | [glass.test.mjs](../tests/glass.test.mjs) | 第 27 台、六章 30 件委託、玻璃熱量與厚度、存檔和展覽館 |
| [巨龍分贓大會](DRAGON.md) | [dragon.test.mjs](../tests/dragon.test.mjs) | 第 26 台、30 桌三星重播、六種對手、套裝、雙人與循環賽 |
| [偏旁大挪移](GLYPHSHIFT.md) | [glyphshift.test.mjs](../tests/glyphshift.test.mjs) | 第 25 台、雙字交換、上下拆字、30 關最短解、六枚隱印、61 字圖鑑與續玩 |
| [三刀造橋局](CUTS.md) | [cuts.test.mjs](../tests/cuts.test.mjs) | 第 24 台、六區 30 關、切割、承重、通車、回放、沙盒與進度 |
| [雷雨照相館](THUNDER.md) | [thunder.test.mjs](../tests/thunder.test.mjs) | 大廳第 23 台、六城 18 關、閃電定焦、曝光與沖洗、評分、圖鑑和相簿 |
| [潮汐牧場・主選單與聲音](TIDEKEEPER.md) | [tidekeeper-stage5.test.mjs](../tests/tidekeeper-stage5.test.mjs) | 大廳第 22 台、無字封面、主選單、六首配樂、試聽與事件音效 |
| [潮汐牧場・五海域](TIDEKEEPER.md) | [tidekeeper.test.mjs](../tests/tidekeeper.test.mjs) | 30 關 90 星、海馬停留、連動閘與回彈、魚群跟隨、河豚堵路、換潮、局部水流、海膽、合作開貝、逐關解鎖、復原與 6／12 關存檔相容 |
| [潮汐牧場・無盡潮汐](TIDEKEEPER.md) | [tidekeeper-endless.test.mjs](../tests/tidekeeper-endless.test.mjs) | 隨機水道可解性、計時容差、跨區升級、50 波連續救援、扣心重試、個人最佳與獨立存檔 |
| [八秒共犯・第一階段](HEIST_STAGE1.md) | [heist-stage1.test.mjs](../tests/heist-stage1.test.mjs) | 八秒輸入、分身與門、留守、免費重試、單獨重錄、回放與最後一步判定 |
| [八秒共犯・鐘錶工坊](HEIST_STAGE2.md) | [heist-stage2.test.mjs](../tests/heist-stage2.test.mjs) | 五關輸入重演、雙分身重錄與預覽、把手與光束、分次補星、存檔相容與降級 |
| [八秒共犯・金庫行動](HEIST_STAGE3.md) | [heist-stage3.test.mjs](../tests/heist-stage3.test.mjs) | 三區解鎖與 45 星、警戒邊界、響鈴、雷射、身分門、四人通關與失敗回看 |
| [八秒共犯・六區與電影回放](HEIST_STAGE4.md) | [heist-stage4.test.mjs](../tests/heist-stage4.test.mjs) | 30 關與 90 星、踏板交接、分身消除、半秒延遲、四軌重錄與五人回放 |
| [八秒共犯・音畫與大廳](HEIST_STAGE5.md) | [heist-stage5.test.mjs](../tests/heist-stage5.test.mjs) | 大廳順序、相對路徑與返回、無字封面、六區配樂、試聽與靜音、事件音效和免費重試 |
| [末班甩掛・自由路線](EXPRESS.md) | [express.test.mjs](../tests/express.test.mjs) | 五線三星操作、切線發射、移動與磁力月台、易碎貨、連擊、暫停、存檔和音樂 |
| [末班甩掛・夜班合約](EXPRESS.md#夜班合約) | [express-stage2.test.mjs](../tests/express-stage2.test.mjs) | 合約逐關三星、急件、倒數、海風、分次補星、單節練習、逐關解鎖和舊存檔 |
| [末班甩掛・六區鐵道](EXPRESS.md#六區鐵道) | [express-stage3.test.mjs](../tests/express-stage3.test.mjs) | 六區三十關與 90 星、逆向、閘門時間、加速、雙月台、試跑隔離及舊合約接續 |
| [末班甩掛・無盡接力](EXPRESS.md#無盡接力) | [express-stage4.test.mjs](../tests/express-stage4.test.mjs) | 180 站接力、跨站連擊、快遞加分、急件扣耐久、倒數邊界、整備、靠站續跑及獨立紀錄 |
| [末班甩掛・音畫與大廳](EXPRESS.md#第五階段驗收) | [express-stage5.test.mjs](../tests/express-stage5.test.mjs) | 第 21 號入口、封面、落點刻度、配樂、試聽、倒數提示、事件音效與靜音 |
| 蛇的三維規則與十二關 | [snake-3d.test.mjs](../tests/snake-3d.test.mjs) | 六方向、十二關完整移動回放、出口、傳送、雷射、道具、甜點／炸彈計時與 snapshot |
| 蛇的付款與存檔 | [snake-payment.test.mjs](../tests/snake-payment.test.mjs) | 免費續關、付費入口、單次解鎖、錯誤／取消、存檔失敗與付款前後恢復 |
| 蛇的第0關與控制器 | [snake-tutorial.test.mjs](../tests/snake-tutorial.test.mjs)、[snake-tutorial-ui.test.mjs](../tests/snake-tutorial-ui.test.mjs) | 真實移動完成13個教學目標、半／原／雙倍速度回放、即時調速與保存、自由練習方向／Space啟動、按鈕／滑桿焦點、原生鍵盤與免費重試／R、暫停恢復、儲存降級與正式付款隔離 |
| 蛇與飛行事件 | [game-audio-events.test.mjs](../tests/game-audio-events.test.mjs) | 拍翼、計分、加速、暫停、遊戲與音樂協調 |
| 飛行畫面 | [flappy-renderer.test.mjs](../tests/flappy-renderer.test.mjs) | 鳥形、場景、亮暗版、減少動態效果、裝飾上限 |
| 打磚塊規則／存檔 | [breakout-engine.test.mjs](../tests/breakout-engine.test.mjs) | 30 關、蓄力、多球、道具、首領與 snapshot／遷移 |
| 打磚塊空間路線 | [breakout-routes.test.mjs](../tests/breakout-routes.test.mjs) | 必要目標碰撞面可抵達、門、傳送與多幕 |
| 打磚塊畫面 | [breakout-renderer.test.mjs](../tests/breakout-renderer.test.mjs) | 三色霓虹、特殊磚辨識、主題／特效上限 |
| 打磚塊付款／頁面控制 | [breakout-payment.test.mjs](../tests/breakout-payment.test.mjs) | 免費與付費入口、死亡關卡重試、快速連按、取消／錯誤、存檔失敗及重載 |
| 天盾規則 | [missile.test.mjs](../tests/missile.test.mjs) | 20 關、最近可用砲台、裝甲命中去重、城市、升級／頭目 |
| 天盾輸入／付款／存檔 | [missile-ui.test.mjs](../tests/missile-ui.test.mjs) | 單次發射、失敗 gate、checkpoint、重載、升級與配樂 |
| 天盾畫面 | [missile-renderer.test.mjs](../tests/missile-renderer.test.mjs) | 城市損壞、道具、頭目、震動與粒子生命週期 |
| 強襲規則／付款／畫面 | [assault.test.mjs](../tests/assault.test.mjs)、[assault-ui.test.mjs](../tests/assault-ui.test.mjs)、[assault-renderer.test.mjs](../tests/assault-renderer.test.mjs) | 三關頭目、鍵盤急停與觸控、3D 投影對位、WebGL 中斷備援、完整局中快照、死亡後單一付款 gate、取消與重載恢復、畫面特效 |
| 霓虹甩尾 | [drift-engine.test.mjs](../tests/drift-engine.test.mjs)、[drift-race.test.mjs](../tests/drift-race.test.mjs)、[drift-renderer.test.mjs](../tests/drift-renderer.test.mjs)、[drift-storage.test.mjs](../tests/drift-storage.test.mjs)、[drift-audio.test.mjs](../tests/drift-audio.test.mjs)、[drift-page.test.mjs](../tests/drift-page.test.mjs) | 護欄掃掠碰撞、雙 AI 競速與合法圈數、逐道解鎖、甩尾與反打、3D 路面接縫、車輛姿態和雙輪軌跡、配樂與操作 |
| 電路迷城 | [circuit-engine.test.mjs](../tests/circuit-engine.test.mjs)、[circuit-controller.test.mjs](../tests/circuit-controller.test.mjs)、[circuit-renderer.test.mjs](../tests/circuit-renderer.test.mjs)、[circuit-storage.test.mjs](../tests/circuit-storage.test.mjs)、[circuit-page.test.mjs](../tests/circuit-page.test.mjs) | 10 關三星回放、巡邏與雷射、相位開關、隱形、存檔與滑動／鍵盤控制 |
| 重力快遞 | [gravity-engine.test.mjs](../tests/gravity-engine.test.mjs)、[gravity-renderer.test.mjs](../tests/gravity-renderer.test.mjs)、[gravity-storage.test.mjs](../tests/gravity-storage.test.mjs)、[gravity-page.test.mjs](../tests/gravity-page.test.mjs) | 10 條路線翻轉座標回放、移動月台、雷射與碎片、存檔解鎖推導與頁面控制 |
| 反應爐彈珠台 | [reactor-engine.test.mjs](../tests/reactor-engine.test.mjs)、[reactor-lanes.test.mjs](../tests/reactor-lanes.test.mjs)、[reactor-nudge.test.mjs](../tests/reactor-nudge.test.mjs)、[reactor-renderer.test.mjs](../tests/reactor-renderer.test.mjs)、[reactor-table.test.mjs](../tests/reactor-table.test.mjs)、[reactor-ui.test.mjs](../tests/reactor-ui.test.mjs) | 高速子步進碰撞、球道單向保護、搖晃與 TILT、三球過載、雙指觸控、拉桿與立體投影對位 |
| 光路拼接 | [prism-engine.test.mjs](../tests/prism-engine.test.mjs)、[prism-controller.test.mjs](../tests/prism-controller.test.mjs)、[prism-renderer.test.mjs](../tests/prism-renderer.test.mjs)、[prism-storage.test.mjs](../tests/prism-storage.test.mjs)、[prism-page.test.mjs](../tests/prism-page.test.mjs) | 封閉迴路與重力二段連鎖回放、洗牌袋、旋轉踢牆、暫存、存檔與頁面控制 |
| 雙軌節奏 | [pulse-engine.test.mjs](../tests/pulse-engine.test.mjs)、[pulse-audio-controller.test.mjs](../tests/pulse-audio-controller.test.mjs)、[pulse-renderer.test.mjs](../tests/pulse-renderer.test.mjs)、[pulse-storage.test.mjs](../tests/pulse-storage.test.mjs)、[pulse-page.test.mjs](../tests/pulse-page.test.mjs) | 六份譜面解析與判定、長音與雙軌閘門、音訊時鐘與校正偏移、存檔與頁面 |
| 突圍 | [arena.test.mjs](../tests/arena.test.mjs)、[arena-ui.test.mjs](../tests/arena-ui.test.mjs)、[arena-renderer.test.mjs](../tests/arena-renderer.test.mjs)、[arena-site.test.mjs](../tests/arena-site.test.mjs) | 電弧／爆破去重、衝刺、12 波勝敗、升級、重試／重載、雙指操作、全站子路徑資源 |
| 碎星獵手 | [asteroids.test.mjs](../tests/asteroids.test.mjs) | 9 關慣性物理、環繞碰撞、武器／護航／黑洞、頭目分段、練習與存檔 |
| 光泡連鎖 | [bubbles.test.mjs](../tests/bubbles.test.mjs)、[bubbles-renderer.test.mjs](../tests/bubbles-renderer.test.mjs) | 18 關正常操作回放、六鄰格反彈／消除／掉落、結晶與三種道具、畫面 |
| 極光疾馳 | [aurora.test.mjs](../tests/aurora.test.mjs)、[aurora-renderer.test.mjs](../tests/aurora-renderer.test.mjs) | 九關回放、拖曳轉向、碰撞與存檔、3D 里程與車道、視線遮擋、場景釋放與 2D 備援 |
| 蒸汽前線 | [cogfront-engine.test.mjs](../tests/cogfront-engine.test.mjs)、[cogfront-renderer.test.mjs](../tests/cogfront-renderer.test.mjs)、[cogfront-page.test.mjs](../tests/cogfront-page.test.mjs)、[cogfront-art-spec.test.mjs](../tests/cogfront-art-spec.test.mjs) | 8 關推線與兩名頭目、派兵／陣形／工坊升級、視差畫面與 74 張 CG 槽位檢查 |
| 共用音效 | [audio.test.mjs](../tests/audio.test.mjs)、[rich-audio.test.mjs](../tests/rich-audio.test.mjs)、[existing-games-audio-audit.test.mjs](../tests/existing-games-audio-audit.test.mjs) | 延遲初始化、靜音儲存、音量、節流、聲部限制、疊層混音／殘響與既有遊戲音訊稽核 |
| 四款配樂 | [missile-music.test.mjs](../tests/missile-music.test.mjs) | 名稱沿用天盾，但也涵蓋另三款樂譜、排程、暫停與音量 |
| 共用特效與光暈 | [arcade-fx.test.mjs](../tests/arcade-fx.test.mjs)、[neon-glow.test.mjs](../tests/neon-glow.test.mjs) | 鏡頭震動／停頓／粒子／高解析畫布、18 款 2D 遊戲霓虹後製載入順序與效能降級 |
| 全站資源／主題／文件 | [theme-default.test.mjs](../tests/theme-default.test.mjs)、[site-icons.test.mjs](../tests/site-icons.test.mjs)、[site-covers.test.mjs](../tests/site-covers.test.mjs)、[docs-consistency.test.mjs](../tests/docs-consistency.test.mjs) | 除夜市別翻船與八秒共犯外固定深色、亮色樣式保留、ICO／PNG／manifest、28 款封面規範、指南與程式一致性 |
| 餘光登樓 | [afterglow-engine.test.mjs](../tests/afterglow-engine.test.mjs)、[afterglow-stage2.test.mjs](../tests/afterglow-stage2.test.mjs)、[afterglow-stage3.test.mjs](../tests/afterglow-stage3.test.mjs)、[afterglow-page.test.mjs](../tests/afterglow-page.test.mjs)、[afterglow-storage.test.mjs](../tests/afterglow-storage.test.mjs)、[afterglow-launch.test.mjs](../tests/afterglow-launch.test.mjs) | 光圈與招牌規則、12 關與不夜城重播、配樂和聲、夜景圖、頁面流程與焦點、存檔合併、首頁與文件一致 |
| 夜市別翻船 | [ferry-engine.test.mjs](../tests/ferry-engine.test.mjs)、[ferry-campaign.test.mjs](../tests/ferry-campaign.test.mjs)、[ferry-stage3.test.mjs](../tests/ferry-stage3.test.mjs)、[ferry-endless.test.mjs](../tests/ferry-endless.test.mjs)、[ferry-page.test.mjs](../tests/ferry-page.test.mjs)、[ferry-launch.test.mjs](../tests/ferry-launch.test.mjs) | 30 關、90 星、換菜、無盡長局、雙指輸入、設定、煙火、翻面提示、模擬付款與局中恢復；瀏覽器驗收見[第五階段](FERRY_STAGE5.md) |
| 鏡花六影 | [sixfold-engine.test.mjs](../tests/sixfold-engine.test.mjs)、[sixfold-stage2.test.mjs](../tests/sixfold-stage2.test.mjs)、[sixfold-storage.test.mjs](../tests/sixfold-storage.test.mjs)、[sixfold-score.test.mjs](../tests/sixfold-score.test.mjs)、[sixfold-endless.test.mjs](../tests/sixfold-endless.test.mjs)、[sixfold-coach.test.mjs](../tests/sixfold-coach.test.mjs)、[sixfold-page.test.mjs](../tests/sixfold-page.test.mjs)、[sixfold-guards.test.mjs](../tests/sixfold-guards.test.mjs)、[sixfold-launch.test.mjs](../tests/sixfold-launch.test.mjs) | 鏡像合體規則、六種雜訊與 12 關三星重播、無盡萬花與萬花圖排版、多利安倒影配樂、第 1 關互動教學（達標打勾／被撞與滿格替換／延後首雜訊）、頁面與焦點、存檔合併、防護與回歸、首頁與文件一致 |

測試多使用固定時鐘、假 DOM、假 AudioContext 或假 SDK。Node 測試通過不代表真實瀏覽器能播放聲音、手機一定無溢出或真實付款成功。蛇的固定種子回放以實際方向輸入逐步通關、不依賴道具；這證明指定路線可完成，不代表所有路線與玩家操作都能過關。

## 瀏覽器驗收工具

先依 [README](../README.md) 啟動本機 HTTP 預覽（`node tests/serve.mjs` 另同時支援 `/CashArcade/` 前綴），再開啟：

| 本機頁面 | 用途 |
| --- | --- |
| [貪吃蛇三維對照](http://127.0.0.1:4173/tests/snake-gallery.html) | 十二關代表場景、單關完整回放、五道具、context 恢復、FPS／繪製成本與原生音效量測 |
| [打磚塊關卡對照](http://127.0.0.1:4173/tests/breakout-gallery.html) | 30 關初始／機關啟動後共 60 畫面、亮暗切換、PNG 對照圖、音效時長／RMS／峰值 |
| [三款配樂試聽](http://127.0.0.1:4173/tests/arcade-music.html) | 打磚塊 30 關／首領／三幕，蛇與飛行的加速編曲及密集混音 |
| [天盾配樂試聽](http://127.0.0.1:4173/tests/missile-music.html) | 20 關、兩個頭目階段、原生合成輸出與大音效疊加 |
| [強襲驗收](http://127.0.0.1:4173/tests/assault-gallery.html) | 三關 3D 場景、頭目階段、2D 備援、12 組配樂 |
| [突圍驗收](http://127.0.0.1:4173/tests/arena-gallery.html) | 三場景／頭目、亮暗版、減少動態、六首配樂＋三首過載＋密集混音 |
| [碎星獵手驗收](http://127.0.0.1:4173/tests/asteroids-gallery.html) | 星域與頭目、直橫向、亮暗版、六首配樂、過載與密集混音 |
| [光泡連鎖驗收](http://127.0.0.1:4173/tests/bubbles-gallery.html) | 三場景、落點及掉落、390 px 直向與橫向、三首配樂及密集混音 |
| [極光疾馳驗收](http://127.0.0.1:4173/tests/aurora-gallery.html) | 三區 3D 公路與 2D 對照、不同車速光流、直橫向、終段配樂及引擎混音 |
| [突圍試玩台](http://127.0.0.1:4173/tests/arena-playtest.html) | 選波次實際操作，正常受傷，獨立於正式存檔 |

這些驗收頁不載入付款 SDK，也不保存正式遊戲進度。量測使用瀏覽器 `OfflineAudioContext`；貪吃蛇頁直接顯示時長、RMS、peak、clipped，其餘試聽頁可產生播放器與臨時 WAV。打磚塊對照由程式直接啟動機關建立樣本，不是 30 關真實手動通關紀錄；蛇的回放模式則經實際移動和碰撞規則完成本關。

涉及畫面或操作的改動，至少檢查：

1. 桌面與 390px 寬度下 Canvas、文字、按鈕及付款區沒有橫向溢出（夜市別翻船一併確認亮暗主題）。
2. 滑鼠、鍵盤、觸控；按鍵自動重複、按住／放開、失焦、隱藏分頁及全螢幕進出。
3. 首次操作後出聲，音效／配樂分別靜音、音量及跨重載偏好；密集遊戲與真實輸出裝置都要確認。
4. 修改特效時檢查「減少動態效果」及低效能密集場景；裝飾降級不能改規則。
5. 用隔離測試瀏覽器資料檢查存檔／付款狀態，不覆蓋玩家真實進度，不以真實付款代替假 SDK 測試。
6. Console 無新增錯誤，Network 的必要靜態檔案成功載入；SDK 故障要獨立記錄。

只改文件時，核對程式事實、相對連結、命令／檔案名稱與 `git diff --check` 即可；沒有執行的玩法或付款驗收不要寫成已通過。

### 潮汐牧場的本機檢查

從[專案子目錄](http://127.0.0.1:4173/CashArcade/)與[根目錄](http://127.0.0.1:4173/)選第 22 號機台。先試聽並改變音量，關閉後進第一關，按 A 和空白鍵，確認全員到家且獲得三星。重載檢查紀錄和音訊偏好。開無盡潮汐，試過一波後再次重載，確認波次可以接續。旋轉視窗、暫停和切換分頁時檢查音樂與水道。回主選單，點 CashArcade 確認回到原本大廳。詳見[潮汐牧場](TIDEKEEPER.md)。

### 末班甩掛的本機檢查

從[專案子目錄](http://127.0.0.1:4173/CashArcade/)和[根目錄](http://127.0.0.1:4173/)選第 21 號機台。用空白鍵完成星港環線、重載成績、打開夜班電台切台，並檢查靜音和音量。觸控模擬在直向、橫向間切換，完成一班接力，靠站後重載續跑。檢查撞閘、耐久歸零、重試與兩種返回大廳的連結。步驟與範圍見[第五階段驗收](EXPRESS.md#第五階段驗收)。

### 八秒共犯的本機檢查

1. 以 `node tests/serve.mjs` 啟動，分別從 [根目錄](http://127.0.0.1:4173/) 與 [專案子目錄](http://127.0.0.1:4173/CashArcade/) 點第 20 號。確認封面、音效、六區配樂、WebGL 與返回大廳的相對路徑。
2. 在 390 × 844 直向和 844 × 390 橫向檢查雙指、明暗、全螢幕、失焦、靜音與減少動態。分別讓行動超時和被抓，點一次「再來一次」後核對錄影和網路請求。
3. 第 30 關檢查五人重疊、踏板交接和跟拍。以較慢的 CPU、停用 WebGL 及正常設定各跑一次，分列瀏覽器模擬和實機結果。完整紀錄見[第五階段驗收](HEIST_STAGE5.md)。

### 夜市別翻船的本機檢查

執行 `node tests/serve.mjs` 後，從[本機大廳](http://127.0.0.1:4173/CashArcade/)點第 18 號卡片，檢查 `/CashArcade/ferry/` 和返回大廳的連結。在隔離資料中用烤魷魚重播第 30 晚，檢查煙火、翻面和進水同時出現時的左右訂單。用音符鍵調整音量與主題後重載，另測喇叭鍵、暫停、切換分頁及無盡換港。模擬 SDK 驗證失敗後重試、改關、切換模式、取消、斷線、阻擋彈窗及重載恢復，勿建立真實訂單。原始玩法驗收見[第五階段驗收](FERRY_STAGE5.md)。

## GitHub Pages 設定

| 項目 | 目前設定 |
| --- | --- |
| Repository | [darkerduck/CashArcade](https://github.com/darkerduck/CashArcade) |
| 發布方式 | Deploy from a branch |
| Branch／folder | `main`／`/(root)` |
| 公開首頁 | [CashArcade](https://darkerduck.github.io/CashArcade/) |
| 遊戲路徑 | `/CashArcade/snake/`、`/CashArcade/breakout/`、`/CashArcade/flappy/`、`/CashArcade/missile/`、`/CashArcade/assault/`、`/CashArcade/drift/`、`/CashArcade/circuit/`、`/CashArcade/gravity/`、`/CashArcade/reactor/`、`/CashArcade/prism/`、`/CashArcade/pulse/`、`/CashArcade/arena/`、`/CashArcade/asteroids/`、`/CashArcade/bubbles/`、`/CashArcade/aurora/`、`/CashArcade/cogfront/`、`/CashArcade/afterglow/`、`/CashArcade/ferry/`、`/CashArcade/sixfold/`、`/CashArcade/heist/`、`/CashArcade/express/`、`/CashArcade/tidekeeper/`、`/CashArcade/thunder/`、`/CashArcade/cuts/`、`/CashArcade/glyphshift/`、`/CashArcade/dragon/`、`/CashArcade/glass/`、`/CashArcade/witness/` |

`docs/` 是維護文件，不要把 Pages 來源切到 `/docs`。沒有套件編譯產物、`dist/` 或本專案自訂的 `.github/workflows` 測試設定；目前推送不會自動替你跑 Node 測試。GitHub 仍會產生 Pages build/deployment 工作，不能把這種部署工作當成遊戲測試。

需要檢查設定時，在 GitHub 的 Settings → Pages 查看。分支來源與建置行為參考 [GitHub 官方 Pages 發布文件](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。一般內容更新不需要重新設定 Pages。

## 提交與發布步驟

1. 確認 remote 與未提交變更，取得遠端最新狀態，保留其他工作的內容：

   ```sh
   git rev-parse --show-toplevel
   git remote -v
   git status --short --branch
   git fetch origin
   git log --oneline HEAD..origin/main
   ```

   remote 必須是 CashArcade。新功能可使用 `codex/描述` 工作分支；獲准直接發布 main 時，先確認工作目錄乾淨，再 `git merge --ff-only origin/main`。無法 fast-forward 就先處理差異，不 force push。

2. 執行本次相關驗證、同步說明與必要資源版本，檢查 diff。逐一 `git add` 本次相關檔案，`git diff --cached` 確認沒有密鑰、CashLink 原始碼、個人存檔或付款資料，再 commit。

3. 在已核准、已整合變更的 `main` 推送：

   ```sh
   git push origin main
   git rev-parse HEAD
   ```

4. 若已安裝並登入 GitHub CLI，可用唯讀查詢核對 Pages 設定及最新建置；也可直接看 repository 的 Actions／Pages 畫面：

   ```sh
   gh api repos/darkerduck/CashArcade/pages --jq '{html_url,status,source}'
   gh api repos/darkerduck/CashArcade/pages/builds/latest --jq '{status,commit,error}'
   ```

   最新 build 的 `commit` 應與推送的 SHA 相符，且 `status` 為 `built`；舊 commit 的成功狀態不能用來宣稱新版已發布。若遠端已有更新提交，也需確認其中包含本次變更。`queued`／`building` 時等待再查，`errored` 時讀錯誤，不持續盲目重推。

5. 匿名開啟首頁及受影響遊戲，確認已更新的 CSS／JS／圖像與本次 commit 一致。需要精確比對時，以 GET 讀取靜態檔案後核對內容或 SHA-256；只看到 HTTP 200 不代表版本正確。文件在 [GitHub 文件目錄](https://github.com/darkerduck/CashArcade/tree/main/docs) 閱讀，遊戲入口維持不變。

## 發布與執行排錯

| 問題 | 檢查方向 |
| --- | --- |
| clone／push 驗證失敗 | 確認 GitHub 帳號與 CashArcade 寫入權限；透過官方登入流程恢復，不把 token 放進 remote URL、文件或 log |
| `4173` 被占用 | 使用另一個未占用連接埠，並同步修改本機瀏覽網址；不停止不明服務 |
| 本機正常、Pages 資源 404 | 檔名大小寫、相對路徑、檔案是否已提交、Pages 是否仍是 main 根目錄 |
| HTML 新了、圖示／JS 還舊 | 檢查 HTML 版本引用與實際回應內容；必要時重新載入靜態資源，勿把清除所有網站資料當成清快取 |
| Pages 已 built、付款仍失敗 | Pages 與 `linkincash.cc` SDK 是不同服務；核對 SDK 回應、Origin 與用途，依[付款復原](STORAGE_AND_PAYMENTS.md)處理 |
| 測試全綠，但聲音仍有異常 | 使用試聽頁做原生輸出量測，檢查瀏覽器播放限制、獨立開關、輸出裝置與藍牙延遲 |

若發布內容需要回復，先確認受影響 commit 與存檔相容性，再以新的回復 commit 走同一驗證流程；避免 reset／force push 抹掉後續工作。尤其存檔版本變更不能只回復前端檔案就假定舊版可讀。

## 霓虹甩尾驗收

執行 `node --test tests/drift-*.test.mjs`，再跑完整 `node --test tests/*.test.mjs`。路徑為 `/CashArcade/drift/`，仍由 main 根目錄發布。以 HTTP 開啟，支援 WebGL 2 時確認 `#machine[data-render=three]`、雨夜倒影、雙色胎跡、小地圖及 `C` 切換視角。模擬 WebGL 中斷，確認退回 2D 時維持同一場比賽。桌機測試微調、反打、甩尾蓄能、出彎加速、暫停、失焦、三條賽道及重開。390px 手機檢查雙指同時按住、賽道拖曳、橫移換向、pointercancel 無意外加速以及畫面無溢出。90 秒後顯示名次與勝負；反覆硬撞會爆炸並可免費重試。第一名且未毀車才逐道解鎖；重新整理保留解鎖、紀錄與設定。護欄／AI／競速測試與雲端瀏覽器腳本、完整驗收清單見 `qa/DRIFT_ACCEPTANCE.md`，本輪通過結果須由執行者另行記錄。

## 電路迷城／重力快遞驗收

```sh
node --test --test-concurrency=1 tests/circuit-*.test.mjs tests/gravity-*.test.mjs
```

電路迷城的十關回放包含巡邏、相位開關、雷射、隱形及可選碎片，必須在原規則下全部三星完成。重力快遞的十關以實際翻轉座標重播，涵蓋移動月台、雷射時序與碎片加速；也檢查輸入時間容錯。

2026-10-10 Chromium 驗收：兩款在 390px 有真實觸控輸入；第一關透過頁面鍵盤事件完成三星，另在瀏覽器中完成二十關純引擎回放。暫停／繼續、關卡解鎖重載、亮暗版、桌面／手機版面與 JavaScript 錯誤檢查通過。以原生 AnalyserNode 測得只有 BGM 時 RMS 約 0.066（迷城）／0.074（快遞），暫停後低於 0.0001。這是瀏覽器實際音訊資料及觸控模擬，並非實體手機或喇叭的聆聽驗收。

霓虹甩尾修正另經三條原創配樂的 OfflineAudioContext 輸出驗證，RMS 約 0.062–0.064、峰值低於 0.179；實際頁面音樂／音效各自非零，靜音、零音量、暫停、被暫停的 context 喚醒和雙拇指取消皆通過。

## 反應爐彈珠台／光路拼接驗收

```sh
node --test --test-concurrency=1 tests/reactor-*.test.mjs tests/prism-*.test.mjs
```

彈珠台檢查高速球體不穿牆、擋板短按和左右對稱的擊球角度、蓄力發射、救球、三球過載與完整任務循環。觸控必須能同時操作兩個擋板，下拉右側發球道能增減力道，取消手勢不會發射。完成整輪任務會充滿反應爐並增加備用球。

用 `node tests/serve.mjs` 啟動預覽後開啟 `/CashArcade/reactor/`。確認 3D 球台的鋼珠、擋板和燈光與球路一致。暫停後切換 2D／3D，確認回到原局。停用 WebGL 2 後重新載入，應能用 2D 發球與重試。手機橫直切換後，應能同時看到球台與兩側擋板按鈕。

光路拼接檢查互通管線必須完全閉合才消除、重力連鎖、暫存、落點、旋轉踢牆與最多八次鎖定延展。`tests/prism-replays.mjs` 以固定種子的 24 次真實放置完成五個迴路、兩段連鎖與第二級速度，不直接修改盤面。

兩款都需要在瀏覽器重新檢查首次操作解鎖配樂、音效／音樂獨立開關、暫停、失焦與觸控取消。不能把建立 AudioContext 或假音訊測試通過視為真正出聲；以原生 AnalyserNode 或 OfflineAudioContext 檢查非零音訊與無削波，再另做實體輸出裝置的聆聽確認。

2026-10-11 Chromium 複驗通過：光路拼接的實際 BGM RMS 0.075、閉合示範迴路、移動／旋轉／暫存、正常放置連鎖回放及暫停恢復；彈珠台的蓄力發射、雙指同按擋板、取消放開、實際碰撞得分及 BGM／暫停恢復。兩款均檢查 390px 與桌面 viewport、亮暗切換，沒有 JavaScript 錯誤。先前已檢視實際畫面；軟體繪圖環境截圖曾逾時，最後重跑將截圖與遊戲／聲音驗證分開。


## 雙軌節奏與既有遊戲音訊驗收

執行 `node --test --test-concurrency=1 tests/pulse-*.test.mjs tests/existing-games-audio-audit.test.mjs`。六份完整譜面需全部可解析、時間有序且可無失誤完成；另檢查長音中途暫停、放開、重按、雙軌閘門、音樂靜音不移動時鐘與校正偏移。

瀏覽器驗收需讓實際音訊時鐘跑完整首歌曲，以正常頁面輸入擊中音符，不直接修改分數。校正需用已知偏移測試。每首樂曲要量測原生波形且比較不同編曲，既有遊戲則逐一檢查只有配樂／只有音效、零音量、暫停、visibility handler、被暫停的 AudioContext 恢復與設定重載。測試瀏覽器觸控及音訊資料不等於實體手機、藍牙或喇叭感知延遲的驗收。

2026-10-11 Chromium 音訊驗收：雙軌節奏以正常 DOM 按鍵、實際音訊時鐘完成首曲，111 個判定全 Perfect，包含長音暫停／重按與 AudioContext 中斷恢復；模擬 +120 ms 校正得到 +121 ms，設定及最佳紀錄重載保留。三曲前八小節分別以原生離線音訊量測 RMS 0.0644／0.0659／0.0691，峰值皆低於 0.184，波形雜湊各異。完整遊戲頁的離線渲染曾逾時，改由同一正式樂譜與合成器的獨立頁面完成；這不是三首真人演奏或實體音訊裝置的聆聽測試。

五款既有遊戲也逐一測得真實 BGM 與 SFX 非零，包含獨立靜音、零音量、音量變化、暫停／恢復、context 喚醒、visibility handler、觸控與偏好重載。長時間量測暫停 requestAnimationFrame 以避免角色死亡，觸控 smoke test 恢復真實動畫；隱藏事件使用合成事件，不冒稱 OS 層級背景分頁測試。外部付款 SDK 在隔離免費局中封鎖，沒有進行真實付款。
