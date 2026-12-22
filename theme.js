// 外觀：蘇打／櫻花／手帳／暗金（最早的樣子）。在 <head> 直接載入（不 defer），畫面出來前就套好，才不會閃一下
(function () {
  const THEMES = [['soda', '蘇打'], ['sakura', '櫻花'], ['techo', '手帳'], ['gold', '暗金']];
  const KEY = 'rksaTheme';
  const root = document.documentElement;
  let cur = 'soda';
  try { cur = localStorage.getItem(KEY) || cur; } catch (e) { /* 不能存就用預設 */ }
  if (!THEMES.some(([id]) => id === cur)) cur = 'soda';
  root.dataset.theme = cur;

  document.addEventListener('DOMContentLoaded', () => {
    const box = document.createElement('div');
    box.id = 'themes';
    box.setAttribute('aria-label', '換顏色');
    const draw = () => {
      box.innerHTML = THEMES.map(([id, label]) => `<button type="button" data-t="${id}" title="換成${label}" aria-label="換成${label}" aria-pressed="${id === cur}">${label}</button>`).join('');
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      cur = b.dataset.t;
      root.dataset.theme = cur;
      try { localStorage.setItem(KEY, cur); } catch (err) { /* 這次有效，下次回預設 */ }
      draw();
    });
    draw();
    document.getElementById('topbar').append(box);
  });
})();
