# 穿搭日記朋友版｜交接給 Claude Code

2026-12-14

## 接手範圍

朋友版工作目錄是 `F:/game/wardrobe-diary-template`。使用者已確認這一版的視覺方向。沿用私人版的木衣櫃、全身穿搭插畫、左右單品格，以及穿搭、配衣、衣櫃、紀錄四頁。朋友版使用獨立人物與衣物。請在這個基礎上逐步加客製化。

私人版 `F:/game/wardrobe-diary` 維持原樣。本次工作只在朋友版。私人圖片、衣物資料、日誌、個人資料和私人版本的備份都不能混入朋友版。

朋友版目前改動留在本機工作目錄，還沒有提交、推送或發布。使用同一台電腦時直接進上面的工作目錄。GitHub 現有模板仍是舊版。若在另一台電腦接手，請以本次提供的原始碼交接包為準。

## 目前已驗證的版本

- `npm run pack` 由 `mirror/` 打包到 `dist-mirror/`。成品 `index.html` 單檔內嵌圖片，直接開檔即可試用。HTTPS 靜態站可安裝成 PWA。PowerShell 上可用 `npm.cmd`。
- 男女各四套全身插畫，衣櫃共 88 件單品。首頁換套和滑動、日曆、衣櫃篩選、自由配衣、收藏、穿搭紀錄和離線重開已在 Edge 驗證。自由配衣依原版使用單品平鋪。
- 木衣櫃右側的「身形」已可即時預覽。支援身高、體重、身形預設，並可選填肩寬、胸圍、腰圍、臀圍、肩到腰與腿內長。調整會套用到該男女系列的四套插畫，男女各自保存。畫面用原圖局部重取樣，保留臉部、衣料和手部細節。尺寸是插畫比例示意，沒有服裝尺碼或布料模擬。
- 本機儲存鍵是 `wearFriendsMirrorV1`。身形放在選填的 `bodies.m` 和 `bodies.f`。先前沒有 `bodies` 的朋友版備份仍可還原。請保留既有單品索引、收藏與紀錄。
- 交付前通過 `npm run test:fit`、`npm run test:mirror` 與 `npm run test:face`，含 320px 窄版、調整前後預覽、備份還原、離線和直接開檔。尚未做手機真機驗證。

## 程式位置

| 檔案 | 內容 |
| --- | --- |
| `mirror/app.tpl`、`mirror/closet.js`、`mirror/closet.css` | 四頁、木衣櫃、輪替、日記、備份和置入插畫 |
| `mirror/body-fit.mjs` | 八套圖的人體位置、尺寸驗證和 2D 重取樣 |
| `mirror/body-controls.js`、`mirror/edition.css` | 身形面板、即時預覽和朋友版追加樣式 |
| `mirror/head-mask.mjs`、`mirror/head-fit.mjs`、`mirror/face-controls.js`、`mirror/face-anchors.json`、`mirror/measure-faces.cjs`、`vendor/hair_segmenter.tflite` | 整顆頭替換：照片去背、插畫頭部移除、貼合、面板和預算資料 |
| `mirror/wardrobe-data.mjs`、`studio/catalog.js`、`mirror/assets/` | 搭配、單品、原創全身圖和透明單品圖 |
| `build-mirror.mjs`、`mirror/sw.js` | 單檔打包和 PWA 快取版本 |
| `studio/portrait.js`、`vendor/face_landmarker.task` | 先前原型可重用的本機照片讀取、MediaPipe 臉部定位和手動裁切 |
| `test-body-fit.mjs`、`test-body-ui.cjs`、`test-mirror.cjs`、`test-face-ui.cjs` | 比例、儲存、還原、四頁流程及離線驗證 |

`studio/` 裡的人台畫布是早期原型。只參考它的裁臉功能，現行介面與人物以 `mirror/` 為準。更新成品透過 `npm run pack`，請直接改來源檔。

## 照片頭像：整顆頭替換（2026-12-14）

- 先做的「只換臉」用兩張 NASA 公有領域官方肖像實測不合格（額頭色帶、比例不合），使用者決定改成整顆頭替換，已取代舊版。
- 入口：木衣櫃右側「身形」下方的「頭像」格，或系列選單的「更換頭像」。用網址（HTTP/HTTPS）開啟時，上傳正面照後自動辨識臉並去背頭髮；直接開檔時退回手動裁切（雙眼十字、下巴短線、橢圓頭形框，會帶到照片背景）。自動結果不好時可按「改用手動裁切」。滑桿：大小、左右、上下、旋轉、膚色貼近插畫（預設 60%）。「換回預設臉」再套用即恢復插畫原臉。
- `mirror/head-mask.mjs`：共用的遮罩與 MediaPipe 載入。照片頭像＝與髮際相連的頭髮 ∪ 臉緣 ∪ 髮際到臉緣的額頭 ∪ 膚色相近的耳朵 ∪ 只取膚色的脖子上段，轉正後存成 320×400 去背圖（雙眼中點 160,150、下巴 160,250）。
- `mirror/head-fit.mjs`：移除插畫的頭髮、臉、耳朵、耳環（保留脖子），照片以「雙眼中點→下巴」對齊插畫同兩點，再套使用者微調；膚色往插畫脖子色調移；照片脖子的膚色在下巴下方 0.08–0.42 臉長處淡出，長髮保留；下顎旁的缺口只在原本是插畫膚色處用脖子色補；輕度銳化。
- `mirror/face-anchors.json` 由 `node mirror/measure-faces.cjs` 產生：八套的臉部點、脖子顏色、插畫頭部移除遮罩（每套約 4 KB）。換插畫後要重跑。
- `mirror/face-controls.js`：面板、自動／手動流程、預覽和快取。原始照片不保存。
- 儲存：`faces.m`、`faces.f` = `{img, skin, tone, adjust:{size,x,y,angle}, auto}`，img 為 webp（不支援時 png）。舊備份沒有 `faces` 可還原；格式不對（含早先只換臉的格式）會被拒。
- 打包：`dist-mirror/vendor/` 放 MediaPipe（vision_bundle.mjs、兩版 wasm、face_landmarker.task、hair_segmenter.tflite、授權），約 23 MB，只在網址開啟時下載；service worker（v4）第一次用到後快取，之後離線也能辨識。`serve.cjs` 允許清單已加入。
- 驗證：`npm run test:face`（替身照：另一套插畫的頭放大）涵蓋男女自動去背、滑桿、身形改動、換套、取消、膚色、手動切換、備份驗證與還原、舊日誌保留、320px、離線、換回預設臉、直接開檔手動裁切。另外用兩張真人照跑同一流程（`WARDROBE_FACE_PHOTOS="男.jpg;女.jpg"`）並 5 倍放大檢查接縫：男生脖子接合平順、女生長髮自然垂下。
- 限制：只測過兩張棚拍正面照；雜亂背景、眼鏡、帽子、側臉、多人合照未測。照片中被衣服擋住的長髮會被截平。手動模式會帶到照片背景。尚未手機真機驗證。測試照片只在本機暫存，不進專案。整顆頭原型保留在 `prototype/head-swap/`。

## 分層換裝（2026-12-14 起，2026-12-15 三體型 88 件完成）

- 方向：「基礎人台＋每件衣服一層」取代「一套穿搭一張全身圖＋整張變形」。支援自由混搭穿上看、身高體重身形客製、單品型號與尺寸表。
- 人台：男女各三種體型（lean 纖細、regular 標準、full 豐腴），同臉同姿勢同高度。衣服都畫在「灰色背心＋短褲」人台上；顯示用的人台是同一張圖只把背心短褲換成灰色內衣（`export.mjs` 的 mannequinBase），手臂肩膀和衣服圖層完全對齊。
- 產圖（`prototype/layered/`，Codex 內建生圖）：上衣單獨一張（外放在短褲上）；下身＋鞋一張（背心紮進去讓褲頭完整露出）；8 件可敞開外套另畫敞開版。`sheet.mjs make <體型>` 把三個人台排在一張 1536×1024 圖上一次畫三件，`sheet.mjs unpack <體型>` 拆回單件；`gen.mjs <jobs.json>` 排程（遇到額度上限會停，重跑會跳過已完成）。
- 拆層：`split2.mjs <體型> [檔名片段]` 和人台比對取出變化像素 → `layers/<體型>/<m|f>/`（`<id>.png` 衣服、`<id>o.png` 敞開版、`shoe<id>.png` 鞋、`<id>c.png` 裁切遮罩、`report.json`）。主要規則：
  - 背心／短褲依高度分區：上衣一定蓋背心區、下身一定蓋短褲區，不論衣服顏色（灰毛衣、灰褲不會破洞）。
  - 腰帶的模稜區：用衣服本身 4 色分群逐欄往外長，比較接近衣服還是人台。
  - 膚色衣物（沙色、燕麥色）自動降低膚色門檻；背景去白在衣服圖用 248、並去掉兩圈反鋸齒白邊，白襯衫不會被挖洞。
  - 下身與鞋：.84 高度以下只留和褲色相連的部分，其餘歸鞋；同一雙鞋從所有候選中挑「被褲管蓋最少」的一張，下身層再扣掉與選定鞋相同的像素。
  - 肩線與袖口：衣服肩線比人台低或袖子比手臂窄時，從布料內側鏡射補齊（跳過淺色邊）。
  - 人被畫瘦：該列外輪廓比人台窄時先逐列往外拉（上限 30px，平滑 25 列）。
  - 裁切遮罩 `<id>c`（敞開外套為 `<id>oc`）：較胖人台的背心或短褲在衣服側邊外露時擦掉人台那塊。上衣以每列穿過中心的布料寬度判斷：腰部以下只有布料寬度達上方 8–24 列的 92% 時才擦（襯衫弧形下襬旁不會把褲子擦出缺口）；下身另擦兩腿間的灰短褲與大腿外側短褲條；袖緣平滑、肩部殘點也併進遮罩。
  - 2026-12-15 補修（`split2.mjs`，修改前備份在 scratchpad `split2.pre-fix.mjs`）：上衣逐列往外長（下擺外展不再被切掉，不長進短褲區）；下襬下方 30px 的灰短褲與陰影移除；細縫（≤3px）與 ≤60px 孤島移除；袖下殘留的手臂膚色在袖緣平滑前移除（避免遮罩誤擦人台手臂）；袖外緣逐列取中位數平滑；肩部殘點；領口膚色。下身：兩腿間封閉白底、封閉小洞填補、鞋口自動修整（淺色鞋 AF1、奶油 Chuck 逐欄從鞋面第一個白點往下切，切下部分不歸鞋層）；臀部只補封閉洞並鏡射布料。外套：開襟內緣的灰背心邊（6px 參考、中性灰）、內緣缺口與邊緣內小洞補布、≤120px 孤島。所有圖層：外緣淺色毛邊、≤80px 針孔。
  - `hemFrom`：28 白牛仔褲在 .84 高度以下只留 20 號同位置確實是褲管的像素，讓白 AF1 與白褲口分開。
- 匯出：`export.mjs`（裁切遮罩以無損 WebP 匯出，顯示用人台去背心時不再往中心抹色而是直接透明，並清掉短褲上緣線）把各層放到 510×1020 畫框、裁切成 WebP 到 `mirror/assets/layers/`，量人台肩胸腰臀膝踝寫入 `mirror/mannequins.json`；之後跑 `node mirror/measure-faces.cjs`（人台頭部錨點，索引 8＋線別×3＋體型）再 `npm run pack`。
- App：`mirror/figure-controls.js` 依穿搭組圖層（人台→鞋→下身→上衣→敞開外套；每件的裁切遮罩在畫該件之前套用，擦掉目前已畫的人台與下身，內搭依外套每列寬度裁切）；`BodyFit.mannequinFor` 依身高體重身形選最近且圖層齊全的人台，剩餘差異用原本的逐列變形；換頭沿用整顆頭替換。缺圖層的單品（自訂單品、尚未產完的）自動退回原插畫或平鋪。首頁、收藏與自由配衣「穿上」切換都用這套。
- 型號與尺寸：單品詳情「型號與尺寸」可填型號、尺碼、尺寸表（上衣：身長、身寬、肩寬、袖長；下身：腰圍、臀圍、股下、褲口寬），依身形（未設定則估算）給合身判斷。存在 `items[i].spec`，備份驗證。型號只預填官網頁面可確認的鞋款（AF1 CW2288-111／DD8959-100、Samba B75806、Chuck 70 162058C、574 ML574EVG），其餘留白由使用者填，不自行編造。
- 測試：`npm run test:layers`（人台清單、體型選擇與退回、分層計畫與敞開裁切、重體型變寬、自由配衣穿上、尺寸表與備份驗證、320px）。
- 產圖流程：`node run-all.mjs jobs-a.json jobs-b.json …` 依序跑多個清單，遇到額度上限會讀記錄裡的重置時間自動等待再續跑；非額度錯誤同一清單失敗 3 次就跳過。之後 `sheet.mjs unpack <體型>` → `split2.mjs <體型>` → `mix-sheet.mjs <體型> <輸出.png> "m:上衣,下身,shoe鞋[,外套o]" …` 檢查（mix-sheet 用原始內衣人台，最後以 App 內預覽為準）→ export → measure-faces → pack。
- 進度：偏瘦、標準、豐滿三體型 × 88 件全部完成並接入（545 個圖層含裁切遮罩，App 9.2 MB）。豐滿體型的內衣人台曾被畫瘦，已重產（舊圖留在 `under-*-full-v1.png`）。
- 已知小瑕疵：2026-12-15 第一輪修掉先前列的項目。第二輪（同日）在 split2.mjs 加了：鞋子像素只從褲口下緣逐欄往上剝（深色寬褲配白鞋不再有白洞）；束口褲褶子陰影從褲管往下長（同色相、120 列內）；短褲／短裙的衣料主色改從人台短褲區取樣（先前會取到腿的膚色）；褲口下腿上的原圖陰影與原圖腿色從露出的腿往上蔓延移除（legCleanup，在算裁切遮罩之前）；細刺（≤3px 寬或 ≤2px 高、不像衣料）；脫離衣服的碎塊（兩腿間 ≤200px、其他 ≤60px，或大多是膚色的任何大小）；褲管被拉寬時帶進的白縫（≤4px）用兩側補平；膚色系衣服被挖掉的區塊若原圖是衣料色就從原圖補回；hemFrom 只裁真正在褲口外的像素。剩下：偏瘦 27 束口褲褲口下有原圖灰鞋的鞋口殘片（像灰襪）；個別喇叭褲口內側小缺角；兩腿間原圖本來就有的細縫。28 在三體型的 report 仍標 ok:false（屬預期）。重跑單件：`node split2.mjs <體型> <檔名片段>`。
- 測試調整：test-mirror、test-body-ui 的人物圖改成也接受 canvas（等 `dataset.painted`）；test-face-ui 在換頭前先截圖，頭部範圍門檻因人台頭位置較低放寬到 .27，逐列至少 3 點差異才算（忽略重取樣雜點）。

## 朋友自建人物與衣櫃（2026-12-15）

使用者決定：朋友 clone 後用自己的 AI（ChatGPT／Codex）照 [AGENTS.md](AGENTS.md) 走流程，不另外接 API。畫圖用他 AI 的內建生圖（本專案的 88 件也是用 Codex 內建生圖產的），電腦上的整理由 `tools/me.mjs` 處理。

- 流程：`status` → `profile`（男女線、身高、體重、身形，選填各圍度、腿內長、臂長）→ `photo`（轉正、去 EXIF、存 me/photo.jpg）→ `prompt base`（從最接近的範本體型人台用編輯模式改畫成本人，保留灰背心短褲與姿勢）→ `check base`（尺寸、背景、頭頂腳底高度、置中、手臂離身）→ 使用者確認（me/base-approved）→ `add`（衣服照、類別、名稱、品牌、型號、尺寸；產生衣櫃縮圖）→ `prompt item <n>`（上衣單獨畫；下身和鞋同一張，需先有一雙鞋）→ `split`（split2.mjs me ＋ tools/check-layers.mjs）→ `build`（export.mjs me ＋ 打包）。
- 個人資料都在 `me/`（.gitignore 只留 README）：profile.json、photo.jpg、raw/base-<g>.png、raw/dressed/、closet.json、closet/、layers/、assets/（items 縮圖、layers/me）、mannequins.json。
- 接線：split2 類型 me 讀寫 me/；export.mjs me 寫 me/assets 與 me/mannequins.json；build-mirror 併入 types.me（`BodyFit.useOwnFigure`）並在 mirror/assets 找不到時改找 me/assets；wardrobe-data 把 me/closet.json 接在內建 88 件後（索引 88 起）；mannequinFor 有 me 且整套都有圖層時優先用 me（索引 14/15、不變形）；face-controls 對 me 不換頭；app.tpl `withNewSeed` 在內建單品變多時把舊資料的自訂單品與穿搭引用往後挪（讀取與還原備份都套用）。
- 品檢（tools/check-layers.mjs）：圖層太小；下身膝下的破洞（>100 個被包住的透明像素）與脫離碎塊。用現有 264 個圖層校準只標出 3 個（含真瑕疵 27 偏瘦）。
- 已驗證：用範本人台與既有成品模擬一位朋友跑完整流程（3 件），App 內 figurePlan 選到 type me、衣櫃縮圖正常；資料升級（88＋1 自訂 → 91＋1，穿搭與日誌引用改到 91）。模擬資料已刪除，五組測試通過。
- 尚未：真的用 GPT 生一位朋友（相似度、姿勢是否維持要實測）；外套敞開版；朋友的淺色鞋不會進 paleShoe 特例；首頁八套插畫仍是範本人物；身形滑桿對專屬人台不作用；朋友只有一種體型時另一系列沿用範本。

## 下一步建議

0. 朋友自建流程：用一位真人照片照 AGENTS.md 實際讓 GPT／Codex 生人台和 2–3 件衣服，看相似度、姿勢是否維持、拆層品檢是否夠用；依結果調整 tools/me.mjs 的提示詞。之後補外套敞開版與首頁用他自己的穿搭。
1. 手機真機（HTTPS）實測整顆頭：辨識模型載入時間、記憶體、雙指操作。
2. 多收幾類照片測試（自拍、雜亂背景、眼鏡、短髮／長髮／綁髮），視結果調整頭髮連通和脖子淡出參數。
3. 若照片頭與插畫質感落差仍明顯，可試輕度平滑或描邊，讓照片更接近插畫筆觸。

## 可直接貼給 Claude Code

> 接手 F:/game/wardrobe-diary-template 的朋友版穿搭日記，先讀 HANDOFF.md。木衣櫃、2D 全身插畫、身形調整、照片頭像（整顆頭替換），分層換裝（男女各三體型 × 88 件、型號與尺寸表），以及朋友用自己的 AI 照 AGENTS.md 建立專屬人台與衣櫃的流程（tools/me.mjs）都已完成。下一步是用真人照片實測朋友流程。私人版 F:/game/wardrobe-diary 保持原樣。改完跑 npm run pack、npm run test:fit、npm run test:mirror、npm run test:layers 和 npm run test:face。
