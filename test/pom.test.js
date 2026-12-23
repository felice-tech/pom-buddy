const test = require('node:test');
const assert = require('node:assert');
const { Pomodoro } = require('../app/pomodoro');
const { Sessions } = require('../app/sessions');
const { createServer } = require('../app/server');
const { merge } = require('../hooks/install');

test('pomodoro: pause keeps time, 4th focus gives a long break', () => {
  let t = 0;
  const p = new Pomodoro({}, () => t);
  p.start(); t += 60000; p.pause(); t += 999999;
  assert.equal(p.remaining(), 24 * 60000);
  for (let i = 1; i <= 4; i++) {
    p.start(); t += p.remaining(); assert.equal(p.tick(), 'focus');
    assert.equal(p.phase, i === 4 ? 'long' : 'short');
    p.start(); t += p.remaining(); p.tick();
  }
});

test('claude code events drive the mood', () => {
  const s = new Sessions();
  const ev = (hook_event_name, extra) => s.hook({ session_id: 'a', cwd: '/x/shop', hook_event_name, ...extra });
  assert.equal(ev('UserPromptSubmit'), null);
  assert.equal(s.mood(), 'working');
  assert.equal(ev('PermissionRequest'), 'needs');
  assert.equal(ev('Notification', { notification_type: 'permission_prompt' }), null); // no double bark
  ev('PostToolUse');
  assert.equal(ev('PreToolUse', { tool_name: 'AskUserQuestion' }), 'needs');
  ev('PostToolUse');
  assert.equal(ev('Stop'), 'done');
  ev('Notification', { notification_type: 'idle_prompt' });
  assert.equal(s.mood(), 'done');
  s.seen();
  assert.equal(s.mood(), 'idle');
});

test('watcher: working then idle means done, once', () => {
  const s = new Sessions();
  const w = (state) => s.watch({ id: 'web:1', state, source: 'claude.ai' });
  assert.equal(w('idle'), null);
  w('working');
  assert.equal(w('idle'), 'done');
  assert.equal(w('idle'), null);
});

test('server accepts our events and rejects others', async () => {
  const got = [];
  const server = createServer({ onHook: (b) => got.push(b), onWatch: () => {} });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/hook`;
  const post = (headers, body = '{"a":1}') => fetch(url, { method: 'POST', headers, body }).then((r) => r.status);
  assert.equal(await post({}), 403);
  assert.equal(await post({ 'X-Pom': '1' }, 'nope'), 400);
  assert.equal(await post({ 'X-Pom': '1' }), 204);
  assert.equal(got.length, 1);
  server.close();
});

test('hook install keeps your own hooks and is reversible', () => {
  const mine = { model: 'x', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say hi' }] }] } };
  const twice = merge(merge(mine));
  assert.equal(twice.hooks.Stop.length, 2);
  assert.deepEqual(merge(twice, true), mine);
});

test('rubbing: back-and-forth strokes count, a straight or jittery swipe does not', () => {
  const { createRubDetector } = require('../app/rub');
  const r = createRubDetector();
  let t = 0, happy = false;
  const go = (xs) => { for (const x of xs) happy = r.move(x, 50, (t += 16)); };
  go([0, 10, 20, 30, 29, 40, 50, 49, 60, 70, 69, 80]); // straight with jitter
  assert.equal(happy, false);
  r.reset();
  go([0, 10, 20, 30, 20, 10, 0, 10, 20, 30, 20, 10, 0]); // three strokes back and forth
  assert.equal(happy, true);
  t += 2000; go([1]); // stopped rubbing
  assert.equal(happy, false);
});

test('meetings: warns 5 and 1 minutes before, once each', () => {
  const { Meetings } = require('../app/meetings');
  const m = new Meetings();
  const start = Date.parse('2026-12-23T10:00:00Z');
  const ev = (id, extra = {}) => ({ id, title: id, start: new Date(start).toISOString(), ...extra });
  m.update([
    ev('Standup', { link: 'https://meet.google.com/abc' }),
    ev('Declined', { declined: true }),
    ev('Cancelled', { cancelled: true }),
    ev('Holiday', { allDay: true }),
  ]);
  const at = (minsBefore) => m.tick(start - minsBefore * 60000);
  assert.equal(at(10), null);
  assert.deepEqual(at(5), { title: 'Standup', link: 'https://meet.google.com/abc', start, mins: 5 });
  assert.equal(at(4), null);
  assert.equal(at(1).mins, 1);
  assert.equal(at(0.5), null);
  assert.equal(m.current.title, 'Standup');
  m.tick(start + 6 * 60000);
  assert.equal(m.current, null); // bubble goes away after the meeting starts

  const late = new Meetings(); // Pom started 30 s before a meeting: one 1-minute warning only
  late.update([ev('Sync', { link: 'javascript:alert(1)' })]);
  const w = late.tick(start - 30000);
  assert.equal(w.mins, 1);
  assert.equal(w.link, null); // only https links are opened
  assert.equal(late.tick(start - 20000), null);
});

test('autostart: copies the app out of protected folders and points the login agent at the copy', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const autostart = require('../app/autostart');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pom-home-'));
  autostart.enable({ electron: '/A & B/Electron', appDir: path.join(__dirname, '..'), home });
  assert.ok(autostart.isEnabled(home));
  const dest = autostart.runtimeDir(home);
  for (const f of ['app/main.js', 'mac/calendar.swift', 'package.json']) assert.ok(fs.existsSync(path.join(dest, f)), f);
  const src = path.join(__dirname, '..', 'mac', 'calendar.swift');
  assert.equal(Math.round(fs.statSync(path.join(dest, 'mac', 'calendar.swift')).mtimeMs), Math.round(fs.statSync(src).mtimeMs));
  const xml = fs.readFileSync(autostart.file(home), 'utf8');
  assert.ok(xml.includes(`<string>/A &amp; B/Electron</string><string>${dest}</string>`));
  assert.match(xml, /<key>RunAtLoad<\/key><true\/>/);
  autostart.disable(home);
  assert.ok(!autostart.isEnabled(home));
  assert.ok(!fs.existsSync(dest));
  fs.rmSync(home, { recursive: true });
});

test('close button: hides a waiting session until its state changes', () => {
  const { Sessions } = require('../app/sessions');
  const s = new Sessions();
  s.set('a', 'needs', 'Claude Code', 'one');
  s.set('b', 'done', 'Claude Code', 'two');
  s.close();
  assert.deepEqual(s.list().map((x) => [x.id, x.closed]), [['a', true]]); // done cleared, needs hidden
  s.set('a', 'needs', 'Claude Code', 'one');
  assert.equal(s.list()[0].closed, true); // same state again: still hidden
  s.set('a', 'working', 'Claude Code', 'one');
  assert.equal(s.set('a', 'needs', 'Claude Code', 'one'), 'needs');
  assert.equal(s.list()[0].closed, false); // asks again: shows again
});
