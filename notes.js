// POB 台服版 新介面：筆記頁（存進 Build 檔，和舊介面同一份筆記）
(function () {
  const App = window.App;
  const $ = (id) => document.getElementById(id);
  const COLORS = [
    ['一般', '^xC8C8C8'], ['魔法', '^x8888FF'], ['稀有', '^xFFFF77'], ['傳奇', '^xAF6025'],
    ['火焰', '^xB97123'], ['冰冷', '^x3F6DB3'], ['閃電', '^xADAA47'], ['混沌', '^xD02090'],
    ['力量', '^xD9542F'], ['敏捷', '^x35C44A'], ['智慧', '^x4573D6'], ['預設', '^7'],
  ];

  const page = $('tab-notes');
  page.innerHTML = `
    <div class="items-toolbar">
      ${COLORS.map(([n, c]) => `<button class="small" data-color="${c}" style="color:${c === '^7' ? ink('#c8c8c8') : ink('#' + c.slice(2))}">${n}</button>`).join('')}
      <span class="muted small">選取文字再按顏色；^ 加顏色碼的寫法和舊 POB 相同。</span>
    </div>
    <div class="notes-layout">
      <textarea id="notesText" spellcheck="false" placeholder="這個 Build 的筆記…"></textarea>
      <div id="notesPreview" class="card-box notes-preview"></div>
    </div>`;

  let timer = null;
  function preview() {
    $('notesPreview').innerHTML = $('notesText').value.split('\n').map((l) => `<div>${pobColor(l, '#c8c8c8') || '&nbsp;'}</div>`).join('');
  }
  async function save() {
    clearTimeout(timer);
    timer = null;
    await App.call('notes.set', { text: $('notesText').value });
    await App.refreshPanel();
  }
  $('notesText').addEventListener('input', () => {
    preview();
    clearTimeout(timer);
    timer = setTimeout(save, 600);
  });
  page.querySelector('.items-toolbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-color]');
    if (!b) return;
    const ta = $('notesText');
    const { selectionStart: a, selectionEnd: z, value } = ta;
    ta.value = value.slice(0, a) + b.dataset.color + value.slice(a, z) + (z > a ? '^7' : '') + value.slice(z);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = a + b.dataset.color.length + (z - a);
    preview();
    save();
  });
  async function load() {
    if (!App.state.info) return;
    const r = await App.call('notes.get');
    $('notesText').value = r.text;
    preview();
  }
  document.addEventListener('tabshown', (e) => { if (e.detail === 'notes') load(); else if (timer) save(); });
  App.onBuildChanged.push(() => { if (!page.hidden) load(); });
})();
