'use strict';
// Starts the Pom when you log in to your Mac, with a LaunchAgent in ~/Library/LaunchAgents.
// Runs the Electron binary directly, so it does not need Node or Terminal at login.
// macOS does not let login items read ~/Downloads, ~/Documents or ~/Desktop, so the
// small app code is copied to Application Support and started from there.
const fs = require('fs');
const os = require('os');
const path = require('path');

const LABEL = 'com.pom-buddy.app';
const file = (home = os.homedir()) => path.join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`);
const runtimeDir = (home = os.homedir()) => path.join(home, 'Library', 'Application Support', 'pom-buddy', 'runtime');
const RUNTIME_FILES = ['app', 'mac', 'package.json'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function plist({ electron, appDir, home = os.homedir() }) {
  const log = path.join(home, 'Library', 'Logs', 'pom-buddy.log');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${esc(electron)}</string><string>${esc(appDir)}</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Interactive</string>
  <key>StandardOutPath</key><string>${esc(log)}</string>
  <key>StandardErrorPath</key><string>${esc(log)}</string>
</dict>
</plist>
`;
}

/** Takes effect at the next login. Quitting from the 🐶 menu still quits until then. */
function enable({ electron, appDir, home }) {
  const dest = runtimeDir(home);
  if (path.resolve(appDir) !== dest) {
    fs.rmSync(dest, { recursive: true, force: true });
    // Keeping timestamps stops the Swift helpers from being rebuilt, which would reset their macOS permissions.
    for (const f of RUNTIME_FILES) fs.cpSync(path.join(appDir, f), path.join(dest, f), { recursive: true, preserveTimestamps: true });
  }
  fs.mkdirSync(path.dirname(file(home)), { recursive: true });
  fs.writeFileSync(file(home), plist({ electron, appDir: dest, home }));
}
function disable(home) {
  try { fs.unlinkSync(file(home)); } catch {}
  fs.rmSync(runtimeDir(home), { recursive: true, force: true });
}
const isEnabled = (home) => fs.existsSync(file(home));

if (require.main === module) {
  if (process.argv.includes('--remove')) { disable(); console.log('Pom will no longer start at login.'); }
  else {
    enable({ electron: require('electron'), appDir: path.join(__dirname, '..') }); // the electron package exports its binary path
    console.log(`Pom will start when you log in (${file()}).`);
  }
}
module.exports = { enable, disable, isEnabled, plist, file, runtimeDir };
