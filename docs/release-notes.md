v1.17.2 提供 Firefox Mozilla 正式簽署包，並修正影片字幕未跟隨目前翻譯服務的問題。

## Firefox 正式簽署安裝包

- [下載 Mozilla 簽署 XPI](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/wupage-codex-1.17.2-firefox-signed.xpi)：從 `about:addons` → 齒輪 →「從檔案安裝附加元件」安裝，重新啟動 Firefox 後仍會保留。
- [安裝與版本資訊](https://github.com/kiwimana/wupage-codex-translator/blob/codex-firefox/docs/firefox-signed-release.md) · [公開簽署檢查報告](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/FIREFOX-SIGNED-CHECK.json) · [SHA-256](https://github.com/kiwimana/wupage-codex-translator/releases/download/v1.17.2/FIREFOX-SIGNED-SHA256SUMS.txt)。
- 由 Mozilla 簽署、GitHub 自行分發；識別碼為 `codex-translator@wupage.local`。沒有公開上架 Firefox 商店，目前更新仍需手動安裝新的簽署 XPI。
- 安裝包沒有使用者的 API 金鑰、登入資料、設定備份或機器路徑；56 條靜態警告已分類檢查，相關測試與隔離 Firefox 正式安裝、重啟驗證通過。
- 簽署包維持原 v1.17.2 程式內容，來源提交為 `29a4759bf10185b5e8741a73103a0533be741236`。原有 Firefox 開發 ZIP 與 Chrome ZIP 繼續提供。

## 字幕翻譯服務修正

- 移除帳號版把非帳號服務強制改成 ChatGPT 的舊邏輯。網頁與影片字幕使用同一個目前選擇的服務。
- 字幕設定可選 Microsoft、Google 及其他已啟用服務；選 Codex、Gemini 或 Claude 時保留該服務設定的模型。
- 播放中切換服務會取消舊請求，避免晚回覆混入新譯文。服務停用或不可用會明確提示，不默默回退 ChatGPT。
- 保留四種播放模式、逾時續譯、字幕外觀與浮球動畫設定。未啟用翻譯時，切換選項不會自行啟動工作。

更新後請重新整理影片網頁，再選擇要使用的翻譯服務。
