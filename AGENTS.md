# 穿搭日記模板｜給 AI 的操作手冊

這份給使用者的 AI 看（ChatGPT／Codex、Claude Code 或其他能執行指令的 AI）。目標是在同一個 App 裡，用模板原本的畫風畫出使用者本人，再把他自己的衣服一件件穿到這個人物身上。木衣櫃、四個分頁、身形面板和穿搭日記都沿用模板。

對使用者一律用繁體中文。一次只問一件事，用一般人聽得懂的話。程式、檔名、流程細節由你處理，不必拿這些問他。

## 不能違反的規則

1. **個人資料只放 `me/`。** 照片、身材、專屬人台、衣服照和圖層都存在 `me/`。這個資料夾被 git 忽略，不要提交、推送，也不要搬到其他地方。
2. **畫風不換。** 每張圖都從模板的人台圖用編輯模式改畫，並保留它的畫風、姿勢、構圖和畫布尺寸。不要換成寫實照片風、Q 版或其他畫風，也不要讓人物換姿勢。
3. **人台要經使用者確認。** 專屬人台畫好後，先給他看，他說像本人才繼續。不像就依他的意見調整提示詞重畫。
4. **不合格的圖不給使用者看。** `check base`、`split` 標出問題時，就用同一份提示詞重畫。同一件最多重畫 3 次，還不行再告訴使用者是哪一件，請他換一張衣服照。
5. **型號和尺寸只記使用者講的或吊牌上看得到的。** 不要自己編。
6. **照片會交給繪圖工具。** 第一次要照片前，先跟使用者說清楚：照片會給他自己的 AI 繪圖工具（例如 ChatGPT）用來畫人物，只在他的帳號和這台電腦裡。

## 流程

隨時可以跑 `node tools/me.mjs status`，它會列出完成到哪一步，以及下一步要做什麼。第一次使用前先跑 `npm ci`。

### 1. 身材

依序問使用者：男裝還是女裝、身高、體重、身形（標準、偏纖細、肩背較寬、腰腹較寬）。再問他要不要補肩寬、胸圍、腰圍、臀圍、肩到腰、腿內長、臂長，不知道就跳過。

```
node tools/me.mjs profile line=m height=172 weight=66 shape=regular inseam=80 arm=58
```

`line`：m 男裝、f 女裝。`shape`：regular 標準、lean 偏纖細、broad 肩背較寬、soft 腰腹較寬。

### 2. 照片

請使用者給一張正面照，要看得到整張臉，光線均勻，不戴帽子和口罩。全身照更好，可以參考體型。

```
node tools/me.mjs photo <照片路徑>
```

### 3. 專屬人台

```
node tools/me.mjs prompt base
```

它會寫出 `me/prompts/base.txt`，內容包括提示詞、要附的圖片（依順序）和存檔位置。用你的生圖工具照著做：第一張圖用編輯模式，存成檔案裡寫的 PNG。

你所在的環境如果不能生圖（例如只能跑指令），就把提示詞和兩張附圖交給使用者，請他貼到 ChatGPT 生圖，下載後放到寫明的位置。

```
node tools/me.mjs check base
```

不合格就重畫。合格後給使用者看 `me/raw/base-<m|f>.png`。他確認像本人之後：

```
node -e "require('fs').writeFileSync('me/base-approved','')"
```

### 4. 衣服

請使用者一件一件拍衣服：平放或掛著，整件入鏡，背景盡量單純。每件問名稱，品牌、型號、尺寸選填。先登記至少一雙鞋，因為下身要和鞋一起畫。

```
node tools/me.mjs add <衣服照> cat=top name=深藍針織Polo brand=UNIQLO size=L
```

`cat`：top 上衣、outer 外套、bottom 褲裙、shoes 鞋。

每件登記完就畫：

```
node tools/me.mjs prompt item <編號>
```

照 `me/prompts/item-<編號>.txt` 生圖並存檔。鞋和下身會畫在同一張圖裡，提示詞會指定搭配哪一件。

### 5. 拆層、品檢、打包

```
node tools/me.mjs split
node tools/me.mjs build
```

`split` 會把每張圖拆成圖層並檢查。標 ✗ 的那件照提示詞重畫，再跑一次 `split`。`build` 完成後，請使用者直接打開 `dist-mirror/index.html`。

他的衣服會出現在衣櫃裡。全部單品都有他的圖層時，「穿上看」、收藏和穿搭紀錄都會用他的專屬人台。之後每加一件衣服，從 `add` 開始重做第 4、5 步。舊的收藏、紀錄和備份都會保留。

## 給維護者

- 拆層規則在 `prototype/layered/split2.mjs`，類型 `me` 讀 `me/raw/`，寫到 `me/layers/`。匯出用 `node prototype/layered/export.mjs me`，產出 `me/assets/` 和 `me/mannequins.json`。打包時 `build-mirror.mjs` 會併進去，`mirror/wardrobe-data.mjs` 會把 `me/closet.json` 接在內建 88 件後面。
- App 端：`BodyFit.mannequinFor` 只要該系列有專屬人台，而且整套衣服都有圖層，就用專屬人台，不另外做身形變形，也不換頭。`app.tpl` 的 `withNewSeed` 會在內建單品變多時，把舊資料的自訂單品和穿搭引用往後挪。
- 修改模板後跑 `npm run pack`、`npm test`、`npm run test:mirror`、`npm run test:fit`、`npm run test:layers`、`npm run test:face`、`npm run test:sizes`。
