// 2 代「連續貼裝備」：遊戲裡對裝備按 Ctrl+C，回到這個視窗按 Ctrl+V，自動穿到對的部位（部位判斷在 web/poe2/overlay/src/Api/Poe2.lua）
// 只處理使用者自己複製、自己貼上的文字，不會去讀官網。1 代不載入畫面。
(function () {
  if (window.RKSA_GAME !== 2) return;
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const COLOR = { NORMAL: ink('#c8c8c8'), MAGIC: ink('#8888ff'), RARE: ink('#ffff77'), UNIQUE: ink('#af6025'), RELIC: ink('#60c060') };

  document.body.insertAdjacentHTML('beforeend', `
    <dialog id="qpDialog" class="wide">
      <h3>連續貼裝備</h3>
      <div class="qp-layout">
        <div>
          <div class="qp-drop"><b>遊戲裡對裝備按 Ctrl+C，回來按 Ctrl+V</b><span>一件一件貼，會自動穿到對的部位</span></div>
          <div id="qpMsg" class="qp-msg" role="status"></div>
          <ul id="qpRows" class="qp-rows"></ul>
        </div>
        <div><div id="qpCount" class="qp-count"></div><div id="qpSlots" class="qp-slots"></div></div>
      </div>
      <div class="qp-foot">
        <span class="muted">等級填左上角，天賦和技能要自己點：</span><button id="qpTree">去天賦樹</button><button id="qpSkills">去技能</button>
        <span class="qp-gap"></span><button id="qpDone" class="primary">貼好了</button>
      </div>
    </dialog>`);
  const dlg = $('qpDialog');

  let rows = []; // { id, name, rarity, slot, previous, fits, failures, text }，新的在前
  let slots = [];
  let queue = Promise.resolve();

  function message(text, bad) {
    $('qpMsg').textContent = text;
    $('qpMsg').classList.toggle('bad', !!bad);
  }
  const labelOf = (slot) => { const s = slots.find((x) => x.slot === slot); return s ? s.label : slot; };
  // 稀有裝備的名字 POB 只留底材，這裡顯示遊戲裡的名字
  function nameIn(text, fallback) {
    const head = text.split(/\n-{4,}/)[0].split('\n').filter((l) => !/^(物品種類|稀有度|Item Class|Rarity)\s*[:：]/.test(l)).map((l) => l.trim()).filter(Boolean);
    return head.length > 1 ? head[0] + '・' + head[1] : head[0] || fallback;
  }
  // 把 row 從它的部位拿下來，放回原本那件
  async function putBack(row) {
    if (!row.slot) return;
    await App.call('items.equip', { slot: row.slot, id: row.previous || 0 });
    const old = rows.find((r) => r.id === row.previous);
    if (old) { old.slot = row.slot; old.moved = false; }
    row.slot = null;
  }
  const colored = (i) => `<span style="color:${COLOR[i.rarity] || ink('#e6dfd0')}">${escapeHtml(i.name)}</span>`;

  function render() {
    const pasted = new Set(rows.map((r) => r.slot).filter(Boolean));
    const names = new Map(rows.map((r) => [r.id, r.name]));
    $('qpCount').textContent = `這次貼了 ${rows.length} 件`;
    $('qpSlots').innerHTML = slots.map((s) => `<div class="qp-slot${s.id ? '' : ' empty'}${pasted.has(s.slot) ? ' new' : ''}">` +
      `<small>${escapeHtml(s.label)}</small>${s.id ? colored({ ...s, name: names.get(s.id) || s.name }) : '<span class="muted">還沒貼</span>'}</div>`).join('');
    $('qpRows').innerHTML = rows.map((r) => `<li data-id="${r.id}">
      <div class="qp-row">${colored(r)}
        <select aria-label="${escapeHtml(r.name)} 的部位"${r.fits.length ? '' : ' disabled'}>${r.slot ? '' : `<option value="">${r.fits.length ? '選部位' : '現在沒有能放的部位'}</option>`}${r.fits.map((f) => `<option value="${escapeHtml(f)}"${f === r.slot ? ' selected' : ''}>${escapeHtml(labelOf(f))}</option>`).join('')}</select>
        <button class="qp-del" title="拿掉這件，換回原本的">拿掉</button></div>
      ${r.failures.length ? `<div class="warn small">這 ${r.failures.length} 行看不懂，沒有算進去：<br>${r.failures.map(escapeHtml).join('<br>')}</div>` : ''}</li>`).join('');
  }

  async function refresh() {
    slots = await App.call('quickpaste.slots');
    render();
  }
  const doneSlots = () => rows.map((r) => r.slot).filter(Boolean);
  // 還沒有部位的（例如先貼箭袋才貼弓、還沒點珠寶插槽），之後有位置就補上
  async function place(row) {
    const r = await App.call('quickpaste.equip', { id: row.id, done: doneSlots() });
    row.fits = r.fits;
    if (!r.slot) return false;
    for (const other of rows) if (other !== row && other.slot === r.slot) other.slot = null;
    row.slot = r.slot;
    row.previous = r.previous;
    return true;
  }
  async function placeWaiting() {
    for (const row of [...rows].reverse()) if (!row.slot && !row.moved) await place(row);
  }

  // 一次貼好幾件也可以：每件都是「物品種類:」開頭
  const split = (text) => text.replace(/\r\n?/g, '\n').split(/\n(?=(?:物品種類|Item Class)\s*[:：])/).map((x) => x.trim()).filter(Boolean);

  async function add(text) {
    if (!/(物品種類|稀有度|Item Class|Rarity)\s*[:：]/.test(text)) { message('這不是裝備文字。先在遊戲裡把滑鼠移到裝備上，按 Ctrl+C。', true); return; }
    if (rows.some((r) => r.text === text)) { message('這件剛剛貼過了。回遊戲對下一件按 Ctrl+C 再貼。', true); return; }
    let r;
    try { r = await App.call('items.addFromText', { text }); } catch (e) { message('這件貼不進來：' + e.message, true); return; }
    const row = { id: r.item.id, name: nameIn(text, r.item.name), rarity: r.item.rarity, failures: r.failures, fits: [], text };
    rows.unshift(row);
    const ok = await place(row);
    if (ok) await placeWaiting();
    await refresh();
    if (ok) message(`${row.name} 穿到「${labelOf(row.slot)}」了`);
    else message(row.fits.length ? `${row.name} 能放的部位都貼過了，請在下面選要換掉哪一格。` : `${row.name} 現在沒有能放的部位，先放在清單裡。${r.item.type === 'Jewel' ? '珠寶要先在天賦樹點出插槽。' : ''}`, true);
  }
  // 一件一件排隊做，連按 Ctrl+V 不會打架
  let waiting = 0;
  function enqueue(fn) {
    waiting++;
    dlg.setAttribute('aria-busy', 'true');
    queue = queue.then(fn).then(() => (waiting > 1 ? null : App.refreshPanel())).catch((e) => message(e.message, true)).then(() => {
      if (!--waiting) dlg.removeAttribute('aria-busy');
    });
    return queue;
  }

  document.addEventListener('paste', (e) => { // 聽整頁：按過「拿掉」之後焦點不一定還在視窗裡
    if (!dlg.open) return;
    const text = e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (!waiting) message('放裝備中…');
    enqueue(async () => { for (const one of split(text)) await add(one); });
  });
  $('qpRows').addEventListener('change', (e) => {
    const row = rows.find((r) => r.id === +e.target.closest('li').dataset.id);
    const to = e.target.value;
    if (!row || !to) return;
    enqueue(async () => {
      await putBack(row);
      slots = await App.call('quickpaste.slots');
      const before = (slots.find((s) => s.slot === to) || {}).id || 0;
      const other = rows.find((r) => r !== row && r.slot === to);
      await App.call('items.equip', { slot: to, id: row.id });
      if (other) { other.slot = null; other.moved = true; }
      Object.assign(row, { slot: to, previous: before, moved: true });
      await refresh();
      message(`${row.name} 改到「${labelOf(to)}」了`);
    });
  });
  $('qpRows').addEventListener('click', (e) => {
    if (!e.target.closest('.qp-del')) return;
    const row = rows.find((r) => r.id === +e.target.closest('li').dataset.id);
    enqueue(async () => {
      if (!rows.includes(row)) return;
      await putBack(row);
      await App.call('items.delete', { id: row.id });
      for (const r of rows) if (r.previous === row.id) r.previous = row.previous;
      rows = rows.filter((r) => r !== row);
      await refresh();
      message(`${row.name} 拿掉了`);
    });
  });

  async function open() {
    if (!App.state.info) { // 還沒開 Build：先開一個空白的
      await App.busy('新建 Build', async () => {
        await App.call('build.new', {});
        App.state.file = null;
        await App.refreshPanel();
      });
      App.onBuildChanged.forEach((fn) => fn());
    }
    message('');
    dlg.showModal();
    dlg.focus();
    // 裝備頁可能已經刪掉或換掉貼過的，照目前的 Build 對一次
    await enqueue(async () => {
      const have = new Set((await App.call('items.list')).map((i) => i.id));
      rows = rows.filter((r) => have.has(r.id));
      await refresh();
      for (const r of rows) if (r.slot && !slots.some((s) => s.slot === r.slot && s.id === r.id)) { r.slot = null; r.moved = true; }
      await placeWaiting();
      await refresh();
    });
  }
  function leave(tab) {
    dlg.close();
    if (tab) document.querySelector(`#tabs .tab[data-tab="${tab}"]`).click();
  }
  dlg.addEventListener('close', () => document.dispatchEvent(new CustomEvent('buildedited')));
  $('qpDone').addEventListener('click', () => leave('items'));
  $('qpTree').addEventListener('click', () => leave('tree'));
  $('qpSkills').addEventListener('click', () => leave('skills'));
  App.onBuildChanged.push(() => { rows = []; });

  function button(id, before, primary) {
    const b = document.createElement('button');
    b.id = id;
    b.type = 'button';
    b.textContent = '連續貼裝備';
    if (primary) b.className = 'primary';
    b.addEventListener('click', open);
    before.before(b);
  }
  button('btnQuickPaste', $('btnPasteItem'), true);
  $('btnPasteItem').classList.remove('primary');
  button('upQuickPaste', $('upNew'));
})();
