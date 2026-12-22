// POB 台服版 網頁版：提供跟桌面版 preload.js 一樣的 window.pob，頁面程式（ui/app）不用改
// Calculation runs in worker.js; builds are kept in this browser (IndexedDB).
(function () {
  let worker = null;
  let nextId = 1;
  const pending = new Map();
  const eventFns = [];
  const logFns = [];
  let readyResolve;
  let ready;

  function onLine(line) {
    let msg;
    try { msg = JSON.parse(line); } catch (e) { logFns.forEach((f) => f('bad line: ' + line + '\n')); return; }
    if (msg.event) {
      if (msg.event === 'ready' || msg.event === 'fatal') readyResolve();
      eventFns.forEach((f) => f(msg));
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error));
    else p.resolve({ result: msg.result, rev: msg.rev });
  }

  function startWorker() {
    ready = new Promise((r) => { readyResolve = r; });
    worker = new Worker('worker.js?v=ec09367f73&game=' + (window.RKSA_GAME || 1));
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'line') onLine(m.line);
      else if (m.type === 'log') logFns.forEach((f) => f(m.text));
      else if (m.type === 'progress') { const s = document.getElementById('status'); if (s) s.textContent = m.text; }
    };
    worker.onerror = (e) => eventFns.forEach((f) => f({ event: 'fatal', error: e.message || '計算程序錯誤' }));
  }

  // ---------- builds kept in IndexedDB ----------
  const DB = window.RKSA_GAME === 2 ? 'pob-zhtw-web-poe2' : 'pob-zhtw-web'; // 兩代的存檔分開放
  function db() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('builds', { keyPath: 'path' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function store(mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction('builds', mode);
      const req = fn(tx.objectStore('builds'));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => reject(tx.error);
    });
  }
  const nameOf = (p) => p.replace(/^瀏覽器\//, '').replace(/\.xml$/i, '');

  function pickFile() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.xml';
      input.onchange = () => resolve(input.files[0] || null);
      input.click();
    });
  }

  const unsupported = () => Promise.reject(new Error('網頁版無法直接連台服官網（瀏覽器會擋），請用桌面版匯入，或在遊戲外先取得分享碼再「貼上匯入碼」。'));

  window.pob = {
    web: true,
    async call(method, params) {
      await ready;
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ type: 'call', line: JSON.stringify({ id, method, params: params || {} }) });
      });
    },
    async restart() {
      worker.terminate();
      for (const p of pending.values()) p.reject(new Error('計算程序重新啟動'));
      pending.clear();
      startWorker();
      return true;
    },
    onEvent: (fn) => eventFns.push(fn),
    onLog: (fn) => logFns.push(fn),
    resolveCode: (text) => window.PobCodes.resolve(text, true),
    twCharacters: unsupported,
    twCharacter: unsupported,
    async listBuilds() {
      const all = await store('readonly', (s) => s.getAll());
      return {
        folder: '存在這個瀏覽器裡',
        builds: all.map((b) => ({ path: b.path, name: nameOf(b.path), folder: '', mtime: b.mtime })).sort((a, b) => b.mtime - a.mtime),
      };
    },
    async readBuild(file) {
      const b = await store('readonly', (s) => s.get(file));
      if (!b) throw new Error('找不到 ' + nameOf(file));
      return b.xml;
    },
    async saveBuild(file, xml) {
      await store('readwrite', (s) => s.put({ path: file, xml, mtime: Date.now() }));
      return true;
    },
    // zhTW: 刪除瀏覽器裡的存檔（站長 12-08）
    async deleteBuild(file) {
      await store('readwrite', (s) => s.delete(file));
      return true;
    },
    // 「開啟」：從電腦選一個 .xml，存進瀏覽器後開啟
    async openBuildDialog() {
      const f = await pickFile();
      if (!f) return null;
      const file = '瀏覽器/' + f.name;
      await window.pob.saveBuild(file, await f.text());
      return file;
    },
    async saveBuildDialog(name) {
      const n = window.prompt('儲存名稱', name || '新角色');
      return n ? '瀏覽器/' + n.trim() + '.xml' : null;
    },
  };

  startWorker();
})();
