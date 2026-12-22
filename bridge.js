// POB 台服版 新介面：把桌面版的視窗搬進網頁（附魔、塗油、汙染、加詞綴、靈體庫、配置管理、物品資料庫…）
// Lua 端（src/Api/MethodsBridge.lua）列出視窗裡的控制項，這裡只負責畫出來、把操作傳回去；規則都在 POB 原本的程式。
(function () {
  const App = window.App;
  const esc = (s) => escapeHtml(String(s === undefined || s === null ? '' : s));
  const plain = (s) => stripColor(String(s || ''));

  // ---------- 提示框 ----------
  const tipBox = document.createElement('div');
  tipBox.className = 'tooltip br-tip';
  tipBox.hidden = true;
  let tipSeq = 0;
  function tipHtml(lines) {
    return lines.map((l) => (l.sep ? '<div class="tt-sep"></div>' :
      `<div class="tt-line${l.size >= 20 ? ' tt-title' : l.size >= 16 ? ' tt-big' : ''}">${pobColor(l.text, '#c8c8c8') || '&nbsp;'}</div>`)).join('');
  }
  function hideTip() { tipSeq++; tipBox.hidden = true; }
  // load() 回傳提示的行；滑鼠離開或換別的就作廢
  async function showTip(host, rect, load) {
    const seq = ++tipSeq;
    await new Promise((r) => setTimeout(r, 160));
    if (seq !== tipSeq) return;
    let lines;
    try { lines = (await load()).lines; } catch (e) { return; }
    if (seq !== tipSeq || !lines || !lines.length) return;
    (host.closest('dialog') || document.body).appendChild(tipBox); // 對話框在最上層，提示要放進同一個才看得到
    tipBox.innerHTML = tipHtml(lines);
    tipBox.hidden = false;
    const w = tipBox.offsetWidth, h = tipBox.offsetHeight;
    let x = rect.right + 10;
    if (x + w > innerWidth - 6) x = rect.left - w - 10;
    if (x < 6) x = Math.max(6, innerWidth - w - 6);
    tipBox.style.left = x + 'px';
    tipBox.style.top = Math.max(6, Math.min(rect.top, innerHeight - h - 6)) + 'px';
  }

  // ---------- 下拉（可搜尋、滑過選項看說明） ----------
  let menu = null;
  function closeMenu() { if (menu) { menu.remove(); menu = null; hideTip(); } }
  function openMenu(btn, c, opts) {
    closeMenu();
    const el = document.createElement('div');
    el.className = 'br-menu';
    const search = c.list.length > 12;
    el.innerHTML = (search ? '<input type="search" placeholder="搜尋…">' : '') + '<div class="br-opts"></div>';
    const box = el.querySelector('.br-opts');
    const draw = (q) => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      box.innerHTML = c.list.map((l, i) => (words.every((w) => plain(l).toLowerCase().includes(w))
        ? `<div class="br-opt${i + 1 === c.selIndex ? ' current' : ''}" data-i="${i + 1}">${pobColor(l, '#e6dfd0') || '&nbsp;'}</div>` : '')).join('') || '<div class="muted small br-none">沒有符合的選項。</div>';
    };
    draw('');
    (btn.closest('dialog') || document.body).appendChild(el);
    const r = btn.getBoundingClientRect();
    el.style.minWidth = r.width + 'px';
    const below = innerHeight - r.bottom - 8;
    const up = below < 220 && r.top > below;
    el.style.maxHeight = Math.min(up ? r.top - 8 : below, 420) + 'px';
    el.style.left = Math.max(6, Math.min(r.left, innerWidth - el.offsetWidth - 6)) + 'px';
    if (up) el.style.bottom = innerHeight - r.top + 'px'; else el.style.top = r.bottom + 'px';
    const cur = box.querySelector('.current');
    if (cur) cur.scrollIntoView({ block: 'nearest' });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const o = e.target.closest('.br-opt');
      if (!o) return;
      closeMenu();
      opts.pick(+o.dataset.i);
    });
    if (search) {
      const input = el.querySelector('input');
      input.addEventListener('input', () => draw(input.value));
      input.focus();
    }
    if (c.tip) {
      box.addEventListener('mouseover', (e) => {
        const o = e.target.closest('.br-opt');
        if (o) showTip(btn, el.getBoundingClientRect(), () => opts.tip(+o.dataset.i));
      });
      box.addEventListener('mouseleave', hideTip);
    }
    menu = el;
  }
  document.addEventListener('mousedown', (e) => { if (menu && !e.target.closest('.br-menu, .br-select')) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu) { e.preventDefault(); e.stopPropagation(); closeMenu(); } }, true);

  // ---------- 控制項 ----------
  function controlHtml(c) {
    const dis = c.enabled ? '' : ' disabled';
    const at = `data-name="${esc(c.name)}"${c.tip ? ' data-tip="1"' : ''}`;
    if (c.kind === 'label') return `<span class="br-label" ${at}>${pobColor(c.label, '#e6dfd0').replace(/\n/g, '<br>')}</span>`;
    if (c.kind === 'button') {
      const t = plain(c.label).trim();
      const danger = /^(刪除|移除|全部刪除|重設)/.test(t);
      const primary = /^(儲存|加入|新增至|建立|附魔|塗油|腐化|匯入|Enchant|Anoint|Corrupt|加到)/.test(t) && !/\.\.\.$/.test(t);
      return `<button type="button" class="br-btn${danger ? ' danger' : primary ? ' primary' : ''}${c.locked ? ' locked' : ''}" ${at}${dis}>${pobColor(c.label.replace(/\.\.\.$/, '…')) || '&nbsp;'}</button>`;
    }
    if (c.kind === 'check') return `<label class="br-check" ${at}><input type="checkbox" data-name="${esc(c.name)}"${c.state ? ' checked' : ''}${dis}>${pobColor(c.label.replace(/[:：]\s*$/, ''), '#e6dfd0')}</label>`;
    if (c.kind === 'select') return `<button type="button" class="br-select" ${at}${dis}><span>${pobColor(c.list[c.selIndex - 1] || '', '#e6dfd0') || '&nbsp;'}</span><i>▾</i></button>`;
    if (c.kind === 'slider') return `<input type="range" class="br-slider" ${at} min="0" max="1" step="${c.div ? 1 / Math.max(1, c.div - 1) : 0.01}" value="${c.value}"${dis}>`;
    if (c.kind === 'edit') {
      const ph = esc(plain(c.hint || c.prompt || ''));
      if (c.multi) return `<textarea ${at} rows="14" placeholder="${ph}"${dis}>${esc(c.value)}</textarea>`;
      return `<input class="br-edit${c.number ? ' num' : ''}" ${at} ${c.number ? 'type="number"' : 'type="text"'} value="${esc(c.value)}" placeholder="${ph}" style="width:${c.number ? 70 : Math.max(70, Math.round((c.w || 120) * 1.1))}px"${dis}>`;
    }
    if (c.kind === 'list') {
      const tools = c.tools.map((r) => `<div class="br-row">${r.map(controlHtml).join('')}</div>`).join('');
      const head = c.showCols ? `<tr>${c.cols.map((h, i) => `<th${h.sortable ? ` class="sortable" data-sort="${i + 1}"` : ''}>${pobColor(h.label)}</th>`).join('')}</tr>` : '';
      const rows = c.rows.map((r, i) => `<tr class="br-li${c.selIndex === i + 1 ? ' selected' : ''}" data-i="${i + 1}">${r.map((t) => `<td>${pobColor(t, '#e6dfd0')}</td>`).join('')}</tr>`).join('');
      const extra = [
        c.openable && c.selIndex ? `<button type="button" class="small" data-list="open">選用（或點兩下）</button>` : '',
        c.movable && c.selIndex ? `<button type="button" class="small" data-list="up"${c.selIndex > 1 ? '' : ' disabled'}>往上</button><button type="button" class="small" data-list="down"${c.selIndex < c.total ? '' : ' disabled'}>往下</button>` : '',
        c.send ? `<button type="button" class="small" data-list="send" data-to="${c.send}">複製到另一邊</button>` : '',
      ].join('');
      return `<div class="br-list" data-name="${esc(c.name)}"${c.tip ? ' data-tip="1"' : ''}>${c.title ? `<div class="br-list-title">${pobColor(c.title, '#d8b870')}</div>` : ''}${tools}
        <div class="br-scroll" data-scroll="${esc(c.name)}"><table>${head}${rows}</table>${c.rows.length ? '' : `<div class="muted small br-none">${c.busy && !/準備/.test(c.empty || '') ? '計算中…' : pobColor(c.empty || '（空）').replace(/\n/g, '<br>')}</div>`}
        ${c.rows.length < c.total ? `<button type="button" class="small br-more" data-list="more">共 ${c.total} 筆，再顯示 300 筆</button>` : ''}</div>
        ${c.busy && c.rows.length ? '<div class="muted small">計算中…</div>' : ''}${extra ? `<div class="br-row">${extra}</div>` : ''}</div>`;
    }
    return '';
  }

  // 一塊由 Lua 控制項組成的區域。opts：params（附加參數）、after（操作後）、filter（改寫 rows）、onClosed
  class Panel {
    constructor(el, scope, opts) {
      this.el = el;
      this.scope = scope;
      this.opts = opts || {};
      this.params = this.opts.params || {};
      this.queue = Promise.resolve();
      this.texts = new Map(); // 還沒送出的文字
      this.lastClick = {};
      el.classList.add('br-panel');
      this.bind();
    }
    args(more) { return { scope: this.scope, ...(typeof this.params === 'function' ? this.params() : this.params), limit: this.limit, ...more }; }
    find(name) {
      const walk = (rows) => { for (const r of rows) for (const c of r) { if (c.name === name) return c; if (c.tools) { const f = walk(c.tools); if (f) return f; } } return null; };
      return walk((this.state && this.state.rows) || []);
    }
    run(fn) {
      this.queue = this.queue.then(fn).catch((e) => App.toast(e.message, true));
      return this.queue;
    }
    refresh() { return this.run(async () => this.show(await App.call('ctl.state', this.args()))); }
    act(name, action, more) {
      return this.run(async () => {
        if (action !== 'text') await this.flush();
        document.body.classList.add('busy');
        try {
          const s = await App.call('ctl.act', this.args({ name, action, ...more }));
          await this.show(s);
          if (this.opts.after) await this.opts.after({ name, action, state: s });
        } catch (e) {
          App.toast(e.message, true);
          this.show(await App.call('ctl.state', this.args()));
        } finally { document.body.classList.remove('busy'); }
      });
    }
    // 打到一半的文字先送出去，再做別的事
    async flush() {
      clearTimeout(this.textTimer);
      const todo = [...this.texts];
      this.texts.clear();
      for (const [name, value] of todo) {
        const s = await App.call('ctl.act', this.args({ name, action: 'text', value }));
        await this.show(s);
      }
    }
    async show(s) {
      if (s.copied) { try { await navigator.clipboard.writeText(s.copied); App.toast('已複製'); } catch (e) { App.toast('瀏覽器不讓複製，請手動選取文字複製', true); } }
      if (s.url && /^https:\/\//.test(s.url)) window.open(s.url, '_blank', 'noopener');
      const changedWindow = this.scope === 'popup' && this.state && this.state.title !== s.title;
      this.state = s;
      if (!s.open) {
        this.el.innerHTML = '';
        if (this.opts.onClosed) this.opts.onClosed();
        if (s.popup && this.scope !== 'popup') openPopup();
        return;
      }
      this.draw();
      if (changedWindow) focusFirst();
      if (s.popup && this.scope !== 'popup') openPopup();
      clearTimeout(this.poll);
      const busy = (rows) => rows.some((r) => r.some((c) => c.busy));
      if (busy(s.rows)) this.poll = setTimeout(() => this.refresh(), 120);
    }
    draw() {
      const a = document.activeElement;
      const keep = a && this.el.contains(a) && a.dataset.name && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|range)$/.test(a.type)
        ? { name: a.dataset.name, value: a.value, s: a.type === 'number' ? null : a.selectionStart, e: a.type === 'number' ? null : a.selectionEnd } : null;
      const scroll = {};
      this.el.querySelectorAll('[data-scroll]').forEach((x) => { scroll[x.dataset.scroll] = x.scrollTop; });
      const rows = this.opts.filter ? this.opts.filter(this.state.rows) : this.state.rows;
      this.el.innerHTML = rows.map((r) => `<div class="br-row${r.some((c) => c.kind === 'list') ? ' has-list' : ''}">${r.map(controlHtml).join('')}</div>`).join('');
      this.el.querySelectorAll('[data-scroll]').forEach((x) => { x.scrollTop = scroll[x.dataset.scroll] || 0; });
      if (keep) {
        const n = [...this.el.querySelectorAll('input, textarea')].find((x) => x.dataset.name === keep.name);
        if (n) {
          n.value = keep.value;
          n.focus();
          if (keep.s !== null) n.setSelectionRange(keep.s, keep.e);
        }
      }
      if (this.opts.drawn) this.opts.drawn(this.state);
    }
    bind() {
      const el = this.el;
      el.addEventListener('click', (e) => {
        const listBtn = e.target.closest('[data-list]');
        const list = e.target.closest('.br-list');
        if (listBtn && list) {
          const c = this.find(list.dataset.name);
          const k = listBtn.dataset.list;
          if (k === 'open') this.act(c.name, 'open', { index: c.selIndex });
          else if (k === 'up') this.act(c.name, 'move', { value: -1 });
          else if (k === 'down') this.act(c.name, 'move', { value: 1 });
          else if (k === 'send') this.act(c.name, 'send', { index: +listBtn.dataset.to });
          else if (k === 'more') { this.limit = c.rows.length + 300; this.refresh(); }
          return;
        }
        const th = e.target.closest('[data-sort]');
        if (th) { this.act(list.dataset.name, 'sort', { index: +th.dataset.sort }); return; }
        const li = e.target.closest('.br-li');
        if (li) {
          // 第一下會重畫清單，瀏覽器的 dblclick 收不到，自己認兩下
          const index = +li.dataset.i, name = list.dataset.name, now = Date.now();
          const twice = this.lastClick.name === name && this.lastClick.index === index && now - this.lastClick.t < 450;
          this.lastClick = twice ? {} : { name, index, t: now };
          hideTip();
          const c = this.find(name);
          if (this.opts.row) this.opts.row(c, index);
          this.act(name, twice ? 'open' : 'row', { index });
          return;
        }
        const b = e.target.closest('.br-btn');
        if (b) { hideTip(); this.act(b.dataset.name, 'click'); return; }
        const s = e.target.closest('.br-select');
        if (s) {
          const c = this.find(s.dataset.name);
          hideTip();
          if (menu) { closeMenu(); return; }
          openMenu(s, c, {
            pick: (index) => this.act(c.name, 'select', { index }),
            tip: (index) => App.call('ctl.tip', this.args({ name: c.name, index })),
          });
        }
      });
      el.addEventListener('change', (e) => {
        const t = e.target;
        if (!t.dataset.name) return;
        if (t.type === 'checkbox') this.act(t.dataset.name, 'check', { value: t.checked });
        else if (t.type === 'range') this.act(t.dataset.name, 'slide', { value: +t.value });
      });
      el.addEventListener('input', (e) => {
        const t = e.target;
        if (!t.dataset.name || t.type === 'checkbox' || t.type === 'range') return;
        this.texts.set(t.dataset.name, t.value);
        clearTimeout(this.textTimer);
        this.textTimer = setTimeout(() => this.run(async () => {
          if (!this.texts.size) return;
          await this.flush();
          if (this.opts.after) await this.opts.after({ action: 'text', state: this.state });
        }), 400);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('input')) e.preventDefault();
      });
      el.addEventListener('mouseover', (e) => {
        const li = e.target.closest('.br-li');
        const host = li ? li.closest('.br-list') : e.target.closest('[data-tip]');
        if (!host || !host.dataset.tip || (!li && host.classList.contains('br-list')) || menu) return;
        const key = host.dataset.name + (li ? '/' + li.dataset.i : '');
        if (this.tipKey === key && !tipBox.hidden) return;
        this.tipKey = key;
        showTip(host, (li || host).getBoundingClientRect(), () => App.call('ctl.tip', this.args({ name: host.dataset.name, index: li ? +li.dataset.i : undefined })));
      });
      el.addEventListener('mouseout', (e) => { if (!e.relatedTarget || !e.target.closest('.br-li, [data-tip]') || !e.target.closest('.br-li, [data-tip]').contains(e.relatedTarget)) { hideTip(); this.tipKey = null; } });
    }
  }

  // ---------- 視窗 ----------
  function makeDialog(id, cls, html) {
    const d = document.createElement('dialog');
    d.id = id;
    d.className = 'br-dialog ' + cls;
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', () => { closeMenu(); hideTip(); });
    return d;
  }

  // 改了 Build：左側數值和目前頁面都重讀
  async function buildEdited() {
    await App.refreshPanel();
    document.dispatchEvent(new CustomEvent('buildedited'));
  }

  let popupDone = [];
  const popupDlg = makeDialog('brPopup', '', '<h3></h3><div class="br-body"></div>');
  const popupPanel = new Panel(popupDlg.querySelector('.br-body'), 'popup', {
    drawn: (s) => { popupDlg.querySelector('h3').innerHTML = pobColor(s.title || '', '#d8b870'); },
    onClosed: async () => {
      if (popupDlg.open) popupDlg.close();
      const done = popupDone;
      popupDone = [];
      if (itemDlg.open) await itemPanel.refresh();
      await buildEdited();
      saveShared();
      done.forEach((f) => f());
    },
  });
  popupDlg.addEventListener('cancel', (e) => { e.preventDefault(); if (!menu) popupPanel.run(async () => popupPanel.show(await App.call('ctl.close', {}))); });
  function openPopup(state) {
    if (!popupDlg.open) { popupPanel.limit = undefined; popupPanel.texts.clear(); if (!state) { popupPanel.state = null; popupDlg.querySelector('h3').textContent = ''; popupPanel.el.innerHTML = '<div class="muted">載入中…</div>'; } popupDlg.showModal(); }
    const r = state ? popupPanel.run(() => popupPanel.show(state)) : popupPanel.refresh();
    return r.then(focusFirst);
  }
  // 要輸入名稱的小視窗：游標直接放進欄位
  function focusFirst() {
    if (popupDlg.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const f = popupDlg.querySelector('.br-edit:not(:disabled), textarea');
    if (f && popupPanel.state && popupPanel.state.open) f.focus();
  }
  async function open(what, params, done) {
    await App.busy('開啟視窗', async () => {
      const s = await App.call('ctl.open', { what, ...(params || {}) });
      if (!s.open) return;
      if (done) popupDone.push(done);
      await openPopup(s);
    }).catch(() => {}); // 錯誤訊息 App.busy 已經顯示
  }

  // 物品編輯：左邊控制項、右邊物品說明
  const itemDlg = makeDialog('brItem', 'br-item', '<h3>編輯物品</h3><div class="br-item-layout"><div class="br-body"></div><div class="tooltip br-item-tip"></div></div>');
  const itemPanel = new Panel(itemDlg.querySelector('.br-body'), 'displayItem', {
    drawn: (s) => { itemDlg.querySelector('.br-item-tip').innerHTML = tipHtml(s.tooltip || []); },
    onClosed: async () => { if (itemDlg.open) { itemDlg.close(); await buildEdited(); } },
  });
  itemDlg.addEventListener('cancel', (e) => { e.preventDefault(); if (!menu) itemPanel.run(async () => { await App.call('ctl.close', { scope: 'displayItem' }); itemPanel.onlyClose(); }); });
  itemPanel.onlyClose = () => { itemDlg.close(); };
  function openItem(state) {
    if (!itemDlg.open) { itemPanel.texts.clear(); itemDlg.showModal(); }
    return state ? itemPanel.run(() => itemPanel.show(state)) : itemPanel.refresh();
  }
  async function editItem(id) {
    await App.busy('打開物品編輯', async () => openItem(await App.call('ctl.editItem', { id }))).catch(() => {});
  }
  // 手動輸入／製作：視窗關掉後如果真的做出物品，就打開編輯
  async function openThenItem(what) {
    await open(what, null, async () => {
      const s = await App.call('ctl.state', { scope: 'displayItem' });
      if (s.open) openItem(s);
    });
  }

  // ---------- 資料庫與共用物品 ----------
  const dbDlg = makeDialog('brDb', 'br-db', `<h3></h3><div class="br-body"></div><div class="dialog-actions"><span class="muted small">點兩下打開編輯，再按「加到 Build」。</span><span style="flex:1"></span><button type="button" data-x="close">關閉</button></div>`);
  let dbPanel = null;
  const dbPanels = {};
  function openDb(scope, title) {
    dbDlg.querySelector('h3').textContent = title;
    if (!dbPanels[scope]) {
      const body = document.createElement('div');
      dbDlg.querySelector('.br-body').appendChild(body);
      dbPanels[scope] = new Panel(body, scope, {
        after: async (x) => {
          if (x.action === 'open') { const s = await App.call('ctl.state', { scope: 'displayItem' }); if (s.open) openItem(s); }
          if (scope === 'sharedItems') saveShared();
        },
      });
    }
    for (const k of Object.keys(dbPanels)) dbPanels[k].el.hidden = k !== scope;
    dbPanel = dbPanels[scope];
    dbDlg.showModal();
    dbPanel.refresh();
    if (scope === 'itemDB') warmSearch();
  }
  dbDlg.querySelector('[data-x="close"]').addEventListener('click', () => dbDlg.close());

  // 趁使用者還在看清單，先把中文搜尋要用的翻譯分段準備好
  let warming = false;
  async function warmSearch() {
    if (warming) return;
    warming = true;
    try {
      while (dbDlg.open) {
        await new Promise((r) => setTimeout(r, 60));
        if ((await App.call('ctl.warm')).percent === undefined) break;
      }
    } finally { warming = false; }
  }

  // 共用物品存在瀏覽器（桌面新介面也存在這裡，不動舊版的 Settings.xml）
  const SHARED = 'pobSharedItems';
  let sharedReady = null;
  async function saveShared() {
    if (!sharedReady) return;
    await sharedReady;
    const s = await App.call('shared.get');
    localStorage.setItem(SHARED, JSON.stringify(s));
  }
  function loadShared() {
    sharedReady = sharedReady || (async () => {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(SHARED) || 'null'); } catch (e) { /* 壞掉就當作沒有 */ }
      if (s) await App.call('shared.set', s);
    })();
    return sharedReady;
  }
  window.pob.onEvent((m) => { if (m.event === 'ready') { sharedReady = null; loadShared(); } });

  // ---------- 數值來源 ----------
  const bdDlg = makeDialog('brBreakdown', 'br-bd', '<h3></h3><div class="br-bd-body"></div><div class="dialog-actions"><span style="flex:1"></span><button type="button">關閉</button></div>');
  bdDlg.querySelector('button').addEventListener('click', () => bdDlg.close());
  async function breakdown(title, load) {
    let r;
    try { r = await load(); } catch (e) { App.toast(e.message, true); return; }
    bdDlg.querySelector('h3').textContent = title + '：數值來源';
    bdDlg.querySelector('.br-bd-body').innerHTML = r.sections.map((s) => (s.kind === 'text'
      ? `<div class="bd-text">${s.lines.map((l) => `<div>${pobColor(l, '#e6dfd0') || '&nbsp;'}</div>`).join('')}</div>`
      : `<div class="bd-table">${s.label ? `<div class="br-list-title">${pobColor(s.label, '#d8b870')}</div>` : ''}<table><tr>${s.head.map((h) => `<th>${pobColor(h)}</th>`).join('')}</tr>${s.rows.map((x) => `<tr>${x.map((t) => `<td>${pobColor(t, '#e6dfd0')}</td>`).join('')}</tr>`).join('')}</table>${s.footer ? `<div class="muted small">${pobColor(s.footer).replace(/\n/g, '<br>')}</div>` : ''}</div>`)).join('') || '<div class="muted">這個數字沒有其他來源（就是基礎值，或目前是 0）。</div>';
    bdDlg.showModal();
  }

  // ---------- 左側：等級、血液昇華、整組切換、主要技能的階段／召喚物 ----------
  const charBox = document.getElementById('charPanel');
  charBox.innerHTML = '<div></div><div></div>';
  const side = ['character', 'mainSkill'].map((scope, i) => new Panel(charBox.children[i], scope, { after: buildEdited }));
  App.onPanel = () => { charBox.hidden = !App.state.info; if (App.state.info) side.forEach((p) => p.refresh()); };

  window.Bridge = { breakdown, Panel, open, openItem, editItem, openThenItem, openDb, saveShared, loadShared, buildEdited, tipHtml, showTip, hideTip };
})();
