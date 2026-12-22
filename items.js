// POB 台服版 新介面：裝備頁
// Slots on the left grouped like the old Chinese layout, the build's item list (舊版「當前裝備」) in the middle, item details (POB's own tooltip) on the right.
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const RARITY = { NORMAL: ink('#c8c8c8'), MAGIC: ink('#8888ff'), RARE: ink('#ffff77'), UNIQUE: ink('#af6025'), RELIC: ink('#60c060') };
  const GROUP_ORDER = ['武器', '防具', '飾品', '藥劑', '移植', '柳條人', '珠寶', '其他'];

  const page = $('tab-items');
  page.innerHTML = `
    <div class="items-toolbar">
      <label class="muted">裝備組 <select id="itemSet"></select></label><button id="btnItemSets">管理</button>
      <button id="btnPasteItem" class="primary">貼上物品文字</button>
      <button id="btnItemDb" title="傳奇、稀有範本、柳條人臟器">物品資料庫</button>
      <button id="btnNewItem">手動輸入</button>
      <button id="btnShared" title="所有 Build 都能拿來用的物品">共用物品</button>
      <span id="weaponSetPanel"></span>
      <button id="btnUndo" title="Ctrl+Z">復原</button>
      <button id="btnRedo" title="Ctrl+Y">重做</button>
      <span class="muted small">滑過或點欄位，右邊顯示那件裝備；下拉選單換裝備，左側數值會馬上更新。</span>
    </div>
    <div class="items-layout">
      <div id="slotGroups" class="slot-groups"></div>
      <div class="item-list">
        <h3 class="sub-head first">當前裝備</h3>
        <div class="item-list-bar">
          <select id="itemListFilter"></select>
          <button id="btnListSort">排序</button>
          <button id="btnListDelUnused">刪除未用</button>
          <button id="btnListDelAll" class="danger">全部刪除</button>
          <button id="btnListDel" class="danger" disabled>刪除</button>
        </div>
        <div id="itemListRows" class="item-list-rows"></div>
        <div class="muted small">點一下看詳細；點兩下裝到它的欄位。</div>
      </div>
      <div class="item-detail">
        <div id="itemTooltip" class="tooltip empty">點選左邊的欄位或中間的物品。</div>
        <div class="item-actions" id="itemActions" hidden>
          <button id="btnEditItem" class="primary" title="附魔、塗油、汙染、詞綴、插槽、催化劑、數值">編輯物品</button>
          <button id="btnShareItem">加到共用</button>
          <button id="btnCopyItem">複製物品文字</button>
          <button id="btnDeleteItem" class="danger">刪除物品</button>
        </div>
      </div>
    </div>
    <dialog id="pasteDialog" class="wide">
      <form method="dialog">
        <h3>貼上物品文字</h3>
        <p class="muted small">在遊戲裡把滑鼠移到物品上按 Ctrl+C，再貼到這裡。台服中文或英文都可以。</p>
        <div class="paste-layout">
          <div>
            <textarea id="pasteText" rows="16" placeholder="物品種類: 戒指&#10;稀有度: 稀有&#10;…"></textarea>
            <label class="muted small">放到欄位 <select id="pasteSlot"><option value="">不裝備，只加入清單</option></select></label>
          </div>
          <div id="pastePreview" class="tooltip empty">貼上後這裡會顯示物品，以及裝上去的數值變化。</div>
        </div>
        <div class="dialog-actions">
          <button value="cancel">取消</button>
          <button id="pasteOk" value="ok" class="primary" disabled>加入</button>
        </div>
      </form>
    </dialog>`;

  const state = { slots: [], items: [], selected: null, listFilter: 1, list: [] }; // selected = { id, slot }

  function nameHtml(item) {
    if (!item) return '<span class="muted">（空）</span>';
    return `<span style="color:${RARITY[item.rarity] || ink('#e6dfd0')}">${escapeHtml(item.name || '')}</span>`;
  }

  function renderTooltip(box, lines) {
    box.classList.remove('empty');
    box.innerHTML = lines.map((l) => {
      if (l.sep) return '<div class="tt-sep"></div>';
      const big = l.size >= 20 ? ' tt-title' : l.size >= 16 ? ' tt-big' : '';
      return `<div class="tt-line${big}">${pobColor(l.text, '#c8c8c8') || '&nbsp;'}</div>`;
    }).join('');
  }

  const itemColor = (i) => RARITY[i.rarity] || ink('#e6dfd0');
  const itemLabel = (i) => escapeHtml(i.name) + (i.base && i.base !== i.name ? '・' + escapeHtml(i.base) : '');

  function renderSlots() {
    if (menu.el) closeMenu(true);
    const byGroup = {};
    for (const s of state.slots) (byGroup[s.group] = byGroup[s.group] || []).push(s);
    const groups = GROUP_ORDER.filter((g) => byGroup[g]).concat(Object.keys(byGroup).filter((g) => !GROUP_ORDER.includes(g)));
    $('slotGroups').innerHTML = groups.map((g) => `
      <div class="slot-group"><div class="slot-group-head">${escapeHtml(g)}</div>
      ${byGroup[g].map((s) => {
        const fits = state.items.filter((i) => i.fits.includes(s.slot));
        // 稀有度顏色畫在下拉選單本身（選到的那件）和每個選項上，一格只佔一行
        // zhTW: 自製下拉（原生 select 的選項沒有滑過事件），滑過選項就預覽左側數值與右側小卡
        const selColor = s.item ? itemColor(s.item) : ink('#8a8170');
        const sel = state.selected && state.selected.slot === s.slot ? ' selected' : '';
        const flask = s.active !== undefined && s.active !== null
          ? `<input type="checkbox" class="flask-on" data-slot="${escapeHtml(s.slot)}" title="啟用"${s.active ? ' checked' : ''}>` : '';
        return `<div class="slot${sel}" data-slot="${escapeHtml(s.slot)}">
          <div class="slot-label">${flask}${escapeHtml(s.label)}</div>
          <div class="slot-pick${fits.length ? '' : ' disabled'}" data-slot="${escapeHtml(s.slot)}" style="color:${selColor}"><span class="sp-name">${s.item ? itemLabel(s.item) : '（空）'}</span><span class="sp-caret">▾</span></div>
        </div>`;
      }).join('')}</div>`).join('');
    renderList();
  }

  // 當前裝備：Build 裡所有物品（舊版的物品清單）
  function renderList() {
    const sel = state.selected && state.selected.id;
    // 標籤：角＝角色在用、守＝守衛在用、未＝沒在用、抄＝從比較對象複製來的（只用文字方塊，不用圖檔）
    const badges = (i) => (i.character ? '<span class="il-tag tag-char" title="角色正在使用">角</span>' : '') +
      (i.guardian ? '<span class="il-tag tag-guard" title="守衛正在使用">守</span>' : '') +
      (i.unused ? '<span class="il-tag tag-unused" title="沒有在使用">未</span>' : '') +
      (i.copied ? '<span class="il-tag tag-copied" title="從比較對象複製來的">抄</span>' : '');
    $('itemListRows').innerHTML = state.list.length
      ? state.list.map((i) => `<div class="il-row${sel === i.id ? ' selected' : ''}${i.unused ? ' il-unused' : ''}" data-id="${i.id}"><span class="il-tags">${badges(i)}</span>${nameHtml(i)}` +
        `${i.base && i.base !== i.name ? `<span style="color:${RARITY[i.rarity] || ink('#e6dfd0')}">・${escapeHtml(i.base)}</span>` : ''}</div>`).join('')
      : '<div class="muted small">沒有物品。</div>';
    $('btnListDel').disabled = !sel || !state.list.some((i) => i.id === sel);
  }

  async function load() {
    if (!App.state.info) return;
    const [slots, items, sets, list] = await Promise.all([App.call('items.slots'), App.call('items.list'), App.call('items.sets'),
      App.call('itemlist.state', { filter: state.listFilter })]);
    state.list = list.items;
    state.listFilter = list.filter;
    $('itemListFilter').innerHTML = list.filters.map((f, i) => `<option value="${i + 1}"${i + 1 === list.filter ? ' selected' : ''}>${escapeHtml(f)}</option>`).join('');
    state.slots = slots.slots;
    state.items = items;
    $('itemSet').innerHTML = sets.map((s) => `<option value="${s.id}"${s.active ? ' selected' : ''}>${escapeHtml(s.title)}</option>`).join('');
    $('itemSet').disabled = sets.length < 2;
    $('pasteSlot').innerHTML = '<option value="">不裝備，只加入清單</option>' +
      state.slots.filter((s) => !s.socket).map((s) => `<option value="${escapeHtml(s.slot)}">${escapeHtml(s.label)}</option>`).join('');
    if (state.selected && state.selected.id && !state.items.find((i) => i.id === state.selected.id)) state.selected = null;
    if (!state.selected) { // 預設顯示第一件有裝的（通常是主手）
      const first = state.slots.find((x) => x.item);
      if (first) state.selected = { id: first.item.id, slot: first.slot };
    }
    weapons.refresh();
    renderSlots();
    if (state.selected) await showItem(state.selected.id, state.selected.slot);
    else { $('itemTooltip').className = 'tooltip empty'; $('itemTooltip').textContent = '點選左邊的欄位或下面的物品。'; $('itemActions').hidden = true; }
  }

  let tipToken = 0;
  async function showItem(id, slot, hover) {
    if (!hover) state.selected = { id, slot };
    const token = ++tipToken;
    if (!id) {
      $('itemTooltip').className = 'tooltip empty';
      $('itemTooltip').textContent = '這個欄位是空的。';
      $('itemActions').hidden = true;
      return;
    }
    const tip = await App.call('items.tooltip', { id, slot });
    if (token !== tipToken) return; // 滑鼠已經移到別格
    renderTooltip($('itemTooltip'), tip.lines);
    $('itemActions').hidden = !!hover;
  }

  async function changed(label, fn) {
    await App.busy(label, async () => {
      await fn();
      await App.refreshPanel();
      await load();
    });
  }

  // ---------- events ----------
  $('slotGroups').addEventListener('change', (e) => {
    if (e.target.classList.contains('slot-select')) {
      const slot = e.target.dataset.slot;
      const id = +e.target.value;
      state.selected = { id, slot };
      changed('換裝', () => App.call('items.equip', { slot, id }));
    } else if (e.target.classList.contains('flask-on')) {
      changed('切換藥劑', () => App.call('items.setFlaskActive', { slot: e.target.dataset.slot, active: e.target.checked }));
    }
  });
  $('slotGroups').addEventListener('click', (e) => {
    if (e.target.closest('select, input')) return;
    const el = e.target.closest('.slot');
    if (!el) return;
    const s = state.slots.find((x) => x.slot === el.dataset.slot);
    document.querySelectorAll('#slotGroups .slot.selected, #itemListRows .selected').forEach((x) => x.classList.remove('selected'));
    el.classList.add('selected');
    const pick = e.target.closest('.slot-pick');
    if (pick && !pick.classList.contains('disabled')) {
      if (menu.slot === s.slot) closeMenu(); else openMenu(s, pick);
    }
    showItem(s.item ? s.item.id : 0, s.slot);
  });

  // ---------- 自製下拉（zhTW 12-08，站長：滑過選項時左側面板與右側小卡就顯示換上那件） ----------
  const menu = { el: null, slot: null, previewed: false, timer: null };
  function openMenu(s, pick) {
    closeMenu();
    const fits = state.items.filter((i) => i.fits.includes(s.slot));
    const cur = s.item ? s.item.id : 0;
    const el = document.createElement('div');
    el.id = 'slotMenu';
    el.className = 'slot-menu';
    el.innerHTML = [`<div class="sm-opt${cur === 0 ? ' current' : ''}" data-id="0" style="color:${ink('#8a8170')}">（空）</div>`].concat(fits.map((i) =>
      `<div class="sm-opt${cur === i.id ? ' current' : ''}" data-id="${i.id}" style="color:${itemColor(i)}">${itemLabel(i)}</div>`)).join('');
    const r = pick.getBoundingClientRect();
    el.style.left = r.left + 'px';
    el.style.minWidth = r.width + 'px';
    document.body.appendChild(el);
    const below = window.innerHeight - r.bottom - 8;
    if (below < Math.min(el.offsetHeight, 240) && r.top > below) { // 下面放不下就往上開
      el.style.maxHeight = Math.min(r.top - 8, 420) + 'px';
      el.style.top = Math.max(8, r.top - el.offsetHeight) + 'px';
    } else {
      el.style.top = r.bottom + 'px';
      el.style.maxHeight = Math.min(below, 420) + 'px';
    }
    menu.el = el;
    menu.slot = s.slot;
    pick.classList.add('open');
    el.addEventListener('mouseover', (e) => {
      const o = e.target.closest('.sm-opt');
      if (!o || o.classList.contains('hover')) return;
      el.querySelectorAll('.sm-opt.hover').forEach((x) => x.classList.remove('hover'));
      o.classList.add('hover');
      clearTimeout(menu.timer);
      menu.timer = setTimeout(() => previewOption(s.slot, +o.dataset.id), 150);
    });
    el.addEventListener('mouseleave', () => { clearTimeout(menu.timer); restorePreview(); });
    el.addEventListener('click', (e) => {
      const o = e.target.closest('.sm-opt');
      if (!o) return;
      const id = +o.dataset.id;
      const slot = s.slot;
      closeMenu(id !== cur);
      if (id !== cur) {
        state.selected = { id, slot };
        changed('換裝', () => App.call('items.equip', { slot, id }));
      }
    });
  }
  // keepPanel：接著要換裝（換裝完會自己重畫面板），不用先還原
  function closeMenu(keepPanel) {
    if (!menu.el) return;
    clearTimeout(menu.timer);
    menu.el.remove();
    document.querySelectorAll('.slot-pick.open').forEach((x) => x.classList.remove('open'));
    menu.el = null;
    menu.slot = null;
    if (!keepPanel) restorePreview();
    else menu.previewed = false;
  }
  async function previewOption(slot, id) {
    const token = ++tipToken;
    const s = state.slots.find((x) => x.slot === slot);
    if (!id || (s && s.item && s.item.id === id)) { // 空的或目前這件：面板就是現在的數值
      if (menu.previewed) { menu.previewed = false; await App.refreshPanel(); }
      if (token === tipToken) showItem(id, slot, true);
      return;
    }
    const [tip, panel] = await Promise.all([App.call('items.tooltip', { id, slot }), App.call('items.previewPanel', { slot, id })]);
    if (token !== tipToken || !menu.el) return; // 已經移到別的選項或關掉了
    renderTooltip($('itemTooltip'), tip.lines);
    $('itemActions').hidden = true;
    App.showPanel(panel);
    menu.previewed = true;
  }
  function restorePreview() {
    ++tipToken;
    if (menu.previewed) { menu.previewed = false; App.refreshPanel(); }
    if (state.selected) showItem(state.selected.id, state.selected.slot);
  }
  document.addEventListener('mousedown', (e) => {
    if (menu.el && !e.target.closest('#slotMenu, .slot-pick')) closeMenu();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  document.addEventListener('scroll', (e) => { if (menu.el && !menu.el.contains(e.target)) closeMenu(); }, true);
  // 滑過欄位：中間先顯示那件；離開欄位區回到選中的那件
  let hoverSlot = null;
  let hoverTimer = null;
  $('slotGroups').addEventListener('mouseover', (e) => {
    const el = e.target.closest('.slot');
    if (!el || el.dataset.slot === hoverSlot) return;
    hoverSlot = el.dataset.slot;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (menu.el) return;
      const s = state.slots.find((x) => x.slot === hoverSlot);
      if (s) showItem(s.item ? s.item.id : 0, s.slot, true);
    }, 120);
  });
  $('slotGroups').addEventListener('mouseleave', () => {
    hoverSlot = null;
    clearTimeout(hoverTimer);
    if (menu.el) return; // 下拉開著：滑到選單上了，交給選單預覽
    if (state.selected) showItem(state.selected.id, state.selected.slot);
  });
  $('itemListRows').addEventListener('click', (e) => {
    const el = e.target.closest('.il-row');
    if (!el) return;
    document.querySelectorAll('#slotGroups .slot.selected').forEach((x) => x.classList.remove('selected'));
    showItem(+el.dataset.id, null).then(renderList);
    state.selected = { id: +el.dataset.id, slot: null };
    renderList();
  });
  $('itemListRows').addEventListener('dblclick', (e) => {
    const el = e.target.closest('.il-row');
    if (el) changed('裝備', () => App.call('itemlist.equip', { id: +el.dataset.id }));
  });
  $('itemListFilter').addEventListener('change', async (e) => {
    state.listFilter = +e.target.value;
    const r = await App.call('itemlist.state', { filter: state.listFilter });
    state.list = r.items;
    renderList();
  });
  $('btnListSort').addEventListener('click', () => changed('排序', () => App.call('itemlist.sort')));
  $('btnListDelUnused').addEventListener('click', () => {
    if (!confirm('刪除所有沒裝備的物品？（可以按復原救回來）')) return;
    changed('刪除未用', () => App.call('itemlist.deleteUnused'));
  });
  $('btnListDelAll').addEventListener('click', () => {
    if (!confirm('刪除這個 Build 的全部物品？（可以按復原救回來）')) return;
    state.selected = null;
    changed('全部刪除', () => App.call('itemlist.deleteAll'));
  });
  $('btnListDel').addEventListener('click', () => $('btnDeleteItem').click());
  $('itemSet').addEventListener('change', (e) => changed('切換裝備組', () => App.call('items.setActiveSet', { id: +e.target.value })));
  $('btnUndo').addEventListener('click', () => changed('復原', () => App.call('items.undo')));
  $('btnRedo').addEventListener('click', () => changed('重做', () => App.call('items.redo')));
  $('btnCopyItem').addEventListener('click', async () => {
    const r = await App.call('items.text', { id: state.selected.id });
    await navigator.clipboard.writeText(r.text);
    App.toast('已複製物品文字');
  });
  // zhTW: 桌面版的物品編輯、資料庫、共用物品、裝備組管理、第二組武器（bridge.js）
  const weapons = new Bridge.Panel($('weaponSetPanel'), 'weaponSet', { after: () => Bridge.buildEdited() });
  $('btnItemDb').addEventListener('click', () => Bridge.openDb('itemDB', '物品資料庫'));
  $('btnShared').addEventListener('click', () => Bridge.openDb('sharedItems', '共用物品'));
  $('btnNewItem').addEventListener('click', () => Bridge.openThenItem('newItem'));
  $('btnItemSets').addEventListener('click', () => Bridge.open('itemSets'));
  $('btnEditItem').addEventListener('click', () => Bridge.editItem(state.selected.id));
  $('btnShareItem').addEventListener('click', async () => {
    await App.call('shared.add', { id: state.selected.id });
    await Bridge.saveShared();
    App.toast('已加到共用物品，其他 Build 也能拿來用');
  });
  document.addEventListener('buildedited', () => { if (!page.hidden) load(); });
  $('btnDeleteItem').addEventListener('click', () => {
    const it = state.items.find((i) => i.id === state.selected.id);
    if (!it || !confirm('刪除「' + it.name + '」？（可以按復原救回來）')) return;
    const id = state.selected.id;
    state.selected = null;
    changed('刪除物品', () => App.call('items.delete', { id }));
  });

  // paste dialog
  let previewTimer = null;
  async function preview() {
    const text = $('pasteText').value.trim();
    $('pasteOk').disabled = true;
    if (!text) { $('pastePreview').className = 'tooltip empty'; $('pastePreview').textContent = '貼上後這裡會顯示物品，以及裝上去的數值變化。'; return; }
    try {
      const r = await App.call('items.previewText', { text, slot: $('pasteSlot').value || undefined });
      renderTooltip($('pastePreview'), r.lines);
      if (r.failures.length) {
        $('pastePreview').insertAdjacentHTML('afterbegin', `<div class="warn">以下 ${r.failures.length} 行無法轉換，會略過：<br>${r.failures.map(escapeHtml).join('<br>')}</div>`);
      }
      $('pasteOk').disabled = false;
    } catch (e) {
      $('pastePreview').className = 'tooltip empty';
      $('pastePreview').textContent = e.message;
    }
  }
  $('pasteText').addEventListener('input', () => { clearTimeout(previewTimer); previewTimer = setTimeout(preview, 300); });
  $('pasteSlot').addEventListener('change', preview);
  $('btnPasteItem').addEventListener('click', async () => {
    $('pasteText').value = '';
    if (state.selected && state.selected.slot) $('pasteSlot').value = state.selected.slot;
    preview();
    $('pasteDialog').showModal();
    try {
      const clip = await navigator.clipboard.readText();
      if (/物品種類|Item Class|稀有度|Rarity/.test(clip)) { $('pasteText').value = clip; preview(); }
    } catch (e) { /* clipboard not allowed */ }
  });
  $('pasteDialog').addEventListener('close', () => {
    if ($('pasteDialog').returnValue !== 'ok') return;
    const text = $('pasteText').value.trim();
    const slot = $('pasteSlot').value;
    changed('加入物品', async () => {
      const r = await App.call('items.addFromText', { text, slot: slot || undefined });
      state.selected = { id: r.item.id, slot: slot || null };
    });
  });

  document.addEventListener('keydown', (e) => {
    if (page.hidden || !e.ctrlKey || e.target.closest('input, textarea, select')) return;
    if (e.key === 'z') { e.preventDefault(); $('btnUndo').click(); }
    if (e.key === 'y') { e.preventDefault(); $('btnRedo').click(); }
  });

  window.ItemsPage = { selected: () => state.selected, reload: load };
  document.addEventListener('tabshown', (e) => { if (e.detail === 'items') load(); });
  App.onBuildChanged.push(() => { state.selected = null; if (!page.hidden) load(); });
})();
