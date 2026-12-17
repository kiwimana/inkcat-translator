# Firefox v1.18.1 正式簽署版

[下載正式 XPI](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/wupage-codex-1.18.1-firefox-signed.xpi) · [版本頁](https://github.com/kiwimana/wupage-codex-translator/releases/tag/v1.18.1) · [公開檢查報告](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/FIREFOX-SIGNED-CHECK.json) · [SHA-256 檢查碼](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/FIREFOX-SIGNED-SHA256SUMS.txt)

**狀態：v1.18.1 已送 Mozilla，目前等待審查／簽署。** 下列新版安裝步驟於簽署檔就緒後適用；上方新版 XPI 與簽署檢查報告連結暫不可下載。現有使用者可繼續使用 [v1.17.2 正式簽署版](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/wupage-codex-1.17.2-firefox-signed.xpi)。

正式 XPI 透過 GitHub 自行分發；正式安裝後，正常關閉及重新啟動 Firefox 仍會保留，不需要每次重新載入。此 fork 的來源與授權見 [UPSTREAM.md](../UPSTREAM.md)。

## Firefox 使用畫面

**網頁翻譯。** 點開工具列上的 WuPage，選擇目標語言及翻譯服務，再按「翻譯全文」。介面可切換明亮或深色模式。

![Firefox 的墨貓翻譯小視窗，左側明亮模式、右側深色模式](firefox-popup-preview.png)

**雙語字幕。** 點播放器上的 AI 字幕按鈕開啟選單，選「僅本次開啟字幕翻譯」即可開始。開啟「顯示原文」時，原字幕與譯文會上下排列。

![Firefox 示範播放器上的雙語字幕，上方英文原文，下方繁體中文譯文](firefox-subtitle-preview.png)

畫面擷取自 Firefox 的開發版本，影片使用示範素材。「墨貓翻譯」名稱與新版黑貓圖示取自目前的開發版。

## 安裝

1. 使用 Firefox 154 或更新版本，下載 `wupage-codex-1.18.1-firefox-signed.xpi`。
2. 開啟 `about:addons`，按齒輪「所有附加元件的工具」，選「從檔案安裝附加元件」。
3. 選取 XPI 並確認安裝。完成後可在附加元件管理員看到擴充套件。已發布的舊版顯示「WuPage ChatGPT 翻譯」，新版顯示「墨貓翻譯」。
4. 選擇翻譯服務及目標語言，再重新整理要翻譯的網頁。選 Microsoft、Google 等服務可直接使用；Codex、Gemini CLI、Claude Code 帳號模式另需安裝自己的工具及 [Windows 本機橋接](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/wupage-codex-1.18.1-windows-bridge.zip)，詳見 [README](../README.md#firefox-安裝windows)。

若先前以 `about:debugging` 載入相同識別碼的暫存版，先正常重啟 Firefox 結束暫存載入，再安裝正式 XPI。避免先移除擴充或清除資料，以保留原有設定。不同識別碼的私人改版需要另外搬移設定與重新註冊橋接，設定不會自動跨識別碼共用。

Firefox ZIP 與原始碼建置輸出仍供開發測試。以「載入暫用附加元件」載入 ZIP 或 `manifest.json`，仍是會在重啟後失效的暫存安裝。

## 簽署與更新方式

| 項目 | 資訊 |
| --- | --- |
| 版本 | 1.18.1 |
| Firefox 識別碼 | `codex-translator@wupage.local` |
| 原生主機名稱 | `org.wupage.codex_bridge` |
| 分發方式 | Mozilla 簽署，GitHub 自行分發（unlisted） |
| 原始碼 | [v1.18.1 原始碼](https://github.com/kiwimana/wupage-codex-translator/tree/v1.18.1) |
| XPI 大小與 SHA-256 | 以上方公開檢查報告與檢查碼檔為準 |

此 XPI 未公開上架 Firefox 附加元件商店，透過固定的 GitHub HTTPS 更新清單自行分發。v1.18.1 起，在 `about:addons` → 墨貓翻譯 → 詳細資訊將「允許自動更新」設為「開啟」，之後 Firefox 會定期下載已簽署正式版，核對 SHA-256 與 Mozilla 簽章並保留設定。一般約每日檢查，不是即時推送；新增權限可能需要確認。

v1.17.2 與更早版本沒有更新網址，需要先安裝一次 v1.18.1 簽署 XPI。已有相同識別碼的正式版可直接覆蓋升級，不要先移除；正常升級不需要重啟。詳見 [自動更新維護說明](firefox-updates.md)。

Mozilla 簽署機制的官方說明：[Signing and distribution overview](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)。

## 隱私與警告檢查

公開安裝包不包含使用者的 API 金鑰、登入檔、Cookie、設定備份、瀏覽器設定檔或 Windows 使用者路徑。本機橋接由安裝者自行註冊，只連接自己的工具。程式中的服務網址、API 欄位定義及公開署名會保留；這些不包含安裝者的實際憑證。完整資料流程見 [PRIVACY.md](../PRIVACY.md)。

v1.18.1 的 Mozilla 自動驗證為 0 個錯誤、56 條警告：45 條 HTML 指派／插入、3 條本機動態 import、5 條 eval／Function 相容程式碼、2 條 OCR 沙箱 CSP，以及 1 條有替代路徑的 Chrome shadow-root API。這些類型與前版相同；新加入的設定指引使用固定模板，版本資訊用 textContent 寫入。GitHub 的 1,667 項程式測試及更新清單的 15 項 Python 測試通過。正式 XPI 的雜湊、簽章及背景升級實測，須等 Mozilla 簽署檔就緒後完成，尚未宣稱通過。

發布前核對已簽署 XPI 與本版本公開 Firefox ZIP：執行及資源檔須逐位元組一致，manifest 僅允許 Mozilla 重新序列化；額外檔案僅允許 Mozilla 的 5 個 META-INF 簽署檔。更新清單發布器拒絕識別碼、來源、版本或內容不符的套件，以及版本倒退或同版本更換檔案。Firefox 最終負責驗證簽章的有效性。測試不呼叫真實 AI 翻譯服務。

正式 XPI 的檢查報告與檢查碼獨立放在 `FIREFOX-SIGNED-CHECK.json`、`FIREFOX-SIGNED-SHA256SUMS.txt`；原有 ZIP 仍使用原本的 `PUBLICATION-CHECK.json` 與 `SHA256SUMS.txt`。
