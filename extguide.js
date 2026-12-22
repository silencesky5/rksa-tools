if (window.RKSA_GAME !== 2) {
// RKSA小工具 網頁版：沒裝 Chrome 擴充功能（web/extension）時的提醒與安裝導引（站長 12-08）
// - 開網頁右下角提示一次（按「不再顯示」後不再出現）
// - 「匯入台服角色」視窗、「市集提醒」頁上方各一條提示
// 擴充裝好時 bridge.js 會在 <html> 設 data-pob-alert-ext，這裡就什麼都不做。
(function () {
  const ZIP = 'rksa-extension.zip';
  const hasExt = () => !!document.documentElement.dataset.pobAlertExt;
  // zhTW: tradealert.js 叫擴充沒回應時設 data-pob-alert-ext-dead（站長 12-09：市集提醒頁上方導引按鈕）
  const extDead = () => !!document.documentElement.dataset.pobAlertExtDead;
  const isChromium = !!window.chrome && /Chrome|Edg\//.test(navigator.userAgent);

  document.head.insertAdjacentHTML('beforeend', `<style>
    .xg-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 8px 0 12px; padding: 8px 12px; border: 1px solid #b8862f; border-radius: 8px; background: rgba(240,168,48,.10); font-size: 13px; }
    .xg-bar b { color: light-dark(#7f5d04, #f0c060); }
    .xg-bar .xg-grow { flex: 1; min-width: 200px; }
    .xg-bar.xg-alert { border: 2px solid #f05252; background: rgba(240,82,82,.12); font-size: 14px; padding: 10px 14px; }
    .xg-bar code { background: light-dark(rgb(var(--shade) / .08), rgba(255,255,255,.08)); padding: 1px 6px; border-radius: 4px; user-select: all; }
    .xg-bar.xg-alert b { color: light-dark(#a5393e, #ff8a8a); }
    #xgToast { position: fixed; right: 16px; bottom: 40px; z-index: 50; max-width: 380px; padding: 12px 14px; border: 1px solid #b8862f; border-radius: 10px; background: light-dark(var(--paper), #1d1912); box-shadow: 0 6px 20px light-dark(rgb(var(--shade) / 0.17), rgba(0,0,0,.5)); font-size: 13px; line-height: 1.5; }
    #xgToast .xg-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px; }
    #xgDialog ol { padding-left: 22px; line-height: 1.8; margin: 8px 0; }
    #xgDialog code { background: light-dark(rgb(var(--shade) / .08), rgba(255,255,255,.08)); padding: 1px 6px; border-radius: 4px; user-select: all; }
    #xgDialog a { color: var(--gold); }
    #xgDialog .xg-note { font-size: 12px; opacity: .8; margin: 6px 0; }
  </style>`);

  const why = '「匯入台服角色」和「用自己的 IP 查市集提醒」需要安裝 RKSA 擴充功能（瀏覽器網頁不能直接連台服官網）。';

  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="xgDialog" class="wide">
      <h3>安裝 RKSA 擴充功能</h3>
      <div>${why}</div>
      ${isChromium ? '' : '<div class="xg-bar"><b>請改用 Chrome 或 Edge 開這個網頁</b>，其他瀏覽器裝不了這個擴充功能。</div>'}
      <ol>
        <li><a href="${ZIP}" download>下載擴充功能（zip）</a>，解壓縮到一個固定的資料夾（之後不要刪掉或搬走）。</li>
        <li>在 Chrome 網址列輸入 <code>chrome://extensions</code> 按 Enter（Edge 是 <code>edge://extensions</code>）。<button id="xgCopy" class="small">複製</button></li>
        <li>打開右上角的「開發人員模式」（Edge 在左下角）。</li>
        <li>按「載入未封裝項目」，選剛剛解壓出來、裡面有 <code>manifest.json</code> 的那個資料夾。</li>
        <li>回到這個網頁按 F5 重新整理。</li>
        <li>要匯入台服角色：用同一個 Chrome 登入 <a href="https://pathofexile.tw/" target="_blank" rel="noopener">台服官網</a>。</li>
      </ol>
      <div class="xg-note">不裝也可以用：POB 計算（貼分享碼匯入）、頭目掉落、命運卡、過濾器；市集提醒會改用雲端查詢（每人最多 5 個）。</div>
      <div class="xg-note">擴充功能有新版本時：重新下載 zip、覆蓋原本的資料夾，再到擴充功能頁按該擴充的「重新載入」。</div>
      <div class="dialog-actions"><span style="flex:1"></span><button id="xgClose">關閉</button></div>
    </dialog>`);
  const dlg = document.getElementById('xgDialog');
  const open = () => dlg.showModal();
  document.getElementById('xgClose').addEventListener('click', () => dlg.close());
  document.getElementById('xgCopy').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText('chrome://extensions'); e.target.textContent = '已複製'; } catch (err) { /* ignore */ }
  });

  function bar(text, btn) {
    const d = document.createElement('div');
    d.className = 'xg-bar xg-need';
    d.innerHTML = `<span class="xg-grow">${text}</span><button class="primary">${btn || '安裝步驟'}</button>`;
    d.querySelector('button').addEventListener('click', open);
    return d;
  }

  // zhTW: 市集提醒頁上方：沒裝或擴充沒回應時的醒目提示列（擴充正常時不顯示）
  function alertsBar() {
    const head = document.querySelector('#tab-alerts .page-head');
    const old = document.querySelector('#tab-alerts .xg-alert');
    const mode = extDead() ? 'dead' : hasExt() ? '' : 'none';
    if (old && old.dataset.mode === mode) return;
    if (old) old.remove();
    if (!head || !mode) return;
    const d = bar(mode === 'dead'
      ? '<b>擴充功能沒有回應</b>：已經裝了的話，到 <code>chrome://extensions</code> 按「POB 台服版 市集上架提醒」的「重新載入」（↻），再按 F5 重新整理這個網頁；還沒裝或版本太舊，照安裝步驟重新下載安裝。'
      : '<b>沒有偵測到擴充功能</b>：目前用雲端查詢（每人最多 5 個）。已經裝了的話，到 <code>chrome://extensions</code> 按「重新載入」再重新整理網頁；還沒裝就照安裝步驟安裝，裝好能用自己的 IP 查、最多 20 個。',
      '安裝／更新擴充功能');
    d.classList.add('xg-alert');
    d.dataset.mode = mode;
    head.after(d);
  }

  function apply() {
    alertsBar(); // zhTW
    if (hasExt()) { document.querySelectorAll('.xg-need:not(.xg-alert), #xgToast').forEach((el) => el.remove()); return; }
    const tw = document.getElementById('twDialog');
    if (tw && !tw.querySelector('.xg-need')) tw.querySelector('h3').after(bar('<b>沒有偵測到擴充功能</b>：要裝 RKSA 擴充功能才能讀台服角色；沒裝可以貼 Build 網址，或用「貼上匯入碼」。'));
    // zhTW: 市集提醒頁的提示列改由 alertsBar() 處理
    if (!localStorage.getItem('xgToastOff') && !document.getElementById('xgToast')) {
      document.body.insertAdjacentHTML('beforeend', `<div id="xgToast"><b>提醒：</b>${why}
        <div class="xg-actions"><button id="xgToastOff">不再顯示</button><button id="xgToastOpen" class="primary">安裝步驟</button></div></div>`);
      document.getElementById('xgToastOpen').addEventListener('click', () => { document.getElementById('xgToast').remove(); open(); });
      document.getElementById('xgToastOff').addEventListener('click', () => { localStorage.setItem('xgToastOff', '1'); document.getElementById('xgToast').remove(); });
    }
  }

  // bridge.js 在 document_start 就設好；等一下再判斷，也接住之後才裝好的情況
  setTimeout(apply, 800);
  new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-pob-alert-ext', 'data-pob-alert-ext-dead'] }); // zhTW: 加 -dead
  window.ExtGuide = { open };
})();

}
