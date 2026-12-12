'use strict';
const $ = (id) => document.getElementById(id);
const card = $('card');
const setText = (id, text) => { const node = $(id); if (node.textContent !== text) node.textContent = text; };

window.clk.onView((view) => {
  card.dataset.phase = view.phase;
  const docked = view.layout === 'taskbar';
  document.body.classList.toggle('taskbar', docked);
  document.body.classList.toggle('dark', docked ? view.systemDark : view.dark); // docked text follows the Windows theme, like the taskbar
  const root = document.documentElement.style;
  root.setProperty('--accent', view.accent);
  root.setProperty('--bg', view.bg);
  setText('label', view.label);
  setText('big', view.big);
  setText('sub', docked ? view.subShort : view.sub);
  $('fill').style.width = `${Math.round(view.fraction * 1000) / 10}%`;
  $('ring').style.strokeDashoffset = String(69.115 * (1 - view.fraction));
});

// Manual drag so right-click and double-click keep working (an OS drag region swallows them)
let dragging = false;
card.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('button')) return;
  dragging = true;
  card.setPointerCapture(e.pointerId);
  window.clk.drag('start', e.screenX, e.screenY);
});
card.addEventListener('pointermove', (e) => { if (dragging) window.clk.drag('move', e.screenX, e.screenY); });
const stopDrag = () => { if (dragging) { dragging = false; window.clk.drag('end', 0, 0); } };
card.addEventListener('pointerup', stopDrag);
card.addEventListener('pointercancel', stopDrag);

card.addEventListener('dblclick', () => window.clk.open());
card.addEventListener('contextmenu', (e) => { e.preventDefault(); window.clk.menu(); });
$('hide').addEventListener('click', () => window.clk.hide());
