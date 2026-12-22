// zhTW: 升級清單（POB 首頁，站長 12-22 選的 B 版面）：貼帳號或開 Build，直接列出先改哪一件最有感
// 計算在 src/Api/MethodsUpgrade.lua（逐項試算，不改 Build）；查價與市集網址用 web/site/tradealert.js（桌面版沒有就不顯示）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const page = $('tab-upgrade');
  const esc = window.escapeHtml;
  const SMALL = 1; // 低於 1% 的收起來
  const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
  const trade = () => window.TradeAlert;
  const KIND = { gear: '裝備', gem: '寶石', tree: '天賦' };

  page.innerHTML = `
    <div id="upStart" class="up-start">
      <h2>貼上帳號，看先換哪一件</h2>
      <p>會逐項試算你的裝備、寶石和天賦，照增加的傷害排好。</p>
      <form id="upForm"><input id="upAccount" placeholder="台服帳號（名字#1234）或 Build 網址" autocomplete="off" aria-label="台服帳號或 Build 網址"><button class="primary">讀取</button></form>
      <div class="up-alt"><button id="upCode">貼上匯入碼</button><button id="upNew">自己從頭配</button></div>
      <div id="upRecent"></div>
    </div>
    <div id="upMain" hidden>
      <div class="up-head">
        <div class="up-title"><strong id="upTitle"></strong><span id="upSub"></span></div>
        <div class="up-prog" id="upProg"><i></i></div>
      </div>
      <div class="up-bar">
        <label>計算技能 <select id="upSkill"></select></label>
        <label><input type="checkbox" id="upKeep" checked> 生命、抗性、跑速不能變差</label>
        <label id="upLeagueBox" hidden>聯盟 <select id="upLeague"></select></label>
        <label id="upSortBox" hidden>排序 <select id="upSort"><option value="pct">傷害增加最多</option><option value="value">最划算（先查價）</option></select></label>
        <button id="upAgain">重新計算</button>
      </div>
      <div id="upDef" class="up-def"></div>
      <ol id="upList" class="up-list"></ol>
      <button id="upMore" class="up-more" hidden></button>
      <p id="upNote" class="muted small"></p>
    </div>`;

  let run = 0;          // 每次重算加一，舊的迴圈看到就停
  let rows = [];
  let info = null;
  let last = null;      // 最後一次 upgrade.step 的結果
  let startedRev = -1;
  let showSmall = false;
  const prices = {};    // id → { chaos, text, url, err, busy }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- 還沒開 Build ----------
  function renderRecent() {
    const list = App.state.builds.slice(0, 5);
    $('upRecent').innerHTML = list.length ? `<h3>最近的 Build</h3><div class="up-recent">${list.map((b, i) => `<button data-i="${i}">${esc(b.name)}</button>`).join('')}</div>` : '';
  }
  $('upRecent').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (b) window.__open(App.state.builds[+b.dataset.i].path);
  });
  const game2 = window.RKSA_GAME === 2; // 2 代沒有台服角色匯入，這格只收 Build 網址或分享碼
  if (game2) {
    $('upForm').parentElement.querySelector('h2').textContent = '貼上 Build，看先換哪一件';
    $('upAccount').placeholder = 'Build 網址或分享碼（pobb.in、maxroll、poe.ninja…）';
    $('upAccount').setAttribute('aria-label', 'Build 網址或分享碼');
  }
  $('upForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('upAccount').value.trim();
    if (game2) { if (text) App.importText(text); return; }
    $('btnTwImport').click();
    if (text) { $('twAccount').value = text; $('twLoad').click(); }
  });
  $('upCode').addEventListener('click', () => $('btnImportCode').click());
  $('upNew').addEventListener('click', () => $('btnNewBuild').click());

  // ---------- 計算 ----------
  async function start() {
    const my = ++run;
    rows = [];
    last = null;
    showSmall = false;
    Object.keys(prices).forEach((k) => delete prices[k]);
    try {
      const panel = await App.call('stats.panel');
      if (my !== run) return;
      $('upSkill').innerHTML = (panel.skills || []).map((s, i) => `<option value="${i}"${s.main ? ' selected' : ''}>${esc(s.label)}</option>`).join('');
      App.state.mainSkills = panel.skills || [];
      info = await App.call('upgrade.start', { keep: $('upKeep').checked });
      if (my !== run) return;
      startedRev = info.rev;
      render();
      for (;;) {
        const r = await App.call('upgrade.step');
        if (my !== run) return;
        if (r.stale) { if (!page.hidden) start(); else startedRev = -1; return; }
        last = r;
        rows = r.rows;
        render();
        if (r.done) return;
        await sleep(0);
      }
    } catch (e) {
      if (my !== run) return;
      $('upTitle').textContent = '算不出來';
      $('upSub').textContent = e.message;
      $('upProg').hidden = true;
    }
  }

  function check() {
    const has = !!App.state.info;
    document.body.classList.toggle('no-build', !has);
    $('upStart').hidden = has;
    $('upMain').hidden = !has;
    if (!has) { renderRecent(); return; }
    loadLeagues();
    if (startedRev !== App.state.rev) start();
  }

  // ---------- 清單 ----------
  const value = (r) => (prices[r.id] && prices[r.id].chaos ? r.pct / prices[r.id].chaos : r.kind === 'tree' ? Infinity : -1);
  function sorted() {
    const by = $('upSort').value === 'value' ? (a, b) => value(b) - value(a) || b.pct - a.pct : (a, b) => b.pct - a.pct;
    return [...rows].sort(by);
  }
  const what = (r) => (r.kind === 'tree' ? r.name : r.kind === 'gem' && r.gemId ? '換輔助寶石' : r.kind === 'gem' ? r.name : r.label);

  const verb = (r) => (r.kind === 'tree' ? `點「${r.name}」` : r.kind === 'gem' && !r.gemId ? `升「${r.name}」` : r.kind === 'gem' ? '換輔助寶石' : `換${r.label}`);

  function render() {
    const list = sorted();
    const done = last && last.done;
    const top = [...rows].sort((a, b) => b.pct - a.pct)[0];
    $('upTitle').textContent = top && top.pct >= SMALL ? `${done ? '先' : '目前最有感：'}${verb(top)}，傷害 +${top.pct.toFixed(1)}%` : done ? '單改一件都不到 1%，已經很完整了' : '計算中…';
    const i = App.state.info || {};
    $('upSub').textContent = [`${i.ascendancy || i.className || ''} ${i.level || ''}`.trim(), info.skill, `目前 ${fmt(info.dps)} DPS`].filter(Boolean).join('・') +
      (done ? '' : `　正在算${last ? last.stage : ''}（${last ? last.finished : 0}/${last ? last.total : '…'}）`);
    $('upProg').hidden = !!done;
    $('upProg').firstElementChild.style.width = last ? Math.round(last.finished / last.total * 100) + '%' : '0';
    const def = last ? last.defence : [];
    $('upDef').hidden = !def.length;
    $('upDef').innerHTML = def.length ? `<b>抗性不足</b>${def.map((d) => `<span>${esc(d.element)} ${d.now}%${d.element === '混沌' ? '' : `，還差 ${d.max - d.now}%`}</span>`).join('')}` : '';
    const big = list.filter((r) => r.pct >= SMALL);
    const small = list.filter((r) => r.pct < SMALL);
    const open = new Set([...page.querySelectorAll('.up-row details[open]')].map((d) => d.closest('.up-row').dataset.id));
    $('upList').innerHTML = (showSmall ? big.concat(small) : big).map((r) => rowHtml(r, open.has(r.id))).join('');
    $('upMore').hidden = !small.length || showSmall;
    $('upMore').textContent = `另外 ${small.length} 項不到 1%，全部顯示`;
    $('upNote').textContent = done ? '每一項都是「只改這一件」的結果，一起改的總和會不同。裝備用次高階詞綴的中間值計算。' +
      (info.skipped.length ? `傳奇裝備沒有算：${info.skipped.join('、')}。` : '') : '';
  }

  function rowHtml(r, open) {
    const p = prices[r.id];
    const side = [r.life ? `生命 ${r.life > 0 ? '+' : ''}${r.life}` : '', r.es ? `能量護盾 ${r.es > 0 ? '+' : ''}${r.es}` : ''].filter(Boolean).join('、');
    let main;
    if (r.kind === 'gear') main = r.same ? `把「${esc(r.remove)}」提高到「${esc(r.add)}」` : r.remove ? `找有「${esc(r.add)}」的，可以不要「${esc(r.remove)}」` : `補上「${esc(r.add)}」，這件還有空位`;
    else if (r.kind === 'gem') main = r.gemId ? `「${esc(r.remove)}」換成「${esc(r.add)}」` : `${esc(r.remove)} 換成 ${esc(r.add)}${r.corrupted ? '（要汙染過的）' : ''}`;
    else main = r.remove ? `點 ${esc(r.add)}，拆掉 ${esc(r.remove)}` : `點 ${esc(r.add)}（${r.points} 點，你有剩餘點數）`;
    const more = [];
    if (r.effect && r.effect.length) more.push(`<p>${r.effect.map(esc).join('<br>')}</p>`);
    if (r.others && r.others.length) more.push(`<p>也可以：${r.others.map((o) => `${esc(o.text)}（+${o.pct.toFixed(1)}%）`).join('、')}</p>`);
    if (r.locked) more.push('<p>身上這件已汙染，不能直接改，要買另一件。</p>');
    if (r.kind === 'gear') {
      if (trade()) more.push(`<p>市集搜尋條件：</p>${r.market.map((m, i) => `<label><input type="checkbox" data-cond="${i}"${m.off ? '' : ' checked'}> ${esc(m.text)}${m.value !== undefined && m.value !== null ? `，至少 ${minOf(m)}` : ''}</label>`).join('')}`);
      more.push('<p><button data-act="add">放進裝備清單比較</button></p>');
    }
    const act = r.kind === 'tree' ? '<button class="primary" data-act="tree">在天賦樹上看</button>'
      : trade() ? `<button data-act="price"${p && p.busy ? ' disabled' : ''}>${p && p.busy ? '查詢中' : '查價'}</button><button class="primary" data-act="market">去市集</button>`
        : r.kind === 'gem' ? '<button data-act="skills">到技能頁換</button>' : '';
    return `<li class="up-row" data-id="${esc(r.id)}"><i class="up-ic" style="${iconPos(r)}"></i>
      <div class="up-what"><strong>${esc(what(r))}</strong><span class="up-kind">${KIND[r.kind]}${r.kind === 'gear' ? '・' + esc(r.name) : ''}</span><p>${main}</p></div>
      <div class="up-gain"><b>+${r.pct.toFixed(1)}%</b>${side ? `<span>${side}</span>` : ''}</div>
      <div class="up-act">${act}</div>
      ${p && !p.busy ? `<div class="up-price">${p.err ? esc(p.err) : p.text}</div>` : ''}
      ${more.length ? `<details${open ? ' open' : ''}><summary>詳細</summary>${more.join('')}</details>` : ''}
    </li>`;
  }

  // 圖示：icons-cute.png 的格子編號（6 欄）
  const SLOT_ICON = { 'Weapon 1': 0, 'Weapon 2': 13, Helmet: 37, 'Body Armour': 38, Gloves: 39, Boots: 40, Amulet: 41, 'Ring 1': 42, 'Ring 2': 42, Belt: 43 };
  function iconPos(r) {
    const n = r.kind === 'tree' ? 20 : r.kind === 'gear' ? SLOT_ICON[r.id.slice(5)] ?? 18 : 19;
    return `background-position:${-(n % 6) * 40}px ${-Math.floor(n / 6) * 40}px`;
  }

  // ---------- 市集 ----------
  const minOf = (m) => { const v = m.value * (m.need ? 0.9 : 0.7); return Math.abs(v) >= 3 ? Math.floor(v) : m.value; };
  let gemNames = null;
  async function queryFor(r) {
    const q = { status: { option: 'available' } };
    if (r.kind === 'gem') {
      if (!gemNames) gemNames = new Set((await trade().loadItems()).filter((x) => !x.name).map((x) => x.type));
      const base = r.gemName;
      const name = [base, base + '輔助', base.replace(/輔助$/, '')].find((n) => gemNames.has(n));
      if (!name) throw new Error('市集清單找不到這顆寶石的名稱');
      q.type = name;
      q.filters = { misc_filters: { filters: { gem_level: { min: r.level }, quality: { min: r.quality } } } };
      return q;
    }
    q.stats = [{ type: 'and', filters: [] }];
    r.market.filter((m) => !m.off).forEach((m) => {
      const f = (id) => {
        if (m.option !== undefined) return { id, value: { option: m.option } };
        if (m.value === undefined || m.value === null) return { id };
        return { id, value: m.invert ? { max: -minOf(m) } : { min: minOf(m) } };
      };
      if (m.tradeIds.length === 1) q.stats[0].filters.push(f(m.tradeIds[0]));
      else q.stats.push({ type: 'count', value: { min: 1 }, filters: m.tradeIds.map(f) });
    });
    if (r.category) q.filters = { type_filters: { filters: { category: { option: r.category } } } };
    return q;
  }
  async function loadLeagues() {
    const sel = $('upLeague');
    if (!trade() || sel.dataset.loaded) return;
    $('upLeagueBox').hidden = $('upSortBox').hidden = false;
    sel.dataset.loaded = '1';
    try {
      const saved = localStorage.getItem('pobAlertLeague');
      sel.innerHTML = (await trade().leagues()).map((l) => `<option${l === saved ? ' selected' : ''}>${esc(l)}</option>`).join('');
    } catch (e) {
      delete sel.dataset.loaded;
      sel.innerHTML = '<option value="">讀不到聯盟</option>';
    }
  }
  $('upLeague').addEventListener('change', () => { localStorage.setItem('pobAlertLeague', $('upLeague').value); Object.keys(prices).forEach((k) => delete prices[k]); render(); });
  const CUR = { chaos: '混沌石', divine: '神聖石' };
  async function price(r) {
    if (!$('upLeague').value) { App.toast('讀不到台服聯盟，現在不能查價', true); return; }
    prices[r.id] = { busy: true };
    render();
    try {
      const d = await trade().preview($('upLeague').value, await queryFor(r));
      // 混沌石、神聖石各列最低價，不靠匯率比大小；匯率低到不合理（被釣魚報價拉低）時不拿來排「最划算」
      const low = {};
      d.listings.forEach((x) => { const p = x.price; if (p && CUR[p.currency] && !(low[p.currency] <= p.amount)) low[p.currency] = p.amount; });
      const rate = d.divine >= 10 ? d.divine : null;
      const worth = [low.chaos, low.divine && rate ? low.divine * rate : null].filter((x) => x);
      const parts = ['divine', 'chaos'].filter((c) => low[c]).map((c) => `<b>${low[c]} ${CUR[c]}</b>`);
      prices[r.id] = d.listings.length ? { chaos: worth.length ? Math.min(...worth) : null, url: d.url, text: `最低 ${parts.join(' 或 ') || esc(d.listings[0].priceText)}，共 ${d.total} 件` }
        : { url: d.url, err: '目前沒有人賣，可以在「詳細」少勾幾個條件' };
    } catch (e) { prices[r.id] = { err: '查不到價格：' + e.message }; }
    render();
  }
  async function market(r) {
    const known = prices[r.id] && prices[r.id].url;
    const win = window.open(known || 'about:blank', '_blank'); // 先開視窗，等資料回來再換網址，才不會被擋
    if (win) win.opener = null;
    if (known) return;
    try {
      if (!$('upLeague').value) throw new Error('讀不到台服聯盟');
      const url = await trade().tradeUrl($('upLeague').value, await queryFor(r));
      if (win) win.location.href = url; else App.toast('瀏覽器擋住了新分頁，請允許這個網站開啟', true);
    } catch (e) { if (win) win.close(); App.toast('開不了市集：' + e.message, true); }
  }

  $('upList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const r = rows.find((x) => x.id === b.closest('.up-row').dataset.id);
    if (!r) return;
    const tab = (t) => document.querySelector(`#tabs .tab[data-tab="${t}"]`).click();
    if (b.dataset.act === 'price') price(r);
    else if (b.dataset.act === 'market') market(r);
    else if (b.dataset.act === 'skills') tab('skills');
    else if (b.dataset.act === 'tree') { tab('tree'); $('trSearch').value = `"${r.search}"`; $('trSearch').dispatchEvent(new Event('input')); }
    else if (b.dataset.act === 'add') {
      b.disabled = true;
      await App.busy('加入裝備清單', () => App.call('upgrade.addItem', { id: r.id }));
      startedRev = App.state.rev; // 只是多一件沒裝備的，清單不用重算
      App.toast('已放進裝備清單，身上的沒有換');
    }
  });
  $('upList').addEventListener('change', (e) => {
    if (e.target.dataset.cond === undefined) return;
    const r = rows.find((x) => x.id === e.target.closest('.up-row').dataset.id);
    r.market[+e.target.dataset.cond].off = !e.target.checked;
    delete prices[r.id];
    render();
  });
  $('upMore').addEventListener('click', () => { showSmall = true; render(); });
  $('upSort').addEventListener('change', render);
  $('upKeep').addEventListener('change', start);
  $('upAgain').addEventListener('click', start);
  $('upSkill').addEventListener('change', async (e) => {
    const s = App.state.mainSkills[+e.target.value];
    if (!s) return;
    await App.busy('切換技能', async () => { await App.call('skills.setMain', { group: s.group, active: s.active }); await App.refreshPanel(); });
    document.dispatchEvent(new CustomEvent('mainskillchanged'));
    start();
  });
  document.addEventListener('mainskillchanged', () => { if (!page.hidden && startedRev !== App.state.rev) start(); });
  document.addEventListener('buildedited', () => { if (!page.hidden) check(); });
  document.addEventListener('tabshown', (e) => { document.body.classList.toggle('on-upgrade', e.detail === 'upgrade'); if (e.detail === 'upgrade') check(); });
  // 開了別的 Build：在「我的 Build」頁開的就帶回升級清單
  App.onBuildChanged.push(() => {
    startedRev = -1;
    if (!$('tab-builds').hidden) document.querySelector('#tabs .tab[data-tab="upgrade"]').click();
    else if (!page.hidden) check();
  });
  document.body.classList.add('on-upgrade');
  setTimeout(check, 300); // 等最近的 Build 清單讀完
})();
