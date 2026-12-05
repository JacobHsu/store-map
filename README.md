# 店家地圖

在地圖上找到附近的好店，點一下就能看到地址並導航。

- 白天暖色調的 3D 地圖，標出台北 12 區的區界和區名
- 店家清單可以用店名、行政區或地址搜尋，也能找離你最近的店
- 「帶我去」一鍵打開 Google 地圖，有 Place ID 的店會直接開店家頁
- 可以切換平面或立體地圖，也能顯示「我的位置」（位置只在你的裝置上計算，不會送出）

## 技術架構

- [Next.js](https://nextjs.org/) 16、React 19、TypeScript
- [MapLibre GL JS](https://maplibre.org/) 地圖引擎
- [OpenFreeMap](https://openfreemap.org/) 底圖，免費而且不用 API 金鑰
- 地圖互動用原生 JavaScript 寫（`public/sites/storemap/js/`）
- 資料是靜態 JSON，不需要後端也不需要資料庫

## 開發

需要 Node.js 24 以上和 [pnpm](https://pnpm.io/)（版本見 `package.json` 的 `packageManager`）。

```bash
pnpm install
pnpm dev           # http://localhost:3000
pnpm check         # lint + 型別檢查 + 正式建置
pnpm build && pnpm start   # 預覽正式版
```

也可以用 Docker：

```bash
docker compose up app       # 正式版，port 3000
docker compose up dev       # 開發模式
```

## 部署

線上版：https://jacobhsu.github.io/store-map/

- **GitHub Pages（目前使用）**：push 到 `main` 後，`.github/workflows/pages.yml` 會自動建置並發佈。建置時設定 `GITHUB_PAGES=true`，Next.js 會輸出純靜態檔到 `out/`，網址前綴是 `/store-map`。第一次使用前，請到 repo 的 **Settings → Pages → Source** 選 **GitHub Actions**。
- **Docker**：沒有設定 `GITHUB_PAGES` 時是 `output: "standalone"`，用附的 `Dockerfile` 就能部署到任何支援容器的平台。

想在本機預覽 GitHub Pages 版本：`GITHUB_PAGES=true pnpm build`，再用任何靜態伺服器從 `/store-map/` 路徑提供 `out/` 資料夾。整個網站不需要任何 API 金鑰。

## 檔案位置

```
src/app/                         # 頁面、metadata、網站圖示
src/components/sites/storemap/   # 載入器、頁面 markup、樣式
public/sites/storemap/js/        # 主程式（地圖、清單、搜尋）
public/sites/storemap/fx/        # 視覺層：地圖配色、3D 建築、特效
public/sites/storemap/vendor/    # MapLibre 函式庫
public/sites/storemap/data/      # 店家、行政區的 JSON 資料
```

### 更新店家資料

編輯 `public/sites/storemap/data/venues.json`。每間店的欄位如下：

| 欄位 | 說明 |
|---|---|
| `id` | 唯一編號，例如 `s-001` |
| `name` | 店名 |
| `area` | 行政區 |
| `address` | 地址 |
| `lat`, `lng` | 座標 |
| `gmapPlaceId` | Google 地圖的 Place ID（選填） |
| `note` | 備註（選填） |

## 設計參考與聲明

本專案的介面與互動參考 [storemap.puma.taipei](https://storemap.puma.taipei/) 仿作，用於學習與展示：

- 這是**非官方**作品，跟該網站及相關單位沒有任何關聯
- 選舉相關功能和品牌素材都沒有收錄
- 配色、圖示與網站名稱都是重新設計的

店家名稱和地址都是公開資訊，並逐家在 Google 地圖上確認過。如果資料有誤或需要移除，請開 issue 告訴我們。

底圖資料 © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors，圖磚由 OpenFreeMap 提供。
