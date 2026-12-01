import { useEffect, useState } from 'react'
import { Button, Snackbar } from '@mui/material'
import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  History,
  LayoutGrid,
  Menu,
  PackagePlus,
  Plus,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  Warehouse,
  X,
} from 'lucide-react'
import Panel, { Empty, OrderTable, Status } from './Panel'
import Forms, { type Modal } from './Forms'
import {
  date,
  low,
  number,
  openDepot,
  orderCode,
  orderStatus,
  refresh,
  unitText,
  type Inventory,
  type Product,
  type View,
} from './data'

const menu = [
  { id: 'overview', hash: 'resumen', name: 'Resumen', icon: LayoutGrid },
  { id: 'inventory', hash: 'inventario', name: 'Inventario', icon: Boxes },
  { id: 'orders', hash: 'compras', name: 'Órdenes de compra', icon: ClipboardList },
  { id: 'movements', hash: 'movimientos', name: 'Movimientos', icon: History },
] as const
const pageInfo = {
  overview: ['Resumen del depósito', 'Inventario, compras y reposición en un solo lugar.'],
  inventory: ['Inventario', 'Consultá existencias, mínimos y productos por reponer.'],
  orders: ['Órdenes de compra', 'Seguí cada pedido desde la emisión hasta la última entrega.'],
  movements: ['Movimientos', 'Consultá las entradas de mercadería y sus remitos de origen.'],
}
const current = (): View =>
  menu.find((m) => '#' + m.hash === window.location.hash.split('?')[0])?.id || 'overview'
const currentFilter = () =>
  new URLSearchParams(window.location.hash.split('?')[1]).get('estado') || 'Todos'
function route(view: View, filter: string) {
  const page = menu.find((item) => item.id === view)!.hash
  return '#' + page + (filter === 'Todos' ? '' : '?' + new URLSearchParams({ estado: filter }))
}
function normalized(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export default function App() {
  const [view, setView] = useState<View>(current)
  const [data, setData] = useState<Inventory | null>(null)
  const [failure, setFailure] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [drawer, setDrawer] = useState(false)
  const [modal, setModal] = useState<Modal | null>(null)
  const [toast, setToast] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(currentFilter)
  useEffect(() => {
    let active = true
    setFailure('')
    openDepot()
      .then((d) => {
        if (active) setData(d)
      })
      .catch((e) => {
        if (active) setFailure(e.message)
      })
    return () => {
      active = false
    }
  }, [attempt])
  useEffect(() => {
    const handle = () => {
      setView(current())
      setFilter(currentFilter())
      setQuery('')
      setDrawer(false)
    }
    window.addEventListener('hashchange', handle)
    return () => window.removeEventListener('hashchange', handle)
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  function go(next: View, nextFilter = 'Todos') {
    setView(next)
    setDrawer(false)
    setModal(null)
    setQuery('')
    setFilter(nextFilter)
    window.location.hash = route(next, nextFilter)
  }
  const matches = (fields: string[]) => normalized(fields.join(' ')).includes(normalized(query.trim()))
  async function saved(message: string, id: string) {
    const updated = await refresh()
    setData(updated)
    setToast(message)
    if (modal?.type === 'order') {
      go('orders')
      setModal({ type: 'detail', orderId: id })
    } else if (modal?.type === 'receive') setModal({ type: 'detail', orderId: modal.orderId })
    else go('inventory')
  }
  const productMap = new Map(data?.products.map((p) => [p.id, p]))
  const ordersMap = new Map(data?.orders.map((o) => [o.id, o]))
  const inspect = (id: string) => setModal({ type: 'detail', orderId: id })
  const buy = (p: Product) => setModal({ type: 'order', product: p })
  const filters =
    view === 'inventory'
      ? ['Todos', 'Bajo mínimo', 'Sin stock']
      : view === 'orders'
        ? ['Todos', 'Abiertas', 'Pendiente', 'Parcial', 'Completa']
        : ['Todos', 'Recepciones', 'Aperturas']
  const products =
    data?.products.filter(
      (p) =>
        matches([p.name, p.sku, p.category]) &&
        (filter === 'Bajo mínimo' ? low(p) : filter === 'Sin stock' ? p.stock === 0 : true),
    ) ?? []
  const orders =
    data?.orders.filter(
      (o) =>
        matches([orderCode(o.number), o.supplier]) &&
        (filter === 'Todos' ||
          (filter === 'Abiertas' ? orderStatus(o) !== 'Completa' : orderStatus(o) === filter)),
    ) ?? []
  const moves =
    data?.movements.filter((m) => {
      const p = productMap.get(m.productId)
      const o = m.purchaseId && ordersMap.get(m.purchaseId)
      return (
        matches([m.reference, p?.name || '', p?.sku || '', o ? orderCode(o.number) : '']) &&
        (filter === 'Todos' || (filter === 'Recepciones' ? m.kind === 'receipt' : m.kind === 'opening'))
      )
    }) ?? []
  return (
    <div className="app">
      {drawer && (
        <button className="scrim" aria-label="Cerrar navegación" onClick={() => setDrawer(false)} />
      )}
      <aside className={drawer ? 'sidebar shown' : 'sidebar'}>
        <a
          className="brand"
          href="#resumen"
          onClick={(e) => {
            e.preventDefault()
            go('overview')
          }}
        >
          <img src="/abasto.svg" alt="" />
          abasto<span>.</span>
        </a>
        <nav aria-label="Navegación principal">
          {menu.map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              className={view === id ? 'active' : ''}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <Icon size={18} strokeWidth={1.7} />
              {name}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="depot-icon">
            <Warehouse size={18} />
          </span>
          <span>
            <b>Depósito central</b>
            <small>Espacio de demostración</small>
          </span>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div>
            <button
              aria-label="Abrir menú"
              aria-expanded={drawer}
              onClick={() => setDrawer(!drawer)}
              className="hamburger"
            >
              <Menu size={20} />
            </button>
            <span>Operaciones</span>
            <ChevronRight size={14} />
            <b>{menu.find((i) => i.id === view)?.name}</b>
          </div>
          <span className="today">
            {new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', year: 'numeric' }).format(
              new Date(),
            )}
          </span>
        </header>
        <div className="page">
          <div className="intro">
            <div>
              <h1>{pageInfo[view][0]}</h1>
              <p>{pageInfo[view][1]}</p>
            </div>
            {data && (
              <Button
                className="primary"
                variant="contained"
                disableElevation
                startIcon={view === 'inventory' ? <PackagePlus size={17} /> : <Plus size={17} />}
                onClick={() => setModal(view === 'inventory' ? { type: 'product' } : { type: 'order' })}
              >
                {view === 'inventory' ? 'Nuevo producto' : 'Nueva orden'}
              </Button>
            )}
          </div>
          {!data ? (
            <div className="card loading" role={failure ? 'alert' : 'status'}>
              {failure ? (
                <>
                  <TriangleAlert />
                  <p>{failure}</p>
                  <Button variant="outlined" onClick={() => setAttempt((a) => a + 1)}>
                    Reintentar conexión
                  </Button>
                </>
              ) : (
                <>
                  <span className="spinner" />
                  Abriendo tu depósito…
                </>
              )}
            </div>
          ) : view === 'overview' ? (
            <Panel
              inventory={data}
              inspect={(o) => inspect(o.id)}
              goStock={() => go('inventory')}
              goLow={() => go('inventory', 'Bajo mínimo')}
              goOrders={() => go('orders')}
              goOpenOrders={() => go('orders', 'Abiertas')}
              buy={buy}
            />
          ) : (
            <article className="card listcard">
              <div className="toolbar">
                <label className="search">
                  <Search size={17} />
                  <input
                    aria-label="Buscar"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      view === 'inventory'
                        ? 'Buscar por nombre, SKU o categoría'
                        : view === 'orders'
                          ? 'Buscar orden o proveedor'
                          : 'Buscar producto, orden o remito'
                    }
                  />
                  {query && (
                    <button aria-label="Limpiar búsqueda" onClick={() => setQuery('')}>
                      <X size={14} />
                    </button>
                  )}
                </label>
                <label className="filter">
                  <SlidersHorizontal size={15} />
                  <select
                    aria-label="Filtro"
                    value={filters.includes(filter) ? filter : 'Todos'}
                    onChange={(e) => {
                      setFilter(e.target.value)
                      window.history.replaceState(null, '', route(view, e.target.value))
                    }}
                  >
                    {filters.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
              </div>
              {view === 'inventory' &&
                (products.length ? (
                  <div className="scrolltable">
                    <table>
                      <thead>
                        <tr>
                          <th>Producto</th>
                          <th>Categoría</th>
                          <th>Stock actual</th>
                          <th>Mínimo</th>
                          <th>Estado</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <span className="stack">
                                <b>{p.name}</b>
                                <small>{p.sku}</small>
                              </span>
                            </td>
                            <td>{p.category}</td>
                            <td>
                              <b className="mono">{number(p.stock)}</b>{' '}
                              <small>{unitText(p, p.stock)}</small>
                            </td>
                            <td className="mono">{p.minimum}</td>
                            <td>
                              <Status
                                status={p.stock === 0 ? 'Sin stock' : low(p) ? 'Bajo' : 'Disponible'}
                              />
                            </td>
                            <td>
                              <button className="tablelink" onClick={() => buy(p)}>
                                Comprar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty>No hay productos para estos filtros.</Empty>
                ))}
              {view === 'orders' && <OrderTable orders={orders} inspect={(o) => inspect(o.id)} />}
              {view === 'movements' &&
                (moves.length ? (
                  <div className="scrolltable">
                    <table>
                      <thead>
                        <tr>
                          <th>Producto</th>
                          <th>Fecha</th>
                          <th>Movimiento</th>
                          <th>Entrada</th>
                          <th>Referencia</th>
                          <th>Origen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {moves.map((m) => (
                          <tr key={m.id}>
                            <td>
                              <span className="stack">
                                <b>{productMap.get(m.productId)?.name}</b>
                                <small>{productMap.get(m.productId)?.sku}</small>
                              </span>
                            </td>
                            <td>{date(m.occurred)}</td>
                            <td>{m.kind === 'receipt' ? 'Recepción' : 'Apertura'}</td>
                            <td className="positive mono">+{number(m.units)}</td>
                            <td>{m.reference}</td>
                            <td>
                              {m.purchaseId && ordersMap.has(m.purchaseId) ? (
                                <button className="tablelink" onClick={() => inspect(m.purchaseId!)}>
                                  {orderCode(ordersMap.get(m.purchaseId)!.number)}{' '}
                                  <ArrowRight size={12} />
                                </button>
                              ) : (
                                'Inventario inicial'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty>No hay movimientos para esta búsqueda.</Empty>
                ))}
              <div className="tablefoot">
                {view === 'inventory'
                  ? products.length + ' productos'
                  : view === 'orders'
                    ? orders.length + ' órdenes'
                    : moves.length + ' movimientos'}
              </div>
            </article>
          )}
        </div>
      </main>
      {modal && data && (
        <Forms
          key={modal.type + ('orderId' in modal ? modal.orderId : '')}
          modal={modal}
          inventory={data}
          close={() => setModal(null)}
          open={setModal}
          saved={saved}
        />
      )}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4500}
        onClose={() => setToast('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {toast}
        </div>
      </Snackbar>
    </div>
  )
}
