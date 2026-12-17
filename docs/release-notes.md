**Firefox 簽署狀態：已送 Mozilla，等待審查。簽署 XPI 尚未提供下載或進入自動更新清單；請繼續使用既有正式版。**

v1.18.1 加入 Firefox 正式簽署版的原生自動更新。首次由 v1.17.2 或更早版本升級時，先安裝一次本版本 XPI；之後可自動接收 GitHub 上的新簽署正式版。

- [下載 Firefox 正式 XPI](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/wupage-codex-1.18.1-firefox-signed.xpi) · [安裝說明](https://github.com/kiwimana/wupage-codex-translator/blob/codex-firefox/docs/firefox-signed-release.md)。簽署檔在 Mozilla 完成簽署後附加至本頁；只有 ZIP 時尚未完成正式發布。
- 在 about:addons → WuPage → 詳細資訊將「允許自動更新」設為「開啟」。Firefox 定期檢查，並非 GitHub 發布後即時更新；可手動「檢查更新」。新增權限時仍可能需要確認。
- 固定的 HTTPS 更新清單只提供 Mozilla 簽署 XPI。Firefox 檢查 SHA-256 與簽章；未簽署 ZIP 不會推送。一般升級保留原有語言、翻譯服務、模型與字幕偏好。
- 更新不需要本機橋接或 AI 登入，不包含使用者 API、私人設定、登入檔或機器路徑。工作流只用當次 GITHUB_TOKEN 更新清單，不保存 Mozilla 或 AI 憑證。
- 原有 Chrome 開發版橋接更新方式保留；Firefox 與 Chrome ZIP、Windows 橋接及來源 ZIP 繼續提供。

[更新清單與維護方式](https://github.com/kiwimana/wupage-codex-translator/blob/codex-firefox/docs/firefox-updates.md) · [正式包核對報告](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/FIREFOX-SIGNED-CHECK.json) · [SHA-256](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.18.1/FIREFOX-SIGNED-SHA256SUMS.txt)

更新後請重新整理原本開著的影片網頁，讓該頁使用新版內容腳本。
