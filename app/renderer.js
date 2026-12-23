'use strict';
const $ = (id) => document.getElementById(id);
const pet = $('pet'), panel = $('panel'), bubble = $('bubble'), msg = $('msg');
const PHASE = { focus: 'Focus', short: 'Short break', long: 'Long break' };
const ICON = { needs: '🟠', done: '🟢', working: '🔵' };
const fmt = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

let inside = false, down = null, moved = false, listKey = '';
function setInside(v) { if (v !== inside) { inside = v; window.pom.hit(v); } }

// Rubbing the Pom (moving back and forth over him, no button held) makes him happy.
const dog = $('dog'), rub = createRubDetector();
let happyTimer = 0, lastHeart = 0;
function heart() {
  const h = document.createElement('span');
  h.className = 'heart';
  h.textContent = '♥';
  h.style.left = `${35 + Math.random() * 70}px`;
  h.addEventListener('animationend', () => h.remove());
  pet.append(h);
}
function petted(now) {
  dog.classList.add('petted');
  clearTimeout(happyTimer);
  happyTimer = setTimeout(() => dog.classList.remove('petted'), 1200);
  if (now - lastHeart > 300) { lastHeart = now; heart(); }
}

addEventListener('mousemove', (e) => {
  if (down) {
    if (!moved && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 4) { moved = true; window.pom.dragStart(); }
    return;
  }
  setInside(!!e.target.closest?.('.hit'));
  if (!e.target.closest?.('#pet')) rub.reset();
  else if (rub.move(e.screenX, e.screenY, e.timeStamp)) petted(e.timeStamp);
});
pet.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  rub.reset();
  down = { x: e.screenX, y: e.screenY }; moved = false;
  pet.setPointerCapture(e.pointerId);
});
function release() {
  if (!down) return;
  down = null;
  if (moved) window.pom.dragEnd();
  else { panel.hidden = !panel.hidden; window.pom.cmd('seen'); }
}
pet.addEventListener('pointerup', release);
pet.addEventListener('pointercancel', release);

for (const id of ['toggle', 'skip', 'reset']) $(id).onclick = () => window.pom.cmd(id);
for (const id of ['focus', 'short']) $(id).onchange = () => window.pom.cmd('minutes', Number($('focus').value), Number($('short').value));
let showingMeeting = false;
// Meeting bubble: the link joins, anywhere else dismisses.
bubble.onclick = (e) => window.pom.cmd(!showingMeeting ? 'seen' : e.target.closest('.join') ? 'meeting' : 'meeting-dismiss');
$('close').onclick = (e) => { e.stopPropagation(); window.pom.cmd(showingMeeting ? 'meeting-dismiss' : 'close'); };
const shortLink = (link) => { const u = new URL(link); return u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, ''); };
function el(className, text, title) {
  const d = document.createElement('div');
  d.className = className;
  d.textContent = text;
  if (title) d.title = title;
  return d;
}

window.pom.onState(({ pomo, sessions, mood, meeting, flipped }) => {
  document.body.classList.toggle('flipped', !!flipped);
  $('phase').textContent = PHASE[pomo.phase];
  $('count').textContent = `🍅 ${pomo.done}`;
  $('time').textContent = fmt(pomo.remaining);
  $('toggle').textContent = pomo.running ? 'Pause' : 'Start';
  for (const id of ['focus', 'short']) if (document.activeElement !== $(id)) $(id).value = pomo[id];
  $('chip').hidden = !pomo.running;
  $('chip').textContent = `${pomo.phase === 'focus' ? '🍅' : '☕'} ${fmt(pomo.remaining)}`;

  const resting = mood === 'idle' && pomo.running && pomo.phase !== 'focus';
  pet.className = `hit ${meeting ? 'needs' : resting ? 'sleeping' : mood}`;

  const top = sessions.find((s) => s.state !== 'working' && !s.closed);
  showingMeeting = !!meeting;
  bubble.hidden = !meeting && !top;
  if (meeting) {
    const mins = Math.ceil((meeting.start - Date.now()) / 60000);
    const head = `📅 ${meeting.title} ${mins > 0 ? `in ${mins} min` : 'now'}`;
    const key = `${head}|${meeting.link}`;
    bubble.className = 'hit meeting';
    if (bubble.dataset.key !== key) { // rebuild only on change, so the link does not flicker under the mouse
      bubble.dataset.key = key;
      msg.replaceChildren(el('', head), meeting.link
        ? el('join', `🔗 ${shortLink(meeting.link)}`, `Join: ${meeting.link}`)
        : el('hint', 'click to dismiss'));
    }
  } else if (!bubble.hidden) {
    bubble.dataset.key = '';
    bubble.className = `hit ${top.state}`;
    msg.textContent = `${top.state === 'needs' ? 'Woof! I need your answer' : 'Woof! All done'} (${top.source} · ${top.label})`;
  }

  const key = JSON.stringify(sessions.map((s) => [s.id, s.state, s.label]));
  if (key === listKey) return;
  listKey = key;
  $('list').replaceChildren(...(sessions.length ? sessions : [null]).map((s) => {
    const li = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = s ? `${ICON[s.state]} ${s.source} · ${s.label}` : 'No Claude activity yet';
    li.append(text);
    if (s) { li.title = 'Click to remove'; li.onclick = () => window.pom.cmd('forget', s.id); }
    return li;
  }));
});
