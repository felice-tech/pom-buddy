'use strict';
// Builds mac/watcher.swift once, then reads "working" / "needs" / "idle" lines from it.
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
let child = null, run = 0;

function stop() { run++; child?.kill(); child = null; }

function start({ dir, onState, onError }) {
  stop();
  const mine = run;
  const src = path.join(__dirname, '..', 'mac', 'watcher.swift');
  const bin = path.join(dir, 'claude-watcher');
  const launch = () => {
    if (mine !== run) return;
    child = spawn(bin, [], { stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d;
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const l of lines) {
        if (l === 'noaccess') onError('Allow it in System Settings > Privacy & Security > Accessibility, then tick the menu item again.');
        else onState(l);
      }
    });
    child.on('error', (e) => onError(e.message));
  };
  if (fs.existsSync(bin) && fs.statSync(bin).mtimeMs > fs.statSync(src).mtimeMs) return launch();
  execFile('xcrun', ['swiftc', '-O', src, '-o', bin], (err) => {
    if (err) return onError('Could not build the helper. Run: xcode-select --install');
    launch();
  });
}
process.on('exit', stop);
module.exports = { start, stop };
