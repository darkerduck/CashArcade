# 存檔與付款

[回到 README](../README.md) · [玩家指南](PLAYER_GUIDE.md) · [測試與發布](TESTING_AND_DEPLOYMENT.md)

這份文件描述 repository 目前實作，不承諾外部服務隨時可用。SDK 協定的權威來源為 [CashLink Arcade API 文件](https://linkincash.cc/docs/arcade-api)；外部文件無法連線時，仍可用 repository 的假 SDK 測試檢查本地整合。

## 收費操作對照

| 遊戲 | 免費操作 | 需解鎖的新局 | 重載行為 |
| --- | --- | --- | --- |
| 午夜物證社 | 故事、隨機、提示和重查 | 無 | 每案進度、最高星數、隨機破案與三星次數 |
| 星火玻璃工坊 | 委託、創作、展覽館、下載與重試 | 無 | 每種模式各一份草稿、星數和 48 個展位 |
| 巨龍分贓大會 | 分寶、選牌、戰役、錦標賽、同機雙人與重試 | 無 | 三種模式分開保存未完成的牌局、戰役星數和戰績 |
| 偏旁大挪移 | 換字、試走、提示、重來 | 無 | 回主畫面，可續接字盤，保留最佳星數、隱印與圖鑑 |
| 三刀造橋局 | 施工、沙盒、回放、重試 | 無 | 回主選單，保留選關與星數 |
| 雷雨照相館 | 拍攝、換底片、收藏、評分與下載 | 無 | 回主畫面，保留上次選關、圖鑑及相簿 |
| 潮汐牧場 | 選關、無盡潮汐、試聽、重試 | 無 | 回主選單，保留選關、最高星數及無盡模式的波次與紀錄 |
| 末班甩掛 | 自由路線、夜班合約、單節練習、無盡接力、重試 | 無 | 回到原先的自由路線或正式合約，接力可由上次安全靠站處續跑 |
| 八秒共犯 | 30 關、錄製、重錄、回放、再來一次 | 無 | 回到上次選關的待命畫面，保留進度和已確認的分身 |
| 夜市別翻船 | 首局、瀏覽選單、失敗前重開、過關後再玩、暫停與繼續 | 關卡翻船、營收不足或無盡翻船後的下一局，跨關卡與模式 | 進行中先暫停，失敗或待解鎖狀態保留 |
| 貪吃蛇 3D | 第0關全部操作／死亡重試、首個正式戰役、正常過關、暫停／觀察／繼續、恢復同一局 | 玩過首個正式戰役後，正式關卡重試、R、新戰役、失敗／勝利後再玩 | 完整三維本局先暫停；付款意圖與已解鎖待恢復狀態一併保存 |
| 打磚塊 | 從開始／發球入口開第一局、恢復有效存檔、暫停／繼續、扣命後發球、換關 | 重試本關、R、再玩一次、結束後的 Space／Enter；解鎖後重打目前關卡，通關後再玩才從第一關開始 | 最近成功保存的完整本局，先暫停；付款待處理由玩家恢復 |
| 霓虹飛行 | 所有遊玩與重開 | 無，未載入付款 SDK | 不保存本局；只保留最高分與偏好 |
| 霓虹天盾 | 首次戰役、失敗前主動重試／新戰役、暫停／繼續、關間升級、通關後再玩 | 六城全毀後的重試、R、新戰役與失敗後開始 | 本關起點或關間升級階段；失敗／付款狀態一併保存 |
| 霓虹強襲 | 首次遊玩、死亡前主動重試／新戰役、正常過關、通關後再玩、暫停／繼續 | 戰機死亡後的重試、R、新戰役與失敗畫面的開始 | 最近保存的完整局中狀態先暫停；死亡與付款狀態保持待恢復 |

打磚塊的「重試本關」／R 會直接走付款 gate，即使尚未從免費開始按鈕開過第一局也一樣。付款意圖的原局 snapshot 保留目標關卡，成功後以三條命、零分與完整初始陣型重試該關；取消、重載、已消耗額度後的保存重試不會改成第一關。只有原局狀態為 `won` 才建立第一關新戰役。天盾付款一旦待處理，會保留當時選的「重試本關」或「新戰役」，其他按鈕不改換原訂單意圖。

夜市別翻船的付款用途為「失敗後再來一局」。其他四款使用「再來一局」。貪吃蛇原有註冊的回傳文案為「死亡或勝利後解鎖下一局遊戲」，本次保留該設定，亦接受「再來一局」；霓虹強襲另接受「死亡後再來一局」。其他用途不接受。價格與用途由 CashLink 伺服器決定，不寫死金額，收款資訊以付款頁為準。沒有獎金、抽獎、代幣或可兌現獎勵。

霓虹突圍（`arena/`）首次遊玩、重試及新戰役全部免費，不載入付款 SDK；重新載入後須按繼續，回到波次起點或恢復波間原本的三張升級卡。霓虹強襲（`assault/`）則載入 CashLink SDK，首次遊玩、死亡前主動重試／新戰役與過關免費，戰機死亡後再開局須解鎖，重新載入從最近保存的局中進度先暫停恢復。

## 本機資料與保存範圍

資料沒有帳號同步或雲端備份。`localStorage` 依 Origin 分隔，同網域的不同遊戲路徑使用獨立鍵隔離；`sessionStorage` 還限於分頁生命週期，關閉後不應視為可靠備份。無痕模式、容量限制或清除網站資料都可能使紀錄失效。不要同時在多個分頁操作同一遊戲的付款／存檔；目前沒有跨分頁遊戲鎖。

| 儲存位置 | 鍵 | 用途 |
| --- | --- | --- |
| localStorage | `casharcade-theme` | 夜市別翻船專用的亮暗主題偏好（預設深色）；八秒共犯另存主題，首頁與其餘遊戲固定深色，既有資料不刪除 |
| localStorage | 各遊戲存檔的 `reducedMotion`（光路拼接為 `motion`） | 舊存檔的欄位保留相容，不再有作用；特效只跟隨裝置設定 |
| localStorage | `casharcade-high-score` | 舊平面貪吃蛇最高分，保留但不混入 3D 戰役 |
| localStorage | `casharcade-snake-3d-high-score` | 三維貪吃蛇戰役最高分 |
| localStorage | `casharcade-snake-3d-tutorial-v1` | 第0關步驟、完成／跳過標記、當前練習局、步驟起點與速度偏好；不影響正式存檔或付費資格 |
| localStorage | `casharcade-snake-3d-campaign-v1` | 三維完整本局、played、replay、intent 與 paidSerial |
| sessionStorage | `casharcade-snake-3d-paid-backup-v1` | 貪吃蛇已消耗額度後、尚待提交的新局備援 |
| localStorage | `casharcade-breakout-high-score` | 打磚塊最高分 |
| localStorage | `casharcade.breakout.round.v2` | 打磚塊完整 snapshot 與 `played`／`pending`／`paidReady` |
| sessionStorage | `casharcade.breakout.round.v1` | 舊打磚塊存檔的遷移來源 |
| sessionStorage | `casharcade.breakout.played.v1` | 打磚塊已開始過遊戲的輔助記錄 |
| sessionStorage | `casharcade.breakout.replay-pending.v1` | 打磚塊付款待處理輔助記錄 |
| sessionStorage | `casharcade.breakout.paid-backup.v2` | 打磚塊已消耗額度後的新局備援 |
| localStorage | `casharcade-flappy-high-score` | 飛行最高分 |
| localStorage | `casharcade-missile-high-score` | 天盾最高分 |
| localStorage | `casharcade-missile-checkpoint` | 天盾 v2 envelope：關卡 checkpoint 與 replay 狀態 |
| sessionStorage | `casharcade.missile.loss-lock.v1` | 天盾失敗記錄的分頁備援 |
| sessionStorage | `casharcade.missile.paid-recovery.v1` | 天盾已消耗額度、尚待完整保存的新局備援 |
| localStorage | `casharcade-assault-high-score` | 強襲最高分 |
| localStorage | `casharcade-assault-round-v2` | 強襲完整局中 snapshot、關卡起點、死亡與付款狀態 |
| localStorage | `casharcade-assault-checkpoint-v1` | 強襲舊關卡起點存檔；遷移成功後移除 |
| sessionStorage | `casharcade.assault.recovery.v2` | 強襲主存檔寫入失敗時的局中、死亡或付款狀態備援 |
| sessionStorage | `casharcade.assault.paid-backup.v2` | 強襲已消耗額度但尚未完成本機提交的新局備援 |
| localStorage | `casharcade-drift-v1` | 霓虹甩尾三道解鎖、分數、最快單圈、連段與音效／配樂偏好 |
| localStorage | `casharcade-circuit-v1` | 電路迷城已解鎖／選擇關卡、各關星等、分數、最快秒數與通關次數 |
| localStorage | `casharcade-gravity-v1` | 重力快遞選擇關卡、各關星等、最快秒數、碎片紀錄與送達次數 |
| localStorage | `casharcade-reactor-best-v1` | 反應爐彈珠台本機最高分 |
| localStorage | `casharcade-prism-v1` | 光路拼接最高分與最長連鎖 |
| localStorage | `casharcade-pulse-v1` | 雙軌節奏選曲、難度、延遲校正、音效／配樂設定與六組譜面紀錄 |
| localStorage | `casharcade-arena-high-score` | 突圍最高分，獨立於戰役進度 |
| localStorage | `casharcade-arena-checkpoint-v1` | 突圍波次起點或待選升級的 v1 checkpoint |
| localStorage | `casharcade-asteroids-checkpoint-v1` | 碎星獵手關卡起點戰役存檔 |
| localStorage | `casharcade-asteroids-high-score` | 碎星獵手最高分 |
| localStorage | `casharcade-asteroids-tutorial-v1` | 碎星獵手飛行練習完成／跳過標記 |
| localStorage | `casharcade-bubbles-records-v1` | 光泡連鎖已解鎖／最後選擇關卡、每關最高分與最少發數 |
| localStorage | `casharcade-aurora-records-v1` | 極光疾馳已解鎖／最後選擇路線、最快時間、最高分與最多超車數 |
| localStorage | `casharcade-cogfront-v1` | 蒸汽前線已解鎖關卡、齒輪幣、工坊升級等級、星章、最快時間與過關次數 |
| localStorage | `casharcade-afterglow-v1` | 餘光登樓關卡與模式選擇、12 關三顆星／最佳紀錄與不夜城最佳紀錄 |
| localStorage | `casharcade-ferry-shift-v1` | 夜市別翻船的營業進度、失敗與解鎖狀態 |
| sessionStorage | `casharcade-ferry-shift-backup-v1` | 主存檔寫入失敗時的分頁備份 |
| localStorage | `casharcade-ferry-v1` | 夜市別翻船 30 晚通關與星章紀錄、上次選用招牌料理與無盡模式五項個人最佳 |
| localStorage | `casharcade-heist-v1` | 八秒共犯的關卡、星星、最速紀錄、最少分身數、已確認錄影和各關最近一次通關回放 |
| localStorage | `casharcade-heist-muted` | 八秒共犯的音效靜音 |
| localStorage | `casharcade-heist-theme` | 八秒共犯的介面明暗，預設深色 |
| localStorage | `casharcade-witness-v1` | 午夜物證社的最高星數、調查進度、隨機種子與累積破案紀錄 |
| localStorage | `casharcade-glass-v1` | 星火玻璃工坊委託星數、委託與創作草稿、展覽館的作品資料 |
| localStorage | `casharcade-dragon-v1` | 巨龍分贓大會的三種模式、分牌草稿、最高星數與戰績 |
| localStorage | `casharcade-glyphshift-v1` | 偏旁大挪移的關卡、星數、隱印、收字與當前字盤 |
| localStorage | `casharcade-cuts-v1` | 三刀造橋局的續玩關卡與 30 關最高星數 |
| localStorage | `casharcade-thunder-v1` | 雷雨照相館上次選關、最佳曝光、收藏與個人評分 |
| localStorage | `casharcade-tidekeeper-v1` | 潮汐牧場的上次選關與各關最高星數 |
| localStorage | `casharcade-tidekeeper-endless-v1` | 無盡潮汐的波次、種子、愛心、救援數、連勝與三項最佳 |
| localStorage | `casharcade-express-v1` | 末班甩掛的選線、星級、合約進度、最快甩完時間、接力最佳紀錄和靠站點 |
| localStorage | `casharcade-sixfold-v1` | 鏡花六影關卡與模式選擇、12 關三顆星／最佳紀錄與無盡萬花最佳紀錄 |
| localStorage | `casharcade-{game}-sound-muted` | 個別音效靜音，`1` 為靜音 |
| localStorage | `casharcade-{game}-music-muted` | 個別配樂靜音，`1` 為靜音 |
| localStorage | `casharcade-{game}-music-volume` | 配樂音量的 0–1 數值字串，預設 `0.65` |
| localStorage | `casharcade-{game}-muted`／`-volume` | 碎星獵手、光泡連鎖、極光疾馳的配樂靜音與音量（前綴不含 `-music`） |
| localStorage，由 SDK 管理 | `cashlink.arcade.v1.<publishableKey>` | SDK 恢復資料；蛇／打磚塊只探測此鍵存在，不解析或自行修改內容 |

音效靜音鍵 `casharcade-{game}-sound-muted` 適用於 `snake`、`breakout`、`flappy`、`missile`、`assault`、`circuit`、`gravity`、`reactor`、`prism`、`arena`、`asteroids`、`bubbles`、`aurora`、`cogfront`、`afterglow`、`ferry`、`sixfold`、`express`、`tidekeeper`、`thunder`、`cuts`、`glyphshift`、`dragon`、`glass`、`witness`（霓虹甩尾與雙軌節奏改將音訊偏好保存在各自的主存檔鍵內）。

上述 25 款中除 `asteroids`、`bubbles`、`aurora` 使用 `casharcade-{game}-{muted,volume}` 外，其餘 22 款與 `heist` 共用另一種格式。也就是說，26 款獨立保存配樂偏好的遊戲中，這三款以外的 23 款採用 `casharcade-{game}-music-{muted,volume}`。SDK 格式由外部版本管理，不能把上表當作可自行重建訂單的規格。

### 午夜物證社

- `casharcade-witness-v1` 為每件故事案件保留最高星數和未結案進度。進度包含已喚醒物品、劃掉的組合、暫選人物和手法、勾選證詞、錯誤次數與提示狀態。隨機案件保存一份種子和調查進度，並分開計算累計破案與三星次數。
- `casharcade-witness-music-muted`、`casharcade-witness-music-volume` 和 `casharcade-witness-sound-muted` 保存播放偏好。無付款流程。主存檔無法讀寫時會顯示提示並保留分頁內進度。

### 星火玻璃工坊

- `casharcade-glass-v1` 保存 30 件委託各自的最高星數、兩份草稿和最多 48 件展品。完成後要按「收入展覽館」才保留作品。操作復原只存在這次工作台。展品和草稿僅存在目前網站及瀏覽器。
- `casharcade-glass-music-muted`、`casharcade-glass-music-volume`、`casharcade-glass-sound-muted` 保存音訊偏好。全程免費，存檔異常時保留原資料並改在分頁內繼續。

### 巨龍分贓大會

- `casharcade-dragon-v1` 分開保存三種模式的牌桌。各模式保留一局，開新局只會取代該模式的進度。存檔記下分堆、選擇與牌序種子，讀取時重算雙方分數。已結算的星數、錦標賽紀錄和雙人勝和場數會保留。
- `casharcade-dragon-music-muted`、`casharcade-dragon-music-volume` 和 `casharcade-dragon-sound-muted` 分別保存配樂開關、音量、音效。讀寫失敗時顯示警示並在分頁內繼續。全程免費。

### 偏旁大挪移

- `casharcade-glyphshift-v1` 保存目前關卡、各關最高星數、隱印、圖鑑與一份未完成的字盤。重載後從「續寫畫卷」接回。選其他關、重來或過關會取代目前草稿。存檔無法讀取或寫入時以分頁暫存，保留原檔。
- 配樂開關、音量與音效分別為 `casharcade-glyphshift-music-muted`、`casharcade-glyphshift-music-volume`、`casharcade-glyphshift-sound-muted`。所有操作免費。

### 三刀造橋局

- `casharcade-cuts-v1` 記錄目前關卡和各關單次最高星數。通過後續玩指向下一關，最後一關仍指向第 30 關。沙盒不寫入關卡紀錄。回放、施工切線與沙盒設定只在目前分頁保留，重新整理即清除。
- 遇到無效存檔時保留原檔。讀寫受限時會顯示提醒，遊戲仍可繼續。
- 音效、配樂與音量分別使用 `casharcade-cuts-sound-muted`、`casharcade-cuts-music-muted`、`casharcade-cuts-music-volume`。無付款流程。

### 雷雨照相館

- `casharcade-thunder-v1` 保存 18 個任務各自的最佳底片、最多 36 張收藏及其個人評分。底片由拍攝位置、目標、對焦與亮度等資料組成，重開時由本機美術重新沖印。未沖洗的底片不會保存。收藏和圖鑑分開管理。
- 讀取失敗時保留原檔。本機儲存被封鎖或已滿時，進度只留在當前分頁。重要作品可下載 PNG，清除網站資料會移除相簿和紀錄。
- 音效、配樂與音量使用 `casharcade-thunder-sound-muted`、`casharcade-thunder-music-muted`、`casharcade-thunder-music-volume`。沒有付款流程。

### 潮汐牧場

- `casharcade-tidekeeper-v1` 在選關及過關時記住關卡和最高星數。六關、十二關的舊進度在下次保存時補齊到 30 關。單純打開主選單不會寫入關卡進度。
- `casharcade-tidekeeper-endless-v1` 在開局和每波結算時保存，重載從該波放流前接續。兩種模式都不保留波內的操作。進度讀取失敗時保留原檔，這次遊玩仍可在當前分頁繼續。
- `casharcade-tidekeeper-sound-muted`、`casharcade-tidekeeper-music-muted` 和 `casharcade-tidekeeper-music-volume` 分別記住音效、配樂開關和音量。音量為 0 到 1，預設 0.65。沒有付款流程。

### 末班甩掛

- 三種模式、試跑、單節練習和重試都免費。遊戲頁不載入付款 SDK。
- `casharcade-express-v1` 沿用版本 1。`records` 保存五線最佳得分和星級，`shifts` 保存 30 份合約的得分、三項獨立星星與最快甩完步數，每秒 120 步。通關星依序解鎖下一份。試跑和練習不會覆寫正式紀錄。
- `relay` 分別保留最高分、最遠站數、最多送達、正中、金站及最長連擊。`stop` 只在安全停靠後記錄本局累計數值。下一班發車或選「收班結算」即清除靠站點。想保留本局，請先靠站再離開。行車途中重載不會還原列車。
- `casharcade-express-sound-muted` 只控制音效。`casharcade-express-music-muted` 與 `casharcade-express-music-volume` 記錄背景配樂開關和音量。電台試聽不更改路線。如果瀏覽器阻擋保存，畫面會提示，當前分頁仍可繼續遊玩。

### 八秒共犯

30 關、分身錄製和重試全程免費，不載入 CashLink SDK。失敗畫面的「再來一次」保留已確認的錄影，回到本輪起點。從結算、選關、暫停視窗或頁首返回大廳時，本輪尚未確認的操作不會自動採用。

- `casharcade-heist-v1` 的 `version` 為 1。`current` 保存上次選關。`progress` 每關以 1、2、4 三個位元分別記錄通關、特殊任務與限時星，可以分次補齊。`fastest` 的單位為 1/120 秒，`fewest` 只計分身。連續通關決定可選範圍。
- `drafts` 保存每關最多四段已確認的分身操作，`films` 另存最近一次成功行動，包含本體。錄影只記按鍵變化。讀取時會核對關卡、版本及輸入，失效的錄影不影響已取得的星星。重錄中途離開會保留上一次採用的版本。
- 空間不足時依序略過成功回放、分身草稿，優先保留進度與紀錄。無法寫入或遇到不相容的存檔版本時會顯示提示，本次進度只留在分頁內，保留原檔。
- `casharcade-heist-music-muted` 與 `casharcade-heist-music-volume` 由共用配樂引擎管理，喇叭鍵只變更 `casharcade-heist-muted`。介面設定 `casharcade-heist-theme` 獨立於夜市別翻船。減少動態跟隨作業系統。

### 鏡花六影

全程免費，不載入 CashLink SDK。`casharcade-sixfold-v1`（`version: 1`）保存上次選中的關卡 `selected`、模式 `mode`（`stage` 或 `endless`）、12 關的 `records`（每筆含 `cleared`、`safe`、`full`、最短秒數 `best` 與最高分 `score`），以及無盡萬花的 `endless`（最多朵數 `flowers`、最高分 `score` 與局數 `runs`）。關卡開放數（已過關數 + 2，上限 12）與無盡萬花開放條件（任意過 4 關）皆由 `records` 推算，不採信存檔中自寫的解鎖數字。

關卡過關的當下、無盡萬花結束的當下，以及切換關卡或模式時都會立刻保存；寫入前會讀取現有存檔並合併（`merge`），各關三顆星取聯集、`best` 取較短時間、`score` 取較高分，`endless` 的三欄各取較大值，`selected` 與 `mode` 則以目前分頁為準，並回寫至記憶體讓舊分頁跟上新紀錄。重新整理後停在上次選擇的關卡與模式並從待命畫面開始，不恢復進行中的一局。損壞或不合法的數值會清理為預設值；儲存不可用時仍可遊玩，頁面與結算卡片會顯示提示。音效與配樂使用獨立鍵 `casharcade-sixfold-sound-muted`、`casharcade-sixfold-music-muted`、`casharcade-sixfold-music-volume`。花窗與萬花圖只在本機產生，不上傳。

### 夜市別翻船

首次開攤、過關後再玩與失敗前主動重開免費。關卡翻船、營收不足與無盡翻船都會記下失敗。回標題、換菜、換關、換模式或重載都保留這項狀態，下一次開攤才透過 CashLink 解鎖。

付款前保存關卡與招牌料理或無盡種子。取消、斷線及彈窗被擋時，下次按「恢復付款」由 SDK 核對原訂單。遊戲存檔不複製付款網址或憑證。確認消耗後先保存已解鎖狀態，再建立本局。營業中每半秒以及暫停時保存進度，重載後須手動繼續。主動回標題會放棄進行中的一局。

| 鍵名 | 保存內容 |
| --- | --- |
| `casharcade-ferry-v1` | 版本 1 的 `records`、上次開攤選用的 `signature` 和無盡個人最佳 `best` |
| `casharcade-ferry-sound-muted` | 音效靜音，1 為靜音 |
| `casharcade-ferry-music-muted` | 配樂靜音，1 為靜音，與音效各自保存 |
| `casharcade-ferry-music-volume` | 配樂音量 0 到 1，預設 0.65 |
| `casharcade-theme` | 深色或淺色主題，預設深色（目前僅夜市別翻船讀寫此鍵，八秒共犯另存主題） |

每關的 `clear`、`income`、`water` 只在過關時合併，補星會保留過去的成果。從第 1 晚起連續通關的數量決定開放範圍，通過第 5 晚便能玩無盡。無盡模式只在翻船後更新 `revenue`、`served`、`time`、`bestCombo`、`perfects`，各自取最大值。營業時間以完整秒數計，不含暫停。

舊版五關進度可直接接續。讀到較新版本時會保留原檔。無法確認營業或解鎖狀態時會停止開攤並提示。請保留原分頁與網站資料，恢復瀏覽器儲存後再試。

### 餘光登樓

全程免費，不載入 CashLink SDK。`casharcade-afterglow-v1` 保存選中的關卡與模式、每關三顆星、最快時間、最高分與最高連擊，以及不夜城的最高公尺數、分數、連擊、底片與局數（`reducedMotion` 為舊存檔的欄位保留相容，不再有作用）。解鎖進度由依序過關的紀錄推導，不採用存檔中的數字。過關或不夜城結束的當下就會保存；兩個分頁同時開啟時會合併，各項保留較好的紀錄。重載從待命畫面開始，不恢復進行中的一局。儲存不可用時仍可遊玩，頁面會提示。音效與音樂沿用 `casharcade-afterglow-sound-muted`、`casharcade-afterglow-music-*`。夜景圖只在本機產生，不上傳。

### 蒸汽前線

全程免費，不載入 CashLink SDK。`casharcade-cogfront-v1` 保存已解鎖關卡、齒輪幣、各項升級等級、每關最高星章與最快時間，以及過關次數（`reducedMotion` 為舊存檔的欄位保留相容，不再有作用）。只保存關卡之間的進度，不恢復進行中的戰鬥；重載後從關卡選單出擊。資料損壞或儲存不可用時從新進度開始，仍可遊玩，頁面會提示。音效與音樂沿用 `casharcade-cogfront-sound-muted`、`casharcade-cogfront-music-*`。

### 極光疾馳

全程免費。`casharcade-aurora-records-v1` 保存已解鎖和最後選擇的關卡，以及各關最快完賽時間、最高分與最多超車數。重載回到該關待命畫面。儲存失敗不妨礙當頁遊玩及解鎖。音效鍵為 `casharcade-aurora-sound-muted`，音樂鍵為 `casharcade-aurora-muted` 和 `casharcade-aurora-volume`。

### 光泡連鎖

全程免費。`casharcade-bubbles-records-v1` 保存已解鎖關卡、最後選擇的關卡、每關最高分及最少發數。選關或重載從該關初始盤面開始。通關立即解鎖下一關，重試恢復本關固定道具。儲存失敗時提醒玩家，當頁遊戲與選關仍可用。音效鍵為 `casharcade-bubbles-sound-muted`，音樂鍵為 `casharcade-bubbles-muted` 和 `casharcade-bubbles-volume`。

### 碎星獵手

全程免費。獨立 `casharcade-asteroids-checkpoint-v1` 保存關卡起點的船體、分數、戰鬥時間、種子、武器及等級、護航機和護盾。完成關卡後立即保存下一關起點，重新載入按「繼續戰役」才恢復。失敗或重試還原起點，通關清除存檔。

`casharcade-asteroids-high-score` 保存最高分，`casharcade-asteroids-tutorial-v1` 記錄練習完成或跳過。音效鍵為 `casharcade-asteroids-sound-muted`，音樂鍵為 `casharcade-asteroids-muted` 和 `casharcade-asteroids-volume`。練習不寫戰役或分數。驗證失敗或儲存不可用時仍可在當頁遊玩，系統會提示讀寫失敗。

### 霓虹突圍

[storage.js](../arena/storage.js) 驗證 `version: 1`、`kind: wave | upgrade`、1–12 波、血量／分數／累計秒數、32-bit 種子及能力等級。已取得升級總數必須等於 `wave - 1`；待選卡必須為三個不同、尚未滿級的項目，且不能出現在第 12 波後。

`wave` 記錄本波起點，不保存局中敵人／彈幕。死亡或 R 重試完整還原起點，包含隨機種子；失敗嘗試不累加戰役分數或時間。最高分獨立取各次嘗試最大值，不將重試分數相加。

`upgrade` 保存完成本波後修復一格的血量、分數、種子及原三項 `choices`。選擇後提交下一波起點，單頁狀態門檻阻止雙擊重複套用；重載不重抽。重新載入在待命畫面等待操作，沒有自動戰鬥或配樂。

讀寫例外、靜默寫入失敗均顯示提示；當頁仍能免費玩，不能保證下次恢復。損壞／版本不符的資料以新戰役待命處理。通關移除戰役進度，保留最高分與音樂／音效偏好。沒有跨分頁鎖，請避免兩頁同時推進同一戰役。
### 霓虹貪吃蛇 3D

第0關使用獨立教學模式與存檔；正式存檔不接受教學快照，舊快照缺少模式欄位時仍視為正式戰役。教學不呼叫unlock、不寫正式最高分，也不修改played、replay、paidSerial或訂單。進入前保存並暫停正式原局；付款中或已消耗額度尚未可靠保存時禁止切換。完成／跳過教學仍保留首次免費正式戰役；返回失敗／待付款原局不免費重置。教學儲存失敗可在當頁練習，正式付款的儲存保護不放寬。

教學快照的 `tutorialSpeed` 保存0.5–2倍速度偏好；缺少此欄位的舊教學存檔預設為0.5倍。即時調速保留格間移動進度，不額外移動或計分；偏好延續至自由練習、免費重試及重新教學，不寫入正式戰役快照。

[storage.mjs](../snake/storage.mjs) 的 v1 記錄包含 `game.snapshot()`、`played`、`replay`、`intent` 與 `paidSerial`。每個邏輯步及重要轉換保存，遊玩計時約每 250 ms 補存；重載完整恢復蛇身、方向、物件、計時、道具與種子，以暫停狀態等玩家繼續。異常關閉最多回到最近成功保存的位置。

付款狀態為 `open` → `pending` → `paid-ready` → 開始後 `open`。`pending` 持久保留原本 retry／new 意圖，執行中的 busy 鎖限制單次 SDK 呼叫；取消或錯誤不開新局、不自動重建訂單。只有 consumed 回傳才建立替代局，先存分頁備援、本機存檔並讀回核對，再提交。遞增 `paidSerial` 防止舊備援覆蓋後續進度。

儲存失敗不開新付款；已消耗額度若存檔失敗，保留記憶體候選局與可用備援，恢復時不再解鎖。兩種儲存皆失敗時必須保留原分頁。存檔損壞不會自動刪除；其他分頁更新戰役會令本頁暫停並要求重載，但這不是跨分頁交易鎖。

### 打磚塊

[storage.js](../breakout/storage.js) 驗證生命、關卡、多球、磚塊、機關與效果等欄位；[game.js](../breakout/game.js) 在遊玩中約每 250 ms，以及重要事件／暫停／離頁時嘗試保存。異常關閉只能回到最近成功保存的位置，不能保證最後一畫格已寫入。

`version: 2` 的 envelope 包住 `game.snapshot()`，並保存 `played`、`pending`、`paidReady`。舊 v1 有效存檔保留原磚陣與進度，當關完成後再接新關卡；付款待處理及結束狀態不能透過遷移變成免費新局。存檔驗證失敗會阻止開局，不會自動刪除壞資料。

付費解鎖成功後先準備新局，嘗試寫入分頁備援，再寫本機 checkpoint 並讀回確認，最後才取代原局與清除付款意圖。若完整保存失敗，保留已授權候選局／可用備援，後續恢復不再呼叫第二次 `unlock()`。這仍依賴瀏覽器資料可讀，不能保證清除網站資料後救回進度。

### 霓虹天盾

[game.js](../missile/game.js) 的 envelope 為 `{ version: 2, checkpoint, replay }`；其中 checkpoint 仍使用引擎的 v1 結構，包含 `phase`、關卡、分數、城市、爆炸半徑、裝填時間與種子。不要把外層版本與引擎版本混為一談。

`phase` 為 `stage` 或 `upgrade`。重試／重載從關卡起點還原，不保存局中所有飛彈；升級選擇先保存下一關再部署。舊版有效的裸 checkpoint 仍可恢復，第十關未完成戰役會接續至後十關。

`replay.state` 的轉移為：正常 `open` → 城市全毀 `lost` → 玩家請求新局 `payment-pending` → 額度已消耗且存檔完成 `paid-ready`。取消／錯誤保持待處理狀態，`intent` 保留 `retry` 或 `new`。恢復後新的關卡記錄可回到 `open`；下次再次失敗才重新要求解鎖。最終通關會移除戰役 checkpoint，保留最高分與偏好。

### 霓虹強襲

`casharcade-assault-round-v2` 同時保存完整戰鬥 snapshot、關卡起點與階段。遊玩中約每 250 ms 及暫停、死亡、過關、離頁時保存；重載後將局中狀態先暫停，玩家按「繼續戰役」才恢復。舊 v1 關卡起點遷移為待命局；死亡後的付費重試仍從本關起點部署。畫面粒子不屬遊戲規則，不保存在 snapshot。

死亡後先持久保存 `lost`；玩家首次選定重試或新戰役時轉為 `pending`，後續取消、重載或改按其他入口都不改變該意圖。只有 SDK 回傳已消耗額度，才保存 `paid-ready` 候選局；分頁備援與遞增寫入序號避免重載時重複付款或讓舊備援覆蓋較新進度。主存檔寫入失敗時改用分頁備援並暫停遊戲；未能驗證保存時不開始新付款。額度已消耗則保留候選局，恢復保存時不再呼叫 `unlock()`。正常過關、通關後再玩及死亡前主動重開免費。

### 儲存不可用

音訊偏好（及夜市別翻船的主題偏好）寫入失敗可只維持當頁狀態，但不能將這種降級套用到付費存檔。蛇、打磚塊、天盾、強襲與夜市別翻船無法確認必要進度或付款意圖時，會阻止相關開局並顯示原因。不要為了讓按鈕可點而移除保存前置檢查。

## SDK 與單一付款入口

SDK URL：`https://linkincash.cc/arcade/sdk/v1.js`。各遊戲 publishable key 是可公開的前端識別，不是管理密鑰；實際設定位置：

- 貪吃蛇：[snake/storage.mjs](../snake/storage.mjs) 的 `PUBLISHABLE_KEY`；控制器 `requestRound()` → `Campaign.request()` 集中開始路徑，由 [payment.mjs](../snake/payment.mjs) 解鎖。
- 打磚塊：[breakout/payment-gate.js](../breakout/payment-gate.js) 的 `PUBLISHABLE_KEY`；控制器 `requestNewGame()` 集中提交新局。
- 天盾：[missile/payment-gate.js](../missile/payment-gate.js) 的 `PUBLISHABLE_KEY`；控制器 `requestStart()` 分流免費／收費，再由 `requestPaid()` 提交。
- 強襲：[assault/payment-gate.js](../assault/payment-gate.js) 的 `PUBLISHABLE_KEY`；控制器 `requestStart()` 只在死亡後轉入 `requestPaid()`。
- 夜市別翻船在 [ferry/payment-gate.js](../ferry/payment-gate.js) 設定 `publishableKey`。所有新局經過 `start()`，僅失敗後的下一局呼叫 `requestPayment()`。

五款付款遊戲共用下列保護措施

1. 預先 `handshake()`，核對回傳 `origin === 'https://darkerduck.github.io'`、付款用途。打磚塊／天盾要求「再來一局」；蛇另接受上文原有註冊文案，強襲另接受「死亡後再來一局」。夜市別翻船只接受「失敗後再來一局」。Origin 不含 `/CashArcade/` 路徑。
2. 凍結舊局、清理輸入、保存付款意圖；快速連按由 busy 狀態阻止第二個解鎖請求。
3. 由玩家明確操作呼叫 `await arcade.unlock()`；若剛完成重連 handshake，要求再次按下，保留 popup 所需的使用者操作。
4. 只接受回傳 `credit_status === 'consumed'` 後提交新局。`unlocked` 事件、偵測到款項或 `available` 額度都只是提示，不足以開始。
5. 成功保存新局後才切換遊戲狀態。音效、配樂、暫停／繼續和免費換關不呼叫付款入口。

五款控制器只展示 `https://linkincash.cc/arcade/checkout/<ID>` 的付款頁，拒絕其他 Origin、query、username 或 password。fragment 可能含訂單憑證，不能記錄、轉放 query 或送到分析服務。

`linkincash.cc` 是 CashLink macOS localhost 的公開預覽入口，不是正式 production；GitHub Pages 靜態網站成功部署不代表付款預覽服務可用。本機 `127.0.0.1` 與其他 fork 的 Origin 不同，不能假設原 publishable key 在那裡也能付款。請勿為本機測試鬆綁正式頁面的核對邏輯。

## 付款問題與復原

以下恢復介面適用於貪吃蛇 3D、打磚塊、天盾、強襲與夜市別翻船。

| 狀況 | 應採取的動作 | 不應做的事 |
| --- | --- | --- |
| `popup_blocked` | 使用頁面顯示、已驗證的 CashLink 付款連結；回來後按恢復／重試，等待原訂單確認 | 自行拼接付款 URL 或把帶 fragment 的網址貼到公開 issue |
| `cancelled`／關閉付款視窗 | 原局與訂單保留，準備好後明確按恢復 | 把取消誤認為已退款、已刪單或可免費開始 |
| 斷線、503、`temporarily_unavailable`、`rate_limited` | 等服務／連線恢復，再恢復原訂單 | 為了排錯清除儲存或重複付款 |
| handshake Origin／用途不符 | 保留原局，由維護者核對註冊設定；沒有通過就不開收費新局 | 只看回傳有物件就接受解鎖 |
| 已付款但未開始／`checkpoint_unavailable` | 保留原分頁，允許必要儲存，按恢復保存已解鎖進度；若仍失敗聯絡 CashLink | 再付一次以嘗試解決存檔問題 |
| 付款中重載 | 頁面顯示待恢復，玩家明確操作後續接原訂單 | 在載入時自動呼叫 `unlock()` |
| 憑證／冪等衝突或狀態無法判定 | 使用 CashLink 恢復碼／問題回報；只提供經遮蔽的非敏感資訊 | 公開付款憑證、瀏覽器儲存 dump、cookies 或私密資料 |

## 目前差異與限制

本機備援不是伺服器存檔；清除網站資料、兩種儲存同時失敗後關閉分頁，或 SDK 消耗額度與本機提交之間遭強制終止，仍可能需要 CashLink 端協助核對。不要把瀏覽器備援描述成跨裝置、跨分頁原子交易或任何情況下都能恢復。

純前端資料和 gate 可被使用者改寫，最高分亦不是可信排行榜；這些機制不是防作弊或有金錢獎勵的授權邊界。本專案不包含退款／結算管理、CashLink 後端或真實支付測試憑證。所有自動測試使用假 SDK；真實付款驗收須另行授權。

## 霓虹甩尾

`casharcade-drift-v1` 保存三條賽道的分數、最快單圈、最大連段，以及賽道、音效、音樂與音量偏好（`reducedMotion` 為舊存檔的欄位保留相容，不再有作用）。沒有局中存檔或付款；重開、換賽道、所有遊玩都免費。儲存不可用時不阻止遊玩，頁面會提示。既有遊戲的 CashLink 行為不受影響。


## 電路迷城與重力快遞

兩款完全免費，不載入 CashLink SDK、不改變既有遊戲的付款規則。

- `casharcade-circuit-v1`：已解鎖／選擇關卡、各關星等、最高分、最快秒數與通關次數（`reducedMotion` 為舊存檔的欄位保留相容，不再有作用）。
- `casharcade-gravity-v1`：各關星等、最快秒數、碎片紀錄與送達次數；解鎖範圍由依序完成的紀錄推導（`reducedMotion` 為舊存檔的欄位保留相容，不再有作用）。
- 各自 `casharcade-{circuit,gravity}-sound-muted` 保存音效靜音；`casharcade-{circuit,gravity}-music-muted`、`-music-volume` 保存配樂偏好。
- 重載從關卡待命狀態重新開始，不恢復進行中的位置。儲存被封鎖時仍可遊玩，頁面會提示紀錄無法保留。


## 反應爐彈珠台與光路拼接

兩款完全免費，沒有付款 SDK 或額外解鎖價格。

- `casharcade-reactor-best-v1`：本機最高分。當局球體、任務與餘球不恢復。
- `casharcade-prism-v1`：最高分與最長連鎖（`motion` 為舊存檔的欄位保留相容，不再有作用）。當局棋盤不恢復；進行中離頁會使用瀏覽器的原生離頁提醒。
- 各自 `casharcade-{reactor,prism}-sound-muted` 與 `casharcade-{reactor,prism}-music-{muted,volume}` 保存獨立聲音偏好。
- 無效數值會清理；無法儲存時仍可正常免費遊玩。


## 雙軌節奏

全程免費、不載入 CashLink SDK。`casharcade-pulse-v1` 保存歌曲、難度、-250 至 +250 ms 校正、音樂／音效開關與獨立音量，並依六個歌曲難度組合保存最高分、準確率、連段與場次（`reducedMotion` 為舊存檔的欄位保留相容，不再有作用）。只保存完成場次紀錄，不恢復進行中的歌曲。資料損壞或儲存不可用時仍可遊玩，頁面會提示無法保存。資料只在目前瀏覽器，不提供雲端同步。


霓虹甩尾升級沿用 `casharcade-drift-v1`，新增 `unlocked`（0–2，最高已解鎖賽道索引）。無此欄位的舊存檔僅開放第一道，舊分數、圈速與偏好保留，選道受解鎖範圍約束。僅 90 秒完整有效第一名且耐久大於零解鎖下一道；本頁儲存失敗仍可免費遊玩與解鎖，重載不恢復未完成賽事。
