# Firefox 正式版自動更新

v1.18.1 起，Firefox 帳號版 manifest 的 `browser_specific_settings.gecko.update_url` 指向：

https://raw.githubusercontent.com/kiwimana/wupage-codex-translator/codex-firefox/updates/firefox.json

正式儲存庫已改名為 [kiwimana/inkcat-translator](https://github.com/kiwimana/inkcat-translator)。已簽署的 XPI 和後續建置沿用上方網址，以維持既有安裝的原生更新。

Mozilla 簽署、GitHub 自行分發，不是公開上架商店。`codex-translator@wupage.local` 必須保持不變，固定分支與更新路徑也不可移除或隨意搬遷，否則已安裝的版本無法找到更新。通道設定集中於 `updates/channel.json`；Chrome 及非帳號版不加入此網址。

## 使用者

先安裝 v1.19.2 正式簽署 XPI。在 `about:addons` → 墨貓翻譯 → 詳細資訊將「允許自動更新」選為「開啟」，之後 Firefox 定期檢查，通常約每日；可用附加元件管理員的「檢查更新」提前檢查。新版本若新增權限，Firefox 可能要求使用者確認。

v1.17.2 或更舊的 XPI 沒有更新網址，需要這一次手動升級；同識別碼直接覆蓋，不要先移除。正常升級保留語言、服務、模型與字幕設定，不需要重新啟動，也不需要安裝或登入本機翻譯工具。以 about:debugging 載入的開發版不屬於此更新通道。

擴充設定裡每 6 小時檢查 GitHub 的選項只是版本提示；Firefox 原生更新由 about:addons 控制。更新擴充不會更新 Windows 本機橋接。

## 發布者

1. 對齊 package.json、package-lock.json、public/manifest.json 的版本，完成測試、隱私檢查與兩個瀏覽器建置，提交並推送版本標籤。既有 Release 工作流發布 Firefox、Chrome、來源、橋接 ZIP 及 PUBLICATION-CHECK.json。
2. 將該版本 **Release 的 Firefox ZIP** 及來源 ZIP 上傳到既有 Mozilla unlisted 附加元件進行簽署。不要用不同機器重新建置的 ZIP 替代；所有執行檔須與已發布建置一致。維持相同識別碼及 HTTPS 更新網址。此專案不自動提交 Mozilla，也不在 GitHub 保存簽署帳密。
3. 下載並核對 Mozilla 簽署 XPI，測試 Firefox 的正式安裝、簽章及設定保留。附加到同一版 Release，檔名必須是 `wupage-codex-{版本}-firefox-signed.xpi`；另附公開核對報告與 SHA-256。不得附私人設定、設定檔、憑證或本機橋接設定。
4. 執行 Actions 的 **Publish signed Firefox update feed**。發布／編輯 Release 也會觸發；每小時第 17 分的排程為補查，實際排程可能延遲。既有 Release 工作流也會檢查一次，尚無簽署檔時不改清單。
5. 工作流成功後核對公開更新清單。只有完成這一步的版本才會提供給 Firefox 原生更新；單純推送 Git 提交或未簽署 ZIP 不算完成正式更新發布。

發布器 `scripts/publish-firefox-updates.py` 只使用當次 GITHUB_TOKEN：檢查同版本 Firefox ZIP、PUBLICATION-CHECK.json 及簽署 XPI，核對來源、大小、SHA-256、識別碼、版本、更新網址與檔案內容。manifest 只允許格式不同，其餘執行與資源檔須一致，額外只允許 5 個 Mozilla 簽署檔。這是結構／內容核對，Mozilla 簽章有效性由 Firefox 在安裝時驗證。

清單僅保留最新穩定簽署版，拒絕版本倒退與同版換檔。用 GitHub 原檔 SHA 進行不可覆寫競爭變更的更新；重複工作不會產生重複提交。公開套件下載不攜帶 Authorization；token 僅用於 GitHub API 及寫入本儲存庫更新清單。若需修正已發布套件，請提高版本並重新簽署。

## 驗證

```sh
python -B -m unittest discover -s tests -p test_firefox_updates.py
python scripts/publish-firefox-updates.py
npm run test:firefox:update -- /path/to/v1.17.2-firefox-signed.xpi
```

第二行唯讀檢查，只有明確加 `--publish` 且有 GITHUB_TOKEN 才寫入。第三行須提供先前保存的 Mozilla 簽署 v1.17.2 XPI，並在目前版本簽署檔與公開清單發布後執行。測試先驗證舊版 XPI 的 SHA-256，再於隔離的 Firefox 設定檔永久安裝，透過公開 HTTPS 清單進行背景下載及簽章驗證，最後檢查新版本、設定保留及重啟。舊版缺少 update_url，因此僅在測試設定檔覆寫預設更新網址。

官方文件：[自行分發與更新](https://extensionworkshop.com/documentation/manage/updating-your-extension/)。
