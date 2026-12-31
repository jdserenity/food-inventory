import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('inventory and grocery API persists and protects data', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pantry-test-')); const dbPath = join(dir, 'food.db');
  let server = createApp({ dbPath, token: 'secret' }); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { if (server.listening) await new Promise(resolve => server.close(resolve)); rmSync(dir, { recursive: true, force: true }); });
  const request = async (path, method = 'GET', body, token = 'secret') => { const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); return [response.status, await response.json()]; };
  assert.equal((await request('/api/state', 'GET', undefined, 'wrong'))[0], 401);
  assert.equal((await request('/api/foods', 'POST', { name: 'Bad', quantity: -1, unit: 'g' }))[0], 400);
  const [created, food] = await request('/api/foods', 'POST', { name: 'Oats', quantity: 10, unit: 'servings', minimum: 2, price: 0.5, calories: 150, protein: 5 }); assert.equal(created, 201);
  assert.equal((await request(`/api/foods/${food.id}/consume`, 'POST', { amount: 11 }))[0], 409);
  assert.equal((await request(`/api/foods/${food.id}/consume`, 'POST', { amount: 3 }))[1].quantity, 7);
  assert.equal((await request(`/api/foods/${food.id}`, 'PATCH', { minimum: 8 }))[1].minimum, 8);
  const grocery = (await request('/api/groceries', 'POST', { name: 'Milk' }))[1];
  assert.equal((await request(`/api/groceries/${grocery.id}`, 'PATCH', { done: true }))[0], 200);
  await new Promise(resolve => server.close(resolve)); server = createApp({ dbPath, token: 'secret' }); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const data = (await request('/api/state'))[1]; assert.equal(data.foods[0].quantity, 7); assert.equal(data.groceries[0].done, 1);
  assert.equal((await request(`/api/groceries/${grocery.id}`, 'DELETE'))[0], 200);
});
