// POB 台服版 網頁版：計算程序（Web Worker 裡跑 wasm 版 Lua＋src/Api/Server.lua）
// Messages in:  { type: 'call', line }           (one JSON request line, same as pob-lua.exe stdin)
// Messages out: { type: 'line', line } | { type: 'log', text } | { type: 'progress', text }
/* global PobLua, importScripts */
importScripts('pob-lua.js?v=fd9cfbe7d3');

const DATA = new URLSearchParams(self.location.search).get('game') === '2' ? 'data2' : 'data'; // 2 代 POB 的資料另外一包
const post = (m) => self.postMessage(m);
const dirOf = (p) => '/pob/' + (p.includes('/') ? p.replace(/\/[^/]*$/, '') : '');
let callLua = null;
const queue = [];
let lastPath = '';

async function gunzip(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('下載 ' + url + ' 失敗（' + res.status + '）');
  const stream = res.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// core.bin.gz = [4 bytes header length][header JSON [[path, size], ...]][file bytes...]
function unpack(FS, bytes) {
  const n = bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24);
  const list = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  let pos = 4 + n;
  for (const [p, size] of list) {
    lastPath = p;
    FS.mkdirTree(dirOf(p));
    FS.writeFile('/pob/' + p, bytes.subarray(pos, pos + size));
    pos += size;
  }
  return list.length;
}

function sendLines(text) {
  for (const line of text.split('\n')) if (line) post({ type: 'line', line });
}

(async () => {
  try {
    post({ type: 'progress', text: '下載計算資料…' });
    const [core, lazy] = await Promise.all([
      gunzip(DATA + '/core.bin.gz?v=fd9cfbe7d3'),
      fetch(DATA + '/lazy.json?v=fd9cfbe7d3').then((r) => r.json()),
    ]);
    const M = await PobLua({
      print: (t) => post({ type: 'log', text: t + '\n' }),
      printErr: (t) => post({ type: 'log', text: t + '\n' }),
    });
    const FS = M.FS;
    const count = unpack(FS, core);
    // Big or rarely used files (old tree versions, timeless jewel tables) are downloaded only when Lua opens them
    const base = new URL(DATA + '/files/', self.location.href).href;
    for (const p of lazy) {
      lastPath = p;
      const dir = dirOf(p);
      FS.mkdirTree(dir);
      FS.createLazyFile(dir, p.split('/').pop(), base + p.split('/').map(encodeURIComponent).join('/'), true, false);
    }
    post({ type: 'log', text: `網頁版：${count} 個檔案已載入，${lazy.length} 個按需下載\n` });
    post({ type: 'progress', text: '啟動計算程序…' });
    FS.chdir('/pob/src');
    const start = M.cwrap('pob_start', 'string', ['string']);
    callLua = M.cwrap('pob_call', 'string', ['string']);
    sendLines(start('Api/Server.lua'));
    while (queue.length) sendLines(callLua(queue.shift()));
  } catch (e) {
    post({ type: 'line', line: JSON.stringify({ event: 'fatal', error: (e && (e.message || (e.errno !== undefined && 'FS errno ' + e.errno + ' ' + lastPath))) || String(e) }) });
  }
})();

self.onmessage = (e) => {
  if (e.data.type !== 'call') return;
  if (!callLua) { queue.push(e.data.line); return; }
  sendLines(callLua(e.data.line));
};
