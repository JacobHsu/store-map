# ego-browser 使用教學

這份教學說明怎麼讓 Claude Code 透過 ego-browser 操作瀏覽器：打開網頁、點擊、填表、截圖，並把結果交給你檢查。

這裡以 Windows 上的 Claude Code（VS Code 擴充功能或終端機）為例。ego-browser 是 ego(lite) 瀏覽器附帶的指令列工具，Agent 用它在獨立的 Space 裡操作網頁，不會動到你自己的分頁。

---

## 開始前：安裝 ego(lite)

如果你已經裝好 ego(lite) 並完成初次設定，請直接跳到[第 1 步](#第-1-步確認-ego-browser-可以使用)。

1. 到 [lite.ego.app](https://lite.ego.app/) 下載 Windows 版並安裝。
2. 打開 ego(lite)，完成初次設定。
3. 初次設定會把 `ego-browser` 指令加進 PATH，並在 `%USERPROFILE%\.claude\skills\ego-browser` 安裝 Claude Code 用的 Skill。

如果 SmartScreen 擋下安裝程式，請選 **其他資訊**，再選 **仍要執行**。

## 第 1 步：確認 ego-browser 可以使用

請**開一個新的終端機**再檢查。已經開著的終端機和 Claude Code 工作階段，讀不到初次設定加進來的 PATH。

PowerShell：

```powershell
Get-Command ego-browser
```

Git Bash：

```bash
command -v ego-browser
```

找得到指令之後，確認它能印出使用說明：

```bash
ego-browser skill
```

說明的最後一行是 `[ego-browser:skill] end of guide`，看到這一行就代表可以使用了。這份說明會跟著 ego(lite) 的版本更新，Claude Code 每次使用前都會先讀一遍。

## 第 2 步：了解 Space 和分頁

ego-browser 用 **Space** 把 Agent 的工作和你的瀏覽分開：

- **一個任務一個 Space**：Agent 開始任務時會建立一個 Space，例如「inspect example page」，裡面的分頁都由 Agent 操作。
- **分頁有固定代號**：Space 裡的分頁叫做 `p1`、`p2`，Agent 之後的指令會用代號找回同一個分頁。
- **你的分頁不受影響**：你自己開的分頁不會被 Agent 點擊或關閉。
- **任務結束時可以留下頁面**：Agent 結束時可以把結果頁留給你；沒有特別要求的話，Space 會整個關掉。

## 第 3 步：請 Claude Code 開始工作

在 Claude Code 輸入框描述你要做的事，並說明要用 ego-browser。例如：

```text
用 ego-browser 打開 http://localhost:3000，依序測試：
1. 首頁有沒有正常載入
2. 點登入按鈕，確認登入表單出現
3. 每一步截圖給我看
測完把頁面留著讓我檢查。
```

Claude Code 會先執行 `ego-browser skill` 讀取使用說明，接著寫一段腳本交給 `ego-browser nodejs` 執行。ego-browser 第一次執行時，Claude Code 會詢問是否允許。請確認指令內容後再允許。

任務執行時，ego(lite) 會出現 Agent 的 Space，你可以切過去看它正在點哪裡。

請不要把密碼或驗證碼寫在任務描述裡。需要登入時，請依照[第 5 步](#第-5-步需要你處理時接手操作)自己完成。

## 第 4 步：檢查結果

Claude Code 會回報每一步的結果和截圖路徑。請打開截圖，對照它的描述確認：

- 頁面上的文字、數字和它回報的一致
- 它說「已點擊」的按鈕，畫面真的有變化
- 沒找到的資料標示為找不到，而不是用猜的

如果你在第 3 步請它把頁面留著，結果頁會留在 ego(lite) 的 Space 裡，你可以直接接手操作。

## 第 5 步：需要你處理時接手操作

遇到下面這些情況，Agent 會停下來，把控制權交給你：

- 網站要求登入，而你沒有提供帳號
- 出現 CAPTCHA 或其他真人驗證
- 雙重驗證（2FA）
- 瀏覽器跳出權限詢問，例如定位、攝影機、通知

請切到 Agent 的 Space 自己完成，再回到 Claude Code 告訴它可以繼續。它會回到同一個 Space 接著做，不會重新開始。

## 常見的用法

- **測試自己的網站**：改完程式後，請它跑一遍主要流程並截圖。
- **改版前後比對**：改動前先截一組圖當基準，改完在相同步驟再截一次，逐張比較。
- **擷取網頁資料**：請它整理成表格，並附上每筆資料的來源連結。
- **檢查網路請求**：請它列出頁面載入了哪些網域，確認沒有連到不該連的地方。
- **重現錯誤**：描述出錯的步驟，請它照做並把錯誤畫面截下來。

## 疑難排解

### 找不到 `ego-browser`

請開一個新的終端機，或重新啟動 VS Code，再檢查一次。還是找不到的話，請重新打開 ego(lite)，確認初次設定已經完成。

如果只是目前的工作階段讀不到 PATH，可以請 Claude Code 直接用完整路徑執行，例如 `C:\Program Files\Citro Labs\ego lite\Application\<版本>\ego-browser.exe`。

### 腳本出現 `SyntaxError: await is only valid in async functions`

這通常是 shell 把腳本弄壞了，不是程式寫錯。PowerShell 不支援 heredoc，請改用 Git Bash 執行，或把腳本存成 `.mjs` 檔再載入。

### 點擊時出現「matched 0 elements」

畫面上沒有符合的元素，常見原因是頁面狀態跟預期不同，例如還停在上一步，或網站記住了之前的操作。請 Claude Code 先拍一張 snapshot 看目前的畫面，再決定下一步。

### 截圖失敗或等很久

用 canvas 畫的頁面（例如地圖、圖表）偶爾會截圖逾時。請 Claude Code 重試一次就好；還是失敗的話，改用頁面上的文字或狀態確認結果。

### 出現 Ego Lite 更新通知

如果輸出裡有 `[ego-browser:notice]`，代表有新版本。請先讓目前的任務完成，再決定要不要執行 `ego-browser upgrade`。更新後請重新執行 `ego-browser skill`。

## 相關文件

- [ego(lite) 快速開始](https://lite.ego.app/document/zh-Hant/docs/windows/quick-start)：安裝與第一個瀏覽器任務
- [Claude Code 使用指南](https://lite.ego.app/document/zh-Hant/docs/windows/claude-code)：在 Claude Desktop 的 Code 模式使用 ego-browser
