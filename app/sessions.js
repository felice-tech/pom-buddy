'use strict';
// Tracks what every Claude session is doing: 'working' | 'needs' | 'done'.
const STALE_WORKING = 30 * 60000; // Esc in Claude Code sends no event
const STALE_OTHER = 12 * 3600000;
const RANK = { needs: 3, done: 2, working: 1 };
const ASKING_TOOLS = new Set(['AskUserQuestion', 'ExitPlanMode']);

function fromHook(body) {
  const event = body.hook_event_name;
  switch (event) {
    case 'UserPromptSubmit': case 'PostToolUse': case 'PostToolUseFailure': return 'working';
    case 'PreToolUse': return ASKING_TOOLS.has(body.tool_name) ? 'needs' : 'working';
    case 'PermissionRequest': return 'needs';
    case 'Notification':
      return ['permission_prompt', 'elicitation_dialog', 'agent_needs_input']
        .includes(body.notification_type) ? 'needs' : null;
    case 'Stop': return 'done';
    case 'StopFailure': return 'needs';
    case 'SessionEnd': return 'gone';
    default: return null;
  }
}

class Sessions {
  constructor(now = Date.now) { this.map = new Map(); this.now = now; }
  /** Returns 'needs' or 'done' when that is news worth announcing, else null. */
  set(id, state, source, label) {
    const old = this.map.get(id);
    if (state === 'gone' || state === 'idle') { this.map.delete(id); return null; }
    const same = old && old.state === state;
    // A closed bubble stays closed until that session's state changes.
    this.map.set(id, { id, state, source, label, at: this.now(), closed: same && !!old.closed });
    if (same) return null;
    return state === 'working' ? null : state;
  }
  hook(body) {
    const state = fromHook(body);
    if (!state || !body.session_id) return null;
    const label = String(body.cwd || '').split('/').filter(Boolean).pop() || 'session';
    return this.set(`code:${body.session_id}`, state, 'Claude Code', label);
  }
  /** Web and desktop watchers only report working / needs / idle. */
  watch({ id, state, source, label }) {
    if (!id || !['working', 'needs', 'idle'].includes(state)) return null;
    const old = this.map.get(id);
    if (state === 'idle') {
      // working/needs -> idle means the reply finished; keep "done" until seen.
      if (!old) return null;
      if (old.state === 'done') return null;
      return this.set(id, 'done', source, label || old.label);
    }
    return this.set(id, state, source, label || 'chat');
  }
  prune() {
    for (const [id, s] of this.map) {
      const age = this.now() - s.at;
      if (age > (s.state === 'working' ? STALE_WORKING : STALE_OTHER)) this.map.delete(id);
    }
  }
  seen() { for (const [id, s] of this.map) if (s.state === 'done') this.map.delete(id); }
  /** The bubble's close button: clears "done" and hides "needs" until it changes. */
  close() { this.seen(); for (const s of this.map.values()) if (s.state === 'needs') s.closed = true; }
  list() {
    return [...this.map.values()].sort((a, b) => RANK[b.state] - RANK[a.state] || b.at - a.at);
  }
  mood() { return this.list()[0]?.state || 'idle'; }
}
module.exports = { Sessions, fromHook };
