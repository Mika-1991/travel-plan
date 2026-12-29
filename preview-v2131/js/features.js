// ============================================================
// 功能模組：天氣穿搭、雨天備案、飯店推薦、美食（每日彈窗）、分帳、分享
// ============================================================
const Feat = (() => {

  const $ = id => document.getElementById(id);
  const trip = () => Store.get();

  // ================= 天氣 + 穿搭 =================
  function wIcon(code) {
    if (code === 0) return '☀️';
    if (code <= 2) return '🌤️';
    if (code === 3) return '☁️';
    if (code === 45 || code === 48) return '🌫️';
    if (code >= 51 && code <= 67) return '🌧️';
    if (code >= 71 && code <= 77) return '❄️';
    if (code >= 80 && code <= 82) return '🌦️';
    if (code >= 95) return '⛈️';
    return '☁️';
  }

  async function fillWeather() {
    const t = trip();
    if (!t) return;
    const days = Store.days();
    for (let d = 1; d <= days; d++) {
      const el = document.querySelector(`[data-day-weather="${d}"]`);
      if (!el) continue;
      const center = Itin.dayCenter(d) || Itin.startHotel(d);
      if (!center) { el.textContent = ''; continue; }
      const w = await Api.weatherOn(center.lat, center.lng, Store.dateOfDay(d), t.dayStart, t.dayEnd);
      const outfitEl = document.querySelector(`[data-day-outfit="${d}"]`);
      const rainSlot = document.querySelector(`[data-rain-slot="${d}"]`);
      if (!w) { el.textContent = '⚠️ 天氣查詢失敗'; continue; }
      if (w.outOfRange) { el.textContent = '🗓️ 天氣：接近出發日再查看'; continue; }
      el.textContent = `${wIcon(w.code)} ${w.tmin}–${w.tmax}°C｜降雨 ${w.rainProb}%`;
      if (outfitEl) outfitEl.textContent = Logic.outfitAdvice(w).join('　');
      if (rainSlot) renderRainAlert(rainSlot, d, w);
    }
  }

  function renderRainAlert(slot, d, w) {
    const t = trip();
    if (w.rainProb < CONFIG.defaults.rainThreshold && !t.rainActive[d]) { slot.innerHTML = ''; return; }
    const ro = Store.isReadonly();
    if (t.rainActive[d]) {
      slot.innerHTML = `<div class="rain-alert">☔ 這天已使用雨天備案
        ${ro ? '' : `<button data-a="restore">還原原行程</button>`}</div>`;
    } else if (t.rainPlans[d] && t.rainPlans[d].spots.length) {
      slot.innerHTML = `<div class="rain-alert">☔ 降雨機率 ${w.rainProb}%，建議改走雨天備案
        ${ro ? '' : `<button data-a="apply">一鍵切換備案</button>`}</div>`;
    } else {
      slot.innerHTML = `<div class="rain-alert">☔ 降雨機率 ${w.rainProb}%，這天可能下雨
        ${ro ? '' : `<button data-a="setup">設定雨天備案</button>`}</div>`;
    }
    const btn = slot.querySelector('button');
    if (!btn) return;
    btn.onclick = () => {
      const a = btn.dataset.a;
      if (a === 'apply') confirmApplyRain(d);
      else if (a === 'restore') confirmRestoreRain(d);
      else openRainPlan(d);
    };
  }

  // ================= 雨天備案 =================
  function openRainPlan(d) {
    const t = trip();
    const ro = Store.isReadonly();
    if (!t.rainPlans[d]) {
      if (ro) { UI.toast('這天還沒有雨天備案'); return; }
      t.rainPlans[d] = { spots: [] };
    }
    const plan = t.rainPlans[d];

    const body = document.createElement('div');
    const listBox = document.createElement('div');
    const renderList = () => {
      listBox.innerHTML = plan.spots.length
        ? plan.spots.map((s, i) => `
          <div class="result-item">
            <div class="r-name">${UI.esc(s.name)} <span class="star">★ ${s.rating || '-'}</span></div>
            ${ro ? '' : `<div class="r-actions"><button data-del="${i}">移除</button></div>`}
          </div>`).join('')
        : '<p class="hint">備案清單是空的。點下面的按鈕加入室內景點。</p>';
      listBox.querySelectorAll('[data-del]').forEach(b =>
        b.onclick = () => { plan.spots.splice(Number(b.dataset.del), 1); Store.touch(); renderList(); });
    };
    renderList();

    // 唯讀：只給看清單，不給任何編輯操作
    if (ro) {
      body.appendChild(listBox);
      UI.modal(`第 ${d} 天的雨天備案`, body, []);
      return;
    }

    const recBox = document.createElement('div');
    const btnRec = document.createElement('button');
    btnRec.className = 'btn-outline'; btnRec.style.width = '100%'; btnRec.style.marginTop = '10px';
    btnRec.textContent = '🔍 推薦附近室內景點';
    btnRec.onclick = async () => {
      try {
        UI.loading(true, '尋找室內景點…');
        const center = Itin.dayCenter(d) || Itin.startHotel(d) || { lat: 25.04, lng: 121.53 };
        let list = await Api.nearbySearch(center, 'indoor', 5000);
        list = list.filter(p => (p.rating || 0) >= CONFIG.defaults.minRating).slice(0, 8);
        UI.loading(false);
        recBox.innerHTML = list.map((p, i) => `
          <div class="result-item ${p.photo ? 'with-photo' : ''}">
            ${p.photo ? `<img class="thumb" src="${p.photo}" alt="">` : ''}
            <div class="r-body">
              <div class="r-name">${UI.esc(p.name)}</div>
              <div class="r-meta"><span class="star">★ ${p.rating}</span>（${(p.reviews || 0).toLocaleString()} 則）｜約 ${p.distKm ? p.distKm.toFixed(1) : '?'} 公里</div>
              <div class="r-actions"><button class="primary" data-add="${i}">＋ 加入備案</button></div>
            </div>
          </div>`).join('') || '<p class="hint">附近找不到合適的室內景點</p>';
        recBox.querySelectorAll('[data-add]').forEach(b =>
          b.onclick = () => {
            const p = list[Number(b.dataset.add)];
            if (plan.spots.some(x => x.placeId === p.placeId)) { UI.toast('已在備案清單中'); return; }
            plan.spots.push({ placeId: p.placeId, name: p.name, address: p.address, lat: p.lat, lng: p.lng, rating: p.rating, photo: p.photo || '' });
            Store.touch(); renderList(); UI.toast(`已加入「${p.name}」`);
          });
      } catch (e) { UI.loading(false); UI.alert('搜尋失敗', e.message); }
    };

    const custom = document.createElement('div');
    custom.className = 'row-add'; custom.style.marginTop = '10px';
    custom.innerHTML = `<input type="text" placeholder="自訂：輸入景點名稱"><button class="btn-small">搜尋加入</button>`;
    const cInp = custom.querySelector('input');
    custom.querySelector('button').onclick = async () => {
      const q = cInp.value.trim();
      if (!q) return;
      try {
        UI.loading(true, '搜尋中…');
        const rs = await Api.searchPlaces(q, 'spot', Itin.tripArea());
        UI.loading(false);
        if (!rs.length) { UI.toast('找不到這個地點'); return; }
        const p = rs[0];
        plan.spots.push({ placeId: p.placeId, name: p.name, address: p.address, lat: p.lat, lng: p.lng, rating: p.rating, photo: p.photo || '' });
        cInp.value = '';
        Store.touch(); renderList(); UI.toast(`已加入「${p.name}」`);
      } catch (e) { UI.loading(false); UI.alert('搜尋失敗', e.message); }
    };

    body.append(listBox, btnRec, recBox, custom);

    const actions = [];
    if (trip().rainActive[d]) actions.push({ label: '↩️ 還原原行程', onClick: () => confirmRestoreRain(d), primary: true });
    else if (!Store.isReadonly()) actions.push({ label: '☔ 套用備案到這天', onClick: () => confirmApplyRain(d), primary: true });
    UI.modal(`第 ${d} 天的雨天備案`, body, actions);
  }

  function confirmApplyRain(d) {
    const t = trip();
    if (!t.rainPlans[d] || !t.rainPlans[d].spots.length) { UI.toast('備案清單還是空的，先加入幾個室內景點吧'); openRainPlan(d); return; }
    UI.confirm('切換為雨天備案？',
      `第 ${d} 天的原行程會先保留，之後隨時可以還原。確定要切換嗎？`, () => {
        t.rainBackup[d] = JSON.parse(JSON.stringify(t.spots.filter(s => s.day === d)));
        t.spots = t.spots.filter(s => s.day !== d);
        t.rainPlans[d].spots.forEach((p, i) => {
          t.spots.push({
            id: Logic.uid(), placeId: p.placeId, name: p.name, address: p.address || '',
            lat: p.lat, lng: p.lng, rating: p.rating || 0, photo: p.photo || '',
            stayMin: CONFIG.defaults.stayMin, must: false, note: '', day: d, order: i
          });
        });
        delete t.legsByDay[d];
        t.rainActive[d] = true;
        Store.touch();
        UI.closeModal();
        Itin.render();
        UI.toast(`第 ${d} 天已切換為雨天備案`);
      });
  }

  function confirmRestoreRain(d) {
    const t = trip();
    UI.confirm('還原原行程？', `第 ${d} 天會恢復成切換備案前的行程。`, () => {
      t.spots = t.spots.filter(s => s.day !== d);
      (t.rainBackup[d] || []).forEach(s => t.spots.push(s));
      delete t.rainBackup[d];
      delete t.legsByDay[d];
      t.rainActive[d] = false;
      Store.touch();
      UI.closeModal();
      Itin.render();
      UI.toast(`第 ${d} 天已還原原行程`);
    });
  }

  // ================= 飯店推薦 =================
  async function recommendHotel(d) {
    const t = trip();
    const center = Itin.dayCenter(d);
    try {
      let list = [];
      if (center) {
        UI.loading(true, '尋找附近飯店…');
        list = await Api.nearbySearch(center, 'lodging', 5000);
        list = list.filter(h => (h.rating || 0) >= CONFIG.defaults.minRating)
          .sort((a, b) => (b.rating - a.rating) || (a.distKm - b.distKm))
          .slice(0, 10);
        UI.loading(false);
      }
      const body = document.createElement('div');
      body.innerHTML = `
        <div class="card" style="background:var(--white);margin-bottom:12px">
          <label>🔍 搜尋飯店名稱（Google）</label>
          <div class="row-add">
            <input id="recHotelSearchInp" type="text" placeholder="例如：福容大飯店">
            <button id="btnRecHotelSearch" class="btn-small">搜尋</button>
          </div>
          <div class="result-list" id="recHotelSearchRes"></div>
        </div>
        <div class="card" style="background:var(--white);margin-bottom:12px">
          <label>自訂住宿</label>
          <input id="recCustomHotelName" type="text" placeholder="例如：朋友家、親戚家、民宿暫名">
          <input id="recCustomHotelAddress" type="text" placeholder="地址或位置備註，可空白">
          <div class="row-2">
            <input id="recCustomHotelLat" type="number" step="any" placeholder="緯度 DD，可空白">
            <input id="recCustomHotelLng" type="number" step="any" placeholder="經度 DD，可空白">
          </div>
          <p class="hint">座標可空白；未填座標時，住宿路程會顯示無法精準估算。</p>
          <button id="btnRecCustomHotel" class="btn-outline" style="width:100%">使用自訂住宿</button>
        </div>` + (list.length ? list.map((h, i) => `
        <div class="result-item ${h.photo ? 'with-photo' : ''}">
          ${h.photo ? `<img class="thumb" src="${h.photo}" alt="" data-zoom="${i}">` : ''}
          <div class="r-body">
            <div class="r-name">${UI.esc(h.name)}</div>
            <div class="r-meta"><span class="star">★ ${h.rating}</span>（${(h.reviews || 0).toLocaleString()} 則）｜約 ${h.distKm ? h.distKm.toFixed(1) : '?'} 公里</div>
            <div class="r-actions">
              <button class="primary" data-i="${i}">選這間</button>
              <a href="${UI.hotelPriceLink(h.name)}" target="_blank" rel="noopener">💲 查房價</a>
              <a href="${UI.gmapLink(h)}" target="_blank" rel="noopener">📍 地圖</a>
            </div>
          </div>
        </div>`).join('') : `<p class="hint">${center ? '附近找不到評分 4.0 以上的飯店' : '這天沒有可定位的景點，無法推薦附近飯店'}，可以使用上方自訂住宿。</p>`);
      const applyHotel = (rec, mode) => {
        const nights = Math.max(Store.days() - 1, 1);
        if (mode === 'all') {
          t.hotels = Array.from({ length: nights }, (_, n) => ({ night: n, ...rec }));
        } else {
          t.hotels = t.hotels.filter(x => Number(x.night) !== d - 1);
          t.hotels.push({ night: d - 1, ...rec });
        }
        t.legsByDay = {};
        Store.touch({ manual: true });
        UI.closeModal();
        Itin.render();
        UI.toast(`已設定住宿「${rec.name}」`);
      };
      // Google 名稱搜尋（刪除住宿後也能隨時搜尋加回）
      const doHotelSearch = async () => {
        const q = body.querySelector('#recHotelSearchInp').value.trim();
        if (!q) { UI.toast('請先輸入飯店名稱'); return; }
        try {
          UI.loading(true, '搜尋飯店中…');
          const rs = await Api.searchPlaces(q, 'hotel', Itin.tripArea());
          UI.loading(false);
          const res = body.querySelector('#recHotelSearchRes');
          res.innerHTML = rs.length ? rs.slice(0, 6).map((h, i) => `
            <div class="result-item ${h.photo ? 'with-photo' : ''}">
              ${h.photo ? `<img class="thumb" src="${h.photo}" alt="">` : ''}
              <div class="r-body">
                <div class="r-name">${UI.esc(h.name)}</div>
                <div class="r-meta">${UI.esc(h.address || '')}｜<span class="star">★ ${h.rating || '-'}</span></div>
                <div class="r-actions">
                  <button class="primary" data-si="${i}">選這間</button>
                  <a href="${UI.hotelPriceLink(h.name)}" target="_blank" rel="noopener">💲 查房價</a>
                </div>
              </div>
            </div>`).join('') : '<p class="hint">找不到這個飯店，請換個關鍵字，或改用下方自訂住宿。</p>';
          res.querySelectorAll('[data-si]').forEach(b =>
            b.onclick = () => {
              const h = rs[Number(b.dataset.si)];
              UI.choose(`「${h.name}」要套用到？`, [
                { label: `只有第 ${d} 天這晚`, value: 'one' },
                { label: '整趟旅程每晚都住這間', value: 'all' }
              ], v => applyHotel({ source: 'google', placeId: h.placeId, name: h.name, address: h.address, rating: h.rating, phone: h.phone || '', lat: h.lat, lng: h.lng, hasCoords: true, note: '', pay: '', photo: h.photo || '' }, v));
            });
        } catch (e) { UI.loading(false); UI.alert('搜尋失敗', e.message); }
      };
      body.querySelector('#btnRecHotelSearch').onclick = doHotelSearch;
      body.querySelector('#recHotelSearchInp').addEventListener('keydown', e => { if (e.key === 'Enter') doHotelSearch(); });

      body.querySelector('#btnRecCustomHotel').onclick = async () => {
        const name = body.querySelector('#recCustomHotelName').value.trim();
        const address = body.querySelector('#recCustomHotelAddress').value.trim();
        const latRaw = body.querySelector('#recCustomHotelLat').value.trim();
        const lngRaw = body.querySelector('#recCustomHotelLng').value.trim();
        if (!name) { UI.toast('請輸入自訂住宿名稱'); return; }
        const hasLat = latRaw !== '', hasLng = lngRaw !== '';
        if (hasLat !== hasLng) { UI.toast('座標請同時填緯度與經度，或兩個都空白'); return; }
        let lat = hasLat ? Number(latRaw) : null;
        let lng = hasLng ? Number(lngRaw) : null;
        if (hasLat && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)) {
          UI.toast('座標格式不對，請使用十進制度 DD');
          return;
        }
        let located = hasLat;
        // 沒填座標但有地址 → 用 Google 地圖自動定位，路程就能估算
        if (!hasLat && address) {
          UI.loading(true, '用地址定位中…');
          const geo = await Api.geocodeAddress(address);
          UI.loading(false);
          if (geo) { lat = geo.lat; lng = geo.lng; located = true; UI.toast('已從地址定位，路程可以估算了'); }
        }
        const rec = {
          source: 'custom', placeId: 'custom-hotel-' + Logic.uid(), name, address,
          rating: 0, phone: '', lat, lng, hasCoords: located,
          estimateWarning: located ? '' : '沒有座標，住宿路程無法精準估算',
          note: '', pay: '', photo: ''
        };
        UI.choose(`「${name}」要套用到？`, [
          { label: `只有第 ${d} 天這晚`, value: 'one' },
          { label: '整趟旅程每晚都住這裡', value: 'all' }
        ], v => applyHotel(rec, v));
      };
      body.querySelectorAll('[data-zoom]').forEach(img =>
        img.onclick = () => UI.photoZoom(list[Number(img.dataset.zoom)].photo, list[Number(img.dataset.zoom)].name));
      body.querySelectorAll('[data-i]').forEach(b =>
        b.onclick = () => {
          const h = list[Number(b.dataset.i)];
          UI.choose(`「${h.name}」要套用到？`, [
            { label: `只有第 ${d} 天這晚`, value: 'one' },
            { label: '整趟旅程每晚都住這間', value: 'all' }
          ], v => {
            const rec = { source: 'google', placeId: h.placeId, name: h.name, address: h.address, rating: h.rating, phone: h.phone || '', lat: h.lat, lng: h.lng, hasCoords: true, note: '', pay: '', photo: h.photo || '' };
            applyHotel(rec, v);
          });
        });
      UI.modal(`第 ${d} 天附近的推薦飯店`, body, []);
    } catch (e) { UI.loading(false); UI.alert('推薦失敗', e.message); }
  }

  // ================= 旅遊日期／天數變更 =================
  function editTripDates() {
    const t = trip();
    if (Store.isReadonly()) { UI.toast('唯讀模式無法修改'); return; }
    const body = document.createElement('div');
    body.innerHTML = `
      <label>旅遊日期（改日期就能新增或刪除天數）</label>
      <div class="row-2">
        <input id="tdStart" type="date" value="${t.startDate}">
        <input id="tdEnd" type="date" value="${t.endDate}">
      </div>
      <p class="hint" id="tdHint"></p>
      <p class="hint">天數變少時：超出天數的景點會移到最後一天、超出的住宿會移除（會先告訴你）。</p>`;
    const upd = () => {
      const s = body.querySelector('#tdStart').value, e = body.querySelector('#tdEnd').value;
      if (s && e && e >= s) {
        const n = Logic.datesBetween(s, e).length;
        body.querySelector('#tdHint').textContent = `共 ${n} 天 ${n - 1} 夜（目前 ${Store.days()} 天）`;
      } else body.querySelector('#tdHint').textContent = '';
    };
    body.querySelector('#tdStart').addEventListener('change', upd);
    body.querySelector('#tdEnd').addEventListener('change', upd);
    upd();
    UI.modal('🗓️ 變更旅遊天數', body, [{
      label: '套用', primary: true,
      onClick: () => {
        const s = body.querySelector('#tdStart').value, e = body.querySelector('#tdEnd').value;
        if (!s || !e) { UI.toast('請選擇開始與結束日期'); return; }
        if (e < s) { UI.toast('結束日期不能早於開始日期'); return; }
        const newDays = Logic.datesBetween(s, e).length;
        const maxNight = Math.max(newDays - 1, 1);
        const movedSpots = t.spots.filter(sp => sp.day > newDays);
        const removedHotels = t.hotels.filter(h => h.night >= maxNight);
        const removedFlights = Flights.beyond(newDays);
        const apply = () => {
          t.startDate = s; t.endDate = e;
          movedSpots.forEach(sp => { sp.day = newDays; });
          t.hotels = t.hotels.filter(h => h.night < maxNight);
          t.flights = (t.flights || []).filter(f => Number(f.day) <= newDays);
          // 清掉超出天數的每日設定
          [t.dayStartOv, t.dayEndOv, t.dayStartPts, t.dayTransportOv, t.rainPlans, t.rainActive, t.rainBackup].forEach(obj => {
            if (obj) Object.keys(obj).forEach(k => { if (Number(k) > newDays) delete obj[k]; });
          });
          t.legsByDay = {};
          Store.touch({ manual: true });
          UI.closeModal();
          Itin.render();
          UI.toast(`已改為 ${newDays} 天，時間重新計算`);
        };
        if (movedSpots.length || removedHotels.length || removedFlights.length) {
          UI.confirm('天數變少了，要繼續嗎？',
            (movedSpots.length ? `這些景點會移到第 ${newDays} 天：\n${movedSpots.map(x => '・' + x.name).join('\n')}\n\n` : '') +
            (removedHotels.length ? `這些住宿會被移除：\n${removedHotels.map(x => `・第 ${x.night + 1} 晚 ${x.name}`).join('\n')}\n\n` : '') +
            (removedFlights.length ? `這些航班會被移除：\n${removedFlights.map(f => `・第 ${f.day} 天 ${f.flightNo || f.depAirport.name}`).join('\n')}\n\n` : '') +
            '（可用「上一步」復原）', apply);
        } else apply();
      }
    }]);
  }

  // ================= 集合出發地 / 解散地（行程內隨時可調） =================
  // v2.1.50 帶 day（第 2 天起）＝設定「這天從哪裡出發」（trip.dayStartPts[day]）
  function openRoutePoints(day) {
    const t = trip();
    if (Store.isReadonly()) { UI.toast('唯讀模式無法修改'); return; }
    const body = document.createElement('div');
    const dayMode = Number(day) > 1;
    const getP = field => dayMode ? (t.dayStartPts || {})[day] || null : t[field];
    const setP = (field, v) => {
      if (!dayMode) { t[field] = v; return; }
      if (!t.dayStartPts) t.dayStartPts = {};
      if (v) t.dayStartPts[day] = v; else delete t.dayStartPts[day];
    };

    const section = (field, icon, title, hint) => {
      const box = document.createElement('div');
      box.style.marginBottom = '14px';
      const renderState = () => {
        box.innerHTML = `
          <label>${icon} ${title}</label>
          <div class="chips" data-chip></div>
          <div class="row-add">
            <input type="text" placeholder="${hint}">
            <button class="btn-small">搜尋</button>
          </div>
          <div class="result-list" data-res></div>`;
        const chipBox = box.querySelector('[data-chip]');
        chipBox.innerHTML = getP(field)
          ? `<span class="chip on">${icon} ${UI.esc(getP(field).name)} <span class="x">✕</span></span>`
          : `<span class="hint">${dayMode ? '未設定（用前一晚的住宿當起點；前一晚沒住宿就從第一個景點開始）' : '未設定（用飯店當起終點）'}</span>`;
        const x = chipBox.querySelector('.x');
        if (x) x.onclick = () => { setP(field, null); applyChange(); renderState(); };
        const inp = box.querySelector('input');
        const search = async () => {
          const q = inp.value.trim();
          if (!q) { UI.toast('請先輸入地點名稱'); return; }
          try {
            UI.loading(true, '搜尋地點中…');
            const rs = await Api.searchPlaces(q, 'spot');
            UI.loading(false);
            const res = box.querySelector('[data-res]');
            res.innerHTML = rs.length ? rs.slice(0, 5).map((p, i) => `
              <div class="result-item">
                <div class="r-name">${UI.esc(p.name)}</div>
                <div class="r-meta">${UI.esc(p.address || '')}</div>
                <div class="r-actions"><button class="primary" data-i="${i}">選這裡</button></div>
              </div>`).join('') : '<p class="hint">找不到這個地點，請換個關鍵字。</p>';
            res.querySelectorAll('button[data-i]').forEach(b =>
              b.onclick = () => {
                const p = rs[Number(b.dataset.i)];
                setP(field, { placeId: p.placeId, name: p.name, address: p.address || '', lat: p.lat, lng: p.lng });
                applyChange();
                renderState();
              });
          } catch (e) { UI.loading(false); UI.alert('搜尋失敗', e.message); }
        };
        box.querySelector('.btn-small').onclick = search;
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search(); } });
      };
      renderState();
      return box;
    };

    function applyChange() {
      if (dayMode) delete t.legsByDay[day];
      else { delete t.legsByDay[1]; delete t.legsByDay[Store.days()]; }
      Store.touch();
      Itin.render();
      UI.toast(dayMode ? `第 ${day} 天出發地已更新，車程時間重新計算` : '起終點已更新，車程時間重新計算');
    }

    if (dayMode) {
      body.appendChild(section('dayStart', '📍', `第 ${day} 天從哪裡出發`, '例如：車宿地點、朋友家'));
      body.insertAdjacentHTML('beforeend', '<p class="hint">前一晚沒住飯店（例如車宿、夜衝）時，在這裡設定隔天的出發地點。</p>');
      UI.modal(`📍 第 ${day} 天出發地`, body, []);
      return;
    }
    body.appendChild(section('meetPoint', '🚩', '集合出發地（第一天從這裡出發）', '例如：台中火車站'));
    body.appendChild(section('endPoint', '🏁', '解散地（最後一天在這裡結束）', '例如：台中火車站'));
    UI.modal('集合地／解散地', body, []);
  }

  // ================= 附近美食（每日彈窗，直接加進該天） =================
  function foodRadiusByMinutes(min, mode) {
    const metersPerMin = mode === 'walking' ? 85 : mode === 'transit' ? 520 : 800;
    return Math.min(50000, Math.max(1200, min * metersPerMin));
  }
  // 加入美食時自動猜餐別（午→晚→早→點心；使用者可在「📝 備註」改）
  function guessMeal(d) {
    const have = Itin.spotsOfDay(d).map(s => s.meal).filter(Boolean);
    if (!have.includes('lunch')) return 'lunch';
    if (!have.includes('dinner')) return 'dinner';
    if (!have.includes('breakfast')) return 'breakfast';
    return 'snack';
  }
  function addFoodSpot(p, d) {
    const ok = Itin.addSpot({
      ...p,
      source: p.source || 'restaurant',
      placeId: p.placeId || ('custom-food-' + Logic.uid()),
      rating: p.rating || 0,
      photo: p.photo || '',
      meal: p.meal || guessMeal(d),
      note: p.note || '美食'
    }, { day: d });
    if (ok !== false) UI.toast(`已加入第 ${d} 天：「${p.name}」`);
  }
  function openFood(d) {
    const t = trip();
    // 中心點選項：該天景點一帶、該天各景點、飯店
    const centers = [];
    const c = Itin.dayCenter(d);
    if (c && Itin.spotsOfDay(d).length) centers.push({ label: `第 ${d} 天景點一帶`, ...c });
    Itin.spotsOfDay(d).filter(Logic.hasCoords).forEach(s => centers.push({ label: s.name, lat: s.lat, lng: s.lng }));
    const sh = Itin.startHotel(d);
    if (Logic.hasCoords(sh)) centers.push({ label: '🏨 ' + sh.name, lat: sh.lat, lng: sh.lng });
    const eh = Itin.endHotel(d);
    if (Logic.hasCoords(eh) && !centers.some(x => x.lat === eh.lat && x.lng === eh.lng)) {
      centers.push({ label: '🏨 ' + eh.name, lat: eh.lat, lng: eh.lng });
    }

    const body = document.createElement('div');
    body.innerHTML = `
      ${centers.length ? '' : `<div class="rain-alert" style="margin-bottom:10px">這天沒有可定位的景點或住宿；可先用下方「自訂餐廳」輸入地址加入路線。</div>`}
      <label>以哪裡為中心？</label>
      <select id="foodCenter" ${centers.length ? '' : 'disabled'}>${centers.map((x, i) => `<option value="${i}">${UI.esc(x.label)}</option>`).join('')}</select>
      <div class="row-2">
        <div>
          <label>路程時間上限</label>
          <select id="foodMaxMin" ${centers.length ? '' : 'disabled'}>
            <option value="15">15 分鐘內</option>
            <option value="30" selected>30 分鐘內</option>
            <option value="45">45 分鐘內</option>
            <option value="60">1 小時內</option>
            <option value="0">不設限</option>
          </select>
        </div>
        <div>
          <label>想吃什麼？（品項或餐廳名稱，可留空）</label>
          <input id="foodKind" type="text" placeholder="例如：牛肉麵、咖啡、阿霞飯店" ${centers.length ? '' : 'disabled'}>
        </div>
      </div>
      <button id="foodGo" class="btn-primary" style="width:100%" ${centers.length ? '' : 'disabled'}>找美食</button>
      <div class="result-list" id="foodRes"></div>`;

    const custom = document.createElement('div');
    custom.className = 'card';
    custom.style.background = 'var(--white)';
    custom.style.marginTop = '12px';
    custom.innerHTML = `
      <details class="collapse">
        <summary>➕ 自訂餐廳（找不到才用，點開）</summary>
        <div style="margin-top:10px">
          <input id="customFoodName" type="text" placeholder="餐廳名稱，例如：阿霞飯店">
          <input id="customFoodAddr" type="text" placeholder="餐廳地址，會用 Google 定位後加入路線">
          <div class="row-2" style="margin-top:8px">
            <button id="btnCustomFoodMap" class="btn-outline" type="button">Google 搜尋</button>
            <button id="btnCustomFoodAdd" class="btn-primary" type="button">定位並加到第 ${d} 天</button>
          </div>
          <p class="hint">自訂餐廳一定要填地址；定位成功後才會參與一鍵最佳路線。</p>
        </div>
      </details>`;
    body.appendChild(custom);

    const dMode = Itin.dayTransportOf(d);
    body.querySelector('#foodGo').onclick = async () => {
      const center = centers[Number(body.querySelector('#foodCenter').value) || 0];
      const rawMaxMin = Number(body.querySelector('#foodMaxMin').value);
      const noLimit = rawMaxMin === 0;
      const maxMin = noLimit ? Infinity : Math.min(60, rawMaxMin || 30);
      const radius = foodRadiusByMinutes(maxMin, dMode);
      const kind = body.querySelector('#foodKind').value.trim();
      const res = body.querySelector('#foodRes');
      try {
        UI.loading(true, '搜尋美食與路程時間…');
        let list = kind ? await Api.searchFood(kind, center, radius) : await Api.nearbySearch(center, 'restaurant', radius);
        if (!kind) list = list.filter(r => (r.rating || 0) >= CONFIG.defaults.minRating);
        list = list.filter(Logic.hasCoords).slice(0, 18);
        const timed = [];
        for (const r of list) {
          const travelMin = await Api.travelTime(center, r, dMode);
          if (travelMin !== null && (noLimit || travelMin <= maxMin)) timed.push({ ...r, travelMin });
        }
        list = timed.sort((a, b) => (a.travelMin - b.travelMin) || ((b.rating || 0) - (a.rating || 0))).slice(0, 12);
        UI.loading(false);
        res.innerHTML = list.length ? list.map((r, i) => `
          <div class="result-item ${r.photo ? 'with-photo' : ''}">
            ${r.photo ? `<img class="thumb" src="${r.photo}" alt="" data-zoom="${i}">` : ''}
            <div class="r-body">
              <div class="r-name">${UI.esc(r.name)}</div>
              <div class="r-meta"><span class="star">★ ${r.rating}</span>（${(r.reviews || 0).toLocaleString()} 則）｜路程約 ${Logic.fmtDur(r.travelMin)}｜直線約 ${r.distKm ? r.distKm.toFixed(1) : '?'} 公里${r.kind ? '｜' + r.kind : ''}</div>
              <div class="r-hours" data-hours-i="${i}">🕒 查營業時間…</div>
              <div class="r-actions">
                <a href="${UI.gmapLink(r)}" target="_blank" rel="noopener">📍 Google</a>
                <a href="${UI.navLink(r)}" target="_blank" rel="noopener">🧭 導航</a>
                ${Store.isReadonly() ? '' : `<button class="primary" data-i="${i}">＋ 加到第 ${d} 天</button>`}
              </div>
            </div>
          </div>`).join('')
          : `<p class="hint" style="margin-top:10px">${noLimit ? '找不到符合的餐廳，請換關鍵字。' : `${Logic.fmtDur(maxMin)}內找不到符合餐廳，請改成不設限或換關鍵字。`}</p>`;
        UI.fillResultHours(res, list, [{ n: d, wd: new Date(Store.dateOfDay(d) + 'T00:00:00').getDay() }]);
        res.querySelectorAll('[data-zoom]').forEach(img =>
          img.onclick = () => UI.photoZoom(list[Number(img.dataset.zoom)].photo, list[Number(img.dataset.zoom)].name));
        res.querySelectorAll('button[data-i]').forEach(b =>
          b.onclick = () => {
            if (b.disabled) return;
            addFoodSpot(list[Number(b.dataset.i)], d);
            b.textContent = '已加入 ✓';
            b.disabled = true;
            UI.toast('已加入！可繼續加其他家，按「關閉」結束');
          });
      } catch (e) { UI.loading(false); UI.alert('搜尋失敗', e.message); }
    };
    body.querySelector('#foodKind')?.addEventListener('keydown', e => { if (e.key === 'Enter') body.querySelector('#foodGo').click(); });
    body.querySelector('#btnCustomFoodMap').onclick = () => {
      const name = body.querySelector('#customFoodName').value.trim();
      const address = body.querySelector('#customFoodAddr').value.trim();
      if (!name && !address) { UI.toast('請先輸入餐廳名稱或地址'); return; }
      window.open(UI.gmapLink({ name, address }), '_blank', 'noopener');
    };
    body.querySelector('#btnCustomFoodAdd').onclick = async () => {
      const name = body.querySelector('#customFoodName').value.trim();
      const address = body.querySelector('#customFoodAddr').value.trim();
      if (!name) { UI.toast('請輸入餐廳名稱'); return; }
      if (!address) { UI.toast('請輸入餐廳地址，才能定位加入路線'); return; }
      try {
        UI.loading(true, '用地址定位餐廳…');
        const geo = await Api.geocodeAddress(address);
        UI.loading(false);
        if (!geo) { UI.toast('地址定位失敗，請先按 Google 搜尋確認地址'); return; }
        addFoodSpot({
          source: 'custom-food',
          placeId: 'custom-food-' + Logic.uid(),
          name, address, lat: geo.lat, lng: geo.lng,
          rating: 0, photo: '', note: '自訂美食'
        }, d);
        UI.closeModal();
      } catch (e) { UI.loading(false); UI.alert('定位失敗', e.message); }
    };
    UI.modal(`第 ${d} 天附近美食`, body, []);
  }

  // ================= 分帳 =================
  function initExpense() {
    $('btnAddExp').onclick = addExpense;
    $('btnCopySettle').onclick = copySettle;
  }

  // ---------- v2.1.43 支出分類（大項目）＋每個人花費統計 ----------
  const EXP_CATS = [
    ['flight', '✈️ 機票'], ['local', '🚗 當地交通'], ['stay', '🏨 住宿'], ['food', '🍽 餐飲'],
    ['ticket', '🎫 門票活動'], ['shop', '🛍 購物伴手禮'], ['other', '📌 其他']
  ];
  const CAT_LABEL = Object.fromEntries(EXP_CATS);
  const CAT_RULES = [
    ['flight', /機票|航班|行李|選位|航空|flight/i],
    ['local', /租車|加油|油錢|油資|停車|過路|ETC|高鐵|新幹線|JR|電車|地鐵|捷運|巴士|公車|計程車|taxi|包車|接送|交通|車票|車資/i],
    ['ticket', /門票|入場|票券|體驗|纜車|遊船|博物館|美術館|水族館|樂園|滑雪|溫泉|導覽/i],
    ['food', /早餐|午餐|晚餐|點心|宵夜|咖啡|飲料|便當|超商|拉麵|壽司|燒肉|居酒屋|甜點|餐|飯|麵|食/i],
    ['shop', /購物|伴手禮|紀念品|藥妝|名產|土產|outlet|禮物/i]
  ];
  // 依名稱猜大項目（飯店最優先：有連到行程飯店、含行程裡的飯店名，或含房費等字）
  function guessCat(e) {
    const item = String((e && e.item) || '');
    if (e && e.hotelLink) return 'stay';
    if (/房費|住宿|飯店|酒店|旅館|民宿|ホテル|hotel/i.test(item)) return 'stay';
    const hs = (trip().hotels || []).map(h => String(h.name || '').trim()).filter(n => n.length >= 2);
    if (hs.some(n => item.includes(n))) return 'stay';
    for (const [k, re] of CAT_RULES) if (re.test(item)) return k;
    return 'other';
  }
  // 實際用的分類：使用者改過（e.cat）為準，否則自動判斷
  const catOf = e => (e && e.cat && CAT_LABEL[e.cat] ? e.cat : guessCat(e));
  const catOptions = v => EXP_CATS.map(([k, lb]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${lb}</option>`).join('');
  // 打項目名稱時分類跟著猜；使用者手動選過就不再自動改
  function bindCatGuess(itemEl, catEl, extra) {
    if (!itemEl || !catEl) return;
    catEl.onchange = () => { catEl.dataset.touched = '1'; };
    itemEl.addEventListener('input', () => { if (!catEl.dataset.touched) catEl.value = guessCat(Object.assign({ item: itemEl.value }, extra || {})); });
  }
  // 存檔：跟自動判斷一樣就不存（之後改名還會重猜），不一樣才記成使用者指定
  function applyCat(e, v) { if (v && v !== guessCat(Object.assign({}, e, { cat: '' }))) e.cat = v; else delete e.cat; }
  // 大項目 × 每個人：每筆支出照分帳的分法（Logic.splitShares）攤到每個人
  function costStats() {
    const t = trip(), members = t.members || [];
    const rows = EXP_CATS.map(([k, lb]) => ({ key: k, label: lb, by: Object.fromEntries(members.map(m => [m, 0])), total: 0 }));
    const R = Object.fromEntries(rows.map(r => [r.key, r]));
    (t.expenses || []).forEach(e => {
      const r = R[catOf(e)], sh = Logic.splitShares(e, members);
      Object.keys(sh).forEach(m => { if (r.by[m] !== undefined) { r.by[m] += sh[m]; r.total += sh[m]; } });
    });
    const sr = Logic.settleExpenses(t.expenses || [], members, t.repays || []);
    const final = Object.fromEntries(members.map(m => [m, sr.due[m]])); // 整趟加總後無條件進位（跟結算一致）
    return { members, rows: rows.filter(r => r.total > 0), final, total: rows.reduce((s, r) => s + r.total, 0), surplus: sr.surplus, bonus: sr.bonus };
  }
  const money = n => '$' + Math.round(n).toLocaleString();
  function renderStats() {
    const box = $('expStats');
    if (!box) return;
    const st = costStats();
    const sum = $('expStatsSum');
    if (!st.rows.length) { box.innerHTML = '<p class="hint">加入支出後，這裡會列出每個人最後花了多少、花在哪些項目</p>'; if (sum) sum.textContent = ''; return; }
    if (sum) { const v = st.members.map(m => st.final[m]); sum.textContent = `每人 ${money(Math.min(...v))}～${money(Math.max(...v))}`; }
    box.innerHTML = `<div class="stats-wrap"><table class="stats-table">
        <tr><th>項目</th>${st.members.map(m => `<th>${UI.esc(m)}</th>`).join('')}<th>合計</th></tr>
        ${st.rows.map(r => `<tr><td>${r.label}</td>${st.members.map(m => `<td>${r.by[m] ? money(r.by[m]) : '—'}</td>`).join('')}<td><b>${money(r.total)}</b></td></tr>`).join('')}
        <tr class="stats-final"><td>最終花費</td>${st.members.map(m => `<td>${money(st.final[m])}</td>`).join('')}<td>${money(st.total)}</td></tr>
      </table></div>
      <p class="hint">「最終花費」＝每個人整趟要負擔的錢（加總後無條件進位到元；各項目為四捨五入顯示）。只算有記進分帳的費用；自己另外付、沒記進來的（例如自己買的機票）不會算在內。</p>`;
  }
  // 支出明細／結算結果摺疊：預設收合，展開狀態記在這台裝置
  const EXP_FOLD_KEY = 'mika_exp_fold';
  function foldState() { try { return JSON.parse(localStorage.getItem(EXP_FOLD_KEY)) || {}; } catch { return {}; } }
  function foldSet(k, v) { try { const s = foldState(); s[k] = v; localStorage.setItem(EXP_FOLD_KEY, JSON.stringify(s)); } catch {} }
  function bindExpFolds() {
    const st = foldState();
    [['expFoldList', 'list'], ['expFoldSettle', 'settle'], ['expFoldStats', 'stats']].forEach(([id, k]) => {
      const d = $(id);
      if (!d || d.dataset.bound) return;
      d.dataset.bound = '1';
      d.open = !!st[k];
      d.addEventListener('toggle', () => foldSet(k, d.open));
    });
  }

  function renderExpensePage() {
    const t = trip();
    if (!t) return;
    PaySync.autoLink();
    if ($('expPayWrap') && !$('expPay')) { $('expPayWrap').innerHTML = PaySync.fieldsHtml('exp', 'full'); PaySync.bindFields($('expPayWrap'), 'exp'); }
    if (!$('expDate').value) $('expDate').value = t.startDate;
    $('expPayer').innerHTML = t.members.map(m => `<option>${UI.esc(m)}</option>`).join('');
    const parts = $('expParts');
    parts.innerHTML = t.members.map(m => `<span class="chip on" data-m="${UI.esc(m)}">${UI.esc(m)}</span>`).join('');
    parts.querySelectorAll('.chip').forEach(c => c.onclick = () => c.classList.toggle('on'));
    // 快速選項：常用項目 + 已訂飯店名稱
    const quick = ['早餐', '午餐', '晚餐', '點心', '交通', '門票'];
    [...new Set(t.hotels.map(h => h.name))].forEach(n => quick.push(n + ' 房費'));
    $('expQuick').innerHTML = quick.map(q => `<span class="chip" style="cursor:pointer">${UI.esc(q)}</span>`).join('');
    $('expQuick').querySelectorAll('.chip').forEach(c =>
      c.onclick = () => { $('expItem').value = c.textContent; $('expItem').dispatchEvent(new Event('input')); $('expAmount').focus(); });
    const ec = $('expCat');
    if (ec && !ec.dataset.ready) {
      ec.dataset.ready = '1';
      ec.innerHTML = catOptions(guessCat({ item: $('expItem').value }));
      bindCatGuess($('expItem'), ec);
    }
    bindExpFolds();
    // 勾「請客」→ 不用選參與人
    const treat = $('expTreat');
    const syncTreat = () => $('expPartsWrap').style.opacity = treat.checked ? '.35' : '1';
    treat.onchange = syncTreat;
    syncTreat();
    renderExpenseList();
  }

  function addExpense() {
    const t = trip();
    const item = $('expItem').value.trim();
    const amount = Number($('expAmount').value);
    const payer = $('expPayer').value;
    const treat = $('expTreat').checked;
    const participants = treat ? [] : [...$('expParts').querySelectorAll('.chip.on')].map(c => c.dataset.m);
    if (!item) { UI.alert('少了項目名稱', '請輸入這筆支出是什麼，例如「午餐」。'); return; }
    if (!amount || amount <= 0) { UI.alert('金額有誤', '請輸入大於 0 的金額。'); return; }
    if (!treat && !participants.length) { UI.alert('沒有參與人', '請至少勾選一位參與這筆支出的成員。\n（如果是請客，勾選上面的「請客」就不用選人。）'); return; }
    t.expenses.push({
      id: Logic.uid(), date: $('expDate').value || t.startDate,
      item, amount, payer, participants, treat, note: ($('expNote') ? $('expNote').value.trim() : ''),
      ...payFields(PaySync.readFields(document, 'exp'))
    });
    if ($('expCat')) { applyCat(t.expenses[t.expenses.length - 1], $('expCat').value); delete $('expCat').dataset.touched; }
    if ($('expPay')) { $('expPay').value = 'full'; $('expPaid').value = ''; $('expPaid').classList.add('hidden'); }
    $('expItem').value = ''; $('expAmount').value = '';
    if ($('expCat')) $('expCat').value = 'other';
    if ($('expNote')) $('expNote').value = '';
    $('expTreat').checked = false;
    $('expPartsWrap').style.opacity = '1';
    Store.touch();
    renderExpenseList();
    UI.toast('已記下這筆支出');
  }

  // 快速記帳（從景點/飯店帶入名稱與日期）
  function quickExpense(preset) {
    const t = trip();
    if (Store.isReadonly()) { UI.toast('唯讀模式無法記帳'); return; }
    const body = document.createElement('div');
    body.innerHTML = `
      <label>項目</label>
      <input id="qeItem" type="text" maxlength="30" value="${UI.esc(preset.item || '')}">
      <div class="row-2">
        <div><label>日期</label><input id="qeDate" type="date" value="${preset.date || t.startDate}"></div>
        <div><label>金額</label><input id="qeAmt" type="number" min="1" inputmode="numeric" placeholder="金額" value="${Number(preset.amount) > 0 ? Number(preset.amount) : ''}"></div>
      </div>
      <label>誰先付的？</label>
      <select id="qePayer">${t.members.map(m => `<option ${m === preset.payer ? 'selected' : ''}>${UI.esc(m)}</option>`).join('')}</select>
      <label>備註（選填）</label>
      <input id="qeNote" type="text" maxlength="80" placeholder="例如：含小費、用信用卡刷" value="${UI.esc(preset.note || '')}">
      <label>分類</label>
      <select id="qeCat">${catOptions(guessCat({ item: preset.item || '', hotelLink: preset.hotelLink }))}</select>
      ${PaySync.fieldsHtml('qe', preset.payStatus || 'full', preset.paidAmount)}
      ${preset.hotelLink ? `<p class="hint">🏨 這筆會連到行程裡的飯店，付款狀態兩邊會同步。</p>` : ''}
      <label class="check-row" style="margin:4px 0 8px"><input type="checkbox" id="qeTreat"> 🎁 這筆是請客，不用分帳</label>
      <div id="qePartsWrap">
        <label>誰參與（預設全員）</label>
        <div class="chips" id="qeParts">${t.members.map(m => `<span class="chip on" data-m="${UI.esc(m)}">${UI.esc(m)}</span>`).join('')}</div>
      </div>`;
    body.querySelectorAll('#qeParts .chip').forEach(c => c.onclick = () => c.classList.toggle('on'));
    bindCatGuess(body.querySelector('#qeItem'), body.querySelector('#qeCat'), preset.hotelLink ? { hotelLink: preset.hotelLink } : null);
    PaySync.bindFields(body, 'qe');
    body.querySelector('#qeTreat').onchange = e =>
      body.querySelector('#qePartsWrap').style.opacity = e.target.checked ? '.35' : '1';
    UI.modal('💰 記一筆帳', body, [{
      label: '記下來', primary: true,
      onClick: () => {
        const item = body.querySelector('#qeItem').value.trim();
        const amount = Number(body.querySelector('#qeAmt').value);
        const treat = body.querySelector('#qeTreat').checked;
        const participants = treat ? [] : [...body.querySelectorAll('#qeParts .chip.on')].map(c => c.dataset.m);
        if (!item) { UI.toast('請輸入項目名稱'); return; }
        if (!amount || amount <= 0) { UI.toast('請輸入大於 0 的金額'); return; }
        if (!treat && !participants.length) { UI.toast('請至少選一位參與人，或勾「請客」'); return; }
        const id = Logic.uid();
        t.expenses.push({
          id, date: body.querySelector('#qeDate').value || t.startDate,
          item, amount, payer: body.querySelector('#qePayer').value, participants, treat,
          note: body.querySelector('#qeNote').value.trim(),
          ...payFields(PaySync.readFields(body, 'qe')),
          ...(preset.hotelLink ? { hotelLink: preset.hotelLink } : {})
        });
        applyCat(t.expenses[t.expenses.length - 1], body.querySelector('#qeCat').value);
        if (preset.hotelLink) PaySync.setExpensePay(t.expenses[t.expenses.length - 1], PaySync.readFields(body, 'qe').status);
        Store.touch();
        UI.closeModal();
        if (preset.onSaved) preset.onSaved(id); // v2.1.32 行前準備：記下分帳 id，避免重複記
        UI.toast(`已記到分帳：「${item}」$${amount.toLocaleString()}`);
      }
    }]);
    setTimeout(() => body.querySelector('#qeAmt').focus(), 50);
  }

  function editExpense(expenseId) {
    const t = trip();
    const e = t.expenses.find(x => x.id === expenseId);
    if (!e) { UI.toast('找不到這筆支出'); return; }
    const body = document.createElement('div');
    body.innerHTML = `
      <label>項目</label>
      <input id="editExpItem" type="text" maxlength="30" value="${UI.esc(e.item || '')}">
      <div class="row-2">
        <div><label>日期</label><input id="editExpDate" type="date" value="${e.date || t.startDate}"></div>
        <div><label>金額</label><input id="editExpAmount" type="number" min="1" inputmode="numeric" value="${Number(e.amount) || ''}"></div>
      </div>
      <label>誰先付的？</label>
      <select id="editExpPayer">${t.members.map(m => `<option ${e.payer === m ? 'selected' : ''}>${UI.esc(m)}</option>`).join('')}</select>
      <label>備註（選填）</label>
      <input id="editExpNote" type="text" maxlength="80" placeholder="例如：含小費、用信用卡刷" value="${UI.esc(e.note || '')}">
      <label>分類</label>
      <select id="editExpCat">${catOptions(catOf(e))}</select>
      ${PaySync.fieldsHtml('editExp', e.payStatus || 'full', e.paidAmount)}
      ${PaySync.groupOfExpense(e) ? `<div class="pay-link">🏨 連到：${UI.esc(PaySync.labelOf(PaySync.groupOfExpense(e)))}（付款狀態會同步）<button type="button" id="editExpUnlink" class="btn-ghost">解除連結</button></div>` : ''}
      <label class="check-row" style="margin:4px 0 8px"><input type="checkbox" id="editExpTreat" ${e.treat ? 'checked' : ''}> 🎁 這筆是請客，不用分帳</label>
      <div id="editExpPartsWrap">
        <label>誰參與</label>
        <div class="chips" id="editExpParts">${t.members.map(m => {
          const on = e.treat || !e.participants?.length || e.participants.includes(m);
          return `<span class="chip ${on ? 'on' : ''}" data-m="${UI.esc(m)}">${UI.esc(m)}</span>`;
        }).join('')}</div>
      </div>`;
    body.querySelectorAll('#editExpParts .chip').forEach(c => c.onclick = () => c.classList.toggle('on'));
    { const ce = body.querySelector('#editExpCat'); if (e.cat) ce.dataset.touched = '1'; bindCatGuess(body.querySelector('#editExpItem'), ce, e.hotelLink ? { hotelLink: e.hotelLink } : null); }
    PaySync.bindFields(body, 'editExp');
    let unlink = false;
    const ul = body.querySelector('#editExpUnlink');
    if (ul) ul.onclick = () => { unlink = true; ul.closest('.pay-link').innerHTML = '🏨 儲存後會解除跟飯店的連結'; };
    const treat = body.querySelector('#editExpTreat');
    const partsWrap = body.querySelector('#editExpPartsWrap');
    const syncTreat = () => { partsWrap.style.opacity = treat.checked ? '.35' : '1'; };
    treat.onchange = syncTreat;
    syncTreat();
    UI.modal('編輯支出', body, [{
      label: '儲存修改', primary: true,
      onClick: () => {
        const item = body.querySelector('#editExpItem').value.trim();
        const amount = Number(body.querySelector('#editExpAmount').value);
        const isTreat = body.querySelector('#editExpTreat').checked;
        const participants = isTreat ? [] : [...body.querySelectorAll('#editExpParts .chip.on')].map(c => c.dataset.m);
        if (!item) { UI.toast('請輸入項目名稱'); return; }
        if (!amount || amount <= 0) { UI.toast('請輸入大於 0 的金額'); return; }
        if (!isTreat && !participants.length) { UI.toast('請至少選一位參與人，或勾「請客」'); return; }
        e.item = item;
        e.date = body.querySelector('#editExpDate').value || t.startDate;
        e.amount = amount;
        e.payer = body.querySelector('#editExpPayer').value;
        e.treat = isTreat;
        e.participants = participants;
        e.note = body.querySelector('#editExpNote').value.trim();
        const pf = PaySync.readFields(body, 'editExp');
        if (unlink) delete e.hotelLink;
        applyCat(e, body.querySelector('#editExpCat').value);
        PaySync.setExpensePay(e, pf.status);
        if (pf.status === 'part') e.paidAmount = pf.paid;
        Store.touch();
        UI.closeModal();
        renderExpenseList();
        UI.toast('支出已更新');
      }
    }]);
  }

  function renderExpenseList() {
    const t = trip();
    const box = $('expList');
    if (!t.expenses.length) {
      box.innerHTML = '<p class="hint">還沒有任何支出。小技巧：行程頁景點的 ⋯ 選單可以直接「記一筆帳」。</p>';
      $('expSettle').innerHTML = '<p class="hint">加入支出後，這裡會自動算出「誰付給誰多少」</p>';
      $('btnCopySettle').classList.add('hidden');
      if ($('expListSum')) $('expListSum').textContent = '還沒有支出';
      if ($('expSettleSum')) $('expSettleSum').textContent = '';
      renderStats();
      return;
    }
    if ($('expListSum')) $('expListSum').textContent = `${t.expenses.length} 筆・$${t.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0).toLocaleString()}`;
    const ro = Store.isReadonly();
    // v2.1.50 依分類分組（每組可摺疊，記在這台裝置），組內日期從舊到新
    const sorted = [...t.expenses].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const itemHtml = e => `
      <div class="exp-item">
        <div class="e-main">
          <div>${UI.esc(e.item)}</div>
          <div class="e-sub"><span class="cat-tag">${CAT_LABEL[catOf(e)]}</span>${e.date.slice(5).replace('-', '/')}｜${whoTag(e)}</div>
          ${e.note ? `<div class="e-sub e-note">📝 ${UI.esc(e.note)}</div>` : ''}
          ${PaySync.badgeHtml(e) || PaySync.groupOfExpense(e) ? `<div class="e-sub">${PaySync.badgeHtml(e)}${PaySync.groupOfExpense(e) ? ` <span class="pay-linked">🏨 ${UI.esc(PaySync.nightsText(PaySync.groupOfExpense(e).nights))}</span>` : ''}</div>` : ''}
        </div>
        <span class="exp-amt">$${e.amount.toLocaleString()}</span>
        ${ro ? '' : `<button class="btn-outline mini-action" data-edit="${e.id}">✎</button><button class="btn-danger-ghost mini-action" data-del="${e.id}">✕</button>`}
      </div>`;
    const fst = foldState();
    box.innerHTML = EXP_CATS.map(([k, lb]) => {
      const g = sorted.filter(e => catOf(e) === k);
      if (!g.length) return '';
      const sum = g.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      return `<details class="exp-cat" data-cat="${k}"${fst['cat_' + k] ? ' open' : ''}>
        <summary><span class="exp-cat-name">${lb}</span><span class="exp-cat-sum">$${sum.toLocaleString()}</span></summary>
        ${g.map(itemHtml).join('')}</details>`;
    }).join('');
    box.querySelectorAll('details.exp-cat').forEach(d => d.addEventListener('toggle', () => foldSet('cat_' + d.dataset.cat, d.open)));
    box.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editExpense(b.dataset.edit));
    box.querySelectorAll('[data-del]').forEach(b =>
      b.onclick = () => UI.confirm('刪除這筆支出', '確定要刪除嗎？', () => {
        t.expenses = t.expenses.filter(x => x.id !== b.dataset.del);
        Store.touch(); renderExpenseList();
      }));
    renderSettle();
    renderStats();
  }

  function renderSettle() {
    const t = trip();
    const r = Logic.settleExpenses(t.expenses, t.members, t.repays || []);
    const total = t.expenses.reduce((s, e) => s + e.amount, 0);
    const reps = t.repays || [];
    const ro = Store.isReadonly();
    // v2.1.51 表格只算要分的錢：自己付自己用／請客另外列；點成員看怎麼算
    const sv = settleView(t, r);
    // v2.1.52 只留一份清單：以帳款關係為準，依「誰要付錢」分組，進度和按鈕都在這裡
    const ps = payStatus(t, r), $m = n => `$${n.toLocaleString()}`;
    const still = ps.repaid ? '還要給' : '要給', stillGet = ps.repaid ? '還會收到' : '會收到';
    let html = `<p style="margin-bottom:6px">總支出：<b style="color:var(--main)">${$m(total)}</b></p>`;
    if (ps.open === 0) html += ps.repaid ? '<button type="button" class="tr-done-all" id="btnFireworks" title="再放一次煙火">🎉 大家都結清了</button>' : '<p class="hint" style="margin-top:8px">目前大家剛好扯平，不需要轉帳 🎉</p>';
    const groups = payGroups(t, ps);
    const givenText = x => (x.given || x.offset ? `<div class="tr-given">${[x.given ? (x.given > x.total ? `已給 ${$m(x.given)}，比 ${$m(x.total)} 多 ${$m(x.given - x.total)}` : `已給 ${$m(x.given)} / ${$m(x.total)}`) : '', x.offset ? `抵掉 ${$m(x.offset)}` : ''].filter(Boolean).join('｜')}</div>` : '');
    // v2.1.53 上面只留還沒給的；已結清的收成一行
    html += groups.filter(g => g.openRows.length).map(g => `
      <div class="sett-group">
        <div class="sett-head"><b>${UI.esc(g.m)}</b>${g.openRows.length > 1 ? `<span class="sett-sum">一共${still} <b>${$m(g.pay)}</b></span>` : ''}</div>
        ${g.recv.length ? `<div class="sett-note">（${stillGet}${g.recv.map(x => `${UI.esc(x.from)}的 ${$m(x.rem)}`).join('、')}）</div>` : ''}
        ${g.openRows.map(x => `
          <div class="sett-row">
            <div class="sett-top"><span>➜ ${UI.esc(x.to)}${x.refund ? '<span class="tr-refund">（多給了，退回）</span>' : ''}</span><span class="amt">${x.refund ? '要退' : still} ${$m(x.rem)}</span></div>
            ${x.rem < x.total ? `<div class="tr-prog"><i style="width:${Math.round((x.total - x.rem) / x.total * 100)}%"></i></div>` : ''}
            ${givenText(x)}
            ${ro ? '' : `<div class="tr-act"><button type="button" class="btn-outline tr-add" data-i="${ps.rows.indexOf(x)}">＋記一筆已給</button></div>`}
          </div>`).join('')}
      </div>`).join('');
    html += groups.filter(g => !g.openRows.length && g.recv.length).map(g => `<div class="sett-get"><b>${UI.esc(g.m)}</b><span>${stillGet} <b>${$m(g.get)}</b></span></div>`).join('');
    const doneRows = ps.rows.filter(x => !x.rem), allGot = groups.filter(g => g.wasRecv && !g.recv.length);
    if (doneRows.length) html += `<details class="exp-fold sett-done-fold" id="expFoldDone"><summary><span class="sett-done-title">✅ 已結清 ${doneRows.length} 筆</span></summary>
      ${doneRows.map(x => `<div class="sett-row done"><div class="sett-top"><span>${UI.esc(x.from)} ➜ ${UI.esc(x.to)}</span><span class="amt">✅ 已結清</span></div>${givenText(x)}</div>`).join('')}
      ${allGot.length ? `<div class="sett-note sett-allgot">錢都收齊了：${allGot.map(g => UI.esc(g.m)).join('、')}</div>` : ''}</details>`;
    html += `<details class="exp-fold rp-hist" id="expFoldCalc"><summary><span class="rp-hist-title">🧮 看怎麼算的</span></summary>
      <table class="settle-table">
        <tr><th>成員</th><th>幫大家墊付</th><th>自己該出</th><th>收付相減${r.repaid ? '（扣掉已給）' : ''}</th></tr>
        ${sv.map(v => `<tr class="mem-row" data-m="${UI.esc(v.m)}"><td><span class="mem-name">${UI.esc(v.m)}</span> <span class="mem-arrow">▸</span></td><td>${$m(v.paid)}</td>
            <td>${$m(v.due)}</td>
            <td class="mem-net" style="color:${v.net > 0 ? 'var(--ok)' : v.net < 0 ? 'var(--danger)' : 'var(--text-2)'}">${netText(v.net, r.repaid)}${!r.repaid && v.bonus > 0 ? `<div class="mem-bonus">（含進位零頭 $${v.bonus}）</div>` : ''}</td></tr>
          <tr class="mem-det hidden" data-det="${UI.esc(v.m)}"><td colspan="4">${memberDetail(t, v, r, ps)}</td></tr>`).join('')}
      </table>
      <p class="hint mem-tip">👆 點成員名字，可以看每一筆怎麼算</p>
      ${soloLines(sv).map(x => `<p class="solo-line">${UI.esc(x)}</p>`).join('')}</details>`;
    if (reps.length) {
      const sum = reps.reduce((s, x) => s + (Math.round(Number(x.amount)) || 0), 0);
      html += `<details class="exp-fold rp-hist" id="expFoldRepay"><summary><span class="rp-hist-title">🧾 已轉帳紀錄（${reps.length} 筆・$${sum.toLocaleString()}）</span></summary>` +
        reps.slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).map(x => `
          <div class="exp-item rp-item">
            <div class="e-main">
              <div>${UI.esc(x.from)} ➜ ${UI.esc(x.to)}</div>
              <div class="e-sub">${repayTime(x.at)}${x.note ? `｜${UI.esc(x.note)}` : ''}${x.by ? `｜${UI.esc(x.by)} 記` : ''}</div>
            </div>
            <span class="exp-amt">$${(Math.round(Number(x.amount)) || 0).toLocaleString()}</span>
            ${ro ? '' : `<button class="btn-outline mini-action" data-rpedit="${x.id}">✎</button><button class="btn-danger-ghost mini-action" data-rpdel="${x.id}">✕</button>`}
          </div>`).join('') +
        (ro ? '' : `<button type="button" class="btn-ghost tr-add-free" id="btnRepayFree">＋記一筆其他轉帳</button>`) + '</details>';
    }
    html += unpaidHtml();
    $('expSettle').innerHTML = html;
    const box = $('expSettle');
    box.querySelectorAll('.mem-row').forEach(tr => tr.onclick = () => {
      const det = [...box.querySelectorAll('.mem-det')].find(d => d.dataset.det === tr.dataset.m);
      if (!det) return;
      const open = det.classList.toggle('hidden') === false;
      tr.classList.toggle('open', open);
    });
    box.querySelectorAll('.tr-add').forEach(b => b.onclick = () => { const x = ps.rows[Number(b.dataset.i)]; repayDialog({ from: x.from, to: x.to, amount: x.rem, remain: x.rem }); });
    box.querySelectorAll('[data-rpedit]').forEach(b => b.onclick = () => repayDialog(null, b.dataset.rpedit));
    box.querySelectorAll('[data-rpdel]').forEach(b => b.onclick = () => {
      const x = (t.repays || []).find(y => y.id === b.dataset.rpdel);
      if (!x) return;
      UI.confirm('刪除這筆轉帳紀錄', `確定要刪除「${x.from} ➜ ${x.to} $${(Math.round(Number(x.amount)) || 0).toLocaleString()}」嗎？\n刪除後，還要給的金額會加回去。`, () => {
        t.repays = (t.repays || []).filter(y => y.id !== x.id);
        Store.touch(); renderSettle(); UI.toast('已刪除這筆轉帳紀錄');
      });
    });
    if ($('btnRepayFree')) $('btnRepayFree').onclick = () => repayDialog({});
    [['expFoldRepay', 'repay'], ['expFoldCalc', 'calc'], ['expFoldDone', 'done']].forEach(([id, k]) => {
      const fd = $(id);
      if (!fd) return;
      fd.open = !!foldState()[k];
      fd.addEventListener('toggle', () => foldSet(k, fd.open));
    });
    if ($('expSettleSum')) $('expSettleSum').textContent = ps.open ? `💸 ${ps.repaid ? '還有 ' : ''}${ps.open} 筆${ps.repaid ? '沒給' : '要給'}` : (ps.repaid ? '🎉 都結清了' : '大家剛好扯平');
    $('btnCopySettle').classList.remove('hidden');
    if ($('btnFireworks')) $('btnFireworks').onclick = () => UI.fireworks(true);
    celebrate(t, ps);
  }
  // v2.1.53 全部結清放煙火：每台裝置每次結清放一次；又變成沒結清就重新計算
  function celebrate(t, ps) {
    const key = 'mika_fw:' + t.tripId;
    try {
      if (ps.open || !ps.repaid) { localStorage.removeItem(key); return; }
      if ($('page-exp').classList.contains('hidden') || localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch { return; } // 記不住就不自動放，免得每次重畫都放
    UI.fireworks();
  }

  // v2.1.49 轉帳紀錄（分段還錢）：trip.repays = [{id, from, to, amount, at(時間戳), note, by}]
  const pad2 = n => String(n).padStart(2, '0');
  function repayTime(at) {
    const d = new Date(Number(at) || 0);
    if (!Number(at) || isNaN(d)) return '';
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  const localDT = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  function repayDialog(pre, editId) {
    const t = trip();
    if (Store.isReadonly()) return;
    const old = editId ? (t.repays || []).find(x => x.id === editId) : null;
    if (editId && !old) { UI.toast('找不到這筆轉帳紀錄'); return; }
    const v = old || pre || {};
    const ms = t.members || [];
    const from0 = v.from || ms[0] || '', to0 = v.to || ms.find(m => m !== from0) || '';
    const opt = sel => ms.map(m => `<option ${m === sel ? 'selected' : ''}>${UI.esc(m)}</option>`).join('');
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="row-2">
        <div><label>誰給的</label><select id="rpFrom">${opt(from0)}</select></div>
        <div><label>給誰</label><select id="rpTo">${opt(to0)}</select></div>
      </div>
      <label>金額</label>
      <input id="rpAmount" type="number" min="1" inputmode="numeric" value="${v.amount ? Math.round(Number(v.amount)) : ''}">
      ${pre && pre.remain ? `<p class="hint">還要給 $${pre.remain.toLocaleString()}；只給一部分就改成實際金額</p>` : ''}
      <p class="rp-warn hidden" id="rpWarn"></p>
      <label>日期時間</label>
      <input id="rpAt" type="datetime-local" value="${localDT(Number(v.at) || Date.now())}">
      <label>備註（選填）</label>
      <div class="chips" id="rpQuick">${['現金', 'LINE Pay', '轉帳', '街口'].map(q => `<span class="chip" style="cursor:pointer">${q}</span>`).join('')}</div>
      <input id="rpNote" type="text" maxlength="40" placeholder="例如：現金、LINE Pay" value="${UI.esc(v.note || '')}">`;
    const $b = id => body.querySelector('#' + id);
    $b('rpQuick').querySelectorAll('.chip').forEach(c => c.onclick = () => { $b('rpNote').value = c.textContent; });
    const check = () => {
      const a = Number($b('rpAmount').value), w = $b('rpWarn');
      const over = !!(pre && pre.remain && a > pre.remain && $b('rpFrom').value === pre.from && $b('rpTo').value === pre.to);
      w.textContent = over ? `⚠️ 比還要給的多 $${(a - pre.remain).toLocaleString()}；多的會先抵掉其他要給的錢，抵不掉才列成退回` : '';
      w.classList.toggle('hidden', !over);
    };
    ['rpAmount', 'rpFrom', 'rpTo'].forEach(id => { $b(id).addEventListener('input', check); $b(id).addEventListener('change', check); });
    UI.modal(old ? '編輯轉帳紀錄' : '記一筆已給', body, [{
      label: old ? '儲存修改' : '記下來', primary: true,
      onClick: () => {
        const from = $b('rpFrom').value, to = $b('rpTo').value;
        const amount = Math.round(Number($b('rpAmount').value));
        const at = new Date($b('rpAt').value).getTime();
        if (from === to) { UI.toast('給錢的人和收錢的人不能是同一位'); return; }
        if (!amount || amount <= 0) { UI.toast('請輸入大於 0 的金額'); return; }
        const rec = { from, to, amount, at: isNaN(at) ? Date.now() : at, note: $b('rpNote').value.trim() };
        if (old) Object.assign(old, rec);
        else { t.repays = t.repays || []; t.repays.push({ id: Logic.uid(), ...rec, by: Store.getEditor() || '' }); }
        Store.touch();
        UI.closeModal();
        renderSettle();
        UI.toast(old ? '轉帳紀錄已更新' : '已記下這筆轉帳');
      }
    }]);
  }

  // v2.1.35 還沒付清的支出（已刷部分的尾款、未付款、入住前自動扣款、當天現刷）
  function unpaidList() {
    const VERB = { unpaid: '還沒付', part: '尾款', precharge: '入住前自動扣款', onsite: '當天要付' };
    return (trip().expenses || []).map(e => ({ e, rem: PaySync.remainingOf(e) })).filter(x => x.rem > 0)
      .map(({ e, rem }) => ({ label: e.item, rem, payer: e.payer, verb: VERB[PaySync.statusOf(e)] || '還沒付', date: e.date }))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }
  function unpaidHtml() {
    const un = unpaidList();
    if (!un.length) return '';
    return `<div class="unpaid-box"><p class="unpaid-title">⏳ 還沒付清（共 $${un.reduce((s, x) => s + x.rem, 0).toLocaleString()}）</p>` +
      un.map(x => `<div class="unpaid-line"><span>${UI.esc(x.label)}</span><span class="hint">${UI.esc(x.payer)}・${x.verb}</span><b>$${x.rem.toLocaleString()}</b></div>`).join('') +
      '<p class="hint">結算是照每筆的總金額均分；這裡提醒還有哪些錢要付。</p></div>';
  }
  const payFields = pf => (pf.status === 'full' ? {} : { payStatus: pf.status, ...(pf.status === 'part' ? { paidAmount: pf.paid } : {}) });

  // v2.1.51 私帳：自己付、只有自己用（不影響誰付誰）→ 'self'；請客 → 'treat'；要分帳的 → ''
  function soloOf(e, members) {
    if (e.treat) return 'treat';
    const ks = Object.keys(Logic.splitShares(e, members));
    return ks.length === 1 && ks[0] === e.payer ? 'self' : '';
  }
  // 支出明細每筆的「誰付、誰分」標籤
  function whoTag(e) {
    const ms = trip().members || [];
    const k = soloOf(e, ms);
    if (k === 'treat') return `${UI.esc(e.payer)} 請客 <span class="treat-badge">🎁 不分帳</span>`;
    if (k === 'self') return `${UI.esc(e.payer)} 自己付 <span class="solo-badge">🧍 個人</span>`;
    const ps = Object.keys(Logic.splitShares(e, ms));
    if (ps.length === 1) return `${UI.esc(e.payer)} 先付｜${UI.esc(ps[0])} 自己的`;
    return `${UI.esc(e.payer)} 先付｜${ps.length} 人分`;
  }
  // 結算表要顯示的數字：扣掉自己付自己用／請客（結算金額不變）
  function settleView(t, r) {
    const ms = t.members || [], self = {}, treat = {};
    ms.forEach(m => { self[m] = 0; treat[m] = 0; });
    (t.expenses || []).forEach(e => {
      const k = soloOf(e, ms);
      if (k && self[e.payer] !== undefined) (k === 'self' ? self : treat)[e.payer] += Number(e.amount) || 0;
    });
    const bonus = Object.fromEntries((r.bonus || []).map(b => [b.name, b.amt]));
    return ms.map(m => ({ m, paid: Math.round(r.paid[m] - self[m] - treat[m]), due: Math.max(0, r.due[m] - self[m] - treat[m]),
      net: r.left[m], bonus: bonus[m] || 0, self: Math.round(self[m]), treat: Math.round(treat[m]) }));
  }
  const netText = (v, repaid) => v > 0 ? `${repaid ? '還要收' : '收回'} $${v.toLocaleString()}`
    : v < 0 ? `${repaid ? '還要付' : '要付'} $${(-v).toLocaleString()}` : (repaid ? '已結清' : '不用收付');
  function soloLines(sv) {
    const out = [];
    const s = sv.filter(v => v.self), tr = sv.filter(v => v.treat);
    if (s.length) out.push('🧍 自己付自己用（不用分帳）：' + s.map(v => `${v.m} $${v.self.toLocaleString()}`).join('、'));
    if (tr.length) out.push('🎁 請客（不用分帳）：' + tr.map(v => `${v.m} $${v.treat.toLocaleString()}`).join('、'));
    return out;
  }
  // 小數才顯示小數，整數就整數
  const money2 = n => { const x = Math.round(n * 100) / 100; return '$' + x.toLocaleString(undefined, Number.isInteger(x) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  // 點成員展開：墊付了哪幾筆 → 自己該出哪幾筆 → 已轉帳 → 跟誰收、給誰（相抵再點一下才看到）
  function memberDetail(t, v, r, ps) {
    const ms = t.members || [], m = v.m;
    const ex = [...(t.expenses || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const shared = ex.filter(e => !soloOf(e, ms));
    const dt = e => String(e.date || '').slice(5).replace('-', '/');
    const paidL = shared.filter(e => e.payer === m);
    const oweL = shared.map(e => ({ e, ps: Object.keys(Logic.splitShares(e, ms)), sh: Logic.splitShares(e, ms)[m] })).filter(x => x.sh);
    const oweSum = oweL.reduce((s, x) => s + x.sh, 0);
    // v2.1.54 三層：標題（藍、金額靠右）→ 內容（縮排、灰）→ 小計（短線、黑字）；最後一區是答案
    const n = x => `$${x.toLocaleString()}`, E = UI.esc;
    const blk = (title, amt, inner, cls) => `<div class="md-blk${cls ? ' ' + cls : ''}"><div class="md-head"><span>${title}</span><b>${amt}</b></div>${inner}</div>`;
    const li = (a, sub, b) => `<div class="md-item"><span>${a}${sub ? `<small>${sub}</small>` : ''}</span><b>${b}</b></div>`;
    const base = v.paid - v.due + (v.bonus || 0), reps = memberRepays(t, v, base);
    const bonusTxt = v.bonus > 0 ? `，含進位零頭 ${n(v.bonus)}` : '';
    let h = blk('💳 幫大家墊付', n(v.paid), paidL.length
      ? paidL.map(e => li(`${dt(e)} ${E(e.item)}`, `${Object.keys(Logic.splitShares(e, ms)).map(E).join('、')} 分`, n(Number(e.amount) || 0))).join('')
      : '<div class="md-tip">沒有幫大家付過</div>');
    let own = oweL.length ? oweL.map(x => li(`${dt(x.e)} ${E(x.e.item)}`,
      [x.ps.length > 1 ? `${n(Number(x.e.amount) || 0)} ÷ ${x.ps.length}` : '', x.e.payer !== m ? `${E(x.e.payer)} 付` : ''].filter(Boolean).join('，'), money2(x.sh))).join('') : '<div class="md-tip">沒有要分的支出</div>';
    if (Math.abs(oweSum - Math.round(oweSum)) > 0.004) own += `<div class="md-tip">加起來 ${money2(oweSum)}，進位成 ${n(v.due)}</div>`;
    const calc = v.paid ? `墊付 ${n(v.paid)} − 該出 ${n(v.due)}${bonusTxt}` : '';
    if (reps) own += `<div class="md-sub"><span>${base < 0 ? '原本要付' : base > 0 ? '原本要收' : '原本不用收付'}${calc ? `<small>${calc}</small>` : ''}</span><b>${n(Math.abs(base))}</b></div>`;
    h += blk('🧾 自己該出', n(v.due), own) + (reps ? blk('💸 已轉帳', reps.sum, reps.html) : '');
    const word = v.net ? `${r.repaid ? '還要' : '要'}${v.net > 0 ? '收' : '付'}` : r.repaid ? '✅ 已結清' : '不用收付';
    h += blk(word, v.net ? n(Math.abs(v.net)) : '', (!reps && calc ? `<div class="md-tip">${calc}</div>` : '') + memberPairs(t, v, r, ps), `md-final ${v.net < 0 ? 'pay' : 'get'}`);
    if (v.self) h += `<div class="md-tip md-extra">另外自己付自己用 ${n(v.self)}（不用分帳）</div>`;
    if (v.treat) h += `<div class="md-tip md-extra">另外請客 ${n(v.treat)}（不用分帳）</div>`;
    return `<div class="md-box">${h}</div>`;
  }

  // v2.1.52 結算結果唯一的清單：帳款關係扣掉已轉帳
  const payPairs = (t, r) => Logic.pairDebts(t.expenses || [], t.members || [], r.netMap);
  const payStatus = (t, r) => Logic.pairStatus(payPairs(t, r), t.repays || [], t.members || []);
  // 依成員分組：要付給誰（rows）、會收到誰的（recv）
  function payGroups(t, ps) {
    return (t.members || []).map(m => {
      const rows = ps.rows.filter(x => x.from === m), recv = ps.rows.filter(x => x.to === m && x.rem > 0);
      const openRows = rows.filter(x => x.rem > 0);
      return { m, rows, recv, openRows, pay: openRows.reduce((s, x) => s + x.rem, 0), get: recv.reduce((s, x) => s + x.rem, 0), wasRecv: ps.rows.some(x => x.to === m) };
    });
  }
  // 明細：這個人給出去、收到的轉帳（只看不改；要改到「已轉帳紀錄」）
  // 正負跟著這個人的方向：原本要付的人，給出去是「−」；原本要收的人，收到是「−」
  function memberRepays(t, v, base) {
    const ms = t.members || [], m = v.m, amt = x => Math.round(Number(x.amount)) || 0;
    const list = (t.repays || []).filter(x => (x.from === m || x.to === m) && x.from !== x.to && ms.includes(x.from) && ms.includes(x.to) && amt(x) > 0)
      .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
    if (!list.length) return null;
    const val = x => amt(x) * ((x.from === m) === (base < 0) ? -1 : 1), show = x => `${x < 0 ? '−' : x > 0 ? '＋' : ''}$${Math.abs(x).toLocaleString()}`;
    return {
      sum: show(list.reduce((s, x) => s + val(x), 0)),
      html: list.map(x => `<div class="md-item"><span>${repayTime(x.at).slice(5, 10)} ${x.from === m ? `給${UI.esc(x.to)}` : `${UI.esc(x.from)}給的`}${x.note ? `<small>${UI.esc(x.note)}</small>` : ''}</span><b>${show(val(x))}</b></div>`).join('')
    };
  }
  // 明細：剩下的錢要跟誰收、給誰；有相抵或已轉帳的可以點開看算式
  function memberPairs(t, v, r, ps) {
    const n = x => x.toLocaleString(), E = UI.esc, m = v.m;
    const book = Logic.pairBook(payPairs(t, r), ps, t.repays || [], m, t.members || []);
    if (!book.length) return '';
    const still = ps.repaid ? '還' : '', rank = x => (x.rem < 0 ? 0 : x.rem > 0 ? 1 : 2);
    book.sort((a, b) => rank(a) - rank(b) || Math.abs(b.rem) - Math.abs(a.rem));
    // 又要收又要給的人：方向相反的那幾筆標「−」，下面留一行算式；只收或只給的不用
    const open = book.filter(x => x.rem), dir = v.net < 0 ? 1 : -1, mixed = open.some(x => x.rem * dir < 0);
    let h = book.map(x => {
      const o = E(x.other), give = x.rem > 0 || (!x.rem && x.theirs >= x.mine), k = give ? 1 : -1; // k：讓算式結果是正的
      const name = !x.rem ? `跟${o}` : give ? (x.refund ? `退給${o}（多給的）` : `給${o}`) : `跟${o}收${x.refund ? '回（多給的）' : ''}`;
      const val = x.rem ? `${x.rem * dir < 0 ? '−' : ''}$${n(Math.abs(x.rem))}` : '✅ 已結清';
      const parts = [[`${o}幫${E(m)}付`, x.theirs * k], [`${E(m)}幫${o}付`, -x.mine * k], [`${E(m)}已給${o}`, -x.gave * k], [`${o}已給${E(m)}`, x.got * k]]
        .filter(p => p[1]).sort((a, b) => (b[1] > 0) - (a[1] > 0));
      if (x.offset) parts.push(['跟其他人的帳互抵', -x.offset * k]);
      if (parts.length < 2) return `<div class="md-item"><span>${name}</span><b>${val}</b></div>`;
      return `<details class="md-pair"><summary class="md-item"><span>${name} <i class="md-pair-arrow">▸</i></span><b>${val}</b></summary><div class="md-pair-calc">`
        + parts.map((p, i) => `<div class="md-item"><span>${p[0]}</span><b>${p[1] < 0 ? '−' : i ? '＋' : ''}$${n(Math.abs(p[1]))}</b></div>`).join('')
        + `<div class="md-item md-pair-end"><span>＝ ${x.rem ? `${still}要${give ? '給' : '收'}` : '剛好結清'}</span><b>$${n(Math.abs(x.rem))}</b></div></div></details>`;
    }).join('');
    if (mixed) {
      const ord = [...open].sort((a, b) => b.rem * dir - a.rem * dir);
      h += `<div class="md-tip">${ord.map((x, i) => `${x.rem * dir < 0 ? '− ' : i ? '＋ ' : ''}${n(Math.abs(x.rem))}`).join(' ')} ＝ ${n(Math.abs(v.net))}</div>`;
    }
    return h;
  }

  // v2.1.52 訊息精簡：只講誰要給誰、每人花費，其他點網址看
  function copySettle() {
    const t = trip();
    const r = Logic.settleExpenses(t.expenses, t.members, t.repays || []);
    const ps = payStatus(t, r), $m = n => `$${n.toLocaleString()}`;
    const total = t.expenses.reduce((s, e) => s + e.amount, 0);
    let txt = `【${t.name}】分帳結算\n總支出 ${$m(total)}\n\n`;
    if (!ps.open) txt += ps.repaid ? '🎉 大家都結清了' : '大家剛好扯平，不用轉帳 🎉';
    else txt += payGroups(t, ps).filter(g => g.openRows.length).map(g => {
      const norm = g.openRows.filter(x => !x.refund), back = g.openRows.filter(x => x.refund), out = [];
      if (norm.length) out.push(`${g.m} ${ps.repaid ? '還要給' : '要給'}：${norm.map(x => `${x.to} ${$m(x.rem)}${x.given ? `（已給 ${$m(x.given)}）` : ''}`).join('、')}`);
      if (back.length) out.push(`${g.m} 要退回：${back.map(x => `${x.to} ${$m(x.rem)}`).join('、')}`);
      return out.join('\n');
    }).join('\n');
    const st = costStats();
    if (st.rows.length) txt += '\n\n每人花費：' + st.members.map(m => `${m} ${$m(Math.round(st.final[m]))}`).join('｜');
    if (t.viewCode) txt += `\n\n👀 明細（僅檢視）：\n${shareLink(t.viewCode)}&page=exp`;
    UI.copy(txt, '結算結果已複製，可以貼到群組裡');
  }

  // ================= 下載資源 =================
  // 依類別整理的通用旅遊打包清單（不含個人化細節；使用者自行增減）
  const packingTemplate = [
    { cat: '🛂 重要證件', items: ['護照（出國）', '身分證／健保卡', '駕照', '機票／車票', '簽證（如需要）', '旅遊保險證明', '訂房與票券憑證'] },
    { cat: '💳 錢包', items: ['信用卡', '現金與零錢', '交通卡'] },
    { cat: '🔌 3C 電子', items: ['手機', '充電線與充電器', '行動電源', '萬用轉接插頭', '延長線', '相機／記憶卡', '耳機'] },
    { cat: '📱 手機 App', items: ['地圖／導航', '訂房 App', '叫車 App', '大眾運輸／票務 App', '翻譯 App'] },
    { cat: '👕 衣物', items: ['上衣', '褲子／裙子', '外套', '保暖衣物', '睡衣', '帽子'] },
    { cat: '🩲 貼身衣物', items: ['內衣褲', '襪子', '泳衣'] },
    { cat: '🧴 盥洗保養', items: ['牙刷牙膏', '洗面乳', '洗髮／潤髮', '沐浴乳', '身體乳液', '卸妝用品', '毛巾', '梳子'] },
    { cat: '💄 化妝／防曬', items: ['防曬乳', '底妝／隔離', '護唇膏', '面膜', '個人彩妝'] },
    { cat: '💊 藥品', items: ['個人常用藥', '感冒藥', '止痛藥', '暈車藥', '腸胃藥', 'OK 繃', '防蚊液'] },
    { cat: '🧻 衛生用品', items: ['生理用品', '面紙／濕紙巾', '口罩', '牙線', '乾洗手'] },
    { cat: '🧳 生活用品', items: ['洗衣袋／洗衣片', '摺疊購物袋', '密封夾鏈袋', '雨傘／雨衣', '水壺', '小型行李秤'] },
    { cat: '✈️ 機上用品', items: ['頸枕', '眼罩', '耳塞', '拖鞋', '薄外套'] },
    { cat: '👶 親子／長輩（視需要）', items: ['奶粉／副食品', '尿布', '兒童藥品', '推車／揹巾', '長輩慢性病藥'] }
  ];

  const xmlEsc = v => String(v ?? '').replace(/[<>&"']/g,
    c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
  const textEsc = v => UI.esc(v ?? '');
  const dateLabel = iso => iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '';
  const transportLabel = v => ({ driving: '開車', transit: '大眾運輸', walking: '走路' }[v] || v || '');
  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    downloadBlob(filename, blob);
  }
  function downloadBlob(filename, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const MEAL_LABELS = { breakfast: '🍳 早餐', lunch: '🍜 午餐', dinner: '🍽 晚餐', snack: '🍡 點心' };
  const stayMealNote = (d, pos) => {
    const m = Itin.stayMealsOf(d, pos);
    return m.length ? '在此用餐：' + m.map(x => MEAL_LABELS[x] || x).join('、') : '';
  };
  const dayTransportText = d => ({ driving: '🚗 開車', transit: '🚇 大眾運輸', walking: '🚶 走路' }[Itin.dayTransportOf(d)] || '');
  function dayRows(d) {
    const t = trip();
    const rows = [];
    const list = Itin.spotsOfDay(d);
    const sp = Itin.startHotel(d);
    const ep = Itin.endHotel(d);
    const legs = Itin.legsForDay(d);
    const mode = dayTransportText(d);
    const legName = min => `${mode}｜車程約 ${Logic.fmtDur(min)}`;
    // v2.1.27 航班：抵達航班 → 先列「搭機前」（出發地、到機場、航班），再從抵達機場開始
    const arrF = Flights.of(d, 'arrive'), depF = Flights.of(d, 'depart');
    const flightRow = f => ({ type: '航班', name: `${[f.airline, f.flightNo].filter(Boolean).join(' ') || '航班'}｜${f.depTime} ${f.depAirport.name} 起飛 → ${f.arrTime} ${f.arrAirport.name} 抵達${Flights.tz(f)}`, address: '', note: `提早 ${Logic.fmtDur(f.checkinMin)} 報到｜出關約 ${Logic.fmtDur(f.clearMin)}${f.note ? '｜' + f.note : ''}` });
    const groundRow = (f, from, to, label) => ({ type: '路程', name: `${label}約 ${Logic.fmtDur(Flights.groundMin(f, from, to, Itin.dayTransportOf(d)))}`, address: '', note: '' });
    if (Flights.isComplete(arrF)) {
      const o = Itin.baseStartPoint(d);
      if (o) { rows.push({ type: o.kind === 'meet' ? '集合地' : '住宿出發', name: o.p.name, address: o.p.address || '', note: '搭機前出發', photo: o.p.photo || '' }); rows.push(groundRow(arrF, o.p, arrF.depAirport, '到機場')); }
      rows.push(flightRow(arrF));
      rows.push({ type: '機場', name: arrF.arrAirport.name, address: arrF.arrAirport.address || '', note: `${Itin.dayStartOf(d)} 出關後出發` });
    } else if (d === 1 && t.meetPoint) rows.push({ type: '集合地', name: t.meetPoint.name, address: t.meetPoint.address || '', note: '', photo: t.meetPoint.photo || '' });
    else if (sp) rows.push({ type: (Itin.startPoint(d) || {}).kind === 'start' ? '出發地' : '住宿出發', name: sp.name, address: sp.address || '', note: [HotelPoll.isConfirmedHotel(sp) ? '✅ 已確定' : '', stayMealNote(d, 'start')].filter(Boolean).join('｜'), photo: sp.photo || '' });
    const shouldShowEmptyLeg = !list.length && sp && ep && sp !== ep && legs[0] > 0 &&
      ((d === 1 && t.meetPoint) || (d === Store.days() && t.endPoint));
    if (shouldShowEmptyLeg) rows.push({ type: '路程', name: legName(legs[0]), address: '', note: '' });
    list.forEach((s, i) => {
      if (legs[i] > 0) rows.push({ type: '路程', name: legName(legs[i]), address: '', note: '' });
      const mealLbl = MEAL_LABELS[s.meal];
      const rowType = mealLbl || (s.source === 'restaurant' || s.source === 'custom-food' ? '美食' : '景點');
      rows.push({ type: rowType, name: s.name, address: s.address || '', note: s.note || '', photo: s.photo || '' });
    });
    const epType = ep && Flights.isComplete(depF) ? '機場' : (ep === t.endPoint ? '解散地' : '住宿');
    const epNote = ep && Flights.isComplete(depF) ? `${Itin.dayEndOf(d)} 前報到` : [HotelPoll.isConfirmedHotel(ep) ? '✅ 已確定' : '', ep && ep.note, stayMealNote(d, 'end')].filter(Boolean).join('｜');
    if (list.length && ep) {
      if (legs[list.length] > 0) rows.push({ type: '路程', name: legName(legs[list.length]), address: '', note: '' });
      rows.push({ type: epType, name: ep.name, address: ep.address || '', note: epNote, photo: ep.photo || '' });
    } else if (!list.length && ep && ep !== sp) {
      rows.push({ type: epType, name: ep.name, address: ep.address || '', note: epNote, photo: ep.photo || '' });
    }
    // 起飛航班 → 列出航班，以及下機後到解散地／當晚飯店
    if (Flights.isComplete(depF)) {
      rows.push(flightRow(depF));
      const dest = Itin.baseEndPoint(d);
      if (dest) { rows.push(groundRow(depF, depF.arrAirport, dest.p, '到目的地')); rows.push({ type: dest.kind === 'end' ? '解散地' : '住宿', name: dest.p.name, address: dest.p.address || '', note: stayMealNote(d, 'end'), photo: dest.p.photo || '' }); }
    }
    return rows;
  }
  function sheetXml(name, rows) {
    const body = rows.map(row => `<Row>${row.map(v =>
      `<Cell><Data ss:Type="${typeof v === 'number' ? 'Number' : 'String'}">${xmlEsc(v)}</Data></Cell>`).join('')}</Row>`).join('');
    return `<Worksheet ss:Name="${xmlEsc(name)}"><Table>${body}</Table></Worksheet>`;
  }
  function excelWorkbook() {
    const t = trip();
    const days = Store.days();
    const overview = [
      ['項目', '內容'],
      ['行程名稱', t.name],
      ['日期', `${t.startDate} ~ ${t.endDate}`],
      ['天數', `${days} 天 ${Math.max(days - 1, 0)} 夜`],
      ['交通方式', transportLabel(t.transport)],
      ['每日時間', `${t.dayStart} ~ ${t.dayEnd}`],
      ['建立者 Email', t.creatorEmail || '']
    ];
    const itinerary = [['天數', '日期', '類型', '名稱', '地址', '備註']];
    for (let d = 1; d <= days; d++) {
      dayRows(d).forEach(r => itinerary.push([`第 ${d} 天${themeTxt(d, true)}`, Store.dateOfDay(d), r.type, r.name, r.address, r.note]));
    }
    const hotels = [['晚別', '名稱', '地址', '付款狀態', '備註', '平日價', '假日價']];
    (t.hotels || []).sort((a, b) => Number(a.night) - Number(b.night)).forEach(h =>
      hotels.push([`第 ${Number(h.night) + 1} 晚`, h.name, h.address || '', UI.PAY_LABELS[h.pay] || '', h.note || '', h.priceWeekday || '', h.priceWeekend || '']));
    const spots = [['天數', '順序', '名稱', '地址', '停留分鐘', '必去', '備註']];

    (t.spots || []).sort((a, b) => (a.day || 0) - (b.day || 0) || (a.order || 0) - (b.order || 0)).forEach(s =>
      spots.push([s.backup ? '⭐ 備選' : s.day ? `第 ${s.day} 天` : '未排', Number(s.order) + 1, s.name, s.address || '', s.stayMin || '', s.must ? '是' : '', s.note || '']));
    const expenses = [['日期', '項目', '分類', '金額', '付款人', '請客', '參與人', '備註', '付款狀態', '已付金額']];
    (t.expenses || []).forEach(e => expenses.push([e.date, e.item, CAT_LABEL[catOf(e)], Number(e.amount) || 0, e.payer, e.treat ? '是' : '', (e.participants || []).join('、'), e.note || '', UI.PAY_LABELS[PaySync.statusOf(e)], PaySync.statusOf(e) === 'part' ? Number(e.paidAmount) || 0 : '']));
    const stats = statsRows();
    const sr = Logic.settleExpenses(t.expenses || [], t.members || [], t.repays || []);
    const settle = settleSheetRows(t, sr);
    repayRows(t).forEach(r => settle.push(r));
    const packing = [['分類', '物品', '已準備']];
    packingTemplate.forEach(g => g.items.forEach(i => packing.push([g.cat, i, '□'])));
    return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${sheetXml('行程總覽', overview)}
${sheetXml('每日行程', itinerary)}
${sheetXml('住宿資訊', hotels)}
${sheetXml('景點清單', spots)}
${sheetXml('支出明細', expenses)}
${sheetXml('分帳結算', settle)}
${sheetXml('費用統計', stats)}
${sheetXml('攜帶清單', packing)}
</Workbook>`;
  }
  function excelSheets() {
    const t = trip();
    const days = Store.days();
    const overview = [
      ['欄位', '內容'],
      ['行程名稱', t.name],
      ['日期', `${t.startDate} ~ ${t.endDate}`],
      ['天數', `${days} 天 ${Math.max(days - 1, 0)} 晚`],
      ['交通方式', transportLabel(t.transport)],
      ['每日時間', `${t.dayStart} ~ ${t.dayEnd}`],
      ['建立者 Email', t.creatorEmail || '']
    ];
    const itinerary = [['天數', '日期', '類型', '名稱', '地址', '備註']];
    for (let d = 1; d <= days; d++) {
      dayRows(d).forEach(r => itinerary.push([`第 ${d} 天${themeTxt(d, true)}`, Store.dateOfDay(d), r.type, r.name, r.address, r.note]));
    }
    const hotels = [['夜晚', '名稱', '地址', '付款狀態', '備註', '平日價格', '假日價格']];
    (t.hotels || []).slice().sort((a, b) => Number(a.night) - Number(b.night)).forEach(h =>
      hotels.push([`第 ${Number(h.night) + 1} 晚`, h.name, h.address || '', UI.PAY_LABELS[h.pay] || '', h.note || '', Number(h.priceWeekday) || '', Number(h.priceWeekend) || '']));
    const spots = [['天數', '順序', '名稱', '餐別', '地址', '停留分鐘', '必去', '備註']];

    (t.spots || []).slice().sort((a, b) => (a.day || 0) - (b.day || 0) || (a.order || 0) - (b.order || 0)).forEach(s =>
      spots.push([s.backup ? '⭐ 備選' : s.day ? `第 ${s.day} 天` : '未排', Number(s.order) + 1, s.name, MEAL_LABELS[s.meal] || '', s.address || '', Number(s.stayMin) || '', s.must ? '是' : '', s.note || '']));
    const expenses = [['日期', '項目', '分類', '金額', '付款人', '不分帳', '分帳成員', '備註', '付款狀態', '已付金額']];
    (t.expenses || []).forEach(e => expenses.push([e.date, e.item, CAT_LABEL[catOf(e)], Number(e.amount) || 0, e.payer, e.treat ? '是' : '', (e.participants || []).join('、'), e.note || '', UI.PAY_LABELS[PaySync.statusOf(e)], PaySync.statusOf(e) === 'part' ? Number(e.paidAmount) || 0 : '']));
    const sr = Logic.settleExpenses(t.expenses || [], t.members || [], t.repays || []);
    const settle = settleSheetRows(t, sr);
    repayRows(t).forEach(r => settle.push(r));
    const packing = [['分類', '物品', '確認']];
    packingTemplate.forEach(g => g.items.forEach(i => packing.push([g.cat, i, '□'])));
    return [
      { name: '行程總覽', rows: overview },
      { name: '每日行程', rows: itinerary },
      { name: '住宿資訊', rows: hotels },
      { name: '景點清單', rows: spots },
      { name: '支出明細', rows: expenses },
      { name: '結算表', rows: settle },
      { name: '費用統計', rows: statsRows() },
      { name: '攜帶清單', rows: packing }
    ];
  }
  // v2.1.52 結算表：先列誰要給誰，再列怎麼算的（收付相減欄：正＝收回、負＝要付）
  function settleSheetRows(t, sr) {
    const ps = payStatus(t, sr), sv = settleView(t, sr);
    const formulas = payPairs(t, sr).filter(p => p.amount || p.fromOwes);
    return [['付款人', '收款人', '要給', '已給', '抵掉', '還要給', '備註']]
      .concat(ps.rows.map(x => [x.from, x.to, x.total, x.given || '', x.offset || '', x.rem, x.refund ? '多給了，退回' : x.rem ? '' : '已結清']))
      .concat([[], ['怎麼算的：每個人'], ['成員', '幫大家墊付', '自己該出', sr.repaid ? '收付相減（扣掉已給）' : '收付相減', '自己付自己用（不分帳）', '請客（不分帳）']])
      .concat(sv.map(v => [v.m, v.paid, v.due, v.net, v.self || '', v.treat || '']))
      .concat(formulas.length ? [[], ['怎麼算的：兩兩之間'], ['付款人', '收款人', '付款人欠', '收款人欠', '要給']].concat(formulas.map(p => [p.from, p.to, p.fromOwes, p.toOwes, p.amount])) : []);
  }
  function repayRows(t) {
    const reps = (t.repays || []).slice().sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
    if (!reps.length) return [];
    return [[], ['已轉帳紀錄'], ['時間', '誰給的', '給誰', '金額', '備註', '記錄人']]
      .concat(reps.map(x => [repayTime(x.at), x.from, x.to, Math.round(Number(x.amount)) || 0, x.note || '', x.by || '']));
  }
  // 費用統計（Excel 用）：大項目 × 每個人，最後一列最終花費
  function statsRows() {
    const st = costStats();
    const rows = [['項目', ...st.members, '合計']];
    st.rows.forEach(r => rows.push([r.label, ...st.members.map(m => Math.round(r.by[m])), Math.round(r.total)]));
    rows.push(['最終花費', ...st.members.map(m => Math.round(st.final[m])), Math.round(st.total)]);
    return rows;
  }
  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const enc = new TextEncoder();
  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    return table;
  })();
  function bytes(s) { return enc.encode(String(s)); }
  function u16(n) { return new Uint8Array([n & 255, (n >>> 8) & 255]); }
  function u32(n) { return new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]); }
  function concatBytes(parts) {
    const len = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(len);
    let pos = 0;
    parts.forEach(p => { out.set(p, pos); pos += p.length; });
    return out;
  }
  function crc32Bytes(data) {
    let crc = 0xFFFFFFFF;
    for (const b of data) crc = CRC32_TABLE[(crc ^ b) & 255] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function dosStamp(d = new Date()) {
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time, date };
  }
  function zipStore(files, type) {
    const localParts = [];
    const centralParts = [];
    const stamp = dosStamp();
    let offset = 0;
    files.forEach(file => {
      const nameBytes = bytes(file.name.replace(/\\/g, '/'));
      const dataBytes = bytes(file.data);
      const crc = crc32Bytes(dataBytes);
      const local = concatBytes([
        u32(0x04034b50), u16(20), u16(0), u16(0), u16(stamp.time), u16(stamp.date),
        u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0),
        nameBytes, dataBytes
      ]);
      const central = concatBytes([
        u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(stamp.time), u16(stamp.date),
        u32(crc), u32(dataBytes.length), u32(dataBytes.length), u16(nameBytes.length), u16(0),
        u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes
      ]);
      localParts.push(local);
      centralParts.push(central);
      offset += local.length;
    });
    const centralOffset = offset;
    const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
    const end = concatBytes([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(centralSize), u32(centralOffset), u16(0)
    ]);
    return new Blob([...localParts, ...centralParts, end], { type });
  }
  function colName(n) {
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }
  function visibleLen(v) {
    return String(v ?? '').split('').reduce((sum, ch) => sum + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
  }
  function worksheetXml(rows) {
    const cols = Math.max(1, ...rows.map(r => r.length));
    const widths = Array.from({ length: cols }, (_, c) =>
      Math.min(48, Math.max(10, Math.max(...rows.map(r => visibleLen(r[c]))) + 2)));
    const colsXml = `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
    const body = rows.map((row, rIdx) => `<row r="${rIdx + 1}">` + row.map((v, cIdx) => {
      const ref = `${colName(cIdx + 1)}${rIdx + 1}`;
      const style = rIdx === 0 ? ' s="1"' : '';
      if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"${style}><v>${v}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${style}><is><t>${xmlEsc(v)}</t></is></c>`;
    }).join('') + '</row>').join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${colsXml}<sheetData>${body}</sheetData></worksheet>`;
  }
  // ================= 加入日曆（.ics，整趟行程一個全天事件） =================
  // iCalendar TEXT 欄位跳脫（RFC 5545；跟 HTML escape / Excel XML escape 是不同規則）
  const icsEsc = v => String(v ?? '')
    .replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const icsDateStamp = iso => iso.replace(/-/g, ''); // 'YYYY-MM-DD' -> 'YYYYMMDD'
  function icsDayAfter(iso) {
    const d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }
  function icsBlob() {
    const t = trip();
    const days = Store.days();
    const url = shareLink(t.viewCode); // 唯讀連結：加入自己日曆用，讀取即可
    const desc = `${t.name}\n${t.startDate} ~ ${t.endDate}（共 ${days} 天）\n\n查看完整行程：${url}`;
    const now = new Date();
    const dtstamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}T${String(now.getUTCHours()).padStart(2, '0')}${String(now.getUTCMinutes()).padStart(2, '0')}${String(now.getUTCSeconds()).padStart(2, '0')}Z`;
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mika Travel Plan//ICS Export//ZH-TW', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${t.tripId}@mika-travel-plan`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${icsDateStamp(t.startDate)}`,
      `DTEND;VALUE=DATE:${icsDayAfter(t.endDate)}`, // RFC5545 全天事件結束日「不含」，故 +1 天
      `SUMMARY:${icsEsc(t.name)}`,
      `DESCRIPTION:${icsEsc(desc)}`,
      `URL:${url}`,
      'END:VEVENT', 'END:VCALENDAR'
    ];
    return new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  }
  function icsFilename() {
    const name = (trip().name || '旅遊行程').replace(/[\\/:*?"<>|]/g, '_');
    return `${name}.ics`;
  }

  function xlsxBlob() {
    const sheets = excelSheets();
    const sheetOverrides = sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
    const workbookSheets = sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
    const sheetRels = sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetOverrides}</Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookSheets}</sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetRels}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Microsoft JhengHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft JhengHei"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFA9805B"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>` },
      ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: worksheetXml(s.rows) }))
    ];
    return zipStore(files, XLSX_MIME);
  }
  // v2.1.28：PDF 裡航班資訊很重要 → 深藍底白字；機場列淺藍底。列印時也保留底色（print-color-adjust）
  const printRowClass = type => (type === '航班' ? 'flight' : type === '機場' ? 'airport' : '');
  const PRINT_FLIGHT_CSS = `body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
tr.flight td{background:#003F60;color:#fff;border-top:2px solid #003F60}
tr.flight td b{color:#fff;font-size:1.05em}
tr.flight .type{color:#FFD27A}
tr.flight .addr,tr.flight .note{color:#DCE6F2}
tr.airport td{background:#EAF1FA}
tr.airport .type{color:#004D73}`;
  // v2.1.29：每一天用不同深淺的主色底區分；「第 N 天」標題列放大、深色底白字、左右置中；
  // 表格內容上下置中；只用主色（奶茶棕）的深淺，不加其他顏色
  const PRINT_DAY_CSS = `.day{border:none!important;border-radius:10px;overflow:hidden;padding:0!important;box-shadow:none!important}
.day:nth-of-type(odd){background:#F7FAFD}
.day:nth-of-type(even){background:#E6F0F7}
.day h2{margin:0!important;padding:12px;text-align:center;font-size:24px!important;font-weight:800;letter-spacing:2px;color:#fff!important;background:#006599}
.day:nth-of-type(even) h2{background:#004D73}
.day h2 span{color:#DCEBF5!important;font-size:15px!important;letter-spacing:0}
.day table{margin:0}
.day td{vertical-align:middle!important;border-top:1px solid rgba(122,90,62,.22)}
.day tr:first-child td{border-top:none}
.day .type{padding-left:14px}`;
  function printableHtml() {
    const t = trip();
    const daySections = Array.from({ length: Store.days() }, (_, i) => {
      const d = i + 1;
      const rows = dayRows(d).map(r => `
        <tr class="${printRowClass(r.type)}">
          <td class="type">${r.type === '航班' ? '✈️ 航班' : textEsc(r.type)}</td>
          <td><b>${textEsc(r.name)}</b>${r.address ? `<div class="addr">${textEsc(r.address)}</div>` : ''}${r.note ? `<div class="note">${textEsc(r.note)}</div>` : ''}</td>
        </tr>`).join('');
      return `<section class="day"><h2>第 ${d} 天 ${dateLabel(Store.dateOfDay(d))}${themeTxt(d)}</h2><table>${rows || '<tr><td colspan="2">尚無安排</td></tr>'}</table></section>`;
    }).join('');
    return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><title>${textEsc(t.name)} 每日行程</title>
<style>
body{font-family:"Microsoft JhengHei",sans-serif;color:#14293A;background:#F4F7FA;margin:0;padding:24px}
h1{margin:0 0 8px;color:#004D73}.meta{color:#617587;margin-bottom:18px}.day{page-break-inside:avoid;background:#fff;border-radius:12px;padding:16px;margin:0 0 16px;box-shadow:0 2px 10px #DDE7EF}
h2{margin:0 0 10px;color:#006599}table{width:100%;border-collapse:collapse}td{border-top:1px solid #DDE7EF;padding:10px;vertical-align:top}.type{width:90px;color:#006599;font-weight:700}.addr,.note{color:#617587;font-size:14px;margin-top:3px}
@media print{body{background:#fff;padding:0}.day{box-shadow:none;border:1px solid #ddd}}
${PRINT_FLIGHT_CSS}
${PRINT_DAY_CSS}
</style></head><body><h1>${textEsc(t.name)}</h1><div class="meta">${t.startDate} ~ ${t.endDate}｜${transportLabel(t.transport)}</div>${daySections}</body></html>`;
  }
  function printableDailyHtml() {
    const t = trip();
    const daySections = Array.from({ length: Store.days() }, (_, i) => {
      const d = i + 1;
      const rows = dayRows(d).map(r => `
        <tr class="${printRowClass(r.type)}">
          <td class="type">${r.type === '航班' ? '✈️ 航班' : textEsc(r.type)}</td>
          <td><b>${textEsc(r.name)}</b>${r.address ? `<div class="addr">${textEsc(r.address)}</div>` : ''}${r.note ? `<div class="note">${textEsc(r.note)}</div>` : ''}</td>
          <td class="pic">${r.photo ? `<img src="${textEsc(r.photo)}" alt="" onerror="this.remove()" onload="if(this.naturalWidth<=120)this.remove()">` : ''}</td>
        </tr>`).join('');
      return `<section class="day"><h2>第 ${d} 天 ${dateLabel(Store.dateOfDay(d))}${themeTxt(d)} <span style="font-weight:400;color:#617587;font-size:15px">・${textEsc(dayTransportText(d))}</span></h2><table>${rows || '<tr><td colspan="3">尚未安排內容</td></tr>'}</table></section>`;
    }).join('') + (() => { // v2.1.36 ⭐ 備選景點（沒排進行程，有空再去）
      const bk = (t.spots || []).filter(s => s.backup);
      return bk.length ? `<section class="day"><h2>⭐ 備選景點</h2><table>${bk.map(s => `<tr><td class="type">備選</td><td>${textEsc(s.name)}${s.address ? `<div class="addr">${textEsc(s.address)}</div>` : ''}${s.note ? `<div class="note">${textEsc(s.note)}</div>` : ''}</td><td></td></tr>`).join('')}</table></section>` : '';
    })();
    return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=800, initial-scale=1, minimum-scale=0.2, maximum-scale=5, user-scalable=yes"><title>${textEsc(t.name)} 每日行程 PDF</title>
<style>
@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:"Microsoft JhengHei",sans-serif;color:#14293A;background:#EEF3F7;margin:0}.sheet{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding:12mm}
@media screen and (max-width:820px){.sheet{width:100%;min-height:0;padding:14px}}
h1{margin:0 0 8px;color:#004D73;font-size:24px}.meta{color:#617587;margin-bottom:14px}.day{page-break-inside:avoid;border:1px solid #DDE7EF;border-radius:8px;padding:12px;margin:0 0 12px}
h2{margin:0 0 8px;color:#006599;font-size:18px}table{width:100%;border-collapse:collapse}td{border-top:1px solid #DDE7EF;padding:8px;vertical-align:top}.type{width:86px;color:#006599;font-weight:700}.addr,.note{color:#617587;font-size:13px;margin-top:3px}.pic{width:64px;text-align:right}.pic img{width:60px;height:60px;object-fit:cover;border-radius:6px}
@media print{body{background:#fff}.sheet{width:auto;min-height:0;margin:0;padding:0}.day{break-inside:avoid}}
${PRINT_FLIGHT_CSS}
${PRINT_DAY_CSS}
</style></head><body><main class="sheet"><h1>${textEsc(t.name)}</h1><div class="meta">${t.startDate} ~ ${t.endDate}｜${transportLabel(t.transport)}</div>${daySections}</main></body></html>`;
  }
  // v2.1.33 每天主題（只用自訂的；沒設就不加）
  function themeTxt(d, raw) {
    const v = String(((trip() || {}).dayTitles || {})[d] || '').trim();
    return v ? `｜${raw ? v : textEsc(v)}` : '';
  }
  function packingHtml() {
    const t = trip();
    const groups = packingTemplate.map(g => `<section class="group"><h2>${textEsc(g.cat)}</h2><ul>${g.items.map(i => `<li><span>□</span>${textEsc(i)}</li>`).join('')}</ul></section>`).join('');
    return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=800, initial-scale=1, minimum-scale=0.2, maximum-scale=5, user-scalable=yes"><title>${textEsc(t.name)} 攜帶物品清單</title>
<style>
@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font-family:"Microsoft JhengHei",sans-serif;color:#14293A;background:#EEF3F7;margin:0}.sheet{width:210mm;min-height:297mm;margin:0 auto;background:#fff;padding:12mm}
@media screen and (max-width:820px){.sheet{width:100%;min-height:0;padding:14px}}
h1{margin:0 0 8px;color:#004D73;font-size:24px}.meta{color:#617587;margin-bottom:14px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.group{break-inside:avoid;border:1px solid #DDE7EF;border-radius:8px;padding:10px}
h2{margin:0 0 6px;color:#006599;font-size:16px}ul{list-style:none;margin:0;padding:0;display:grid;gap:5px}li{display:flex;gap:7px;align-items:flex-start;font-size:14px}li span{color:#006599;font-weight:700}
@media print{body{background:#fff}.sheet{width:auto;min-height:0;margin:0;padding:0}.group{break-inside:avoid}}
</style></head><body><main class="sheet"><h1>${textEsc(t.name)} 攜帶物品清單</h1><div class="meta">${t.startDate} ~ ${t.endDate}</div><div class="grid">${groups}</div></main></body></html>`;
  }
  // app 內全螢幕預覽（手機也能用返回鍵/返回按鈕退出）：iframe 裝列印頁＋「列印／存 PDF」
  function openPreview(html, title, autoPrint) {
    const wrap = document.createElement('div');
    wrap.className = 'preview-wrap';
    const frame = document.createElement('iframe');
    frame.className = 'preview-frame';
    frame.title = title;
    wrap.appendChild(frame);
    const doPrint = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (e) { UI.toast('列印失敗，請用瀏覽器選單列印'); }
    };
    frame.onload = () => { if (autoPrint) setTimeout(doPrint, 300); };
    UI.modal(title, wrap, [{ label: '🖨 列印／存 PDF', primary: true, onClick: doPrint }], { fullscreen: true });
    frame.srcdoc = html;   // 掛進 DOM 後再載入內容
  }
  function renderPackingList() {
    const box = $('packingListBox');
    if (!box) return;
    box.innerHTML = packingTemplate.map(g => `<div class="packing-group"><b>${UI.esc(g.cat)}</b><ul>${g.items.map(i => `<li class="packing-line"><span class="print-check">□</span><span>${UI.esc(i)}</span></li>`).join('')}</ul></div>`).join('');
  }
  function renderResourcePage() {
    if (!$('page-res') || $('page-res').dataset.ready === '1') {
      renderPackingList();
      return;
    }
    $('page-res').dataset.ready = '1';
    $('btnExportExcel').onclick = () => downloadBlob(`${trip().name || '旅遊行程'}-資料匯出.xlsx`, xlsxBlob());
    $('btnPreviewPrint').onclick = () => openPreview(printableDailyHtml(), '每日行程 PDF', false);
    $('btnPackingPreview').onclick = () => openPreview(packingHtml(), '攜帶物品清單', false);
    $('btnPrepPreview').onclick = () => openPreview(Prep.printHtml(), '行前準備清單', false);
    $('btnExportCalendar').onclick = () => downloadBlob(icsFilename(), icsBlob());
    renderPackingList();
  }

  // ================= 分享（雙代碼） =================
  function shareLink(code) {
    const base = location.origin === 'null' || location.protocol === 'file:'
      ? location.href.split('?')[0]
      : location.origin + location.pathname;
    // openExternalBrowser=1：從 LINE 點開時，LINE 會改用手機的瀏覽器（Safari／Chrome）開啟
    // （LINE 內建瀏覽器在網路恢復後換新連線很慢，同步容易卡住）
    return `${base}?code=${code}&openExternalBrowser=1`;
  }

  // 依 Mika 定案順序：Email → 唯讀連結 → 編輯連結 → 編輯代碼 → 唯讀代碼
  function codesBlock(t) {
    return `
      <div class="stack" style="margin-top:10px">
        <button class="btn-primary" data-copy="${shareLink(t.viewCode)}">👀 複製唯讀連結（親友只能看）</button>
        <button class="btn-outline" data-copy="${shareLink(t.editCode)}">✏️ 複製編輯連結（可修改行程）</button>
        <button class="btn-outline" data-copy="${t.editCode}">複製編輯代碼｜${t.editCode}</button>
        <button class="btn-outline" data-copy="${t.viewCode}">複製唯讀代碼｜${t.viewCode}</button>
      </div>`;
  }

  function bindCopyButtons(root) {
    root.querySelectorAll('[data-copy]').forEach(b =>
      b.onclick = () => UI.copy(b.dataset.copy, '已複製！'));
  }

  function emailBlock(t) {
    const div = document.createElement('div');
    div.innerHTML = `
      <p style="margin:4px 0 4px"><b>📮 輸入電子郵件</b>（寄代碼備份；之後在首頁輸入這個 Email 就能直接找回行程）</p>
      <div class="row-add">
        <input type="email" placeholder="輸入你的 Email" value="${UI.esc(t.creatorEmail || '')}">
        <button class="btn-small">寄送</button>
      </div>`;
    const inp = div.querySelector('input');
    div.querySelector('button').onclick = async () => {
      const email = inp.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { UI.toast('Email 格式看起來不對，請再確認'); return; }
      try {
        UI.loading(true, '寄送中…');
        const r = await Api.cloudSendCodes(email, t);
        t.creatorEmail = email;
        Store.touch();
        UI.loading(false);
        UI.toast(r.simulated ? '（模擬模式）正式版上線後會真的寄出唷' : '已寄出！請到信箱收信');
      } catch (e) { UI.loading(false); UI.alert('寄送失敗', e.message); }
    };
    return div;
  }

  function showTripCreated(onDone) {
    const t = trip();
    // 建立完成即自動把兩組代碼寄到建立者 Email（背景執行，不擋畫面）
    let autoSentLine = '';
    if (t.creatorEmail && !t.codesAutoSent) {
      if (Api.isMock()) {
        autoSentLine = `<p class="hint">（模擬模式）正式版會自動把代碼寄到 ${UI.esc(t.creatorEmail)}</p>`;
      } else {
        autoSentLine = `<p class="hint">📮 代碼已自動寄到 ${UI.esc(t.creatorEmail)}（沒收到請查垃圾郵件）</p>`;
        Api.cloudSendCodes(t.creatorEmail, t)
          .then(() => { t.codesAutoSent = true; Store.touch(); })
          .catch(e => { console.warn('自動寄送失敗', e); UI.toast('自動寄送代碼失敗，可稍後在分享畫面手動寄送'); });
      }
    }
    const body = document.createElement('div');
    body.innerHTML = `
      <p style="margin-bottom:10px">🎉 「${UI.esc(t.name)}」建立成功！<br>
      <b style="color:var(--accent)">請先留下 Email 或存下連結</b>，之後在任何裝置都能打開行程。</p>
      ${autoSentLine}`;
    body.appendChild(emailBlock(t));
    const codes = document.createElement('div');
    codes.innerHTML = codesBlock(t);
    body.appendChild(codes);
    bindCopyButtons(body);
    UI.modal('行程建立成功', body, [
      { label: '開始規劃 →', primary: true, onClick: () => { UI.closeModal(); onDone && onDone(); } }
    ], { noClose: true });
  }

  // 每晚飯店 / 集合地 / 解散地當作每天起訖
  function dayAnchors(t, d, totalDays) {
    const hotelNight = n => (t.hotels || []).find(h => Number(h.night) === n) || null;
    const start = (d === 1 && t.meetPoint) ? t.meetPoint : (d > 1 && (t.dayStartPts || {})[d]) || (d === 1 ? hotelNight(0) : hotelNight(d - 2));
    const end = (d === totalDays && t.endPoint) ? t.endPoint : hotelNight(d - 1);
    return { start, end };
  }

  // 組出「每日行程」HTML（寄信用）
  function itineraryRowsHtml(t) {
    const days = Logic.datesBetween(t.startDate, t.endDate);
    return days.map((dateISO, i) => {
      const d = i + 1;
      const list = t.spots.filter(s => Number(s.day) === d).sort((a, b) => a.order - b.order);
      const { start, end } = dayAnchors(t, d, days.length);
      const items = [];
      if (start) items.push(`<li style="color:#617587">🏁 出發：${UI.esc(start.name)}</li>`);
      list.forEach((s, idx) => items.push(
        `<li style="margin:2px 0"><b>${idx + 1}. ${UI.esc(s.name)}</b>` +
        (s.address ? `<br><span style="color:#617587;font-size:13px">${UI.esc(s.address)}</span>` : '') + `</li>`));
      if (end) items.push(`<li style="color:#617587">🏨 住宿：${UI.esc(end.name)}</li>`);
      const dTxt = `${Number(dateISO.slice(5, 7))}/${Number(dateISO.slice(8, 10))}`;
      return `<div style="margin:14px 0"><h3 style="color:#006599;margin:0 0 6px;font-size:17px">第 ${d} 天 <span style="font-weight:400;color:#617587;font-size:14px">${dTxt}</span></h3>` +
        `<ul style="margin:0;padding-left:18px;line-height:1.7">${items.join('') || '<li style="color:#617587">尚未安排景點</li>'}</ul></div>`;
    }).join('');
  }

  function fullItineraryEmailHtml(t, viewUrl, siteUrl) {
    const dTxt = t.startDate.slice(5).replace('-', '/') + '–' + t.endDate.slice(5).replace('-', '/');
    return '<div style="font-family:sans-serif;color:#14293A;max-width:640px">' +
      `<h2 style="color:#006599;margin:0 0 4px">🧳 ${UI.esc(t.name)}</h2>` +
      `<p style="color:#617587;margin:0 0 12px">${dTxt}</p>` +
      `<p><a href="${viewUrl}" style="display:inline-block;background:#006599;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700">👀 打開完整行程（可看地圖、天氣）</a></p>` +
      `<hr style="border:none;border-top:1px solid #DDE7EF;margin:14px 0">` +
      `<h3 style="color:#14293A">📅 每日行程</h3>` + itineraryRowsHtml(t) +
      `<p style="margin:14px 0 4px">🏠 網站入口：<a href="${siteUrl}" style="color:#006599">${siteUrl}</a></p>` +
      `<p style="color:#617587;font-size:13px;margin-top:16px">⏱️ 預估時間僅供參考，實際可能因路線、路況或營業時間而有所不同。</p>` +
      '</div>';
  }

  // 網站首頁網址（去掉 ?code= 部分）；信件底部的備援連結共用這個算法
  function siteHomeUrl() { return shareLink('').split('?')[0]; }

  // 主要：寄送完整行程（唯讀連結＋每日行程）；支援多位收件人
  function itineraryEmailBlock(t) {
    const div = document.createElement('div');
    div.innerHTML = `
      <p style="margin:2px 0 4px"><b style="color:var(--accent)">📧 寄送完整行程</b></p>
      <div class="row-add">
        <input type="email" placeholder="收件人 Email（多位用逗號分隔）" value="${UI.esc(t.creatorEmail || '')}">
        <button class="btn-small">寄送</button>
      </div>`;
    const inp = div.querySelector('input');
    div.querySelector('button').onclick = async () => {
      const list = inp.value.split(/[,，;；\s]+/).map(s => s.trim()).filter(Boolean);
      if (!list.length) { UI.toast('請輸入至少一個 Email'); return; }
      const bad = list.filter(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
      if (bad.length) { UI.toast(`這些 Email 格式怪怪的：${bad.join('、')}`); return; }
      try {
        UI.loading(true, `寄送中…（${list.length} 位）`);
        const html = fullItineraryEmailHtml(t, shareLink(t.viewCode), siteHomeUrl());
        const r = await Api.cloudSendItinerary(list.join(','), `【Mika 旅遊路線規劃】${t.name} 完整行程`, html, t.editCode);
        UI.loading(false);
        UI.toast(r.simulated ? '（模擬模式）正式版上線後會真的寄出唷' : `已寄出完整行程給 ${list.length} 位！`);
      } catch (e) { UI.loading(false); UI.alert('寄送失敗', e.message); }
    };
    return div;
  }

  // 複製行程寄出的信：含編輯連結、網站入口連結、唯讀連結與代碼備份
  function copyEmailHtml(t, editUrl, viewUrl, siteUrl) {
    const dTxt = t.startDate.slice(5).replace('-', '/') + '–' + t.endDate.slice(5).replace('-', '/');
    return '<div style="font-family:sans-serif;color:#14293A;max-width:640px">' +
      `<h2 style="color:#006599;margin:0 0 4px">🧳 ${UI.esc(t.name)}</h2>` +
      `<p style="color:#617587;margin:0 0 12px">${dTxt}</p>` +
      `<p>這是你複製的專屬行程，可以自由編輯、儲存。點下面的連結就能直接開啟：</p>` +
      `<p><a href="${editUrl}" style="display:inline-block;background:#006599;color:#fff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:700">✏️ 開啟並編輯我的行程</a></p>` +
      `<p><a href="${viewUrl}" style="display:inline-block;background:#FF8C00;color:#fff;text-decoration:none;padding:9px 18px;border-radius:8px;font-weight:700">👀 唯讀連結（分享給親友看）</a></p>` +
      `<p style="margin:14px 0 4px">🏠 網站入口：<a href="${siteUrl}" style="color:#006599">${siteUrl}</a></p>` +
      `<hr style="border:none;border-top:1px solid #DDE7EF;margin:14px 0">` +
      `<p style="color:#617587;font-size:14px;margin:0">代碼備份（在網站首頁「輸入代碼」也能開啟）：<br>` +
      `✏️ 編輯代碼 <b style="color:#006599;letter-spacing:1px">${t.editCode}</b>　｜　👀 唯讀代碼 <b style="color:#FF8C00;letter-spacing:1px">${t.viewCode}</b></p>` +
      `<p style="color:#617587;font-size:13px;margin-top:14px">⏱️ 預估時間僅供參考，實際可能因路線、路況或營業時間而有所不同。</p>` +
      '</div>';
  }

  // 複製此份行程 → 產生一份「自己的」新行程（新代碼、可編輯保存、寄到自己 Email）
  function copyTrip() {
    const t = trip();
    if (!t) return;
    const body = document.createElement('div');
    body.innerHTML = `
      <p style="margin-bottom:8px">會複製「${UI.esc(t.name)}」的完整行程（景點、住宿、備註…），變成一份<b style="color:var(--accent)">你自己的新行程</b>，可以自由編輯、儲存，並用你的 Email 找回。<br>
      <span class="hint">原行程不受影響。</span></p>
      <label>新行程名稱</label>
      <input id="copyName" type="text" maxlength="30" value="${UI.esc(t.name + '（我的複本）')}">
      <label>你的 Email（用來找回這份複本）</label>
      <input id="copyEmail" type="email" placeholder="例如：you@gmail.com">`;
    UI.modal('📋 複製成我的行程', body, [{
      label: '建立我的複本', primary: true,
      onClick: async () => {
        const name = body.querySelector('#copyName').value.trim() || (t.name + '（複本）');
        const email = body.querySelector('#copyEmail').value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { UI.toast('Email 格式看起來不對，請再確認'); return; }
        try {
          UI.loading(true, '建立你的複本中…');
          const copy = Store.cloneAsNew(t, name, email);
          copy.codesAutoSent = true; // 這裡自己寄，避免 showTripCreated 又寄一次
          Store.load(copy, 'edit');
          await Store.cloudSaveNow();       // 建立到雲端（sendItinerary 會用編輯代碼找這份行程）
          const editUrl = shareLink(copy.editCode);
          const viewUrl = shareLink(copy.viewCode);
          const html = copyEmailHtml(copy, editUrl, viewUrl, siteHomeUrl());
          try {
            await Api.cloudSendItinerary(email, `【Mika 旅遊路線規劃】${copy.name}`, html, copy.editCode);
          } catch (e) { console.warn('複本寄送失敗', e); }
          UI.loading(false);
          UI.closeAllModals();
          App.enterMain();
          UI.toast(Api.isMock() ? '已複製成你的行程！（模擬模式不會真的寄信）' : '已複製成你的行程！編輯連結已寄到你的信箱');
        } catch (e) { UI.loading(false); UI.alert('複製失敗', e.message || String(e)); }
      }
    }]);
  }

  function showShare() {
    const t = trip();
    const body = document.createElement('div');
    if (Store.isReadonly()) {
      body.innerHTML = `
        <div class="stack">
          <button class="btn-primary" data-copy="${shareLink(t.viewCode)}">👀 複製唯讀連結（分享給朋友一起看）</button>
        </div>
        <p class="hint" style="margin-top:8px">你目前是唯讀模式，看不到編輯代碼。</p>`;
    } else {
      // 順序：複製唯讀連結 → 複製編輯連結 → 寄送完整行程（代碼建立時已寄給本人，這裡不再列）
      const links = document.createElement('div');
      links.className = 'stack';
      links.innerHTML = `
        <button class="btn-primary" data-copy="${shareLink(t.viewCode)}">👀 複製唯讀連結（親友只能看）</button>
        <button class="btn-outline" data-copy="${shareLink(t.editCode)}">✏️ 複製編輯連結（可修改行程）</button>`;
      body.appendChild(links);
      const mailWrap = document.createElement('div');
      mailWrap.style.marginTop = '12px';
      mailWrap.appendChild(itineraryEmailBlock(t));
      body.appendChild(mailWrap);
    }
    bindCopyButtons(body);
    UI.modal('📤 分享行程', body, []);
  }

  return {
    fillWeather, openRainPlan, recommendHotel, openRoutePoints, editTripDates,
    openFood, renderExpensePage, quickExpense, editExpense, renderResourcePage,
    initExpense, showTripCreated, showShare, copyTrip
  };
})();
