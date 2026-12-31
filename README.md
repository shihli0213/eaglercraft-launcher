# Eaglercraft 原版風格離線 HTML 啟動器

收錄 `https://eaglercraft.com/zh/play` 的 **全部 36 個 Java 單檔離線 HTML 版本**（已移除基岩版 Bedrock，免後端、免 Python、免安裝任何軟體）。

---

## 直接雙擊就能玩（Windows / macOS / 網站託管皆可）

所有版本皆已內嵌全部資源為**獨立單檔 HTML**，最大單檔 **74.42 MB**（低於 GitHub 100 MB 單檔限制），可直接雙擊開啟，也可以直接放上靜態網站（如 GitHub Pages、Cloudflare Pages、Netlify）遊玩：

- **現代版（9）**：`26.4`、`26.3`、`26.2`、`1.12.2`、`1.12.2-wasm`、`1.12.2-fast`、`1.8.8`、`1.8.8-wasm`、`1.8.8-fast`
- **經典版（6）**：`1.5.2`、`1.5.2-web`、`b1.7.3`、`b1.3`、`a1.2.6`、`indev`
- **1.6.4 模組包（21）**：`ultimate`、`magic`、`tech`、`skyfactory`、`explore`、`lite`、`vanilla` × `js` / `wasm` / `wasm-legacy`（已預先下載共用 `assets-1.epk` 至 `versions/modpack-1.6.4/assets/`，共 7 檔 150.9 MB；網頁端直接讀取本地檔不依賴外部 CDN，`file://` 雙擊則自動使用官方備援 CDN）

---

## 模組與資源包下載庫
適用支援資源包／模組的版本（`26.4`、`26.3`、`26.2`、`1.12.2` 系列、`1.8.8` 系列、`1.6.4` 模組包、`1.5.2`）：
- **官方模組庫（Mods）**：https://eaglercraft.com/zh/mods
- **官方資源包／材質包庫（Resource Packs）**：https://eaglercraft.com/zh/resourcepacks
- **官方世界存檔庫（Worlds）**：https://eaglercraft.com/zh/worlds
- **官方模組文件與開發指南**：https://eaglercraft.com/zh/docs/modding
- **EaglerForge 官方網站（1.8.8 / 1.12.2 模組載入器）**：https://eaglerforge.github.io/
- **EaglerForge GitHub 組織（模組與工具）**：https://github.com/eaglerforge
- **EaglerForgeInjector（HTML 模組注入器）**：https://github.com/eaglerforge/EaglerForgeInjector
- **1.6.4 模組包來源（Archive.org）**：https://archive.org/download/eagler-modpack-1.6.4-first-snapshot
- **EaglerXServer 多人伺服器外掛**：https://github.com/lax1dude/eaglerxserver/releases

---

## 資料夾結構
- `index.html` — GitHub Pages 入口頁（自動導向 `launcher.html`）
- `.nojekyll` — 停用 Jekyll 處理，確保 GitHub Pages 原樣輸出靜態檔
- `launcher.html` — 原版 Minecraft 啟動器風格介面（支援搜尋、篩選、收藏、內嵌遊玩／新分頁、RWD 窄螢幕排版）
- `versions-catalog.json` — 全部 36 個 HTML 版本索引（POSIX `/` 路徑）
- `versions/` — 全部 36 個單檔離線 HTML 版本
