// zhTW: 軍團珠寶頁（KAI 12-09）：選珠寶、人名、號碼、插槽，在天賦樹上直接看範圍內每個天賦變成什麼；
// 反查：指定「範圍內必定出現什麼」，找出符合的號碼。計算都在 Lua（src/Api/MethodsLegion.lua），這裡只負責畫。
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const page = $('tab-legion');
  if (!page || !App) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  page.classList.add('lg-page');
  page.innerHTML = `
    <div id="lgEmpty" class="lg-empty">
      <div>軍團珠寶要依你的 Build 已點的天賦來看效果。</div>
      <div class="muted small">先到 POB 的「我的 Build」開一個 Build（或貼上匯入碼），再回來這頁。</div>
      <button id="lgGoBuilds" class="primary">去開 Build</button>
    </div>
    <aside class="lg-side" id="lgSide">
      <section class="lg-box">
        <h3>珠寶</h3>
        <div class="lg-box-body">
        <div class="lg-row"><label>種類</label><button id="lgTypeBtn" class="lg-pickbtn" type="button"></button><select id="lgType" hidden></select></div>
        <div class="lg-row"><label>人名</label><button id="lgConqBtn" class="lg-pickbtn" type="button"></button><select id="lgConq" hidden></select></div>
        <div id="lgPick" class="lg-pick" hidden></div>
        <div class="lg-row"><label>號碼</label>
          <button id="lgSeedDown" title="上一個號碼">−</button>
          <input id="lgSeed" type="number" inputmode="numeric">
          <button id="lgSeedUp" title="下一個號碼">＋</button>
        </div>
        <div id="lgSeedHint" class="muted small"></div>
        <div id="lgDevRow" hidden>
          <div class="lg-row"><label>奉獻詞綴</label><select id="lgDev1"></select></div>
          <div class="lg-row"><label></label><select id="lgDev2"></select></div>
        </div>
        <div class="lg-row"><label>插槽</label><select id="lgSocket"></select></div>
        <div class="muted small">也可以直接在樹上點插槽（藍色圓圈）。人名只決定圈內那個關鍵天賦變成什麼，其他天賦的效果全看號碼。</div>
        </div>
      </section>
      <section class="lg-box">
        <h3>反查號碼</h3>
        <div class="lg-box-body">
        <div class="lg-scope">
          <label><input type="radio" name="lgScope" value="alloc" checked> 只看我已經點的天賦</label>
          <label><input type="radio" name="lgScope" value="dist"> 已點的＋再多點 <input id="lgDist" type="number" min="1" max="20" value="3" class="lg-num"> 點就能點到的</label>
          <label><input type="radio" name="lgScope" value="all"> 圈內全部天賦（不管有沒有點）</label>
          <label><input type="checkbox" id="lgAllSockets"> 所有插槽都找（比較慢）</label>
          <label title="加入市集提醒時，三個人名的這些號碼都找；不勾只找目前選的人名"><input type="checkbox" id="lgAnyConq" checked> 人名不限（市集提醒用）</label>
        </div>
        <div id="lgConds" class="lg-conds"></div>
        <div class="lg-row lg-cond-actions">
          <button id="lgAddCond">＋ 新增條件</button>
          <span class="muted small">或在樹上點圈內的核心天賦，指定那一格要變成什麼</span>
        </div>
        <div class="lg-row">
          <button id="lgSearch" class="primary">開始搜尋</button>
          <button id="lgToAlert" class="primary" type="button" disabled title="先在搜尋結果勾選號碼">加入市集提醒</button>
          <button id="lgStop" hidden>停止</button>
        </div>
        <div id="lgProg" class="muted small"></div>
        <div id="lgBar" class="lg-bar" hidden><div></div></div>
        </div>
      </section>
      <section class="lg-box" id="lgResBox" hidden>
        <h3>搜尋結果</h3>
        <div class="lg-box-body">
        <div id="lgResults" class="lg-results"></div>
        </div>
      </section>
    </aside>
    <div class="lg-center" id="lgCenter">
      <canvas id="lgCanvas"></canvas>
      <div id="lgTip" class="tooltip tree-tip" hidden></div>
      <button id="lgToggleL" class="lg-toggle lg-toggle-l" type="button" title="收合左邊面板">◀</button>
      <button id="lgToggleR" class="lg-toggle lg-toggle-r" type="button" title="收合右邊面板">▶</button>
      <div class="lg-legend small">
        <span><i style="background:#4fd06a"></i>已點・有變化</span>
        <span><i style="background:#9c6ad8"></i>沒點・有變化</span>
        <span><i style="background:#e0a040"></i>關鍵天賦</span>
        <span class="muted">拖曳移動・滾輪縮放・點藍圈換插槽・點核心天賦加條件</span>
        <button id="lgFit">回到插槽</button>
        <label><input type="checkbox" id="lgNames" checked> 顯示效果文字</label>
      </div>
    </div>
    <aside class="lg-detail" id="lgDetail"></aside>
    <dialog id="lgNodeDialog">
      <h3 id="lgNdTitle">指定這一格</h3>
      <div id="lgNdNow" class="muted small"></div>
      <div class="lg-row"><label><input type="radio" name="lgNdMode" value="has" checked> 這格必須出現</label></div>
      <div class="lg-row"><select id="lgNdEffect" style="width:100%"></select></div>
      <div class="lg-row"><label><input type="radio" name="lgNdMode" value="keep"> 這格不能被換掉（保留原本的核心天賦）</label></div>
      <div class="dialog-actions">
        <button id="lgNdCancel">取消</button>
        <button id="lgNdOk" class="primary">加入條件</button>
      </div>
    </dialog>`;

  const st = {
    info: null, effects: new Map(), tree: null, byId: new Map(), grid: new Map(), alloc: new Set(),
    loadedFor: null, preview: null, prevNodes: new Map(), hover: null,
    conds: [], results: null, searching: false, cancel: false,
  };
  const saved = JSON.parse(localStorage.getItem('legion') || '{}');
  const setting = (k, v) => { saved[k] = v; localStorage.setItem('legion', JSON.stringify(saved)); };

  // ---------- data ----------
  const typeInfo = () => st.info && st.info.types.find((t) => t.id === +$('lgType').value);
  const curSocket = () => +$('lgSocket').value || 0;
  const socketInfo = (id) => st.info && st.info.sockets.find((s) => s.id === id);

  async function effectsFor(type) {
    if (!st.effects.has(type)) st.effects.set(type, await App.call('legion.effects', { type }));
    return st.effects.get(type);
  }
  function effectLabel(e) {
    return e.name ? e.name + '：' + e.text : e.text;
  }
  function effectOptions(list, selected) {
    const groups = [['total', '總和'], ['notable', '核心天賦換成'], ['add', '附加效果'], ['small', '小天賦換成']];
    return groups.map(([kind, label]) => {
      const items = list.filter((e) => e.kind === kind);
      if (!items.length) return '';
      return `<optgroup label="${label}">${items.map((e) => `<option value="${esc(e.key)}"${e.key === selected ? ' selected' : ''}>${esc(effectLabel(e))}</option>`).join('')}</optgroup>`;
    }).join('');
  }

  const CELL = 400;
  function buildIndex() {
    st.byId.clear();
    st.grid.clear();
    for (const n of st.tree.nodes) {
      st.byId.set(n.id, n);
      const k = Math.floor(n.x / CELL) + ',' + Math.floor(n.y / CELL);
      if (!st.grid.has(k)) st.grid.set(k, []);
      st.grid.get(k).push(n);
    }
  }

  async function load(force) {
    const info = App.state.info;
    $('lgEmpty').hidden = !!info;
    ['lgSide', 'lgCenter', 'lgDetail'].forEach((id) => { $(id).hidden = !info; });
    if (!info) return;
    const key = info.name + '|' + App.state.rev;
    if (!force && st.loadedFor === key) { resize(); return; }
    st.loadedFor = key;
    const [tree, state, linfo] = await Promise.all([App.call('tree.data'), App.call('tree.state'), App.call('legion.info')]);
    st.tree = tree;
    st.alloc = new Set(state.alloc);
    st.ascend = state.ascendName;
    st.info = linfo;
    buildIndex();
    fillSelectors();
    resize();
    await preview(true);
  }

  function fillSelectors() {
    const types = st.info.types;
    const typeId = types.some((t) => t.id === +saved.type) ? +saved.type : 2;
    $('lgType').innerHTML = types.map((t) => `<option value="${t.id}"${t.id === typeId ? ' selected' : ''}>${esc(t.name)}（${esc(t.faction)}）</option>`).join('');
    fillType(true);
    $('lgDev1').innerHTML = $('lgDev2').innerHTML = st.info.devotion.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('');
    $('lgDev1').value = saved.dev1 || 2;
    $('lgDev2').value = saved.dev2 || 3;
    fillSockets();
  }
  function fillType(keepSeed) {
    const t = typeInfo();
    const c = keepSeed && saved.conq ? +saved.conq : 1;
    $('lgConq').innerHTML = t.conquerors.map((q) => `<option value="${q.idx}"${q.idx === c ? ' selected' : ''}>${esc(q.name)}　→ 關鍵天賦：${esc(q.keystone || '')}</option>`).join('');
    const seedSaved = keepSeed && saved.seeds && saved.seeds[t.id];
    $('lgSeed').min = t.min;
    $('lgSeed').max = t.max;
    $('lgSeed').step = t.step;
    $('lgSeed').value = seedSaved || t.min;
    $('lgDevRow').hidden = t.id !== 4;
    renderConds();
    syncPickers();
  }
  function fillSockets() {
    const list = st.info.sockets;
    const want = list.some((s) => s.id === +saved.socket) ? +saved.socket : (list.find((s) => s.alloc) || list[0] || {}).id;
    $('lgSocket').innerHTML = list.map((s) => `<option value="${s.id}"${s.id === want ? ' selected' : ''}>${s.legion ? '★' : ''}${esc(s.label)}${s.alloc ? '' : '（插槽還沒點）'}・會變動到 ${s.inRadiusAlloc} 個已點天賦（核心 ${s.inRadiusNotable || 0}、小 ${s.inRadiusAlloc - (s.inRadiusNotable || 0)}）${s.jewel ? '・裝著：' + esc(s.jewel) : ''}</option>`).join('');
  }

  // ---------- 種類、人名：點按鈕跳出選擇面板（KAI 12-09） ----------
  const ICON_BASE = 'https://webtw.poecdn.com/image/Art/2DItems/Jewels/';
  const ART = { 1: ['VaalCivilization'], 2: ['KaruiCivilization'], 3: ['MarakethCivilization'], 4: ['TemplarCivilization'], 5: ['EternalEmpireCivilization'], 6: ['KalguurCivilization', 'KalguuranCivilization'] };
  function jewelIcon(t, cls) {
    const arts = ART[t.id] || [];
    if (!arts.length) return `<span class="${cls} lg-icon-none">${esc(t.name.slice(0, 1))}</span>`;
    // 圖片載不到就換下一個檔名，都不行就顯示名稱第一個字
    return `<img class="${cls} lg-jicon" src="${ICON_BASE}${arts[0]}.png" data-alt="${esc(arts.slice(1).join(','))}" data-ch="${esc(t.name.slice(0, 1))}" alt="">`;
  }
  // 內容沒變就不重畫（號碼框失焦時會先重畫按鈕，點擊就落空）
  function setHtml(id, html) { const el = $(id); if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } }
  function syncPickers() {
    const t = typeInfo();
    if (!t) return;
    setHtml('lgTypeBtn', `${jewelIcon(t, 'lg-icon-s')}<span>${esc(t.name)}<span class="muted">（${esc(t.faction)}）</span></span><span class="lg-caret">▾</span>`);
    const q = t.conquerors.find((x) => x.idx === +$('lgConq').value) || t.conquerors[0];
    setHtml('lgConqBtn', `<span>${esc(q.name)}<span class="muted">　關鍵天賦：</span>${esc(q.keystone || '')}</span><span class="lg-caret">▾</span>`);
  }
  function closePick() { $('lgPick').hidden = true; $('lgPick').dataset.kind = ''; }
  function openPick(kind) {
    const box = $('lgPick');
    if (!box.hidden && box.dataset.kind === kind) { closePick(); return; }
    const t = typeInfo();
    let html;
    if (kind === 'type') {
      html = `<div class="lg-pick-title">選擇軍團珠寶</div><div class="lg-pick-types">` + st.info.types.map((x) => `
        <button type="button" class="lg-pick-type${x.id === t.id ? ' on' : ''}" data-type="${x.id}">
          ${jewelIcon(x, 'lg-icon-l')}
          <span class="lg-pick-name">${esc(x.name)}</span>
          <span class="muted small">${esc(x.faction)}・${esc(x.conquerors.map((q) => q.name).join('／'))}</span>
        </button>`).join('') + `</div>`;
    } else {
      const cur = +$('lgConq').value;
      html = `<div class="lg-pick-title">選擇人名<span class="muted small">　人名只決定圈內那個關鍵天賦變成什麼</span></div>` + t.conquerors.map((q) => `
        <button type="button" class="lg-pick-conq${q.idx === cur ? ' on' : ''}" data-conq="${q.idx}">
          <div><b>${esc(q.name)}</b> <span class="muted small">${esc(q.en)}</span></div>
          <div class="lg-pick-ks">關鍵天賦：<b>${esc(q.keystone || '')}</b></div>
          ${(q.keystoneLines || []).map((l) => `<div class="lg-pick-line">${esc(l)}</div>`).join('')}
        </button>`).join('');
    }
    box.innerHTML = html;
    box.dataset.kind = kind;
    box.hidden = false;
  }
  // 圖片載不到就換下一個檔名，都不行就顯示名稱第一個字（網站 CSP 不准 inline onerror）
  page.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.classList.contains('lg-jicon')) return;
    const a = (img.dataset.alt || '').split(',').filter(Boolean);
    if (a.length) { img.dataset.alt = a.slice(1).join(','); img.src = ICON_BASE + a[0] + '.png'; return; }
    const sp = document.createElement('span');
    sp.className = img.className.replace('lg-jicon', 'lg-icon-none');
    sp.textContent = img.dataset.ch;
    img.replaceWith(sp);
  }, true);
  $('lgTypeBtn').addEventListener('click', (e) => { e.stopPropagation(); openPick('type'); });
  $('lgConqBtn').addEventListener('click', (e) => { e.stopPropagation(); openPick('conq'); });
  $('lgPick').addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('[data-type],[data-conq]');
    if (!b) return;
    closePick();
    if (b.dataset.type) {
      if (+$('lgType').value !== +b.dataset.type) { $('lgType').value = b.dataset.type; $('lgType').dispatchEvent(new Event('change')); }
    } else if (+$('lgConq').value !== +b.dataset.conq) {
      $('lgConq').value = b.dataset.conq;
      $('lgConq').dispatchEvent(new Event('change'));
    }
  });
  document.addEventListener('click', (e) => { if (!$('lgPick').hidden && !e.target.closest('#lgPick')) closePick(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('lgPick').hidden) closePick(); });

  // 點的插槽已經裝軍團珠寶：左邊自動帶入種類、人名、號碼（KAI 12-09）
  function takeSocketJewel() {
    const s = socketInfo(curSocket());
    const L = s && s.legion;
    if (!L || !st.info.types.some((t) => t.id === L.type)) return false;
    if (+$('lgType').value !== L.type) {
      $('lgType').value = L.type;
      st.results = null;
      renderResults();
      fillType(false);
    }
    $('lgConq').value = L.conqueror;
    $('lgSeed').value = L.seed;
    const T = st.info.types.find((t) => t.id === L.type);
    App.toast('已帶入插槽裡的「' + (T ? T.name : s.jewel) + ' ' + L.seed + '」');
    return true;
  }

  // ---------- preview ----------
  let previewSeq = 0;
  // 號碼超出範圍或不是 20 的倍數：自動校正到最近的合法號碼（KAI 12-09：輸入 1999 → 2000）
  function clampSeed(t, v) {
    if (!Number.isFinite(v)) v = t.min;
    v = Math.min(t.max, Math.max(t.min, v));
    if (t.step > 1) v = Math.min(t.max, Math.max(t.min, Math.round(v / t.step) * t.step));
    return v;
  }

  async function preview(refit, typing) {
    const t = typeInfo();
    const socket = curSocket();
    if (!t || !socket) return;
    syncPickers();
    const typed = Math.round(+$('lgSeed').value);
    if (typing && !(typed >= t.min && typed <= t.max)) return; // 還在打字：先不校正
    const seed = clampSeed(t, typed);
    if (seed !== +$('lgSeed').value) $('lgSeed').value = seed;
    setting('type', t.id);
    setting('conq', +$('lgConq').value);
    setting('socket', socket);
    setting('seeds', Object.assign(saved.seeds || {}, { [t.id]: seed }));
    setting('dev1', +$('lgDev1').value);
    setting('dev2', +$('lgDev2').value);
    const seq = ++previewSeq;
    $('lgDetail').classList.add('loading');
    try {
      const r = await App.call('legion.preview', { type: t.id, conqueror: +$('lgConq').value, seed, socket, devotion1: +$('lgDev1').value, devotion2: +$('lgDev2').value });
      if (seq !== previewSeq) return;
      st.preview = r;
      st.prevNodes = new Map(r.nodes.map((n) => [n.id, n]));
      renderDetail();
      if (refit) fitSocket(); else redraw();
    } catch (e) {
      if (seq === previewSeq) $('lgDetail').innerHTML = `<div class="bad">${esc(e.message)}</div>`;
    } finally {
      if (seq === previewSeq) $('lgDetail').classList.remove('loading');
    }
  }

  function renderDetail() {
    const r = st.preview;
    if (!r) return;
    const sock = socketInfo(r.socket);
    const changedAlloc = r.nodes.filter((n) => n.alloc && n.kind === 'notable');
    const otherNotables = r.nodes.filter((n) => !n.alloc && n.kind === 'notable');
    const smalls = new Map();
    for (const n of r.nodes.filter((x) => x.kind === 'small' && x.alloc)) {
      const key = (n.newName ? n.newName + '：' : '') + n.added.join('、');
      if (!n.added.length) continue;
      smalls.set(key, (smalls.get(key) || 0) + 1);
    }
    const nodeLine = (n) => `<div class="lg-node${n.alloc ? ' on' : ''}" data-id="${n.id}"><b>${esc(n.name)}</b>${n.newName ? ' → <b class="lg-new">' + esc(n.newName) + '</b>' : ''}<div class="lg-add">${n.added.length ? n.added.map(esc).join('<br>') : '<span class="muted">（沒有變化）</span>'}</div></div>`;
    let warn = '';
    if (!r.socketAlloc) warn += '<div class="lg-warn">這個插槽還沒點：數值變化只算珠寶本身，沒算連到插槽要多點的天賦。</div>';
    $('lgDetail').innerHTML = `
      ${warn}
      <div class="lg-actions"><button id="lgApply" class="primary" title="新增到 Build 的物品清單，不會換掉插槽裡原本的珠寶">新增至 Build</button></div>
      ${r.keystone ? `<h4>關鍵天賦</h4>${nodeLine(r.keystone)}` : ''}
      <h4>你已點的核心天賦（${changedAlloc.length}）</h4>
      ${changedAlloc.map(nodeLine).join('') || '<div class="muted small">圈內沒有你點的核心天賦。</div>'}
      <h4>已點的小天賦</h4>
      ${[...smalls].map(([k, c]) => `<div class="lg-small">${esc(k)} <span class="muted">×${c}</span></div>`).join('') || '<div class="muted small">沒有變化。</div>'}
      <h4>數值變化</h4>
      <div class="lg-stats">${r.stats.map((l) => `<div>${pobColor(l.text, '#c8c8c8')}</div>`).join('')}</div>
      <details class="lg-more"><summary>圈內你沒點的核心天賦（${otherNotables.length}）</summary>${otherNotables.map(nodeLine).join('')}</details>`;
  }

  page.addEventListener('click', async (e) => {
    if (e.target.id === 'lgApply') {
      const r = st.preview;
      if (!r) return;
      const res = await App.busy('新增軍團珠寶', () => App.call('legion.apply', { type: r.type, conqueror: r.conqueror, seed: r.seed, socket: r.socket, devotion1: +$('lgDev1').value, devotion2: +$('lgDev2').value }));
      await App.refreshPanel();
      App.toast('已新增「' + res.name + '」到 Build 的物品清單（沒有換掉插槽裡的珠寶，要用再到裝備頁裝上）');
      st.loadedFor = null;
      await load(true);
    } else if (e.target.closest('.lg-node')) {
      const n = st.byId.get(+e.target.closest('.lg-node').dataset.id);
      if (n) { centerOn(n.x, n.y); ping(n); }
    }
  });

  // ---------- conditions ----------
  function renderConds() {
    const t = typeInfo();
    if (!t) return;
    const list = st.effects.get(t.id);
    if (!list) { effectsFor(t.id).then(renderConds); return; }
    st.conds = st.conds.filter((c) => c.type === t.id);
    if (!st.conds.length) $('lgConds').innerHTML = '<div class="muted small">還沒有條件。例如「力量總和 合計至少 60」「增加 20% 圖騰傷害 至少 2 個」。</div>';
    else $('lgConds').innerHTML = st.conds.map((c, i) => {
      const node = c.node && (st.prevNodes.get(c.node) || st.byId.get(c.node));
      const nodeName = node ? (node.name || node.n) : c.node;
      if (c.mode === 'keep') return `<div class="lg-cond" data-i="${i}"><span class="lg-cn">條件${i + 1}</span><span class="lg-cnode">【${esc(nodeName)}】不能被換掉</span><button class="lg-del" title="刪除">×</button></div>`;
      return `<div class="lg-cond" data-i="${i}"><span class="lg-cn">條件${i + 1}</span>
        ${c.node ? `<span class="lg-cnode">【${esc(nodeName)}】必須出現</span>` : ''}
        <select class="lg-ceff">${effectOptions(list, c.key)}</select>
        ${c.node ? '' : `<select class="lg-cmode">
          <option value="atleast"${c.mode === 'atleast' ? ' selected' : ''}>至少幾個</option>
          <option value="sum"${c.mode === 'sum' ? ' selected' : ''}>數值合計至少</option>
          <option value="none"${c.mode === 'none' ? ' selected' : ''}>不要出現</option></select>
          <input class="lg-cmin lg-num" type="number" min="0" value="${c.n}"${c.mode === 'none' ? ' hidden' : ''}>`}
        <button class="lg-del" title="刪除">×</button></div>`;
    }).join('');
  }
  $('lgConds').addEventListener('change', (e) => {
    const row = e.target.closest('.lg-cond');
    if (!row) return;
    const c = st.conds[+row.dataset.i];
    if (e.target.classList.contains('lg-ceff')) {
      c.key = e.target.value;
      const eff = (st.effects.get(c.type) || []).find((x) => x.key === c.key);
      if (eff && eff.kind === 'total' && c.mode === 'atleast') { c.mode = 'sum'; renderConds(); }
    }
    if (e.target.classList.contains('lg-cmode')) { c.mode = e.target.value; renderConds(); }
    if (e.target.classList.contains('lg-cmin')) c.n = +e.target.value || 0;
  });
  $('lgConds').addEventListener('input', (e) => {
    const row = e.target.closest('.lg-cond');
    if (row && e.target.classList.contains('lg-cmin')) st.conds[+row.dataset.i].n = +e.target.value || 0;
  });
  $('lgConds').addEventListener('click', (e) => {
    const row = e.target.closest('.lg-cond');
    if (row && e.target.classList.contains('lg-del')) { st.conds.splice(+row.dataset.i, 1); renderConds(); }
  });
  $('lgAddCond').addEventListener('click', async () => {
    const t = typeInfo();
    const list = await effectsFor(t.id);
    const first = list.find((x) => x.kind !== 'total') || list[0];
    const total = list.find((x) => x.kind === 'total');
    st.conds.push(total && !st.conds.some((c) => c.key === total.key)
      ? { type: t.id, key: total.key, mode: 'sum', n: 40 }
      : { type: t.id, key: first.key, mode: 'atleast', n: 1 });
    renderConds();
  });

  // node condition dialog (click a notable in the radius)
  let ndNode = null;
  async function openNodeDialog(n) {
    const t = typeInfo();
    const list = await effectsFor(t.id);
    ndNode = n;
    const p = st.prevNodes.get(n.id);
    $('lgNdTitle').textContent = '指定這一格：' + (p ? p.name : n.n);
    $('lgNdNow').textContent = p ? '這個號碼：' + (p.newName ? '變成「' + p.newName + '」' : '') + (p.added.join('、') || '沒有變化') : '';
    $('lgNdEffect').innerHTML = effectOptions(list.filter((x) => x.kind !== 'total' && (t.id === 1 || x.kind !== 'small')));
    page.querySelector('input[name="lgNdMode"][value="has"]').checked = true;
    $('lgNodeDialog').showModal();
  }
  $('lgNdCancel').addEventListener('click', () => $('lgNodeDialog').close());
  $('lgNdOk').addEventListener('click', () => {
    const t = typeInfo();
    const mode = page.querySelector('input[name="lgNdMode"]:checked').value;
    st.conds.push(mode === 'keep' ? { type: t.id, mode: 'keep', node: ndNode.id } : { type: t.id, mode: 'has', node: ndNode.id, key: $('lgNdEffect').value, n: 1 });
    $('lgNodeDialog').close();
    renderConds();
  });

  // ---------- search ----------
  function condsForLua() {
    return st.conds.map((c) => {
      if (c.mode === 'keep') return { keep: c.node };
      if (c.mode === 'has') return { key: c.key, node: c.node, measure: 'count', min: 1 };
      if (c.mode === 'none') return { key: c.key, measure: 'count', max: 0 };
      return { key: c.key, measure: c.mode === 'sum' ? 'sum' : 'count', min: c.n };
    });
  }
  async function search() {
    const t = typeInfo();
    if (!st.conds.length) { App.toast('先加至少一個條件', true); return; }
    const scope = page.querySelector('input[name="lgScope"]:checked').value;
    const params = { type: t.id, socket: $('lgAllSockets').checked ? 'all' : curSocket(), scope, dist: +$('lgDist').value || 0, conditions: condsForLua(), budget: 0.3, limit: 300 };
    st.searching = true;
    st.cancel = false;
    $('lgSearch').disabled = true;
    $('lgStop').hidden = false;
    $('lgBar').hidden = false;
    $('lgProg').textContent = t.id === 1 ? '載入輝煌的虛榮資料中（第一次比較久）…' : '搜尋中…';
    const condSnapshot = st.conds.map((c) => ({ ...c }));
    try {
      let r = await App.call('legion.search', params);
      while (!r.done && !st.cancel) {
        $('lgBar').firstElementChild.style.width = (100 * r.checked / r.total).toFixed(1) + '%';
        $('lgProg').textContent = `已檢查 ${r.checked} / ${r.total}・符合 ${r.matched}・${r.seconds} 秒`;
        r = await App.call('legion.searchNext', { budget: 0.3 });
      }
      if (st.cancel) { await App.call('legion.searchCancel'); $('lgProg').textContent = '已停止'; return; }
      $('lgProg').textContent = `完成：檢查 ${r.total} 個・符合 ${r.matched} 個・${r.seconds} 秒`;
      st.results = { type: t.id, rows: r.results, conds: condSnapshot, matched: r.matched, multi: params.socket === 'all', empty: (r.nodeCount || []).every((x) => !x.nodes) };
      renderResults();
    } catch (e) {
      $('lgProg').innerHTML = `<span class="bad">${esc(e.message)}</span>`;
    } finally {
      st.searching = false;
      $('lgSearch').disabled = false;
      $('lgStop').hidden = true;
      $('lgBar').hidden = true;
    }
  }
  function renderResults() {
    const R = st.results;
    $('lgResBox').hidden = !R;
    if (!R) { $('lgResults').innerHTML = ''; st.picked = new Set(); st.pickedFor = null; syncPicked(); return; }
    if (!R.rows.length) {
      st.picked = new Set(); st.pickedFor = R; syncPicked();
      $('lgResults').innerHTML = `<div class="muted small">沒有號碼符合全部條件。${R.empty ? '這個圈內沒有會被改變的天賦（試試「圈內全部天賦」或換插槽）。' : '試著放寬條件或計算範圍。'}</div>`;
      return;
    }
    if (st.pickedFor !== R) { st.pickedFor = R; st.picked = new Set(); }
    const list = st.effects.get(R.type) || [];
    const head = R.conds.map((c, i) => {
      const eff = list.find((x) => x.key === c.key);
      const title = c.mode === 'keep' ? '不能被換掉' : eff ? effectLabel(eff) : '';
      return `<th title="${esc(title)}">條件${i + 1}</th>`;
    }).join('');
    $('lgResults').innerHTML = `
      <div class="muted small">符合 ${R.matched} 個${R.matched > R.rows.length ? `，列出最好的 ${R.rows.length} 個` : ''}。點一列就會在樹上預覽。</div>
      <div class="muted small">勾選號碼後按上面的「加入市集提醒」：勾的號碼合成一個提醒，共用一個價格上限。</div>
      <table class="lg-table"><thead><tr><th class="lg-chk"><input type="checkbox" id="lgPickAll" title="全選"></th><th>號碼</th>${R.multi ? '<th>插槽</th>' : ''}${head}</tr></thead><tbody>
      ${R.rows.map((r) => `<tr data-seed="${r.seed}" data-socket="${r.socket}"><td class="lg-chk"><input type="checkbox" data-pick="${r.seed}"${st.picked.has(r.seed) ? ' checked' : ''}></td><td><b>${r.seed}</b></td>${R.multi ? `<td>${esc((socketInfo(r.socket) || {}).label || r.socket)}</td>` : ''}${r.values.map((v, i) => `<td>${R.conds[i].mode === 'keep' ? '✓' : R.conds[i].mode === 'none' ? '無' : +v.toFixed(2)}</td>`).join('')}</tr>`).join('')}
      </tbody></table>`;
    syncPicked();
  }

  // ---------- 勾選號碼 → 市集提醒（KAI 12-09） ----------
  const ALERT_MAX = 40; // 一個市集搜尋放太多條件會被拒，先限制 40 個（號碼×人名）
  function alertFilterCount() {
    const t = st.info.types.find((x) => x.id === st.results.type);
    return st.picked.size * ($('lgAnyConq').checked ? t.conquerors.length : 1);
  }
  function syncPicked() {
    const b = $('lgToAlert');
    const n = st.picked ? st.picked.size : 0, f = n ? alertFilterCount() : 0;
    b.disabled = !n || f > ALERT_MAX;
    b.textContent = n ? `加入市集提醒（${n} 個號碼）` : '加入市集提醒';
    b.title = f > ALERT_MAX ? `條件太多（${f} 個），最多 ${ALERT_MAX} 個：少勾幾個號碼，或取消「人名不限」` : n ? '' : '先在搜尋結果勾選號碼';
    const all = $('lgPickAll');
    if (!all) return;
    const boxes = [...$('lgResults').querySelectorAll('input[data-pick]')];
    all.checked = boxes.length > 0 && boxes.every((x) => x.checked);
    all.indeterminate = !all.checked && boxes.some((x) => x.checked);
  }
  // 台服市集的永恆珠寶號碼是 explicit.pseudo_timeless_jewel_<人名>（3.30 的 Mazcotl 沿用 ahuana，見 TradeHelpers.lua）
  const tradeStatId = (en) => 'explicit.pseudo_timeless_jewel_' + (en.toLowerCase() === 'mazcotl' ? 'ahuana' : en.toLowerCase());
  function legionTradeQuery() {
    const R = st.results;
    const t = st.info.types.find((x) => x.id === R.type);
    const conqs = $('lgAnyConq').checked ? t.conquerors : t.conquerors.filter((q) => q.idx === +$('lgConq').value);
    const seeds = [...st.picked].sort((a, b) => a - b);
    const filters = [];
    for (const seed of seeds) for (const q of conqs) filters.push({ id: tradeStatId(q.en), value: { min: seed, max: seed }, disabled: false });
    return {
      label: `${t.name} ${seeds.length === 1 ? seeds[0] : seeds.length + ' 個號碼'}${conqs.length === 1 ? '（' + conqs[0].name + '）' : ''}`,
      query: { status: { option: 'available' }, stats: [{ type: 'count', value: { min: 1 }, filters, disabled: false }] },
    };
  }
  async function tradeUrl(league, query) {
    const gz = await new Response(new Blob([JSON.stringify(query)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    let bin = '';
    for (const b of new Uint8Array(gz)) bin += String.fromCharCode(b);
    const code = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `https://pathofexile.tw/trade/search/${encodeURIComponent(league)}/${code}`;
  }
  async function sendToAlert() {
    const { label, query } = legionTradeQuery();
    const tab = document.querySelector('#sites .site[data-site="alerts"]');
    const paste = document.getElementById('alPaste'), league = document.getElementById('alLeague');
    if (!tab || !paste || !league) { App.toast('找不到市集提醒頁', true); return; }
    tab.click();
    // 等市集提醒頁讀完聯盟清單，用它目前選的聯盟
    for (let i = 0; i < 50 && !league.dataset.loaded; i++) await new Promise((r) => setTimeout(r, 100));
    const lg = league.value || localStorage.getItem('pobAlertLeague') || 'Standard';
    paste.value = await tradeUrl(lg, query);
    paste.dispatchEvent(new Event('input', { bubbles: true }));
    // 市集提醒頁解析完後，把提醒名稱換成看得懂的
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const lb = document.getElementById('alLabel');
      const form = document.getElementById('alForm');
      if (lb && form && !form.hidden) { lb.value = label; break; }
    }
    App.toast(`已帶入 ${st.picked.size} 個號碼（共用一個價格上限），設定價格後按「加入提醒」`);
  }
  $('lgResults').addEventListener('change', (e) => {
    const box = e.target;
    if (box.id === 'lgPickAll') {
      for (const x of $('lgResults').querySelectorAll('input[data-pick]')) { x.checked = box.checked; if (box.checked) st.picked.add(+x.dataset.pick); else st.picked.delete(+x.dataset.pick); }
    } else if (box.dataset.pick) {
      const seed = +box.dataset.pick;
      // 掃全部插槽時同一個號碼可能有好幾列，一起勾
      for (const x of $('lgResults').querySelectorAll(`input[data-pick="${seed}"]`)) x.checked = box.checked;
      if (box.checked) st.picked.add(seed); else st.picked.delete(seed);
    }
    syncPicked();
  });
  $('lgToAlert').addEventListener('click', sendToAlert);
  $('lgAnyConq').addEventListener('change', () => { setting('anyConq', $('lgAnyConq').checked); syncPicked(); });
  $('lgAnyConq').checked = saved.anyConq !== false;
  $('lgResults').addEventListener('click', (e) => {
    if (e.target.closest('.lg-chk')) return;
    const tr = e.target.closest('tr[data-seed]');
    if (!tr) return;
    $('lgResults').querySelectorAll('tr.on').forEach((x) => x.classList.remove('on'));
    tr.classList.add('on');
    if (st.results && +$('lgType').value !== st.results.type) { $('lgType').value = st.results.type; fillType(false); }
    $('lgSeed').value = tr.dataset.seed;
    const changedSocket = curSocket() !== +tr.dataset.socket;
    $('lgSocket').value = tr.dataset.socket;
    preview(changedSocket);
  });
  $('lgSearch').addEventListener('click', search);
  $('lgStop').addEventListener('click', () => { st.cancel = true; });

  // ---------- selectors ----------
  $('lgType').addEventListener('change', () => { st.results = null; renderResults(); fillType(true); preview(false); });
  ['lgConq', 'lgDev1', 'lgDev2'].forEach((id) => $(id).addEventListener('change', () => preview(false)));
  $('lgSocket').addEventListener('change', () => { takeSocketJewel(); preview(true); });
  let seedTimer = null;
  $('lgSeed').addEventListener('input', () => { clearTimeout(seedTimer); seedTimer = setTimeout(() => preview(false, true), 300); });
  $('lgSeed').addEventListener('change', () => { clearTimeout(seedTimer); preview(false); });
  function stepSeed(d) {
    const t = typeInfo();
    const v = clampSeed(t, (+$('lgSeed').value || t.min) + d * t.step);
    $('lgSeed').value = v;
    preview(false);
  }
  $('lgSeedDown').addEventListener('click', () => stepSeed(-1));
  $('lgSeedUp').addEventListener('click', () => stepSeed(1));
  $('lgGoBuilds').addEventListener('click', () => { const b = document.querySelector('#sites .site[data-site="pob"]'); if (b) b.click(); });

  // ---------- tree drawing ----------
  const canvas = $('lgCanvas');
  const ctx = canvas.getContext('2d');
  const RADIUS = { Normal: 26, Notable: 40, Keystone: 56, Mastery: 34, Socket: 36, ClassStart: 90, AscendClassStart: 30 };
  const view = { x: 0, y: 0, scale: 0.1 };
  let dirty = false;
  const redraw = () => { if (!dirty) { dirty = true; requestAnimationFrame(draw); } };
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    if (!r.width) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(r.width * dpr));
    canvas.height = Math.max(1, Math.floor(r.height * dpr));
    canvas.style.width = r.width + 'px';
    canvas.style.height = r.height + 'px';
    redraw();
  }
  function centerOn(x, y, scale) {
    if (scale) view.scale = scale;
    view.x = x - canvas.width / 2 / view.scale;
    view.y = y - canvas.height / 2 / view.scale;
    redraw();
  }
  function fitSocket() {
    const n = st.byId.get(curSocket());
    if (!n || !st.info) return;
    const r = st.info.radius + 250;
    centerOn(n.x, n.y, Math.min(canvas.width, canvas.height) / (2 * r));
  }
  $('lgFit').addEventListener('click', fitSocket);
  $('lgNames').addEventListener('change', redraw);
  const visible = (n) => !n.asc || n.asc === st.ascend;

  function shortText(p) {
    if (p.newName) return p.newName;
    const t = p.added[0] || '';
    return t.length > 16 ? t.slice(0, 15) + '…' : t;
  }

  function draw() {
    dirty = false;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e0d0b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!st.tree) return;
    const s = view.scale;
    ctx.setTransform(s, 0, 0, s, -view.x * s, -view.y * s);
    const lw = Math.max(1.2 / s, 6);
    const sock = st.byId.get(curSocket());
    const R = st.info ? st.info.radius : 1800;
    const inR = (n) => sock && Math.hypot(n.x - sock.x, n.y - sock.y) <= R;

    for (const e of st.tree.edges) {
      const a = st.byId.get(e[0]), b = st.byId.get(e[1]);
      if (!a || !b || !visible(a) || !visible(b)) continue;
      const on = st.alloc.has(a.id) && st.alloc.has(b.id);
      ctx.strokeStyle = on ? '#8c7442' : '#2e2a23';
      ctx.lineWidth = on ? lw * 2 : lw;
      ctx.beginPath();
      if (e.length > 2) {
        const [, , gx, gy, r] = e;
        const t1 = Math.atan2(a.y - gy, a.x - gx);
        let d = Math.atan2(b.y - gy, b.x - gx) - t1;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        ctx.arc(gx, gy, r, t1, t1 + d, d < 0);
      } else { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      ctx.stroke();
    }

    if (sock) {
      ctx.fillStyle = 'rgba(216,184,112,.06)';
      ctx.strokeStyle = 'rgba(240,220,160,.8)';
      ctx.lineWidth = lw * 1.6;
      ctx.beginPath();
      ctx.arc(sock.x, sock.y, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const condNodes = new Set(st.conds.filter((c) => c.node).map((c) => c.node));
    for (const n of st.tree.nodes) {
      if (!visible(n) || n.t === 'ClassStart' || n.t === 'AscendClassStart') continue;
      const r = RADIUS[n.t] || 26;
      const alloc = st.alloc.has(n.id);
      const p = st.prevNodes.get(n.id);
      const near = inR(n);
      let fill = alloc ? '#6b5a32' : '#211e18', line = alloc ? '#a8925a' : '#4a4338';
      if (!near) { fill = alloc ? '#3a321f' : '#1a1814'; line = '#2f2b24'; }
      if (n.t === 'Mastery') { fill = '#24242c'; line = '#3a3a48'; }
      if (n.t === 'Socket') { fill = n.id === curSocket() ? '#d8b870' : (alloc ? '#3c5a90' : '#26354a'); line = '#5a8ad0'; }
      const gv = st.preview && st.preview.type === 1;
      if (p && (p.added.length || p.newName) && (p.kind !== 'small' || gv || p.alloc)) { // 非輝煌的虛榮的小天賦是固定加屬性：只把你點的標綠（和插槽選單的數字對得上）
        if (p.kind === 'keystone') { fill = '#e0a040'; line = '#ffd890'; }
        else if (p.alloc) { fill = '#4fd06a'; line = '#c8ffd0'; }
        else { fill = p.kind === 'notable' ? '#9c6ad8' : '#5a3f80'; line = '#d0b8ff'; }
      }
      ctx.beginPath();
      if (n.t === 'Keystone') { ctx.moveTo(n.x, n.y - r); ctx.lineTo(n.x + r, n.y); ctx.lineTo(n.x, n.y + r); ctx.lineTo(n.x - r, n.y); ctx.closePath(); }
      else ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = line;
      ctx.lineWidth = n.t === 'Notable' || n.t === 'Keystone' ? lw * 1.6 : lw;
      ctx.stroke();
      if (n.t === 'Socket') { // 可以點的插槽：外圈
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 20, 0, Math.PI * 2);
        ctx.strokeStyle = n.id === curSocket() ? '#f0dca0' : 'rgba(90,138,208,.7)';
        ctx.lineWidth = lw * 1.4;
        ctx.stroke();
      }
      if (condNodes.has(n.id)) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 22, 0, Math.PI * 2);
        ctx.strokeStyle = '#40d0e0';
        ctx.lineWidth = lw * 2;
        ctx.stroke();
      }
      if (st.hover === n) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 10, 0, Math.PI * 2);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    }

    // 效果文字：放大到一定程度才畫
    if ($('lgNames').checked && s > 0.07) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.textAlign = 'center';
      for (const [id, p] of st.prevNodes) {
        const n = st.byId.get(id);
        if (!n || !(p.added.length || p.newName)) continue;
        if (p.kind === 'small' && (s < 0.16 || st.preview.type !== 1)) continue;
        const sx = (n.x - view.x) * s / dpr, sy = (n.y - view.y) * s / dpr + ((RADIUS[n.t] || 26) * s / dpr) + 12;
        if (sx < -80 || sy < -20 || sx > canvas.width / dpr + 80 || sy > canvas.height / dpr + 20) continue;
        const text = shortText(p);
        ctx.font = (p.kind === 'small' ? '11px' : 'bold 12px') + ' "Microsoft JhengHei UI", sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,.85)';
        ctx.strokeText(text, sx, sy);
        ctx.fillStyle = p.kind === 'keystone' ? '#ffd890' : p.alloc ? '#8cf0a0' : '#c8b0f0';
        ctx.fillText(text, sx, sy);
      }
    }
    drawPing(s, dpr);
  }

  // 右側清單點天賦：樹上那格出現紅圈，像雷達一樣往外擴散漸淡（KAI 12-09：大螢幕看不出點了哪個）
  const PING_MS = 2400, PING_WAVE = 800;
  function ping(n) { st.ping = { x: n.x, y: n.y, r: RADIUS[n.t] || 26, t0: performance.now() }; redraw(); }
  function drawPing(s, dpr) {
    const P = st.ping;
    if (!P) return;
    const t = performance.now() - P.t0;
    if (t > PING_MS) { st.ping = null; return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sx = (P.x - view.x) * s / dpr, sy = (P.y - view.y) * s / dpr;
    const base = Math.max(14, P.r * s / dpr + 8);
    // 固定紅圈：最後 400ms 淡出
    ctx.beginPath();
    ctx.arc(sx, sy, base, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,70,70,${Math.min(1, (PING_MS - t) / 400)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    // 擴散波：每 400ms 一圈，每圈 800ms 從紅圈擴到 +70px 並淡掉
    for (let k = 0; k * 400 < PING_MS - PING_WAVE + 1; k++) {
      const w = t - k * 400;
      if (w < 0 || w > PING_WAVE) continue;
      const f = w / PING_WAVE;
      ctx.beginPath();
      ctx.arc(sx, sy, base + f * 70, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,70,70,${(1 - f) * 0.9})`;
      ctx.lineWidth = 3 * (1 - f) + 1;
      ctx.stroke();
    }
    redraw();
  }

  // ---------- interaction ----------
  function toTree(ev) {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return { x: view.x + (ev.clientX - r.left) * dpr / view.scale, y: view.y + (ev.clientY - r.top) * dpr / view.scale };
  }
  function nodeAt(tx, ty) {
    let best = null, bestD = Infinity;
    const cx = Math.floor(tx / CELL), cy = Math.floor(ty / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const n of st.grid.get((cx + i) + ',' + (cy + j)) || []) {
        if (!visible(n) || n.t === 'ClassStart' || n.t === 'AscendClassStart' || n.t === 'Mastery') continue;
        const d = Math.hypot(n.x - tx, n.y - ty);
        const r = (RADIUS[n.t] || 26) * 1.4 + 4 / view.scale;
        if (d < r && d < bestD) { best = n; bestD = d; }
      }
    }
    return best;
  }
  let drag = null;
  canvas.addEventListener('mousedown', (ev) => { drag = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y, moved: false }; });
  window.addEventListener('mouseup', (ev) => {
    if (!drag) return;
    const was = drag.moved;
    drag = null;
    if (!was && ev.target === canvas) click(ev);
  });
  canvas.addEventListener('mousemove', (ev) => {
    const dpr = window.devicePixelRatio || 1;
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) { view.x = drag.vx - dx * dpr / view.scale; view.y = drag.vy - dy * dpr / view.scale; hideTip(); redraw(); return; }
    }
    if (!st.tree) return;
    const p = toTree(ev);
    const n = nodeAt(p.x, p.y);
    if (n !== st.hover) { st.hover = n; redraw(); }
    showTip(n, ev);
  });
  canvas.addEventListener('mouseleave', () => { st.hover = null; hideTip(); redraw(); });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const p = toTree(ev);
    const f = ev.deltaY < 0 ? 1.2 : 1 / 1.2;
    const ns = Math.min(1.2, Math.max(0.015, view.scale * f));
    view.x = p.x - (p.x - view.x) * view.scale / ns;
    view.y = p.y - (p.y - view.y) * view.scale / ns;
    view.scale = ns;
    redraw();
  }, { passive: false });

  function showTip(n, ev) {
    const box = $('lgTip');
    if (!n) { hideTip(); return; }
    const p = st.prevNodes.get(n.id);
    let html = `<div class="tt-line tt-title">${esc(p ? p.name : n.n || '')}</div>`;
    if (n.t === 'Socket') {
      const s = socketInfo(n.id);
      html += `<div class="tt-line small">${s ? (s.alloc ? '已點的插槽' : '沒點的插槽') + (s.jewel ? '・目前：' + esc(s.jewel) : '') : ''}</div><div class="tt-line muted small">${n.id === curSocket() ? '目前選的插槽' : '點一下改用這個插槽'}</div>`;
    } else if (p) {
      if (p.newName) html += `<div class="tt-line">→ <b style="color:#d0b8ff">${esc(p.newName)}</b></div>`;
      html += '<div class="tt-sep"></div>' + (p.added.length ? p.added.map((l) => `<div class="tt-line" style="color:#8888ff">${esc(l)}</div>`).join('') : '<div class="tt-line muted">（沒有變化）</div>');
      html += `<div class="tt-line muted small">${p.alloc ? '你已點這個天賦' : '你沒點這個天賦'}${p.dist && !p.alloc ? '・還要 ' + p.dist + ' 點才接得到' : ''}</div>`;
      if (p.kind === 'notable') html += '<div class="tt-line muted small">點一下：指定這一格的反查條件</div>';
    } else {
      html += '<div class="tt-line muted small">不在珠寶範圍內</div>';
    }
    box.innerHTML = html;
    box.hidden = false;
    const wrap = canvas.parentElement.getBoundingClientRect();
    let x = ev.clientX - wrap.left + 18, y = ev.clientY - wrap.top + 18;
    if (x + box.offsetWidth > wrap.width) x = ev.clientX - wrap.left - box.offsetWidth - 18;
    if (y + box.offsetHeight > wrap.height) y = Math.max(4, wrap.height - box.offsetHeight - 4);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
  }
  function hideTip() { $('lgTip').hidden = true; }

  function click(ev) {
    const p = toTree(ev);
    const n = nodeAt(p.x, p.y);
    if (!n) return;
    hideTip();
    if (n.t === 'Socket') {
      if (!socketInfo(n.id)) { App.toast('這個插槽不能放軍團珠寶', true); return; }
      if (n.id !== curSocket()) { $('lgSocket').value = n.id; takeSocketJewel(); preview(true); }
      else if (takeSocketJewel()) preview(false);
      return;
    }
    const pn = st.prevNodes.get(n.id);
    if (pn && pn.kind === 'notable') openNodeDialog(n);
  }

  // ---------- page lifecycle ----------
  new ResizeObserver(resize).observe(canvas.parentElement);
  document.addEventListener('tabshown', (e) => { if (e.detail === 'legion') load(false).catch((err) => App.toast('軍團珠寶頁載入失敗：' + err.message, true)); });
  App.onBuildChanged.push(() => { st.loadedFor = null; st.results = null; st.conds = []; renderResults(); if (!page.hidden) load(true); });
  // ---------- 左右面板收合（KAI 12-09） ----------
  function applyFold() {
    const L = !!saved.foldL, Rr = !!saved.foldR;
    page.classList.toggle('lg-fold-l', L);
    page.classList.toggle('lg-fold-r', Rr);
    $('lgToggleL').textContent = L ? '▶' : '◀';
    $('lgToggleL').title = L ? '展開左邊面板' : '收合左邊面板';
    $('lgToggleR').textContent = Rr ? '◀' : '▶';
    $('lgToggleR').title = Rr ? '展開右邊面板' : '收合右邊面板';
    resize();
  }
  $('lgToggleL').addEventListener('click', () => { setting('foldL', !saved.foldL); applyFold(); });
  $('lgToggleR').addEventListener('click', () => { setting('foldR', !saved.foldR); applyFold(); });
  applyFold();

  window.__legion = { st, view, reload: () => { st.loadedFor = null; return load(true); } }; // tests
})();
