// ============================================================
// 🦓 使用小幫手（v2.1.55）：右下角浮動按鈕，問「功能在哪、怎麼用」
// 不接 AI：答案寫在 LIST，用關鍵字比對，不花 token、不用 API Key。
// 「帶我去」：切到那一頁，框出要點的地方，使用者自己點，再框下一個（不會替使用者按）。
// ⚠️ 改版有動到按鈕名稱或位置時，這裡的說明和 go 要一起改；找不到目標時會誠實說，不會亂指。
//
// 每題：c 分類、q 問題、k 其他說法（空白分隔）、w 位置、s 步驟、edit 要編輯權限、
//      go { page 分頁, open 要展開的摺疊區, steps: [[找目標的函式, 提示], …], none 找不到時的說明 }
// ============================================================
const Help = (() => {
  const $ = id => document.getElementById(id);
  const shown = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  // ---- 找目標 ----
  const css = sel => () => [...document.querySelectorAll(sel)].find(shown) || null;
  const inModal = re => () => { // 最上層視窗裡，文字符合的按鈕
    const boxes = document.querySelectorAll('#modalOverlay:not(.hidden) .modal-box'), top = boxes[boxes.length - 1];
    return top ? [...top.querySelectorAll('button')].find(b => re.test(b.textContent) && shown(b)) || null : null;
  };
  const DAY = [css('#dayList [data-daymenu]'), '點「⋯ 這天設定」'];
  const MORE = [css('#btnMoreActions'), '點「⋯ 更多」'];
  const CARD = '#dayList .spot-row[data-spot-id]';
  const card = [() => document.querySelector(CARD + '.open') ? 'skip' : css(CARD)(), '點一下景點卡片，把它展開'];
  const act = (a, txt) => [css(`${CARD}.open [data-act="${a}"]`), txt];
  const day = (re, txt) => ({ page: 'page-trip', steps: [DAY, [inModal(re), txt]], none: '請先在日期軸點選某一天。' });
  const more = (re, txt) => ({ page: 'page-trip', steps: [MORE, [inModal(re), txt]] });
  const spot = (...steps) => ({ page: 'page-trip', steps: [card, ...steps], none: '這一天還沒有景點，請先加入景點，或在日期軸換一天。' });
  const at = (page, sel, txt, x) => ({ page, steps: [[css(sel), txt]], ...(x || {}) });

  const LIST = [
    // ---- 行程 ----
    { c: '🗓️ 行程', hot: 1, q: '怎麼加入航班？', k: '飛機 搭飛機 機場 班機 起飛 降落 機票 時間很長 車程很長 交通工具', w: '行程 → ⋯ 這天設定 → ✈️ 航班', edit: 1,
      s: ['在日期軸點搭飛機的那一天', '點「⋯ 這天設定」，再點「✈️ 航班」', '選抵達或起飛，填入機場和時間。系統會改用航班時間來排，不會再算成開車過去'], go: day(/航班/, '點「✈️ 航班」') },
    { c: '🗓️ 行程', hot: 1, q: '怎麼加景點？', k: '新增 地點 餐廳 搜尋 加入 想去', w: '行程 → 最上面的搜尋框', edit: 1,
      s: ['輸入想去的地方', '從搜尋結果選一個加入', '想直接加到某一天，可以點那天的「➕ 加景點」'], go: at('page-trip', '#inpSpot', '在這裡輸入想去的地方') },
    { c: '🗓️ 行程', hot: 1, q: '怎麼自動排路線？', k: '最佳 規劃 順路 排序 安排 自動', w: '行程 → 最下面的「🧭 自動安排最佳路線」', edit: 1,
      s: ['先加入 2 個以上的景點', '點最下面的「🧭 自動安排最佳路線」', '不想被移動的景點，先展開卡片點 🔓 鎖定'], go: at('page-trip', '#btnOptimize', '景點加好後點這裡') },
    { c: '🗓️ 行程', q: '怎麼調整景點順序？', k: '排序 往上 往下 移動 拖曳 拖拉 先後', w: '行程 → 景點卡片 → ▲▼', edit: 1,
      s: ['點景點卡片展開', '用 ▲▼ 上下移', '也可以按住右邊的 ☰ 拖曳'], go: spot(act('up', '用 ▲▼ 調整順序')) },
    { c: '🗓️ 行程', q: '怎麼把景點移到別天？', k: '換天 改天 第幾天 移動 日期', w: '行程 → 景點卡片 → ⋯', edit: 1,
      s: ['點景點卡片展開', '點「⋯」', '選「📅 移到第 N 天」'], go: spot(act('menu', '點「⋯」'), [inModal(/移到第/), '選要移到哪一天']) },
    { c: '🗓️ 行程', q: '怎麼刪除景點？', k: '移除 拿掉 不去了 取消', w: '行程 → 景點卡片 → ⋯ → 🗑 刪除景點', edit: 1,
      s: ['點景點卡片展開', '點「⋯」，選「🗑 刪除景點」', '還沒決定的話，可以先移到「⭐ 備選」'], go: spot(act('menu', '點「⋯」'), [inModal(/刪除景點/), '「🗑 刪除景點」在這裡']) },
    { c: '🗓️ 行程', q: '還沒決定要去的地方放哪裡？', k: '備選 備案景點 候補 先收著 待定 考慮', w: '行程 → 景點卡片 → ⋯ → ⭐ 移到備選景點', edit: 1,
      s: ['點景點卡片展開，點「⋯」', '選「⭐ 移到備選景點」', '自動排路線不會動到它，想去時再放回來'], go: spot(act('menu', '點「⋯」'), [inModal(/備選/), '「⭐ 備選」在這裡']) },
    { c: '🗓️ 行程', q: '怎麼改停留時間？', k: '待多久 幾分鐘 小時 玩多久', w: '行程 → 景點卡片 → 停留', edit: 1,
      s: ['點景點卡片展開', '用 −／＋ 調整，或直接從選單挑時間'], go: spot([css(CARD + '.open .stay-edit'), '在這裡調整停留時間']) },
    { c: '🗓️ 行程', q: '怎麼設定早餐、午餐、晚餐？', k: '餐別 吃飯 用餐 點心 餐廳', w: '行程 → 景點卡片 → 🍽', edit: 1,
      s: ['點景點卡片展開', '點「🍽」選餐別', '自動排路線會盡量排在用餐時間'], go: spot(act('meal', '點「🍽」選餐別')) },
    { c: '🗓️ 行程', q: '怎麼寫景點備註、標記去過？', k: '筆記 打卡 註記 已去過 完成', w: '行程 → 景點卡片 → ⋯', edit: 1,
      s: ['點景點卡片展開，點「⋯」', '選「📝 編輯備註」或「標記已去過」'], go: spot(act('menu', '點「⋯」'), [inModal(/編輯備註/), '備註和「已去過」都在這裡']) },
    { c: '🗓️ 行程', q: '怎麼改每天的出發、結束時間？', k: '幾點出發 早起 晚一點 開始 時間', w: '行程 → ⋯ 這天設定 → 🕘 出發／結束時間', edit: 1,
      s: ['在日期軸點選那一天', '點「⋯ 這天設定」，再點「🕘 出發／結束時間」'], go: day(/結束時間/, '點「🕘 出發／結束時間」') },
    { c: '🗓️ 行程', q: '怎麼設定集合地，或從哪裡出發？', k: '起點 出發地 集合 解散 終點 家裡', w: '行程 → ⋯ 這天設定', edit: 1,
      s: ['點「⋯ 這天設定」', '第 1 天選「🚩 集合地」，其他天選「📍 這天從哪裡出發」', '解散地在最後一天的「⋯ 這天設定」'], go: day(/集合地|從哪裡出發/, '出發的地方在這裡設定') },
    { c: '🗓️ 行程', q: '怎麼改旅遊日期或天數？', k: '延長 縮短 多一天 少一天 改日期', w: '行程 → 最上面大卡的 🗓️ 日期', edit: 1,
      s: ['點行程大卡右上的「🗓️ 日期」', '選新的開始和結束日期'], go: at('page-trip', '#btnTripDates', '點日期就能修改') },
    { c: '🗓️ 行程', q: '下雨怎麼辦？', k: '雨天 備案 天氣 下雪 颱風 室內', w: '行程 → ⋯ 這天設定 → ☔ 雨天備案', edit: 1,
      s: ['在日期軸點選那一天', '點「⋯ 這天設定」，再點「☔ 雨天備案」', '先準備好備案，當天再決定要不要套用'], go: day(/雨天備案/, '點「☔ 雨天備案」') },
    { c: '🗓️ 行程', q: '怎麼找附近美食？', k: '吃什麼 餐廳 推薦 小吃 好吃', w: '行程 → ⋯ 這天設定 → 🍜 附近美食', edit: 1,
      s: ['在日期軸點選那一天', '點「⋯ 這天設定」，再點「🍜 附近美食」'], go: day(/附近美食/, '點「🍜 附近美食」') },
    // ---- 交通 ----
    { c: '🗺️ 交通和地圖', hot: 1, q: '怎麼換交通方式？', k: '開車 大眾運輸 走路 電車 公車 捷運 交通工具 步行', w: '行程 → ⋯ 這天設定 → 這天的交通方式', edit: 1,
      s: ['只改一天：點「⋯ 這天設定」，再點「這天的交通方式」', '整趟一起改：點最上面大卡的 🚗／🚇／🚶', '搭飛機請用「✈️ 航班」'], go: day(/交通方式/, '點「這天的交通方式」') },
    { c: '🗺️ 交通和地圖', q: '怎麼選要走哪條路？', k: '路線 改路線 封路 冬季 高速公路 山路 替代道路', w: '行程 → 兩個景點中間的「🚗 開車 ›」', edit: 1,
      s: ['在兩個景點中間，點「🚗 開車 ›」', '選一條路線。大眾運輸不能選'], go: at('page-trip', '.leg-row .tl-pill.pick', '點這裡選路線', { none: '這一天沒有可以選路線的路段（要有兩個以上地點，而且是開車或走路）。' }) },
    { c: '🗺️ 交通和地圖', q: '怎麼看地圖和總車程？', k: '路線圖 開多久 車程 距離', w: '地圖', s: ['點上面的「🗺️ 地圖」', '點「第 N 天」只看那一天', '點左下角的「總車程」看每一段'], go: at('page-map', '#mapDayChips', '在這裡切換要看哪一天') },
    { c: '🗺️ 交通和地圖', q: '怎麼導航？', k: 'google 地圖 帶路 開導航', w: '行程 → 景點卡片 → 🧭', s: ['點景點卡片展開', '點「🧭」會打開 Google 地圖'], go: spot([css(CARD + '.open a.ico-link'), '點「🧭」開始導航']) },
    // ---- 住宿 ----
    { c: '🏨 住宿和投票', hot: 1, q: '怎麼一起投票選飯店？', k: '住宿 旅館 候選 表決 主揪 民宿', w: '投票', edit: 1,
      s: ['點上面的「🗳️ 投票」', '點「➕ 加入候選飯店」', '大家點「👍 投這間」，主揪確定後會自動加入行程'], go: at('page-hotel', '#hpAddBtn', '從這裡加入候選飯店') },
    { c: '🏨 住宿和投票', q: '怎麼加入或更換住宿？', k: '飯店 旅館 訂房 換飯店 推薦 民宿', w: '行程 → ⋯ 這天設定 → 🏨', edit: 1,
      s: ['在日期軸點選要住的那一天', '點「⋯ 這天設定」，再點「🏨 推薦飯店」或「🏨 換飯店」'], go: day(/飯店/, '點這裡選飯店') },
    { c: '🏨 住宿和投票', q: '怎麼記飯店付款了沒？', k: '付款狀態 刷卡 訂金 房費 已付 未付款 尾款 自動扣款', w: '行程 → 飯店卡片 → 💳 付款／備註', edit: 1,
      s: ['點飯店卡片展開', '點「💳 付款／備註」', '選付款狀態、填房價，會自動同步到分帳'],
      go: { page: 'page-trip', steps: [[() => document.querySelector('#dayList .spot-row.open [data-act="hedit"]') ? 'skip' : ([...document.querySelectorAll('#dayList [data-act="hedit"]')].map(b => b.closest('.spot-row')).find(shown) || null), '點一下飯店卡片，把它展開'], [css('#dayList .spot-row.open [data-act="hedit"]'), '點「💳 付款／備註」']], none: '這一天沒有住宿，請在日期軸換一天。' } },
    // ---- 分帳 ----
    { c: '💰 分帳', hot: 1, q: '怎麼記一筆花費？', k: '記帳 支出 付錢 花錢 費用 新增', w: '分帳 → 1 記一筆', edit: 1,
      s: ['點上面的「💰 分帳」，打開「1 記一筆」', '填項目、金額、誰付的、誰參與', '點「＋ 加入這筆」'], go: at('page-exp', '#expItem', '從這裡開始填', { open: 'expFoldAdd' }) },
    { c: '💰 分帳', hot: 1, q: '還錢給朋友了，要記在哪？', k: '轉帳 已給 已付 還款 匯款 給錢 付清 結清 收到錢', w: '分帳 → 3 結算結果 → ＋記一筆已給', edit: 1,
      s: ['打開「3 結算結果」，找到付錢的人', '點「＋記一筆已給」，填金額', '可以分幾次記，會自動算還差多少'], go: at('page-exp', '.tr-add', '點「＋記一筆已給」', { open: 'expFoldSettle', none: '目前沒有還沒給的錢，所以沒有這個按鈕。' }) },
    { c: '💰 分帳', q: '誰要給誰多少錢？', k: '結算 欠 欠錢 要付 要收 分帳結果 平分', w: '分帳 → 3 結算結果', s: ['點上面的「💰 分帳」', '打開「3 結算結果」'], go: at('page-exp', '#expFoldSettle > summary', '誰要給誰都在這一區', { open: 'expFoldSettle' }) },
    { c: '💰 分帳', q: '這個金額是怎麼算的？', k: '算 怎麼算 算式 明細 看不懂 為什麼 不對 計算', w: '分帳 → 3 結算結果 → 🧮 看怎麼算的', s: ['打開「3 結算結果」，再打開「🧮 看怎麼算的」', '點成員名字，看每一筆'], go: at('page-exp', '#expFoldCalc .mem-name', '點名字看每一筆', { open: 'expFoldSettle expFoldCalc', none: '還沒有要分帳的支出。' }) },
    { c: '💰 分帳', q: '請客或只有幾個人分，怎麼記？', k: '不用分帳 自己付 個人 參與 部分 均分', w: '分帳 → 1 記一筆', edit: 1,
      s: ['請客：勾選「🎁 這筆是請客，不用分帳」', '只有幾個人分：在「誰參與」把沒參與的人點掉'], go: at('page-exp', '#expPartsWrap', '沒參與的人，點一下取消', { open: 'expFoldAdd' }) },
    { c: '💰 分帳', q: '怎麼修改或刪除支出？', k: '改金額 記錯 編輯 更正', w: '分帳 → 2 支出明細', edit: 1, s: ['打開「2 支出明細」', '找到那一筆，就能修改或刪除'], go: at('page-exp', '#expFoldList > summary', '每一筆支出都在這一區', { open: 'expFoldList' }) },
    // ---- 準備 ----
    { c: '🧭 準備和下載', q: '怎麼新增待辦、指派負責人？', k: '行前 清單 任務 截止日 提醒 誰負責', w: '準備 → 📋 細項', edit: 1,
      s: ['點上面的「🧭 準備」，打開「📋 細項」', '點「➕ 新增待辦」', '不知道要準備什麼，點「📋 帶入建議待辦」'], go: at('page-prep', '#ppAdd', '點「➕ 新增待辦」', { open: 'ppFold' }) },
    { c: '🧭 準備和下載', q: '要帶什麼東西？', k: '行李 攜帶 打包 物品 清單 packing', w: '準備 → 下載與列印 → 2 攜帶物品清單', s: ['在「🧭 準備」往下找到「攜帶物品清單」', '可以展開看，或存成 PDF'], go: at('page-prep', '#btnPackingPreview', '從這裡看攜帶清單') },
    { c: '🧭 準備和下載', hot: 1, q: '怎麼下載 PDF 或列印？', k: '印出來 存檔 紙本 匯出', w: '準備 → 下載與列印 → 1 每日行程 PDF', s: ['在「🧭 準備」往下找到「每日行程 PDF」', '點「📄 預覽 PDF」，再點「列印／存 PDF」'], go: at('page-prep', '#btnPreviewPrint', '點「📄 預覽 PDF」') },
    { c: '🧭 準備和下載', q: '怎麼下載 Excel？', k: '匯出 表格 試算表 報表', w: '準備 → 下載與列印 → 5 Excel 匯出', s: ['在「🧭 準備」往下找到「Excel 匯出」', '點「下載 Excel」'], go: at('page-prep', '#btnExportExcel', '點「下載 Excel」') },
    { c: '🧭 準備和下載', q: '怎麼加到手機日曆？', k: 'google 日曆 apple 行事曆 ics calendar', w: '準備 → 下載與列印 → 4 加入日曆', s: ['在「🧭 準備」往下找到「加入 Google／Apple 日曆」', '點「📅 下載日曆檔」，再用日曆打開'], go: at('page-prep', '#btnExportCalendar', '點「📅 下載日曆檔」') },
    // ---- 分享 ----
    { c: '📤 分享和存檔', hot: 1, q: '怎麼分享給朋友？', k: '連結 邀請 一起編輯 傳給 共用 網址 line', w: '行程 → 分享', edit: 1,
      s: ['手機：點「⋯ 更多」，再點「📤 分享行程」。電腦：點右下的「📤 分享」', '唯讀連結只能看；編輯連結可以一起改'],
      go: { page: 'page-trip', steps: [[() => css('#btnShareBottom')() ? 'skip' : css('#btnMoreActions')(), '點「⋯ 更多」'], [() => css('#btnShareBottom')() || inModal(/分享行程/)(), '點「📤 分享」']] } },
    { c: '📤 分享和存檔', q: '為什麼我不能修改？', k: '唯讀 編輯 權限 只能看 不能改 沒有按鈕 找不到按鈕', w: '你用的是唯讀連結', s: ['上面有「👀 唯讀模式」，表示你的連結只能看', '想一起改，請向建立行程的人要「編輯連結」', '或點「📋 複製成我的行程」，改自己的那一份'] },
    { c: '📤 分享和存檔', q: '會自動存檔嗎？', k: '儲存 存檔 保存 同步 雲端 不見', w: '最上面的綠點', s: ['會，修改後會自動存到雲端', '綠點表示已同步', '沒存成功會跳出提醒，點它就會重試'], go: at('', '#syncDot', '這個點是同步狀態') },
    { c: '📤 分享和存檔', q: '改錯了，怎麼復原？', k: '上一步 還原 後悔 誤刪 救回', w: '行程 → ⋯ 更多', edit: 1, s: ['點「⋯ 更多」', '選「↩ 上一步」或「↺ 還原到上次儲存」', '電腦版的「↩ 上一步」就在最下面'], go: { ...more(/上一步|還原到/, '從這裡復原'), later: '目前沒有可以復原的修改，所以選單裡沒有「↩ 上一步」。' } },
    { c: '📤 分享和存檔', q: '怎麼看是誰改了行程？', k: '修改紀錄 歷史 誰改的 變更', w: '行程 → ⋯ 更多 → 📝 修改紀錄', edit: 1, s: ['點「⋯ 更多」', '選「📝 修改紀錄」'], go: more(/修改紀錄/, '點「📝 修改紀錄」') },
    { c: '📤 分享和存檔', q: '怎麼複製行程？', k: '拷貝 複本 另一份 範本', w: '行程 → ⋯ 更多 → 📋 複製…', edit: 1, s: ['點「⋯ 更多」，選「📋 複製…」', '可以複製整份，或只複製景點、航班到別的行程'], go: more(/複製/, '點「📋 複製…」') },
    { c: '📤 分享和存檔', q: '怎麼找回我的行程？', k: '不見 代碼 忘記 email 信箱 換手機 找不到行程', w: '開始畫面 → 🔑 輸入代碼／Email 找回行程', s: ['在開始畫面點「🔑 輸入代碼／Email 找回行程」', '輸入代碼，或建立行程時留的 Email', '已經在行程裡的話，點右上的 🏠 回到開始畫面'],
      go: { page: '', steps: [[() => css('#btnEnterCode')() || css('#btnHome')(), '從這裡找回行程']], start: 1 } }
  ];

  // ---- 比對：同義詞命中最重，其次是問題裡的字兩兩相符 ----
  const NOISE = /怎麼|怎樣|如何|哪裡|哪里|哪邊|在哪|可以|可不可以|什麼|要|嗎|呢|啊|我|想|請問|的|了|點|是|把|[\s？?！!，,。、.～~]/g;
  function search(text) {
    const raw = String(text || '').toLowerCase().trim(), core = raw.replace(NOISE, '') || raw;
    if (!raw) return [];
    const grams = s => { const g = []; for (let i = 0; i < s.length - 1; i++) g.push(s.slice(i, i + 2)); return g; };
    return LIST.map((e, i) => {
      const q = e.q.toLowerCase(), hay = `${q} ${e.k} ${e.w}`.toLowerCase();
      let n = 0;
      e.k.toLowerCase().split(' ').forEach(w => { if (raw.includes(w)) n += 4 * w.length; else if (core.length >= 2 && w.includes(core)) n += 5; });
      if (q.replace(NOISE, '').includes(core)) n += core.length * 5;
      grams(core).forEach(g => { if (q.includes(g)) n += 4; else if (hay.includes(g)) n += 2; });
      if (core.length === 1 && hay.includes(core)) n += 2;
      return { e, i, n };
    }).filter(x => x.n > 1).sort((a, b) => b.n - a.n || a.i - b.i).filter((x, _, a) => x.n >= a[0].n * .3).slice(0, 5).map(x => x.e);
  }

  // ---- 視窗 ----
  const inTrip = () => document.body.classList.contains('in-app');
  let last = '';
  function open() {
    hint(true);
    const body = document.createElement('div');
    body.className = 'hp-help';
    body.innerHTML = `
      <input id="hgInput" type="search" maxlength="60" autocomplete="off" enterkeyhint="search" placeholder="例如：怎麼加航班、還錢要記在哪" aria-label="想找什麼功能">
      <div id="hgOut" aria-live="polite"></div>
      <div class="hg-foot"><button type="button" class="btn-ghost" id="hgTour">🧭 重看新手導覽</button><button type="button" class="btn-ghost" id="hgAsk">💬 問 Mika</button></div>`;
    const inp = body.querySelector('#hgInput'), out = body.querySelector('#hgOut');
    const ask = () => { const q = inp.value.trim(); UI.closeModal(); App.openFeedback(q ? `我想問：${q}` : ''); };
    const item = (e, op) => {
      const no = e.edit && inTrip() && Store.isReadonly();
      const go = e.go && !no && (inTrip() || e.go.start);
      return `<details class="hg-item"${op ? ' open' : ''}><summary>${UI.esc(e.q)}</summary><div class="hg-ans">
        <div class="hg-where">📍 ${UI.esc(e.w)}</div><ol>${e.s.map(x => `<li>${UI.esc(x)}</li>`).join('')}</ol>
        ${go ? `<button type="button" class="btn-primary hg-go" data-i="${LIST.indexOf(e)}">👉 帶我去</button>` : ''}
        ${no ? '<p class="hint">👀 你是用唯讀連結進來的，這個功能要有編輯連結才能用。</p>' : e.go && !go ? '<p class="hint">先打開行程，就可以帶你去。</p>' : ''}</div></details>`;
    };
    const draw = () => {
      last = inp.value;
      const has = inp.value.trim(), r = search(has);
      if (has && !r.length) out.innerHTML = `<p class="hg-none">找不到「${UI.esc(has)}」的說明。換個說法試試，或直接問 Mika。</p><button type="button" class="btn-outline" id="hgAsk2" style="width:100%">💬 把這個問題傳給 Mika</button>`;
      else if (has) out.innerHTML = r.map((e, i) => item(e, i === 0)).join('');
      else {
        const cats = [...new Set(LIST.map(e => e.c))];
        out.innerHTML = `<div class="hg-cat">🔥 大家常問</div>${LIST.filter(e => e.hot).map(e => item(e)).join('')}
          <div class="hg-cat">📚 全部說明</div>${cats.map(c => { const l = LIST.filter(e => e.c === c); return `<details class="hg-group"><summary>${c}<small>${l.length}</small></summary>${l.map(e => item(e)).join('')}</details>`; }).join('')}`;
      }
      out.querySelectorAll('.hg-go').forEach(b => b.onclick = () => guide(LIST[Number(b.dataset.i)]));
      const a2 = out.querySelector('#hgAsk2'); if (a2) a2.onclick = ask;
    };
    inp.value = last;
    inp.addEventListener('input', draw);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) inp.blur(); });
    body.querySelector('#hgAsk').onclick = ask;
    const tour = body.querySelector('#hgTour');
    if (inTrip()) tour.onclick = () => { UI.closeModal(); setTimeout(() => Tour.start(true), 250); }; else tour.remove();
    draw();
    UI.modal('🦓 需要幫忙嗎？', body, []);
  }

  // ---- 帶我去：框出目標，使用者自己點，點了再框下一個 ----
  let g = null;
  function guide(e) {
    stopGuide();
    UI.closeModal();
    last = '';
    const go = e.go;
    if (go.page && inTrip()) App.switchPage(go.page);
    (go.open || '').split(' ').filter(Boolean).forEach(id => { const d = $(id); if (d) d.open = true; });
    const layer = document.createElement('div');
    layer.className = 'hg-layer';
    layer.innerHTML = '<div class="hg-ring"></div><div class="hg-tip" role="status"><span></span><button type="button" aria-label="結束帶路">✕</button></div>';
    document.body.appendChild(layer);
    layer.querySelector('button').onclick = stopGuide;
    g = { layer, steps: go.steps, i: 0, el: null, miss: 0, none: go.none, later: go.later };
    document.addEventListener('click', onClick, true);
    window.addEventListener('scroll', place, { passive: true, capture: true });
    window.addEventListener('resize', place);
    g.timer = setInterval(tick, 200);
    setTimeout(tick, 60);
  }
  function tick() {
    if (!g) return;
    const st = g.steps[g.i];
    if (!st) { stopGuide(); return; }
    const el = st[0]();
    if (el === 'skip') { g.i++; g.miss = 0; return; }
    if (!el) {
      g.el = null; place();
      if (++g.miss > (g.later && g.i ? 6 : g.i ? 25 : 8)) { const m = g.i ? g.later : g.none || '這裡目前找不到這個按鈕，可能是還沒有資料。'; stopGuide(); if (m) UI.toast(m); }
      return;
    }
    g.miss = 0;
    if (el !== g.el) {
      g.el = el;
      const total = g.steps.length;
      g.layer.querySelector('.hg-tip span').textContent = `${total > 1 ? `${g.i + 1}/${total}　` : ''}${st[1]}`;
      if (!el.closest('.app-header,.tabbar,.fab-wrap,.map-day-chips')) el.scrollIntoView({ block: 'center' });
    }
    place();
  }
  function onClick(ev) {
    if (!g || !g.el || !g.el.contains(ev.target)) return;
    g.el = null; g.i++; g.miss = 0;
    if (g.i >= g.steps.length) stopGuide(); else place();
  }
  function place() {
    if (!g) return;
    g.layer.classList.toggle('off', !g.el);
    if (!g.el) return;
    const r = g.el.getBoundingClientRect(), p = 5, ring = g.layer.querySelector('.hg-ring'), tip = g.layer.querySelector('.hg-tip');
    Object.assign(ring.style, { top: r.top - p + 'px', left: Math.max(3, r.left - p) + 'px', width: Math.min(innerWidth - 6, r.width + p * 2) + 'px', height: r.height + p * 2 + 'px' });
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const y = r.top - th - 16 > 70 ? r.top - th - 16 : r.bottom + 16;
    Object.assign(tip.style, { top: Math.min(y, innerHeight - th - 8) + 'px', left: Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8) + 'px' });
  }
  function stopGuide() {
    if (!g) return;
    clearInterval(g.timer); g.layer.remove(); g = null;
    document.removeEventListener('click', onClick, true);
    window.removeEventListener('scroll', place, { capture: true });
    window.removeEventListener('resize', place);
  }

  // ---- 浮動按鈕：泡泡提示「不會用？問我」，用過或關掉後只留圖示 ----
  const HINT = 'mika_help_seen';
  let bubble = null;
  function hint(done) {
    if (bubble) { bubble.remove(); bubble = null; }
    if (done) try { localStorage.setItem(HINT, '1'); } catch {}
  }
  function init() {
    const wrap = document.createElement('div');
    wrap.id = 'helpFab';
    wrap.className = 'help-fab';
    wrap.innerHTML = '<button type="button" class="help-btn" title="使用小幫手：功能在哪、怎麼用" aria-label="使用小幫手"><span aria-hidden="true">🦓</span><i aria-hidden="true">?</i></button>';
    wrap.querySelector('.help-btn').onclick = open;
    let seen = false;
    try { seen = localStorage.getItem(HINT) === '1'; } catch {}
    if (!seen) {
      bubble = document.createElement('div');
      bubble.className = 'help-bubble';
      bubble.innerHTML = '<button type="button" class="hb-txt">不知道在哪裡點？問我</button><button type="button" class="hb-x" aria-label="關閉提示">✕</button>';
      bubble.querySelector('.hb-txt').onclick = open;
      bubble.querySelector('.hb-x').onclick = () => hint(true);
      wrap.prepend(bubble);
      setTimeout(() => hint(), 8000); // 只是先收起來；沒點過的人，下次打開還會再提示
    }
    document.body.appendChild(wrap);
    let t = null; // 捲動時變淡，不擋內容
    window.addEventListener('scroll', () => { wrap.classList.add('dim'); clearTimeout(t); t = setTimeout(() => wrap.classList.remove('dim'), 500); }, { passive: true });
  }
  return { init, open, search, guide, LIST };
})();
