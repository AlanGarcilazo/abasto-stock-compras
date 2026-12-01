export type Product = {
  id: string
  sku: string
  name: string
  category: string
  unit: string
  stock: number
  minimum: number
}
export type Line = { productId: string; quantity: number; received: number }
export type Order = { id: string; number: number; supplier: string; created: string; lines: Line[] }
export type Movement = {
  id: string
  productId: string
  purchaseId: string | null
  receiptId: string | null
  kind: 'receipt' | 'opening'
  units: number
  occurred: string
  reference: string
}
export type Inventory = {
  products: Product[]
  orders: Order[]
  movements: Movement[]
  categories: string[]
  units: string[]
  suppliers: string[]
}
export type View = 'overview' | 'inventory' | 'orders' | 'movements'
export const orderCode = (number: number) => 'OC-' + String(number).padStart(4, '0')
export const total = (order: Order) => order.lines.reduce((n, l) => n + l.quantity, 0)
export const received = (order: Order) => order.lines.reduce((n, l) => n + l.received, 0)
export const orderStatus = (o: Order) =>
  received(o) === total(o) ? 'Completa' : received(o) ? 'Parcial' : 'Pendiente'
export const low = (p: Product) => p.stock < p.minimum
export const number = (value: number) => value.toLocaleString('es-AR')
export const date = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short' })
    .format(new Date(iso))
    .replace('.', '')
export const unitText = (p: Product, n: number) =>
  n === 1
    ? p.unit
    : ({ unidad: 'unidades', par: 'pares', caja: 'cajas', paquete: 'paquetes', rollo: 'rollos' }[
        p.unit
      ] ?? p.unit)

function workspace() {
  const key = 'abasto.deposito.v1'
  const stored = localStorage.getItem(key)
  if (stored) return stored
  const token = crypto.randomUUID()
  localStorage.setItem(key, token)
  return token
}

async function request(path: string, method = 'GET', body?: unknown, key?: string) {
  const headers: Record<string, string> = { Authorization: 'Bearer ' + workspace() }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (key) headers['Idempotency-Key'] = key
  const response = await fetch('/api' + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  })
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(
      problem?.error ||
        (response.status === 429
          ? 'Hubo demasiados intentos. Volvé a intentar en un minuto.'
          : 'No pudimos conectar con el depósito. Volvé a intentar.'),
    )
  }
  return response.status === 204 ? undefined : response.json()
}
export async function openDepot(): Promise<Inventory> {
  await request('/session', 'POST')
  return request('/state')
}
export const refresh = (): Promise<Inventory> => request('/state')
export const save = (
  path: string,
  body: unknown,
  key: string,
): Promise<{ id: string; replayed: boolean }> => request(path, 'POST', body, key)
