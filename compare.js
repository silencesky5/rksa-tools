// POB 台服版 新介面：比較頁（比較對象隨 Build 儲存；勾選試穿、複製裝備、套用天賦與設定）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const RARITY = { NORMAL: ink('#c8c8c8'), MAGIC: ink('#8888ff'), RARE: ink('#ffff77'), UNIQUE: ink('#af6025'), RELIC: ink('#60c060') };

  const page = $('tab-compare');
  page.innerHTML = `
    <div class="items-toolbar">
      <label class="muted">比較對象 <select id="cmpSel"></select></label>
      <button id="cmpAdd" class="primary">新增比較對象</button>
      <button id="cmpRemove" class="danger">移除</button>
      <span style="flex:1"></span>
      <button id="cmpAll" title="裝備、天賦、寶石、設定全部換成對方的，再一塊一塊換回自己的，看哪裡掉最多">全部套用</button>
      <button id="cmpUndo" title="退回上一次在比較頁套用或換上的東西">復原</button>
    </div>
    <div id="cmpEmpty" class="empty">還沒有比較對象。按「新增比較對象」貼上對方的分享碼或 pobb.in 網址。</div>
    <div id="cmpBody" class="cmp-layout" hidden>
      <div class="card-box">
        <div class="box-head">數值比較 <span id="cmpSkills" class="muted small"></span></div>
        <table class="cmp-table"><thead><tr><th></th><th id="cmpMineName">我</th><th id="cmpTheirName">對方</th><th>差距</th></tr></thead><tbody id="cmpRows"></tbody></table>
      </div>
      <div>
        <div class="card-box">
          <div class="box-head">換成對方的哪一塊差最多 <span id="cmpBlocksHint" class="muted small">用你目前的主要技能算；按「套用」會真的改你的 Build，可以按上面的「復原」退回。</span></div>
          <div id="cmpAllLine" class="cmp-try"></div>
          <table class="cmp-table cmp-blocks"><thead><tr><th>區塊</th><th>換成對方的</th><th></th><th id="cmpOrigHead" hidden>換回原本的</th><th id="cmpOrigHead2" hidden></th></tr></thead><tbody id="cmpBlocks"></tbody></table>
        </div>
        <div class="card-box">
          <div class="box-head">裝備 <span class="muted small">勾選對方的裝備試穿，看全部換上後的變化（不會改到你的 Build）</span></div>
          <div id="cmpTry" class="cmp-try"></div>
          <table class="cmp-table cmp-items"><thead><tr><th></th><th>部位</th><th>我的</th><th>對方的</th><th>單換這件</th><th></th></tr></thead><tbody id="cmpItems"></tbody></table>
          <div class="item-actions"><button id="cmpCopyChecked">把勾選的複製到我的 Build（不換上）</button><button id="cmpUseChecked" class="primary">複製並換上</button></div>
        </div>
        <div id="cmpTip" class="tooltip empty">點對方的裝備，這裡會顯示物品卡和換到你身上的變化。</div>
      </div>
    </div>
    <dialog id="cmpAddDialog">
      <h3>新增比較對象</h3>
      <p class="muted small">貼上 POB 分享碼，或 pobb.in、pob.codes 的網址。</p>
      <input id="cmpLabel" placeholder="名稱（可空白）" style="width:100%;margin-bottom:6px">
      <textarea id="cmpCode" rows="6" placeholder="eNrt… 或 https://pobb.in/…"></textarea>
      <div class="dialog-actions"><button id="cmpAddCancel">取消</button><button id="cmpAddOk" class="primary">匯入</button></div>
    </dialog>`;

  const st = { list: null, checked: new Set() };
  const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
  const sign = (n, d = 0) => (n > 0 ? '+' : '') + (d ? n.toFixed(d) : fmt(n));

  function metricsHtml(base, m) {
    if (!m) return '';
    const dps = m.dps - base.dps, pct = base.dps > 0 ? dps / base.dps * 100 : 0;
    const ehp = m.ehp - base.ehp;
    const col = (v) => v > 0.5 ? 'var(--good)' : v < -0.5 ? 'var(--danger, #e05050)' : 'var(--muted)';
    const res = ['fire', 'cold', 'lightning'].map((k, i) => {
      const d = m[k] - base[k];
      return d ? `<span style="color:${col(d)}">${['火', '冰', '電'][i]}${sign(d)}</span>` : '';
    }).filter(Boolean).join(' ');
    return `<span style="color:${col(dps)}">DPS ${sign(pct, 1)}%</span> <span style="color:${col(ehp)}">有效生命 ${sign(ehp)}</span> ${res}`;
  }

  function nameHtml(i) {
    return i ? `<span style="color:${RARITY[i.rarity] || ink('#e6dfd0')}">${escapeHtml(i.name)}</span><div class="muted small">${escapeHtml(i.base || '')}</div>` : '<span class="muted">（空）</span>';
  }

  async function loadList() {
    st.list = await App.call('compare.list');
    const has = st.list.entries.length > 0;
    $('cmpSel').innerHTML = st.list.entries.map((e) => `<option value="${e.index}"${e.index === st.list.active ? ' selected' : ''}>${escapeHtml(e.label)}${e.class ? '・' + escapeHtml(e.class) : ''}${e.level ? ' Lv' + e.level : ''}</option>`).join('');
    $('cmpEmpty').hidden = has;
    $('cmpBody').hidden = !has;
    ['cmpSel', 'cmpRemove', 'cmpAll'].forEach((id) => { $(id).disabled = !has; });
    return has;
  }

  async function loadSummary() {
    const s = await App.call('compare.summary', { index: +$('cmpSel').value });
    $('cmpMineName').textContent = s.mine.name || '我';
    $('cmpTheirName').textContent = s.theirs.name || '對方';
    $('cmpSkills').textContent = `我：${s.mine.skill || '—'}　對方：${s.theirs.skill || '—'}`;
    $('cmpRows').innerHTML = s.rows.map((r) => r.gap ? '<tr class="gap"><td colspan="4"></td></tr>' :
      `<tr><td>${pobColor((r.color || '') + r.label, '#c8c8c8')}</td><td class="num">${escapeHtml(r.mine)}</td><td class="num" style="color:${ink('#e0b060')}">${escapeHtml(r.theirs)}</td>
       <td class="num" style="color:${r.diff ? (r.better ? 'var(--good)' : 'var(--danger, #e05050)') : ''}">${r.diff ? escapeHtml(r.diff) + (r.pct != null ? ` <span class="small">(${sign(r.pct, 1)}%)</span>` : '') : ''}</td></tr>`).join('');
  }

  async function loadItems() {
    const r = await App.call('compare.items', { index: +$('cmpSel').value, checked: [...st.checked] });
    $('cmpItems').innerHTML = r.rows.map((x) => `<tr>
      <td>${x.theirs ? `<input type="checkbox" data-check="${escapeHtml(x.slot)}"${st.checked.has(x.slot) ? ' checked' : ''}>` : ''}</td>
      <td class="muted">${escapeHtml(x.label)}</td><td>${x.mine ? `<span class="cmp-hover" data-mytip="${escapeHtml(x.slot)}">${nameHtml(x.mine)}</span>` : nameHtml(null)}</td>
      <td>${x.theirs ? `<a href="#" data-tip="${escapeHtml(x.slot)}">${nameHtml(x.theirs)}</a>` : nameHtml(null)}</td>
      <td class="small">${metricsHtml(r.base, x.single)}</td>
      <td>${x.theirs ? `<button class="small" data-copy="${escapeHtml(x.slot)}" title="把這件加到我的物品清單（不換上，到裝備頁自己換）">新增</button>` : ''}</td></tr>`).join('');
    $('cmpTry').innerHTML = st.checked.size ? `勾選 ${st.checked.size} 件全部換上：${metricsHtml(r.base, r.combined)}` : '<span class="muted small">還沒勾選。</span>';
    $('cmpCopyChecked').disabled = $('cmpUseChecked').disabled = !st.checked.size;
    await tryPanel();
  }

  // zhTW 12-08（站長：勾了之後左邊面板沒變）：勾選試穿時左側面板顯示全部換上後的數值，取消勾選或離開比較頁就還原
  let panelTry = false;
  async function tryPanel() {
    if (st.checked.size) {
      const panel = await App.call('compare.tryPanel', { index: +$('cmpSel').value, checked: [...st.checked] });
      if (!panel.none) { App.showPanel(panel); panelTry = true; return; }
    }
    if (panelTry) { panelTry = false; await App.refreshPanel(); }
  }

  // zhTW 12-08（站長：滑鼠移上去看裝備素質）：我的／對方的裝備名稱滑過就跳物品卡
  let hoverTimer = null;
  let hoverKey = null;
  function hoverBox() {
    let el = document.getElementById('cmpHover');
    if (!el) { el = document.createElement('div'); el.id = 'cmpHover'; el.className = 'tooltip cmp-hover-tip'; el.hidden = true; document.body.appendChild(el); }
    return el;
  }
  function placeHover(el, target) {
    const r = target.getBoundingClientRect();
    el.style.left = '0px'; el.style.top = '0px';
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = r.right + 12;
    if (x + w > window.innerWidth - 8) x = Math.max(8, r.left - w - 12);
    const y = Math.min(Math.max(8, r.top - 20), window.innerHeight - h - 8);
    el.style.left = x + 'px'; el.style.top = Math.max(8, y) + 'px';
  }
  function hideHover() { clearTimeout(hoverTimer); hoverKey = null; hoverBox().hidden = true; }
  $('cmpItems').addEventListener('mouseover', (e) => {
    const t = e.target.closest('[data-tip], [data-mytip]');
    if (!t) return;
    const key = (t.dataset.tip ? 'theirs:' + t.dataset.tip : 'mine:' + t.dataset.mytip);
    if (key === hoverKey) return;
    hoverKey = key;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(async () => {
      const r = t.dataset.tip
        ? await App.call('compare.itemTooltip', { index: +$('cmpSel').value, slot: t.dataset.tip })
        : await App.call('compare.myItemTooltip', { slot: t.dataset.mytip });
      if (hoverKey !== key) return;
      const el = hoverBox();
      el.innerHTML = tooltipHtml(r.lines);
      el.hidden = false;
      placeHover(el, t);
    }, 150);
  });
  $('cmpItems').addEventListener('mouseout', (e) => {
    const t = e.target.closest('[data-tip], [data-mytip]');
    if (t && !t.contains(e.relatedTarget)) hideHover();
  });

  // 四塊比較（zhTW 12-08）：每塊換成對方的數值，差最多的排前面；套用後可以換回原本的
  function deltaHtml(base, m, err) {
    if (err) return `<span class="muted small" title="${escapeHtml(err)}">算不出來</span>`;
    if (!m) return '';
    const d = m.dps - base.dps, pct = base.dps > 0 ? d / base.dps * 100 : (m.dps > 0 ? 100 : 0);
    const e = m.ehp - base.ehp;
    const col = (v) => v > 0.5 ? 'var(--good)' : v < -0.5 ? 'var(--danger, #e05050)' : 'var(--muted)';
    return `<b style="color:${col(pct)}">DPS ${sign(pct, 1)}%</b> <span class="muted small">(${fmt(m.dps)})</span><div class="small" style="color:${col(e)}">有效生命 ${sign(e)}</div>`;
  }
  const BLOCK_NOTE = { items: '物品給的技能會跟著換', tree: '含等級、職業、昇華', skills: '含主要技能', config: '含盜賊、萬神殿' };
  async function loadBlocks() {
    const r = await App.call('compare.blocks', { index: +$('cmpSel').value, all: true });
    const orig = r.undo > 0 ? await App.call('compare.blocks', { from: 'original' }).catch(() => null) : null; // 剛好被復原掉就不顯示
    const origById = {};
    (orig ? orig.blocks : []).forEach((b) => { origById[b.id] = b; });
    const score = (b) => b.m && r.base.dps > 0 ? Math.abs(b.m.dps - r.base.dps) / r.base.dps : -1;
    const rows = r.blocks.slice().sort((a, b) => score(b) - score(a));
    $('cmpOrigHead').hidden = $('cmpOrigHead2').hidden = !orig;
    $('cmpBlocks').innerHTML = rows.map((b) => {
      const o = origById[b.id];
      const same = b.m && Math.abs(b.m.dps - r.base.dps) < 0.5 && Math.abs(b.m.ehp - r.base.ehp) < 0.5;
      return `<tr><td><b>${escapeHtml(b.label)}</b><div class="muted small">${BLOCK_NOTE[b.id] || ''}${b.lostJewels ? `<br><span style="color:${ink('#e0b060')}">${b.id === 'tree' ? `你有 ${b.lostJewels} 顆珠寶在對方天賦沒有插槽` : `對方有 ${b.lostJewels} 顆珠寶在你的天賦沒有插槽`}</span>` : ''}</div></td>
        <td>${same ? '<span class="muted small">一樣</span>' : deltaHtml(r.base, b.m, b.error)}</td>
        <td>${b.error || same ? '' : `<button class="small primary" data-apply="${b.id}">套用到我的 Build</button>`}</td>
        ${orig ? `<td>${o ? (o.m && Math.abs(o.m.dps - orig.base.dps) < 0.5 && Math.abs(o.m.ehp - orig.base.ehp) < 0.5 ? '<span class="muted small">一樣</span>' : deltaHtml(orig.base, o.m, o.error)) : ''}</td>
        <td>${o && o.m && !(Math.abs(o.m.dps - orig.base.dps) < 0.5 && Math.abs(o.m.ehp - orig.base.ehp) < 0.5) ? `<button class="small" data-restore="${b.id}">換回原本的</button>` : ''}</td>` : ''}</tr>`;
    }).join('');
    $('cmpAllLine').innerHTML = r.all ? `四塊全部換成對方的：${deltaHtml(r.base, r.all).replace('<div class="small"', ' <span class="small"').replace('</div>', '</span>')}` : '';
    $('cmpUndo').disabled = !r.undo;
    $('cmpUndo').textContent = r.undo ? `復原（${r.undo}）` : '復原';
  }

  async function load() {
    if (!App.state.info) return;
    if (await loadList()) await App.busy('比較', async () => { await loadSummary(); await loadBlocks(); await loadItems(); });
  }

  $('cmpSel').addEventListener('change', () => { st.checked.clear(); load(); });
  $('cmpAdd').addEventListener('click', () => { $('cmpCode').value = ''; $('cmpLabel').value = ''; $('cmpAddDialog').showModal(); });
  $('cmpAddCancel').addEventListener('click', () => $('cmpAddDialog').close());
  $('cmpAddOk').addEventListener('click', async () => {
    const text = $('cmpCode').value.trim();
    if (!text) return;
    $('cmpAddDialog').close();
    try {
      await App.busy('匯入比較對象', async () => {
        const code = await window.pob.resolveCode(text);
        await App.call('compare.importCode', { code, label: $('cmpLabel').value });
      });
      st.checked.clear();
      await load();
    } catch (e) { /* busy 已顯示 */ }
  });
  $('cmpRemove').addEventListener('click', async () => {
    if (!confirm('移除這個比較對象？')) return;
    await App.call('compare.remove', { index: +$('cmpSel').value });
    st.checked.clear();
    await load();
  });
  async function act(label, fn, reloaded) {
    try {
      await App.busy(label, fn);
      await App.refreshPanel();
      if (reloaded) App.onBuildChanged.forEach((f) => f()); // Build 重新載入過：其他頁也要重讀（這頁也在裡面）
      else await load();
    } catch (e) { /* shown */ }
  }
  const applyBlocks = (blocks, from, label) => act(label, async () => {
    const r = await App.call('compare.applyBlocks', { index: +$('cmpSel').value, blocks, from });
    App.toast(`${label}完成${r.lostJewels ? `（${r.lostJewels} 顆珠寶放不進你的天賦插槽）` : ''}，可以按「復原」退回。`);
  }, true);
  $('cmpBlocks').addEventListener('click', (e) => {
    const a = e.target.closest('[data-apply]');
    if (a) return applyBlocks([a.dataset.apply], 'theirs', '套用對方的' + a.closest('tr').querySelector('b').textContent);
    const r = e.target.closest('[data-restore]');
    if (r) return applyBlocks([r.dataset.restore], 'original', '換回原本的' + r.closest('tr').querySelector('b').textContent);
  });
  $('cmpAll').addEventListener('click', () => {
    if (!confirm('把裝備、天賦、寶石、設定全部換成對方的？\n之後可以一塊一塊「換回原本的」，或按「復原」整個退回。')) return;
    applyBlocks(['items', 'tree', 'skills', 'config'], 'theirs', '全部套用');
  });
  $('cmpUndo').addEventListener('click', () => act('復原', () => App.call('compare.undoApply'), true));
  $('cmpItems').addEventListener('change', (e) => {
    const s = e.target.dataset.check;
    if (!s) return;
    if (e.target.checked) st.checked.add(s); else st.checked.delete(s);
    App.busy('試穿', loadItems);
  });
  $('cmpItems').addEventListener('click', async (e) => {
    const tip = e.target.closest('[data-tip]');
    if (tip) {
      e.preventDefault();
      const r = await App.call('compare.itemTooltip', { index: +$('cmpSel').value, slot: tip.dataset.tip });
      $('cmpTip').classList.remove('empty');
      $('cmpTip').innerHTML = tooltipHtml(r.lines);
      return;
    }
    const b = e.target.closest('[data-copy]');
    if (b) act('新增對方裝備', async () => { await App.call('compare.copyItem', { index: +$('cmpSel').value, slot: b.dataset.copy, use: false }); App.toast('已加到你的物品清單（標「抄」），到裝備頁自己換上。'); });
  });
  $('cmpCopyChecked').addEventListener('click', () => act('複製裝備', () => App.call('compare.copyItem', { index: +$('cmpSel').value, slots: [...st.checked], use: false })));
  $('cmpUseChecked').addEventListener('click', () => act('複製並換上', async () => { await App.call('compare.copyItem', { index: +$('cmpSel').value, slots: [...st.checked], use: true }); st.checked.clear(); }));

  document.addEventListener('tabshown', (e) => {
    if (e.detail === 'compare') load();
    else { hideHover(); if (panelTry) { panelTry = false; App.refreshPanel(); } } // 離開比較頁：左側面板回到自己的數值
  });
  App.onBuildChanged.push(() => { st.checked.clear(); if (!page.hidden) load(); });
})();
