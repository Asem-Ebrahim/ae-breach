// Loaded into the test run of a copy. Notes which requests the tests send, so that the attacks know what a normal one looks like.
import { appendFileSync } from 'node:fs';
import { Server } from 'node:http';

const file = process.env.AE_TALK;
const emit = Server.prototype.emit;
if (file) Server.prototype.emit = function (event, req, res) {
  if (event === 'request') {
    const parts = [];
    let size = 0;
    const push = req.push;
    req.push = function (chunk, encoding) {
      if (chunk && (size += chunk.length) < 20_000) parts.push(Buffer.from(chunk, encoding));
      return push.call(this, chunk, encoding);
    };
    const url = req.url;
    res.on('finish', () => {
      let body;
      try { body = JSON.parse(Buffer.concat(parts).toString()); } catch { /* not JSON */ }
      try { appendFileSync(file, `${JSON.stringify({ method: req.method, url, body, status: res.statusCode })}\n`); } catch { /* the copy is being removed */ }
    });
  }
  return emit.apply(this, arguments);
};
