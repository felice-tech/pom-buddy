'use strict';
// Reads upcoming meetings from the macOS Calendar app, which syncs your Google account.
// A tiny helper app (built once from mac/calendar.swift) does the reading and exits, so
// nothing extra keeps running. macOS asks once for Calendar access for "Pom Buddy Calendar".
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'mac', 'calendar.swift');
const INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key><string>com.pom-buddy.calendar</string>
  <key>CFBundleName</key><string>Pom Buddy Calendar</string>
  <key>CFBundleExecutable</key><string>PomCalendar</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
  <key>NSCalendarsFullAccessUsageDescription</key><string>Pom Buddy warns you 5 and 1 minutes before your meetings.</string>
  <key>NSCalendarsUsageDescription</key><string>Pom Buddy warns you 5 and 1 minutes before your meetings.</string>
</dict>
</plist>
`;

const run = (cmd, args, opts = {}) => new Promise((resolve, reject) =>
  execFile(cmd, args, opts, (err) => (err ? reject(err) : resolve())));
const fail = (code, message) => Object.assign(new Error(message), { code });

async function build(dir) {
  const bundle = path.join(dir, 'PomCalendar.app');
  const bin = path.join(bundle, 'Contents', 'MacOS', 'PomCalendar');
  if (fs.existsSync(bin) && fs.statSync(bin).mtimeMs > fs.statSync(SRC).mtimeMs) return bundle;
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  fs.writeFileSync(path.join(bundle, 'Contents', 'Info.plist'), INFO_PLIST);
  try {
    await run('xcrun', ['swiftc', '-O', SRC, '-o', bin]);
    await run('codesign', ['--force', '--sign', '-', bundle]); // lets macOS remember the Calendar permission
  } catch {
    try { fs.unlinkSync(bin); } catch {}
    throw fail('build', 'Could not build the calendar helper. Run: xcode-select --install');
  }
  return bundle;
}

/** Resolves with { matched, events }. matched is false when no calendar is named after `account`. */
async function upcoming({ dir, account }) {
  const bundle = await build(dir);
  const out = path.join(dir, 'calendar.json');
  try { fs.unlinkSync(out); } catch {}
  // -n: always a fresh helper; -g -j: stay in the background and hidden; -W: wait until it exits.
  await run('open', ['-n', '-g', '-j', '-W', bundle, '--args', account, out], { timeout: 120000 }).catch(() => {});
  // `open -W` sometimes returns before the helper has written its answer, so wait up to 5 s for it.
  let r;
  for (let i = 0; i < 25 && !r; i++) {
    try { r = JSON.parse(fs.readFileSync(out, 'utf8')); } catch { await new Promise((ok) => setTimeout(ok, 200)); }
  }
  if (!r) throw fail('nodata', 'The calendar helper gave no answer.');
  if (r.error === 'noaccess') {
    throw fail('noaccess', 'Allow "Pom Buddy Calendar" in System Settings > Privacy & Security > Calendars, then tick Meeting alerts again.');
  }
  return r;
}
module.exports = { upcoming, build };
