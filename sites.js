// zhTW: 最上面一列的大頁籤（KAI 12-08）：POB／頭目掉落／命運卡／市集提醒／過濾器；12-09 加軍團珠寶
// 只有 POB 顯示左側人物數值、POB 的子頁籤和開檔存檔按鈕；其他三頁全寬。
// 頭目掉落、市集提醒、過濾器的頁面仍是原本 #tabs 裡的頁籤（各自的 js 插進去的），這裡只是換個入口：
// 點大頁籤＝點那顆隱藏的子頁籤，所以 tabshown 事件和網址 #市集提醒、#過濾器 都照舊。
(function () {
  const SITES = [
    { id: 'pob', label: 'POB' },
    { id: 'legion', label: '軍團珠寶' },
    { id: 'bossdrops', label: '頭目掉落' },
    { id: 'cards', label: '命運卡' },
    { id: 'alerts', label: '市集提醒' },
    { id: 'lootfilter', label: '過濾器' },
  ];
  const OTHER = new Set(SITES.filter((s) => s.id !== 'pob').map((s) => s.id));

  const nav = document.createElement('nav');
  nav.id = 'sites';
  nav.innerHTML = SITES.map((s) => `<button class="site${s.id === 'pob' ? ' active' : ''}" data-site="${s.id}">${s.label}</button>`).join('');
  document.querySelector('#topbar .brand').after(nav);

  let lastPobTab = 'upgrade';
  const subTab = (id) => document.querySelector(`#tabs .tab[data-tab="${id}"]`);

  function mark(site) {
    document.body.classList.toggle('site-other', site !== 'pob');
    nav.querySelectorAll('.site').forEach((b) => b.classList.toggle('active', b.dataset.site === site));
  }

  nav.addEventListener('click', (e) => {
    const b = e.target.closest('.site');
    if (!b) return;
    const site = b.dataset.site;
    let t = subTab(site === 'pob' ? lastPobTab : site);
    if (site === 'pob' && (!t || t.disabled)) t = subTab('upgrade');
    if (t) t.click();
  });

  // 不管從哪裡切頁（大頁籤、網址、程式），都照目前顯示的頁面標大頁籤與排版
  // 網址：#頭目掉落（市集提醒、過濾器的 #市集提醒、#過濾器 由各自的 js 管）；回到 POB 就拿掉
  const HASH = { bossdrops: '頭目掉落', cards: '命運卡', legion: '軍團珠寶' };
  const SITE_HASH = /^#(頭目掉落|bossdrops|市集提醒|alerts|過濾器|lootfilter|命運卡|cards|軍團珠寶|legion)$/i;
  const hashNow = () => decodeURIComponent(location.hash);
  document.addEventListener('tabshown', (e) => {
    const tab = e.detail;
    if (OTHER.has(tab)) {
      mark(tab);
      if (HASH[tab] && hashNow() !== '#' + HASH[tab]) history.replaceState(null, '', '#' + HASH[tab]);
      return;
    }
    lastPobTab = tab;
    mark('pob');
    if (SITE_HASH.test(hashNow())) history.replaceState(null, '', location.pathname + location.search);
  });
  const startSite = /^#(頭目掉落|bossdrops)$/i.test(hashNow()) ? 'bossdrops' : /^#(命運卡|cards)$/i.test(hashNow()) ? 'cards' : /^#(軍團珠寶|legion)$/i.test(hashNow()) ? 'legion' : '';
  // 等所有頁面的 js 都載入（各頁在 tabshown 才載資料）再切過去
  const goStart = () => { const t = subTab(startSite); if (t) t.click(); };
  if (startSite) { if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', goStart); else setTimeout(goStart, 0); }

  // 這個版本沒有的功能（例如桌面版沒有市集提醒、過濾器）就不顯示那顆
  function hideMissing() {
    nav.querySelectorAll('.site').forEach((b) => { if (b.dataset.site !== 'pob') b.hidden = !subTab(b.dataset.site); });
  }
  hideMissing();
  document.addEventListener('DOMContentLoaded', hideMissing);
  window.addEventListener('load', hideMissing);
})();
