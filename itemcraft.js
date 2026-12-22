// POB 台服版 新介面：裝備頁「製作物品」（POB 自己的詞綴選單與數值滑桿）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const RARITY = { NORMAL: ink('#c8c8c8'), MAGIC: ink('#8888ff'), RARE: ink('#ffff77') };

  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="icNewDialog">
      <h3>製作物品</h3>
      <div class="opt-form ic-new">
        <label class="muted">類型</label><select id="icType"></select>
        <label class="muted">底材</label><select id="icBase"></select>
        <label class="muted">稀有度</label><select id="icRarity"><option value="NORMAL">普通</option><option value="MAGIC">魔法</option><option value="RARE" selected>稀有</option></select>
        <label class="muted">名稱</label><input id="icTitle" placeholder="（稀有物品的名稱，可空白）">
      </div>
      <div class="dialog-actions">
        <button id="icNewCancel">取消</button>
        <button id="icNewOk" class="primary">建立</button>
      </div>
    </dialog>
    <dialog id="icDialog" class="wide">
      <h3 id="icHead">製作物品</h3>
      <div class="paste-layout">
        <div>
          <div id="icExtra" class="ic-extra"></div>
          <div id="icAffixes" class="ic-affixes"></div>
        </div>
        <div id="icTooltip" class="tooltip"></div>
      </div>
      <div class="dialog-actions">
        <button id="icCancel">取消</button>
        <button id="icAdd">加入清單</button>
        <button id="icAddEquip" class="primary">加入並裝上</button>
      </div>
    </dialog>`);

  const btn = document.createElement('button');
  btn.id = 'btnCraftItem';
  btn.textContent = '製作物品';
  btn.title = '選底材，再用前綴/後綴選單組出物品（和舊介面的「製作物品」相同）';
  $('btnPasteItem').after(btn);
  const editBtn = document.createElement('button');
  editBtn.id = 'btnEditAffix';
  editBtn.textContent = '編輯詞綴';
  editBtn.title = '「製作物品」做的用詞綴選單修改；其他物品在右邊直接調數值或暫時隱蔽詞綴';
  $('btnCopyItem').before(editBtn);

  let types = null;
  const opt = (v, label, sel) => `<option value="${escapeHtml(String(v))}"${sel ? ' selected' : ''}>${escapeHtml(label)}</option>`;

  async function loadBases() {
    const r = await App.call('itemcraft.bases', { type: $('icType').value });
    $('icBase').innerHTML = r.bases.map((b) => opt(b.index, b.label + (b.level ? `（${b.level}）` : ''))).join('');
  }

  btn.addEventListener('click', async () => {
    if (!types) {
      types = (await App.call('itemcraft.types')).types;
      $('icType').innerHTML = types.map((t) => opt(t.key, t.label, t.key === 'Ring')).join('');
    }
    await loadBases();
    $('icNewDialog').showModal();
  });
  $('icType').addEventListener('change', loadBases);
  $('icNewCancel').addEventListener('click', () => $('icNewDialog').close());
  $('icNewOk').addEventListener('click', async () => {
    try {
      await App.call('itemcraft.new', { type: $('icType').value, base: +$('icBase').value, rarity: $('icRarity').value, title: $('icTitle').value });
      $('icNewDialog').close();
      await openEditor();
    } catch (e) { App.toast('建立失敗：' + e.message, true); }
  });

  editBtn.addEventListener('click', async () => {
    const sel = window.ItemsPage && window.ItemsPage.selected();
    if (!sel) return;
    try {
      await App.call('itemcraft.edit', { id: sel.id });
      await openEditor(true);
    } catch (e) {
      // zhTW: 不是製作物品做的 → 右側直接調數值／隱蔽詞綴（itemmods.js）
      if (window.ItemMods && /製作物品/.test(e.message)) { window.ItemMods.open(sel.id); return; }
      App.toast(e.message, true);
    }
  });

  let editing = false;
  async function openEditor(isEdit) {
    editing = !!isEdit;
    $('icAdd').textContent = editing ? '儲存修改' : '加入清單';
    $('icAddEquip').hidden = editing;
    await render();
    if (!$('icDialog').open) $('icDialog').showModal();
  }

  async function render() {
    const s = await App.call('itemcraft.state');
    if (!s.open) return;
    $('icHead').innerHTML = `${editing ? '編輯' : '製作'}：<span style="color:${RARITY[s.rarity] || ink('#e6dfd0')}">${escapeHtml(s.name)}</span> <span class="muted small">${escapeHtml(s.base)}</span>`;
    let extra = '';
    if (s.quality != null) extra += `<label class="muted">品質 <input id="icQuality" type="number" min="0" max="30" value="${s.quality}" style="width:60px"></label>`;
    if (s.canInfluence) {
      const infl = (which, cur) => `<select data-infl="${which}">${s.influences.map((i) => opt(i.index, i.label, i.index === cur)).join('')}</select>`;
      extra += `<label class="muted">影響 ${infl(1, s.influence1)} ${infl(2, s.influence2)}</label>`;
    }
    $('icExtra').innerHTML = extra;
    $('icAffixes').innerHTML = s.affixes.length ? s.affixes.map((a) => `
      <div class="ic-row">
        <span class="muted small">${a.kind}</span>
        <select data-row="${a.row}">${a.options.map((o) => opt(o.index, o.label, o.index === a.sel)).join('')}</select>
        ${a.slider ? `<div class="ic-slider"><input type="range" min="0" max="1000" value="${Math.round(a.slider.val * 1000)}" data-roll="${a.row}">
          <span class="muted small">${a.tier ? `T${a.tier}/${a.tiers}` : ''}</span></div>` : ''}
      </div>`).join('') : '<div class="muted small">普通物品沒有詞綴可以選；要詞綴請選魔法或稀有。</div>';
    if (s.runes && s.runes.length) { // zhTW: 2 代：插槽放符文
      $('icAffixes').innerHTML += s.runes.map((r) => `
      <div class="ic-row">
        <span class="muted small">符文 ${r.row}</span>
        <select data-rune="${r.row}">${r.options.map((o) => opt(o.index, o.label, o.index === r.sel)).join('')}</select>
      </div>`).join('');
    }
    $('icTooltip').innerHTML = tooltipHtml(s.lines);
  }

  async function step(fn) {
    try { await fn(); } catch (e) { App.toast(e.message, true); }
    await render();
  }
  $('icAffixes').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.row) step(() => App.call('itemcraft.setAffix', { row: +t.dataset.row, index: +t.value }));
    if (t.dataset.rune) step(() => App.call('itemcraft.setRune', { row: +t.dataset.rune, index: +t.value }));
    if (t.dataset.roll) step(() => App.call('itemcraft.setRoll', { row: +t.dataset.roll, val: +t.value / 1000 }));
  });
  $('icExtra').addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'icQuality') step(() => App.call('itemcraft.setQuality', { quality: +t.value }));
    if (t.dataset.infl) step(() => App.call('itemcraft.setInfluence', { which: +t.dataset.infl, index: +t.value }));
  });
  $('icCancel').addEventListener('click', async () => { await App.call('itemcraft.cancel'); $('icDialog').close(); });
  async function add(equip) {
    try {
      await App.busy('加入物品', () => App.call('itemcraft.add', { equip }));
      $('icDialog').close();
      await App.refreshPanel();
      if (window.ItemsPage) await window.ItemsPage.reload();
    } catch (e) { /* busy 已顯示 */ }
  }
  $('icAdd').addEventListener('click', () => add(false));
  $('icAddEquip').addEventListener('click', () => add(true));
})();
