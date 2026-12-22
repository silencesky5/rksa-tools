// POB 台服版 新介面：頁面程式
// Shows only what the Lua process returns; never calculates numbers itself.
(function () {
  const $ = (id) => document.getElementById(id);
  const state = {
    file: null,     // path of the open build file
    info: null,     // build.info from Lua
    rev: 0,         // last Lua revision shown; older replies are dropped
    builds: [],
    folded: JSON.parse(localStorage.getItem('foldedGroups') || 'null') ||
      { '奉獻': true, '保護': true, '盛怒': true, '命中與生命': true },
  };

  // ---------- helpers ----------
  let toastTimer = null;
  function toast(text, isError) {
    const t = $('toast');
    t.textContent = text;
    t.className = isError ? 'error' : '';
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, isError ? 6000 : 2500);
  }
  function setStatus(text) { $('status').textContent = text; }

  async function call(method, params) {
    const reply = await window.pob.call(method, params || {});
    if (reply.rev !== undefined) state.rev = Math.max(state.rev, reply.rev);
    return reply.result;
  }

  async function busy(label, fn) {
    setStatus(label + '…');
    document.body.classList.add('busy');
    const t0 = performance.now();
    try {
      const r = await fn();
      setStatus(label + '完成（' + Math.round(performance.now() - t0) + ' 毫秒）');
      return r;
    } catch (e) {
      setStatus(label + '失敗');
      toast(label + '失敗：' + e.message, true);
      throw e;
    } finally {
      document.body.classList.remove('busy');
    }
  }

  // ---------- top bar ----------
  function showInfo(info) {
    state.info = info;
    $('buildName').textContent = info ? info.name || '未命名' : '尚未開啟角色';
    const meta = [];
    if (info) {
      meta.push('等級 ' + info.level);
      if (info.ascendancy) meta.push(info.ascendancy);
      else if (info.className) meta.push(info.className);
    }
    $('buildMeta').textContent = meta.join('・');
    $('unsavedMark').hidden = !(info && info.unsaved);
    const has = !!info;
    $('btnSave').disabled = !has;
    $('btnSaveAs').disabled = !has;
    $('btnExportCode').disabled = !has;
    document.querySelectorAll('#tabs .tab:not([data-tab="upgrade"]):not([data-tab="builds"]):not([data-tab="bossdrops"]):not([data-tab="cards"]):not([data-tab="legion"])').forEach((b) => { b.disabled = !has; });
    document.title = info ? info.name + ' - RKSA小工具' : 'RKSA小工具';
  }

  // ---------- side panel (左側數值) ----------
  function renderStats(panel) {
    const box = $('stats');
    $('statsEmpty').hidden = true;
    box.classList.toggle('stats-preview', !!panel.preview); // zhTW: 裝備下拉滑過預覽中／比較頁試穿中
    box.dataset.preview = typeof panel.preview === 'string' ? panel.preview : '預覽：換上滑過的那件後的數值';
    let html = '';
    const skills = panel.skills || [];
    state.mainSkills = skills;
    // 上方五格摘要（合計 DPS、有效生命池、生命、能量護盾、魔力）站長 說下面就看得到，拿掉了

    // Groups: heading + its lines
    let open = false;
    let group = null;
    const closeGroup = () => { if (open) { html += '</div></div>'; open = false; } };
    const preface = [];
    for (const line of panel.lines) {
      if (line.kind === 'heading') {
        closeGroup();
        group = line.title;
        const folded = !!state.folded[group];
        html += `<div class="group${folded ? ' folded' : ''}" data-group="${escapeHtml(group)}">` +
          `<div class="group-head"><span class="caret"></span><span class="gt">${escapeHtml(group)}</span>` +
          (line.skill && skills.length > 1
            ? `<select class="gs gs-skill" title="選擇左側數值計算的技能">${skills.map((c, i) => `<option value="${i}"${c.main ? ' selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}</select>`
            : line.skill ? `<span class="gs">${escapeHtml(line.skill)}</span>` : '') +
          `<span class="gv">${pobColor(line.value || '')}</span></div><div class="group-body">`;
        open = true;
      } else if (line.kind === 'gap') {
        continue;
      } else if (!open) {
        preface.push(line);
      } else if (line.kind === 'note') {
        html += `<div class="note">${pobColor(line.label)}</div>`;
      } else {
        const label = (line.label || '').replace(/[:：]\s*$/, '');
        const src = line.bd && !panel.preview ? ` data-bd="${line.bd}" title="點一下看數字怎麼來的"` : ''; // zhTW
        html += `<div class="row"${src}><span class="rl">${pobColor(label, '#e6dfd0')}</span><span class="rv">${pobColor(line.value || '')}</span></div>`;
      }
    }
    closeGroup();
    const warns = (panel.warnings || []).map((w) => `<div class="warn small">${pobColor(w)}</div>`).join(''); // zhTW: 需求不足等提醒
    const pre = preface.map((l) => `<div class="note">${pobColor(l.label)}${l.value ? ' ' + pobColor(l.value) : ''}</div>`).join('');
    box.innerHTML = warns + (pre ? `<div class="preface">${pre}</div>` : '') + html;
  }

  // 攻擊標題的技能下拉：換主要技能（和技能頁的星號一樣）
  $('stats').addEventListener('change', (e) => {
    if (!e.target.classList.contains('gs-skill')) return;
    const c = state.mainSkills[+e.target.value];
    if (!c) return;
    busy('切換技能', async () => {
      await call('skills.setMain', { group: c.group, active: c.active });
      await refreshPanel();
      document.dispatchEvent(new CustomEvent('mainskillchanged'));
    });
  });
  $('stats').addEventListener('click', (e) => {
    if (e.target.closest('.gs-skill')) return;
    const src = e.target.closest('[data-bd]');
    if (src) { window.Bridge.breakdown(src.querySelector('.rl').textContent, () => call('stats.breakdown', { line: +src.dataset.bd })); return; } // zhTW
    const head = e.target.closest('.group-head');
    if (!head) return;
    const g = head.parentElement;
    const name = g.dataset.group;
    state.folded[name] = !state.folded[name];
    g.classList.toggle('folded', state.folded[name]);
    localStorage.setItem('foldedGroups', JSON.stringify(state.folded));
  });

  async function refreshPanel() {
    const panel = await call('stats.panel');
    renderStats(panel);
    showInfo(panel.info);
    if (window.App.onPanel) window.App.onPanel(); // zhTW: 角色區塊跟著更新（不等它）
  }
  function buildOpened() {
    (window.App.onBuildChanged || []).forEach((fn) => fn());
  }

  // ---------- build list ----------
  function renderBuildList() {
    const q = $('buildFilter').value.trim().toLowerCase();
    const list = state.builds.filter((b) => !q || b.name.toLowerCase().includes(q) || b.folder.toLowerCase().includes(q));
    if ($('buildSort').value === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant', { numeric: true })); // zhTW
    if (!list.length) {
      $('buildList').innerHTML = `<div class="empty">${state.builds.length ? '找不到符合的 Build。' : '這個資料夾還沒有 Build。'}</div>`;
      return;
    }
    $('buildList').innerHTML = list.map((b, i) => {
      const d = new Date(b.mtime);
      const when = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const active = state.file === b.path ? ' active' : '';
      return `<button class="build-item${active}" data-i="${state.builds.indexOf(b)}">` +
        `<span class="bn">${escapeHtml(b.name)}</span>` +
        (b.folder ? `<span class="bf">${escapeHtml(b.folder)}</span>` : '') +
        `<span class="bt">${when}</span>` +
        `<span class="bops">${window.pob.deleteBuild ? '<span class="bop" data-op="rename">改名</span>' : ''}<span class="bop" data-op="copy">複製</span></span>` + // zhTW
        (window.pob.deleteBuild ? '<span class="bdel" title="刪除這個存檔">×</span>' : '') + '</button>'; // zhTW: 網頁版可刪除存檔
    }).join('');
  }

  async function loadBuildList() {
    const r = await window.pob.listBuilds();
    state.builds = r.builds;
    $('buildFolder').textContent = r.folder;
    renderBuildList();
  }

  $('buildFilter').addEventListener('input', renderBuildList);
  $('buildList').addEventListener('click', (e) => {
    const item = e.target.closest('.build-item');
    if (item && e.target.closest('.bdel')) { deleteBuild(state.builds[+item.dataset.i]); return; } // zhTW
    const op = e.target.closest('.bop');
    if (op) { (op.dataset.op === 'copy' ? copyBuild : renameBuild)(state.builds[+item.dataset.i]); return; } // zhTW
    if (item) openFile(state.builds[+item.dataset.i].path);
  });

  // zhTW: 刪除存檔（只有網頁版有 window.pob.deleteBuild），刪之前先確認
  async function deleteBuild(b) {
    if (!b || !window.confirm(`確定要刪除「${b.name}」這個存檔嗎？刪除後無法復原。`)) return;
    await window.pob.deleteBuild(b.path);
    if (state.file === b.path) { state.file = null; showInfo({ ...state.info, unsaved: true }); }
    toast(`已刪除「${b.name}」`);
    loadBuildList();
  }

  // zhTW: 新建、改名、複製、排序（桌面版 Build 清單有的）
  $('buildSort').value = localStorage.getItem('buildSort') || 'time';
  $('buildSort').addEventListener('change', () => { localStorage.setItem('buildSort', $('buildSort').value); renderBuildList(); });
  $('btnNewBuild').addEventListener('click', async () => {
    if (state.info && state.info.unsaved && !window.confirm('目前的 Build 還沒儲存，要放棄修改並新建嗎？')) return;
    await busy('新建 Build', async () => {
      await call('build.new', {});
      state.file = null;
      await refreshPanel();
    });
    renderBuildList();
    buildOpened();
    document.querySelector('#tabs .tab[data-tab="tree"]').click();
  });
  const pathFor = (b, name) => b.path.slice(0, b.path.length - b.path.split(/[\\/]/).pop().length) + name + '.xml';
  function askName(title, b, start) {
    const name = (window.prompt(title, start) || '').trim();
    if (!name || name === b.name) return null;
    if (/[\\/:*?"<>|]/.test(name)) { toast('名稱不能有 \\ / : * ? " < > |', true); return null; }
    if (state.builds.some((x) => x.path.toLowerCase() === pathFor(b, name).toLowerCase())) { toast(`已經有「${name}」了，請換一個名稱`, true); return null; }
    return name;
  }
  async function copyBuild(b) {
    const name = askName('複製成新的 Build，名稱：', b, b.name + ' 複本');
    if (!name) return;
    await window.pob.saveBuild(pathFor(b, name), await window.pob.readBuild(b.path));
    toast(`已複製成「${name}」`);
    loadBuildList();
  }
  async function renameBuild(b) {
    const name = askName('新的名稱：', b, b.name);
    if (!name) return;
    await window.pob.saveBuild(pathFor(b, name), await window.pob.readBuild(b.path));
    await window.pob.deleteBuild(b.path); // 新的存好了才刪舊的
    if (state.file === b.path) {
      state.file = pathFor(b, name);
      await call('build.rename', { name });
      showInfo({ ...state.info, name });
    }
    toast(`已改名成「${name}」`);
    loadBuildList();
  }

  // ---------- open / save ----------
  // zhTW: 開啟 Build 時的載入視窗（站長 12-08）：分階段顯示進度，載完自動關掉
  const LOAD_STEPS = ['準備計算程序', '讀取存檔', '載入並計算 Build', '更新左側數值', '更新目前頁面'];
  let engineReady = false;
  function loadingDialog(name) {
    let dlg = $('loadDialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'loadDialog';
      dlg.className = 'load-dialog';
      dlg.addEventListener('cancel', (e) => e.preventDefault()); // 載入中不能按 Esc 關
      document.body.appendChild(dlg);
    }
    const t0 = performance.now();
    let step = -1;
    dlg.innerHTML = `<h3>開啟「${escapeHtml(name)}」</h3>
      <div class="ld-bar"><div class="ld-fill"></div></div>
      <ol class="ld-steps">${LOAD_STEPS.map((s) => `<li>${s}</li>`).join('')}</ol>
      <div class="ld-foot"><span class="ld-note muted small"></span><span class="ld-time muted small"></span></div>`;
    const fill = dlg.querySelector('.ld-fill');
    const items = dlg.querySelectorAll('.ld-steps li');
    const note = dlg.querySelector('.ld-note');
    const time = dlg.querySelector('.ld-time');
    const tick = setInterval(() => {
      time.textContent = ((performance.now() - t0) / 1000).toFixed(1) + ' 秒';
      if (step === 0) note.textContent = $('status').textContent; // 計算程序還在下載／啟動：顯示它的進度
    }, 100);
    dlg.showModal();
    return {
      step(i) {
        step = i;
        items.forEach((li, k) => { li.className = k < i ? 'done' : k === i ? 'now' : ''; });
        fill.style.width = Math.round((i / LOAD_STEPS.length) * 100) + '%';
        if (i !== 0) note.textContent = '';
      },
      close() { clearInterval(tick); fill.style.width = '100%'; dlg.close(); },
    };
  }

  async function openFile(file) {
    const name = file.split(/[\\/]/).pop().replace(/\.xml$/i, '');
    const ld = loadingDialog(name);
    try {
      if (!engineReady) { ld.step(0); await call('ping'); engineReady = true; }
      ld.step(1);
      const xml = await window.pob.readBuild(file);
      await busy('開啟「' + name + '」', async () => {
        ld.step(2);
        await call('build.load', { xml, name, fromFile: true });
        state.file = file;
        ld.step(3);
        await refreshPanel();
      });
      renderBuildList();
      ld.step(4);
      await Promise.all((window.App.onBuildChanged || []).map((fn) => Promise.resolve(fn()).catch(() => {})));
    } catch (e) {
      if (!/失敗/.test($('status').textContent)) toast('開啟失敗：' + e.message, true);
    } finally {
      ld.close();
    }
  }

  async function save(asNew) {
    let file = state.file;
    if (asNew || !file) {
      file = await window.pob.saveBuildDialog(state.info && state.info.name);
      if (!file) return;
    }
    await busy('儲存', async () => {
      const r = await call('build.save', { name: file.split(/[\\/]/).pop().replace(/\.xml$/i, '') });
      await window.pob.saveBuild(file, r.xml);
      state.file = file;
      showInfo({ ...state.info, unsaved: false });
    });
    loadBuildList();
  }

  $('btnOpen').addEventListener('click', async () => {
    const file = await window.pob.openBuildDialog();
    if (file) openFile(file);
  });
  $('btnSave').addEventListener('click', () => save(false));
  $('btnSaveAs').addEventListener('click', () => save(true));

  $('btnImportCode').addEventListener('click', () => {
    $('codeInput').value = '';
    $('codeDialog').showModal();
  });
  $('codeDialog').addEventListener('close', async () => {
    if ($('codeDialog').returnValue !== 'ok') return;
    const code = $('codeInput').value.trim();
    if (code) await importText(code);
  });
  async function importText(code) {
    await busy('匯入', async () => {
      await call('build.importCode', { code: await window.pob.resolveCode(code) });
      state.file = null; // not saved anywhere yet
      await refreshPanel();
    });
    renderBuildList();
    buildOpened();
  }
  $('btnExportCode').addEventListener('click', async () => {
    const r = await busy('產生匯出碼', () => call('build.exportCode'));
    await navigator.clipboard.writeText(r.code);
    toast('已複製匯出碼（' + r.code.length + ' 字）');
  });

  // ---------- tabs ----------
  document.getElementById('tabs').addEventListener('click', (e) => {
    const t = e.target.closest('.tab');
    if (!t || t.disabled) return;
    document.querySelectorAll('#tabs .tab').forEach((b) => b.classList.toggle('active', b === t));
    document.querySelectorAll('.page').forEach((p) => { p.hidden = p.id !== 'tab-' + t.dataset.tab; });
    document.dispatchEvent(new CustomEvent('tabshown', { detail: t.dataset.tab }));
  });

  // ---------- Lua process ----------
  window.pob.onEvent((msg) => {
    if (msg.event === 'ready') {
      engineReady = true;
      setStatus('計算程序已就緒');
      $('engineInfo').textContent = '啟動 ' + (msg.startup / 1000).toFixed(1) + ' 秒';
    } else if (msg.event === 'fatal') {
      setStatus('計算程序啟動失敗');
      toast('計算程序啟動失敗：' + msg.error, true);
    } else if (msg.event === 'exit') {
      setStatus('計算程序已結束（' + msg.code + '）');
    }
  });
  window.pob.onLog((text) => console.log('[lua]', text.trimEnd()));

  window.__open = openFile; // used by test/snapshot.js
  window.App = { importText, call, busy, toast, refreshPanel, showPanel: renderStats, state, onBuildChanged: [] };
  loadBuildList();
  window.pob.call('ping').then(() => setStatus('計算程序已就緒')).catch(() => {});
})();
