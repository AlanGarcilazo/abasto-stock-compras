import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import { useDispatch, useSelector } from 'react-redux'
import { ArrowDownToLine, Plus, Trash2, X } from 'lucide-react'
import {
  date,
  orderCode,
  orderStatus,
  received,
  save,
  total,
  type Inventory,
  type Order,
  type Product,
} from './data'
import { receipt, type RootState } from './store'
import { Status } from './Panel'

export type Modal =
  | { type: 'product' }
  | { type: 'order'; product?: Product }
  | { type: 'detail' | 'receive'; orderId: string }
type Props = {
  modal: Modal
  inventory: Inventory
  close: () => void
  open: (modal: Modal) => void
  saved: (message: string, id: string) => Promise<void>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export default function Forms({ modal, inventory, close, open, saved }: Props) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef<{ json: string; key: string } | null>(null)
  const firstProduct = modal.type === 'order' ? modal.product : undefined
  const [rows, setRows] = useState([
    {
      productId: firstProduct?.id || inventory.products[0]?.id || '',
      quantity: String(firstProduct ? Math.max(1, firstProduct.minimum - firstProduct.stock) : 1),
    },
  ])
  const draft = useSelector((state: RootState) => state.receipt)
  const dispatch = useDispatch()
  const order = 'orderId' in modal ? inventory.orders.find((o) => o.id === modal.orderId) : undefined
  const byId = new Map(inventory.products.map((p) => [p.id, p]))
  const title =
    modal.type === 'product'
      ? 'Nuevo producto'
      : modal.type === 'order'
        ? 'Nueva orden de compra'
        : modal.type === 'receive'
          ? 'Registrar recepción'
          : 'Detalle de orden'
  function row(index: number, field: string, value: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)))
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const val = (name: string) => String(data.get(name) || '').trim()
    let path = '',
      body: unknown,
      message = ''
    if (modal.type === 'product') {
      path = '/products'
      message = 'Producto agregado al inventario.'
      body = {
        sku: val('sku'),
        name: val('name'),
        category: val('category'),
        unit: val('unit'),
        opening: Number(val('opening')),
        minimum: Number(val('minimum')),
      }
    } else if (modal.type === 'order') {
      path = '/orders'
      message = 'Orden de compra emitida.'
      body = {
        supplier: val('supplier'),
        items: rows.map((r) => ({ ...r, quantity: Number(r.quantity) })),
      }
    } else if (modal.type === 'receive' && order) {
      const items = order.lines
        .map((l) => ({ productId: l.productId, quantity: Number(draft.amounts[l.productId] || 0) }))
        .filter((l) => l.quantity > 0)
      if (!items.length) {
        setError('Ingresá al menos una unidad recibida.')
        return
      }
      path = '/orders/' + order.id + '/receipts'
      message = 'Recepción registrada. Stock y orden actualizados.'
      body = { reference: draft.reference.trim(), items }
    } else return
    const json = JSON.stringify([path, body])
    if (request.current?.json !== json) request.current = { json, key: crypto.randomUUID() }
    setBusy(true)
    setError('')
    try {
      const result = await save(path, body, request.current.key)
      await saved(message, result.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la operación.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open fullWidth maxWidth="sm" onClose={busy ? undefined : close} aria-labelledby="form-title">
      <form onSubmit={submit}>
        <DialogTitle id="form-title" component="h2" className="dialogtitle">
          {title}
          <button
            type="button"
            className="arrowbutton"
            onClick={close}
            disabled={busy}
            aria-label="Cerrar"
          >
            <X size={19} />
          </button>
        </DialogTitle>
        <DialogContent dividers>
          <div className="formbody">
            {modal.type === 'product' && (
              <>
                <Field label="Nombre del producto">
                  <input
                    name="name"
                    autoFocus
                    maxLength={90}
                    required
                    placeholder="Ej. Caja de archivo"
                  />
                </Field>
                <div className="fieldpair">
                  <Field label="SKU">
                    <input
                      name="sku"
                      pattern="[A-Za-z0-9][A-Za-z0-9._\-]*"
                      maxLength={24}
                      required
                      placeholder="Ej. EMB-005"
                    />
                  </Field>
                  <Field label="Categoría">
                    <select name="category">
                      {inventory.categories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="Unidad de medida">
                  <select name="unit">
                    {inventory.units.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <div className="fieldpair">
                  <Field label="Stock inicial">
                    <input
                      type="number"
                      name="opening"
                      min="0"
                      max="100000"
                      step="1"
                      required
                      defaultValue="0"
                    />
                  </Field>
                  <Field label="Stock mínimo">
                    <input
                      type="number"
                      name="minimum"
                      min="0"
                      max="100000"
                      step="1"
                      required
                      defaultValue="1"
                    />
                  </Field>
                </div>
              </>
            )}
            {modal.type === 'order' && (
              <>
                <Field label="Proveedor">
                  <input
                    name="supplier"
                    list="suppliers"
                    maxLength={80}
                    required
                    autoFocus
                    placeholder="Escribí o elegí un proveedor"
                  />
                  <datalist id="suppliers">
                    {inventory.suppliers.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </Field>
                {rows.map((r, i) => (
                  <div className="orderrow" key={i}>
                    <Field label={'Producto ' + (i + 1)}>
                      <select
                        value={r.productId}
                        onChange={(e) => row(i, 'productId', e.target.value)}
                        required
                      >
                        {inventory.products
                          .filter(
                            (p) =>
                              p.id === r.productId || !rows.some((other) => other.productId === p.id),
                          )
                          .map((p) => (
                            <option value={p.id} key={p.id}>
                              {p.name} · {p.sku}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label={'Cantidad ' + (i + 1)}>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        max="100000"
                        required
                        value={r.quantity}
                        onChange={(e) => row(i, 'quantity', e.target.value)}
                      />
                    </Field>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        aria-label={'Quitar producto ' + (i + 1)}
                        className="arrowbutton"
                        onClick={() => setRows(rows.filter((_, j) => i !== j))}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
                {rows.length < Math.min(40, inventory.products.length) && (
                  <button
                    type="button"
                    className="textlink"
                    onClick={() =>
                      setRows([
                        ...rows,
                        {
                          productId: inventory.products.find(
                            (p) => !rows.some((r) => r.productId === p.id),
                          )!.id,
                          quantity: '1',
                        },
                      ])
                    }
                  >
                    <Plus size={15} /> Agregar producto
                  </button>
                )}
              </>
            )}
            {order && (
              <>
                <div className="ordermeta">
                  <div>
                    <b className="mono">{orderCode(order.number)}</b>
                    <span>
                      {order.supplier} · {date(order.created)}
                    </span>
                  </div>
                  <Status status={orderStatus(order)} />
                </div>
                {modal.type === 'detail' && (
                  <>
                    <div className="progresslabel">
                      <span>Recepción acumulada</span>
                      <b>
                        {received(order)} / {total(order)} unidades
                      </b>
                    </div>
                    <progress value={received(order)} max={total(order)} />
                    <div className="lines">
                      {order.lines.map((l) => (
                        <div key={l.productId}>
                          <span>
                            <b>{byId.get(l.productId)?.name}</b>
                            <small>{byId.get(l.productId)?.sku}</small>
                          </span>
                          <span>
                            {l.quantity - l.received} pendientes
                            <small>
                              {l.received} de {l.quantity} recibidas
                            </small>
                          </span>
                        </div>
                      ))}
                    </div>
                    {inventory.movements.some((m) => m.purchaseId === order.id) && (
                      <section className="receiptlist">
                        <h3>Remitos de esta orden</h3>
                        {Array.from(
                          new Set(
                            inventory.movements
                              .filter((m) => m.purchaseId === order.id)
                              .map((m) => m.receiptId),
                          ),
                        ).map((id) => {
                          const group = inventory.movements.filter(
                            (m) => m.receiptId === id && m.purchaseId === order.id,
                          )
                          return (
                            <p key={id}>
                              <b>{group[0].reference}</b>
                              <span>
                                {date(group[0].occurred)} · {group.reduce((n, m) => n + m.units, 0)}{' '}
                                unidades
                              </span>
                            </p>
                          )
                        })}
                      </section>
                    )}
                  </>
                )}
                {modal.type === 'receive' && (
                  <>
                    <Field label="Número de remito">
                      <input
                        autoFocus
                        maxLength={80}
                        required
                        value={draft.reference}
                        placeholder="Ej. R-000245"
                        onChange={(e) => dispatch(receipt.reference(e.target.value))}
                      />
                    </Field>
                    {order.lines
                      .filter((l) => l.quantity > l.received)
                      .map((l) => (
                        <div className="receiveline" key={l.productId}>
                          <span>
                            <b>{byId.get(l.productId)?.name}</b>
                            <small>
                              {l.quantity - l.received} pendientes · {byId.get(l.productId)?.sku}
                            </small>
                          </span>
                          <Field label={'Recibir ' + byId.get(l.productId)?.sku}>
                            <input
                              type="number"
                              min="0"
                              max={l.quantity - l.received}
                              step="1"
                              placeholder="0"
                              value={draft.amounts[l.productId] ?? ''}
                              onChange={(e) =>
                                dispatch(receipt.amount({ id: l.productId, value: e.target.value }))
                              }
                            />
                          </Field>
                        </div>
                      ))}
                  </>
                )}
              </>
            )}
            {error && (
              <div className="formerror" role="alert">
                {error}
              </div>
            )}
          </div>
        </DialogContent>
        <DialogActions className="actions">
          <Button type="button" color="inherit" onClick={close} disabled={busy}>
            {modal.type === 'detail' ? 'Cerrar' : 'Cancelar'}
          </Button>
          {modal.type === 'detail' ? (
            order &&
            received(order) < total(order) && (
              <Button
                variant="contained"
                disableElevation
                type="button"
                startIcon={<ArrowDownToLine size={16} />}
                onClick={() => {
                  dispatch(receipt.reset())
                  open({ type: 'receive', orderId: order.id })
                }}
              >
                Registrar recepción
              </Button>
            )
          ) : (
            <Button variant="contained" disableElevation type="submit" disabled={busy}>
              {busy
                ? 'Guardando…'
                : modal.type === 'order'
                  ? 'Emitir orden'
                  : modal.type === 'product'
                    ? 'Agregar producto'
                    : 'Confirmar recepción'}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  )
}
