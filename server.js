import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';

const root = dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const number = (value, name) => { const n = Number(value); if (value === '' || value == null || !Number.isFinite(n) || n < 0) throw new Error(`${name} must be zero or greater`); return n; };
const nameValue = (value, label) => { if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) throw new Error(`${label} is required (maximum 120 characters)`); return value.trim(); };
function authorized(req, token) {
  if (!token) return true;
  const expected = Buffer.from(`Bearer ${token}`); const actual = Buffer.from(req.headers.authorization || '');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export function createApp({ dbPath = ':memory:', token = '' } = {}) {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS foods (id INTEGER PRIMARY KEY, name TEXT NOT NULL, quantity REAL NOT NULL, unit TEXT NOT NULL, minimum REAL NOT NULL DEFAULT 0, price REAL NOT NULL DEFAULT 0, calories REAL NOT NULL DEFAULT 0, protein REAL NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS groceries (id INTEGER PRIMARY KEY, name TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);`);
  const server = createServer(async (req, res) => {
    const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET') return send(405, { error: 'Method not allowed' });
        const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        if (!/^[a-zA-Z0-9._-]+$/.test(file)) return send(404, { error: 'Not found' });
        try { const content = readFileSync(join(root, 'public', file)); res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); return res.end(content); } catch { return send(404, { error: 'Not found' }); }
      }
      if (!authorized(req, token)) return send(401, { error: 'Invalid access token' });
      let body = {};
      if (['POST', 'PATCH'].includes(req.method)) {
        let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 16384) return send(413, { error: 'Request too large' }); }
        try { body = JSON.parse(raw); } catch { return send(400, { error: 'Invalid JSON' }); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) return send(400, { error: 'Invalid request' });
      }
      if (url.pathname === '/api/state' && req.method === 'GET') return send(200, { foods: db.prepare('SELECT * FROM foods ORDER BY name COLLATE NOCASE, id').all(), groceries: db.prepare('SELECT * FROM groceries ORDER BY done, id DESC').all() });
      if (url.pathname === '/api/foods' && req.method === 'POST') {
        const data = [nameValue(body.name, 'Name'), number(body.quantity, 'Quantity'), nameValue(body.unit, 'Unit'), number(body.minimum ?? 0, 'Minimum'), number(body.price ?? 0, 'Price'), number(body.calories ?? 0, 'Calories'), number(body.protein ?? 0, 'Protein')];
        const result = db.prepare('INSERT INTO foods (name, quantity, unit, minimum, price, calories, protein) VALUES (?, ?, ?, ?, ?, ?, ?)').run(...data);
        return send(201, db.prepare('SELECT * FROM foods WHERE id = ?').get(result.lastInsertRowid));
      }
      const consume = url.pathname.match(/^\/api\/foods\/(\d+)\/consume$/);
      if (consume && req.method === 'POST') {
        const amount = number(body.amount, 'Amount'); if (!amount) throw new Error('Amount must be greater than zero');
        const result = db.prepare('UPDATE foods SET quantity = quantity - ? WHERE id = ? AND quantity >= ?').run(amount, consume[1], amount);
        if (!result.changes) return send(409, { error: 'Food not found or not enough in inventory' });
        return send(200, db.prepare('SELECT * FROM foods WHERE id = ?').get(consume[1]));
      }
      const food = url.pathname.match(/^\/api\/foods\/(\d+)$/);
      if (food && req.method === 'PATCH') {
        const old = db.prepare('SELECT * FROM foods WHERE id = ?').get(food[1]); if (!old) return send(404, { error: 'Food not found' });
        const values = [nameValue(body.name ?? old.name, 'Name'), number(body.quantity ?? old.quantity, 'Quantity'), nameValue(body.unit ?? old.unit, 'Unit'), number(body.minimum ?? old.minimum, 'Minimum'), number(body.price ?? old.price, 'Price'), number(body.calories ?? old.calories, 'Calories'), number(body.protein ?? old.protein, 'Protein'), old.id];
        db.prepare('UPDATE foods SET name=?, quantity=?, unit=?, minimum=?, price=?, calories=?, protein=? WHERE id=?').run(...values);
        return send(200, db.prepare('SELECT * FROM foods WHERE id = ?').get(old.id));
      }
      if (food && req.method === 'DELETE') { const result = db.prepare('DELETE FROM foods WHERE id = ?').run(food[1]); return send(result.changes ? 200 : 404, { deleted: !!result.changes }); }
      if (url.pathname === '/api/groceries' && req.method === 'POST') { const result = db.prepare('INSERT INTO groceries (name) VALUES (?)').run(nameValue(body.name, 'Name')); return send(201, db.prepare('SELECT * FROM groceries WHERE id = ?').get(result.lastInsertRowid)); }
      const grocery = url.pathname.match(/^\/api\/groceries\/(\d+)$/);
      if (grocery && req.method === 'PATCH') { if (typeof body.done !== 'boolean') return send(400, { error: 'done must be a boolean' }); const result = db.prepare('UPDATE groceries SET done = ? WHERE id = ?').run(Number(body.done), grocery[1]); return result.changes ? send(200, { updated: true }) : send(404, { error: 'Grocery not found' }); }
      if (grocery && req.method === 'DELETE') { const result = db.prepare('DELETE FROM groceries WHERE id = ?').run(grocery[1]); return send(result.changes ? 200 : 404, { deleted: !!result.changes }); }
      return send(404, { error: 'Not found' });
    } catch (error) { return send(400, { error: error.message }); }
  });
  server.on('close', () => db.close()); return server;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const host = process.env.HOST || '127.0.0.1'; const token = process.env.ACCESS_TOKEN || '';
  if (!token && !['127.0.0.1', '::1', 'localhost'].includes(host)) throw new Error('ACCESS_TOKEN is required when listening beyond localhost');
  const port = Number(process.env.PORT || 8788); createApp({ dbPath: process.env.DB_PATH || join(root, 'data', 'food.db'), token }).listen(port, host, () => console.log(`Food inventory running at http://${host}:${port}`));
}
