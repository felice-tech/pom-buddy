'use strict';
// Spots rubbing: quick back-and-forth strokes. A direction change counts only when the
// strokes on both sides of it are at least `stroke` px, so jitter on a straight swipe is ignored.
function createRubDetector({ stroke = 12, flips = 3, within = 1200 } = {}) {
  const axes = [{}, {}];
  let times = [];
  const reset = () => { for (const a of axes) Object.assign(a, { last: null, dir: 0, run: 0, prev: 0 }); times = []; };
  reset();
  return {
    reset,
    // Returns true while the pointer is being rubbed.
    move(x, y, now) {
      [x, y].forEach((v, i) => {
        const a = axes[i];
        const d = a.last === null ? 0 : v - a.last;
        a.last = v;
        if (!d) return;
        if (Math.sign(d) !== a.dir) { a.prev = a.run; a.dir = Math.sign(d); a.run = 0; }
        const before = a.run;
        a.run += Math.abs(d);
        if (a.prev >= stroke && before < stroke && a.run >= stroke) times.push(now);
      });
      times = times.filter((t) => now - t <= within);
      return times.length >= flips;
    },
  };
}
if (typeof module !== 'undefined') module.exports = { createRubDetector };
