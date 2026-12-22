// 1 代／2 代切換：左上角的「1 代｜2 代」，第一次打開先問，選過會記在這個瀏覽器。
// 跟 theme.js 一樣在 <head> 直接載入，後面的程式看 window.RKSA_GAME（1 或 2）決定要載哪一份計算資料、顯示哪些頁。
(function () {
  const KEY = 'rksaGame';
  const root = document.documentElement;
  // 通知、分享連結會直接開 1 代的頁面（#市集提醒…），這種情況一律用 1 代，也不改記住的選擇
  const link = /^#(頭目掉落|bossdrops|市集提醒|alerts|過濾器|lootfilter|命運卡|cards|軍團珠寶|legion)$/i.test(decodeURIComponent(location.hash));
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* 不能存就每次都問 */ }
  const game = !link && saved === '2' ? 2 : 1;
  window.RKSA_GAME = game;
  root.dataset.game = game;

  function choose(n) {
    try { localStorage.setItem(KEY, String(n)); } catch (e) { /* 這次有效 */ }
    if (n === game) { document.getElementById('gamePick')?.close(); return; }
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  }
  function unsaved() {
    const info = window.App && window.App.state && window.App.state.info;
    return !!(info && info.unsaved);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (game === 2) { // 2 代還沒有的頁面
      for (const id of ['craft', 'bossdrops', 'cards', 'legion']) document.querySelector(`#tabs .tab[data-tab="${id}"]`)?.remove();
      const help = document.querySelector('#codeDialog p');
      if (help) help.textContent = '貼上 2 代 POB（Path of Building 2）的分享碼，或 pobb.in、maxroll、poe.ninja 的網址。';
      const credit = document.createElement('span');
      credit.className = 'muted game-credit';
      credit.textContent = '計算：Path of Building 2・中文：PobTools-zh・遊戲文字 © Grinding Gear Games';
      document.getElementById('engineInfo').before(credit);
    }

    const box = document.createElement('div');
    box.id = 'games';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '選擇 1 代或 2 代');
    box.innerHTML = [1, 2].map((n) => `<button type="button" data-g="${n}" aria-pressed="${n === game}" title="${n === game ? '目前是' : '換成'} ${n} 代">${n} 代</button>`).join('');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]');
      if (!b || +b.dataset.g === game) return;
      if (unsaved() && !window.confirm('目前的 Build 還沒儲存，要放棄修改並切換嗎？')) return;
      choose(+b.dataset.g);
    });
    document.querySelector('#topbar .brand').after(box);

    if (saved || link) return;
    const pick = document.createElement('dialog');
    pick.id = 'gamePick';
    pick.innerHTML = `<h2>你要看哪一代？</h2>
      <div class="gp-cards">
        <button type="button" data-g="1"><b>1 代</b><span>POB、軍團珠寶、頭目掉落、命運卡、市集提醒、過濾器</span></button>
        <button type="button" data-g="2"><b>2 代</b><span>POB：升級清單、裝備、天賦樹、技能、設定、計算、比較</span></button>
      </div>
      <p>選過會記住，之後左上角隨時能換</p>`;
    pick.addEventListener('cancel', (e) => e.preventDefault()); // 一定要選一個
    pick.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) choose(+b.dataset.g); });
    document.body.append(pick);
    pick.showModal();
  });
})();
