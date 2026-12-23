'use strict';
// Adds (or removes, with --remove) the Pom hooks in ~/.claude/settings.json.
const fs = require('fs');
const os = require('os');
const path = require('path');

const MARK = '127.0.0.1:47625/hook';
const COMMAND = `curl -s -m 1 -X POST http://${MARK} -H 'X-Pom: 1' -H 'Content-Type: application/json' --data-binary @- >/dev/null 2>&1 || true`;
const EVENTS = ['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure',
  'PermissionRequest', 'Notification', 'Stop', 'StopFailure', 'SessionEnd'];

function merge(settings, remove) {
  const hooks = { ...settings.hooks };
  for (const event of EVENTS) {
    const groups = (hooks[event] || [])
      .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command).includes(MARK)) }))
      .filter((g) => g.hooks.length);
    if (!remove) groups.push({ hooks: [{ type: 'command', command: COMMAND, timeout: 5 }] });
    if (groups.length) hooks[event] = groups; else delete hooks[event];
  }
  const out = { ...settings, hooks };
  if (!Object.keys(hooks).length) delete out.hooks;
  return out;
}

if (require.main === module) {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const file = path.join(dir, 'settings.json');
  let current = {};
  if (fs.existsSync(file)) {
    try { current = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch { console.error(`${file} is not valid JSON, so I left it unchanged.`); process.exit(1); }
    fs.copyFileSync(file, `${file}.pom-backup`);
  }
  const remove = process.argv.includes('--remove');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(merge(current, remove), null, 2) + '\n');
  console.log(remove ? 'Pom hooks removed.' : `Pom hooks added to ${file}. Restart any open Claude Code sessions.`);
}
module.exports = { merge };
