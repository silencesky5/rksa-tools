if (window.RKSA_GAME !== 2) {
// RKSA小工具 網頁版：公會 Build 分享（站長 12-09）
// 「我的 Build」頁下方：用 Discord 登入（限 RKSA 公會成員）→ 把目前的 Build 分享給公會、看／開啟公會成員分享的 Build。
// 後端是 Poe-tool 的 Worker（poe-tool-auth）：GET/POST /builds、GET/DELETE /builds/<id>，登入用 /auth/login?client=web。
// 分享的是 POB 匯出碼（快照），清單和匯出碼都要登入才拿得到。只在網頁版載入（web/build.js）。
(function () {
  const PROD_API = 'https://poe-tool-auth.poe-tool-auth.workers.dev';
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = (local && localStorage.getItem('rksaGuildApi')) || PROD_API; // 本機測試可改指向 wrangler dev
  const TOKEN_KEY = 'rksaGuildToken';
  const NOTE_MAX = 50;
  const App = window.App;
  const page = document.getElementById('tab-builds');
  if (!App || !page) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- 登入回跳：#guild-login=<token> 或 #guild-error=<代碼> ----------
  const ERRORS = {
    denied: '你在 Discord 按了取消，沒有登入。',
    not_member: '這個 Discord 帳號不是 RKSA 公會成員，不能使用公會分享。',
    no_role: '這個 Discord 帳號沒有需要的公會身分組。',
  };
  let loginError = '';
  {
    const h = location.hash.replace(/^#/, '');
    const m = /^guild-(login|error)=([A-Za-z0-9_.-]+)$/.exec(h);
    if (m) {
      if (m[1] === 'login') localStorage.setItem(TOKEN_KEY, m[2]);
      else loginError = ERRORS[m[2]] || '登入失敗（' + m[2] + '），請再試一次。';
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
  const token = () => localStorage.getItem(TOKEN_KEY) || '';

  async function api(path, init = {}) {
    const headers = { ...(init.headers || {}) };
    if (token()) headers.Authorization = 'Bearer ' + token();
    const r = await fetch(API + path, { ...init, headers });
    let body = null;
    try { body = await r.json(); } catch (e) { body = null; }
    if (r.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      state.me = null;
      render();
      throw new Error('登入已過期，請重新登入');
    }
    if (!r.ok) throw new Error(errorText(body && body.error, body));
    return body;
  }
  function errorText(code, b) {
    switch (code) {
      case 'per_user_limit': return `每人最多分享 ${b.limit} 個 Build，請先撤下舊的`;
      case 'shelf_full': return `公會分享已滿（${b.limit} 個），請先撤下舊的`;
      case 'too_fast': return `分享太快了，${b.windowSec} 秒內最多 ${b.limit} 個，請稍後再試`;
      case 'note_too_long': return `備註最多 ${b.limit} 字`;
      case 'too_large': return 'Build 太大，無法分享';
      case 'forbidden': return '只能撤下自己分享的 Build';
      case 'not_found': return '這個 Build 已經被撤下了';
      default: return '伺服器回應錯誤（' + (code || '連線失敗') + '）';
    }
  }

  // ---------- 畫面 ----------
  document.head.insertAdjacentHTML('beforeend', `<style>
    .gb-section { margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--line); }
    .gb-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
    .gb-head h2 { margin: 0; font-size: 18px; color: var(--gold); }
    .gb-head .gb-grow { flex: 1; }
    .gb-err { margin: 0 0 10px; padding: 8px 12px; border: 1px solid #a04040; border-radius: var(--radius); background: rgba(224,80,80,.10); font-size: 13px; }
    .gb-item .gb-note { font-size: 12px; color: var(--text); opacity: .85; word-break: break-all; }
    .gb-item .gb-mine { color: var(--gold); }
    #gbDialog label { display: block; margin: 8px 0 4px; font-size: 13px; }
    #gbDialog input { width: 100%; box-sizing: border-box; }
  </style>`);

  page.insertAdjacentHTML('beforeend', `
    <div class="gb-section">
      <div class="gb-head">
        <h2>公會分享的 Build</h2>
        <span class="muted small">RKSA 公會成員分享的 Build，點一下就能開啟</span>
        <span class="gb-grow"></span>
        <span id="gbUser" class="muted small"></span>
        <button id="gbShare" hidden>分享目前的 Build</button>
        <button id="gbRefresh" hidden>重新整理</button>
        <button id="gbLogout" hidden>登出</button>
        <button id="gbLogin" class="primary" hidden>用 Discord 登入（RKSA 公會）</button>
      </div>
      <div id="gbError" class="gb-err" hidden></div>
      <div id="gbList" class="build-list"></div>
    </div>`);
  page.querySelector('.gb-section').hidden = true; // 確認後端有 /builds 才顯示（probe）
  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="gbDialog">
      <form method="dialog">
        <h3>分享目前的 Build 到公會</h3>
        <div class="muted small">分享出去的是現在這個 Build 的快照（和「複製匯出碼」一樣）。之後再改，要重新分享。</div>
        <label for="gbName">名稱</label>
        <input id="gbName" maxlength="60" required>
        <label for="gbNote">備註（選填，最多 ${NOTE_MAX} 字）</label>
        <input id="gbNote" maxlength="${NOTE_MAX}" placeholder="例如：新手友善、T16 可刷">
        <div class="dialog-actions">
          <button value="cancel" formnovalidate>取消</button>
          <button id="gbOk" value="ok" class="primary">分享</button>
        </div>
      </form>
    </dialog>`);
  const $ = (id) => document.getElementById(id);
  const state = { me: null, builds: [], loading: false, error: loginError };

  function render() {
    const logged = !!token();
    $('gbLogin').hidden = logged;
    $('gbLogout').hidden = !logged;
    $('gbShare').hidden = !logged;
    $('gbRefresh').hidden = !logged;
    $('gbUser').textContent = logged && state.me ? '已登入：' + state.me.name + (state.me.officer ? '（幹部）' : '') : '';
    $('gbError').hidden = !state.error;
    $('gbError').textContent = state.error;
    const box = $('gbList');
    if (!logged) {
      box.innerHTML = '<div class="empty">登入 Discord 後可以看到公會成員分享的 Build，也能分享自己的。只有 RKSA 公會成員能登入。</div>';
      return;
    }
    if (state.loading && !state.builds.length) { box.innerHTML = '<div class="empty">讀取中…</div>'; return; }
    const q = ($('buildFilter').value || '').trim().toLowerCase();
    const list = state.builds.filter((b) => !q || [b.name, b.sharerName, b.className, b.ascendancy, b.skill, b.note].some((s) => String(s || '').toLowerCase().includes(q)));
    if (!list.length) {
      box.innerHTML = `<div class="empty">${state.builds.length ? '找不到符合的 Build。' : '還沒有人分享 Build。'}</div>`;
      return;
    }
    box.innerHTML = list.map((b) => {
      const d = new Date(b.sharedAt);
      const when = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const meta = [b.level ? '等級 ' + b.level : '', b.ascendancy || b.className, b.skill].filter(Boolean).join('・');
      const mine = state.me && b.sharerId === state.me.id;
      const canDel = mine || (state.me && state.me.officer);
      return `<button class="build-item gb-item" data-id="${esc(b.id)}" title="開啟這個 Build">` +
        `<span class="bn">${esc(b.name)}</span>` +
        (meta ? `<span class="bf">${esc(meta)}</span>` : '') +
        (b.note ? `<span class="gb-note">${esc(b.note)}</span>` : '') +
        `<span class="bt">${mine ? '<span class="gb-mine">我分享的</span>' : esc(b.sharerName)}・${when}</span>` +
        (canDel ? `<span class="bdel" title="${mine ? '撤下這個分享' : '撤下這個分享（幹部）'}">×</span>` : '') + '</button>';
    }).join('');
  }

  // 後端還沒部署 /builds（舊版 Worker 回 404）時整區不顯示；部署後自動出現
  const section = page.querySelector('.gb-section');
  let probed = false;
  async function probe() {
    if (probed) return;
    try {
      const r = await fetch(API + '/builds');
      probed = true;
      section.hidden = r.status === 404;
    } catch (e) { section.hidden = false; /* 連不上：照常顯示，下次讀取再確認 */ }
  }

  async function load() {
    await probe();
    if (section.hidden) return;
    if (!token()) { render(); return; }
    state.loading = true;
    render();
    try {
      const r = await api('/builds');
      state.me = r.me;
      state.builds = r.builds || [];
      state.error = '';
    } catch (e) {
      state.error = '讀取公會 Build 失敗：' + e.message;
    } finally {
      state.loading = false;
      render();
    }
  }

  // ---------- 動作 ----------
  $('gbLogin').addEventListener('click', () => { location.href = API + '/auth/login?client=web'; });
  $('gbLogout').addEventListener('click', () => {
    // 只清掉這個瀏覽器的登入（不呼叫 /auth/logout：那會把製裝網站、POB 的登入一起登出）
    localStorage.removeItem(TOKEN_KEY);
    state.me = null; state.builds = []; state.error = '';
    render();
  });
  $('gbRefresh').addEventListener('click', load);
  $('buildFilter').addEventListener('input', render);

  $('gbShare').addEventListener('click', () => {
    const info = App.state.info;
    if (!info) { App.toast('先開啟或匯入一個 Build，再分享', true); return; }
    $('gbName').value = (info.name || '').slice(0, 60);
    $('gbNote').value = '';
    $('gbDialog').showModal();
  });
  $('gbDialog').addEventListener('close', async () => {
    if ($('gbDialog').returnValue !== 'ok') return;
    const info = App.state.info;
    const name = $('gbName').value.trim();
    if (!info || !name) return;
    try {
      await App.busy('分享到公會', async () => {
        const r = await App.call('build.exportCode');
        await api('/builds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name, note: $('gbNote').value.trim(), code: r.code,
            level: Number(info.level) || 0, className: info.className || '', ascendancy: info.ascendancy || '', skill: info.mainSkill || '',
          }),
        });
      });
      App.toast(`已分享「${name}」到公會`);
      load();
    } catch (e) { /* App.busy 已顯示錯誤 */ }
  });

  $('gbList').addEventListener('click', async (e) => {
    const item = e.target.closest('.gb-item');
    if (!item) return;
    const b = state.builds.find((x) => x.id === item.dataset.id);
    if (!b) return;
    if (e.target.closest('.bdel')) {
      if (!window.confirm(`確定要撤下「${b.name}」這個分享嗎？`)) return;
      try {
        await api('/builds/' + encodeURIComponent(b.id), { method: 'DELETE' });
        App.toast(`已撤下「${b.name}」`);
      } catch (err) { App.toast('撤下失敗：' + err.message, true); }
      load();
      return;
    }
    try {
      await App.busy(`開啟「${b.name}」`, async () => {
        const r = await api('/builds/' + encodeURIComponent(b.id));
        await App.call('build.importCode', { code: r.build.code });
        App.state.file = null; // 還沒存到這個瀏覽器
        await App.refreshPanel();
      });
      await Promise.all((App.onBuildChanged || []).map((fn) => Promise.resolve(fn()).catch(() => {})));
      App.toast(`已開啟 ${b.sharerName} 分享的「${b.name}」，要留著請按「儲存本機」`);
    } catch (err) { /* App.busy 已顯示錯誤 */ }
  });

  render();
  load();
})();

}
