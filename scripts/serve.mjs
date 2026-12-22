import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const port = process.env.PORT || 8080;
createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const f = join('docs', p === '/' ? 'index.html' : p.replace(/\.\./g, ''));
  let body;
  try { body = await readFile(f); } catch { return res.writeHead(404).end('not found'); }
  res.writeHead(200, { 'content-type': types[extname(f)] || 'text/plain' }).end(body);
}).listen(port, () => console.log(`http://localhost:${port}`));
