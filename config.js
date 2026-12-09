// POB 台服版 新介面：設定頁、計算頁（兩頁都依 POB 自己的資料產生）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);

  // ---------------- 設定頁 ----------------
  const cfgPage = $('tab-config');
  cfgPage.innerHTML = `
    <div class="page-head"><h2>設定</h2><input id="cfgFilter" type="search" placeholder="搜尋設定…">
      <label class="muted small"><input type="checkbox" id="cfgChangedOnly"> 只看改過的</label>
      <span class="muted small">只列出這個 Build 用得到的選項；改了左側數值會馬上更新。</span></div>
    <div id="cfgSections" class="masonry"></div>`;
  let options = [];

  function isChanged(o) {
    const v = o.value === undefined || o.value === null ? (o.type === 'check' ? false : o.type === 'list' ? o.default : '') : o.value;
    const d = o.default === undefined || o.default === null ? (o.type === 'check' ? false : '') : o.default;
    return String(v) !== String(d) && !(o.type !== 'list' && (v === '' || v === 0) && (d === '' || d === 0));
  }

  function controlHtml(o) {
    const v = o.value;
    if (o.type === 'check') return `<input type="checkbox" data-var="${o.var}"${v ? ' checked' : ''}>`;
    if (o.type === 'list') {
      return `<select data-var="${o.var}">${o.list.map((l, i) => `<option value="${i}"${String(l.val) === String(v === undefined || v === null ? o.default : v) ? ' selected' : ''}>${escapeHtml(stripColor(l.label).replace(/\s{2,}.*/, ''))}</option>`).join('')}</select>`;
    }
    if (o.type === 'text') return `<textarea data-var="${o.var}" rows="6">${escapeHtml(v || '')}</textarea>`;
    const ph = o.placeholder !== undefined && o.placeholder !== null ? ` placeholder="${escapeHtml(String(o.placeholder))}"` : '';
    return `<input type="number" data-var="${o.var}" value="${v === undefined || v === null ? '' : escapeHtml(String(v))}"${ph}${o.type === 'float' ? ' step="any"' : ''}>`;
  }

  function renderConfig() {
    const q = $('cfgFilter').value.trim().toLowerCase();
    const onlyChanged = $('cfgChangedOnly').checked;
    $('cfgSections').innerHTML = options.map((s) => {
      const opts = s.options.filter((o) => (!q || stripColor(o.label || '').toLowerCase().includes(q) || (o.tooltip || '').toLowerCase().includes(q) || s.title.includes(q)) && (!onlyChanged || isChanged(o)));
      if (!opts.length) return '';
      return `<div class="card-box"><div class="box-head">${escapeHtml(s.title)}</div>` + opts.map((o) =>
        `<div class="cfg-row${isChanged(o) ? ' changed' : ''}${o.type === 'text' ? ' text' : ''}" title="${escapeHtml(stripColor(o.tooltip || ''))}">` +
        `<label class="cfg-label">${pobColor(o.label || o.var, '#e6dfd0')}</label><div class="cfg-ctl">${controlHtml(o)}</div></div>`).join('') + '</div>';
    }).join('') || '<div class="empty">沒有符合的設定。</div>';
  }

  async function loadConfig() {
    if (!App.state.info) return;
    options = await App.call('config.options');
    renderConfig();
  }

  async function setOption(el) {
    const v = el.dataset.var;
    const o = options.flatMap((s) => s.options).find((x) => x.var === v);
    let value;
    if (o.type === 'check') value = el.checked;
    else if (o.type === 'list') value = o.list[+el.value].val;
    else if (o.type === 'text') value = el.value;
    else value = el.value === '' ? '' : Number(el.value);
    await App.busy('套用設定', async () => {
      await App.call('config.set', { var: v, value });
      await App.refreshPanel();
      await loadConfig();
    });
  }

  $('cfgSections').addEventListener('change', (e) => { if (e.target.dataset.var) setOption(e.target); });
  $('cfgFilter').addEventListener('input', renderConfig);
  $('cfgChangedOnly').addEventListener('change', renderConfig);

  // ---------------- 計算頁 ----------------
  const calcPage = $('tab-calcs');
  calcPage.innerHTML = `
    <div class="page-head"><h2>計算</h2><input id="calcFilter" type="search" placeholder="搜尋項目…">
      <span class="muted small">和舊版計算頁相同的數字（唯讀）。點標題可收合。</span></div>
    <div id="calcSections" class="masonry wide"></div>`;
  let calcs = [];
  const folded = {};

  function renderCalcs() {
    const q = $('calcFilter').value.trim().toLowerCase();
    $('calcSections').innerHTML = calcs.map((s, si) => {
      const subs = s.subs.map((sub, i) => {
        const key = si + '/' + i + '/' + sub.label;
        const rows = sub.rows.filter((r) => !q || stripColor(r.label).toLowerCase().includes(q) || stripColor(sub.label).toLowerCase().includes(q));
        if (!rows.length) return '';
        const isFolded = q ? false : (folded[key] !== undefined ? folded[key] : sub.collapsed);
        const multi = rows.some((r) => r.cells.length > 1);
        return `<div class="calc-sub${isFolded ? ' folded' : ''}" data-key="${escapeHtml(key)}">` +
          `<div class="calc-head"><span class="caret"></span><b>${pobColor(sub.label, '#d8b870')}</b><span class="calc-extra">${pobColor(sub.extra || '')}</span></div>` +
          `<table class="calc-table${multi ? ' multi' : ''}">${rows.map((r) => `<tr><th>${pobColor(r.label, r.color ? undefined : '#c8c0b0')}</th>${r.cells.map((c) => `<td>${pobColor(c)}</td>`).join('')}</tr>`).join('')}</table></div>`;
      }).join('');
      if (!subs) return '';
      return `<div class="card-box${s.width > 1 ? ' span' : ''}">${subs}</div>`;
    }).join('') || '<div class="empty">沒有符合的項目。</div>';
  }

  async function loadCalcs() {
    if (!App.state.info) return;
    calcs = await App.call('calcs.sections');
    renderCalcs();
  }

  $('calcSections').addEventListener('click', (e) => {
    const head = e.target.closest('.calc-head');
    if (!head) return;
    const el = head.parentElement;
    folded[el.dataset.key] = !el.classList.contains('folded');
    el.classList.toggle('folded');
  });
  $('calcFilter').addEventListener('input', renderCalcs);

  document.addEventListener('tabshown', (e) => {
    if (e.detail === 'config') loadConfig();
    if (e.detail === 'calcs') loadCalcs();
  });
  App.onBuildChanged.push(() => {
    if (!cfgPage.hidden) loadConfig();
    if (!calcPage.hidden) loadCalcs();
  });
})();
