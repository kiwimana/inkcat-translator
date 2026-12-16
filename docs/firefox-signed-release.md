# Firefox v1.17.2 正式簽署版

[下載正式 XPI](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/wupage-codex-1.17.2-firefox-signed.xpi) · [版本頁](https://github.com/kiwimana/wupage-codex-translator/releases/tag/v1.17.2) · [公開檢查報告](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/FIREFOX-SIGNED-CHECK.json) · [SHA-256 檢查碼](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/FIREFOX-SIGNED-SHA256SUMS.txt)

此版本已取得 Mozilla 簽署，透過 GitHub 自行分發。正式安裝後，正常關閉及重新啟動 Firefox 仍會保留，不需要每次重新載入。此 fork 的來源與授權見 [UPSTREAM.md](../UPSTREAM.md)。

## 安裝

1. 使用 Firefox 154 或更新版本，下載 `wupage-codex-1.17.2-firefox-signed.xpi`。
2. 開啟 `about:addons`，按齒輪「所有附加元件的工具」，選「從檔案安裝附加元件」。
3. 選取 XPI 並確認安裝。完成後可在附加元件管理員看到 WuPage。
4. 選擇翻譯服務及目標語言，再重新整理要翻譯的網頁。選 Microsoft、Google 等服務可直接使用；Codex、Gemini CLI、Claude Code 帳號模式另需安裝自己的工具及 [Windows 本機橋接](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/wupage-codex-1.17.2-windows-bridge.zip)，詳見 [README](../README.md#firefox-安裝windows)。

若先前以 `about:debugging` 載入相同識別碼的暫存版，先正常重啟 Firefox 結束暫存載入，再安裝正式 XPI。避免先移除擴充或清除資料，以保留原有設定。不同識別碼的私人改版需要另外搬移設定與重新註冊橋接，設定不會自動跨識別碼共用。

Firefox ZIP 與原始碼建置輸出仍供開發測試。以「載入暫用附加元件」載入 ZIP 或 `manifest.json`，仍是會在重啟後失效的暫存安裝。

## 簽署與更新方式

| 項目 | 資訊 |
| --- | --- |
| 版本 | 1.17.2 |
| Firefox 識別碼 | `codex-translator@wupage.local` |
| 原生主機名稱 | `org.wupage.codex_bridge` |
| 分發方式 | Mozilla 簽署，GitHub 自行分發（unlisted） |
| 原始碼 | [v1.17.2 來源提交](https://github.com/kiwimana/wupage-codex-translator/tree/29a4759bf10185b5e8741a73103a0533be741236) |
| XPI 大小 | 6,463,646 bytes |
| SHA-256 | `19c09736e399aa549bba78b80841faee93446edc8cf478816f9a42bbdc127f6d` |

此 XPI 未公開上架 Firefox 附加元件商店，且目前未設定 `update_url`。擴充會依既有設定檢查 GitHub 新版本；升級時需手動下載相同識別碼的新簽署 XPI，再從 `about:addons` 安裝。正常重新啟動瀏覽器不需要重新安裝。

Mozilla 簽署機制的官方說明：[Signing and distribution overview](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/)。

## 隱私與警告檢查

公開安裝包不包含使用者的 API 金鑰、登入檔、Cookie、設定備份、瀏覽器設定檔或 Windows 使用者路徑。本機橋接由安裝者自行註冊，只連接自己的工具。程式中的服務網址、API 欄位定義及公開署名會保留；這些不包含安裝者的實際憑證。完整資料流程見 [PRIVACY.md](../PRIVACY.md)。

Mozilla 靜態檢查有 0 個錯誤、56 條警告，已追查來源並保留供審核：

| 類型 | 數量 | 檢查範圍 |
| --- | ---: | --- |
| HTML 指派及動態 import | 48 | 本機 UI 模板、跳脫後的設定文字、惰性字典解析與 3 個本機資源 import。字典 HTML 不會附加到實際頁面。 |
| eval／Function | 5 | Bergamot 的 Node 相容分支、隔離 OCR 沙箱的 OpenCV 包裝器，以及字型程式庫的舊版相容程式碼。 |
| 沙箱 CSP | 2 | 僅隔離 OCR 頁允許所需的字串執行；擴充一般頁面仍禁止。 |
| Firefox API 相容性 | 1 | Chrome 的 shadow root API 有可選檢查與 Firefox 替代方法；少數封閉元件可能無法讀取。 |

相關 97 項測試通過。Firefox 162 的隔離實測確認：OCR 沙箱不能讀取擴充 API、父頁或外部腳本；正式 XPI 的 Mozilla 簽章有效，永久安裝後再次重啟仍啟用，測試中的語言、服務、模型及字幕偏好保留。測試沒有呼叫真實 AI 服務。

57 個執行與資源檔和原 v1.17.2 公開 Firefox ZIP 位元組一致；`manifest.json` 經 Mozilla 重新序列化，語意不變。新增的 5 個 `META-INF` 檔案為 Mozilla 簽署資料。檢查結果代表本次核對的範圍，不能保證程式永遠沒有漏洞。

正式 XPI 的檢查報告與檢查碼獨立放在 `FIREFOX-SIGNED-CHECK.json`、`FIREFOX-SIGNED-SHA256SUMS.txt`；原有 ZIP 仍使用原本的 `PUBLICATION-CHECK.json` 與 `SHA256SUMS.txt`。
