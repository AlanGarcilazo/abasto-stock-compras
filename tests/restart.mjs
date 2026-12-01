import { readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const [mode, file] = process.argv.slice(2)
const base = process.env.ABASTO_TEST_URL || 'http://127.0.0.1:5294'
const probe = mode === 'read' ? JSON.parse(await readFile(file, 'utf8')) : { token: randomUUID() }
const headers = {
  Authorization: 'Bearer ' + probe.token,
  'Content-Type': 'application/json',
  'Idempotency-Key': randomUUID(),
}
if (mode === 'write') {
  assert.equal((await fetch(base + '/api/session', { method: 'POST', headers })).status, 204)
  const result = await fetch(base + '/api/products', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      sku: 'PERSIST-01',
      name: 'Caja persistente',
      category: 'Embalaje',
      unit: 'unidad',
      opening: 17,
      minimum: 4,
    }),
  })
  assert.equal(result.status, 200)
  probe.id = (await result.json()).id
  await writeFile(file, JSON.stringify(probe), { mode: 0o600 })
} else {
  const res = await fetch(base + '/api/state', { headers })
  assert.equal(res.status, 200)
  const state = await res.json()
  assert.equal(state.products.find((p) => p.id === probe.id).stock, 17)
  assert.equal(state.movements.find((m) => m.productId === probe.id).units, 17)
}
