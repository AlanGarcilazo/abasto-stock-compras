import { useId, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowRight,
  Boxes,
  ClipboardList,
  Layers3,
  Package,
  PackageSearch,
  TriangleAlert,
} from 'lucide-react'
import {
  date,
  low,
  number,
  orderCode,
  orderStatus,
  received,
  total,
  unitText,
  type Inventory,
  type Order,
  type Product,
} from './data'

export function Status({ status }: { status: string }) {
  const cls =
    {
      Parcial: 'partial',
      Pendiente: 'pending',
      Completa: 'complete',
      'Sin stock': 'empty',
      Bajo: 'partial',
      Disponible: 'complete',
    }[status] || ''
  return (
    <span className={'status ' + cls}>
      <i />
      {status}
    </span>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <PackageSearch size={26} strokeWidth={1.4} />
      <span>{children}</span>
    </div>
  )
}

export function OrderTable({ orders, inspect }: { orders: Order[]; inspect: (o: Order) => void }) {
  if (!orders.length) return <Empty>No hay órdenes que coincidan con la búsqueda.</Empty>
  return (
    <div className="scrolltable">
      <table>
        <thead>
          <tr>
            <th>Orden</th>
            <th>Proveedor</th>
            <th>Fecha</th>
            <th>Recibido</th>
            <th>Estado</th>
            <th aria-label="Detalle" />
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>
                <button className="tablelink mono" onClick={() => inspect(o)}>
                  {orderCode(o.number)}
                </button>
              </td>
              <td>{o.supplier}</td>
              <td className="muted">{date(o.created)}</td>
              <td>
                <span className="mono">
                  {received(o)} / {total(o)}
                </span>
              </td>
              <td>
                <Status status={orderStatus(o)} />
              </td>
              <td>
                <button
                  className="arrowbutton"
                  aria-label={'Ver ' + orderCode(o.number)}
                  onClick={() => inspect(o)}
                >
                  <ArrowRight size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Trend({ inventory }: { inventory: Inventory }) {
  const [days, setDays] = useState(7)
  const gradient = useId()
  const today = new Date()
  const dates = Array.from(
    { length: days },
    (_, index) =>
      new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - days + index + 1,
        23,
        59,
        59,
        999,
      ),
  )
  const values = dates.map((d) =>
    inventory.movements.reduce((acc, m) => (new Date(m.occurred) <= d ? acc + m.units : acc), 0),
  )
  const upper = Math.max(50, Math.ceil(Math.max(...values) / 50) * 50)
  const left = 35,
    right = 443,
    top = 9,
    bottom = 98
  const points = values.map((n, i) => [
    left + ((right - left) * i) / (days - 1),
    bottom - ((bottom - top) * n) / upper,
  ])
  const path = points.map((p, i) => (i ? 'L' : 'M') + p.join(' ')).join(' ')
  const last = points[points.length - 1]
  return (
    <article className="trend">
      <div className="cardhead">
        <div>
          <span className="chart-icon">
            <Layers3 size={16} />
          </span>
          <h2>Evolución del stock</h2>
        </div>
        <select
          value={days}
          aria-label="Período del gráfico"
          onChange={(e) => setDays(Number(e.target.value))}
        >
          <option value="7">7 días</option>
          <option value="14">14 días</option>
        </select>
      </div>
      <div className="trendvalue">
        {number(values[values.length - 1])}
        <span>unidades en depósito</span>
      </div>
      <svg
        viewBox="0 0 466 124"
        preserveAspectRatio="none"
        role="img"
        aria-label={
          'Stock de los últimos ' + days + ' días. Hoy ' + values[values.length - 1] + ' unidades.'
        }
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c1ee82" stopOpacity=".25" />
            <stop offset="100%" stopColor="#c1ee82" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1={left}
              x2={right}
              y1={bottom - f * (bottom - top)}
              y2={bottom - f * (bottom - top)}
              stroke="#557164"
              strokeDasharray="3 5"
            />
            <text x={left - 8} y={bottom - f * (bottom - top) + 3} textAnchor="end">
              {upper * f}
            </text>
          </g>
        ))}
        <path
          d={path + ' L' + right + ' ' + bottom + ' L' + left + ' ' + bottom + ' Z'}
          fill={'url(#' + gradient + ')'}
        />
        <path
          d={path}
          fill="none"
          stroke="#cbef92"
          strokeWidth="2.8"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={last[0]} cy={last[1]} r="4" fill="#d2f9a2" stroke="#25463c" strokeWidth="2" />
        {[0, Math.floor((days - 1) / 2), days - 1].map((i) => (
          <text
            key={i}
            x={points[i][0]}
            y="118"
            textAnchor={i === 0 ? 'start' : i === days - 1 ? 'end' : 'middle'}
          >
            {date(dates[i].toISOString())}
          </text>
        ))}
      </svg>
    </article>
  )
}

export default function Panel({
  inventory,
  inspect,
  goStock,
  goLow,
  goOrders,
  goOpenOrders,
  buy,
}: {
  inventory: Inventory
  inspect: (o: Order) => void
  goStock: () => void
  goLow: () => void
  goOrders: () => void
  goOpenOrders: () => void
  buy: (p: Product) => void
}) {
  const critical = inventory.products
    .filter(low)
    .sort((a, b) => a.stock / a.minimum - b.stock / b.minimum)
  const open = inventory.orders.filter((o) => orderStatus(o) !== 'Completa')
  return (
    <>
      <div className="metrics">
        {[
          {
            name: 'Productos activos',
            value: inventory.products.length,
            note: 'En el catálogo',
            icon: Boxes,
            type: 'green',
            action: goStock,
          },
          {
            name: 'Bajo mínimo',
            value: critical.length,
            note: 'Requieren reposición',
            icon: TriangleAlert,
            type: 'orange',
            action: goLow,
          },
          {
            name: 'Órdenes abiertas',
            value: open.length,
            note: 'Con unidades pendientes',
            icon: ClipboardList,
            type: 'blue',
            action: goOpenOrders,
          },
        ].map(({ name, value, note, icon: Icon, type, action }) => (
          <button className="metric" key={name} onClick={action}>
            <span className={'metric-icon ' + type}>
              <Icon size={19} />
            </span>
            <span className="metric-label">{name}</span>
            <strong>{number(value)}</strong>
            <small>{note}</small>
            <ArrowRight className="metric-arrow" size={14} />
          </button>
        ))}
      </div>
      <div className="twocol">
        <Trend inventory={inventory} />
        <article className="card">
          <div className="cardhead">
            <div>
              <span className="mini-icon orange">
                <PackageSearch size={16} />
              </span>
              <h2>Para reponer</h2>
            </div>
            <button className="textlink" onClick={goLow}>
              Ver todos <ArrowRight size={13} />
            </button>
          </div>
          {critical.length ? (
            <div className="replist">
              {critical.slice(0, 3).map((p) => (
                <button key={p.id} title={'Comprar ' + p.name} onClick={() => buy(p)}>
                  <span className="product-mini">
                    <Package size={17} />
                  </span>
                  <span className="stack">
                    <b>{p.name}</b>
                    <small>{p.sku}</small>
                  </span>
                  <span className={'stocknum ' + (p.stock === 0 ? 'red' : '')}>
                    <b>
                      {p.stock} {unitText(p, p.stock)}
                    </b>
                    <small>Mín. {p.minimum}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <Empty>Todos los productos cubren su mínimo.</Empty>
          )}
        </article>
      </div>
      <article className="card orders-card">
        <div className="cardhead">
          <div>
            <span className="mini-icon">
              <ArrowDownLeft size={16} />
            </span>
            <h2>Órdenes recientes</h2>
          </div>
          <button className="textlink" onClick={goOrders}>
            Ver órdenes <ArrowRight size={13} />
          </button>
        </div>
        <OrderTable orders={inventory.orders.slice(0, 5)} inspect={inspect} />
      </article>
    </>
  )
}
