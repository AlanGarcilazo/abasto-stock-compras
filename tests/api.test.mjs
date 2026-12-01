import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

const base = process.env.ABASTO_TEST_URL || 'http://127.0.0.1:5294'
function client() {
  const token = randomUUID()
  async function api(path, { body, key = randomUUID(), method = body ? 'POST' : 'GET' } = {}) {
    const response = await fetch(base + '/api' + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        'Idempotency-Key': key,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    })
    const text = await response.text()
    return { status: response.status, data: text ? JSON.parse(text) : null }
  }
  return {
    api,
    open: () => api('/session', { method: 'POST' }),
    state: async () => (await api('/state')).data,
  }
}
const quantities = (id, quantity) => [{ productId: id, quantity }]
const select = (state, id) => state.products.find((p) => p.id === id)
const order = (state, id) => state.orders.find((o) => o.id === id)
const moves = (state, id) => state.movements.filter((m) => m.purchaseId === id)

test('orden de 10, recepción de 6, reintento y cierre de las 4 pendientes', async () => {
  const c = client()
  assert.equal((await c.open()).status, 204)
  const before = await c.state()
  const p = before.products[0]
  const create = await c.api('/orders', {
    body: { supplier: 'Proveedor de prueba', items: quantities(p.id, 10) },
  })
  assert.equal(create.status, 200)
  const id = create.data.id,
    path = '/orders/' + id + '/receipts',
    key = randomUUID()
  const body = { reference: 'REM-6', items: quantities(p.id, 6) }
  const [a, b] = await Promise.all([c.api(path, { body, key }), c.api(path, { body, key })])
  assert.deepEqual([a.status, b.status], [200, 200])
  assert.equal(a.data.id, b.data.id)
  assert.notEqual(a.data.replayed, b.data.replayed)
  const partial = await c.state()
  assert.equal(select(partial, p.id).stock, p.stock + 6)
  assert.equal(order(partial, id).lines[0].quantity - order(partial, id).lines[0].received, 4)
  assert.equal(moves(partial, id).length, 1)
  assert.equal(moves(partial, id)[0].reference, 'REM-6')
  assert.equal(moves(partial, id)[0].receiptId, a.data.id)
  assert.equal((await c.api(path, { key, body: { ...body, reference: 'otro' } })).status, 409)
  assert.equal((await c.api(path, { body: { ...body, items: quantities(p.id, 5) } })).status, 409)
  const competing = await Promise.all([
    c.api(path, { body: { reference: 'REM-final-A', items: quantities(p.id, 4) } }),
    c.api(path, { body: { reference: 'REM-final-B', items: quantities(p.id, 4) } }),
  ])
  assert.deepEqual(competing.map((x) => x.status).sort(), [200, 409])
  await c.open()
  const final = await c.state()
  assert.equal(select(final, p.id).stock, p.stock + 10)
  assert.equal(order(final, id).lines[0].received, 10)
  assert.equal(moves(final, id).length, 2)
})

test('una recepción inválida revierte todas sus líneas y cada sesión tiene un depósito propio', async () => {
  const c = client(),
    other = client()
  await Promise.all([c.open(), other.open()])
  const initial = await c.state(),
    [p, q] = initial.products
  const items = [...quantities(p.id, 2), ...quantities(q.id, 3)]
  const result = await c.api('/orders', { body: { supplier: 'Mayorista de prueba', items } })
  const path = '/orders/' + result.data.id + '/receipts'
  assert.equal(
    (
      await c.api(path, {
        body: { reference: 'incompleto', items: [...quantities(p.id, 1), ...quantities(q.id, 4)] },
      })
    ).status,
    409,
  )
  const after = await c.state()
  assert.deepEqual(
    order(after, result.data.id).lines.map((x) => x.received),
    [0, 0],
  )
  assert.equal(select(after, p.id).stock, p.stock)
  assert.equal(moves(after, result.data.id).length, 0)
  assert.equal((await other.api(path, { body: { reference: 'AJENO', items } })).status, 404)
  assert.equal((await other.api('/orders', { body: { supplier: 'Prueba', items } })).status, 400)
  assert.ok(!(await other.state()).orders.some((o) => o.id === result.data.id))
})

test('altas, SKU únicos, saldo inicial y validaciones', async () => {
  const c = client()
  await c.open()
  const p = {
    sku: 'test-01',
    name: 'Cajas de prueba',
    category: 'Embalaje',
    unit: 'caja',
    opening: 2,
    minimum: 6,
  }
  const result = await c.api('/products', { body: p })
  assert.equal(result.status, 200)
  const s = await c.state()
  assert.equal(select(s, result.data.id).sku, 'TEST-01')
  assert.equal(s.movements.find((m) => m.productId === result.data.id).units, 2)
  assert.equal((await c.api('/products', { body: p })).status, 409)
  assert.equal((await c.api('/products', { body: { ...p, sku: 'TEST-02', opening: -1 } })).status, 400)
  assert.equal(
    (
      await c.api('/orders', {
        body: {
          supplier: 'Ficticio',
          items: [...quantities(result.data.id, 3), ...quantities(result.data.id, 1)],
        },
      })
    ).status,
    400,
  )
  assert.equal((await fetch(base + '/api/state')).status, 401)
})
