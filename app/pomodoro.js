'use strict';
const DEFAULTS = { focus: 25, short: 5, long: 15, every: 4 };

class Pomodoro {
  constructor(cfg = {}, now = Date.now) {
    this.cfg = { ...DEFAULTS, ...cfg };
    this.now = now;
    this.done = 0;
    this.reset();
  }
  length(phase) { return this.cfg[phase] * 60000; }
  reset() {
    this.phase = 'focus';
    this.running = false;
    this.left = this.length('focus');
    this.endAt = 0;
  }
  remaining() { return this.running ? Math.max(0, this.endAt - this.now()) : this.left; }
  start() {
    if (this.running) return;
    this.endAt = this.now() + this.left;
    this.running = true;
  }
  pause() {
    this.left = this.remaining();
    this.running = false;
  }
  next(completed) {
    if (this.phase === 'focus') {
      if (completed) this.done++;
      this.phase = completed && this.done % this.cfg.every === 0 ? 'long' : 'short';
    } else {
      this.phase = 'focus';
    }
    this.running = false;
    this.left = this.length(this.phase);
  }
  skip() { this.next(false); }
  setMinutes(focus, short) {
    const ok = (n) => Number.isInteger(n) && n >= 1 && n <= 180;
    if (ok(focus)) this.cfg.focus = focus;
    if (ok(short)) this.cfg.short = short;
    this.reset();
  }
  /** Returns the phase that just ended, or null. */
  tick() {
    if (!this.running || this.remaining() > 0) return null;
    const ended = this.phase;
    this.next(true);
    return ended;
  }
  snapshot() {
    return { phase: this.phase, running: this.running, remaining: this.remaining(),
      done: this.done, focus: this.cfg.focus, short: this.cfg.short };
  }
}
module.exports = { Pomodoro };
