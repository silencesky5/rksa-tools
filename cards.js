if (window.RKSA_GAME !== 2) {
// zhTW: 命運卡查詢（站長 12-08）：每張卡要幾張、換什麼、在哪些地圖掉。資料在 cards-data.js（ui/tools/cardsData.js 產生），第一次打開才載入。
(function () {
  const $ = (id) => document.getElementById(id);
  const page = $('tab-cards');
  if (!page) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CLS = { unique: ink('#af6025'), currency: ink('#aa9e82'), gem: ink('#1ba29b'), rare: ink('#ffff77'), magic: ink('#8888ff'), white: ink('#c8c8c8'), normal: ink('#c8c8c8'), divination: ink('#7ac3e6') };
  const KINDS = [
    { id: '', label: '全部' }, { id: 'unique', label: '傳奇' }, { id: 'currency', label: '通貨' },
    { id: 'gem', label: '寶石' }, { id: 'divination', label: '命運卡' }, { id: 'other', label: '其他' },
  ];
  const MAIN = new Set(['unique', 'currency', 'gem', 'divination']);

  page.innerHTML = `
    <div class="items-toolbar cd-toolbar">
      <input id="cdSearch" type="search" placeholder="搜尋卡名、地圖或獎勵（中文或英文）" style="width:320px">
      <span id="cdKinds" class="cd-kinds">${KINDS.map((k) => `<button data-k="${k.id}"${k.id === '' ? ' class="on"' : ''}>${k.label}</button>`).join('')}</span>
      <label class="small"><input type="checkbox" id="cdOff"> 顯示已停掉的卡</label>
      <select id="cdSort"><option value="name">依卡名</option><option value="stack">依張數（少→多）</option><option value="level">依掉落等級</option></select>
      <span id="cdCount" class="muted small"></span>
    </div>
    <div class="muted small cd-note">點地圖名稱可以列出同一張地圖會掉的所有卡。資料來源 poewiki。</div>
    <div id="cdList" class="cd-list"></div>`;

  const st = { cards: null, kind: '' };

  function load() {
    if (st.cards || st.loading) return;
    st.loading = true;
    const s = document.createElement('script');
    s.src = 'cards-data.js';
    s.onload = () => { st.cards = window.POB_CARDS || []; render(); };
    s.onerror = () => { $('cdList').innerHTML = '<div class="muted">命運卡資料載入失敗。</div>'; };
    document.head.appendChild(s);
  }

  const hay = (c) => c._h || (c._h = [c.n, c.en, ...c.r, ...c.ren, ...c.a.map((a) => a.zh + ' ' + a.en)].join('\n').toLowerCase());

  function render() {
    if (!st.cards) return;
    const q = $('cdSearch').value.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    const off = $('cdOff').checked;
    let list = st.cards.filter((c) => (off || c.e) &&
      (!st.kind || (st.kind === 'other' ? !MAIN.has(c.c) : c.c === st.kind)) &&
      terms.every((t) => hay(c).includes(t)));
    const sort = $('cdSort').value;
    if (sort === 'stack') list = list.slice().sort((a, b) => a.s - b.s || a.n.localeCompare(b.n, 'zh-Hant'));
    else if (sort === 'level') list = list.slice().sort((a, b) => (b.l || 0) - (a.l || 0) || a.n.localeCompare(b.n, 'zh-Hant'));
    else list = list.slice().sort((a, b) => a.n.localeCompare(b.n, 'zh-Hant'));
    $('cdCount').textContent = `${list.length} 張`;
    const hit = (s) => terms.length && terms.some((t) => String(s).toLowerCase().includes(t));
    $('cdList').innerHTML = list.slice(0, 300).map((c) => {
      const color = CLS[c.c] || 'var(--text)';
      const reward = c.r.length ? c.r.map((l, i) => `<div${i === 0 ? ` style="color:${color};font-weight:bold"` : ' class="small"'} title="${esc(c.ren[i])}">${esc(l)}</div>`).join('') : '<div class="muted small">（見說明）</div>';
      const areas = c.a.map((a) => `<button class="cd-area${a.zh ? '' : ' en'}${hit(a.zh + ' ' + a.en) ? ' hit' : ''}" data-q="${esc(a.zh || a.en)}" title="${esc(a.en)}">${esc(a.zh || a.en)}</button>`).join('');
      const lv = c.l ? `掉落等級 ${c.l}${c.lm ? '～' + c.lm : '+'}` : '';
      return `<div class="cd-card${c.e ? '' : ' off'}">
        <div class="cd-head"><span class="cd-name">${esc(c.n)}</span><span class="cd-stack">${c.s} 張</span></div>
        <div class="muted small">${esc(c.en)}${c.e ? '' : '　（已停掉，不會再掉）'}</div>
        <div class="cd-reward">${reward}</div>
        ${areas ? `<div class="cd-areas">${areas}</div>` : '<div class="muted small">沒有指定地圖</div>'}
        ${lv ? `<div class="muted small">${lv}</div>` : ''}
        ${c.t ? `<details class="small"><summary>說明</summary>${esc(c.t)}</details>` : ''}
      </div>`;
    }).join('') + (list.length > 300 ? `<div class="muted small">只顯示前 300 張，請再輸入搜尋字縮小範圍。</div>` : '') || '<div class="muted">找不到。</div>';
  }

  $('cdSearch').addEventListener('input', render);
  $('cdOff').addEventListener('change', render);
  $('cdSort').addEventListener('change', render);
  $('cdKinds').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    st.kind = b.dataset.k;
    $('cdKinds').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    render();
  });
  $('cdList').addEventListener('click', (e) => {
    const b = e.target.closest('.cd-area'); if (!b) return;
    $('cdSearch').value = b.dataset.q; render(); window.scrollTo(0, 0);
  });
  document.addEventListener('tabshown', (e) => {
    if (e.detail === 'cards') { load(); if (decodeURIComponent(location.hash) !== '#命運卡') history.replaceState(null, '', '#命運卡'); }
  });
})();

}
