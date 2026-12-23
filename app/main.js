'use strict';
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, Notification, nativeImage, shell, powerMonitor } = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { Pomodoro } = require('./pomodoro');
const { Sessions } = require('./sessions');
const { createServer, PORT } = require('./server');
const desktop = require('./desktop-watcher');
const autostart = require('./autostart');
const macCalendar = require('./mac-calendar');
const { Meetings } = require('./meetings');

// Meeting alerts read the macOS Calendar app, which syncs your Google account (README section 5).
// Optional "calendarAccount" in settings.json picks one account's calendar; without it, all calendars are watched.
const CALENDAR_POLL = 2 * 60000;

const W = 260, H = 440;
const PET = 154; // the dog's strip at one end of the window: bottom, or top when flipped
const mac = process.platform === 'darwin';
let win, tray, drag = null, settings = {}, pomo, note, polling = false;
const sessions = new Sessions();
const meetings = new Meetings();
const file = () => path.join(app.getPath('userData'), 'settings.json');
const load = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return {}; } };
const save = () => { try { fs.writeFileSync(file(), JSON.stringify(settings)); } catch {} };

function push(extra) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('state', {
    pomo: pomo.snapshot(), sessions: sessions.list(), mood: sessions.mood(), meeting: meetings.current,
    sound: settings.sound !== false, flipped: !!settings.flipped, ...extra,
  });
}

function alert(title, body, sound, onClick) {
  if (settings.sound !== false && mac) execFile('afplay', [`/System/Library/Sounds/${sound}.aiff`], () => {});
  if (!Notification.isSupported()) return;
  note = new Notification({ title, body, silent: true }); // kept so the click handler survives
  if (onClick) note.on('click', onClick);
  note.show();
}

const joinMeeting = (m) => { if (m?.link) shell.openExternal(m.link); };

async function pollCalendar(firstTime) {
  if (!mac || !settings.calendar || polling) return;
  polling = true;
  try {
    const account = String(settings.calendarAccount || '');
    const { matched, events } = await macCalendar.upcoming({ dir: app.getPath('userData'), account });
    meetings.update(events);
    if (firstTime) {
      alert('Meeting alerts are on', matched
        ? `Pom warns you 5 and 1 minutes before meetings on ${account}.`
        : account
          ? `No ${account} calendar found, so Pom watches all your calendars. Add the account in System Settings > Internet Accounts.`
          : 'Pom warns you 5 and 1 minutes before meetings on all your calendars.', 'Glass');
    }
  } catch (e) {
    if (e.code !== 'nodata') { // nodata is a hiccup; try again next time
      setCalendar(false);
      alert('Meeting alerts are off', e.message, 'Basso');
    }
  } finally { polling = false; }
}

function setCalendar(on) {
  settings.calendar = on;
  save();
  if (!on) { meetings.update([]); meetings.dismiss(); }
  updateMenu();
  push();
  if (on) pollCalendar(true);
}

function warnMeeting(m) {
  const when = m.mins <= 1 ? 'in 1 minute' : `in ${m.mins} minutes`;
  alert(`Meeting ${when}`, m.title + (m.link ? ' · click to join' : ''), m.mins <= 1 ? 'Sosumi' : 'Submarine',
    () => joinMeeting(m));
}

function announce(kind) {
  if (!kind) return push();
  const s = sessions.list().find((x) => x.state === kind);
  const where = s ? `${s.source} · ${s.label}` : 'Claude';
  if (kind === 'needs') alert('Claude needs your answer', where, 'Funk');
  else alert('Claude finished', where, 'Glass');
  push({ bark: kind });
}

// Where the dog's strip starts inside the window.
const petOffset = () => (settings.flipped ? 0 : H - PET);

/** Window position from settings, moved so the dog itself stays on screen. */
function place() {
  const area = screen.getPrimaryDisplay().workArea;
  let { x = area.x + area.width - W - 20, y = area.y + area.height - H } = settings;
  const petY = y + petOffset();
  const d = screen.getDisplayNearestPoint({ x: x + W / 2, y: petY + PET / 2 }).workArea;
  x = Math.min(Math.max(x, d.x - W / 2), d.x + d.width - W / 2);
  y = Math.min(Math.max(petY, d.y), d.y + d.height - PET) - petOffset();
  return { x: Math.round(x), y: Math.round(y) };
}

function createWindow() {
  win = new BrowserWindow({
    width: W, height: H, ...place(),
    transparent: true, frame: false, resizable: false, hasShadow: false,
    // Both are needed for macOS to let the window reach above the menu bar, so the dog can sit in a top corner.
    enableLargerThanScreen: true, roundedCorners: false,
    alwaysOnTop: true, skipTaskbar: true, fullscreenable: false,
    type: mac ? 'panel' : undefined,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  if (mac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  win.setIgnoreMouseEvents(true, { forward: true }); // empty space stays click-through
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.on('did-finish-load', () => push());
}

function createTray() {
  tray = new Tray(nativeImage.createEmpty());
  if (mac) tray.setTitle('🐶');
  tray.setToolTip('Pom Buddy');
  updateMenu();
}

function updateMenu() {
  const menu = () => Menu.buildFromTemplate([
    { label: 'Show Pom', click: () => {
      delete settings.x; delete settings.y; delete settings.flipped;
      win.setBounds({ ...place(), width: W, height: H }); win.show(); push();
    } },
    { label: 'Hide Pom', click: () => win.hide() },
    { label: 'Sounds', type: 'checkbox', checked: settings.sound !== false,
      click: (i) => { settings.sound = i.checked; save(); push(); } },
    { label: 'Watch Claude desktop chat', type: 'checkbox', checked: !!settings.desktop, visible: mac,
      click: (i) => { settings.desktop = i.checked; save(); watchDesktop(); } },
    { label: 'Open at login', type: 'checkbox', checked: autostart.isEnabled(), visible: mac,
      click: (i) => { if (i.checked) autostart.enable({ electron: process.execPath, appDir: app.getAppPath() }); else autostart.disable(); updateMenu(); } },
    { label: 'Meeting alerts (Calendar app)', type: 'checkbox', checked: !!settings.calendar, visible: mac,
      click: (i) => setCalendar(i.checked) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu());
}

function watchDesktop() {
  if (!mac) return;
  if (!settings.desktop) return desktop.stop();
  desktop.start({
    dir: app.getPath('userData'),
    onState: (state) => announce(sessions.watch({ id: 'desktop', state, source: 'Claude app', label: 'chat' })),
    onError: (msg) => { settings.desktop = false; save(); updateMenu(); alert('Desktop watcher is off', msg, 'Basso'); },
  });
}

ipcMain.on('hit', (_e, inside) => win.setIgnoreMouseEvents(!inside, { forward: true }));
ipcMain.on('drag-start', () => {
  const c = screen.getCursorScreenPoint(), [x, y] = win.getPosition();
  clearInterval(drag);
  // setBounds keeps the size fixed when crossing displays with different scaling
  drag = setInterval(() => {
    const n = screen.getCursorScreenPoint();
    win.setBounds({ x: x + n.x - c.x, y: y + n.y - c.y, width: W, height: H });
  }, 16);
});
ipcMain.on('drag-end', () => {
  clearInterval(drag);
  const [x, y] = win.getPosition();
  const petY = y + petOffset();
  const d = screen.getDisplayNearestPoint({ x: x + W / 2, y: petY + PET / 2 }).workArea;
  // Dropped in the top half: open the panel and bubble below the dog instead of above it.
  settings.flipped = petY + PET / 2 < d.y + d.height / 2;
  settings.x = x;
  settings.y = petY - petOffset(); // the dog stays where it was dropped
  const p = place();
  [settings.x, settings.y] = [p.x, p.y];
  push();
  win.setBounds({ ...p, width: W, height: H });
  save();
});
ipcMain.on('cmd', (_e, name, a, b) => {
  if (name === 'toggle') pomo.running ? pomo.pause() : pomo.start();
  else if (name === 'skip') pomo.skip();
  else if (name === 'reset') pomo.reset();
  else if (name === 'minutes') { pomo.setMinutes(a, b); settings.focus = pomo.cfg.focus; settings.short = pomo.cfg.short; save(); }
  else if (name === 'seen') sessions.seen();
  else if (name === 'close') sessions.close();
  else if (name === 'forget') sessions.set(a, 'gone');
  else if (name === 'meeting') { joinMeeting(meetings.current); meetings.dismiss(); }
  else if (name === 'meeting-dismiss') meetings.dismiss();
  push();
});

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  if (mac) app.dock.hide();
  settings = load();
  pomo = new Pomodoro(Object.fromEntries(['focus', 'short'].filter((k) => settings[k]).map((k) => [k, settings[k]])));
  const server = createServer({
    onHook: (b) => announce(sessions.hook(b)),
    onWatch: (b) => announce(sessions.watch(b)),
  });
  server.on('error', (e) => alert('Pom cannot hear Claude', `Port ${PORT}: ${e.code}`, 'Basso'));
  server.listen(PORT, '127.0.0.1');
  // Keep the login copy up to date when started from the project folder (npm start)
  if (mac && autostart.isEnabled() && app.getAppPath() !== autostart.runtimeDir()) {
    try { autostart.enable({ electron: process.execPath, appDir: app.getAppPath() }); } catch {}
  }
  createWindow();
  createTray();
  watchDesktop();
  pollCalendar();
  setInterval(pollCalendar, CALENDAR_POLL);
  powerMonitor.on('resume', () => pollCalendar());
  setInterval(() => {
    const ended = pomo.tick();
    sessions.prune();
    if (ended === 'focus') alert('Focus done 🍅', 'Time for a break.', 'Hero');
    else if (ended) alert('Break over', 'Ready for the next focus?', 'Ping');
    const meeting = meetings.tick(Date.now());
    if (meeting) warnMeeting(meeting);
    push(ended ? { bark: 'timer' } : undefined);
  }, 500);
});
app.on('window-all-closed', () => app.quit());
