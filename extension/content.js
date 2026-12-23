(() => {
  const tab = 'web:' + Math.random().toString(36).slice(2, 10);
  let last = 'idle', idleSince = 0;

  function read() {
    if ([...document.querySelectorAll('button')].some((b) => b.offsetParent &&
        /^(allow once|allow for this (chat|task)|always allow)/i.test(b.textContent.trim()))) return 'needs';
    if (document.querySelector('[data-is-streaming="true"], button[aria-label="Stop response"]')) return 'working';
    return 'idle';
  }
  function send(state) {
    const label = document.title.replace(/\s*[-–\\|]\s*Claude\s*$/, '').slice(0, 40) || 'chat';
    try { chrome.runtime.sendMessage({ id: tab, state, label, source: 'claude.ai' }); } catch {}
  }
  function check() {
    const now = read();
    if (now === 'idle') {
      // wait a moment so a short gap between tool calls is not reported as finished
      if (last === 'idle') return;
      idleSince ||= Date.now();
      if (Date.now() - idleSince < 2000) return;
    }
    idleSince = 0;
    if (now !== last) { last = now; send(now); }
  }
  setInterval(check, 1000);
  // background tabs slow timers down; page changes still wake us
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; check(); }, 500);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-is-streaming'] });
  addEventListener('pagehide', () => { if (last !== 'idle') send('idle'); });
})();
