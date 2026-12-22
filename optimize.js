// POB 台服版 新介面：裝備頁「稀有裝備傷害最佳化」（和舊介面同一套搜尋）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);

  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="optDialog">
      <h3>稀有裝備傷害最佳化</h3>
      <p class="muted small">依底材、物品等級和遊戲的詞綴規則，找出 DPS 最高的詞綴組合。結果加入裝備清單（未裝備），不會換掉身上的裝備。</p>
      <div class="opt-form">
        <label class="muted">裝備</label><select id="optSlot"></select>
        <label class="muted">技能</label><select id="optSkill"></select>
        <span></span><label class="small"><input type="checkbox" id="optKeepRes" checked> 保留抗性（火、冰、電、混沌抗性總量不低於目前）</label>
      </div>
      <div id="optResult" class="opt-result small"></div>
      <div class="dialog-actions">
        <button id="optClose">關閉</button>
        <button id="optGo" class="primary">開始最佳化</button>
      </div>
    </dialog>`);
  const btn = document.createElement('button');
  btn.id = 'btnOptimize';
  btn.textContent = '稀有裝備傷害最佳化';
  btn.title = '找出主要技能 DPS 最高的詞綴組合（結果加入清單，不換裝備）';
  $('btnRedo').after(btn);

  const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');

  btn.addEventListener('click', async () => {
    const o = await App.call('optimize.options');
    $('optSlot').innerHTML = (o.slots.length ? '<option value="">全部稀有裝備</option>' : '') +
      o.slots.map((s) => `<option value="${escapeHtml(s.slot)}">${escapeHtml(s.label)}：${escapeHtml(s.item)}</option>`).join('');
    $('optSkill').innerHTML = o.skills.map((s) => `<option value="${s.group}"${s.main ? ' selected' : ''}>${escapeHtml(s.label)}${s.main ? '（主要技能）' : ''}</option>`).join('');
    $('optGo').disabled = !o.slots.length;
    $('optResult').innerHTML = o.slots.length ? '' : '<div class="muted">身上沒有可以最佳化的稀有裝備（藥劑、珠寶不算）。</div>';
    $('optDialog').showModal();
  });
  $('optClose').addEventListener('click', () => $('optDialog').close());
  $('optGo').addEventListener('click', async () => {
    $('optGo').disabled = true;
    $('optResult').innerHTML = '<div class="muted">計算中…（每件裝備約需數秒）</div>';
    try {
      const r = await App.busy('最佳化', () => App.call('optimize.run', {
        slot: $('optSlot').value, group: +$('optSkill').value, keepRes: $('optKeepRes').checked,
      }));
      $('optResult').innerHTML = r.results.map((x) => {
        if (x.skip) return `<div class="muted">${escapeHtml(x.label)}：${escapeHtml(x.skip)}</div>`;
        const diff = (x.after || 0) - (x.before || 0);
        const pct = x.before > 0 ? diff / x.before * 100 : 0;
        const note = !x.added ? `（${diff > 0.5 ? '提升不到 0.1%' : '沒有更好的組合'}，未加入）` : x.wasLocked ? '（原物品已汙染，需同底材重做）' : '';
        return `<div>${escapeHtml(x.label)}：DPS ${fmt(x.before)} → ${fmt(x.after)} <span style="color:${diff > 0.5 ? 'var(--good, #70ff70)' : 'var(--muted)'}">${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%</span> <span class="muted">${note}</span></div>`;
      }).join('') + (r.added ? `<div style="margin-top:6px">已把 ${r.added} 件加入裝備清單（未裝備）。點清單裡的物品可以看到裝上後的變化。</div>` : '');
      if (r.added) document.dispatchEvent(new CustomEvent('tabshown', { detail: 'items' }));
    } catch (e) {
      $('optResult').innerHTML = `<div class="warn">${escapeHtml(e.message)}</div>`;
    }
    $('optGo').disabled = false;
  });
})();
