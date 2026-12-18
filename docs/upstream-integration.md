# 上游功能與墨貓翻譯版本紀錄

墨貓翻譯自上游提交 `1342d050` 分岔。本次查閱上游 [v1.28.0](https://github.com/mr-wuliu/wupage/releases/tag/v1.28.0) 的正式標籤 `010137c`。下表的大版本是可核對的上游發行版本，日期是來源提交，採台灣時間。墨貓翻譯於 **v1.19.0（2026-12-18）** 加入這些項目。

| 功能 | 上游來源 | 墨貓翻譯 v1.19.0 |
| --- | --- | --- |
| 補譯整條 CC 字幕軌後下載 | v1.26.0，2026-11-27，[d8bdcd8](https://github.com/mr-wuliu/wupage/commit/d8bdcd8) | 在原有下載頁明確選擇，沿用正在使用的服務及字幕樣式，可取消。 |
| 已開啟 PDF 閱讀器拖放新檔 | v1.26.0，2026-11-28，[9ec42f8](https://github.com/mr-wuliu/wupage/commit/9ec42f8) | 讀者選擇拖入新檔時開啟並開始翻譯。 |
| 站點詞彙表與批次輸入 | v1.26.0，2026-11-26，[8228058](https://github.com/mr-wuliu/wupage/commit/8228058)；v1.28.0，2026-12-15，[500defe](https://github.com/mr-wuliu/wupage/commit/500defe) | 支援全站或網域專用詞彙及試算表 TSV 貼上。CSV／TOML、分組匯入仍待移植。 |
| 可搜尋的單字本及翻譯收藏 | v1.26.0，2026-11-23，[ae4cd26](https://github.com/mr-wuliu/wupage/commit/ae4cd26)；v1.27.0，2026-12-09，[e36d454](https://github.com/mr-wuliu/wupage/commit/e36d454) | 主動收藏，支援搜尋、排序、日期篩選與刪除。 |
| TikTok 留言及回覆 | v1.26.0，2026-11-21，[443b0a6](https://github.com/mr-wuliu/wupage/commit/443b0a6) | 將譯文放在留言原文旁，避免影片留言展開區裁切。 |
| PDF 原文與譯文跨頁查找 | v1.27.1，2026-12-13，[e04af27](https://github.com/mr-wuliu/wupage/commit/e04af27) | 可用 Ctrl/⌘+F 查找、選擇範圍、跨頁跳轉及醒目提示。 |
| PDF 左右雙語下載 | v1.27.1，2026-12-14，[1012f3f](https://github.com/mr-wuliu/wupage/commit/1012f3f) | 左欄使用原頁畫面，右欄保留現有譯文匯出選項。 |
| Discourse 滑動穩定、划詞待機遮擋 | v1.27.1，2026-12-13／14，[e65813b](https://github.com/mr-wuliu/wupage/commit/e65813b)、[2ac818f](https://github.com/mr-wuliu/wupage/commit/2ac818f) | 移植相容性修正，維持現有啟動規則。 |

上游另有 PDF 內划詞、化學式辨識、原文透明度、輸入翻譯模板、Gemini AI Studio 和小牛 API 等。這些沒有列為本版功能。原作者的商店設定和整套介面仍在上游，本版沿用淡紫色主題與既有工具列、浮球及字幕選單。上游授權與著作人資訊見 [LICENSE](../LICENSE) 和 [NOTICE](../NOTICE)。

## 墨貓翻譯 v1.19.1

2026-12-18 再次核對上游。最新正式版仍是 [WuPage v1.28.0](https://github.com/mr-wuliu/wupage/releases/tag/v1.28.0)，其後的 `main` 包含 [Edge 活動記錄量修正](https://github.com/mr-wuliu/wupage/commit/64cf426)，這項修正仍待個別比對。上游 v1.28.0 的原文透明度是網頁內文樣式。以下兩項是依使用需求新增到墨貓翻譯，沿用現有播放器與圖像翻譯實作。

- 「字幕設定 → 雙語底框」可切換共用底框或原文、譯文分開。既有偏好沿用共用底框。字級、排序、背景不透明度及字幕安全區的設定繼續生效。
- 播放器的 AI 選單可點「翻譯畫面文字（OCR）」。暫停影片並讀取目前一格，在本機辨識後，把文字交給所選翻譯服務。譯文覆蓋在原畫面文字的位置，恢復播放、拖動進度或換片時清除。首次使用請先在擴充設定的「圖片翻譯」旁安裝 OCR 模型。
- 字幕選單開啟後，更新進度或等待秒數時保持選單與按鈕的位置。播放器位置、視窗大小或選單分頁變動時會重新定位。

## 墨貓翻譯 v1.19.2

- 把影片畫面 OCR 移到 AI 字幕旁的螢幕按鈕。YouTube 長影片使用原生控制列，Shorts 使用既有浮動工具列。辨識及翻譯期間顯示載入圈，按下後沿用暫停與覆蓋譯文的行為。
