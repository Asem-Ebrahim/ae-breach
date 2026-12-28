import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { createApp } from '../src/app.ts';

const PASSWORDS = { sara: 'sunflower-42', omar: 'blue-kettle-7', nora: 'paper-lantern-9' };

async function open(t: TestContext) {
  const server = createApp().listen(0, '127.0.0.1');
  await new Promise((ready) => server.once('listening', ready));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown, token?: string) => {
    const res = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const as = async (name: keyof typeof PASSWORDS) => (await call('POST', '/login', { email: `${name}@shop.test`, password: PASSWORDS[name] })).body.token as string;
  return { call, as };
}

test('everybody can see the products', async (t) => {
  const { call } = await open(t);
  assert.equal((await call('GET', '/products')).body.length, 3);
});

test('a wrong password does not sign you in', async (t) => {
  const { call } = await open(t);
  assert.equal((await call('POST', '/login', { email: 'sara@shop.test', password: 'guess' })).status, 401);
});

test('orders need a signed-in customer', async (t) => {
  const { call } = await open(t);
  assert.equal((await call('GET', '/orders')).status, 401);
});

test('customers see their own orders only', async (t) => {
  const { call, as } = await open(t);
  const list = (await call('GET', '/orders', undefined, await as('sara'))).body;
  assert.deepEqual(list.map((o: { id: string }) => o.id), ['o101', 'o103']);
});

test('customers can open an order', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('GET', '/orders/o101', undefined, await as('sara'))).body.total, 70);
});

test('customers can order a product', async (t) => {
  const { call, as } = await open(t);
  const order = await call('POST', '/orders', { productId: 'p2', quantity: 3 }, await as('omar'));
  assert.equal(order.status, 201);
  assert.equal(order.body.total, 84);
});

test('unknown products cannot be ordered', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('POST', '/orders', { productId: 'nope', quantity: 1 }, await as('omar'))).status, 400);
});

test('customers can cancel an order', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('DELETE', '/orders/o102', undefined, await as('omar'))).body.cancelled, 'o102');
});

test('nobody cancels the order of somebody else', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('DELETE', '/orders/o101', undefined, await as('omar'))).status, 403);
});

test('customers can open an invoice', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('GET', '/invoices/i901', undefined, await as('sara'))).body.total, 70);
  assert.equal((await call('GET', '/invoices', undefined, await as('sara'))).status, 200);
});

test('customers can change their address', async (t) => {
  const { call, as } = await open(t);
  const token = await as('sara');
  assert.equal((await call('PATCH', '/me/address', { address: '9 Hill Lane' }, token)).status, 200);
  assert.equal((await call('GET', '/me', undefined, token)).body.address, '9 Hill Lane');
});

test('an address cannot be empty', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('PATCH', '/me/address', { address: ' ' }, await as('sara'))).status, 400);
});

test('the welcome voucher gives credit', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('POST', '/me/voucher', { code: 'WELCOME10' }, await as('omar'))).body.credit, 10);
});

test('only managers see the customers', async (t) => {
  const { call, as } = await open(t);
  assert.equal((await call('GET', '/admin/customers', undefined, await as('omar'))).status, 403);
  assert.equal((await call('GET', '/admin/customers', undefined, await as('nora'))).body.length, 3);
});

test('managers can change a price', async (t) => {
  const { call, as } = await open(t);
  const token = await as('nora');
  assert.equal((await call('PATCH', '/admin/products/p1', { price: 30 }, token)).body.price, 30);
  assert.equal((await call('PATCH', '/admin/products/p1', { price: -5 }, token)).status, 400);
});
