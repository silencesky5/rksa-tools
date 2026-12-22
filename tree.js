// POB 台服版 新介面：天賦樹（canvas 2D：拖曳移動、滾輪縮放、點選配置）
// Geometry and allocation come from Lua (tree.data / tree.state); clicks go back through tree.toggle.
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);

  const page = $('tab-tree');
  page.classList.add('tree-page');
  page.innerHTML = `
    <div class="tree-bar">
      <select id="trClass" title="職業"></select>
      <select id="trAscend" title="昇華"></select>
      <span id="trPoints" class="tr-points"></span>
      <span id="trGame2" class="tr-choice" hidden>
        <span class="muted small">屬性點給</span>
        <span class="tr-seg" data-k="attribute"><button data-v="1">力量</button><button data-v="2">敏捷</button><button data-v="3">智慧</button></span>
        <span class="muted small">配點給</span>
        <span class="tr-seg" data-k="mode"><button data-v="0" title="兩組武器都有效">通用</button><button data-v="1" title="只有拿第 1 組武器時有效">武器 1</button><button data-v="2" title="只有拿第 2 組武器時有效">武器 2</button></span>
      </span>
      <select id="trSpec" title="天賦配置"></select>
      <button id="trSpecs" title="新增、複製、改名、刪除天賦配置">管理配置</button>
      <button id="trImport">匯入</button>
      <button id="trExport">匯出</button>
      <button id="trTools" title="強度熱圖、比對兩套天賦、換版本、清除刺青">熱圖・比對・版本</button>
      <input id="trSearch" type="search" placeholder="搜尋天賦（中文或英文）">
      <span id="trHits" class="muted small"></span>
      <label id="trDiffWrap" class="small tr-diff" hidden title="比較頁套用過對方的東西時，標出和套用前不一樣的天賦點"><input type="checkbox" id="trDiff"> 標出套用前後差異 <span class="tr-diff-add">■ 新增 <b id="trDiffAdd"></b></span> <span class="tr-diff-del">■ 拿掉 <b id="trDiffDel"></b></span> <span class="tr-diff-tat">◯ 刺青變更 <b id="trDiffTat"></b></span></label>
      <span style="flex:1"></span>
      <button id="trUndo" title="Ctrl+Z">復原</button>
      <button id="trRedo" title="Ctrl+Y">重做</button>
      <button id="trFit">全覽</button>
      <button id="trReset" class="danger">重設天賦</button>
    </div>
    <div class="tree-wrap">
      <canvas id="treeCanvas"></canvas>
      <div id="trSide" class="tree-side" hidden>
        <div class="tree-side-head"><b>天賦工具</b><button id="trSideClose" class="x" title="收起">✕</button></div>
        <div id="trToolsPanel"></div>
        <div id="trCmpNote" class="small" hidden></div>
        <div class="tt-sep"></div>
        <div id="trPowerPanel"></div>
        <div id="trPowerNote" class="muted small"></div>
      </div>
      <div id="trTip" class="tooltip tree-tip" hidden></div>
      <div class="tree-help muted small">拖曳移動・滾輪縮放・點天賦配置／取消（會連同路徑）・點已配置的珠寶插槽換珠寶・${window.RKSA_GAME === 2 ? '右鍵已配置的屬性點，換成上面選的屬性' : '右鍵屬性點／基石可刺青'}</div>
    </div>
    <dialog id="jewelDialog">
      <h3 id="jdTitle">珠寶插槽</h3>
      <div id="jdList" class="md-list"></div>
      <div class="dialog-actions">
        <button id="jdUnalloc" class="danger">取消配置這個插槽</button>
        <span style="flex:1"></span>
        <button id="jdClose">關閉</button>
      </div>
    </dialog>
    <dialog id="tattooDialog">
      <h3 id="tdTitle">刺青</h3>
      <input id="tdFilter" type="search" placeholder="篩選（中文或英文）" style="width:100%;margin-bottom:6px">
      <div id="tdList" class="md-list"></div>
      <div class="dialog-actions">
        <span id="tdCount" class="muted small"></span>
        <span style="flex:1"></span>
        <button id="tdRemove" class="danger">移除刺青</button>
        <button id="tdClose">關閉</button>
      </div>
    </dialog>
    <dialog id="masteryDialog">
      <h3 id="mdTitle">專精</h3>
      <div id="mdList" class="md-list"></div>
      <div class="dialog-actions"><button id="mdUnalloc" class="danger">取消配置這個專精</button><span style="flex:1"></span><button id="mdClose">取消</button></div>
    </dialog>`;

  const canvas = $('treeCanvas');
  const ctx = canvas.getContext('2d');
  const RADIUS = { Normal: 26, Notable: 40, Keystone: 56, Mastery: 34, Socket: 36, ClassStart: 90, AscendClassStart: 30 };
  const view = { x: 0, y: 0, scale: 0.05 }; // screen = (tree - view) * scale
  const st = {
    data: null, byId: new Map(), grid: new Map(), state: null, alloc: new Set(),
    hover: null, path: new Set(), pathAlloc: false, hits: new Set(), dirty: false, loadedFor: null,
    orig: null, // zhTW: 比較頁套用前的天賦點（Set），沒套用過是 null
    power: null, cmp: null, // zhTW: 節點強度 Map id → [id, 攻, 防]；比對的天賦點 Set
    attrs: new Map(), sets: new Map(), // zhTW: 2 代：屬性點選了哪種（1 力 2 敏 3 智）、只屬於哪組武器
    tatDiff: new Map(), // zhTW: 刺青和套用前不一樣的點 id → { before, after }
  };

  // ---------- data ----------
  const CELL = 400;
  function buildIndex() {
    st.byId.clear();
    st.grid.clear();
    for (const n of st.data.nodes) {
      st.byId.set(n.id, n);
      const k = Math.floor(n.x / CELL) + ',' + Math.floor(n.y / CELL);
      if (!st.grid.has(k)) st.grid.set(k, []);
      st.grid.get(k).push(n);
    }
  }
  function visible(n) {
    if (n.asc) return st.state && n.asc === st.state.ascendName;
    return true;
  }
  function nodeAt(tx, ty) {
    let best = null, bestD = Infinity;
    const cx = Math.floor(tx / CELL), cy = Math.floor(ty / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const n of st.grid.get((cx + i) + ',' + (cy + j)) || []) {
        if (!visible(n) || n.t === 'ClassStart' || n.t === 'AscendClassStart') continue;
        const d = Math.hypot(n.x - tx, n.y - ty);
        const r = (RADIUS[n.t] || 26) * 1.4 + 4 / view.scale;
        if (d < r && d < bestD) { best = n; bestD = d; }
      }
    }
    return best;
  }

  async function loadData() {
    // zhTW: 第一次讀天賦樹要好幾秒，先顯示提示，不要一片黑
    const wait = document.createElement('div');
    wait.className = 'tree-wait';
    wait.textContent = '載入天賦樹中，第一次會久一點…';
    canvas.parentElement.appendChild(wait);
    try { st.data = await App.call('tree.data'); } finally { wait.remove(); }
    buildIndex();
  }
  async function loadState() {
    const [state, specs, orig] = await Promise.all([App.call('tree.state'), App.call('tree.specs'), App.call('compare.originalTree').catch(() => ({ none: true }))]);
    st.state = state;
    st.alloc = new Set(state.alloc);
    // zhTW: 套用前後差異
    st.orig = orig && !orig.none ? new Set(orig.nodes) : null;
    $('trDiffWrap').hidden = !st.orig;
    if (st.orig) {
      $('trDiffAdd').textContent = [...st.alloc].filter((id) => !st.orig.has(id)).length;
      $('trDiffDel').textContent = [...st.orig].filter((id) => !st.alloc.has(id)).length;
    }
    st.tatDiff = new Map((st.orig && orig.tattoos || []).map((t) => [t.id, t]));
    $('trDiffTat').textContent = st.tatDiff.size;
    const cls = state.classes.find((c) => c.id === state.classId);
    $('trClass').innerHTML = state.classes.map((c) => `<option value="${c.id}"${c.id === state.classId ? ' selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
    $('trAscend').innerHTML = '<option value="0">（無昇華）</option>' + (cls ? cls.ascendancies.map((a) => `<option value="${a.id}"${a.id === state.ascendId ? ' selected' : ''}>${escapeHtml(a.name)}</option>`).join('') : '');
    const p = state.points;
    $('trPoints').innerHTML = `天賦點 <b class="${p.used > p.max ? 'bad' : ''}">${p.used}</b> / ${p.max}・昇華 <b class="${p.ascUsed > p.ascMax ? 'bad' : ''}">${p.ascUsed}</b> / ${p.ascMax}`;
    // zhTW: 2 代：屬性點三選一、武器組天賦
    $('trGame2').hidden = state.mode === undefined;
    st.attrs = new Map(state.attributes || []);
    st.sets = new Map(state.sets || []);
    if (state.mode !== undefined) {
      $('trPoints').innerHTML += `・武器組 <b class="${Math.max(p.set1, p.set2) > p.setMax ? 'bad' : ''}">${p.set1}｜${p.set2}</b> / ${p.setMax}`;
      $('trGame2').querySelectorAll('.tr-seg').forEach((g) => g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === state[g.dataset.k])));
    }
    $('trSpec').innerHTML = specs.map((s) => `<option value="${s.id}"${s.active ? ' selected' : ''}>${escapeHtml(s.title)}</option>`).join('');
    $('trSpec').hidden = specs.length < 2;
    redraw();
    if (!$('trSide').hidden) { toolsPanel.refresh(); loadTools(); }
    else if (st.power || st.cmp) loadTools();
  }
  $('trGame2').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    await App.call('tree.choice', { [b.parentElement.dataset.k]: +b.dataset.v });
    await loadState();
  });
  // zhTW: 節點強度（熱圖＋排行）與兩套天賦比對
  let toolSeq = 0;
  async function loadTools() {
    const seq = ++toolSeq;
    const cmp = await App.call('tree.compare');
    if (seq !== toolSeq) return;
    st.cmp = cmp.off ? null : new Set(cmp.nodes);
    $('trCmpNote').hidden = !st.cmp && !cmp.alone;
    if (cmp.alone) $('trCmpNote').textContent = '只有一套天賦配置，先用「管理配置」新增或複製一套才能比對。';
    if (st.cmp && !$('trSide').hidden) toolsPanel.refresh();
    if (st.cmp) {
      const add = [...st.alloc].filter((id) => !st.cmp.has(id)).length, del = [...st.cmp].filter((id) => !st.alloc.has(id)).length;
      $('trCmpNote').innerHTML = `和「${escapeHtml(cmp.title)}」比對：<span class="tr-diff-add">■ 只有目前有 ${add}</span> <span class="tr-diff-del">■ 只有對方有 ${del}</span>`;
    }
    redraw();
    let p;
    do {
      p = await App.call('tree.power');
      if (seq !== toolSeq) return;
      $('trPowerNote').textContent = p.busy ? '計算每個點的強度中…' + (p.percent ? ' ' + p.percent + '%' : '') : '';
    } while (p.busy);
    st.power = p.off ? null : new Map(p.nodes.map((n) => [n[0], n]));
    st.powerSingle = p.single;
    $('trPowerNote').textContent = p.off ? '' : p.single ? '越亮的點，這項數值加得越多。點排行的一列會移到那個點。' : '紅＝攻擊、藍＝防禦，越亮越強。';
    redraw();
    if (!$('trSide').hidden) powerPanel.refresh();
  }
  async function load(force, keepView) {
    if (!App.state.info) return;
    if (force || !st.data || st.loadedFor !== App.state.info.name + '|' + App.state.rev) {
      await loadData();
      st.loadedFor = App.state.info.name + '|' + App.state.rev;
      await loadState();
      if (!keepView) fit();
    } else {
      await loadState();
    }
  }

  // ---------- view ----------
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(r.width * dpr));
    canvas.height = Math.max(1, Math.floor(r.height * dpr));
    canvas.style.width = r.width + 'px';
    canvas.style.height = r.height + 'px';
    redraw();
  }
  function fit() {
    if (!st.data) return;
    const [x0, y0, x1, y1] = st.data.bounds;
    const w = canvas.width, h = canvas.height;
    view.scale = Math.min(w / (x1 - x0 + 800), h / (y1 - y0 + 800));
    view.x = (x0 + x1) / 2 - w / 2 / view.scale;
    view.y = (y0 + y1) / 2 - h / 2 / view.scale;
    redraw();
  }
  function redraw() { if (!st.dirty) { st.dirty = true; requestAnimationFrame(draw); } }

  const COL = {
    edge: '#3a352c', edgeAlloc: '#c9a85a', edgePath: '#6fae5c', edgeRemove: '#c05040',
    node: '#2a261f', nodeLine: '#5f574a', alloc: '#d8b870', allocLine: '#f0dca0',
    path: '#6fae5c', remove: '#c05040', diffAdd: '#4fd06a', diffDel: '#e05a4a', diffTat: '#5ac8ff', hit: '#40d0e0', keystone: '#8c7442', notable: '#7a6a4a',
    attrs: [, '#d8574a', '#58b368', '#5a86e0'], sets: [, '#ff9d5c', '#5cd0ff'],
    mastery: '#3a3a44', socket: '#3c5068', jewel: '#5a8ad0', conquered: '#b070d0', tattoo: '#40c0b0', radius: 'rgba(216,184,112,.35)',
  };

  const diffOn = () => !st.cmp && st.orig && $('trDiff').checked;
  // zhTW: 提示框加一行說明這個點套用前後哪裡不一樣
  function diffTip(n) {
    if (!diffOn()) return '';
    const out = [];
    const a = st.alloc.has(n.id), o = st.orig.has(n.id);
    if (a && !o) out.push('<span style="color:#4fd06a">套用後新增的點</span>');
    if (!a && o) out.push('<span style="color:#e05a4a">套用前有、現在拿掉的點</span>');
    const t = st.tatDiff.get(n.id);
    if (t) out.push(`<span style="color:#5ac8ff">刺青：${escapeHtml(t.before || '無')} → ${escapeHtml(t.after || '無')}</span>`);
    return out.length ? `<div class="tt-sep"></div>${out.map((x) => `<div class="tt-line small">${x}</div>`).join('')}` : '';
  }

  function draw() {
    st.dirty = false;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0e0d0b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!st.data) return;
    const s = view.scale;
    ctx.setTransform(s, 0, 0, s, -view.x * s, -view.y * s);
    const lw = Math.max(1.2 / s, 6);

    // edges
    for (const e of st.data.edges) {
      const a = st.byId.get(e[0]), b = st.byId.get(e[1]);
      if (!a || !b || !visible(a) || !visible(b)) continue;
      const aA = st.alloc.has(a.id), bA = st.alloc.has(b.id);
      let color = COL.edge, width = lw;
      const inPath = st.path.has(a.id) && (st.path.has(b.id) || bA) || st.path.has(b.id) && aA;
      if (inPath && !st.pathAlloc) { color = COL.edgePath; width = lw * 2.2; }
      else if (st.pathAlloc && st.path.has(a.id) && st.path.has(b.id)) { color = COL.edgeRemove; width = lw * 2.2; }
      else if (aA && bA) { color = COL.edgeAlloc; width = lw * 2.2; if (diffOn() && (!st.orig.has(a.id) || !st.orig.has(b.id))) color = COL.diffAdd; }
      else if (diffOn() && st.orig.has(a.id) && st.orig.has(b.id)) { color = COL.diffDel; width = lw * 1.6; }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      if (e.length > 2) {
        const [, , gx, gy, r] = e;
        let t1 = Math.atan2(a.y - gy, a.x - gx), t2 = Math.atan2(b.y - gy, b.x - gx);
        let d = t2 - t1;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        ctx.arc(gx, gy, r, t1, t1 + d, d < 0);
      } else {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }

    // jewel radius rings
    for (const n of st.data.nodes) {
      if (!n.jr || !visible(n)) continue;
      const hot = st.hover === n;
      ctx.strokeStyle = hot ? 'rgba(240,220,160,.9)' : COL.radius;
      ctx.lineWidth = lw * (hot ? 1.6 : 1);
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.jr[1], 0, Math.PI * 2);
      ctx.stroke();
      if (n.jr[0] > 0) { ctx.beginPath(); ctx.arc(n.x, n.y, n.jr[0], 0, Math.PI * 2); ctx.stroke(); }
    }

    // nodes
    const showNames = s > 0.11;
    for (const n of st.data.nodes) {
      if (!visible(n)) continue;
      const r = RADIUS[n.t] || 26;
      const isAlloc = st.alloc.has(n.id);
      let fill = COL.node, line = COL.nodeLine;
      if (n.t === 'Keystone') line = COL.keystone;
      else if (n.t === 'Notable') line = COL.notable;
      else if (n.t === 'Mastery') { fill = COL.mastery; line = '#55556a'; }
      else if (n.t === 'Socket') { fill = n.jw ? COL.jewel : COL.socket; line = '#7090b0'; }
      if (isAlloc) { fill = n.jw ? COL.jewel : COL.alloc; line = COL.allocLine; }
      if (isAlloc && st.attrs.has(n.id)) fill = COL.attrs[st.attrs.get(n.id)];
      if (isAlloc && st.sets.has(n.id)) line = COL.sets[st.sets.get(n.id)];
      if (diffOn()) { // zhTW: 套用後新增＝綠、套用前有現在拿掉＝紅
        if (isAlloc && !st.orig.has(n.id)) { fill = COL.diffAdd; line = '#c8ffd0'; }
        else if (!isAlloc && st.orig.has(n.id)) { fill = '#5a2620'; line = COL.diffDel; }
      }
      if (st.power && !isAlloc) { // zhTW: 熱圖
        const v = st.power.get(n.id);
        if (v) {
          const o = v[1], d = v[2];
          fill = st.powerSingle ? `rgb(${Math.round(42 + 213 * o)},${Math.round(38 + 110 * o)},31)` : `rgb(${Math.round(35 + 220 * o)},32,${Math.round(35 + 220 * d)})`;
        } else if (n.t !== 'Socket') fill = '#16140f';
      }
      if (st.cmp) { // zhTW: 比對：只有目前有＝綠、只有對方有＝紅
        if (isAlloc && !st.cmp.has(n.id)) { fill = COL.diffAdd; line = '#c8ffd0'; }
        else if (!isAlloc && st.cmp.has(n.id)) { fill = COL.diffDel; line = '#ffd0c8'; }
      }
      if (n.cq) line = COL.conquered;
      if (n.tat) line = COL.tattoo;
      if (st.path.has(n.id)) { fill = st.pathAlloc ? COL.remove : COL.path; line = '#e0f0d0'; }
      ctx.beginPath();
      if (n.t === 'ClassStart' || n.t === 'AscendClassStart') {
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#4a4336';
        ctx.lineWidth = lw * 1.5;
        ctx.stroke();
        continue;
      }
      if (n.t === 'Keystone') { // octagon-ish: square rotated
        ctx.moveTo(n.x, n.y - r); ctx.lineTo(n.x + r, n.y); ctx.lineTo(n.x, n.y + r); ctx.lineTo(n.x - r, n.y); ctx.closePath();
      } else {
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = line;
      ctx.lineWidth = n.t === 'Notable' || n.t === 'Keystone' ? lw * 1.6 : lw;
      ctx.stroke();
      if (diffOn() && st.tatDiff.has(n.id)) { // zhTW: 刺青和套用前不一樣＝外圈藍
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 26, 0, Math.PI * 2);
        ctx.strokeStyle = COL.diffTat;
        ctx.lineWidth = lw * 2.2;
        ctx.stroke();
      }
      if (st.hits.has(n.id)) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 18, 0, Math.PI * 2);
        ctx.strokeStyle = COL.hit;
        ctx.lineWidth = lw * 1.8;
        ctx.stroke();
      }
      if (st.hover === n) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 10, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    }

    // names of notables / keystones when zoomed in
    if (showNames) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = '12px "Microsoft JhengHei UI", sans-serif';
      ctx.textAlign = 'center';
      for (const n of st.data.nodes) {
        if (!visible(n) || !n.n || !(n.t === 'Notable' || n.t === 'Keystone')) continue;
        const sx = (n.x - view.x) * s / dpr, sy = (n.y - view.y) * s / dpr + ((RADIUS[n.t] || 26) * s / dpr) + 13;
        if (sx < -50 || sy < -20 || sx > canvas.width / dpr + 50 || sy > canvas.height / dpr + 20) continue;
        ctx.fillStyle = st.alloc.has(n.id) ? '#f0dca0' : n.t === 'Keystone' ? '#d8c8a0' : '#a89c88';
        ctx.fillText(n.n, sx, sy);
      }
    }
  }

  // ---------- interaction ----------
  let drag = null;
  function toTree(ev) {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return { x: view.x + (ev.clientX - r.left) * dpr / view.scale, y: view.y + (ev.clientY - r.top) * dpr / view.scale };
  }
  canvas.addEventListener('mousedown', (ev) => { drag = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y, moved: false }; });
  window.addEventListener('mouseup', (ev) => {
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    if (!wasDrag && ev.button === 0 && ev.target === canvas) click(ev); // zhTW: 右鍵是換屬性／刺青，不能順便取消配置
  });
  canvas.addEventListener('mousemove', (ev) => {
    const dpr = window.devicePixelRatio || 1;
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) {
        view.x = drag.vx - dx * dpr / view.scale;
        view.y = drag.vy - dy * dpr / view.scale;
        hideTip();
        redraw();
        return;
      }
    }
    const p = toTree(ev);
    const n = st.data && nodeAt(p.x, p.y);
    if (n !== st.hover) {
      st.hover = n;
      st.path = new Set();
      redraw();
      hover(n, ev);
    } else if (n) {
      placeTip(ev);
    }
  });
  canvas.addEventListener('mouseleave', () => { st.hover = null; st.path = new Set(); hideTip(); redraw(); });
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

  let hoverSeq = 0;
  async function hover(n, ev) {
    const seq = ++hoverSeq;
    if (!n) { hideTip(); return; }
    await new Promise((r) => setTimeout(r, 120));
    if (seq !== hoverSeq) return;
    try {
      const [path, tip] = await Promise.all([App.call('tree.path', { id: n.id }), App.call('tree.tooltip', { id: n.id })]);
      if (seq !== hoverSeq) return;
      st.path = new Set(path.nodes);
      st.pathAlloc = path.alloc;
      redraw();
      const box = $('trTip');
      box.innerHTML = tip.lines.map((l) => l.sep ? '<div class="tt-sep"></div>' :
        `<div class="tt-line${l.size >= 18 ? ' tt-title' : ''}">${pobColor(l.text, '#c8c8c8')}</div>`).join('') +
        `<div class="tt-line muted small">${path.alloc ? '點一下取消（連同 ' + path.nodes.length + ' 點）' : path.nodes.length ? '點一下配置（共 ' + path.nodes.length + ' 點）' : '接不到你的天賦樹'}</div>` + diffTip(n);
      box.hidden = false;
      placeTip(ev);
    } catch (e) { /* node gone after a change */ }
  }
  let lastEv = null;
  function placeTip(ev) {
    lastEv = ev || lastEv;
    const box = $('trTip');
    if (box.hidden || !lastEv) return;
    const wrap = canvas.parentElement.getBoundingClientRect();
    let x = lastEv.clientX - wrap.left + 18, y = lastEv.clientY - wrap.top + 18;
    if (x + box.offsetWidth > wrap.width) x = lastEv.clientX - wrap.left - box.offsetWidth - 18;
    if (y + box.offsetHeight > wrap.height) y = Math.max(4, wrap.height - box.offsetHeight - 4);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
  }
  function hideTip() { hoverSeq++; $('trTip').hidden = true; }

  async function changed(label, fn) {
    await App.busy(label, async () => {
      await fn();
      await App.refreshPanel();
      await loadState();
    });
  }

  async function click(ev) {
    const p = toTree(ev);
    const n = nodeAt(p.x, p.y);
    if (!n) return;
    hideTip();
    if (n.t === 'Mastery') { // zhTW: 已配置的專精也能改選
      openMastery(n); return; }
    if (n.t === 'Socket' && st.alloc.has(n.id)) { openJewel(n); return; }
    await changed(st.alloc.has(n.id) ? '取消天賦' : '配置天賦', () => App.call('tree.toggle', { id: n.id }));
    st.path = new Set();
    // cluster jewels can change the tree shape
    if (n.t === 'Socket') await load(true, true);
    if (st.hover) hover(st.hover, ev);
  }

  async function openMastery(n) {
    const r = await App.call('tree.masteryOptions', { id: n.id });
    $('mdTitle').textContent = r.name || '專精';
    $('mdList').innerHTML = r.options.length
      ? r.options.map((o) => `<button class="md-opt" data-e="${o.effect}">${o.lines.map((l) => pobColor(l, '#c8c8c8')).join('<br>')}</button>`).join('')
      : '<div class="muted">這個版本的專精沒有可選的效果。</div>';
    $('mdList').dataset.node = n.id;
    $('mdUnalloc').hidden = !st.alloc.has(n.id);
    $('masteryDialog').showModal();
  }
  $('mdList').addEventListener('click', (e) => {
    const b = e.target.closest('.md-opt');
    if (!b) return;
    $('masteryDialog').close();
    changed('選擇專精', () => App.call('tree.setMastery', { id: +$('mdList').dataset.node, effect: +b.dataset.e }));
  });
  $('mdUnalloc').addEventListener('click', () => { $('masteryDialog').close(); changed('取消天賦', () => App.call('tree.toggle', { id: +$('mdList').dataset.node })); });
  $('mdClose').addEventListener('click', () => $('masteryDialog').close());

  // ---------- jewel sockets ----------
  async function openJewel(n) {
    const r = await App.call('tree.socket', { id: n.id });
    $('jdTitle').textContent = '珠寶插槽' + (n.jw ? '：' + n.jw : '');
    const RAR = { NORMAL: '#c8c8c8', MAGIC: '#8888ff', RARE: '#ffff77', UNIQUE: '#af6025', RELIC: '#60c060' };
    $('jdList').innerHTML = `<button class="md-opt${r.current ? '' : ' on'}" data-item="0">（空）</button>` +
      r.jewels.map((j) => `<button class="md-opt${j.id === r.current ? ' on' : ''}" data-item="${j.id}"><span style="color:${RAR[j.rarity] || '#e6dfd0'}">${escapeHtml(j.name)}</span> <span class="muted small">${escapeHtml(j.base || '')}</span></button>`).join('') +
      (r.jewels.length ? '' : '<div class="muted small">這個 Build 沒有可以放的珠寶。先到裝備頁貼上珠寶。</div>');
    $('jdList').dataset.node = n.id;
    $('jewelDialog').showModal();
  }
  $('jdList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-item]');
    if (!b) return;
    $('jewelDialog').close();
    await changed('放珠寶', () => App.call('tree.setJewel', { id: +$('jdList').dataset.node, item: +b.dataset.item }));
    await load(true, true);
  });
  $('jdUnalloc').addEventListener('click', async () => {
    $('jewelDialog').close();
    await changed('取消天賦', () => App.call('tree.toggle', { id: +$('jdList').dataset.node }));
    await load(true, true);
  });
  $('jdClose').addEventListener('click', () => $('jewelDialog').close());

  // ---------- tattoos (right click) ----------
  let tattoo = null;
  canvas.addEventListener('contextmenu', async (ev) => {
    ev.preventDefault();
    const p = toTree(ev);
    const n = nodeAt(p.x, p.y);
    if (n && n.attr && st.alloc.has(n.id)) { // zhTW: 2 代
      await changed('換屬性', () => App.call('tree.setAttribute', { id: n.id, attribute: st.state.attribute }));
      return;
    }
    if (!n || !n.tok) return;
    hideTip();
    tattoo = await App.call('tree.tattooOptions', { id: n.id });
    tattoo.node = n.id;
    $('tdTitle').textContent = '刺青：' + tattoo.name + (tattoo.current ? '（目前：' + tattoo.current + '）' : '');
    $('tdRemove').hidden = !tattoo.current;
    $('tdCount').textContent = `已用 ${tattoo.count} 個刺青（上限 50）`;
    $('tdFilter').value = '';
    renderTattoos();
    $('tattooDialog').showModal();
  });
  function renderTattoos() {
    const q = $('tdFilter').value.trim().toLowerCase();
    const list = tattoo.options.filter((o) => !q || (o.name + ' ' + o.id + ' ' + o.lines.join(' ')).toLowerCase().includes(q));
    $('tdList').innerHTML = list.map((o) => `<button class="md-opt" data-tat="${escapeHtml(o.id)}"><b>${escapeHtml(o.name)}</b><br>${o.lines.map((l) => pobColor(l, '#8888ff')).join('<br>')}</button>`).join('') ||
      '<div class="muted small">沒有符合的刺青。</div>';
  }
  $('tdFilter').addEventListener('input', renderTattoos);
  $('tdList').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tat]');
    if (!b) return;
    $('tattooDialog').close();
    await changed('刺青', () => App.call('tree.setTattoo', { id: tattoo.node, tattoo: b.dataset.tat }));
    await load(true, true);
  });
  $('tdRemove').addEventListener('click', async () => {
    $('tattooDialog').close();
    await changed('移除刺青', () => App.call('tree.removeTattoo', { id: tattoo.node }));
    await load(true, true);
  });
  $('tdClose').addEventListener('click', () => $('tattooDialog').close());

  // ---------- zhTW: 配置管理、匯入匯出、天賦工具 ----------
  const edited = () => Bridge.buildEdited();
  const toolsPanel = new Bridge.Panel($('trToolsPanel'), 'treeTools', { after: edited });
  const powerPanel = new Bridge.Panel($('trPowerPanel'), 'treePower', {
    after: (x) => { if (x.action !== 'row' && x.action !== 'sort') loadTools(); },
    row: (c, index) => {
      const n = st.byId.get(c.ids && c.ids[index - 1]);
      if (!n) return;
      view.scale = Math.max(view.scale, 0.12);
      view.x = n.x - canvas.width / 2 / view.scale;
      view.y = n.y - canvas.height / 2 / view.scale;
      st.hover = n;
      redraw();
    },
  });
  $('trTools').addEventListener('click', () => {
    const side = $('trSide');
    side.hidden = !side.hidden;
    if (!side.hidden) { toolsPanel.refresh(); powerPanel.refresh(); loadTools(); }
  });
  $('trSideClose').addEventListener('click', () => { $('trSide').hidden = true; });
  $('trSpecs').addEventListener('click', () => Bridge.open('specs'));
  $('trImport').addEventListener('click', () => Bridge.open('treeImport'));
  $('trExport').addEventListener('click', () => Bridge.open('treeExport'));
  document.addEventListener('buildedited', () => { if (page.hidden) st.loadedFor = null; else load(true, true); });

  // ---------- bar ----------
  $('trClass').addEventListener('change', async (e) => {
    const classId = +e.target.value;
    try {
      await changed('換職業', () => App.call('tree.setClass', { classId, ascendId: 0 }));
    } catch (err) {
      if (confirm('換成這個職業會清空天賦樹，要繼續嗎？（可以按復原）')) await changed('換職業', () => App.call('tree.setClass', { classId, ascendId: 0, force: true }));
      else loadState();
    }
  });
  $('trAscend').addEventListener('change', (e) => changed('換昇華', () => App.call('tree.setClass', { classId: st.state.classId, ascendId: +e.target.value })));
  $('trSpec').addEventListener('change', async (e) => { await changed('切換天賦配置', () => App.call('tree.setSpec', { id: +e.target.value })); await load(true); });
  $('trUndo').addEventListener('click', () => changed('復原', () => App.call('tree.undo')));
  $('trRedo').addEventListener('click', () => changed('重做', () => App.call('tree.redo')));
  $('trFit').addEventListener('click', fit);
  $('trReset').addEventListener('click', () => {
    if (confirm('清空所有天賦？（可以按復原）')) changed('重設天賦', () => App.call('tree.reset'));
  });
  let searchTimer = null;
  $('trSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      const q = $('trSearch').value.trim();
      if (!q) { st.hits = new Set(); $('trHits').textContent = ''; redraw(); return; }
      $('trHits').textContent = '搜尋中…';
      const ids = await App.call('tree.search', { query: q });
      st.hits = new Set(ids);
      $('trHits').textContent = ids.length + ' 個';
      redraw();
    }, 350);
  });
  document.addEventListener('keydown', (e) => {
    if (page.hidden || !e.ctrlKey || e.target.closest('input, textarea, select')) return;
    if (e.key === 'z') { e.preventDefault(); $('trUndo').click(); }
    if (e.key === 'y') { e.preventDefault(); $('trRedo').click(); }
  });

  window.__tree = { st, view }; // used by test/snapshot.js
  new ResizeObserver(resize).observe(canvas.parentElement);
  document.addEventListener('tabshown', (e) => { if (e.detail === 'tree') { resize(); load(); } });
  App.onBuildChanged.push(() => { st.data = null; st.power = null; st.cmp = null; st.hits = new Set(); if (!page.hidden) load(true); });
  // zhTW: 套用前後差異開關（記住選擇，預設開）
  $('trDiff').checked = localStorage.getItem('trDiff') !== '0';
  $('trDiff').addEventListener('change', () => { localStorage.setItem('trDiff', $('trDiff').checked ? '1' : '0'); redraw(); });
})();
