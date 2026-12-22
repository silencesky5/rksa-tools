// POB 顏色碼（^0～^9、^xRRGGBB）轉成網頁的上色片段
(function () {
  const BASE = {
    0: '#000000', 1: '#ff0000', 2: '#00ff00', 3: '#0000ff', 4: '#ffff00',
    5: '#ff00ff', 6: '#00ffff', 7: '#e6dfd0', 8: '#9a9182', 9: '#6e675c',
  };

  // 遊戲顏色是給深底看的；亮底時換成同色相的深色。回傳 light-dark()，由所在區塊的 color-scheme 決定用哪個
  const inkCache = {};
  function ink(hex) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex;
    if (inkCache[hex]) return inkCache[hex];
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max - min < 0.17) return (inkCache[hex] = `light-dark(var(${max > 0.65 ? '--ink' : '--ink2'}), ${hex})`);
    const lum = (k) => [r, g, b].map((v) => { v *= k; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    let k = 1;
    while (k > 0.2 && 1.05 / (lum(k) + 0.05) < 5) k -= 0.02;
    const dark = '#' + [r, g, b].map((v) => Math.round(v * k * 255).toString(16).padStart(2, '0')).join('');
    return (inkCache[hex] = `light-dark(${dark}, ${hex})`);
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Returns HTML: each colored run becomes <span style="color:…">
  function pobColor(text, fallback) {
    if (text == null) return '';
    text = String(text);
    const re = /\^(x[0-9a-fA-F]{6}|[0-9])/g;
    let out = '';
    let color = fallback || null;
    let last = 0;
    let m;
    const flush = (end) => {
      const part = text.slice(last, end);
      if (!part) return;
      out += color ? `<span style="color:${ink(color)}">${escapeHtml(part)}</span>` : escapeHtml(part);
    };
    while ((m = re.exec(text))) {
      flush(m.index);
      color = m[1][0] === 'x' ? '#' + m[1].slice(1) : BASE[m[1]];
      last = re.lastIndex;
    }
    flush(text.length);
    return out;
  }

  function stripColor(text) {
    return text == null ? '' : String(text).replace(/\^(x[0-9a-fA-F]{6}|[0-9])/g, '');
  }

  // POB tooltip lines ({text,size} or {sep}) → HTML, like the items page card
  function tooltipHtml(lines) {
    return (lines || []).map((l) => {
      if (l.sep) return '<div class="tt-sep"></div>';
      const big = l.size >= 20 ? ' tt-title' : l.size >= 16 ? ' tt-big' : '';
      return `<div class="tt-line${big}">${pobColor(l.text, '#c8c8c8') || '&nbsp;'}</div>`;
    }).join('');
  }

  window.pobColor = pobColor;
  window.ink = ink;
  window.tooltipHtml = tooltipHtml;
  window.stripColor = stripColor;
  window.escapeHtml = escapeHtml;
})();
