# 新竹樂樂棒 Chill

這是一個基於 Vite + React 開發，並整合 Electron 可打包為獨立型桌面應用程式 (.exe) 的棒球計分系統與排程工具。

## GitHub Repository
此專案託管於：https://github.com/yangfourone/baseball_chill.git

---

## 環境需求
- Node.js (建議使用 LTS 版本)

## 啟動與開發 (Development)

1. 安裝依賴套件:
   ```bash
   npm install
   ```

2. 純網頁模式啟動 (Vite Dev Server):
   如果您只想單純修改和預覽網頁介面，可以執行：
   ```bash
   npm run dev
   ```

3. 桌面應用程式模式啟動 (Electron):
   若要開啟實際的桌面應用程式開發模式：
   ```bash
   npm run electron:dev
   ```

---

## 打包為獨立執行檔 (Build Windows .exe)

當您完成開發，並準備將專案發布為可在 Windows 電腦上安裝的檔案時，請執行：

```bash
npm run electron:build
```

- ※ 執行上述指令後會自動生成 `dist` (網頁靜態檔) 以及 `dist_electron` (包裝好的安裝執行檔)。
- 您可至 `/dist_electron` 尋找打包好的 `.exe` 檔並完成安裝。

---

## 關於軟體圖示 (App Icon)

如欲更換打包後應用程式的「棒球圖示」：
1. 本專案已經將 Electron Windows 打包配置中的 `icon` 路徑設定為 `build/icon.png`。
2. 請自行準備一張建議尺寸為 256x256 的圖片檔案。
3. 將該圖片放入專案根目錄中的 `build/` 資料夾下，並將檔名命名為 `icon.png`。
4. 重新執行 `npm run electron:build` 即可將新的 App Icon 一併封裝。
