if (window.RKSA_GAME !== 2) {
// POB 台服版 新介面：製作頁（規則和舊介面的製作頁、製裝網站相同）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const RARITY = [ink('#c8c8c8'), ink('#8888ff'), ink('#ffff77')];

  const page = $('tab-craft');
  page.innerHTML = `
    <div class="craft-layout">
      <div class="craft-col">
        <div class="card-box">
          <div class="box-head">底材</div>
          <div class="craft-form">
            <label class="muted">類別</label><select id="crClass"></select>
            <label class="muted">底材</label><select id="crBase"></select>
            <label class="muted">物品等級</label><div><input id="crLv" type="number" min="1" max="100" style="width:70px"> <button id="crReset">重新開始（普通）</button></div>
            <label class="muted">帶入</label><select id="crFrom"></select>
          </div>
        </div>
        <div class="card-box">
          <div id="crModsHead" class="box-head">詞綴</div>
          <div id="crMods"></div>
        </div>
      </div>
      <div class="craft-col">
        <div class="card-box"><div class="box-head">物品卡 <span class="muted small">（裝上後的變化跟裝備頁一樣）</span></div><div id="crCard" class="item-tooltip"></div></div>
      </div>
      <div class="craft-col">
        <div class="card-box">
          <div class="box-head">通貨</div>
          <div id="crCurrencies" class="craft-currencies"></div>
          <div class="craft-row"><label class="muted">精髓</label><select id="crEssence"></select><button id="crUseEss">使用</button></div>
          <div id="crEssInfo" class="small"></div>
          <div class="craft-row"><label class="muted">化石</label><div id="crFossils" class="craft-fossils"></div></div>
          <button id="crUseReso" class="wide">使用鑄新儀</button>
          <div id="crResoInfo" class="small muted"></div>
          <div class="craft-row">
            <button id="crUndo">上一步</button>
            <button id="crAdd" class="primary">加入 Build</button>
            <button id="crAddEquip" title="加入並直接換上（底材對應的欄位）">加入並裝上</button>
          </div>
          <div id="crMsg" class="small"></div>
          <div id="crUsed" class="small muted"></div>
        </div>
        <div class="card-box"><div class="box-head">紀錄</div><div id="crLog" class="small craft-log"></div></div>
      </div>
      <div class="craft-col">
        <div class="card-box"><div class="box-head">詞綴池 <span class="muted small">這個底材＋物品等級會出現的詞綴；綠色＝物品上已有同類</span></div><div id="crPool" class="craft-pool small"></div></div>
      </div>
    </div>`;

  const st = { init: null, s: null, fossils: [] };

  function opt(v, label, sel) {
    return `<option value="${escapeHtml(String(v))}"${sel ? ' selected' : ''}>${escapeHtml(label)}</option>`;
  }

  async function ensureInit() {
    if (st.init) return;
    st.init = await App.call('craft.init');
    const groups = {};
    for (const c of st.init.classes) (groups[c.group] = groups[c.group] || []).push(c);
    $('crClass').innerHTML = Object.keys(groups).map((g) => `<optgroup label="${escapeHtml(g)}">${groups[g].map((c) => opt(c.code, c.label)).join('')}</optgroup>`).join('');
    $('crCurrencies').innerHTML = st.init.currencies.map((c) =>
      `<button data-cur="${c.k}" title="${escapeHtml(c.zh + '  ' + c.en + '\n' + c.desc)}">${escapeHtml(c.zh)}</button>`).join('');
    const fos = ['<option value="">（無）</option>'].concat(st.init.fossils.map((f) => opt(f.id, f.label))).join('');
    let html = '';
    for (let i = 0; i < st.init.maxFossils; i++) html += `<select data-fossil="${i}">${fos}</select>`;
    $('crFossils').innerHTML = html;
  }

  function chosenFossils() {
    return [...document.querySelectorAll('#crFossils select')].map((s) => s.value).filter((v) => v);
  }

  function render() {
    const s = st.s;
    $('crClass').value = s.class;
    $('crBase').innerHTML = s.bases.map((b) => opt(b.b, `${b.label}（${b.lv}）`, b.b === s.b)).join('');
    if (document.activeElement !== $('crLv')) $('crLv').value = s.lv;
    const it = s.item;
    if (it) {
      $('crModsHead').innerHTML = `<span style="color:${RARITY[it.rarity]}">${escapeHtml(it.rarityLabel)}物品</span> <span class="muted small">前綴 ${it.prefixes}/${it.max}　後綴 ${it.suffixes}/${it.max}</span>`;
      $('crMods').innerHTML = it.mods.map((m) => `<div class="craft-mod"><span class="muted small">${escapeHtml(m.tag)}</span><div>${m.lines.map((l) => `<div style="color:${ink('#8888ff')}">${escapeHtml(l)}</div>`).join('')}</div></div>`).join('') ||
        '<div class="muted small">沒有詞綴。用右邊的通貨開始製作。</div>';
      $('crCard').innerHTML = s.card ? tooltipHtml(s.card) : `<div class="warn">${escapeHtml(s.cardError || '')}</div>`;
    }
    document.querySelectorAll('#crCurrencies [data-cur]').forEach((b) => {
      const err = s.checks[b.dataset.cur];
      b.disabled = !!err;
      const c = st.init.currencies.find((x) => x.k === b.dataset.cur);
      b.title = c.zh + '  ' + c.en + '\n' + c.desc + (err ? '\n✕ ' + err : '');
    });
    const prevEss = $('crEssence').value;
    $('crEssence').innerHTML = s.essences.length ? s.essences.map((e) => opt(e.k, e.label, e.k === prevEss)).join('') : '<option value="">（這類物品沒有精髓）</option>';
    renderEssence();
    const reso = s.reso;
    $('crUseReso').disabled = !reso || !!reso.err;
    $('crResoInfo').textContent = !reso ? '先選至少一顆化石。普通物品＝點金鑄新儀，稀有物品＝混沌鑄新儀。' : reso.err ? '✕ ' + reso.err : reso.name;
    $('crUndo').disabled = !s.canUndo;
    $('crMsg').innerHTML = s.message ? escapeHtml(s.message) : '';
    $('crUsed').textContent = '已用：' + (s.used.length ? s.used.map((u) => `${u.name}×${u.n}`).join('、') : '（無）');
    $('crLog').innerHTML = s.log.map((l) => `<div>${pobColor(l, '#c8c8c8')}</div>`).join('');
  }

  function renderEssence() {
    const e = st.s.essences.find((x) => x.k === $('crEssence').value);
    $('crUseEss').disabled = !e || !!e.err;
    $('crEssInfo').innerHTML = e ? e.lines.map((l) => `<div style="color:${ink('#8888ff')}">${escapeHtml(l)}</div>`).join('') +
      `<div class="muted">${escapeHtml(e.note)}</div>` + (e.err ? `<div class="warn">${escapeHtml(e.err)}</div>` : '') : '';
  }

  async function loadPool() {
    const r = await App.call('craft.pool');
    const side = (pre) => {
      const rows = r.rows.filter((x) => x.pre === pre);
      return `<div class="sub-head">${pre ? '前綴' : '後綴'} <span class="muted small">（${rows.length} 種，機率＝同一邊的權重比例）</span></div>` +
        rows.map((x) => `<div class="pool-row"><span class="pct">${x.pct.toFixed(1)}%</span><span class="muted">T${x.tier}/${x.tiers}</span><span style="color:${x.have ? ink('#7fd87f') : ink('#8888ff')}">${escapeHtml(x.text)}</span></div>`).join('');
    };
    $('crPool').innerHTML = side(true) + side(false);
  }

  async function load(withPool) {
    if (!App.state.info) return;
    await ensureInit();
    st.s = await App.call('craft.state', { fossils: chosenFossils() });
    render();
    if (withPool !== false) await loadPool();
  }

  async function loadEquipped() {
    const r = await App.call('craft.equipped');
    $('crFrom').innerHTML = '<option value="">從當前裝備帶入…</option>' + r.items.map((i) => opt(i.slot, `${i.label}：${i.name}`)).join('');
  }

  async function act(label, fn, withPool) {
    try {
      await App.busy(label, fn);
    } catch (e) { /* busy 已顯示錯誤 */ }
    await load(withPool);
  }

  $('crClass').addEventListener('change', (e) => act('切換類別', () => App.call('craft.setClass', { class: e.target.value })));
  $('crBase').addEventListener('change', (e) => act('切換底材', () => App.call('craft.setBase', { b: +e.target.value })));
  $('crLv').addEventListener('change', (e) => act('物品等級', () => App.call('craft.setLevel', { lv: +e.target.value })));
  $('crReset').addEventListener('click', () => act('重新開始', () => App.call('craft.reset'), false));
  $('crFrom').addEventListener('change', (e) => {
    if (!e.target.value) return;
    act('帶入底材', () => App.call('craft.bringIn', { slot: e.target.value }));
    e.target.value = '';
  });
  $('crCurrencies').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cur]');
    if (b) act('使用通貨', () => App.call('craft.use', { k: b.dataset.cur }), false);
  });
  $('crEssence').addEventListener('change', renderEssence);
  $('crUseEss').addEventListener('click', () => act('使用精髓', () => App.call('craft.use', { k: $('crEssence').value }), false));
  $('crFossils').addEventListener('change', () => load(false));
  $('crUseReso').addEventListener('click', () => act('使用鑄新儀', () => App.call('craft.use', { fossils: chosenFossils() }), false));
  $('crUndo').addEventListener('click', () => act('上一步', () => App.call('craft.undo'), false));
  async function add(equip) {
    await act('加入 Build', async () => {
      const r = await App.call('craft.addToBuild', { equip });
      await App.refreshPanel();
      App.toast(r.equipped ? `已加入並換上（${r.equipped}）。` : '已加入裝備頁的物品清單。');
      return r;
    }, false);
  }
  $('crAdd').addEventListener('click', () => add(false));
  $('crAddEquip').addEventListener('click', () => add(true));

  document.addEventListener('tabshown', (e) => { if (e.detail === 'craft') { load(); loadEquipped(); } });
  App.onBuildChanged.push(() => { if (!page.hidden) { load(); loadEquipped(); } });
})();

}
