// CoreFactory server without dependencies: static files + one special world behind a password.
//   node tools/server.mjs        -> http://localhost:8080
// Playing, saving, replacing and restarting that world needs the password from COREFACTORY_WORLD_KEY. Everybody else
// has a world of their own in the browser and only learns whether the special world is switched on.
// The game itself runs in the browser; the server only checks that what it stores is a save, and keeps older versions.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { access, constants, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createHash, timingSafeEqual } from 'node:crypto';
import { extname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const root = join(import.meta.dirname, '..'), port = Number(process.env.PORT) || 8080, host = process.env.HOST || '127.0.0.1';
const data = process.env.COREFACTORY_DATA || join(root, 'data'), MIN_KEY = 8, worldKey = process.env.COREFACTORY_WORLD_KEY || '';
const LIMIT = { body: 2 * 1024 * 1024, unpacked: 16 * 1024 * 1024, tries: 10, allTries: 200, windowMs: 10 * 60 * 1000, copies: 150, copyEveryMs: Number(process.env.COREFACTORY_COPY_MS ?? 10 * 60 * 1000) };

// only what the browser needs
const PUBLIC = /^(index\.html|manifest\.webmanifest|LICENSE|(src|vendor|music)\/([\w-]+\/)*[\w.-]+\.(js|css|mp3|md|LICENSE))$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8', '': 'text/plain; charset=utf-8' };

// ---------- world ----------
const file = join(data, 'world.json'), copies = join(data, 'copies');
let world = { rev: 0, at: null, dev: '', save: null }, usable = false, copied = 0, queue = Promise.resolve();
try {
  await mkdir(copies, { recursive: true }); await access(copies, constants.W_OK); await access(data, constants.W_OK); usable = true;
} catch (e) { console.warn(`No shared world: ${data} is not writable (${e.code}).`); }
if (usable) {
  let text = null; try { text = await readFile(file, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (text !== null) world = JSON.parse(text); // a damaged file stops the server instead of being overwritten
}
if (worldKey && worldKey.length < MIN_KEY) console.warn(`COREFACTORY_WORLD_KEY is shorter than ${MIN_KEY} characters: the shared world is off.`);
const keyOn = worldKey.length >= MIN_KEY, hash = s => createHash('sha256').update(s).digest(), keyHash = hash(worldKey);

function inspect(code) { // facts about a save, or throws
  if (typeof code !== 'string') throw new Error('not a save');
  const text = code.startsWith('CF1:') ? gunzipSync(Buffer.from(code.slice(4), 'base64'), { maxOutputLength: LIMIT.unpacked }).toString('utf8') : code;
  const s = JSON.parse(text);
  if (s?.v !== 1 || !s.flags || !Array.isArray(s.pos) || !Array.isArray(s.factory?.list) || !Array.isArray(s.found)) throw new Error('not a save');
  return { played: Math.round(+s.played || 0), buildings: s.factory.list.length, tech: s.factory.tech?.length || 0 };
}
const info = (w, dev) => ({ rev: w.rev, at: w.at, empty: !w.save, played: w.played || 0, buildings: w.buildings || 0, tech: w.tech || 0, mine: !!dev && dev === w.dev });
async function put(path, obj) { await writeFile(`${path}.tmp`, JSON.stringify(obj)); await rename(`${path}.tmp`, path); }
async function keep() { // puts the current world aside
  if (!world.save) return;
  await put(join(copies, `${String(world.rev).padStart(9, '0')}.json`), world); copied = Date.now();
  const all = (await readdir(copies)).filter(n => n.endsWith('.json')).sort(); for (const n of all.slice(0, -LIMIT.copies)) await rm(join(copies, n), { force: true });
}
async function store(next, important) { // automatic saves are only copied now and then, everything else always
  if (important || Date.now() - copied >= LIMIT.copyEveryMs) await keep();
  next.rev = world.rev + 1; next.at = new Date().toISOString(); await put(file, next); world = next;
}
const locked = fn => (queue = queue.then(fn, fn)); // one change at a time

// ---------- password ----------
const tries = new Map(); let allTries = { n: 0, t: 0 };
setInterval(() => { for (const [ip, e] of tries) if (Date.now() - e.t > LIMIT.windowMs) tries.delete(ip); }, 60000).unref();
function refused(req) { // null when the password is right
  if (!keyOn) return [503, 'off'];
  // behind the reverse proxy the client is the last X-Forwarded-For entry, which the proxy itself appended
  const ip = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress || '', now = Date.now();
  if (now - allTries.t > LIMIT.windowMs) allTries = { n: 0, t: now };
  let e = tries.get(ip); if (!e || now - e.t > LIMIT.windowMs) e = { n: 0, t: now };
  if (e.n >= LIMIT.tries || allTries.n >= LIMIT.allTries) return [429, 'wait'];
  let key = ''; try { key = decodeURIComponent(String(req.headers['x-world-key'] || '')); } catch { /* wrong */ }
  if (timingSafeEqual(hash(key), keyHash)) return null;
  e.n++; allTries.n++; tries.set(ip, e); return [403, 'wrong'];
}

function body(req) {
  return new Promise((ok, no) => {
    const parts = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > LIMIT.body) { no(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { no(Object.assign(new Error('not JSON'), { status: 400 })); } }); req.on('error', no);
  });
}
async function api(req, res, url) {
  const reply = (status, obj) => res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(JSON.stringify(obj));
  const what = `${req.method} ${url.pathname}`, dev = String(url.searchParams.get('dev') || '').slice(0, 32);
  if (!usable) return reply(503, { error: 'off' });
  if (what === 'GET /api/world/status') return reply(200, { world: keyOn });
  const no = refused(req); if (no) { req.resume(); return reply(no[0], { error: no[1] }); }
  switch (what) {
    case 'GET /api/world': return reply(200, { ...info(world, dev), ...(url.searchParams.has('info') ? {} : { save: world.save }) });
    case 'GET /api/world/copies': {
      const l = []; for (const n of (await readdir(copies)).filter(n => n.endsWith('.json')).sort().reverse().slice(0, 30)) { try { l.push(info(JSON.parse(await readFile(join(copies, n), 'utf8')))); } catch { /* skip a damaged copy */ } }
      return reply(200, l);
    }
    case 'PUT /api/world': { // { rev, save } saves on top of rev; replace: true puts another save in its place
      const b = await body(req); let facts; try { facts = inspect(b.save); } catch { return reply(400, { error: 'save' }); }
      return locked(async () => {
        // the same browser may follow its own save even if it never got the answer to it
        if (b.rev !== world.rev && !(dev && dev === world.dev && !b.replace)) return reply(409, { error: 'newer', ...info(world, dev) });
        await store({ dev, save: b.save, ...facts }, !!b.replace); reply(200, info(world, dev));
      });
    }
    case 'POST /api/world/restart': return locked(async () => { await store({ dev, save: null }, true); reply(200, info(world, dev)); });
    case 'POST /api/world/restore': {
      const { rev } = await body(req); if (!Number.isInteger(rev) || rev < 1) return reply(400, { error: 'copy' });
      return locked(async () => {
        let c; try { c = JSON.parse(await readFile(join(copies, `${String(rev).padStart(9, '0')}.json`), 'utf8')); } catch { return reply(404, { error: 'copy' }); }
        await store({ dev, save: c.save, played: c.played, buildings: c.buildings, tech: c.tech }, true); reply(200, info(world, dev));
      });
    }
  }
  req.resume(); reply(404, { error: 'unknown' });
}

// ---------- files ----------
async function send(req, res, path) {
  if (!PUBLIC.test(path) || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end('not found');
  let s; try { s = await stat(join(root, path)); } catch { return res.writeHead(404).end('not found'); }
  const etag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`, head = { 'cache-control': 'no-cache', etag, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  if (String(req.headers['if-none-match'] || '').replace(/W\/|-gzip/g, '').includes(etag)) return res.writeHead(304, head).end(); // the proxy marks compressed answers
  res.writeHead(200, { ...head, 'content-type': TYPES[extname(path)] || TYPES[''], 'content-length': s.size }); if (req.method === 'HEAD') return res.end();
  createReadStream(join(root, path)).on('error', () => res.destroy()).pipe(res);
}

const server = createServer((req, res) => {
  let url, path; try { url = new URL(req.url, 'http://x'); path = decodeURIComponent(url.pathname).slice(1) || 'index.html'; } catch { res.writeHead(400).end(); return; }
  if (path === 'healthz') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
  (path.startsWith('api/') ? api(req, res, url) : send(req, res, path)).catch?.(e => {
    if (!e.status) console.error(e); if (!res.headersSent) res.writeHead(e.status || 500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'failed' })); else res.destroy();
  });
});
server.requestTimeout = 60000; server.maxConnections = 400;
server.listen(port, host, () => console.log(`CoreFactory on http://${host}:${port}, shared world ${!usable ? 'off' : keyOn ? 'on' : 'off (no password set)'}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(); queue.finally(() => process.exit(0)); });
