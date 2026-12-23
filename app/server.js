'use strict';
const http = require('http');
const PORT = 47625;

// Loopback only. The custom header forces a CORS preflight that is never
// answered, so ordinary web pages cannot send fake events.
function createServer({ onHook, onWatch }) {
  return http.createServer((req, res) => {
    const end = (code) => { res.statusCode = code; res.end(); };
    if (req.method !== 'POST' || req.headers['x-pom'] !== '1') return end(403);
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')) return end(403);
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 5e6) return req.destroy();
      chunks.push(c);
    });
    req.on('end', () => {
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return end(400); }
      if (!body || typeof body !== 'object') return end(400);
      if (req.url === '/hook') onHook(body);
      else if (req.url === '/watch') onWatch(body);
      else return end(404);
      end(204);
    });
  });
}
module.exports = { createServer, PORT };
