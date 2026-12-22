# 體型 × 尺寸九宮格（原型，已接進 App）

2026-12-22 起，這裡的規則以 JavaScript 搬進 App（`mirror/fit-engine.mjs`），瀏覽器會依使用者的身高體重和尺碼即時畫。這個資料夾留著做兩件事：產生 App 要用的圖片與數據，以及核對兩邊算出來一不一樣。

- 重新產生 App 的資料：`python export_app.py`（約 80 秒），寫出 `mirror/fit-data.json` 和 `mirror/assets/fit/`。
- 連同核對用的結果一起產生：`python export_app.py check <暫存資料夾>`，會更新 `app-check.json`，`npm run test:sizes` 拿它比對 JavaScript 版。
- 改了 `grid.py`、`tops.py`、`pants.py`、`skirt.py` 的規則，`fit-engine.mjs` 要跟著改，否則 `test:sizes` 會失敗。

同一位 178 cm 男生，55／72／95 公斤，穿同一件寬版短 T 的 M／L／XL。

- `body.py`：用 [Anny](https://github.com/naver/anny)（程式 Apache-2.0、素材 CC0）產生三種體重的身體，量寬度、深度、圍度，寫到 `body.json`。需要 `pip install anny==0.6.2`，第一次會建約 1.2 GB 快取（可用 `ANNY_CACHE_DIR` 指定位置）。不要用它的 `smplx` 拓樸，那個限非商用。
- `grid.py`：讀 `body.json`，把範本原有的人台和 0 號白 T 變形後拼成九宮格，最後印出檢查結果。55／72 公斤用標準體型（regular）當底，95 公斤用胖體型（full）當底：它畫的軀幹寬度和 Anny 95 公斤差 −3% 到 +6%。

執行：`python body.py body.json 178 55=66.5/88.0/82.2 72=79.1/95.8/93.3 95=96.1/106.3/108.3`（`=腰圍/臀圍/胸圍`），再 `python grid.py body.json fit-grid.png`。

男生的圍度來自真人：lativ 試穿頁 17 位男生的身高、體重、胸圍、腰圍、臀圍，換算到 178 cm 後做線性迴歸（腰 = 25.93 + 0.7382 × 體重、臀 = 62.93 + 0.4562 × 體重、胸 = 46.21 + 0.6537 × 體重）。App 用的 `bodies-m.json` 是同一條線上的 52–104 公斤九個點，`bodies-f.json` 是 44–72 公斤七個點。中間的體重用內插。

尺寸來源：CACO M1HH001 官網尺寸表（肩寬、胸寬、袖長、衣長）。

近似值，不是量出來的：95 公斤的臉、下巴和脖子變圓多少（Anny 的頭部不隨體重變，沒有數據可照）、緊身拉扯紋的位置（強弱跟著肚子的鬆份，7 cm 以下開始出現）、袖口圍 44 cm（尺寸表沒有）、多餘布料只有一部分往外撐（超過 15 cm 的部分算 55%）、皺褶深淺跟著鬆緊調、「緊／合身／寬鬆／很寬」的分界（5／13／24 cm）。衣服很鬆時，側邊從胸口直接垂到下襬，不跟著腰線凹進去；直多少是看圖調的。

## 襯衫、外套、褲子

身體和規則都沿用 `grid.py`，跑完一樣會印出檢查結果。

- `tops.py`：長袖上衣。`python tops.py body.json fit-grid-shirt.png shirt`、`python tops.py body.json fit-grid-jacket.png jacket`。外套敞開穿，裡面是 M 號白 T，胸圍的鬆份已扣掉白 T 的厚度。
- `pants.py`：直筒褲。`python pants.py body.json fit-grid-pants.png`。穿不下的格子只畫人，不畫褲子。

| 圖 | 用的圖層 | 尺寸表（相近款，不是圖上那一件） |
|---|---|---|
| `fit-grid-shirt.png` | 10 天藍牛津襯衫 | [NET 釘釦領燈芯絨襯衫 46309](https://www.net-fashion.net/product/739248) |
| `fit-grid-jacket.png` | 8o 砂色工作外套（敞開） | [NET 素色燈芯絨翻領外套 45167](https://www.net-fashion.net/product/770099) |
| `fit-grid-pants.png` | 22 砂岩色直筒褲 | [CACO 彈性直筒休閒褲 H1NA046](https://www.caco.com.tw/product/H1NA046/11) |

每加一件要做的事：找一張官方尺寸表；在 regular 和 full 兩張圖上各標袖子與衣身的分界（每側 5–7 點）、下襬、袖口、領子、釦子的位置。其餘邊緣由程式從圖層讀。

近似值，不是量出來的：
- 袖子比手臂長時，袖口停在手腕下 0.6–2.2 cm，多的布當作堆在手臂上，所以三個尺寸的袖口位置看起來差不多。
- 外套門襟敞開的寬度（72 公斤 M 約 9 cm，體重越重越開、尺寸越大越合）。
- 褲子臀圍少 3 cm 以內算擠得進去（布料有 3% 彈性纖維），超過就標「穿不下」。
- 圖上的褲子是釦子腰，尺寸表是鬆緊腰。腰太鬆時只畫成褲頭離開身體，沒有畫往下滑。
- 標籤分界照真人的選擇調過。襯衫看胸圍多幾公分：小於 5 緊、13 貼身、28.5 合身、38 寬鬆，再多是很寬。褲子看臀圍：小於 2 緊、12 以內合身、18 以內寬鬆；腰撐開超過 10 cm 也算緊。
- 大腿比褲管布料粗時，相鄰尺碼的褲管會畫成一樣寬。

## 女生：襯衫、長裙

160 cm，48／57／66 公斤，S／M／L／XL 四個尺寸。關節位置和人台依 `body-f.json` 的性別自動切換（`grid.py` 的 `PLACE`），男生四張圖的輸出不變。

執行：
- `python body.py body-f.json 160 48=61.9/90.5 57=73.8/95.2 66=85.7/99.9 female`
- `python tops.py body-f.json fit-grid-f-shirt.png shirt-f`
- `python skirt.py body-f.json fit-grid-f-skirt.png`

| 圖 | 用的圖層 | 尺寸表（相近款，不是圖上那一件） |
|---|---|---|
| `fit-grid-f-shirt.png` | 52 灰藍牛津寬襯衫 | [NET 襯衫領長袖襯衫 732122](https://www.net-fashion.net/product/732122) |
| `fit-grid-f-skirt.png` | 73 沙色工裝中長裙 | [lativ 機能彈性工裝長裙 69529](https://www.lativ.com.tw/product/695290440) |

身體的腰圍和臀圍來自真人：lativ 那一頁有 14 位試穿者的身高、體重、腰圍、臀圍和適合尺碼。用這 14 筆做線性迴歸，算出 160 cm 三種體重的腰臀圍（誤差：腰 ±3.4 cm、臀 ±1.3 cm），再讓 Anny 解出符合的身體。`=61.9/90.5` 就是腰圍／臀圍。不校正的話，Anny 的女生腰圍在 50 kg 粗約 4 cm、60 kg 差不多、66 kg 細約 3 cm。胸圍沒有真人資料可校正。

尺碼建議用同一批人檢查：挑「臀圍不緊、腰撐開不超過 13 cm」的最小尺碼，14 人中 12 人和本人的選擇相同，另外 2 人差一號。13 cm 是看著這 14 筆定的，所以這不是獨立驗證，換一件衣服要再對一次。

近似值，不是量出來的：
- 兩張人台的腰都畫得比同體重真人細（約兩成）。圖照原畫保留，標籤的數字用真人圍度算。
- 襯衫離身體多遠以原圖為準（regular 當 M、full 當 L），其他尺寸加減差額。
- 裙襬寬尺寸表沒有，照兩張原圖的比例：可見寬約是臀寬的 0.95 倍。
- 裙腰太大時往下滑到身體卡住的位置，最多畫到 8 cm。
- 腰撐開超過 20 cm，或臀圍少 3 cm 以上，算穿不下，只畫人。
- 女生的臉不隨體重改變。

還沒試過：短褲、連帽、氣球褲、束口褲、百褶裙、洋裝、女生外套。

