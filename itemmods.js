// zhTW: 裝備頁右側「編輯詞綴」：現成裝備（不是製作物品做的）直接調數值、暫時隱蔽詞綴
// KAI 12-08：例如把魔力拉到 T1 最高；把武器冰冷傷害先隱蔽，看傷害差多少（左側數值會馬上更新）。
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const panel = document.createElement('div');
  panel.id = 'itemMods';
  panel.className = 'item-mods';
  panel.hidden = true;
  $('itemActions').after(panel);

  const STEP = 100; // 每一階在滑桿上佔 100 格：最左＝最低階最小值，最右＝T1 最高值
  let itemId = null;
  let lines = [];

  const tierText = (roll, tier) => `T${roll.tiers - tier + 1}`;
  const toSlider = (roll) => (roll.tier - 1) * STEP + Math.round(roll.range * STEP);
  function fromSlider(roll, v) {
    let tier = Math.floor(v / STEP) + 1;
    let range = (v % STEP) / STEP;
    if (tier > roll.tiers) { tier = roll.tiers; range = 1; }
    return { tier, range };
  }
  const tierInfo = (roll, tier) => roll.tierList.find((t) => t.tier === tier) || {};
  function valueAt(roll, tier, range) {
    const t = tierInfo(roll, tier);
    if (t.lo == null) return '';
    const v = t.lo + (t.hi - t.lo) * range;
    return Number.isInteger(t.lo) && Number.isInteger(t.hi) ? Math.round(v) : Math.round(v * 100) / 100;
  }

  function render() {
    panel.innerHTML = `
      <div class="im-head">
        <span class="im-title">編輯詞綴</span>
        <span class="muted small">取消勾選＝暫時隱蔽；往右拉＝更高階（最右邊是 T1 最高值）。左側數值馬上更新。</span>
        <button id="imClose">完成</button>
      </div>` + lines.map((l, i) => {
      const id = `${l.group}:${l.index}`;
      let roll = '';
      if (l.roll) {
        const r = l.roll;
        const low = tierInfo(r, 1), top = tierInfo(r, r.tiers);
        roll = `<div class="im-roll">
          <span class="im-end">${low.lo != null ? low.lo : ''}</span>
          <input type="range" min="0" max="${r.tiers * STEP}" value="${toSlider(r)}" data-roll="${i}" title="往右＝更高階，最右邊是 T1 最高值">
          <span class="im-end">${top.hi != null ? top.hi : ''}</span>
          <span class="im-tier" id="imTier${i}">${tierText(r, r.tier)}　${valueAt(r, r.tier, r.range)}</span>
          <button class="im-max" data-max="${i}" title="T1 的最高數值">最高</button>
        </div>`;
      }
      return `<div class="im-line${l.disabled ? ' off' : ''}" data-line="${esc(id)}">
        <label><input type="checkbox" data-toggle="${i}"${l.disabled ? '' : ' checked'}>
          <span class="im-kind im-${esc(l.kind)}">${esc(l.kindLabel)}</span>
          <span class="im-text" id="imText${i}">${esc(l.text)}</span></label>
        ${roll}
      </div>`;
    }).join('');
  }

  async function load() {
    const s = await App.call('itemmods.state', { id: itemId });
    lines = s.lines;
    render();
  }

  async function apply(label, fn) {
    await App.busy(label, async () => {
      await fn();
      await App.refreshPanel();
      if (window.ItemsPage) await window.ItemsPage.reload();
      await load();
    });
  }

  async function open(id) {
    itemId = id;
    panel.hidden = false;
    await load();
    panel.scrollIntoView({ block: 'nearest' });
  }
  function close() { panel.hidden = true; itemId = null; }

  panel.addEventListener('click', (e) => {
    if (e.target.id === 'imClose') { close(); return; }
    const max = e.target.closest('[data-max]');
    if (max) {
      const l = lines[+max.dataset.max];
      apply('詞綴拉到最高', () => App.call('itemmods.setRoll', { id: itemId, index: l.index, tier: l.roll.tiers, range: 1 }));
    }
  });
  panel.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.toggle !== undefined) {
      const l = lines[+t.dataset.toggle];
      apply(t.checked ? '恢復詞綴' : '隱蔽詞綴', () => App.call('itemmods.toggle', { id: itemId, group: l.group, index: l.index, disabled: !t.checked }));
    } else if (t.dataset.roll !== undefined) {
      const l = lines[+t.dataset.roll];
      const r = fromSlider(l.roll, +t.value);
      apply('調整詞綴數值', () => App.call('itemmods.setRoll', { id: itemId, index: l.index, tier: r.tier, range: r.range }));
    }
  });
  // 拖曳中只預覽（階級、數值、整行文字），放開才真的改
  let previewToken = 0;
  panel.addEventListener('input', async (e) => {
    const t = e.target;
    if (t.dataset.roll === undefined) return;
    const i = +t.dataset.roll;
    const l = lines[i];
    const r = fromSlider(l.roll, +t.value);
    $('imTier' + i).textContent = `${tierText(l.roll, r.tier)}　${valueAt(l.roll, r.tier, r.range)}`;
    const token = ++previewToken;
    const pv = await App.call('itemmods.preview', { id: itemId, index: l.index, tier: r.tier, range: r.range });
    if (token === previewToken && $('imText' + i)) $('imText' + i).textContent = pv.text;
  });

  // 換看別件物品就收起來
  ['slotGroups', 'itemListRows'].forEach((id) => $(id) && $(id).addEventListener('click', () => { if (!panel.hidden) close(); }));
  document.addEventListener('tabshown', close);

  window.ItemMods = { open, close };
})();
