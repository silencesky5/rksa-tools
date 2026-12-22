if (window.RKSA_GAME !== 2) {
// POB 台服版 新介面：台服角色匯入
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);

  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="twDialog" class="wide">
      <h3>匯入台服角色</h3>
      <div class="tw-row">
        <div class="tw-acc"><input id="twAccount" placeholder="台服帳號名稱（例如 名字#1234），或 Build 網址" size="32" autocomplete="off"><button id="twAccBtn" class="tw-acc-btn" title="之前讀過的帳號" tabindex="-1">▾</button><div id="twAccList" class="tw-acc-list" hidden></div></div><!-- zhTW: 帳號歷史 -->
        <button id="twLoad" class="primary">讀取角色</button>
        <span id="twStatus" class="muted small"></span>
        <button id="twExtBtn" class="primary small" hidden>安裝／更新擴充功能</button><!-- zhTW -->
      </div>
      <div id="twChars" class="tw-chars"></div>
      <div id="twResult" class="tw-result" hidden></div>
      <div id="twOpts" class="tw-opts small" hidden><!-- zhTW: 匯入到目前 Build 時可選要不要清掉舊的 -->
        <label><input type="checkbox" id="twJewels" checked> 清掉舊珠寶</label>
        <label><input type="checkbox" id="twItems" checked> 清掉舊裝備</label>
        <label><input type="checkbox" id="twSkills" checked> 清掉舊技能</label>
        <label><input type="checkbox" id="twNoSwap"> 不匯入第二組武器</label>
      </div>
      <div class="dialog-actions">
        <label class="muted small"><input type="checkbox" id="twCurrent"> 匯入到目前開啟的 Build（不勾＝建立新的）</label>
        <span style="flex:1"></span>
        <button id="twClose">關閉</button>
      </div>
    </dialog>`);
  const btn = document.createElement('button');
  btn.id = 'btnTwImport';
  btn.textContent = '匯入台服角色';
  btn.className = 'primary';
  $('btnImportCode').before(btn);

  let account = localStorage.getItem('twAccount') || '';
  let busyNow = false;

  function status(t, err) { $('twStatus').textContent = t; $('twStatus').style.color = err ? 'var(--danger)' : ''; $('twExtBtn').hidden = true; }
  // zhTW: 錯誤是「要裝／更新擴充功能」時（web/site/tradealert.js 設 e.extGuide），旁邊顯示按鈕打開安裝步驟
  function fail(e) {
    status(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
    if (e.extGuide && window.ExtGuide) $('twExtBtn').hidden = false;
  }

  // zhTW: 記住讀過的帳號（站長 12-09）：成功讀到角色清單就存，最新的在前，最多 20 個；下拉選單可點選或按 × 刪除
  const HIST_KEY = 'twAccounts';
  function hist() { try { const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch (e) { return []; } }
  function saveHist(a) { localStorage.setItem(HIST_KEY, JSON.stringify(a.slice(0, 20))); }
  function remember(acc) { saveHist([acc, ...hist().filter((x) => x !== acc)]); }
  function showHist(show) {
    const box = $('twAccList');
    const list = hist();
    if (!show || !list.length) { box.hidden = true; return; }
    box.innerHTML = list.map((a) => `<div class="tw-acc-item" data-acc="${escapeHtml(a)}"><span>${escapeHtml(a)}</span><button class="tw-acc-del" data-del="${escapeHtml(a)}" title="從清單刪除">×</button></div>`).join('');
    box.hidden = false;
  }

  async function loadChars() {
    const text = $('twAccount').value.trim();
    if (/^https?:\/\//i.test(text)) return importLink(text);
    account = text;
    if (!account || busyNow) return;
    busyNow = true;
    status('讀取中…');
    $('twChars').innerHTML = '';
    $('twResult').hidden = true;
    try {
      const body = await window.pob.twCharacters(account);
      const list = await App.call('import.tw.characters', { body });
      localStorage.setItem('twAccount', account);
      remember(account); // zhTW
      status(list.length + ' 隻角色，點一下匯入');
      // zhTW: group by league (Chinese name); list is sorted by level, so a league's first character is its highest
      const groups = new Map();
      for (const c of list) {
        const lg = c.leagueZh || c.league || '其他';
        if (!groups.has(lg)) groups.set(lg, []);
        groups.get(lg).push(c);
      }
      const isStd = (lg) => /^(標準模式|專家模式|Standard|Hardcore)$/.test(lg);
      const order = [...groups.keys()].sort((a, b) => isStd(a) - isStd(b));
      $('twChars').innerHTML = order.map((lg) => `<div class="tw-league">${escapeHtml(lg)}<span class="muted small">${groups.get(lg).length} 隻</span></div>` +
        groups.get(lg).map((c) => `<button class="tw-char" data-name="${escapeHtml(c.name)}">` +
          `<span class="bn">${escapeHtml(c.name)}</span><span class="muted small">${escapeHtml(c.className)}・等級 ${c.level}</span></button>`).join('')).join('');
    } catch (e) {
      fail(e); // zhTW
    } finally { busyNow = false; }
  }

  async function importChar(name) {
    if (busyNow) return;
    busyNow = true;
    status('下載「' + name + '」的天賦與裝備…');
    try {
      const data = await window.pob.twCharacter(account, name);
      status('轉換與計算中…');
      const r = await App.busy('匯入「' + name + '」', async () => {
        const res = await App.call('import.tw.apply', { name, passive: data.passive, items: data.items, target: $('twCurrent').checked ? 'current' : 'new',
          clearJewels: !$('twCurrent').checked || $('twJewels').checked, clearItems: !$('twCurrent').checked || $('twItems').checked,
          clearSkills: !$('twCurrent').checked || $('twSkills').checked, ignoreWeaponSwap: $('twCurrent').checked && $('twNoSwap').checked });
        // zhTW: 匯入成新 Build 也保留目前檔案，按「儲存本機」直接蓋掉匯入前開著的 Build（站長 12-08）
        await App.refreshPanel();
        return res;
      });
      status('匯入完成');
      $('twResult').hidden = false;
      $('twResult').innerHTML = `<div>${escapeHtml(r.tree)}<br>${escapeHtml(r.items)}</div>` +
        (r.failures.length ? `<div class="warn">有 ${r.failures.length} 行詞綴無法轉換：<br>${r.failures.map(escapeHtml).join('<br>')}</div>` : '<div class="ok">所有詞綴都轉換成功。</div>') +
        `<div class="muted small">${escapeHtml(r.reminder)}</div>`;
      App.onBuildChanged.forEach((fn) => fn());
    } catch (e) {
      fail(e); // zhTW
    } finally { busyNow = false; }
  }

  // 貼的是 Build 網址（maxroll、pobb.in…）：當成分享碼匯入
  async function importLink(text) {
    if (busyNow) return;
    busyNow = true;
    status('下載分享碼…');
    try {
      const code = await window.pob.resolveCode(text);
      if (code === text) throw new Error('看不懂這個網址；請貼台服帳號名稱，或用「貼上匯入碼」。');
      await App.busy('匯入', async () => {
        await App.call('build.importCode', { code });
        App.state.file = null;
        await App.refreshPanel();
      });
      App.onBuildChanged.forEach((fn) => fn());
      $('twDialog').close();
      App.toast('已從網址匯入 Build');
    } catch (e) {
      status(e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
    } finally { busyNow = false; }
  }

  btn.addEventListener('click', () => {
    $('twAccount').value = account;
    $('twCurrent').checked = false;
    $('twOpts').hidden = true;
    $('twCurrent').disabled = !App.state.info;
    $('twDialog').showModal();
    if (account && !$('twChars').children.length) loadChars();
  });
  $('twCurrent').addEventListener('change', () => { $('twOpts').hidden = !$('twCurrent').checked; });
  $('twLoad').addEventListener('click', loadChars);
  $('twAccount').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadChars(); });
  $('twChars').addEventListener('click', (e) => {
    const el = e.target.closest('.tw-char');
    if (el) importChar(el.dataset.name);
  });
  $('twClose').addEventListener('click', () => $('twDialog').close());
  // zhTW: 帳號歷史下拉選單、擴充導引按鈕
  $('twExtBtn').addEventListener('click', () => window.ExtGuide && window.ExtGuide.open());
  $('twAccBtn').addEventListener('click', () => showHist($('twAccList').hidden));
  $('twAccount').addEventListener('focus', () => showHist(true));
  $('twAccount').addEventListener('input', () => showHist(false));
  $('twAccount').addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('twAccList').hidden) { e.preventDefault(); showHist(false); } });
  $('twAccList').addEventListener('mousedown', (e) => e.preventDefault()); // 點選單時輸入框不失焦
  $('twAccList').addEventListener('click', (e) => {
    e.stopPropagation(); // 刪除後清單重畫，點到的 × 已不在畫面上，不要被下面的「點外面就關」關掉
    const del = e.target.closest('[data-del]');
    if (del) { saveHist(hist().filter((x) => x !== del.dataset.del)); showHist(true); return; }
    const it = e.target.closest('[data-acc]');
    if (!it) return;
    $('twAccount').value = it.dataset.acc;
    showHist(false);
    loadChars();
  });
  $('twDialog').addEventListener('click', (e) => { if (!e.target.closest('.tw-acc')) showHist(false); });
})();

}
