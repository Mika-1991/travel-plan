// ============================================================
// 🆕 新版本提示（v2.1.55）：網頁開著的人，網站更新後會看到「立即更新」
// 每 5 分鐘、以及切回這個分頁時，讀一次 js/config.js 的版本號（不碰後端、不花費用）。
// 不會自己重新整理（怕弄丟正在填的內容）；按「稍後」30 分鐘後再提醒。
// ============================================================
const Updater = (() => {
  const EVERY = 5 * 60000, SNOOZE = 30 * 60000, PAGE = 'mika_upd_page';
  let lastAt = 0, snoozeTo = 0, bar = null, busy = false;
  const inTrip = () => document.body.classList.contains('in-app');
  // 正在建立新行程（精靈填到一半）→ 先不提醒
  const okToShow = () => inTrip() || !document.getElementById('w-start').classList.contains('hidden');

  async function check() {
    if (document.hidden || bar || Date.now() < snoozeTo) return;
    lastAt = Date.now();
    try {
      const r = await fetch('js/config.js?u=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const m = /version:\s*'(v[\d.]+)'/.exec(await r.text());
      if (m && News.cmp(m[1], CONFIG.version) > 0 && okToShow() && !bar) show(m[1]);
    } catch { /* 沒網路：下次再看 */ }
  }
  function hide() { if (bar) { bar.remove(); bar = null; } }
  function show(v) {
    bar = document.createElement('div');
    bar.className = 'upd-bar';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>🆕 網站有新版本</span><button type="button" class="upd-go">立即更新</button><button type="button" class="upd-later">稍後</button>';
    bar.querySelector('.upd-later').onclick = () => { snoozeTo = Date.now() + SNOOZE; hide(); };
    bar.querySelector('.upd-go').onclick = () => {
      const typed = inTrip() && ['expItem', 'expAmount', 'expNote'].some(id => { const x = document.getElementById(id); return x && x.value.trim(); });
      if (typed) UI.confirm('還有一筆花費沒加入', '分帳的「記一筆」有填到一半的內容，更新後會清掉。\n\n確定要現在更新嗎？', () => go(v));
      else go(v);
    };
    document.body.appendChild(bar);
  }
  async function go(v) {
    if (busy) return;
    busy = true;
    const t = inTrip() ? Store.get() : null, u = new URL(location.origin + location.pathname);
    try {
      if (t && !Store.isReadonly()) {
        UI.loading(true, '先把修改存到雲端…');
        await Store.cloudSaveNow({ skipIfSaved: true });
        if (Store.hasPendingChanges()) throw new Error('還有修改正在存到雲端，請等幾秒再按一次「立即更新」。');
        UI.loading(false);
      }
    } catch (e) {
      busy = false;
      UI.loading(false);
      if (!(e && e.conflict)) UI.alert('先不更新', '你的修改還沒存到雲端，所以先不更新，免得弄丟。\n\n' + UI.friendlyError(e)); // 衝突時會另外跳出選擇視窗
      return;
    }
    if (t) {
      u.searchParams.set('code', Store.isReadonly() ? t.viewCode : t.editCode);
      const p = document.querySelector('#tabbar button.on');
      try { sessionStorage.setItem(PAGE, p ? p.dataset.page : ''); } catch {}
    }
    u.searchParams.set('v', v.replace(/^v/, '')); // 換網址才不會拿到瀏覽器暫存的舊版
    location.replace(u.toString());
  }
  // 更新後回到原本的分頁，並把網址上的 v 拿掉
  function restore(opened) {
    let p = '';
    try { p = sessionStorage.getItem(PAGE) || ''; sessionStorage.removeItem(PAGE); } catch {}
    if (opened && p && p !== 'page-trip' && document.getElementById(p)) App.switchPage(p);
  }
  function init() {
    const u = new URL(location.href);
    if (u.searchParams.has('v')) { u.searchParams.delete('v'); try { history.replaceState(history.state, '', u); } catch {} }
    lastAt = Date.now();
    setInterval(check, EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastAt > 60000) check(); });
  }
  return { init, check, restore };
})();
