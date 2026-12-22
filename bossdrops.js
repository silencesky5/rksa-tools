if (window.RKSA_GAME !== 2) {
// POB 台服版 新介面：頭目掉落（資料和舊介面的頭目掉落視窗相同，不需要開 Build）
// zhTW 2026-12-08（站長）：清單式，一件一行＝圖示｜中文名＋基底（同色）／英文｜機率框｜類型外框標籤；依共同掉落／各難度限定分組，最多兩欄；滑鼠移上去顯示物品資訊；進場門票加圖示
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  // 類型標籤的外框與字色（深色底）
  const TYPE_BG = {
    傳奇: ink('#e08a3c'), 珠寶: ink('#e08a3c'), 藥劑: ink('#e08a3c'), 地圖: ink('#d8a040'),
    通貨: ink('#e6c65a'), 碎片: ink('#c8bfa0'), 任務: ink('#6ee66e'), 技能: ink('#3fd0c8'), 卡片: ink('#8fd0f0'),
    野獸: ink('#b0b0b0'), 屍體: ink('#b0b0b0'), 普通: ink('#c8c8c8'), 一般: ink('#c8c8c8'),
  };
  // 中文名稱的字色（和遊戲內稀有度顏色一致）
  const NAME_COLOR = {
    傳奇: ink('#e08a3c'), 珠寶: ink('#e08a3c'), 藥劑: ink('#e08a3c'), 地圖: ink('#e08a3c'),
    通貨: ink('#d6cba8'), 碎片: ink('#d6cba8'), 任務: ink('#4ae63a'), 技能: ink('#1ba29b'), 卡片: ink('#7ac3e6'),
  };
  const SHEET = 'bossdrops.png';

  const page = $('tab-bossdrops');
  page.innerHTML = `
    <div class="items-toolbar">
      <input id="bdSearch" type="search" placeholder="搜尋頭目或物品（中文或英文）" style="width:280px">
      <span id="bdHint" class="muted small">搜尋物品名稱會列出會掉它的頭目。滑鼠移到物品上可看物品資訊。</span>
    </div>
    <div class="bd-layout">
      <div id="bdBosses" class="bd-bosses"></div>
      <div id="bdDetail" class="card-box"></div>
    </div>`;
  const tip = document.createElement('div');
  tip.id = 'bdTip';
  tip.className = 'tooltip bd-tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  const st = { data: null, sel: 0, tier: null, tips: new Map(), hover: null };

  function icon(d, cls) {
    cls = cls || 'bd-icon';
    if (d.art) return `<img class="${cls}" loading="lazy" src="${st.data.cdn}${encodeURI(d.art)}.png" alt="">`;
    if (d.cell != null) {
      const cols = st.data.sheetCols, c = d.cell % cols, r = Math.floor(d.cell / cols);
      return `<span class="${cls} bd-sheet" style="background-image:url('${SHEET}');background-size:${cols * 100}% ${st.data.sheetRows * 100}%;background-position:${c * 100 / (cols - 1)}% ${r * 100 / (st.data.sheetRows - 1)}%"></span>`;
    }
    return `<span class="${cls}"></span>`;
  }
  const tierName = (t) => (typeof t === 'string' ? t : t.name);
  const onlyText = (o) => (Array.isArray(o) ? o.join('、') : o || '');

  // 只有編號（01、02…）的種類不顯示
  const realVariants = (d) => (d.variants && d.variants.some((v) => !/^\d+$/.test(v)) ? d.variants : null);

  function match(text, q) { return text && text.toLowerCase().includes(q); }

  function renderBosses() {
    const q = $('bdSearch').value.trim().toLowerCase();
    const list = st.data.bosses.map((b, i) => ({ b, i })).filter(({ b }) => !q || match(b.name, q) || match(b.en, q) ||
      b.drops.some((d) => match(d.name, q) || match(d.en, q)));
    $('bdBosses').innerHTML = list.map(({ b, i }) => {
      const hits = q && !(match(b.name, q) || match(b.en, q)) ? b.drops.filter((d) => match(d.name, q) || match(d.en, q)).map((d) => d.name) : [];
      return `<button class="bd-boss${i === st.sel ? ' selected' : ''}" data-i="${i}"><b>${escapeHtml(b.name)}</b> <span class="muted small">${escapeHtml(b.en || '')}</span>${hits.length ? `<div class="small" style="color:var(--gold)">${escapeHtml([...new Set(hits)].join('、'))}</div>` : ''}</button>`;
    }).join('') || '<div class="muted small">找不到。</div>';
    if (!list.length) { $('bdDetail').innerHTML = ''; return; }
    if (!list.find((x) => x.i === st.sel)) { st.sel = list[0].i; st.tier = null; renderBosses(); return; }
    renderDetail();
  }

  function row(d, idx, q) {
    const color = NAME_COLOR[d.type] || ink('#e6dfd0');
    const tag = TYPE_BG[d.type] || ink('#b0b0b0');
    const baseZh = d.base && d.base !== d.name ? `<span class="bd-base">${escapeHtml(d.base)}</span>` : '';
    const en = [d.en, d.baseEn].filter(Boolean).join('・');
    const vars = realVariants(d);
    const extra = [d.note, vars ? vars.join('、') : ''].filter(Boolean).join('；');
    return `
      <div class="bd-drop${q && (match(d.name, q) || match(d.en, q)) ? ' hit' : ''}" data-d="${idx}">
        ${icon(d)}
        <div class="bd-info">
          <div class="bd-nm" style="color:${color}">${escapeHtml(d.name)}${baseZh}</div>
          <div class="bd-en">${escapeHtml(en)}</div>
          ${extra ? `<div class="bd-note">${escapeHtml(extra)}</div>` : ''}
        </div>
        <span class="bd-rate${d.rate ? '' : ' none'}">${escapeHtml(d.rate || '')}</span>
        <span class="bd-type" style="color:${tag};border-color:${tag}">${escapeHtml(d.type || '其他')}</span>
      </div>`;
  }

  // 分組：各難度限定在上方左右並排，共同掉落（沒有 only）放最下方整列
  function groups(drops, multi) {
    const map = new Map();
    for (const x of drops) {
      const key = multi ? onlyText(x.d.only) : '';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(x);
    }
    const keys = [...map.keys()].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : 0));
    return keys.map((k) => ({ title: !multi ? '掉落物' : k === '' ? '共同掉落' : `${k}限定`, common: k === '', list: map.get(k) }));
  }

  function renderDetail() {
    hideTip();
    const b = st.data.bosses[st.sel];
    if (!b) { $('bdDetail').innerHTML = ''; return; }
    const q = $('bdSearch').value.trim().toLowerCase();
    const tiers = b.tiers || [];
    const tierBtns = tiers.length > 1 ? `<div class="bd-tiers"><button data-tier=""${st.tier == null ? ' class="on"' : ''}>全部</button>${tiers.map((t) => `<button data-tier="${escapeHtml(tierName(t))}"${st.tier === tierName(t) ? ' class="on"' : ''}>${escapeHtml(typeof t === 'string' ? t : t.title || t.name)}</button>`).join('')}</div>` : '';
    const inTier = (x) => !st.tier || !x.only || (Array.isArray(x.only) ? x.only.includes(st.tier) : x.only === st.tier);
    const entries = (b.entry || []).map((e, i) => ({ e, i })).filter(({ e }) => inTier(e));
    const entryHtml = entries.length ? `<div class="bd-entry"><span class="bd-entry-label">進場</span>${entries.map(({ e, i }) => `
      <span class="bd-ticket" data-e="${i}">${icon(e, 'bd-ticket-icon')}<span>${escapeHtml(e.name)}</span><span class="bd-count">×${e.count}</span>${tiers.length > 1 && e.only && !st.tier ? `<span class="bd-tier">${escapeHtml(onlyText(e.only))}</span>` : ''}${e.note ? `<span class="muted small">${escapeHtml(e.note)}</span>` : ''}</span>`).join('')}</div>` : '';
    const drops = b.drops.map((d, i) => ({ d, i })).filter(({ d }) => inTier(d));
    $('bdDetail').innerHTML = `
      <div class="bd-head"><span class="bd-title">${escapeHtml(b.name)}</span> <span class="muted">${escapeHtml(b.en || '')}</span></div>
      ${b.note ? `<div class="muted small">${escapeHtml(b.note)}</div>` : ''}
      ${entryHtml}
      ${tierBtns}
      <div class="bd-groups">${groups(drops, tiers.length > 1).map((g) => `
        <div class="bd-group${g.common ? ' wide' : ''}${g.common && g.list.length > 3 ? ' cols' : ''}">
          <div class="bd-gtitle${g.common ? ' common' : ''}">${escapeHtml(g.title)}</div>
          ${g.list.map(({ d, i }) => row(d, i, q)).join('')}
        </div>`).join('')}</div>`;
  }

  // ---------- 滑鼠提示 ----------
  function hideTip() { tip.hidden = true; st.hover = null; }
  function placeTip(ev) {
    const pad = 16, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + w > window.innerWidth - 4) x = Math.max(4, ev.clientX - pad - w);
    if (y + h > window.innerHeight - 4) y = Math.max(4, window.innerHeight - 4 - h);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }
  async function tipLines(en) {
    if (!en) return { lines: [] };
    if (!st.tips.has(en)) st.tips.set(en, App.call('bossdrops.tooltip', { en }).catch(() => ({ lines: [] })));
    return st.tips.get(en);
  }
  async function showTip(obj, isEntry, ev) {
    st.hover = obj;
    const r = await tipLines(obj.en);
    if (st.hover !== obj) return;
    let html = '';
    if (!r.unique) {
      const color = isEntry ? ink('#d6cba8') : NAME_COLOR[obj.type] || ink('#e6dfd0');
      html += `<div class="tt-line tt-title" style="color:${color}">${escapeHtml(obj.name)}</div>`;
      if (obj.en) html += `<div class="tt-line muted">${escapeHtml(obj.en)}</div>`;
      if (r.lines.length) html += '<div class="tt-sep"></div>' + tooltipHtml(r.lines);
      else if (!isEntry) html += `<div class="tt-sep"></div><div class="tt-line muted">${escapeHtml(obj.type || '')}</div>`;
    } else {
      html += tooltipHtml(r.lines);
    }
    const vars = realVariants(obj);
    const extra = [obj.note, vars ? '種類：' + vars.join('、') : ''].filter(Boolean);
    if (extra.length) html += '<div class="tt-sep"></div>' + extra.map((t) => `<div class="tt-line" style="color:${ink('#d8b870')}">${escapeHtml(t)}</div>`).join('');
    tip.innerHTML = html;
    tip.hidden = false;
    placeTip(ev);
  }
  $('bdDetail').addEventListener('mouseover', (e) => {
    const el = e.target.closest('[data-d], [data-e]');
    if (!el) return;
    const b = st.data.bosses[st.sel];
    const obj = el.dataset.d != null ? b.drops[+el.dataset.d] : b.entry[+el.dataset.e];
    if (obj && st.hover !== obj) showTip(obj, el.dataset.e != null, e);
  });
  $('bdDetail').addEventListener('mousemove', (e) => { if (!tip.hidden) placeTip(e); });
  $('bdDetail').addEventListener('mouseout', (e) => {
    const el = e.target.closest('[data-d], [data-e]');
    if (el && !el.contains(e.relatedTarget)) hideTip();
  });

  $('bdBosses').addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    st.sel = +b.dataset.i;
    st.tier = null;
    renderBosses();
  });
  $('bdDetail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tier]');
    if (!b) return;
    st.tier = b.dataset.tier || null;
    renderDetail();
  });
  $('bdSearch').addEventListener('input', renderBosses);
  $('bdDetail').addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

  document.addEventListener('tabshown', async (e) => {
    if (e.detail !== 'bossdrops') { hideTip(); return; }
    if (!st.data) st.data = await App.call('bossdrops.data');
    renderBosses();
  });
})();

}
