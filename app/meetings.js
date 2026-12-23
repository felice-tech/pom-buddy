'use strict';
// Decides when to warn about upcoming meetings. No Google or Electron code here, so it is easy to test.
const WARN_MINUTES = [5, 1];
const KEEP_BUBBLE = 5 * 60000; // after the start time

/** Event from mac/calendar.swift -> { key, title, start, link }, or null when there is nothing to warn about. */
function toMeeting(e) {
  if (e.cancelled || e.declined || e.allDay || !Date.parse(e.start)) return null;
  return {
    key: `${e.id}@${e.start}`, // a moved meeting gets warned about again
    title: e.title || '(No title)',
    start: Date.parse(e.start),
    link: e.link && /^https:\/\//.test(e.link) ? e.link : null,
  };
}

class Meetings {
  constructor() { this.list = []; this.warned = new Map(); this.current = null; }
  update(events) {
    this.list = events.map(toMeeting).filter(Boolean);
    const keys = new Set(this.list.map((m) => m.key));
    for (const key of this.warned.keys()) if (!keys.has(key)) this.warned.delete(key);
  }
  /** Call often. Returns a new warning { title, link, start, mins } or null. */
  tick(now) {
    let fresh = null;
    for (const m of this.list) {
      const left = m.start - now;
      if (left <= 0) continue;
      const step = WARN_MINUTES.filter((w) => left <= w * 60000).pop(); // smallest threshold reached
      if (step === undefined || this.warned.get(m.key) <= step) continue;
      this.warned.set(m.key, step);
      fresh = { title: m.title, link: m.link, start: m.start, mins: Math.max(1, Math.round(left / 60000)) };
    }
    if (fresh) this.current = fresh;
    if (this.current && now > this.current.start + KEEP_BUBBLE) this.current = null;
    return fresh;
  }
  dismiss() { this.current = null; }
}
module.exports = { Meetings, toMeeting };
