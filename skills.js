// POB 台服版 新介面：技能頁
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const GEM_COLOR = { str: ink('#e05030'), dex: ink('#70ff70'), int: ink('#7070ff') };

  const page = $('tab-skills');
  page.innerHTML = `
    <div class="items-toolbar">
      <label class="muted">技能配置 <select id="skillSet"></select></label><button id="btnSkillSets">管理</button>
      <button id="btnAddGroup">新增技能組</button>
      <button id="btnSkUndo" title="Ctrl+Z">復原</button>
      <button id="btnSkRedo" title="Ctrl+Y">重做</button>
      <label class="muted small" title="技能組前面顯示裝備部位圖示"><input type="checkbox" id="skSlotIcons"> 部位圖示</label>
      <button id="btnGemOptions" title="寶石排序、預設等級與品質、顯示哪些輔助寶石">寶石選項</button>
    </div>
    <div id="gemOptions" class="card-box br-inline calc-skill" hidden></div>
    <div class="skills-layout">
      <div id="groupList" class="group-list"></div>
      <div id="groupDetail" class="card-box group-detail"><div class="empty">點選左邊的技能組。</div></div>
    </div>`;

  const state = { groups: [], slots: [], sel: null };

  function gemName(g) {
    return `<span style="color:${GEM_COLOR[g.color] || ink('#c8c8c8')}">${escapeHtml(g.name)}</span>`;
  }

  // 部位圖示（slots.png，Scenario 生成；順序見 SLOT_ICON）。可在工具列關掉
  const SLOT_ICON = {
    'Weapon 1': 0, 'Weapon 2': 1, 'Helmet': 2, 'Body Armour': 3, 'Gloves': 4, 'Boots': 5,
    'Amulet': 6, 'Ring 1': 7, 'Ring 2': 7, 'Ring 3': 7, 'Belt': 8, 'Weapon 1 Swap': 9, 'Weapon 2 Swap': 9,
  };
  const NO_SLOT_ICON = 11;
  let slotIcons = localStorage.getItem('skSlotIcons') !== '0';
  const slotIcon = (g) => {
    if (!slotIcons) return '';
    const i = g.slot in SLOT_ICON ? SLOT_ICON[g.slot] : NO_SLOT_ICON;
    return `<span class="sk-slot-icon" style="background-position:${-i * 34}px 0" title="${escapeHtml(g.slotLabel || '未指定欄位')}"></span>`;
  };

  function renderList() {
    $('groupList').innerHTML = state.groups.map((g) => `
      <div class="sk-group${g.index === state.sel ? ' selected' : ''}${g.enabled ? '' : ' off'}" data-g="${g.index}">
        ${slotIcon(g)}
        <div class="sk-main">
          <div class="sk-title">${escapeHtml(g.label || g.displayLabel || '（空的技能組）')}</div>
          <div class="muted small">${escapeHtml(g.slotLabel || '未指定欄位')}${g.fromItem ? '・來自裝備' : ''}・${g.gems.length} 顆</div>
        </div>
        <label class="small" title="計入完整 DPS"><input type="checkbox" data-fulldps="${g.index}"${g.includeInFullDPS ? ' checked' : ''}> 完整</label>
        <label class="small" title="啟用"><input type="checkbox" data-enable="${g.index}"${g.enabled ? ' checked' : ''}> 啟用</label>
      </div>`).join('') || '<div class="empty">沒有技能組。</div>';
  }

  function renderDetail() {
    const g = state.groups.find((x) => x.index === state.sel);
    if (!g) { $('groupDetail').innerHTML = '<div class="empty">點選左邊的技能組。</div>'; return; }
    const slotOpts = ['<option value="">（未指定）</option>'].concat(state.slots.map((s) =>
      `<option value="${escapeHtml(s.slot)}"${s.slot === g.slot ? ' selected' : ''}>${escapeHtml(s.label)}</option>`)).join('');
    const actives = g.activeSkills.length > 1
      ? `<label class="muted">計算的技能 <select id="skActive">${g.activeSkills.map((n, i) => `<option value="${i + 1}"${i + 1 === g.mainActiveSkill ? ' selected' : ''}>${escapeHtml(n)}</option>`).join('')}</select></label>` : '';
    $('groupDetail').innerHTML = `
      <div class="sk-detail-head">
        <input id="skLabel" placeholder="${escapeHtml(g.displayLabel || '技能組名稱')}" value="${escapeHtml(g.label || '')}">
        <label class="muted">欄位 <select id="skSlot"${g.fromItem ? ' disabled' : ''}>${slotOpts}</select></label>
        ${actives}
        <span style="flex:1"></span>
        <button id="skDelete" class="danger"${g.fromItem ? ' disabled' : ''}>刪除技能組</button>
      </div>
      <div id="skGroupPanel" class="br-inline"></div>
      ${imbuedHtml(g)}
      <table class="gem-table">
        <tr><th></th><th>寶石</th><th>等級</th><th>品質</th><th>啟用</th><th></th></tr>
        ${g.gems.map((gem) => `<tr class="${gem.enabled ? '' : 'off'}" data-gemrow="${gem.index}">
          <td class="small muted">${gem.support ? '輔助' : '主動'}</td>
          <td>${gemName(gem)}${gem.error ? `<div class="warn">${escapeHtml(gem.error)}</div>` : ''}</td>
          <td><input type="number" min="1" max="40" data-level="${gem.index}" value="${gem.level}"></td>
          <td><input type="number" min="0" max="40" data-quality="${gem.index}" value="${gem.quality}"></td>
          <td><input type="checkbox" data-gemon="${gem.index}"${gem.enabled ? ' checked' : ''}></td>
          <td>${g.fromItem ? '' : `<button class="x" data-swap="${gem.index}" title="換成別顆寶石">換</button> <button class="x" data-remove="${gem.index}" title="移除">✕</button>`}</td></tr>`).join('')}
      </table>
      ${g.fromItem ? '<div class="muted small">這組技能來自裝備，不能加入或移除寶石。</div>' : `<div class="gem-add">
        <div class="gem-add-bar"><input id="gemSearch" placeholder="點這裡挑寶石，或輸入名稱（中文或英文）…" autocomplete="off">
        <select id="gemKind" title="只列主動或輔助"><option value="">全部</option><option value="support">輔助</option><option value="active">主動</option></select></div>
        <div id="gemResults" class="gem-results" hidden></div>
      </div>`}`;
    swap = null;
    const kind = $('gemKind');
    if (kind) kind.value = gemKind;
    groupPanel = new Bridge.Panel($('skGroupPanel'), 'gemGroup', { params: { group: g.index }, after: () => Bridge.buildEdited() });
    groupPanel.refresh();
  }

  // zhTW: 選寶石（清單、順序、DPS 增減由桌面版的寶石選單算；還在算的時候先顯示再更新）
  let groupPanel = null;
  let swap = null; // 要換掉的寶石編號
  let gemKind = '';
  let pickSeq = 0;
  const fmt = (n) => { const a = Math.abs(n); return (n < 0 ? '-' : '+') + (a >= 1e6 ? (a / 1e6).toFixed(1) + '百萬' : a >= 1e4 ? (a / 1e4).toFixed(1) + '萬' : a >= 10 ? Math.round(a) : a.toFixed(1)); };
  async function pickGems() {
    const seq = ++pickSeq;
    const box = $('gemResults');
    const group = state.sel;
    let r;
    do {
      try {
        r = await App.call('skills.gemPick', { group, gem: swap || undefined, query: $('gemSearch').value.trim(), kind: gemKind, limit: 80 });
      } catch (e) {
        if (seq === pickSeq) { box.hidden = false; box.innerHTML = `<div class="warn small" style="padding:6px">${escapeHtml(e.message)}</div>`; }
        return;
      }
      if (seq !== pickSeq || $('gemResults') !== box) return;
      const top = box.scrollTop;
      box.hidden = false;
      box.innerHTML = (swap ? '<div class="muted small" style="padding:4px 10px">選一顆來換掉原本的寶石</div>' : '') + r.gems.map((g) => `<div class="gem-result${g.support && !g.works ? ' no-use' : ''}" data-id="${escapeHtml(g.gemId)}"${g.support && !g.works ? ' title="這組技能用不到這顆輔助"' : ''}>${gemName(g)}` +
        `<span class="small">${g.delta ? `<b class="${g.delta > 0 ? 'up' : 'down'}">${fmt(g.delta)}</b> ` : ''}<span class="muted">${escapeHtml(g.en)}</span></span></div>`).join('') +
        (!r.gems.length ? '<div class="muted small" style="padding:6px">找不到。</div>'
          : r.busy ? '<div class="muted small" style="padding:6px">正在計算每顆的 DPS 增減…</div>'
            : r.total > r.gems.length ? `<div class="muted small" style="padding:6px">共 ${r.total} 顆，輸入名稱可以縮小範圍</div>` : '');
      box.scrollTop = top;
    } while (r.busy);
  }

  // zhTW: 注能輔助（站長 12-08）：一件裝備只能一個，要先選欄位；來自裝備的技能組沒有
  function imbuedHtml(g) {
    const im = g.imbued;
    if (!im) return '';
    if (window.RKSA_GAME === 2) return ''; // 2 代沒有注能
    const cur = im.name ? `${gemName({ name: im.name, color: im.color, support: true })}<button class="x" id="imClear" title="拿掉注能">✕</button>` : '<span class="muted">（無）</span>';
    return `<div class="sk-imbued"><span class="im-label">注能輔助</span>${cur}
      ${im.can ? `<span class="gem-add im-add"><input id="imSearch" placeholder="輸入輔助寶石名稱…" autocomplete="off"><div id="imResults" class="gem-results" hidden></div></span>` : `<span class="muted small">${escapeHtml(im.reason || '')}</span>`}</div>`;
  }

  async function load() {
    if (!App.state.info) return;
    const [r, sets] = await Promise.all([App.call('skills.groups'), App.call('skills.sets')]);
    state.groups = r.groups;
    state.slots = r.slots;
    if (!state.groups.find((g) => g.index === state.sel)) state.sel = r.main || (state.groups[0] && state.groups[0].index);
    $('skillSet').innerHTML = sets.map((s) => `<option value="${s.id}"${s.active ? ' selected' : ''}>${escapeHtml(s.title)}</option>`).join('');
    $('skillSet').disabled = sets.length < 2;
    if (!$('gemOptions').hidden) gemOptions.refresh();
    renderList();
    renderDetail();
  }

  async function changed(label, fn) {
    await App.busy(label, async () => {
      await fn();
      await App.refreshPanel();
      await load();
    });
  }

  // list events
  $('groupList').addEventListener('click', (e) => {
    if (e.target.closest('input, label')) return;
    const el = e.target.closest('.sk-group');
    if (!el) return;
    state.sel = +el.dataset.g;
    renderList();
    renderDetail();
  });
  $('groupList').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.enable) changed('切換技能組', () => App.call('skills.setGroup', { group: +t.dataset.enable, enabled: t.checked }));
    if (t.dataset.fulldps) changed('完整 DPS', () => App.call('skills.setGroup', { group: +t.dataset.fulldps, includeInFullDPS: t.checked }));
  });

  // detail events
  $('groupDetail').addEventListener('change', (e) => {
    const t = e.target;
    const group = state.sel;
    if (t.id === 'gemKind') { gemKind = t.value; pickGems(); return; }
    if (t.id === 'skLabel') changed('改名稱', () => App.call('skills.setGroup', { group, label: t.value }));
    else if (t.id === 'skSlot') changed('改欄位', () => App.call('skills.setGroup', { group, slot: t.value }));
    else if (t.id === 'skActive') changed('切換計算的技能', () => App.call('skills.setMain', { group, active: +t.value }));
    else if (t.dataset.level) changed('改等級', () => App.call('skills.setGem', { group, gem: +t.dataset.level, level: +t.value }));
    else if (t.dataset.quality) changed('改品質', () => App.call('skills.setGem', { group, gem: +t.dataset.quality, quality: +t.value }));
    else if (t.dataset.gemon) changed('切換寶石', () => App.call('skills.setGem', { group, gem: +t.dataset.gemon, enabled: t.checked }));
  });
  $('groupDetail').addEventListener('click', (e) => {
    const t = e.target;
    const group = state.sel;
    if (t.dataset.swap) { swap = +t.dataset.swap; $('gemSearch').value = ''; $('gemResults').hidden = false; $('gemSearch').focus(); pickGems(); }
    else if (t.dataset.remove) changed('移除寶石', () => App.call('skills.removeGem', { group, gem: +t.dataset.remove }));
    else if (t.id === 'imClear') changed('拿掉注能', () => App.call('skills.setImbued', { group, gemId: '' }));
    else if (t.closest('#imResults .gem-result')) {
      $('imResults').hidden = true;
      changed('注能', () => App.call('skills.setImbued', { group, gemId: t.closest('.gem-result').dataset.id }));
    }
    else if (t.id === 'skDelete') {
      const g = state.groups.find((x) => x.index === group);
      if (!confirm('刪除「' + (g.label || g.displayLabel || '技能組') + '」？（可以按復原救回來）')) return;
      changed('刪除技能組', () => App.call('skills.deleteGroup', { group }));
    } else {
      const item = t.closest('.gem-result');
      if (item) {
        $('gemResults').hidden = true;
        pickSeq++;
        const gem = swap || undefined;
        changed(gem ? '換寶石' : '加入寶石', () => App.call('skills.putGem', { group, gem, gemId: item.dataset.id }));
      }
    }
  });
  $('groupDetail').addEventListener('focusin', (e) => { if (e.target.id === 'gemSearch' && $('gemResults').hidden) pickGems(); });
  document.addEventListener('mousedown', (e) => {
    const box = $('gemResults');
    if (!box || box.hidden || e.target.closest('.gem-add, [data-swap]')) return;
    pickSeq++; box.hidden = true; swap = null;
  });
  // 滑過寶石看說明
  let tipFor = null;
  $('groupDetail').addEventListener('mouseover', (e) => {
    const row = e.target.closest('[data-gemrow]');
    const pick = e.target.closest('.gem-result');
    const el = row || pick;
    if (!el || el === tipFor) return;
    tipFor = el;
    Bridge.showTip(el, el.getBoundingClientRect(), () => App.call('skills.gemTooltip', row ? { group: state.sel, gem: +row.dataset.gemrow } : { gemId: pick.dataset.id }));
  });
  $('groupDetail').addEventListener('mouseout', (e) => { if (tipFor && !tipFor.contains(e.relatedTarget)) { tipFor = null; Bridge.hideTip(); } });
  const gemOptions = new Bridge.Panel($('gemOptions'), 'gemOptions', { after: () => Bridge.buildEdited() });
  $('btnGemOptions').addEventListener('click', () => { const b = $('gemOptions'); b.hidden = !b.hidden; if (!b.hidden) gemOptions.refresh(); });
  $('btnSkillSets').addEventListener('click', () => Bridge.open('skillSets'));
  document.addEventListener('buildedited', () => { if (!page.hidden) load(); });

  let searchTimer = null;
  $('groupDetail').addEventListener('input', (e) => {
    if (e.target.id !== 'gemSearch' && e.target.id !== 'imSearch') return;
    const imbued = e.target.id === 'imSearch';
    clearTimeout(searchTimer);
    if (!imbued) { searchTimer = setTimeout(pickGems, 200); return; } // zhTW
    searchTimer = setTimeout(async () => {
      const q = e.target.value.trim();
      const box = $('imResults');
      if (!q) { box.hidden = true; return; }
      const r = await App.call('skills.searchGems', { query: q, limit: 30, support: true, imbued: true });
      box.hidden = false;
      box.innerHTML = r.gems.map((g) => `<div class="gem-result" data-id="${escapeHtml(g.gemId)}">${gemName(g)}<span class="muted small">${escapeHtml(g.en)}</span></div>`).join('') ||
        '<div class="muted small" style="padding:6px">找不到。</div>';
    }, 200);
  });

  $('btnAddGroup').addEventListener('click', () => changed('新增技能組', async () => {
    const r = await App.call('skills.addGroup', {});
    state.sel = r.group;
  }));
  $('skSlotIcons').checked = slotIcons;
  $('skSlotIcons').addEventListener('change', (e) => {
    slotIcons = e.target.checked;
    localStorage.setItem('skSlotIcons', slotIcons ? '1' : '0');
    renderList();
  });
  $('btnSkUndo').addEventListener('click', () => changed('復原', () => App.call('skills.undo')));
  $('btnSkRedo').addEventListener('click', () => changed('重做', () => App.call('skills.redo')));
  $('skillSet').addEventListener('change', (e) => changed('切換技能配置', () => App.call('skills.setActiveSet', { id: +e.target.value })));
  document.addEventListener('keydown', (e) => {
    if (page.hidden || !e.ctrlKey || e.target.closest('input, textarea, select')) return;
    if (e.key === 'z') { e.preventDefault(); $('btnSkUndo').click(); }
    if (e.key === 'y') { e.preventDefault(); $('btnSkRedo').click(); }
  });

  document.addEventListener('tabshown', (e) => { if (e.detail === 'skills') load(); });
  document.addEventListener('mainskillchanged', () => { if (!page.hidden) load(); });
  App.onBuildChanged.push(() => { state.sel = null; if (!page.hidden) load(); });
})();
