if (window.RKSA_GAME !== 2) {
// POB 台服版 網頁版：市集上架提醒頁籤（只在網頁版載入，見 web/build.js）
// 三種設定方式：輸入道具中文名稱從清單選（地圖、通貨、傳奇…）；貼物品文字（遊戲 Ctrl+C，或裝備頁「複製物品文字」）勾詞綴；
// 或貼台服市集的搜尋網址。選好後會查目前市集最便宜的幾件（含圖示），設「低於多少（混沌石或神聖石）通知我」；已加入的提醒可以改價格與名稱。
// 提醒服務（web/alert-worker）定時查台服市集，有新上架就用 Chrome 通知，網頁關掉也收得到（Chrome 要開著）。
// 直接開這頁：網址後面加 #市集提醒
(function () {
  // 提醒服務網址（build.js 會把它加進 CSP）。本機測試可在主控台設定 localStorage.pobAlertUrl = 'http://localhost:8787'
  const ALERT_URL = 'https://pob-trade-alert.poe-tool-auth.workers.dev';
  const TAB = 'alerts';
  const ICON_HOST = 'https://webtw.poecdn.com';
  const iconUrl = (p) => (!p ? '' : /^https:\/\/webtw\.poecdn\.com\//.test(p) ? p : p.startsWith('/') ? ICON_HOST + p : '');

  // 線條圖示（不用圖檔）
  const SVG = {
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    open: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    flag: '<path d="M4 22V4a1 1 0 0 1 1-1h12l-2 4 2 4H5"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    test: '<path d="M10 2v7L4 20a1 1 0 0 0 .9 1.5h14.2A1 1 0 0 0 20 20l-6-11V2"/><path d="M8.5 2h7"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    play: '<path d="M7 5v14l12-7Z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>', // zhTW
  };
  const ico = (n) => `<svg class="i" viewBox="0 0 24 24">${SVG[n]}</svg>`;
  // 通貨圖示（道具清單載入後換成市集給的圖；先用台服 CDN 的固定路徑）
  const COIN = {
    chaos: ICON_HOST + '/image/Art/2DItems/Currency/CurrencyRerollRare.png',
    divine: ICON_HOST + '/image/Art/2DItems/Currency/CurrencyModValues.png',
  };
  const coinImg = (c) => (COIN[c] ? `<img src="${COIN[c]}" alt="">` : '');

  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const baseUrl = () => (localStorage.getItem('pobAlertUrl') || ALERT_URL).replace(/\/$/, '');
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;

  function userKey() {
    let k = localStorage.getItem('pobAlertKey');
    if (!k) {
      const b = crypto.getRandomValues(new Uint8Array(32));
      k = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      localStorage.setItem('pobAlertKey', k);
    }
    return k;
  }

  // 有裝 Chrome 擴充功能（web/extension）時，提醒與查價交給擴充，用自己電腦的 IP 查市集；沒裝就用雲端提醒服務
  const extOn = () => !!document.documentElement.dataset.pobAlertExt;
  const EXT_PATH = /^\/(alerts|trade\/preview|trade\/data|push\/test|push\/subscribe)(\/|$)/;
  let extSeq = 0;
  // zhTW: 擴充沒回應時在 <html> 設 data-pob-alert-ext-dead，extguide.js 在市集提醒頁上方顯示「安裝／更新擴充功能」提示列；有回應就拿掉
  const extDead = (on) => { if (on) document.documentElement.dataset.pobAlertExtDead = '1'; else delete document.documentElement.dataset.pobAlertExtDead; };
  function extCall(method, path, body, ms) {
    return new Promise((resolve, reject) => {
      const id = ++extSeq + ':' + Date.now();
      const timer = setTimeout(() => { window.removeEventListener('message', on); extDead(true); reject(new Error('擴充功能沒有回應')); }, ms || 30000); // zhTW: ms、extDead
      function on(e) {
        if (e.source !== window || !e.data || e.data.pobAlertRes !== id) return;
        window.removeEventListener('message', on);
        clearTimeout(timer);
        const r0 = e.data.res || {};
        extDead(!r0.status || r0.status >= 500 && /擴充功能/.test((r0.data && r0.data.error) || '')); // zhTW: bridge 回「擴充功能沒有回應：…／已更新」也算沒回應
        const r = e.data.res || {};
        if (r.status >= 200 && r.status < 300) resolve(r.data);
        else reject(new Error((r.data && r.data.error) || '擴充功能回應 ' + r.status));
      }
      window.addEventListener('message', on);
      window.postMessage({ pobAlertReq: id, req: { method, path, body } }, location.origin);
    });
  }

  // 有裝擴充功能：網頁版的「匯入台服角色」改由擴充下載（瀏覽器網頁直接連台服會被 CORS 擋）
  // zhTW: 改成每次呼叫時才判斷有沒有擴充（載入當下擴充可能還沒就緒，例如 Chrome 剛開、還原分頁）；
  //       沒裝或沒回應時丟出帶 extGuide 的錯誤，import.js 會顯示「安裝／更新擴充功能」按鈕。桌面版（window.pob.web 不是 true）不動。
  if (window.pob && window.pob.web) {
    const guideErr = (msg) => { const e = new Error(msg); e.extGuide = true; return e; };
    const viaExt = (p) => p.catch((e) => {
      if (document.documentElement.dataset.pobAlertExtDead) throw guideErr('擴充功能沒有回應：請到 chrome://extensions 按 RKSA 擴充功能的「重新載入」再重新整理網頁；沒裝或版本太舊就照安裝步驟重新安裝。（' + e.message + '）');
      throw e;
    });
    const noExt = () => Promise.reject(guideErr('要匯入台服角色需要安裝 RKSA 擴充功能（網頁版不能直接連台服官網）。也可以貼 Build 網址，或用「貼上匯入碼」。'));
    window.pob.twCharacters = (account) => (extOn() ? viaExt(extCall('POST', '/tw/characters', { account }).then((r) => r.body)) : noExt());
    window.pob.twCharacter = (account, name) => (extOn() ? viaExt(extCall('POST', '/tw/character', { account, name })) : noExt());
  }

  async function api(method, path, body) {
    if (extOn() && EXT_PATH.test(path)) return extCall(method, path, body);
    if (!baseUrl()) throw new Error('提醒服務還沒上線');
    const res = await fetch(baseUrl() + path, {
      method,
      headers: { Authorization: 'Bearer ' + userKey(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '提醒服務回應 ' + res.status);
    return data;
  }

  function b64urlBytes(b64) {
    const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  }

  // 允許通知＋訂閱推播（第一次會跳 Chrome 的「允許通知」）
  async function ensureSubscribed() {
    if (extOn()) return; // 擴充功能自己跳通知，不用網頁推播
    if (!supported()) throw new Error('這個瀏覽器不支援網頁通知（請用 Chrome，並用 https 網址開啟）');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('通知被封鎖了：請點網址列左邊的圖示，把「通知」改成允許');
    const reg = await navigator.serviceWorker.register('push-sw.js');
    await navigator.serviceWorker.ready;
    const { publicKey } = await api('GET', '/push/key');
    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      const cur = sub.options && sub.options.applicationServerKey;
      const same = cur && btoa(String.fromCharCode(...new Uint8Array(cur))) === btoa(String.fromCharCode(...b64urlBytes(publicKey)));
      if (!same) { await sub.unsubscribe(); sub = null; }
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlBytes(publicKey) });
    await api('POST', '/push/subscribe', { subscription: sub.toJSON() });
  }

  // 台服市集搜尋網址 → { league, query }。網址最後一段是 gzip 壓縮的搜尋條件（H4sI 開頭）
  async function decodeTradeUrl(text) {
    if (/pathofexile\.tw\/trade\/exchange\//.test(text)) throw new Error('通貨兌換（大量交易）的網址還不支援，請用一般搜尋的網址');
    const m = /pathofexile\.tw\/trade\/search\/(?:pc\/)?([^/?#\s]+)\/([A-Za-z0-9_-]+)/.exec(text);
    if (!m) return null;
    const league = decodeURIComponent(m[1]);
    if (!/^H4sI/.test(m[2])) throw new Error('看不懂這個市集網址（搜尋代碼不是壓縮格式）');
    const stream = new Blob([b64urlBytes(m[2])]).stream().pipeThrough(new DecompressionStream('gzip'));
    const query = JSON.parse(await new Response(stream).text());
    return { league, query };
  }

  // ---------- 頁籤與頁面 ----------
  const style = document.createElement('style');
  style.textContent = `
    #tab-alerts { --al-green: #3fb950; --al-blue: #4c8dff; --al-purple: #b06cf5; --al-amber: #f0a830; --al-red: #f05252; }
    #tab-alerts .page-head h2 { display: flex; align-items: center; gap: 8px; }
    #tab-alerts .al-layout { display: grid; grid-template-columns: minmax(440px, 1.15fr) minmax(380px, 1fr); gap: 18px; align-items: start; }
    #tab-alerts .al-box { background: linear-gradient(180deg, light-dark(var(--paper2), #221d16), light-dark(var(--paper), #17140f)); border: 1px solid var(--gold-dim); border-radius: 10px; padding: 14px 16px; box-shadow: 0 0 0 1px rgba(216,184,112,.08), 0 6px 18px light-dark(rgb(var(--shade) / 0.12), rgba(0,0,0,.35)); }
    #tab-alerts h3 { margin: 0 0 10px; color: var(--gold); font-size: 17px; display: flex; align-items: center; gap: 8px; }
    #tab-alerts h3 .grow { flex: 1; }
    #tab-alerts h4 { margin: 12px 0 6px; color: var(--gold); font-size: 13px; display: flex; align-items: center; gap: 6px; }
    #tab-alerts svg.i { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; flex: none; }
    #tab-alerts textarea { width: 100%; box-sizing: border-box; border-style: dashed; resize: vertical; font-size: 12px; }
    #tab-alerts .al-row { display: flex; align-items: center; gap: 8px; margin: 8px 0; flex-wrap: wrap; }
    #tab-alerts .al-mods { max-height: 40vh; overflow: auto; border: 1px solid var(--line); border-radius: 8px; padding: 4px 8px; background: var(--bg); }
    #tab-alerts .al-mod, #tab-alerts .al-head { display: grid; grid-template-columns: 22px 1fr 70px 70px; gap: 6px; align-items: center; padding: 2px 0; }
    #tab-alerts .al-head { color: var(--muted); font-size: 12px; }
    #tab-alerts .al-mod input[type=number] { width: 66px; padding: 3px 4px; }
    #tab-alerts .al-mod .kind { color: var(--muted); font-size: 12px; margin-right: 4px; }
    #tab-alerts .al-mod.nomatch { opacity: .5; }
    #tab-alerts .grow { flex: 1; min-width: 0; }
    #tab-alerts .al-err { color: var(--al-red); }
    #tab-alerts .al-pick { position: relative; }
    #tab-alerts .al-pick svg.i { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--gold-dim); }
    #tab-alerts .al-pick input { width: 100%; box-sizing: border-box; padding: 8px 10px 8px 34px; border: 1px solid var(--gold-dim); border-radius: 8px; font-size: 14px; }
    #tab-alerts .al-pick input:focus { outline: none; border-color: var(--gold); box-shadow: 0 0 0 2px rgba(216,184,112,.25); }
    #tab-alerts .al-sugg { position: absolute; z-index: 5; left: 0; right: 0; max-height: 300px; overflow: auto; background: var(--panel2); border: 1px solid var(--gold-dim); border-radius: 8px; }
    #tab-alerts .al-sugg div { padding: 4px 8px; cursor: pointer; display: flex; align-items: center; gap: 8px; }
    #tab-alerts .al-sugg div.on, #tab-alerts .al-sugg div:hover { background: var(--line); }
    #tab-alerts .al-sugg .cat { color: var(--muted); font-size: 12px; margin-left: 6px; }
    #tab-alerts .al-or { color: var(--muted); font-size: 12px; margin: 8px 0 4px; }
    #tab-alerts img.ic { width: 28px; height: 28px; object-fit: contain; flex: none; }
    #tab-alerts .ic-blank { width: 28px; height: 28px; flex: none; border: 1px dashed var(--line); border-radius: 4px; }
    #tab-alerts .al-card { display: flex; gap: 12px; align-items: center; margin: 10px 0; padding: 8px 10px; border: 1px solid var(--al-amber); border-radius: 8px; background: linear-gradient(90deg, rgba(240,168,48,.16), rgba(240,168,48,.02)); }
    #tab-alerts .al-card #alIcon img { width: 52px; height: 52px; object-fit: contain; border: 1px solid var(--gold-dim); border-radius: 6px; background: light-dark(var(--paper), #0e0c09); padding: 2px; display: block; }
    #tab-alerts .al-card .ttl { font-size: 17px; color: light-dark(#87580a, #ffb347); font-weight: bold; }
    #tab-alerts .al-market { margin: 8px 0; }
    #tab-alerts .al-market .mk-head { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; flex-wrap: wrap; }
    #tab-alerts .al-market .mk-row { display: grid; grid-template-columns: 26px 1fr auto auto; gap: 8px; align-items: center; padding: 3px 8px; margin: 3px 0; font-size: 13px; border-radius: 6px; border: 1px solid; }
    #tab-alerts .c0 { border-color: rgba(63,185,80,.55) !important; background: rgba(63,185,80,.10); }
    #tab-alerts .c1 { border-color: rgba(76,141,255,.55) !important; background: rgba(76,141,255,.10); }
    #tab-alerts .c2 { border-color: rgba(176,108,245,.55) !important; background: rgba(176,108,245,.10); }
    #tab-alerts .c3 { border-color: rgba(240,168,48,.55) !important; background: rgba(240,168,48,.10); }
    #tab-alerts .al-market .mk-row img.ic { width: 24px; height: 24px; }
    #tab-alerts .al-market .mk-row .ic-blank { width: 24px; height: 24px; }
    #tab-alerts .al-market .mk-row.dim { opacity: .45; }
    #tab-alerts .al-market .mk-row.under { box-shadow: inset 3px 0 0 var(--al-green); }
    #tab-alerts .al-market .mk-row .eq { color: var(--muted); font-size: 12px; white-space: nowrap; }
    #tab-alerts .price { display: inline-flex; align-items: center; gap: 4px; color: light-dark(#7f5d02, #ffd27a); white-space: nowrap; font-weight: bold; }
    #tab-alerts .price img { width: 20px; height: 20px; object-fit: contain; }
    #tab-alerts .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px; border-radius: 999px; font-size: 12px; border: 1px solid; white-space: nowrap; }
    #tab-alerts .chip.green { color: light-dark(#14772e, #7ee08b); border-color: var(--al-green); background: rgba(63,185,80,.15); }
    #tab-alerts .chip.blue { color: light-dark(#42629c, #9cc0ff); border-color: var(--al-blue); background: rgba(76,141,255,.15); }
    #tab-alerts .chip.red { color: light-dark(#9c4245, #ff9a9a); border-color: var(--al-red); background: rgba(240,82,82,.15); }
    #tab-alerts .chip.gray { color: var(--muted); border-color: var(--line); }
    #tab-alerts .chip.gold { color: light-dark(#7f5d02, #ffd27a); border-color: var(--gold-dim); background: rgba(216,184,112,.12); font-size: 13px; padding: 3px 10px; }
    #tab-alerts .chip.gold img { width: 20px; height: 20px; object-fit: contain; }
    #tab-alerts .pills { display: inline-flex; gap: 6px; flex-wrap: wrap; }
    #tab-alerts .pill { border-radius: 999px; padding: 4px 12px; border: 1px solid var(--line); background: light-dark(var(--paper), #1c1813); color: var(--text); display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
    #tab-alerts .pill img { width: 22px; height: 22px; object-fit: contain; }
    #tab-alerts .pill.on { border-color: var(--gold); color: light-dark(#7c5f06, #ffe2a0); background: linear-gradient(180deg, rgba(216,184,112,.30), rgba(216,184,112,.10)); box-shadow: 0 0 8px rgba(216,184,112,.35); }
    #tab-alerts .pills.green .pill.on { border-color: var(--al-green); color: light-dark(#2f743d, #a9f0b2); background: rgba(63,185,80,.2); box-shadow: 0 0 8px rgba(63,185,80,.35); }
    #tab-alerts .al-hidden { display: none !important; }
    #tab-alerts .al-opts { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; align-items: center; margin: 10px 0; }
    #tab-alerts .al-opts > label { color: var(--gold); font-size: 13px; display: flex; align-items: center; gap: 6px; white-space: nowrap; }
    #tab-alerts .al-price { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    #tab-alerts .al-price input[type=number] { width: 110px; font-size: 16px; padding: 5px 8px; border-radius: 8px; border: 1px solid var(--gold-dim); }
    #tab-alerts #alLabel { width: 220px; border-radius: 8px; }
    #tab-alerts .big { display: flex; justify-content: center; align-items: center; gap: 8px; width: 100%; margin-top: 12px; padding: 10px; font-size: 17px; font-weight: bold; color: #2a1d05; border: 1px solid #ffd27a; border-radius: 10px; background: linear-gradient(180deg, #ffd27a, #c8902e); box-shadow: 0 0 14px rgba(255,200,100,.35); cursor: pointer; }
    #tab-alerts .big:disabled { filter: grayscale(.8) brightness(.6); box-shadow: none; cursor: default; }
    #tab-alerts .big svg.i { width: 20px; height: 20px; }
    #tab-alerts .btn { display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; padding: 5px 12px; border: 1px solid; cursor: pointer; }
    #tab-alerts .btn.amber { color: light-dark(#7f5d02, #ffd27a); border-color: var(--al-amber); background: rgba(240,168,48,.14); }
    #tab-alerts .btn.red { color: light-dark(#94494c, #ffb0b0); border-color: var(--al-red); background: rgba(240,82,82,.14); }
    #tab-alerts .btn.green { color: light-dark(#2f743d, #a9f0b2); border-color: var(--al-green); background: rgba(63,185,80,.16); }
    #tab-alerts .btn.gray { color: var(--muted); border-color: var(--line); background: transparent; }
    #tab-alerts .ib { width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; border-radius: 8px; border: 1px solid; padding: 0; cursor: pointer; text-decoration: none; }
    #tab-alerts .ib.blue { color: light-dark(#42629c, #9cc0ff); border-color: var(--al-blue); background: rgba(76,141,255,.18); }
    #tab-alerts .ib.purple { color: light-dark(#745097, #d6b0ff); border-color: var(--al-purple); background: rgba(176,108,245,.18); }
    #tab-alerts .ib.red { color: light-dark(#94494c, #ffb0b0); border-color: var(--al-red); background: rgba(240,82,82,.18); }
    #tab-alerts .ib.amber { color: light-dark(#7f5d02, #ffd27a); border-color: var(--al-amber); background: rgba(240,168,48,.18); }
    #tab-alerts .k-gray { border-color: rgba(150,150,150,.45) !important; background: rgba(120,120,120,.06); }
    #tab-alerts .k-gray .nm, #tab-alerts .k-gray img.ic { opacity: .55; }
    #tab-alerts .k-red { border-color: rgba(240,82,82,.6) !important; background: rgba(240,82,82,.08); }
    #tab-alerts .al-legend { display: flex; gap: 10px; flex-wrap: wrap; font-size: 11px; color: var(--muted); margin: 4px 0; }
    #tab-alerts .al-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; border: 2px solid; margin-right: 4px; vertical-align: -1px; }
    #tab-alerts .ib.off { opacity: .3; pointer-events: none; }
    #tab-alerts .al-item { border: 1px solid; border-radius: 10px; padding: 10px 12px; margin: 10px 0; }
    #tab-alerts .al-item .top { display: flex; gap: 12px; align-items: center; }
    #tab-alerts .al-item img.ic { width: 46px; height: 46px; border: 1px solid var(--gold-dim); border-radius: 6px; background: light-dark(var(--paper), #0e0c09); padding: 2px; }
    #tab-alerts .al-item .ic-blank { width: 46px; height: 46px; }
    #tab-alerts .al-item .nm { color: light-dark(#87580a, #ffb347); font-weight: bold; font-size: 15px; margin-bottom: 4px; }
    #tab-alerts .al-item .badges { display: flex; gap: 6px; flex-wrap: wrap; }
    #tab-alerts .al-item .acts { display: flex; gap: 6px; padding-left: 10px; border-left: 1px solid light-dark(rgb(var(--shade) / .1), rgba(255,255,255,.1)); }
    #tab-alerts .al-item .meta { color: var(--muted); font-size: 11px; margin-top: 6px; }
    #tab-alerts .al-edit { margin-top: 10px; padding-top: 10px; border-top: 1px dashed light-dark(rgb(var(--shade) / .15), rgba(255,255,255,.15)); }
    #tab-alerts .al-empty { text-align: center; padding: 24px 0; color: var(--muted); border: 1px dashed var(--line); border-radius: 10px; }
    #tab-alerts .al-filters h4 .btn { padding: 2px 10px; font-size: 12px; }
    #tab-alerts .fg { border: 1px solid var(--line); border-radius: 8px; margin: 5px 0; background: light-dark(rgb(255 255 255 / .55), rgba(0,0,0,.18)); }
    #tab-alerts .fg.has { border-color: rgba(63,185,80,.6); }
    #tab-alerts .fg-h { display: flex; align-items: center; gap: 8px; padding: 6px 10px; cursor: pointer; color: light-dark(#7b5f06, #e8d3a0); font-weight: bold; }
    #tab-alerts .fg-h:hover { background: rgba(216,184,112,.08); }
    #tab-alerts .fg-b { padding: 4px 10px 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 14px; }
    #tab-alerts .fl { display: flex; align-items: center; gap: 6px; font-size: 13px; min-width: 0; }
    #tab-alerts .fl > span:first-child { flex: 1; min-width: 0; color: var(--muted); }
    #tab-alerts .fl.set > span:first-child { color: light-dark(#2f743d, #a9f0b2); }
    #tab-alerts .ctl { display: inline-flex; gap: 4px; align-items: center; }
    #tab-alerts .ctl input[type=number] { width: 64px; padding: 3px 5px; }
    #tab-alerts .ctl select, #tab-alerts .ctl input:not([type]) { max-width: 170px; padding: 3px 5px; }
    #tab-alerts .sg { border: 1px solid rgba(76,141,255,.5); border-radius: 8px; padding: 6px 8px; margin: 6px 0; background: rgba(76,141,255,.06); }
    #tab-alerts .sg-not { border-color: rgba(240,82,82,.6); background: rgba(240,82,82,.06); }
    #tab-alerts .sg-count, #tab-alerts .sg-weight, #tab-alerts .sg-weight2 { border-color: rgba(176,108,245,.6); background: rgba(176,108,245,.06); }
    #tab-alerts .sg-h { display: flex; gap: 6px; align-items: center; margin-bottom: 4px; }
    #tab-alerts .sg-h input[type=number] { width: 64px; padding: 3px 5px; }
    #tab-alerts .st { display: flex; align-items: center; gap: 6px; padding: 3px 0; border-bottom: 1px dashed light-dark(rgb(var(--shade) / .06), rgba(255,255,255,.06)); font-size: 13px; }
    #tab-alerts .st.off .txt { opacity: .45; text-decoration: line-through; }
    #tab-alerts .st .txt { flex: 1; min-width: 0; }
    #tab-alerts .x { background: transparent; border: 0; color: light-dark(#9c4245, #ff9a9a); padding: 2px; cursor: pointer; }
    #tab-alerts .sadd { margin-top: 6px; }
    #tab-alerts .sadd input { padding: 5px 8px 5px 32px; font-size: 13px; }
    #tab-alerts .al-foot { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 4px; }`;
  // zhTW: 歷史紀錄面板（只有擴充功能模式有資料）
  style.textContent += `
    #alHist { width: min(920px, 94vw); max-height: 90vh; overflow-y: auto; }
    #alHist .ah-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
    #alHist .ah-head h3 { margin: 0; display: flex; align-items: center; gap: 6px; }
    #alHist .ah-sum { display: flex; gap: 8px; flex-wrap: wrap; margin: 6px 0 10px; }
    #alHist .ah-chart { position: relative; border: 1px solid var(--line); border-radius: 8px; background: light-dark(rgb(255 255 255 / .55), rgba(0,0,0,.22)); padding: 6px; }
    #alHist .ah-chart svg { display: block; width: 100%; height: auto; }
    #alHist .ah-tip { position: absolute; pointer-events: none; background: light-dark(var(--paper), #1d1912); border: 1px solid var(--gold-dim); border-radius: 6px; padding: 5px 8px; font-size: 12px; white-space: nowrap; box-shadow: 0 4px 12px light-dark(rgb(var(--shade) / 0.17), rgba(0,0,0,.5)); }
    #alHist .ah-legend { display: flex; gap: 14px; font-size: 12px; color: var(--muted); margin: 4px 2px 0; }
    #alHist .ah-legend i { display: inline-block; width: 14px; height: 3px; vertical-align: middle; margin-right: 4px; }
    #alHist table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 6px; }
    #alHist th, #alHist td { text-align: left; padding: 4px 6px; border-bottom: 1px dashed light-dark(rgb(var(--shade) / .08), rgba(255,255,255,.08)); }
    #alHist th { color: var(--muted); font-weight: normal; }
    #alHist tr.gone td { opacity: .6; }
    #alHist .ah-note { font-size: 12px; color: var(--muted); margin: 4px 0; }
    #tab-alerts .chip.purple { color: light-dark(#745097, #d6b0ff); border-color: var(--al-purple); background: rgba(176,108,245,.15); }
    #alHist .ah-empty { text-align: center; padding: 28px 0; color: var(--muted); }
  `;
  document.head.appendChild(style);

  const tabBtn = document.createElement('button');
  tabBtn.className = 'tab tab-right';
  tabBtn.dataset.tab = TAB;
  tabBtn.textContent = '市集提醒';
  const tabs = $('tabs');
  const boss = tabs.querySelector('[data-tab="bossdrops"]');
  tabs.insertBefore(tabBtn, boss || null);
  // 沒開 Build 也能用：app.js 會把其他頁籤停用，這裡維持可按
  new MutationObserver(() => { if (tabBtn.disabled) tabBtn.disabled = false; }).observe(tabBtn, { attributes: true, attributeFilter: ['disabled'] });

  const page = document.createElement('section');
  page.id = 'tab-' + TAB;
  page.className = 'page';
  page.hidden = true;
  page.innerHTML = `
    <div class="page-head"><h2>${ico('bell')} 市集上架提醒</h2>
      <span class="muted small">有人上架符合的物品，Chrome 會跳通知（網頁關掉也會）。</span></div>
    <div class="al-layout">
      <div class="al-box">
        <h3>${ico('bell')} 新增提醒</h3>
        <div class="al-pick">${ico('search')}<input id="alSearch" placeholder="搜尋道具名稱：熾熱之邀、神聖石、傳奇名稱…" autocomplete="off"><div id="alSugg" class="al-sugg" hidden></div></div>
        <div class="al-or">或貼上物品文字／台服市集網址</div>
        <textarea id="alPaste" rows="2" placeholder="遊戲裡 Ctrl+C 的物品文字、裝備頁「複製物品文字」，或 https://pathofexile.tw/trade/search/…"></textarea>
        <div id="alParsed" class="muted small"></div>
        <div id="alForm" hidden>
          <div class="al-card"><span id="alIcon"></span><div><div id="alName" class="ttl"></div><div id="alSub" class="muted small"></div></div></div>
          <div id="alMarket" class="al-market" hidden></div>
          <div id="alBase" class="al-row"></div>
          <div id="alModsWrap">
            <div class="al-head"><span></span><span>詞綴</span><span>最小</span><span>最大</span></div>
            <div id="alMods" class="al-mods"></div>
          </div>
        </div>
        <div id="alFilterWrap" class="al-filters">
          <h4>${ico('box')} 篩選條件<span class="grow"></span><button type="button" class="btn gray" id="alPanelClear">清除篩選</button></h4>
          <div id="alFilters"></div>
          <h4>${ico('list')} 屬性篩選</h4>
          <div id="alStats"></div>
        </div>
        <div class="al-opts">
          <label>${ico('tag')} 價格上限</label>
          <div class="al-price">
            <input id="alPrice" type="number" min="0" step="any" placeholder="不限">
            <span id="alCurPills" class="pills"></span>
            <span id="alPriceDiv" class="muted small"></span>
          </div>
          <label>${ico('flag')} 聯盟</label>
          <div><select id="alLeague" class="al-hidden"><option>讀取中…</option></select><span class="pills" data-for="alLeague"></span></div>
          <label>${ico('box')} 上架方式</label>
          <div><select id="alStatus" class="al-hidden"><option value="available">即刻購買與線上</option><option value="securable">即刻購買</option><option value="any">全部</option></select><span class="pills green" data-for="alStatus"></span></div>
          <label>${ico('edit')} 提醒名稱</label>
          <div><input id="alLabel" maxlength="40"></div>
        </div>
        <button id="alAdd" class="big" disabled>${ico('bell')} 加入提醒</button>
        <div id="alFreq" class="muted small" style="text-align:center;margin-top:6px"></div>
      </div>
      <div class="al-box">
        <h3>${ico('list')} 我的提醒<span class="grow"></span><span id="alCount" class="muted small"></span></h3>
        <div id="alInfo" class="al-foot"></div>
        <div id="alList"></div>
        <div class="al-row"><button id="alTest" class="btn amber">${ico('test')} 測試通知</button><span class="grow"></span><button id="alStopAll" class="btn red">${ico('stop')} 停止全部通知</button></div>
      </div>
    </div>`;
  $('main').appendChild(page);

  // cur：{ kind: 'item', item }、{ kind: 'url', league, query } 或 { kind: 'name', type, name, disc, cat }
  let cur = null;

  function setCard(icon, title, sub) {
    $('alIcon').innerHTML = iconUrl(icon) ? `<img src="${esc(iconUrl(icon))}" alt="">` : '';
    $('alName').textContent = title;
    $('alSub').textContent = sub || '';
  }

  function renderItem(it) {
    setCard(null, [it.name, it.baseName].filter((x, i, a) => x && a.indexOf(x) === i).join('・'), [it.categoryLabel, it.ilvl ? '物品等級 ' + it.ilvl : ''].filter(Boolean).join('・'));
    $('alLabel').value = it.uniqueName || it.name || it.baseName || '市集提醒';
    const base = [];
    if (it.uniqueName) base.push(`<label><input type="checkbox" id="alUseName" checked> 傳奇「${esc(it.uniqueName)}」</label>`);
    if (it.baseName) base.push(`<label><input type="checkbox" id="alUseBase"${it.uniqueName ? ' checked' : ''}> 底材「${esc(it.baseName)}」</label>`);
    if (it.category) base.push(`<label><input type="checkbox" id="alUseCat"${it.uniqueName ? '' : ' checked'}> 種類「${esc(it.categoryLabel || it.category)}」</label>`);
    $('alBase').innerHTML = base.join('');
    const rows = [];
    it.defences.forEach((d, i) => rows.push(`<div class="al-mod"><input type="checkbox" data-def="${i}"><span>${esc(d.label)} ${d.value}</span>
      <input type="number" data-defmin="${i}" value="${d.value}"><span></span></div>`));
    it.mods.forEach((m, i) => {
      const can = m.tradeIds.length > 0;
      const hasNum = m.option === undefined && m.value !== undefined && m.value !== null;
      rows.push(`<div class="al-mod${can ? '' : ' nomatch'}" title="${can ? '' : '市集沒有這個詞綴，不能搜尋'}">
        <input type="checkbox" data-mod="${i}"${can ? '' : ' disabled'}>
        <span>${m.kind ? `<span class="kind">${esc(m.kind)}</span>` : ''}${esc(m.text)}</span>
        ${hasNum ? `<input type="number" data-min="${i}" value="${m.value}" step="any">` : '<span></span>'}
        ${hasNum ? `<input type="number" data-max="${i}" step="any">` : '<span></span>'}</div>`);
    });
    $('alMods').innerHTML = rows.join('') || '<div class="muted small">這件物品沒有可以搜尋的詞綴。</div>';
    $('alModsWrap').hidden = false;
    $('alForm').hidden = false;
  }

  function renderUrl(r) {
    const q = r.query;
    const n = (q.stats || []).reduce((a, g) => a + ((g.filters || []).length), 0);
    const what = [q.name, q.type].filter(Boolean).join('・') || '（不限物品名稱）';
    panelFromQuery(q);
    const nf = Object.keys(pf.f).reduce((a, g) => a + panelCount(g), 0);
    cur.base = {};
    if (q.name) cur.base.name = q.name;
    if (q.type) cur.base.type = q.type;
    setCard(null, `市集搜尋：${what}`, `已載入 ${nf} 個篩選、${n} 個屬性條件，可以在下面直接修改`);
    $('alBase').innerHTML = '';
    if (!pf.stats.length) pf.stats.push({ type: 'and', value: {}, filters: [] });
    renderPanel();
    $('alModsWrap').hidden = true;
    $('alForm').hidden = false;
    $('alLabel').value = q.name || q.type || '市集搜尋';
    const leagueSel = $('alLeague');
    if (![...leagueSel.options].some((o) => o.value === r.league)) leagueSel.insertAdjacentHTML('afterbegin', `<option>${esc(r.league)}</option>`);
    leagueSel.value = r.league;
    if (q.status && ['available', 'securable', 'any'].includes(q.status.option)) $('alStatus').value = q.status.option;
    const qp = q.filters && q.filters.trade_filters && q.filters.trade_filters.filters && q.filters.trade_filters.filters.price;
    if (qp && CUR_NAME[qp.option]) setCur(qp.option);
    if (qp && CUR_NAME[qp.option] && qp.max !== undefined) $('alPrice').value = String(qp.max);
    syncPills();
  }

  // 價格：只算標價為所選通貨（混沌石／神聖石）的上架（市集 price.option = chaos/divine，不換算等值）
  const CUR_NAME = { chaos: '混沌石', divine: '神聖石' };
  let curSel = 'chaos';
  const curCode = () => curSel;
  function curPills(box, code) {
    box.innerHTML = Object.keys(CUR_NAME).map((c) => `<button type="button" class="pill${c === code ? ' on' : ''}" data-cur="${c}" title="只算用${CUR_NAME[c]}標價的">${coinImg(c)}${CUR_NAME[c]}</button>`).join('');
  }
  function setCur(code) {
    curSel = CUR_NAME[code] ? code : 'chaos';
    curPills($('alCurPills'), curSel);
  }
  // 把價格條件放進 query（max 空＝只限通貨不限價格；code 為 null＝拿掉價格條件）
  function priceQuery(q, code, max) {
    const filters = { ...(q.filters || {}) };
    const tf = { ...((filters.trade_filters && filters.trade_filters.filters) || {}) };
    if (code) {
      const price = { ...(tf.price || {}), option: code };
      delete price.max;
      if (max !== undefined && max !== null) price.max = max;
      tf.price = price;
    } else delete tf.price;
    if (Object.keys(tf).length) filters.trade_filters = { ...(filters.trade_filters || {}), filters: tf };
    else delete filters.trade_filters;
    const out = { ...q, filters };
    if (!Object.keys(filters).length) delete out.filters;
    return out;
  }
  const curOnly = (q, max) => priceQuery(q, curCode(), max);
  const priceVal = () => ($('alPrice').value === '' ? NaN : +$('alPrice').value);
  // 價格上限（沒填就不限幣別、不限價格）
  function withPrice(q) {
    const max = priceVal();
    if (!Number.isFinite(max) || max <= 0) return q;
    return curOnly(q, max);
  }

  // 下拉選單換成按鈕（select 藏起來，值還是存在 select）
  function syncPills() {
    page.querySelectorAll('.pills[data-for]').forEach((box) => {
      const sel = $(box.dataset.for);
      box.innerHTML = [...sel.options].map((o) => `<button type="button" class="pill${o.value === sel.value ? ' on' : ''}" data-v="${esc(o.value)}">${esc(o.textContent)}</button>`).join('');
    });
  }
  page.addEventListener('click', (e) => {
    const b = e.target.closest('.pills[data-for] .pill');
    if (!b) return;
    const sel = $(b.parentElement.dataset.for);
    if (sel.value === b.dataset.v) return;
    sel.value = b.dataset.v;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    syncPills();
  });

  // 勾選的條件 → 台服市集 query（格式同 pathofexile.tw/trade）
  function buildQuery() {
    return withPrice(panelQuery(baseQuery()));
  }
  function baseQuery() {
    if (!cur || cur.kind === 'filters') return { status: { option: $('alStatus').value } };
    if (cur.kind === 'url') return { status: { option: $('alStatus').value }, ...cur.base };
    if (cur && cur.kind === 'name') {
      const q = { status: { option: $('alStatus').value }, type: cur.disc ? { option: cur.type, discriminator: cur.disc } : cur.type };
      if (cur.name) q.name = cur.name;
      return q;
    }
    const it = cur.item;
    const q = { status: { option: $('alStatus').value }, stats: [{ type: 'and', filters: [] }], filters: {} };
    const useName = $('alUseName') && $('alUseName').checked;
    if (useName) q.name = it.uniqueName;
    if (($('alUseBase') && $('alUseBase').checked) || useName) q.type = it.baseName;
    if ($('alUseCat') && $('alUseCat').checked) q.filters.type_filters = { filters: { category: { option: it.category } } };
    if (it.foulborn && useName) q.filters.misc_filters = { filters: { foulborn_item: { option: 'true' } } };
    const num = (el) => (el && el.value !== '' && Number.isFinite(+el.value) ? +el.value : undefined);
    page.querySelectorAll('[data-mod]:checked').forEach((cb) => {
      const i = +cb.dataset.mod;
      const m = it.mods[i];
      const filter = (id) => {
        const f = { id };
        if (m.option !== undefined) {
          f.value = /timeless/.test(id) ? { min: m.option, max: m.option } : { option: m.option };
        } else {
          let min = num(page.querySelector(`[data-min="${i}"]`));
          let max = num(page.querySelector(`[data-max="${i}"]`));
          if (m.invert) [min, max] = [max === undefined ? undefined : -max, min === undefined ? undefined : -min];
          const v = {};
          if (min !== undefined) v.min = min;
          if (max !== undefined) v.max = max;
          if (Object.keys(v).length) f.value = v;
        }
        return f;
      };
      if (m.tradeIds.length === 1) q.stats[0].filters.push(filter(m.tradeIds[0]));
      else q.stats.push({ type: 'count', value: { min: 1 }, filters: m.tradeIds.map(filter) });
    });
    const armour = {};
    page.querySelectorAll('[data-def]:checked').forEach((cb) => {
      const i = +cb.dataset.def;
      const min = num(page.querySelector(`[data-defmin="${i}"]`));
      if (min !== undefined) armour[it.defences[i].tradeKey] = { min };
    });
    if (Object.keys(armour).length) q.filters.armour_filters = { filters: armour };
    if (!Object.keys(q.filters).length) delete q.filters;
    return q;
  }

  // ---------- 道具名稱清單 ----------
  let items = null; // [{ cat, type, name, disc, text }]
  async function loadItems() {
    if (items) return items;
    const r = await api('GET', '/trade/items');
    items = r.items.map(([cat, type, name, disc, icon]) => ({ cat: r.cats[cat] || cat, type, name: name || null, disc: disc || null, icon: icon || null, text: name ? name + ' ' + type : type }));
    for (const [c, n] of [['chaos', '混沌石'], ['divine', '神聖石']]) {
      const it = items.find((x) => x.type === n && !x.name && iconUrl(x.icon));
      if (it) COIN[c] = iconUrl(it.icon);
    }
    return items;
  }
  let sugg = [];
  let suggOn = 0;
  function showSugg() {
    const box = $('alSugg');
    box.hidden = !sugg.length;
    box.innerHTML = sugg.map((it, i) => `<div data-i="${i}" class="${i === suggOn ? 'on' : ''}">${iconUrl(it.icon) ? `<img class="ic" src="${esc(iconUrl(it.icon))}" alt="">` : '<span class="ic-blank"></span>'}<span>${esc(it.name ? it.name + '・' + it.type : it.type)}<span class="cat">${esc(it.cat)}</span></span></div>`).join('');
  }
  async function search() {
    const q = $('alSearch').value.trim();
    if (!q) { sugg = []; showSugg(); return; }
    let list;
    try { list = await loadItems(); } catch (e) { $('alParsed').innerHTML = `<span class="al-err">讀不到道具清單：${esc(e.message)}</span>`; return; }
    if ($('alSearch').value.trim() !== q) return;
    const starts = [];
    const has = [];
    for (const it of list) {
      if ((it.name || '').startsWith(q) || it.type.startsWith(q)) starts.push(it);
      else if (it.text.includes(q)) has.push(it);
      if (starts.length >= 40) break;
    }
    sugg = starts.concat(has).slice(0, 40);
    suggOn = 0;
    showSugg();
  }
  function resetPrice() {
    $('alPrice').value = '';
    $('alPriceDiv').textContent = '';
  }
  function pick(it) {
    resetPrice();
    market = null;
    $('alSearch').value = it.name ? it.name + '・' + it.type : it.type;
    sugg = [];
    showSugg();
    $('alPaste').value = '';
    ++parseToken;
    cur = { kind: 'name', ...it };
    setCard(it.icon, $('alSearch').value, it.cat);
    $('alBase').innerHTML = '';
    $('alModsWrap').hidden = true;
    $('alForm').hidden = false;
    $('alParsed').textContent = '';
    $('alLabel').value = it.name || it.type;
    $('alAdd').disabled = false;
    lookup();
  }
  let searchTimer = null;
  $('alSearch').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(search, 150); });
  $('alSearch').addEventListener('focus', () => { loadItems().catch(() => {}); });
  $('alSearch').addEventListener('keydown', (e) => {
    if ($('alSugg').hidden) return;
    if (e.key === 'ArrowDown') { suggOn = Math.min(sugg.length - 1, suggOn + 1); showSugg(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { suggOn = Math.max(0, suggOn - 1); showSugg(); e.preventDefault(); }
    else if (e.key === 'Enter' && sugg[suggOn]) { pick(sugg[suggOn]); e.preventDefault(); }
    else if (e.key === 'Escape') { sugg = []; showSugg(); }
  });
  $('alSugg').addEventListener('mousedown', (e) => {
    const d = e.target.closest('[data-i]');
    if (d) { e.preventDefault(); pick(sugg[+d.dataset.i]); }
  });
  $('alSearch').addEventListener('blur', () => setTimeout(() => { sugg = []; showSugg(); }, 150));

  // ---------- 完整篩選（跟台服市集網站一樣；選項與中文名稱讀市集自己的 data/filters、data/stats） ----------
  let tdata = null; // { groups: filters 群組, stats: [{ id, text, label, option }], byId: Map }
  let tdataLoading = null;
  const pf = { f: {}, stats: [] }; // f[群組][篩選] = 值；stats = [{ type, value, filters: [{ id, value, disabled }] }]
  const STAT_TYPES = { and: '且', not: '非', if: '若', count: '計數', weight: '加權總和', weight2: '加權總和 v2' };
  const SKIP_F = { status_filters: true }; // 上架方式用上面的按鈕
  const SKIP_FIELD = { 'trade_filters.price': true }; // 價格用上面的價格上限
  function loadTradeData() {
    if (tdata) return Promise.resolve(tdata);
    if (!tdataLoading) {
      tdataLoading = api('GET', '/trade/data').then((r) => {
        const stats = [];
        r.stats.forEach((g) => g.entries.forEach((e) => stats.push({ id: e.id, text: e.text, label: g.label, option: e.option && e.option.options, key: e.text.replace(/#/g, '').toLowerCase() })));
        tdata = { groups: r.filters, stats, byId: new Map(stats.map((s) => [s.id, s])) };
        return tdata;
      }).catch((e) => { tdataLoading = null; throw e; });
    }
    return tdataLoading;
  }
  const hasVal = (v) => v && Object.keys(v).some((k) => v[k] !== undefined && v[k] !== '' && v[k] !== null);
  const panelCount = (g) => Object.values(pf.f[g] || {}).filter(hasVal).length;
  const panelAny = () => Object.keys(pf.f).some((g) => panelCount(g)) || pf.stats.some((s) => s.filters.length);
  function panelQuery(q) {
    const out = { ...q, filters: { ...(q.filters || {}) } };
    for (const g of Object.keys(pf.f)) {
      const vals = {};
      for (const [k, v] of Object.entries(pf.f[g])) if (hasVal(v)) vals[k] = v;
      if (Object.keys(vals).length) out.filters[g] = { filters: { ...((out.filters[g] && out.filters[g].filters) || {}), ...vals } };
    }
    if (!Object.keys(out.filters).length) delete out.filters;
    const groups = pf.stats.filter((s) => s.filters.length).map((s) => {
      const o = { type: s.type, filters: s.filters.map((f) => ({ id: f.id, ...(hasVal(f.value) ? { value: f.value } : {}), ...(f.disabled ? { disabled: true } : {}) })) };
      if ((s.type === 'count' || s.type.startsWith('weight')) && hasVal(s.value)) o.value = s.value;
      return o;
    });
    if (groups.length) out.stats = (q.stats || []).filter((g) => g.filters && g.filters.length).concat(groups);
    return out;
  }
  // 市集網址的條件 → 面板（價格、上架方式、名稱另外處理）
  function panelFromQuery(q) {
    pf.f = {};
    for (const [g, v] of Object.entries(q.filters || {})) {
      if (SKIP_F[g] || !v || !v.filters) continue;
      for (const [k, val] of Object.entries(v.filters)) if (!SKIP_FIELD[g + '.' + k]) (pf.f[g] = pf.f[g] || {})[k] = { ...val };
    }
    pf.stats = (q.stats || []).filter((s) => s.filters && s.filters.length).map((s) => ({ type: s.type || 'and', value: s.value ? { ...s.value } : {}, filters: s.filters.map((f) => ({ id: f.id, value: f.value ? { ...f.value } : {}, disabled: !!f.disabled })) }));
  }
  function panelClear() { pf.f = {}; pf.stats = []; renderPanel(); }

  const numIn = (attrs, v, ph) => `<input type="number" step="any" ${attrs} value="${v === undefined || v === null ? '' : esc(v)}" placeholder="${ph}">`;
  const optSel = (attrs, opts, v) => `<select ${attrs}>${opts.map((o) => `<option value="${esc(o.id === null ? '' : JSON.stringify(o.id))}"${(v === undefined ? o.id === null : JSON.stringify(o.id) === JSON.stringify(v)) ? ' selected' : ''}>${esc(o.text)}</option>`).join('')}</select>`;
  function renderPanel() {
    const box = $('alFilters');
    if (!tdata) { box.innerHTML = '<div class="muted small">讀取市集篩選項目中…</div>'; $('alStats').innerHTML = ''; return; }
    box.innerHTML = tdata.groups.filter((g) => !SKIP_F[g.id]).map((g) => {
      const n = panelCount(g.id);
      const open = box.dataset['open_' + g.id] === '1';
      const fields = g.filters.filter((f) => !SKIP_FIELD[g.id + '.' + f.id]).map((f) => {
        const v = (pf.f[g.id] || {})[f.id] || {};
        const a = (k) => `data-g="${g.id}" data-f="${f.id}" data-k="${k}"`;
        let ctl = '';
        if (f.option && f.option.options && f.option.options.length) ctl += optSel(a('option'), f.option.options, v.option);
        else if (f.option) ctl += `<input ${a('option')} placeholder="輸入名稱" value="${esc(v.option || '')}">`;
        if (f.input) ctl += `<input ${a('input')} placeholder="${esc(f.input.placeholder || '')}" value="${esc(v.input || '')}">`;
        if (f.minMax) ctl += numIn(a('min'), v.min, '最小') + numIn(a('max'), v.max, '最大');
        return `<div class="fl${hasVal(v) ? ' set' : ''}"><span>${esc(f.text || f.id)}</span><span class="ctl">${ctl}</span></div>`;
      }).join('');
      return `<div class="fg${n ? ' has' : ''}"><div class="fg-h" data-open="${g.id}">${esc(g.title || g.id)}${n ? `<span class="chip green">${n}</span>` : ''}<span class="grow"></span><span class="arrow">${open ? '▾' : '▸'}</span></div>
        <div class="fg-b"${open ? '' : ' hidden'}>${fields}</div></div>`;
    }).join('');
    renderStats();
  }
  function renderStats() {
    const box = $('alStats');
    box.innerHTML = pf.stats.map((s, gi) => {
      const weighted = s.type.startsWith('weight');
      const rows = s.filters.map((f, fi) => {
        const e = tdata.byId.get(f.id) || { text: f.id, label: '' };
        const a = (k) => `data-sg="${gi}" data-sf="${fi}" data-k="${k}"`;
        const v = f.value || {};
        const ctl = e.option ? optSel(a('option'), [{ id: null, text: '任何' }, ...e.option], v.option)
          : numIn(a('min'), v.min, '最小') + numIn(a('max'), v.max, '最大');
        return `<div class="st${f.disabled ? ' off' : ''}"><input type="checkbox" ${a('on')}${f.disabled ? '' : ' checked'} title="勾掉＝暫時不用">
          <span class="txt"><span class="chip gray">${esc(e.label)}</span> ${esc(e.text)}</span>
          <span class="ctl">${ctl}${weighted ? numIn(a('weight'), v.weight, '權重') : ''}</span>
          <button type="button" class="x" data-sdel="${gi}:${fi}" title="移除">${ico('x')}</button></div>`;
      }).join('');
      const gv = s.value || {};
      const ga = (k) => `data-sg="${gi}" data-k="${k}"`;
      return `<div class="sg sg-${s.type}"><div class="sg-h">
          <select ${ga('type')}>${Object.entries(STAT_TYPES).map(([k, t]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${t}</option>`).join('')}</select>
          ${s.type === 'count' || weighted ? numIn(ga('gmin'), gv.min, '最小') + numIn(ga('gmax'), gv.max, '最大') : ''}
          <span class="grow"></span><button type="button" class="x" data-sgdel="${gi}" title="移除這組">${ico('trash')}</button></div>
        ${rows}
        <div class="al-pick sadd">${ico('search')}<input data-sadd="${gi}" placeholder="新增屬性篩選：輸入中文，例如 有房間、最大生命…" autocomplete="off"><div class="al-sugg" data-ssugg="${gi}" hidden></div></div></div>`;
    }).join('') + `<button type="button" class="btn green" id="alStatGroup">＋ 新增屬性組</button>`;
  }
  function panelChanged() {
    if (!cur && panelAny()) {
      cur = { kind: 'filters' };
      setCard(null, '市集搜尋（只用篩選條件）', '');
      $('alBase').innerHTML = '';
      $('alModsWrap').hidden = true;
      $('alForm').hidden = false;
      $('alLabel').value = $('alLabel').value || '市集搜尋';
    }
    $('alAdd').disabled = !cur;
    lookupSoon();
  }
  const parseOpt = (s) => (s === '' ? undefined : JSON.parse(s));
  const setNum = (obj, k, s) => { if (s === '' || !Number.isFinite(+s)) delete obj[k]; else obj[k] = +s; };
  function onPanelInput(e) {
    const t = e.target;
    if (t.dataset.g) {
      const g = (pf.f[t.dataset.g] = pf.f[t.dataset.g] || {});
      const v = (g[t.dataset.f] = g[t.dataset.f] || {});
      const k = t.dataset.k;
      if (k === 'option') { const o = t.tagName === 'SELECT' ? parseOpt(t.value) : (t.value.trim() || undefined); if (o === undefined) delete v.option; else v.option = o; }
      else if (k === 'input') { if (t.value.trim()) v.input = t.value.trim(); else delete v.input; }
      else setNum(v, k, t.value);
      if (!hasVal(v)) delete g[t.dataset.f];
      const fg = t.closest('.fg');
      const n = panelCount(t.dataset.g);
      fg.classList.toggle('has', !!n);
      t.closest('.fl').classList.toggle('set', hasVal(v));
      const chip = fg.querySelector('.fg-h .chip');
      if (n && !chip) fg.querySelector('.fg-h .grow').insertAdjacentHTML('beforebegin', `<span class="chip green">${n}</span>`);
      else if (chip) { if (n) chip.textContent = n; else chip.remove(); }
      panelChanged();
    } else if (t.dataset.sg !== undefined && t.dataset.k) {
      const s = pf.stats[+t.dataset.sg];
      const k = t.dataset.k;
      if (k === 'type') { s.type = t.value; renderStats(); }
      else if (k === 'gmin' || k === 'gmax') { s.value = s.value || {}; setNum(s.value, k.slice(1), t.value); }
      else {
        const f = s.filters[+t.dataset.sf];
        f.value = f.value || {};
        if (k === 'on') { f.disabled = !t.checked; t.closest('.st').classList.toggle('off', f.disabled); }
        else if (k === 'option') { const o = parseOpt(t.value); if (o === undefined) delete f.value.option; else f.value.option = o; }
        else setNum(f.value, k, t.value);
      }
      panelChanged();
    }
  }
  let statSugg = { gi: -1, list: [], on: 0 };
  function showStatSugg() {
    page.querySelectorAll('[data-ssugg]').forEach((b) => {
      const mine = +b.dataset.ssugg === statSugg.gi && statSugg.list.length;
      b.hidden = !mine;
      b.innerHTML = mine ? statSugg.list.map((e, i) => `<div data-si="${i}" class="${i === statSugg.on ? 'on' : ''}"><span class="chip gray">${esc(e.label)}</span><span>${esc(e.text)}</span></div>`).join('') : '';
    });
  }
  function searchStats(gi, text) {
    const terms = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    statSugg = { gi, on: 0, list: terms.length ? tdata.stats.filter((e) => terms.every((t) => e.key.includes(t))).slice(0, 40) : [] };
    showStatSugg();
  }
  function addStat(gi, e) {
    pf.stats[gi].filters.push({ id: e.id, value: {}, disabled: false });
    statSugg = { gi: -1, list: [], on: 0 };
    renderStats();
    const inp = page.querySelector(`[data-sadd="${gi}"]`);
    if (inp) inp.focus();
    panelChanged();
  }
  function setupPanel() {
    const wrap = $('alFilterWrap');
    wrap.addEventListener('input', (e) => {
      if (e.target.dataset.sadd !== undefined) { searchStats(+e.target.dataset.sadd, e.target.value); return; }
      if (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') onPanelInput(e);
    });
    wrap.addEventListener('change', (e) => { if (e.target.dataset.sadd === undefined && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) onPanelInput(e); });
    wrap.addEventListener('keydown', (e) => {
      if (e.target.dataset.sadd === undefined || !statSugg.list.length) return;
      if (e.key === 'ArrowDown') { statSugg.on = Math.min(statSugg.list.length - 1, statSugg.on + 1); showStatSugg(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { statSugg.on = Math.max(0, statSugg.on - 1); showStatSugg(); e.preventDefault(); }
      else if (e.key === 'Enter') { addStat(statSugg.gi, statSugg.list[statSugg.on]); e.preventDefault(); }
      else if (e.key === 'Escape') { statSugg.list = []; showStatSugg(); }
    });
    wrap.addEventListener('mousedown', (e) => {
      const d = e.target.closest('[data-si]');
      if (d) { e.preventDefault(); addStat(statSugg.gi, statSugg.list[+d.dataset.si]); }
    });
    wrap.addEventListener('focusout', (e) => { if (e.target.dataset.sadd !== undefined) setTimeout(() => { statSugg.list = []; showStatSugg(); }, 150); });
    wrap.addEventListener('click', (e) => {
      const h = e.target.closest('[data-open]');
      if (h) {
        const box = $('alFilters');
        const k = 'open_' + h.dataset.open;
        box.dataset[k] = box.dataset[k] === '1' ? '0' : '1';
        const b = h.nextElementSibling;
        b.hidden = box.dataset[k] !== '1';
        h.querySelector('.arrow').textContent = b.hidden ? '▸' : '▾';
        return;
      }
      if (e.target.closest('#alStatGroup')) { pf.stats.push({ type: 'and', value: {}, filters: [] }); renderStats(); return; }
      const gd = e.target.closest('[data-sgdel]');
      if (gd) { pf.stats.splice(+gd.dataset.sgdel, 1); renderStats(); panelChanged(); return; }
      const sd = e.target.closest('[data-sdel]');
      if (sd) { const [gi, fi] = sd.dataset.sdel.split(':').map(Number); pf.stats[gi].filters.splice(fi, 1); renderStats(); panelChanged(); return; }
      if (e.target.closest('#alPanelClear')) { panelClear(); panelChanged(); }
    });
  }
  function ensurePanel() {
    if (!pf.stats.length) pf.stats.push({ type: 'and', value: {}, filters: [] });
    renderPanel();
    loadTradeData().then(() => renderPanel()).catch((e) => { $('alFilters').innerHTML = `<div class="al-err small">讀不到市集篩選項目：${esc(e.message)}${extOn() ? '' : '（完整篩選需要裝 Chrome 擴充功能，或等提醒服務更新）'}</div>`; });
  }

  // ---------- 目前市集價格（查最便宜的 10 件） ----------
  let market = null; // { total, url, divine, listings }
  let lookupToken = 0;
  let lookupTimer = null;
  function lookupSoon() { clearTimeout(lookupTimer); lookupTimer = setTimeout(lookup, 1200); }
  let lastLookup = 0;
  async function lookup() {
    if (!cur) return;
    const token = ++lookupToken;
    clearTimeout(lookupTimer);
    const box = $('alMarket');
    box.hidden = false;
    if (cur.kind === 'item' && !panelAny() && !page.querySelector('#alMods [data-mod]:checked, #alMods [data-def]:checked') && !($('alUseName') && $('alUseName').checked) && !($('alUseBase') && $('alUseBase').checked)) {
      box.innerHTML = '<span class="muted small">勾選詞綴（或底材）後，這裡會顯示市集目前的價格。</span>';
      return;
    }
    box.innerHTML = '<span class="muted small">查詢市集目前價格中…</span>';
    const wait = lastLookup + 5500 - Date.now(); // 提醒服務限制同一人 5 秒查一次
    if (wait > 0) { lookupTimer = setTimeout(lookup, wait); return; }
    lastLookup = Date.now();
    try {
      const r = await api('POST', '/trade/preview', { league: $('alLeague').value, query: curOnly(panelQuery(baseQuery())) });
      if (token !== lookupToken) return;
      market = { ...r, cur: curCode() };
      renderMarket();
      const icon = (r.listings.find((l) => l.icon) || {}).icon;
      if (icon && !$('alIcon').innerHTML) $('alIcon').innerHTML = `<img src="${esc(icon)}" alt="">`;
      setupPrice(cur.kind === 'name'); // 選道具時預設填最便宜那件；貼物品/網址時不自動填
    } catch (e) {
      if (token !== lookupToken) return;
      if (/太快/.test(e.message)) { lookupTimer = setTimeout(lookup, 5500); return; } // 等一下自動再查
      box.innerHTML = `<span class="muted small">查不到目前價格：${esc(e.message)}</span> <button type="button" id="alLookup">再查一次</button>`;
    }
  }
  const fmt = (n) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('zh-TW');
  function renderMarket() {
    const r = market;
    if (!r) return;
    const box = $('alMarket');
    const max = priceVal();
    const limit = Number.isFinite(max) && max > 0 ? max : null;
    const isCur = (l) => l.price && l.price.currency === r.cur;
    const under = limit === null ? null : r.listings.filter((l) => isCur(l) && l.price.amount <= limit).length;
    box.innerHTML = `<div class="mk-head"><h4 style="margin:0">${ico('chart')} 市集價格參考</h4>
        <span class="chip gold">${coinImg(r.cur)}用${CUR_NAME[r.cur]}標價的 ${r.total} 件</span>
        ${r.divine ? `<span class="chip gray">1 神聖石 ≈ ${r.divine} 混沌石</span>` : ''}
        ${under !== null ? `<span class="chip green">低於上限的 ${under} 件</span>` : ''}
        <span class="grow"></span>
        <a class="ib purple" href="${esc(r.url)}" target="_blank" rel="noopener" title="開市集">${ico('open')}</a>
        <button type="button" class="ib blue" id="alLookup" title="重新整理">${ico('refresh')}</button></div>` +
      (r.listings.length ? r.listings.map((l, i) => {
        const p = l.price;
        const price = p ? `<span class="price">${coinImg(p.currency)}${esc(COIN[p.currency] ? fmt(p.amount) + ' ' + CUR_NAME[p.currency] : l.priceText)}</span>` : `<span class="price">${esc(l.priceText)}</span>`;
        return `<div class="mk-row c${i % 4}${limit !== null && isCur(l) && p.amount <= limit ? ' under' : ''}${limit !== null && !(isCur(l) && p.amount <= limit) ? ' dim' : ''}">
        ${l.icon ? `<img class="ic" src="${esc(l.icon)}" alt="">` : '<span class="ic-blank"></span>'}
        <span>${esc(l.name)}${l.stack && l.stack > 1 ? ` <span class="muted">×${l.stack}</span>` : ''}${l.corrupted ? ' <span class="chip red">已汙染</span>' : ''}</span>
        ${price}<span class="eq">${l.chaos !== null && p && p.currency !== 'chaos' ? '≈' + fmt(l.chaos) + ' 混' : ''}</span></div>`;
      }).join('')
        : '<div class="al-empty">目前沒有人用這個通貨上架。</div>');
  }
  // 價格上限：選道具時預設填最便宜那件
  function setupPrice(autoOn) {
    const prices = (market ? market.listings : []).filter((l) => l.price && l.price.currency === market.cur).map((l) => l.price.amount).filter((x) => x > 0);
    if (prices.length && $('alPrice').value === '' && autoOn) $('alPrice').value = String(Math.min(...prices));
    syncPrice();
  }
  function syncPrice() {
    const v = priceVal();
    $('alPriceDiv').textContent = !(v > 0 && market && market.divine) ? '' : curCode() === 'divine' ? `≈ ${fmt(v * market.divine)} 混沌石` : `≈ ${fmt(v / market.divine)} 神聖石`;
    renderMarket();
  }
  $('alPrice').addEventListener('input', syncPrice);
  $('alMarket').addEventListener('click', (e) => { if (e.target.closest('#alLookup')) lookup(); });
  $('alCurPills').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cur]');
    if (!b || b.dataset.cur === curSel) return;
    setCur(b.dataset.cur);
    resetPrice();
    if (cur) lookupSoon();
  });
  setCur('chaos');
  $('alStatus').addEventListener('change', lookupSoon);
  $('alLeague').addEventListener('change', lookupSoon);
  page.addEventListener('change', (e) => { if (e.target.closest('#alMods, #alBase')) lookupSoon(); });

  let parseToken = 0;
  async function parse() {
    const text = $('alPaste').value.trim();
    if (text) $('alSearch').value = '';
    const token = ++parseToken;
    cur = null;
    market = null;
    $('alMarket').hidden = true;
    resetPrice();
    $('alAdd').disabled = true;
    $('alForm').hidden = true;
    if (!text) { $('alParsed').textContent = ''; if (panelAny()) panelChanged(); return; }
    try {
      const url = await decodeTradeUrl(text);
      if (token !== parseToken) return;
      if (url) {
        cur = { kind: 'url', ...url };
        renderUrl(url);
        $('alParsed').textContent = '';
      } else {
        const item = await App.call('tradealert.parse', { text });
        if (token !== parseToken) return;
        cur = { kind: 'item', item };
        renderItem(item);
        $('alParsed').innerHTML = item.failures.length
          ? `<span class="al-err">以下 ${item.failures.length} 行看不懂，會略過：<br>${item.failures.map(esc).join('<br>')}</span>` : '';
      }
      $('alAdd').disabled = false;
      lookup();
    } catch (e) {
      if (token !== parseToken) return;
      $('alParsed').innerHTML = `<span class="al-err">${esc(e.message)}</span>`;
    }
  }

  const when = (t) => (t ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '還沒查');

  let alerts = [];
  const every = (sec) => (sec < 90 ? `${Math.round(sec)} 秒` : `${Math.round(sec / 6) / 10} 分鐘`);
  const alertPrice = (a) => { const f = a.query && a.query.filters && a.query.filters.trade_filters && a.query.filters.trade_filters.filters; return f && f.price ? f.price : null; };
  function alertCard(a, i) {
    const p = alertPrice(a);
    const pc = p && CUR_NAME[p.option] ? p.option : null;
    const priceChip = p && p.max !== undefined ? `<span class="chip gold" title="只算用${CUR_NAME[pc] || '混沌石等值'}標價的">${coinImg(pc || 'chaos')}≤ ${fmt(p.max)}${pc ? '' : ' 等值'}</span>`
      : `<span class="chip gray">不限價格</span>`;
    // 外框顏色：綠＝監看中、金＝24 小時內有通知、灰＝已暫停、紅＝查詢失敗
    const kind = a.paused ? 'k-gray' : a.error ? 'k-red' : a.lastHit && Date.now() - a.lastHit < 86400e3 ? 'c3' : 'c0';
    const canPause = a.paused !== undefined;
    return `<div class="al-item ${kind}" data-id="${esc(a.id)}"><div class="top">
        ${a.icon ? `<img class="ic" src="${esc(a.icon)}" alt="">` : '<span class="ic-blank"></span>'}
        <div class="grow"><div class="nm">${esc(a.label)}</div>
          <div class="badges">${a.paused ? '<span class="chip gray">⏸ 已暫停</span>' : a.error ? `<span class="chip red" title="${esc(a.error)}">● 查詢失敗</span>` : '<span class="chip green">● 監看中</span>'}
            <span class="chip blue">✉ 已通知 ${a.hits} 件</span>
            ${a.total !== null ? `<span class="chip gray">目前 ${a.total} 件</span>` : ''}</div></div>
        ${priceChip}
        <div class="acts">
          ${canPause ? `<button class="ib amber" data-pause="${esc(a.id)}" data-on="${a.paused ? '0' : '1'}" title="${a.paused ? '恢復監看' : '暫停監看（不佔查詢次數）'}">${ico(a.paused ? 'play' : 'pause')}</button>` : ''}
          ${extOn() ? `<button class="ib amber" data-hist="${esc(a.id)}" title="歷史紀錄：價格走勢、在架數量、被買走的上架">${ico('history')}</button>` : `<span class="ib amber off" title="歷史紀錄需要安裝 RKSA 擴充功能">${ico('history')}</span>`}<!-- zhTW -->
          <button class="ib blue" data-edit="${esc(a.id)}" title="修改">${ico('edit')}</button>
          ${a.url ? `<a class="ib purple" href="${esc(a.url)}" target="_blank" rel="noopener" title="開市集">${ico('open')}</a>` : `<span class="ib purple off" title="還沒查過">${ico('open')}</span>`}
          <button class="ib red" data-del="${esc(a.id)}" title="刪除">${ico('trash')}</button></div></div>
      ${a.error ? `<div class="al-err small">查詢失敗：${esc(a.error)}</div>` : ''}
      <div class="meta">${esc(a.league)}・上次查詢 ${when(a.lastCheck)}${a.lastHit ? `・最近通知 ${when(a.lastHit)}` : ''}${a.expiresAt ? `・到期 ${when(a.expiresAt)}` : ''}</div>
      <div class="al-edit" hidden></div></div>`;
  }
  function openEdit(id) {
    const a = alerts.find((x) => x.id === id);
    const card = page.querySelector(`.al-item[data-id="${CSS.escape(id)}"]`);
    if (!a || !card) return;
    const box = card.querySelector('.al-edit');
    if (!box.hidden) { box.hidden = true; return; }
    if (!a.query) { App.toast('提醒服務還沒更新，暫時不能修改', true); return; }
    const p = alertPrice(a);
    const code = p && CUR_NAME[p.option] ? p.option : 'chaos';
    box.innerHTML = `<div class="al-opts">
        <label>${ico('tag')} 價格上限</label>
        <div class="al-price"><input type="number" min="0" step="any" placeholder="不限" data-f="max" value="${p && p.max !== undefined ? esc(p.max) : ''}"><span class="pills" data-f="cur"></span></div>
        <label>${ico('edit')} 提醒名稱</label><div><input data-f="label" maxlength="40" value="${esc(a.label)}" style="width:200px"></div>
      </div>
      <div class="al-row"><span class="muted small">${extOn() ? '' : '儲存後重新起算 14 天；'}改了條件，現在已上架的不會再通知。</span><span class="grow"></span>
        <button class="btn gray" data-cancel>取消</button><button class="btn green" data-save="${esc(id)}">儲存</button></div>`;
    box.dataset.cur = code;
    curPills(box.querySelector('[data-f="cur"]'), code);
    box.hidden = false;
    box.querySelector('[data-f="max"]').focus();
  }
  async function saveEdit(id) {
    const a = alerts.find((x) => x.id === id);
    const box = page.querySelector(`.al-item[data-id="${CSS.escape(id)}"] .al-edit`);
    const v = box.querySelector('[data-f="max"]').value;
    const max = v === '' ? NaN : +v;
    const query = Number.isFinite(max) && max > 0 ? priceQuery(a.query, box.dataset.cur, max) : priceQuery(a.query, null);
    try {
      await api('PATCH', '/alerts/' + id, { label: box.querySelector('[data-f="label"]').value, query });
      App.toast('已更新提醒');
      refreshList();
    } catch (e) {
      App.toast('更新失敗：' + e.message, true);
    }
  }

  // ---------- zhTW: 歷史紀錄面板（站長 12-09） ----------
  const hist = { id: null, data: null, range: 24, filter: 'all' };
  const RANGES = [[6, '6 小時'], [24, '24 小時'], [168, '7 天']];
  const median = (arr) => { if (!arr.length) return null; const a = [...arr].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const pct = (a, b) => (a ? `${b >= a ? '+' : ''}${Math.round((b - a) / a * 100)}%` : '');
  const tfmt = (t) => new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  function ensureHistDlg() {
    let d = document.getElementById('alHist');
    if (d) return d;
    page.insertAdjacentHTML('beforeend', `<dialog id="alHist" class="wide"><div class="ah-head"><h3>${ico('history')} <span class="ah-title"></span></h3><span class="grow" style="flex:1"></span>
        <span class="pills ah-range">${RANGES.map(([h, l]) => `<button type="button" class="pill" data-range="${h}">${l}</button>`).join('')}</span>
        <button class="btn gray" data-ah-close>關閉</button></div><div class="ah-body"></div></dialog>`);
    d = document.getElementById('alHist');
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-ah-close]')) { d.close(); return; }
      const r = e.target.closest('[data-range]');
      if (r) { hist.range = +r.dataset.range; renderHist(); return; }
      const f = e.target.closest('[data-ahf]');
      if (f) { hist.filter = f.dataset.ahf; renderHist(); }
    });
    return d;
  }
  async function openHist(id) {
    const a = alerts.find((x) => x.id === id);
    const d = ensureHistDlg();
    hist.id = id; hist.data = null;
    d.querySelector('.ah-title').textContent = (a ? a.label : '') + '・歷史紀錄';
    d.querySelector('.ah-body').innerHTML = '<div class="ah-empty">讀取中…</div>';
    if (!d.open) d.showModal();
    try {
      hist.data = await api('GET', '/alerts/' + id + '/history');
      renderHist();
    } catch (e) {
      d.querySelector('.ah-body').innerHTML = `<div class="ah-empty">${/不支援/.test(e.message) ? '擴充功能是舊版，請重新下載並到 chrome://extensions 按「重新載入」後再試。' : '讀不到歷史紀錄：' + esc(e.message)}</div>`;
    }
  }
  function histChart(snaps, from, to) {
    const W = 860, H = 240, L = 54, R = 44, T = 12, B = 26;
    const pts = snaps.map((s) => ({ t: s.t, total: s.total, min: s.prices.length ? Math.min(...s.prices) : null, med: median(s.prices) }));
    const vals = pts.flatMap((p) => [p.min, p.med]).filter((v) => v !== null);
    const pMax = vals.length ? Math.max(...vals) * 1.1 : 1;
    const nMax = Math.max(1, ...pts.map((p) => p.total || 0)) * 1.1;
    const x = (t) => L + (t - from) / Math.max(1, to - from) * (W - L - R);
    const yP = (v) => T + (1 - v / pMax) * (H - T - B);
    const yN = (v) => T + (1 - v / nMax) * (H - T - B);
    const line = (k) => { let dd = ''; let pen = false; for (const p of pts) { if (p[k] === null) { pen = false; continue; } dd += `${pen ? 'L' : 'M'}${x(p.t).toFixed(1)},${yP(p[k]).toFixed(1)}`; pen = true; } return dd; };
    const bw = Math.max(2, Math.min(10, (W - L - R) / Math.max(1, pts.length) * 0.6));
    const grid = [0, .25, .5, .75, 1].map((f) => { const y = T + f * (H - T - B); return `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="light-dark(#5f7486, #9a9182)"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" fill="light-dark(#5f7486, #9a9182)" font-size="11">${fmt(pMax * (1 - f))}</text><text x="${W - R + 6}" y="${y + 4}" fill="#6f9be8" font-size="11">${Math.round(nMax * (1 - f))}</text>`; }).join('');
    const ticks = Array.from({ length: 5 }, (_, i) => from + (to - from) * i / 4).map((t) => `<text x="${x(t)}" y="${H - 8}" text-anchor="middle" fill="light-dark(#5f7486, #9a9182)" font-size="11">${tfmt(t)}</text>`).join('');
    const bars = pts.map((p) => (p.total ? `<rect x="${(x(p.t) - bw / 2).toFixed(1)}" y="${yN(p.total).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H - B - yN(p.total)).toFixed(1)}" fill="rgba(76,141,255,.28)"/>` : '')).join('');
    return { pts, svg: `<svg viewBox="0 0 ${W} ${H}" data-l="${L}" data-r="${R}" data-w="${W}">${grid}${ticks}${bars}
      <path class="ah-med" d="${line('med')}" fill="none" stroke="#b06cf5" stroke-width="2"/>
      <path class="ah-min" d="${line('min')}" fill="none" stroke="#3fb950" stroke-width="2.2"/>
      <line class="ah-cur" y1="${T}" y2="${H - B}" stroke="rgba(240,168,48,.7)" stroke-dasharray="3 3" visibility="hidden"/></svg>`, x };
  }
  function renderHist() {
    const d = document.getElementById('alHist');
    if (!d || !hist.data) return;
    d.querySelectorAll('[data-range]').forEach((b) => b.classList.toggle('on', +b.dataset.range === hist.range));
    const to = Date.now(), from = to - hist.range * 3600e3;
    const snaps = hist.data.snapshots.filter((s) => s.t >= from);
    const gone = hist.data.listings.filter((l) => l.goneAt && l.goneAt >= from);
    const body = d.querySelector('.ah-body');
    const note = `<div class="ah-note">每個提醒每 ${hist.data.priceEvery || 4} 次查詢會有 1 次改查「最便宜的 10 件」記下價格（不多花市集搜尋次數）；價格都換算成混沌石。市集分不出「被買走」還是「賣家自己下架」，都算「已下架／被買走」。</div>`;
    if (!snaps.length) { body.innerHTML = `<div class="ah-empty">這段時間還沒有紀錄。擴充功能開著的時候會自動累積，最多保留 7 天。</div>${note}`; return; }
    const f = snaps[0], l = snaps[snaps.length - 1];
    const mn = (s) => (s.prices.length ? Math.min(...s.prices) : null);
    const label = RANGES.find(([h]) => h === hist.range)[1];
    const chips = [];
    if (mn(f) !== null && mn(l) !== null) chips.push(`<span class="chip gold">${coinImg('chaos')}${label}內最低價 ${fmt(mn(f))} → ${fmt(mn(l))} 混沌石（${pct(mn(f), mn(l))}）</span>`);
    if (median(f.prices) !== null && median(l.prices) !== null) chips.push(`<span class="chip purple">前 10 件中位數 ${fmt(median(f.prices))} → ${fmt(median(l.prices))}（${pct(median(f.prices), median(l.prices))}）</span>`);
    chips.push(`<span class="chip blue">在架 ${f.total} → ${l.total} 件</span>`);
    chips.push(`<span class="chip red">期間消失 ${gone.length} 件</span>`);
    const ch = histChart(snaps, from, to);
    const rows = hist.data.listings.filter((x) => (hist.filter === 'all' ? !x.goneAt || x.goneAt >= from : hist.filter === 'live' ? !x.goneAt : x.goneAt && x.goneAt >= from));
    const ptxt = (x) => (x.price ? `${fmt(x.price.amount)} ${CUR_NAME[x.price.currency] || x.price.currency}${x.price.currency !== 'chaos' && x.chaos !== null ? `（≈${fmt(x.chaos)} 混）` : ''}` : '未標價');
    body.innerHTML = `<div class="ah-sum">${chips.join('')}</div>
      <div class="ah-chart">${ch.svg}<div class="ah-tip" hidden></div></div>
      <div class="ah-legend"><span><i style="background:#3fb950"></i>最低價</span><span><i style="background:#b06cf5"></i>最便宜 10 件的中位數</span><span><i style="background:rgba(76,141,255,.5);height:10px"></i>在架數量（右邊刻度）</span></div>
      <h4 style="margin:14px 0 4px;display:flex;align-items:center;gap:8px">${ico('list')} 追蹤的上架（最便宜的 10 件）
        <span class="pills">${[['all', '全部'], ['live', '在架'], ['gone', '已下架／被買走']].map(([k, t]) => `<button type="button" class="pill${hist.filter === k ? ' on' : ''}" data-ahf="${k}">${t}</button>`).join('')}</span></h4>
      ${rows.length ? `<table><tr><th>物品</th><th>價格</th><th>賣家</th><th>首次看到</th><th>狀態</th></tr>${rows.map((x) => `<tr class="${x.goneAt ? 'gone' : ''}"><td>${esc(x.name)}</td><td>${esc(ptxt(x))}</td><td>${esc(x.seller || '')}</td><td>${tfmt(x.firstSeen)}</td><td>${x.goneAt ? `<span class="chip red">已下架／被買走 ${tfmt(x.goneAt)}</span>` : '<span class="chip green">在架</span>'}</td></tr>`).join('')}</table>` : '<div class="ah-empty">沒有符合的上架。</div>'}
      ${note}`;
    const svg = body.querySelector('svg'), tip = body.querySelector('.ah-tip'), cur = body.querySelector('.ah-cur');
    svg.addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const vx = (e.clientX - r.left) / r.width * 860;
      let best = null;
      for (const p of ch.pts) if (!best || Math.abs(ch.x(p.t) - vx) < Math.abs(ch.x(best.t) - vx)) best = p;
      if (!best) return;
      const px = ch.x(best.t);
      cur.setAttribute('x1', px); cur.setAttribute('x2', px); cur.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.innerHTML = `${tfmt(best.t)}<br>最低價 ${best.min !== null ? fmt(best.min) + ' 混' : '—'}・中位數 ${best.med !== null ? fmt(best.med) + ' 混' : '—'}<br>在架 ${best.total} 件`;
      const left = px / 860 * r.width + 12;
      tip.style.left = Math.min(left, r.width - tip.offsetWidth - 4) + 'px';
      tip.style.top = '10px';
    });
    svg.addEventListener('mouseleave', () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); });
  }

  async function refreshList() {
    if (!baseUrl()) { $('alInfo').textContent = '提醒服務還沒上線。'; $('alList').innerHTML = ''; return; }
    try {
      const r = await api('GET', '/alerts');
      alerts = r.alerts;
      document.dispatchEvent(new CustomEvent('alertslisted'));
      // 擴充功能：查詢間隔依提醒數動態分配（整體每 gapSec 秒查 1 次）
      const n = r.alerts.length;
      const active = r.alerts.filter((a) => !a.paused).length;
      $('alFreq').textContent = !r.limits.gapSec ? '' : n >= r.limits.perUser ? `已達上限 ${r.limits.perUser} 個`
        : `加入後共 ${n + 1} 個提醒，每個約 ${every(r.limits.gapSec * (active + 1))}查一次（整體每 ${r.limits.gapSec} 秒查 1 次，平均分給所有提醒）`;
      $('alCount').textContent = `共 ${r.alerts.length} / ${r.limits.perUser} 項`;
      $('alInfo').innerHTML = (extOn() ? '<span class="chip green" title="提醒存在這台電腦，用你自己的網路查台服市集">✔ 擴充功能（用你自己的 IP 查）</span>'
          : '<span class="chip gray" title="裝 POB 台服版市集提醒擴充功能，就能用自己的 IP 查、上限更多">雲端查詢（沒裝擴充功能）</span>') +
        (r.limits.days ? `<span class="chip gray">${r.limits.days} 天後自動刪除</span>` : '<span class="chip gray">不會自動刪除</span>') +
        `<span class="chip gray">${r.limits.gapSec ? `每個約 ${every(r.limits.gapSec * Math.max(1, r.alerts.filter((a) => !a.paused).length))}查一次` : `約每 ${r.limits.minutes} 分鐘查一次`}</span>` +
        (extOn() ? '' : r.subscribed ? '<span class="chip green">這個瀏覽器已允許通知</span>' : '<span class="chip red">這個瀏覽器還沒允許通知</span>');
      $('alList').innerHTML = r.alerts.length ? '<div class="al-legend"><span><i style="border-color:#3fb950"></i>監看中</span><span><i style="border-color:#f0a830"></i>24 小時內有通知</span><span><i style="border-color:#999"></i>已暫停</span><span><i style="border-color:#f05252"></i>查詢失敗</span></div>' + r.alerts.map(alertCard).join('') : `<div class="al-empty">${ico('bell')}<br>還沒有提醒，從左邊新增一個吧。</div>`;
    } catch (e) {
      $('alInfo').textContent = '讀不到提醒清單：' + e.message;
    }
  }

  async function loadLeagues() {
    const sel = $('alLeague');
    if (sel.dataset.loaded) return;
    try {
      const r = await api('GET', '/trade/leagues');
      const saved = localStorage.getItem('pobAlertLeague');
      const keep = cur && cur.kind === 'url' ? cur.league : null;
      sel.innerHTML = r.leagues.map((l) => `<option${l === (keep || saved) ? ' selected' : ''}>${esc(l)}</option>`).join('');
      sel.dataset.loaded = '1';
      syncPills();
    } catch (e) {
      sel.innerHTML = '<option value="">讀不到聯盟</option>';
      syncPills();
    }
  }

  let pasteTimer = null;
  $('alPaste').addEventListener('input', () => { clearTimeout(pasteTimer); pasteTimer = setTimeout(parse, 300); });
  $('alLeague').addEventListener('change', (e) => localStorage.setItem('pobAlertLeague', e.target.value));
  $('alAdd').addEventListener('click', async () => {
    const btn = $('alAdd');
    btn.disabled = true;
    try {
      const query = buildQuery();
      await ensureSubscribed();
      const img = $('alIcon').querySelector('img');
      await api('POST', '/alerts', { league: $('alLeague').value, label: $('alLabel').value, query, icon: img ? img.getAttribute('src') : undefined });
      App.toast('已加入提醒');
      refreshList();
    } catch (e) {
      App.toast('加入提醒失敗：' + e.message, true);
    } finally {
      btn.disabled = !cur;
    }
  });
  $('alTest').addEventListener('click', async () => {
    try {
      await ensureSubscribed();
      await api('POST', '/push/test', {});
      App.toast('已送出測試通知，幾秒內會跳出來');
      refreshList();
    } catch (e) {
      App.toast('測試通知失敗：' + e.message, true);
    }
  });
  $('alList').addEventListener('click', async (e) => {
    const hb = e.target.closest('[data-hist]'); // zhTW
    if (hb) { openHist(hb.dataset.hist); return; }
    const pz = e.target.closest('[data-pause]');
    if (pz) {
      try { await api('PATCH', '/alerts/' + pz.dataset.pause, { paused: pz.dataset.on === '1' }); refreshList(); } catch (err) { App.toast('暫停失敗：' + err.message, true); }
      return;
    }
    const ed = e.target.closest('[data-edit]');
    if (ed) { openEdit(ed.dataset.edit); return; }
    const sv = e.target.closest('[data-save]');
    if (sv) { saveEdit(sv.dataset.save); return; }
    if (e.target.closest('[data-cancel]')) { e.target.closest('.al-edit').hidden = true; return; }
    const cp = e.target.closest('.al-edit [data-cur]');
    if (cp) { const box = cp.closest('.al-edit'); box.dataset.cur = cp.dataset.cur; curPills(cp.parentElement, cp.dataset.cur); return; }
    const b = e.target.closest('[data-del]');
    if (!b) return;
    try { await api('DELETE', '/alerts/' + b.dataset.del); refreshList(); } catch (err) { App.toast('刪除失敗：' + err.message, true); }
  });
  $('alStopAll').addEventListener('click', async () => {
    if (!confirm('刪除全部提醒，並停止這個瀏覽器的市集通知？')) return;
    try {
      await api('DELETE', '/push/subscribe');
      const reg = await navigator.serviceWorker.getRegistration('push-sw.js');
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) await sub.unsubscribe();
      App.toast('已停止通知');
      refreshList();
    } catch (err) {
      App.toast('停止失敗：' + err.message, true);
    }
  });

  document.addEventListener('tabshown', (e) => {
    if (e.detail !== TAB) {
      if (/^#(市集提醒|alerts)$/i.test(decodeURIComponent(location.hash))) history.replaceState(null, '', location.pathname + location.search);
      return;
    }
    if (decodeURIComponent(location.hash) !== '#市集提醒') history.replaceState(null, '', '#市集提醒');
    loadLeagues();
    if (extOn()) extCall('GET', '/status', null, 5000).catch(() => {}); // zhTW: 5 秒內沒回應就先顯示導引提示列
    refreshList();
    if (!page.dataset.panel) { page.dataset.panel = '1'; ensurePanel(); }
  });
  setupPanel();
  // 網址 #市集提醒 直接打開這頁
  if (/^#(市集提醒|alerts)$/i.test(decodeURIComponent(location.hash))) setTimeout(() => tabBtn.click(), 0);

  // zhTW: 升級清單（ui/app/upgrade.js）用：查價、聯盟、寶石的市集名稱、把搜尋條件變成台服市集網址
  async function tradeUrl(league, query) {
    const gz = new Blob([JSON.stringify(query)]).stream().pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(gz).arrayBuffer());
    let s = '';
    bytes.forEach((b) => { s += String.fromCharCode(b); });
    return `https://pathofexile.tw/trade/search/${encodeURIComponent(league)}/${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  }
  const preview = (league, query) => api('POST', '/trade/preview', { league, query });
  const leagues = () => api('GET', '/trade/leagues').then((r) => r.leagues);
  window.TradeAlert = { buildQuery, decodeTradeUrl, loadItems, tradeUrl, preview, leagues, api, extOn, ensureSubscribed, refreshList, baseUrl, page, tabBtn, alertPrice };
})();

}
