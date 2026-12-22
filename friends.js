if (window.RKSA_GAME !== 2) {
// RKSA小工具 網頁版：市集提醒頁最上面的「大家在盯什麼」
// 登入 RKSA Discord 的人，網頁開著時每 3 分鐘把自己的提醒（出價、最低價、平常價）送給提醒服務，同時拿回其他人的。
// 價格來自每個人自己的擴充功能已經查到的歷史紀錄，不會多查市集。
(function () {
  const T = window.TradeAlert;
  const App = window.App;
  if (!T || !App) return;
  const LOGIN_URL = 'https://poe-tool-auth.poe-tool-auth.workers.dev/auth/login?client=web';
  const TOKEN_KEY = 'rksaGuildToken';
  const HIDE_KEY = 'rksaFriendsHide'; // 1＝不分享自己的
  const DAY = 86400e3;
  const ONLINE = 5 * 60e3;
  const EVERY = 3 * 60e3;
  const COLORS = ['#3f78c0', '#c25a3a', '#7a5cc0', '#2d8a5f', '#b8487e', '#8a6d1f', '#28808f', '#a04848'];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const token = () => localStorage.getItem(TOKEN_KEY) || '';
  const hidden = () => localStorage.getItem(HIDE_KEY) === '1';
  const NAMES = { chaos: '混沌石', divine: '神聖石' };
  const num = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('zh-TW');
  const money = (n, c) => (NAMES[c] ? `<i class="fr-cur ${c}" title="${NAMES[c]}"></i>${num(n)}` : `${num(n)} ${esc(c)}`);
  const ago = (ms) => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} 分鐘前` : ms < DAY ? `${Math.round(ms / 3600e3)} 小時前` : `${Math.round(ms / DAY)} 天前`);
  const color = (name) => COLORS[[...name].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7) % COLORS.length];
  const face = (p) => `<span class="fr-av" style="--av:${color(p.name)}">${esc([...p.name][0] || '?')}</span>`;
  const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  const box = document.createElement('section');
  box.className = 'fr';
  T.page.prepend(box);
  let data = null;
  let error = '';
  let groups = [];

  // 一個提醒的行情：只看出價用的那種幣別（沒設價格就看最多人標的幣別），不做匯率換算
  function stats(a, h) {
    const p = T.alertPrice(a);
    const out = { cur: p && NAMES[p.option] ? p.option : null, bid: p && p.max !== undefined ? +p.max : null, low: null, usual: null, fresh: null, gone: null, at: null };
    if (!h || !h.snapshots.length) return out;
    const now = Date.now();
    const start = h.snapshots[0].t;
    const priced = h.listings.filter((l) => l.price && l.price.amount > 0);
    if (!out.cur) {
      const n = {};
      priced.forEach((l) => { n[l.price.currency] = (n[l.price.currency] || 0) + 1; });
      out.cur = Object.keys(n).sort((x, y) => n[y] - n[x])[0] || null;
    }
    const same = priced.filter((l) => l.price.currency === out.cur);
    const live = same.filter((l) => !l.goneAt).map((l) => l.price.amount);
    if (live.length) out.low = Math.min(...live);
    if (same.length >= 5) out.usual = median(same.map((l) => l.price.amount));
    out.fresh = h.listings.filter((l) => l.firstSeen > start && now - l.firstSeen < DAY).length;
    out.gone = h.listings.filter((l) => l.goneAt && now - l.goneAt < DAY).length;
    out.at = h.snapshots[h.snapshots.length - 1].t;
    return out;
  }

  async function mine() {
    const r = await T.api('GET', '/alerts');
    const list = r.alerts.filter((a) => !a.paused && a.query).slice(0, 20);
    return Promise.all(list.map(async (a) => {
      const h = T.extOn() ? await T.api('GET', `/alerts/${a.id}/history`).catch(() => null) : null;
      return { label: a.label, league: a.league, query: a.query, icon: a.icon, ...stats(a, h) };
    }));
  }

  let busy = null;
  function sync() {
    if (!token() || !T.baseUrl()) { render(); return Promise.resolve(); }
    if (busy) return busy;
    busy = (async () => {
      try {
        // 讀不到自己的提醒時不送，免得把之前分享的清成空的
        const items = hidden() ? [] : await mine();
        const r = await fetch(T.baseUrl() + '/friends', {
          method: 'PUT', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ items }),
        });
        if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); data = null; error = '登入過期了，再登入一次就好。'; return; }
        if (r.status === 404) { data = null; box.hidden = true; return; } // 服務還沒更新：整塊不顯示
        const b = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(b.error || '伺服器回應 ' + r.status);
        box.hidden = false;
        data = b;
        error = '';
      } catch (e) {
        error = '讀不到大家的清單：' + e.message;
      } finally {
        busy = null;
        render();
      }
    })();
    return busy;
  }

  // 同名同聯盟的放同一張卡，每種幣別各一行行情（取最近查到的那份）
  function group() {
    const m = new Map();
    for (const p of data.friends) {
      for (const it of p.items) {
        const k = it.league + '|' + it.label;
        if (!m.has(k)) m.set(k, { label: it.label, league: it.league, icon: null, query: it.query, mine: false, who: [], cur: new Map() });
        const g = m.get(k);
        g.icon = g.icon || it.icon;
        if (p.me) g.mine = true;
        g.who.push({ p, it });
        const old = g.cur.get(it.cur);
        if (it.cur && it.low !== null && (!old || (it.at || 0) > (old.at || 0))) g.cur.set(it.cur, it);
      }
    }
    for (const g of m.values()) {
      g.off = Math.max(0, ...[...g.cur.values()].map((x) => (x.usual ? 1 - x.low / x.usual : 0)));
      g.known = [...g.cur.values()].some((x) => x.usual);
      const all = g.who.map((w) => w.it);
      g.fresh = Math.max(0, ...all.map((x) => x.fresh || 0));
      g.gone = Math.max(0, ...all.map((x) => x.gone || 0));
    }
    return [...m.values()].sort((a, b) => b.off - a.off || b.who.length - a.who.length);
  }

  function card(g, i) {
    const off = Math.round(g.off * 100);
    const tag = off >= 5 ? `<span class="fr-tag">比平常便宜 ${off}%</span>` : `<span class="fr-tag flat">${g.known ? '價格正常' : '還在記價格'}</span>`;
    const price = [...g.cur.values()].map((x) => `<span>最低 <b>${money(x.low, x.cur)}</b></span>${x.usual ? `<span>平常 ${money(x.usual, x.cur)}</span>` : ''}`).join('');
    const moves = (g.fresh ? `<span>今天新上架 ${g.fresh} 件</span>` : '') + (g.gone ? `<span title="已下架或被買走，市集分不出來">今天少掉 ${g.gone} 件</span>` : '');
    const people = new Map();
    g.who.forEach((w) => { if (!people.has(w.p)) people.set(w.p, []); if (w.it.bid !== null && w.it.cur) people.get(w.p).push(money(w.it.bid, w.it.cur)); });
    const who = [...people].map(([p, bids]) => `<span>${face(p)}${p.me ? '你' : esc(p.name)}${bids.length ? '出價 ' + bids.join('、') : '在盯'}</span>`).join('');
    return `<div class="fr-card">${g.icon ? `<img src="${esc(g.icon)}" alt="">` : '<span class="fr-noimg"></span>'}<strong>${esc(g.label)}</strong>${tag}
      <div class="fr-price">${price}${moves}${price || moves ? '' : '<span>還沒有價格紀錄</span>'}</div>
      <div class="fr-foot">${who}${g.mine ? '' : `<button data-join="${i}">我也要盯</button>`}</div></div>`;
  }

  function render() {
    const err = error ? `<p class="fr-err">${esc(error)}</p>` : '';
    if (!token()) {
      box.innerHTML = `<div class="fr-top"><h2>大家在盯什麼</h2></div>${err}<div class="fr-empty"><span>登入後就能看到朋友在盯哪些東西、出多少價，朋友也會看到你的。</span><button class="primary" data-login>用 Discord 登入</button></div>`;
      return;
    }
    if (!data) { box.innerHTML = `<div class="fr-top"><h2>大家在盯什麼</h2></div>${err || '<p class="muted">讀取中…</p>'}`; return; }
    groups = group();
    const people = data.friends.map((p) => {
      const away = data.now - p.seenAt;
      return `<span class="fr-who${away < ONLINE ? ' on' : ''}" title="${away < ONLINE ? '正在用網站' : '上次使用：' + ago(away)}">${face(p)}${p.me ? '你' : esc(p.name)}${away < ONLINE ? '' : `<span class="muted small">${ago(away)}</span>`}</span>`;
    }).join('');
    box.innerHTML = `<div class="fr-top"><h2>大家在盯什麼</h2>${people}<label class="fr-share"><input type="checkbox" data-share${hidden() ? '' : ' checked'}> 朋友看得到我盯的</label></div>${err}
      ${groups.length ? `<div class="fr-list">${groups.map(card).join('')}</div>` : '<div class="fr-empty"><span>還沒有人在盯東西。你從下面加一個，朋友打開網站就會看到。</span></div>'}`;
  }

  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-login]')) { sessionStorage.setItem('rksaBackTo', 'alerts'); location.href = LOGIN_URL; return; }
    const b = e.target.closest('[data-join]');
    if (!b) return;
    const g = groups[+b.dataset.join];
    b.disabled = true;
    try {
      await T.ensureSubscribed();
      await T.api('POST', '/alerts', { league: g.league, label: g.label, query: g.query, icon: g.icon || undefined });
      App.toast(`已加入「${g.label}」，出價可以在下面修改`);
      await T.refreshList();
      await sync();
    } catch (err) {
      App.toast('加入失敗：' + err.message, true);
      b.disabled = false;
    }
  });
  box.addEventListener('change', (e) => {
    if (!e.target.matches('[data-share]')) return;
    if (e.target.checked) localStorage.removeItem(HIDE_KEY); else localStorage.setItem(HIDE_KEY, '1');
    sync();
  });

  // 新增、修改、刪除提醒後會重讀清單：跟著更新（合併短時間內的多次）
  let soon = null;
  document.addEventListener('alertslisted', () => { clearTimeout(soon); soon = setTimeout(sync, 800); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data && Date.now() - data.now > EVERY) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, EVERY);
  render();
  setTimeout(sync, 1500); // 開任何一頁都算「在用網站」
  if (sessionStorage.getItem('rksaBackTo') === 'alerts') {
    sessionStorage.removeItem('rksaBackTo');
    if (token()) setTimeout(() => T.tabBtn.click(), 0);
  }
})();

}
