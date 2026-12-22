// POB 台服版 新介面：分享碼網址轉成分享碼（桌面版 main.js 用 Node 下載；網頁版 pob-web.js 用瀏覽器 fetch）
// Sites and download URLs follow src/Modules/BuildSiteTools.lua (the old POB's import box).
(function (root) {
  const UA = 'Path of Building zhTW';
  const SITES = [
    { name: 'Maxroll', re: /^https?:\/\/(?:www\.)?maxroll\.gg\/poe\/pob\/([\w-]+)\/?$/i, raw: (id) => `https://maxroll.gg/poe/api/pob/${id}` },
    { name: 'Maxroll', re: /^https?:\/\/(?:www\.)?maxroll\.gg\/poe2\/pob\/([\w-]+)\/?$/i, raw: (id) => `https://maxroll.gg/poe2/api/pob/${id}` },
    { name: 'pob.codes', re: /^https?:\/\/(?:www\.)?pob\.codes\/(?:\w+\/)?([\w-]+)\/?$/i, raw: (id) => `https://api.pob.codes/${id}/raw` },
    { name: 'pobb.in', re: /^https?:\/\/(?:www\.)?pobb\.in\/([\w-]+)\/?(?:raw)?$/i, raw: (id) => `https://pobb.in/${id}/raw` },
    { name: 'poe.ninja', re: /^https?:\/\/(?:www\.)?poe\.ninja\/(?:poe1\/)?pob\/(\w+)\/?$/i, raw: (id) => `https://poe.ninja/poe1/pob/raw/${id}` },
    { name: 'poe.ninja', re: /^https?:\/\/(?:www\.)?poe\.ninja\/poe2\/pob\/(\w+)\/?$/i, raw: (id) => `https://poe.ninja/poe2/pob/raw/${id}` },
    { name: 'Pastebin', re: /^https?:\/\/(?:www\.)?pastebin\.com\/(?:raw\/)?(\w+)\/?$/i, raw: (id) => `https://pastebin.com/raw/${id}` },
    { name: 'Rentry', re: /^https?:\/\/(?:www\.)?rentry\.co\/(\w+)\/?$/i, raw: (id) => `https://rentry.co/paste/${id}/raw` },
    { name: 'poedb', re: /^https?:\/\/(?:www\.)?poedb\.tw\/(?:\w+\/)?pob\/([\w-]+)\/?$/i, raw: (id) => `https://poedb.tw/pob/${id}/raw` },
    { name: 'poe2db', re: /^https?:\/\/(?:www\.)?poe2db\.tw\/(?:\w+\/)?pob\/([\w-]+)\/?$/i, raw: (id) => `https://poe2db.tw/pob/${id}/raw` },
  ];

  // 網址 → { site, url }；不是認得的網址回傳 null
  function rawUrl(text) {
    const s = String(text || '').trim();
    for (const site of SITES) {
      const m = s.match(site.re);
      if (m) return { site: site.name, url: site.raw(m[1]) };
    }
    return null;
  }

  // 網址 → 下載分享碼；其他文字原樣回傳。browser=true 時不送 User-Agent（瀏覽器不允許）
  async function resolve(text, browser) {
    const r = rawUrl(text);
    if (!r) return String(text || '').trim();
    let res;
    try {
      res = await fetch(r.url, browser ? {} : { headers: { 'User-Agent': UA } });
    } catch (e) {
      throw new Error(browser
        ? `瀏覽器無法直接讀 ${r.site}（對方網站不允許），請打開網址，複製頁面上的分享碼再貼上。`
        : `連不到 ${r.site}：${e.message}`);
    }
    if (!res.ok) throw new Error(`從 ${r.site} 下載分享碼失敗（${res.status}）`);
    return (await res.text()).trim();
  }

  const api = { resolve, rawUrl, SITES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PobCodes = api;
})(this);
