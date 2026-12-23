chrome.runtime.onMessage.addListener((msg) => {
  fetch('http://127.0.0.1:47625/watch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Pom': '1' },
    body: JSON.stringify(msg),
  }).catch(() => {}); // Pom not running
});
